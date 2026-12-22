/** Whether this browser has been through the intro: kept in localStorage, which can throw (file://, private modes). */

export const SEEN_KEY = "nightdesk.introSeen";

export interface Seen {
  read(): boolean;
  /** True when the flag was kept. */
  write(): boolean;
}

/** `storage` is a getter because even reaching `localStorage` can throw. */
export function seenIn(storage: () => Pick<Storage, "getItem" | "setItem">): Seen {
  return {
    read() {
      try {
        return storage().getItem(SEEN_KEY) === "1";
      } catch {
        return false;
      }
    },
    write() {
      try {
        storage().setItem(SEEN_KEY, "1");
        return true;
      } catch {
        return false;
      }
    },
  };
}
