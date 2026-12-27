import { SCENES } from "./scenes";

/** The window a sticker's picture sits in. */
const ARCH = "M-52 72-52-20A52 52 0 0 1 52-20L52 72Z";
const SKIES = [["#ffd9b0", "#e88f86"], ["#c9d3f7", "#f3b7b0"], ["#4b3c96", "#e58a94"], ["#ffe3b8", "#8fcfc4"], ["#b7a6ee", "#ffc6a0"]];
const HILLS = [["#c96a5a", "#7b3560"], ["#6a5bb0", "#3a2a63"], ["#8d4f9a", "#3f2c74"], ["#3f8f8a", "#24506a"], ["#c67a92", "#5a3a7c"]];
/** A country's outline standing over hills, for one without a scene of its own. */
const hills = (outline: string, [far, near]: string[]) => `<circle cx="0" cy="-14" r="43" fill="#fff0cf" opacity=".45"/><circle cx="0" cy="-14" r="32" fill="#fff0cf" opacity=".6"/>
  <path d="M-60 40-26 30 8 38 60 26V80H-60Z" fill="${far}"/><path d="M-60 56 4 48 60 58V80H-60Z" fill="${near}"/>
  <path d="${outline}" transform="translate(2.5,-10)" fill="${near}"/><path d="${outline}" transform="translate(0,-13)" fill="#fdf0ea"/>`;

let made = 0;
/** The label's lines: a name too long for one is split at the space nearest its middle. */
function lines(name: string) {
  const spaces = [...name.matchAll(/ /g)].map((m) => m.index);
  if (name.length < 12 || !spaces.length) return [name];
  const at = spaces.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
  return [name.slice(0, at), name.slice(at + 1)];
}
/** A travel sticker for a country, as SVG: a little cut-paper scene in an arched window. `outline` fits a square of 60 round the middle. */
export function sticker(code: string, name: string, outline: string) {
  const pick = [...code].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) % SKIES.length, [top, foot, scene] = SCENES[code] ?? [...SKIES[pick], hills(outline, HILLS[pick])];
  const id = `sticker${made++}`, label = lines(name), size = Math.max(5, Math.min(label.length > 1 ? 8.5 : 12, 88 / (Math.max(...label.map((l) => l.length)) * 0.82)));
  return `<svg viewBox="-62 -82 124 178" class="sticker" role="img" aria-label="${name}">
    <defs><clipPath id="${id}"><path d="${ARCH}"/></clipPath><linearGradient id="${id}-sky" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${foot}"/></linearGradient></defs>
    <path d="${ARCH}" fill="#fdf0ea" stroke="#fdf0ea" stroke-width="12" stroke-linejoin="round"/>
    <g clip-path="url(#${id})"><path d="M-60-80H60V80H-60Z" fill="url(#${id}-sky)"/>${scene}</g>
    <path d="M-48 74 48 75 47 94-47 93Z" fill="#fdf0ea"/>
    ${label.map((l, i) => `<text y="${label.length > 1 ? 82.5 + i * 8.5 : 88}" text-anchor="middle" font-size="${size}" fill="#3a2a63" letter-spacing=".08em">${l.toUpperCase()}</text>`).join("")}</svg>`;
}
