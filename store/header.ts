/** The feature graphic: the name over the app's own horizon. */
import { app, look } from "./camera";
import { draw, picture } from "./frame";

/** The name sits in the middle of this much of the top, the empty sky above the globe. */
const W = 1024, H = 500, SKY = 320;
export async function header(out: string) {
  const p = await app(W, H, 2);
  await p.addStyleTag({ content: "#app>:not(canvas){display:none!important}" });
  await look(p, { lon: 14, lat: -11, zoom: 5.29, up: -1.475 });
  const sky = picture(await p.screenshot());
  await p.close();
  await draw(`${out}/header.jpg`, W, H, `<img src="${sky}" style="position:absolute;inset:0;width:${W}px">
    <div style="position:absolute;inset:0 0 auto;height:${SKY}px;display:grid;place-items:center;font:100 52px/1 Josefin;letter-spacing:.16em;text-indent:.16em;-webkit-text-stroke:1.2px #fdf0ea">EVERYWHERE I GLOW</div>`);
}
