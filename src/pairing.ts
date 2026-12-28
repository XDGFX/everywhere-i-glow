/** What this device needs to sync, or null when it doesn't. The code opens the synced map, so it stays out of backups. */
type Pairing = {
  code: string;
  /** Which synced map the saved one goes with. */
  address: string;
  /** How far this device's clock is behind the mailbox's, in milliseconds. */
  behind: number;
};
export const KEY = "have-been.sync";

export let pairing: Pairing | null = null;
/** Reads it again, because another tab may have changed it. */
export function reread() {
  try { pairing = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { pairing = null; }
}
reread();
/** Throws if it can't be stored. */
export function pair(next: Pairing | null) {
  if (next) localStorage.setItem(KEY, JSON.stringify(next));
  else localStorage.removeItem(KEY);
  pairing = next;
}
/** The time, by the mailbox's clock while syncing. */
export const clock = () => Date.now() + (pairing?.behind ?? 0);
