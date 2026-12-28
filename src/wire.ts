/** What the page and the mailbox in `worker/` have agreed on. See docs/reference/sync.md. */
export const PROTOCOL = "everywhere-i-glow.1";
/** Offered along with `PROTOCOL` to make the mailbox if there isn't one. */
export const MAKE = "make";
/** The longest sealed map a mailbox takes, in characters: about 4,000 places. */
export const MOST = 128 * 1024;
/** Why the mailbox closed the connection. */
export const CLOSED = { refused: 4003, none: 4004, deleted: 4010, bad: 4013, busy: 4029 } as const;

export type ToMailbox = { put: string; rev: number } | { delete: true };
/** `rev` goes up by one with each map stored. Without a `map`, nothing has been stored yet. */
export type FromMailbox = { rev: number; map?: string; now: number } | { saved: number };
