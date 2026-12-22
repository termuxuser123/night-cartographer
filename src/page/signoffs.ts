/** William's sign-off lines, copied from guard/SIGNOFFS.md. Flavour only: no numbers, no claims about the night. */

export const ANY_NIGHT: readonly string[] = [
  "Whoever ordered the new night-shift uniforms picked the ugliest shade of violet I've ever seen.",
  "I left the terminal logs on your desk. And no, I didn't touch the breakroom pizza. It's been sitting there since 1987.",
  "Anyway, William signing off. I'm clocking out before the day crew starts asking weird questions.",
  "The coffee machine and I are no longer on speaking terms.",
  "If anyone asks, the chair was already broken.",
  "I watered the plant. It's plastic. We both needed it.",
];

export const BAD_NIGHT: readonly string[] = [
  "I'd stay and explain, but it's all in the log. Every bit of it. Sorry.",
  "I've had better nights. The plant has had better nights.",
  "Read the red ones first. Then maybe a coffee. Then the rest.",
];

/** A whole number from the night's date, the same every time the report is regenerated. */
export function dateSeed(date: string): number {
  let seed = 0;
  for (const char of date) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  return seed;
}

/** The line at `offset` steps from the night's own place in the pool. */
export function lineFor(pool: readonly string[], date: string, offset = 0): string {
  return pool[(dateSeed(date) + offset) % pool.length] ?? "";
}

/** The one sign-off line: from the bad pool after a bad night, else from the any-night pool. */
export const signoffFor = (date: string, bad: boolean): string => lineFor(bad ? BAD_NIGHT : ANY_NIGHT, date);

/** The `n`th portrait quip (from 0), cycling through the any-night pool. */
export const quipFor = (date: string, n: number): string => lineFor(ANY_NIGHT, date, n);
