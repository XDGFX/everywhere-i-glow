/** The launcher icon as a full square, cropped to the part a phone shows. Play rounds it. */
import { page } from "./camera";

const res = `${import.meta.dir}/../android/app/src/main/res`;
export async function icon(out: string) {
  const vector = await Bun.file(`${res}/drawable/ic_first_light.xml`).text(), night = (await Bun.file(`${res}/values/theme.xml`).text()).match(/name="night">(#\w{6})/)![1];
  const paths = [...vector.matchAll(/fillColor="#ff(\w{6})"[^>]*pathData="([^"]+)"/g)].map(([, ink, d]) => ({ ink: `#${ink}`, d }));
  if (paths.length !== 2) throw new Error("The launcher icon has changed shape");
  const p = await page(512, 512, 1);
  // Through a canvas, which always saves the 32-bit PNG Play asks for.
  const url = await p.evaluate(({ paths, night }) => {
    const c = Object.assign(document.createElement("canvas"), { width: 512, height: 512 }), g = c.getContext("2d")!;
    g.fillStyle = night;
    g.fillRect(0, 0, 512, 512);
    g.scale(512 / 72, 512 / 72);
    g.translate(-18, -18);
    for (const { ink, d } of paths) {
      g.fillStyle = ink;
      g.fill(new Path2D(d));
    }
    return c.toDataURL();
  }, { paths, night });
  await Bun.write(`${out}/icon.png`, Buffer.from(url.split(",")[1], "base64"));
  await p.close();
}
