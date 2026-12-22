import { seenIn } from "./seen.js";
import type { Sfx } from "./sound.js";
import { startPage, type PageData } from "./start.js";

// assets/sfx.js is a classic script: its `const SFX` is a global name, not a property of window.
declare const SFX: Sfx;

startPage(document, {
  data: window as PageData,
  sfx: typeof SFX === "undefined" ? undefined : SFX,
  calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
  seen: seenIn(() => localStorage),
  random: () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32,
});
