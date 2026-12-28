import { Newer, nothing, read, write, type Changes } from "./merge";
import { seal, unseal, type Keys } from "./secret";
import { CLOSED, MAKE, MOST, PROTOCOL, type FromMailbox, type ToMailbox } from "./wire";

/** Why a connection ended. "lost" is anything that may work later, such as being offline or over a daily limit. */
export type End = keyof typeof CLOSED | "lost" | "unreadable" | "newer";
/** Whether everything here has reached the mailbox. "full" is when the map is too big for it. */
export type State = "sending" | "synced" | "full";
type Device = {
  /** This device's side of the map, or null if it hasn't any to send. */
  mine(): Changes | null;
  /** Takes in what the mailbox has. */
  take(theirs: Changes): void;
  state(now: State): void;
  /** How far this device's clock is behind the mailbox's, in milliseconds. */
  behind(ms: number): void;
  end(why: End): void;
};

/** How long to wait for an answer, in milliseconds. */
const PATIENCE = 10000;

/** One connection to a mailbox. It ends once, by itself or when closed, and is never used again. */
export function line(url: string, keys: Keys, make: boolean, device: Device) {
  const socket = new WebSocket(url, [PROTOCOL, keys.address, keys.pass, ...(make ? [MAKE] : [])]);
  let over = false, rev = 0, waiting: ReturnType<typeof setTimeout> | undefined;
  /** What the mailbox has, what is on its way there, and what was too big to send. */
  let held: string | undefined, sending: string | null = null, tooBig = "";
  /** Sealing and unsealing take a moment, so everything happens in turn. */
  let turn = Promise.resolve();
  const inTurn = (f: () => Promise<void>) => { turn = turn.then(() => (over ? undefined : f())).catch((e) => {
    console.error("Syncing stopped", e);
    end("lost");
  }); };

  function end(why: End) {
    if (over) return;
    over = true;
    clearTimeout(waiting);
    socket.close();
    device.end(why);
  }
  const expect = () => {
    clearTimeout(waiting);
    waiting = setTimeout(() => end("lost"), PATIENCE);
  };
  const say = (what: ToMailbox) => {
    socket.send(JSON.stringify(what));
    expect();
  };

  async function send() {
    const mine = device.mine();
    if (held === undefined || sending !== null || !mine) return;
    const text = write(mine);
    if (text === held) return device.state("synced");
    if (text === tooBig) return;
    const put = await seal(keys.key, text);
    if (over) return;
    if (put.length > MOST) {
      tooBig = text;
      return device.state("full");
    }
    sending = text;
    device.state("sending");
    say({ put, rev });
  }
  async function hear(said: FromMailbox) {
    if ("saved" in said) {
      rev = said.saved;
      held = sending ?? held;
      sending = null;
      return send();
    }
    let theirs = nothing();
    try {
      if (said.map) theirs = read(await unseal(keys.key, said.map));
    } catch (e) {
      // Nothing is sent back, as that could replace a map that some other version can read.
      return end(e instanceof Newer ? "newer" : "unreadable");
    }
    if (over) return;
    rev = said.rev;
    held = write(theirs);
    sending = null;
    device.behind(said.now - Date.now());
    device.take(theirs);
    await send();
  }
  expect();
  socket.onmessage = ({ data }) => {
    clearTimeout(waiting);
    if (data !== "pong") inTurn(() => hear(JSON.parse(data)));
  };
  socket.onclose = ({ code }) => end((Object.keys(CLOSED) as (keyof typeof CLOSED)[]).find((why) => CLOSED[why] === code) ?? "lost");

  return {
    /** Sends what has changed here. */
    push: () => inTurn(send),
    /** Finds out whether the connection still works, after being away. */
    check() {
      if (over || socket.readyState !== WebSocket.OPEN) return;
      socket.send("ping");
      expect();
    },
    /** Deletes the synced copy. The connection then ends as "deleted". */
    erase: () => inTurn(async () => say({ delete: true })),
    close: () => end("lost"),
  };
}
