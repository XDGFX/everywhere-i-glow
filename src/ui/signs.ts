const fir = (x: number, y: number, s: number, fill: string) => `<path d="M0-30 7-17H4L11-6H-11L-4-17H-7ZM-2-6H2V0H-2Z" transform="translate(${x} ${y}) scale(${s})" fill="${fill}"/>`;
const stars = (...at: [number, number][]) => at.map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" fill="#fdf0ea"/>`).join("");
/** A phone standing up, 32 by 54, with its screen from -12,-22 to 12,20. */
const phone = (x: number, y: number, turn: number, s: number, screen: string, inside: string) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})"><path d="M-16-27 16-28 17 26-15 27Z" fill="#1d154a" opacity=".35" transform="translate(3 3)"/><path d="M-16-27 16-28 17 26-15 27Z" fill="#fdf0ea"/><path d="M-12-22 12-23 13 20-11 21Z" fill="${screen}"/>${inside}</g>`;
const world = (y: number, s: number) => `<g transform="translate(0 ${y}) scale(${s})"><circle r="27" fill="#ffb08f" opacity=".35"/><circle r="21" fill="#5a56b8"/><path d="M-15-9-6-17 4-14 1-5-6-2-4 6-9 9-16 0ZM5-1 13-6 19 0 14 11 6 8Z" fill="#a58fd6"/><circle cx="-5" cy="-9" r="4" fill="#ffc48a"/><circle cx="12" cy="3" r="5.5" fill="#ffc48a"/><circle cx="12" cy="3" r="2.5" fill="#fff0cf"/></g>`;
/** The corner of a QR code, 14 across. */
const corner = (x: number, y: number) => `<path d="M${x} ${y}h14v14h-14ZM${x + 3} ${y + 3}v8h8v-8ZM${x + 5} ${y + 5}h4v4h-4Z" fill-rule="evenodd"/>`;
const QR = `<g transform="translate(50 42) rotate(-5) scale(.86)"><path d="M-27-27 27-28 28 27-26 28Z" fill="#1d154a" opacity=".35" transform="translate(3 3)"/><path d="M-27-27 27-28 28 27-26 28Z" fill="#fdf0ea"/><g fill="#3a2a63">${corner(-21, -21)}${corner(7, -21)}${corner(-21, 7)}<path d="M-3-21h4v5h-4ZM-3-12h5v5h-5ZM-21-3h6v5h-6ZM-11-4h5v4h-5ZM14-3h7v5h-7ZM6-4h4v4h-4ZM-3 16h4v5h-4ZM5 17h5v4h-5ZM15 16h6v5h-6ZM14 7h7v4h-7ZM-2 0h6v6h-6ZM4 8h5v5h-5Z"/></g></g>`;
const APPS = ["#ffc64f", "#3f8f8a", "#fdf0ea", "#d6504f", "", "#8d78c9", "#3f8f8a", "#ffc64f", "#d6504f"].map((fill, i) => fill && `<path d="M${-9.500 + (i % 3) * 7} ${-19 + Math.floor(i / 3) * 14}h5v5h-5Z" fill="${fill}"/>`).join("");

/** Pictures 176 wide and 80 high, apart from the last, which is by itself and so is 360 wide. */
const SIGNS = {
  play: { wide: 176, sky: ["#2b2262", "#a85f94"], scene: `${stars([22, 20], [44, 34], [60, 16], [122, 18], [140, 36], [156, 20])}<path d="M0 66 34 48 66 62 108 46 142 62 176 50V90H0Z" fill="#5a4796"/>${phone(88, 45, -7, 1.1, "#c9688f", world(-1, 0.42))}<path d="M0 76Q88 64 176 74V90H0Z" fill="#2b2262"/>${fir(28, 78, 0.8, "#1d154a")}${fir(42, 78, 0.55, "#1d154a")}${fir(146, 77, 0.75, "#1d154a")}` },
  move: { wide: 176, sky: ["#24707f", "#8fcfc4"], scene: `<path d="M0 62 48 48 96 64 176 46V90H0Z" fill="#3f8f8a"/>${QR}<path d="M80 32Q98 16 115 32" fill="none" stroke="#fdf0ea" stroke-width="2.5" stroke-dasharray=".5 6" stroke-linecap="round"/>${phone(132, 44, 6, 1, "#2b2262", world(-1, 0.4))}<path d="M0 78Q88 68 176 76V90H0Z" fill="#1f5f70"/>` },
  home: { wide: 360, sky: ["#5a4796", "#f3a38f"], scene: `<circle cx="256" cy="58" r="30" fill="#fff0cf" opacity=".25"/><circle cx="256" cy="58" r="20" fill="#fff0cf"/><path d="M0 70 48 48 96 66 150 44 214 68 286 46 360 64V90H0Z" fill="#9a6aa8"/>${phone(180, 45, -6, 1.15, "#3a2a63", `${APPS}${world(-2, 0.2)}`)}<path d="M0 76Q180 62 360 76V90H0Z" fill="#2b2262"/>${fir(40, 78, 1, "#1d154a")}${fir(60, 78, 0.7, "#1d154a")}${fir(306, 77, 0.9, "#1d154a")}${fir(326, 78, 0.65, "#1d154a")}` },
};

/** A sticker to press, cut like the one for donating. Whatever holds it says what it does. */
export function picture(name: keyof typeof SIGNS, label: string) {
  const { wide: w, sky, scene } = SIGNS[name], window = `M7 9 ${w * 0.52} 6 ${w - 6} 8 ${w - 7} 79 ${w * 0.47} 81 8 78Z`, half = label.length * 4.6 + 12, mid = w / 2, t = document.createElement("template");
  t.innerHTML = `<svg viewBox="0 0 ${w} 98" class="sticker" aria-hidden="true"><defs><clipPath id="sign-${name}"><path d="${window}"/></clipPath><linearGradient id="sign-${name}-sky" x2="0" y2="1"><stop stop-color="${sky[0]}"/><stop offset=".9" stop-color="${sky[1]}"/></linearGradient></defs>
    <path d="${window}" fill="#fdf0ea" stroke="#fdf0ea" stroke-width="9" stroke-linejoin="round"/>
    <g clip-path="url(#sign-${name})"><path d="M0 0H${w}V90H0Z" fill="url(#sign-${name}-sky)"/>${scene}</g>
    <path d="M${mid - half} 71 ${mid + half} 70 ${mid + half - 2} 93 ${mid - half + 2} 94Z" fill="#fdf0ea"/>
    <text x="${mid}" y="87" text-anchor="middle" font-size="12" fill="#3a2a63" letter-spacing=".06em">${label.toUpperCase()}</text></svg>`;
  return t.content.firstElementChild!;
}
