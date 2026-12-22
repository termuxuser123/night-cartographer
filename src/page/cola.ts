import type { Mood } from "./tour.js";

/** Rock, paper, scissors for a night cola. The cola does nothing. */

export const HANDS = ["Rock", "Paper", "Scissors"] as const;
export type Hand = 0 | 1 | 2;
export type Outcome = "william" | "you" | "draw";

export const INVITE = "Rock, paper, scissors. Winner gets a free cola.";

const LINES: Readonly<Record<Outcome, readonly string[]>> = {
  william: ["All hail the minimum wage gods.", "House always wins. The house is me."],
  you: ["My wife's not going to be happy about this.", "Don't tell accounting."],
  draw: ["We've both been up too long."],
};

const MOODS: Readonly<Record<Outcome, Mood>> = { william: "sip", you: "sheepish", draw: "neutral" };

/** William nearly always throws rock. `random` is from 0 up to 1. */
export function williamsHand(random: number): Hand {
  if (random < 0.8) return 0;
  return random < 0.9 ? 1 : 2;
}

export function outcomeOf(you: Hand, william: Hand): Outcome {
  if (you === william) return "draw";
  return (you - william + 3) % 3 === 1 ? "you" : "william";
}

/** One round; `round` counts from 0 and picks the line, so they take turns. */
export function play(you: Hand, random: number, round: number): { readonly outcome: Outcome; readonly say: string; readonly mood: Mood } {
  const william = williamsHand(random);
  const outcome = outcomeOf(you, william);
  const lines = LINES[outcome];
  return { outcome, say: `${HANDS[william]}. ${lines[round % lines.length] ?? ""}`, mood: MOODS[outcome] };
}
