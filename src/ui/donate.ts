import { h } from "./dom";

/** A folded paper heart as a hot-air balloon, hung round x,y. */
const balloon = (x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})">
  <path d="M-5 16-3 29M5 16 3 29" stroke="#fdf0ea"/><path d="M-5 28H5L4 36H-4Z" fill="#ffc64f"/><path d="M1 28H5L4 36H1Z" fill="#c98a4a"/>
  <path d="M0-12-6-20-15-21-22-14-22-4-14 8 0 22 14 8 22-4 22-14 15-21 6-20Z" fill="#e0607a"/>
  <path d="M-15-21-22-14-22-4-11-6ZM0-12-6-20-15-21-11-6Z" fill="#f58f98"/><path d="M-15-21-22-14-11-6Z" fill="#ffb9b0"/>
  <path d="M0-12 6-20 15-21 11-5 0 22Z" fill="#cc4f6c"/><path d="M15-21 22-14 22-4 14 8 0 22 11-5Z" fill="#a83a5a"/></g>`;
const fir = (x: number, y: number, s: number, fill: string) => `<path d="M0-30 7-17H4L11-6H-11L-4-17H-7ZM-2-6H2V0H-2Z" transform="translate(${x} ${y}) scale(${s})" fill="${fill}"/>`;
const WINDOW = "M9 12 188 8 351 11 349 109 170 111 11 108Z";

/** A link to give money, cut like a country's sticker but wide. */
export function donate() {
  const link = h("a", { className: "donate", href: "https://github.com/sponsors/XDGFX", target: "_blank", rel: "noreferrer", "aria-label": "Donate on GitHub" });
  link.innerHTML = `<svg viewBox="0 0 360 126" class="sticker" aria-hidden="true">
    <defs><clipPath id="donate"><path d="${WINDOW}"/></clipPath><linearGradient id="donate-sky" x2="0" y2="1"><stop stop-color="#5a4796"/><stop offset=".85" stop-color="#ffb08f"/></linearGradient></defs>
    <path d="${WINDOW}" fill="#fdf0ea" stroke="#fdf0ea" stroke-width="12" stroke-linejoin="round"/>
    <g clip-path="url(#donate)"><path d="M0 0H360V120H0Z" fill="url(#donate-sky)"/>
      <circle cx="204" cy="66" r="34" fill="#fff0cf" opacity=".25"/><circle cx="204" cy="66" r="23" fill="#fff0cf"/>
      <path d="M0 84 40 58 78 80 128 62 176 84 232 60 276 78 322 46 360 70V120H0Z" fill="#9a6aa8"/>
      <path d="M40 58 78 80 62 96 46 78ZM232 60 276 78 262 92 238 78ZM322 46 360 70V96L330 72Z" fill="#7b4f94"/>
      <path d="M0 94Q90 74 190 92T360 86V120H0Z" fill="#5a4796"/>
      ${fir(26, 100, 0.8, "#3a2a63")}${fir(44, 104, 1, "#2b2262")}${fir(318, 102, 1.1, "#2b2262")}${fir(338, 100, 0.8, "#3a2a63")}${fir(298, 101, 0.7, "#3a2a63")}
      <path d="M0 104Q180 90 360 102V120H0Z" fill="#2b2262"/>
      ${balloon(108, 43, 1.25)}${balloon(270, 34, 0.55)}</g>
    <path d="M92 97 268 95 266 122 94 121Z" fill="#fdf0ea"/>
    <text x="180" y="114" text-anchor="middle" font-size="13" fill="#3a2a63" letter-spacing=".08em">DONATE ON GITHUB</text></svg>`;
  return link;
}
