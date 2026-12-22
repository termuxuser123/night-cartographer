import { describe, expect, it } from "vitest";
import { outcomeOf, play, williamsHand, type Hand } from "./cola.js";

describe("the cola machine", () => {
  it("has William throw rock nearly always", () => {
    expect([0, 0.79, 0.8, 0.9, 0.999].map(williamsHand)).toEqual([0, 0, 1, 2, 2]);
  });

  it("knows who wins", () => {
    const table = ([0, 1, 2] as Hand[]).map((you) => ([0, 1, 2] as Hand[]).map((him) => outcomeOf(you, him)));
    expect(table).toEqual([
      ["draw", "william", "you"],
      ["you", "draw", "william"],
      ["william", "you", "draw"],
    ]);
  });

  it("takes turns with the lines", () => {
    expect(play(1, 0, 0)).toEqual({ outcome: "you", say: "Rock. My wife's not going to be happy about this.", mood: "sheepish" });
    expect(play(1, 0, 1).say).toBe("Rock. Don't tell accounting.");
    expect(play(2, 0, 0).say).toBe("Rock. All hail the minimum wage gods.");
    expect(play(2, 0, 3).say).toBe("Rock. House always wins. The house is me.");
    expect(play(0, 0, 5)).toMatchObject({ say: "Rock. We've both been up too long.", mood: "neutral" });
  });
});
