/** Draws one piece for each value. */
export const each = <T>(all: T[], draw: (one: T, i: number) => string) => all.map(draw).join("");
/** A fir tree standing on x,y. */
export const fir = (x: number, y: number, s: number, fill: string) => `<path d="M0-30 7-17H4L11-6H-11L-4-17H-7ZM-2-6H2V0H-2Z" transform="translate(${x} ${y}) scale(${s})" fill="${fill}"/>`;
/** A palm tree standing on x,y. */
export const palm = (x: number, y: number, s: number, leaf: string, trunk: string) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-2.500 0-1-38H2L3 0Z" fill="${trunk}"/><path d="M0-38-8-46-19-44-24-34-13-38ZM0-38-13-36-19-24-9-29ZM0-38 8-46 19-44 24-34 13-38ZM0-38 13-36 19-24 9-29ZM0-38-5-49 1-56 6-48Z" fill="${leaf}"/><path d="M-7-43 0-46 7-43 8-36 0-33-8-36Z" fill="${leaf}"/></g>`;
