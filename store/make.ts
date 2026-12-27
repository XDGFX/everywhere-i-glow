/** Draws everything the Play Store listing needs: bun store/make.ts [icon] [screens] [header] */
import { mkdir } from "node:fs/promises";
import { close } from "./camera";
import { header } from "./header";
import { icon } from "./icon";
import { screens } from "./screens";

const out = `${import.meta.dir}/art`, all = { icon, screens, header }, want = process.argv.slice(2);
await mkdir(out, { recursive: true });
await Promise.all(Object.entries(all).filter(([n]) => !want.length || want.includes(n)).map(([, f]) => f(out)));
await close();
