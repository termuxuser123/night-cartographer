import { describe, expect, it } from "vitest";
import { ANY_NIGHT, BAD_NIGHT, dateSeed, lineFor, quipFor, signoffFor } from "./signoffs.js";

describe("the sign-off pools", () => {
  it("holds the lines of SIGNOFFS.md: six for any night, three for a bad one", () => {
    expect([ANY_NIGHT.length, BAD_NIGHT.length]).toEqual([6, 3]);
    expect(ANY_NIGHT[3]).toBe("The coffee machine and I are no longer on speaking terms.");
    expect(BAD_NIGHT[2]).toBe("Read the red ones first. Then maybe a coffee. Then the rest.");
  });

  it("keeps the facts out: no digits, no links", () => {
    for (const line of [...ANY_NIGHT.filter((l) => !l.includes("1987")), ...BAD_NIGHT]) expect(line).not.toMatch(/\d|https?:/);
  });
});

describe("picking a line from the date", () => {
  it("gives the same line for the same date, every time", () => {
    expect(signoffFor("2026-12-22", false)).toBe(signoffFor("2026-12-22", false));
    expect(dateSeed("2026-12-22")).toBe(dateSeed("2026-12-22"));
  });

  it("uses only the bad pool after a bad night, on any date", () => {
    for (let day = 1; day <= 28; day += 1) {
      const date = `2026-12-${String(day).padStart(2, "0")}`;
      expect(BAD_NIGHT).toContain(signoffFor(date, true));
      expect(ANY_NIGHT).toContain(signoffFor(date, false));
    }
  });

  it("uses more than one line over a month of nights", () => {
    const seen = new Set(Array.from({ length: 28 }, (_, i) => signoffFor(`2026-11-${String(i + 1).padStart(2, "0")}`, false)));
    expect(seen.size).toBeGreaterThan(1);
  });

  it("starts the quips at the date's own place and cycles through the whole pool", () => {
    const date = "2026-12-22";
    const lines = Array.from({ length: ANY_NIGHT.length + 1 }, (_, n) => quipFor(date, n));
    expect(lines[0]).toBe(signoffFor(date, false));
    expect(new Set(lines.slice(0, ANY_NIGHT.length))).toEqual(new Set(ANY_NIGHT));
    expect(lines.at(-1)).toBe(lines[0]);
  });

  it("gives an empty line for an empty pool", () => {
    expect(lineFor([], "2026-12-22")).toBe("");
  });
});
