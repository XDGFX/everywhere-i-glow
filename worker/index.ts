/** The mailboxes that keep a map the same on someone's devices. They only ever hold it encrypted: see docs/reference/sync.md. */
import { DurableObject } from "cloudflare:workers";
import { CLOSED, MAKE, MOST, PROTOCOL, type FromMailbox, type ToMailbox } from "../src/wire";

type Env = { MAILBOX: any; CONNECTIONS: { limit(o: { key: string; delta?: number }): Promise<{ success: boolean }> } };
/** The Android app's page: `HOME` in MainActivity.kt. */
const APP = "https://everywhere-i-glow.invalid";
/** Making a mailbox counts as this many more connections, out of those `wrangler.jsonc` allows a minute. */
const MAKING = 9;
/** How many devices and tabs can be connected to one mailbox. */
const DEVICES = 20;
/** How many messages a mailbox takes a minute. */
const MESSAGES = 60;

/** 256 bits as text. */
const LONG = /^[\w-]{43}$/;

declare const WebSocketPair: any, WebSocketRequestResponsePair: any;

const allowed = async (request: Request, env: Env, delta = 1) => (await env.CONNECTIONS.limit({ key: request.headers.get("cf-connecting-ip") ?? "", delta })).success;

/** Browsers can't read why a connection was refused, so it is opened first and then closed with a reason. */
function close(why: keyof typeof CLOSED) {
  const [client, server] = Object.values<any>(new WebSocketPair());
  server.accept();
  server.close(CLOSED[why], why);
  return upgrade(client);
}
const upgrade = (webSocket: unknown) => new Response(null, { status: 101, webSocket, headers: { "sec-websocket-protocol": PROTOCOL } } as ResponseInit);

export default {
  async fetch(request: Request, env: Env) {
    const plain = (status: number, text: string) => new Response(text, { status });
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return plain(426, "Only for the app");
    const from = request.headers.get("origin") ?? "";
    if (from !== APP && (!URL.canParse(from) || new URL(from).host !== new URL(request.url).host)) return plain(403, "Only for the app");
    // Sent as protocols because addresses end up in logs, and browsers allow no other headers here.
    const [protocol, address, pass] = (request.headers.get("sec-websocket-protocol") ?? "").split(",").map((s) => s.trim());
    if (protocol !== PROTOCOL || !LONG.test(address) || !LONG.test(pass)) return plain(400, "Only for the app");
    if (!(await allowed(request, env))) return close("busy");
    return env.MAILBOX.get(env.MAILBOX.idFromName(address)).fetch(request);
  },
};

type Stored = { rev: number; map?: string };

/** One person's map. It stores a hash of the pass, and either the latest sealed map or that it was deleted. */
export class Mailbox extends DurableObject {
  declare ctx: any;
  private minute = 0;
  private messages = 0;

  constructor(ctx: any, private bindings: Env) {
    super(ctx, bindings);
    // Answered without waking the mailbox.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  private stored = (): Stored => this.ctx.storage.kv.get("map") ?? { rev: 0 };
  private latest = () => JSON.stringify({ ...this.stored(), now: Date.now() } satisfies FromMailbox);

  async fetch(request: Request) {
    const [, , pass, make] = request.headers.get("sec-websocket-protocol")!.split(",").map((s) => s.trim());
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pass)), hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    const { kv } = this.ctx.storage;
    if (!kv.get("pass")) {
      // Every device asks to make it, in case it's ever lost, but only this counts as making one.
      if (make !== MAKE) return close("none");
      if (!(await allowed(request, this.bindings, MAKING))) return close("busy");
      // Another device may have made it while this one waited.
      if (!kv.get("pass")) kv.put("pass", hash);
    }
    if (kv.get("pass") !== hash) return close("refused");
    if (kv.get("deleted")) return close("deleted");
    if (this.ctx.getWebSockets().length >= DEVICES) return close("busy");
    const [client, server] = Object.values<any>(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.send(this.latest());
    return upgrade(client);
  }

  webSocketMessage(socket: any, text: string | ArrayBuffer) {
    const minute = Math.floor(Date.now() / 60000);
    if (minute !== this.minute) this.messages = 0;
    this.minute = minute;
    if (++this.messages > MESSAGES) return socket.close(CLOSED.busy, "busy");
    const said = typeof text === "string" && text.length < MOST + 100 ? read(text) : null;
    if (!said) return socket.close(CLOSED.bad, "bad");
    const { kv } = this.ctx.storage;
    if ("delete" in said) {
      // Devices that come back later have to learn it was deleted, or they would make it again.
      kv.put("deleted", true);
      kv.delete("map");
      for (const s of this.ctx.getWebSockets()) s.close(CLOSED.deleted, "deleted");
      return;
    }
    const { rev } = this.stored();
    // Another device got in first. This one has to merge that before sending again.
    if (said.rev !== rev) return socket.send(this.latest());
    kv.put("map", { rev: rev + 1, map: said.put } satisfies Stored);
    socket.send(JSON.stringify({ saved: rev + 1 } satisfies FromMailbox));
    const latest = this.latest();
    for (const s of this.ctx.getWebSockets()) if (s !== socket) try { s.send(latest); } catch { /* It's closing, and will catch up. */ }
  }

  webSocketClose(socket: any) {
    try { socket.close(); } catch { /* Closed from here already. */ }
  }
}

function read(text: string): ToMailbox | null {
  try {
    const said = JSON.parse(text);
    if (said?.delete === true) return { delete: true };
    return Number.isSafeInteger(said?.rev) && typeof said.put === "string" && said.put.length <= MOST && /^[A-Za-z0-9+/]+=*$/.test(said.put) ? { put: said.put, rev: said.rev } : null;
  } catch {
    return null;
  }
}
