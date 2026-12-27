/** A wide paper sign: a small picture beside two lines of lettering. The README has these too, drawn by scripts/readme.ts. */
export type Sign = { small: string; big: string; window: string; sky: [string, string]; scene: string };

const world = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="27" fill="#ffb08f" opacity=".35"/><circle cx="${x}" cy="${y}" r="21" fill="#5a56b8"/><path d="M-15-9-6-17 4-14 1-5-6-2-4 6-9 9-16 0ZM5-1 13-6 19 0 14 11 6 8Z" transform="translate(${x} ${y})" fill="#a58fd6"/><circle cx="${x - 5}" cy="${y - 9}" r="4" fill="#ffc48a"/><circle cx="${x + 12}" cy="${y + 3}" r="5.500" fill="#ffc48a"/><circle cx="${x + 12}" cy="${y + 3}" r="2.500" fill="#fff0cf"/>`;
/** The corner of a QR code, 14 across. */
const corner = (x: number, y: number) => `<path d="M${x} ${y}h14v14h-14ZM${x + 3} ${y + 3}v8h8v-8ZM${x + 5} ${y + 5}h4v4h-4Z" fill-rule="evenodd"/>`;
/** Where the apps sit on a Home Screen, besides this one. */
const APPS: [number, number, string][] = [[48, 25, "#ffc64f"], [60, 25, "#3f8f8a"], [72, 25, "#fdf0ea"], [72, 38, "#d6504f"], [72, 50, "#8d78c9"], [48, 67, "#8d78c9"], [60, 67, "#ffc64f"], [72, 67, "#3f8f8a"]];

export const SIGNS = {
  play: { small: "Get it on", big: "Google Play", window: "M11 13 166 9 319 12 317 85 160 88 13 86Z", sky: ["#3a2a63", "#6b4a9c"], scene: `<g transform="rotate(-7 62 50)"><path d="M42 17 83 16 84 84 41 85Z" fill="#fdf0ea"/><path d="M46 22 79 21 80 79 45 80Z" fill="#c9688f"/>${`<g transform="translate(62.500 48) scale(.58)">${world(0, 0)}</g>`}<path d="M56 71H69V74H56Z" fill="#fdf0ea"/></g>` },
  web: { small: "Try it on", big: "the web", window: "M12 11 170 13 318 10 319 87 164 85 11 88Z", sky: ["#8d3f5e", "#c9688f"], scene: `<path d="M28 24 98 22 99 78 27 79Z" fill="#fdf0ea"/><path d="M32 36 94 35 95 74 31 75Z" fill="#3a2a63"/><circle cx="36" cy="30" r="2.500" fill="#d6504f"/><circle cx="44" cy="30" r="2.500" fill="#ffc64f"/><circle cx="52" cy="30" r="2.500" fill="#3f8f8a"/><clipPath id="screen"><path d="M32 36 94 35 95 74 31 75Z"/></clipPath><g clip-path="url(#screen)">${world(63, 62)}</g>` },
  move: { small: "Move your map", big: "to your phone", window: "M12 11 170 13 318 10 319 87 164 85 11 88Z", sky: ["#1f5f70", "#3f8f8a"], scene: `<g transform="rotate(5 62 49)"><path d="M35 23 88 21 89 76 34 77Z" fill="#1d154a" opacity=".3" transform="translate(3 4)"/><path d="M35 23 88 21 89 76 34 77Z" fill="#fdf0ea"/><g fill="#3a2a63">${corner(41, 28)}${corner(68, 28)}${corner(41, 56)}<path d="M59 28h4v5h-4ZM59 37h5v5h-5ZM41 46h6v5h-6ZM51 45h5v4h-5ZM76 46h6v5h-6ZM68 45h4v4h-4ZM59 65h4v5h-4ZM67 66h5v4h-5ZM77 65h5v5h-5ZM76 56h6v4h-6Z"/></g><circle cx="63" cy="55" r="8" fill="#f0a079"/><circle cx="63" cy="55" r="5.500" fill="#ffc48a"/><circle cx="63" cy="55" r="2.500" fill="#fff0cf"/></g>` },
  home: { small: "Add to your", big: "Home Screen", window: "M11 13 166 9 319 12 317 85 160 88 13 86Z", sky: ["#8d3f5e", "#c9688f"], scene: `<g transform="rotate(-6 64 50)"><path d="M40 15 88 14 89 86 39 87Z" fill="#fdf0ea"/><path d="M44 20 84 19 85 81 43 82Z" fill="#3a2a63"/>${APPS.map(([x, y, fill]) => `<path d="M${x} ${y}h9v9h-9Z" fill="${fill}"/>`).join("")}<path d="M47 38 69 37 70 60 48 61Z" fill="#fdf0ea"/><g transform="translate(58.500 49) scale(.36)">${world(0, 0)}</g></g>` },
} satisfies Record<string, Sign>;

/** A sign as a picture. Whatever holds it says what it does. */
export function picture(name: keyof typeof SIGNS, big: string = SIGNS[name].big) {
  const { small, window, sky, scene } = SIGNS[name], t = document.createElement("template"), id = `sign-${name}`;
  t.innerHTML = `<svg viewBox="4 3 324 94" class="sticker" aria-hidden="true"><defs><clipPath id="${id}"><path d="${window}"/></clipPath><linearGradient id="${id}-sky" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>
    <path d="${window}" fill="#fdf0ea" stroke="#fdf0ea" stroke-width="10" stroke-linejoin="round"/>
    <g clip-path="url(#${id})"><path d="${window}" fill="url(#${id}-sky)"/>${scene}</g>
    <text x="112" y="42" font-size="12.5" letter-spacing=".08em" fill="#ffe3b4">${small.toUpperCase()}</text><text x="111" y="72" font-size="28" letter-spacing=".01em" fill="#fdf0ea">${big}</text></svg>`;
  return t.content.firstElementChild!;
}
