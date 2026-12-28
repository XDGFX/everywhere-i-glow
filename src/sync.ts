import { line, type End, type State } from "./line";
import { arrive, canSync, catchUp, onChange, tracked, untrack } from "./map";
import { KEY, pair, pairing, reread } from "./pairing";
import { keysFrom, newCode } from "./secret";
import { KEYS } from "./trips";

/** The mailbox's address, which is also in the page's content security policy. */
declare const __SYNC__: string;

/**
 * How syncing is going: "waiting" is for a connection, "elsewhere" is when another tab does it, and "unreadable" and
 * "newer" are about the synced copy, which this version can't open.
 */
export type Status = "off" | "waiting" | "elsewhere" | State | "unreadable" | "newer";
export let status: Status = "off";
const listeners: (() => void)[] = [];
/** Runs whenever `status` changes. */
export const onStatus = (f: () => void) => { listeners.push(f); };
function now(next: Status) {
  if (next === status) return;
  status = next;
  for (const f of listeners) f();
}
let deleted = () => {};
/** Runs when another device has deleted the synced copy, and this one has stopped because of it. */
export const onDeleted = (f: () => void) => { deleted = f; };

/** The shortest and longest waits before connecting again, and how long a hidden page stays connected, in milliseconds. */
const SOON = 2000, LATE = 5 * 60000, LINGER = 30000;
/** How far the clock has to drift to be worth noting. */
const DRIFT = 1000;

/** Lets go of syncing in this tab. Null when it isn't trying. */
let leave: (() => void) | null = null;
/** The connection, while there is one. */
let current: ReturnType<typeof line> | null = null;
/** Connects now instead of after the wait. */
let hurry = () => {};
let lingering: ReturnType<typeof setTimeout> | undefined;

/** Syncs for as long as this device is paired and the page is in view. Only one tab at a time holds the connection. */
function run() {
  if (!pairing) return now("off");
  if (leave || document.hidden) return;
  const stop = new AbortController(), { signal } = stop;
  leave = () => {
    leave = null;
    stop.abort();
    current?.close();
  };
  now("elsewhere");
  const hold = () => stay(signal);
  const held = navigator.locks ? navigator.locks.request(KEY, { signal }, hold) : hold();
  held.catch((e) => { if (e.name !== "AbortError") console.error("Couldn't sync", e); });
}
async function stay(signal: AbortSignal) {
  const { code } = pairing!, keys = await keysFrom(code);
  let wait = SOON;
  while (!signal.aborted) {
    now("waiting");
    const why = await new Promise<End>((end) => {
      const l = (current = line(__SYNC__, keys, true, {
        mine: tracked,
        take: (theirs) => { if (!signal.aborted) arrive(theirs); },
        state: (s) => {
          wait = SOON;
          if (!signal.aborted) now(s);
        },
        behind: (behind) => {
          if (signal.aborted || !pairing || Math.abs(behind - pairing.behind) < DRIFT) return;
          try { pair({ ...pairing, behind }); } catch (e) { console.error("Couldn't note the time", e); }
        },
        end,
      }));
      if (signal.aborted) l.close();
    });
    current = null;
    if (signal.aborted) return;
    if (why === "deleted") {
      off();
      return deleted();
    }
    if (why === "unreadable" || why === "newer" || why === "refused") {
      now(why === "newer" ? why : "unreadable");
      // Trying again won't help. Opening the app again starts over.
      return new Promise<void>((done) => signal.addEventListener("abort", () => done()));
    }
    now("waiting");
    // Out of sight, another tab may do better.
    if (document.hidden) return leave?.();
    if (why === "busy") wait = Math.max(wait, 60000);
    await new Promise<void>((done) => {
      const timer = setTimeout(done, wait * (0.75 + Math.random() / 2));
      hurry = () => {
        clearTimeout(timer);
        done();
      };
      signal.addEventListener("abort", hurry);
    });
    hurry = () => {};
    wait = Math.min(wait * 2, LATE);
  }
}

/** Talks to a mailbox once, before or besides syncing. */
async function once(code: string, make: boolean, erase = false): Promise<End | "there"> {
  const keys = await keysFrom(code);
  return new Promise((done) => {
    const l = line(__SYNC__, keys, make, {
      mine: () => null,
      take: () => {
        if (erase) return void l.erase();
        done("there");
        l.close();
      },
      state: () => {},
      behind: () => {},
      end: done,
    });
  });
}
/** Starts syncing with a new code, or with one from another device. Nothing changes here unless it's "there". */
export async function join(code?: string): Promise<End | "there"> {
  const own = code ?? newCode(), found = await once(own, !code);
  if (found !== "there") return found;
  pair({ code: own, address: (await keysFrom(own)).address, behind: 0 });
  run();
  return found;
}
/** Stops syncing on this device, which keeps its map. */
export function off() {
  leave?.();
  untrack();
  pair(null);
  now("off");
}
/** Deletes the synced copy for every device, and stops. Returns whether it worked. */
export async function erase() {
  if (!pairing) return false;
  leave?.();
  const why = await once(pairing.code, false, true);
  if (why === "deleted" || why === "none") {
    off();
    return true;
  }
  run();
  return false;
}

/** Syncs from now on, if this device has been paired. Without that, nothing here ever connects. */
export function start() {
  if (!canSync()) return;
  onChange(() => current?.push());
  document.addEventListener("visibilitychange", () => {
    clearTimeout(lingering);
    if (document.hidden) lingering = setTimeout(() => leave?.(), LINGER);
    else if (leave) {
      hurry();
      current?.check();
    } else run();
  });
  addEventListener("online", () => hurry());
  // Only other tabs' changes come through here.
  addEventListener("storage", ({ key }) => {
    if (key === KEYS.trips && pairing) return catchUp();
    if (key !== KEY && key !== null) return;
    const was = pairing?.code;
    reread();
    if (pairing?.code === was) return;
    leave?.();
    untrack(true);
    catchUp();
    run();
  });
  run();
}
