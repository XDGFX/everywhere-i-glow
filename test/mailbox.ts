/** Devices without their pages, and the real Worker running on this computer. */
import { afterAll, beforeAll } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { line, type End, type State } from "../src/line";
import type { Light } from "../src/light";
import { lightsIn, merge, moment, record, replaceAll, type Changes } from "../src/merge";
import type { Keys } from "../src/secret";

const PORT = 20000 + Math.floor(Math.random() * 20000);
export const PAGE = `http://localhost:${PORT}`, URL = `ws://localhost:${PORT}/sync`;
const at = (name: string, country: string, lat: number, lon: number, stay: number): Light => ({ id: name, name, country, lat, lon, stay });
export const KYOTO = at("Kyoto", "JPN", 35.01, 135.77, 2), PARIS = at("Paris", "FRA", 48.85, 2.35, 3), LIMA = at("Lima", "PER", -12.04, -77.03, 1);
const AREAS = [KYOTO, PARIS, LIMA];
let worker: Bun.Subprocess;
export let folder: string;

/** Sends the Origin that browsers would, and a made-up IP address for each mailbox, so that tests don't use up each other's connections. */
const Plain = globalThis.WebSocket;
globalThis.WebSocket = class extends Plain {
  constructor(url: string, protocols: string[], ip = protocols[1]) { super(url, { protocols, headers: { origin: PAGE, "cf-connecting-ip": ip } } as any); }
} as any;

export const serve = async () => {
  worker = Bun.spawn(["node_modules/.bin/wrangler", "dev", "--port", String(PORT), "--inspector-port", "0", "--persist-to", folder], { env: { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" }, stdout: "ignore", stderr: "inherit" });
  await until(() => fetch(PAGE).then(() => true, () => false), 20000);
};
export const stop = async () => {
  worker.kill();
  await worker.exited;
};
export async function until(ok: () => boolean | Promise<boolean>, ms = 8000) {
  for (const end = Date.now() + ms; !(await ok()); await Bun.sleep(30)) if (Date.now() > end) throw new Error("Waited too long");
}
/** Runs the Worker for as long as a file's tests take, with nothing stored to begin with. */
export function runWorker() {
  beforeAll(async () => {
    folder = await mkdtemp(`${tmpdir()}/mailboxes-`);
    // Wrangler needs a site to serve, but no test here opens it.
    if (!(await Bun.file("dist/site/index.html").exists())) throw new Error("Run `bun run build` first");
    await serve();
  }, 30000);
  afterAll(async () => {
    await stop();
    await rm(folder, { recursive: true });
  });
}

export class Phone {
  changes: Changes;
  state?: State;
  ended?: End;
  private line?: ReturnType<typeof line>;
  constructor(private keys: Keys, lights: Light[] = []) { this.changes = replaceAll(lights, 1); }
  open(make = false) {
    this.ended = this.state = undefined;
    this.line = line(URL, this.keys, make, {
      mine: () => this.changes, take: (theirs) => { this.changes = merge(this.changes, theirs); },
      state: (s) => { this.state = s; }, behind: () => {}, end: (why) => { this.ended = why; },
    });
    return this;
  }
  get lights() { return lightsIn(this.changes, AREAS, () => true); }
  get names() { return this.lights.map((l) => l.name).sort().join(); }
  set(next: Light[]) {
    this.changes = record(this.changes, this.lights, next, AREAS, moment(this.changes, Date.now()));
    this.line?.push();
  }
  close() { this.line!.close(); }
  erase() { this.line!.erase(); }
}
export const synced = (...some: Phone[]) => until(() => some.every((p) => p.state === "synced"));
/** What a connection made by hand is closed with. */
export const refusal = (protocols: string[]) => new Promise<number>((done) => { new WebSocket(URL, protocols).onclose = (e) => done(e.code); });
/** Whether a connection from some IP address opens, or what it's closed with. */
export const opens = (protocols: string[], ip: string) => new Promise<number | "open">((done) => {
  const s = new (WebSocket as any)(URL, protocols, ip);
  s.onmessage = () => { done("open"); s.close(); };
  s.onclose = (e: CloseEvent) => done(e.code);
});
