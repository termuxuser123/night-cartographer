import { INVITE, play, type Hand } from "./cola.js";
import { pixelText } from "./html.js";
import { deskHtml, facePath, navHtml } from "./render.js";
import type { Report } from "./report.js";
import { sectionsOf } from "./sections.js";
import { quipFor } from "./signoffs.js";
import type { Sound } from "./sound.js";
import { moodOf, tourOf, type Mood } from "./tour.js";

/** The desk after the intro: William's tour, then free reading, and the cola machine. */

export interface DeskOptions {
  readonly report: Report;
  readonly sound: Sound;
  /** No typing, no smooth scrolling. */
  readonly calm: boolean;
  /** From 0 up to 1, for William's hand. */
  readonly random: () => number;
}

export interface Desk {
  startTour(): void;
}

/** "chat" is reading with William's box open on a portrait quip. */
type Mode = "tour" | "reading" | "game" | "chat";

const MAX_CANS = 6;
const TYPE_MS = 24;

export function setUpDesk(doc: Document, { report, sound, calm, random }: DeskOptions): Desk {
  const find = (selector: string): HTMLElement => {
    const node = doc.querySelector<HTMLElement>(selector);
    if (node === null) throw new Error(`index.html has no ${selector}`);
    return node;
  };
  const [nav, main, view, dock, line, live, brand] = ["#nav", "main", "#view", "#dock", "#line", "#live", "#brand"].map(find) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  const [back, next, face, machine, cans] = ["#back", "#next", "#face", "#machine", "#cans"].map(find) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
  const portrait = find("#face img") as HTMLImageElement;
  const { eyebags } = moodOf(report);
  const sections = sectionsOf(report);
  brand.innerHTML = pixelText("Night desk", 3);
  view.innerHTML = deskHtml(report, sections);
  nav.innerHTML = navHtml(sections);
  // A stop needs its subject on the page.
  const stops = tourOf(report).filter((s) => doc.getElementById(s.on) !== null);

  let mode: Mode = "reading";
  let at = 0;
  let paused = false;
  let rounds = 0;
  let quips = 0;
  let typing: ReturnType<typeof setInterval> | undefined;
  let full = "";

  const stopTyping = (): void => {
    clearInterval(typing);
    typing = undefined;
    line.textContent = full;
  };
  const say = (text: string): void => {
    clearInterval(typing);
    full = text;
    live.textContent = text;
    if (calm) {
      stopTyping();
      return;
    }
    let shown = 0;
    line.textContent = "";
    typing = setInterval(() => {
      shown += 2;
      line.textContent = text.slice(0, shown);
      if (shown >= text.length) stopTyping();
    }, TYPE_MS);
  };
  const showFace = (mood: Mood): void => {
    portrait.src = facePath(mood, eyebags);
  };
  const setMode = (to: Mode): void => {
    mode = to;
    dock.dataset["mode"] = to;
    face.toggleAttribute("disabled", to !== "reading" && to !== "chat");
  };
  /** The tab whose sheets include `id` is the current one. */
  const markTab = (id: string): void => {
    for (const tab of nav.querySelectorAll("a")) {
      const current = (tab.dataset["covers"] ?? "").split(" ").includes(id);
      if (current) tab.setAttribute("aria-current", "true");
      else tab.removeAttribute("aria-current");
      if (current) nav.scrollLeft = tab.offsetLeft - nav.offsetLeft - 20;
    }
  };
  /** Rings what William talks about and dims the rest; a line inside a sheet keeps its sheet lit. */
  const light = (id: string | undefined): void => {
    for (const node of view.querySelectorAll(".lit, .holds")) node.classList.remove("lit", "holds");
    view.classList.toggle("dim", id !== undefined);
    const node = id === undefined ? null : doc.getElementById(id);
    if (node === null) return;
    node.classList.add("lit");
    node.closest(".sheet:not(.lit)")?.classList.add("holds");
    node.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  };
  const labelButtons = (): void => {
    next.textContent = paused ? "Resume" : at === stops.length - 1 ? "Finish" : "Next";
    back.toggleAttribute("disabled", at === 0);
  };
  const go = (to: number): void => {
    const stop = stops[to];
    if (stop === undefined) return;
    at = to;
    paused = false;
    setMode("tour");
    light(stop.on);
    markTab(stop.on);
    showFace(stop.mood);
    say(stop.say);
    labelButtons();
  };
  const read = (): void => {
    say("");
    stopTyping();
    light(undefined);
    setMode("reading");
    showFace("neutral");
  };
  const finish = (): void => {
    read();
    main.scrollTo({ top: 0 });
    markTab("postcard");
    main.focus({ preventScroll: true });
  };
  const forward = (): void => {
    if (paused) go(at);
    else if (typing !== undefined) stopTyping();
    else if (at < stops.length - 1) go(at + 1);
    else finish();
  };
  /** The reader looks around by themselves: nothing stays dimmed, and Resume goes on with the tour. */
  const wander = (): void => {
    if (mode !== "tour" || paused) return;
    paused = true;
    light(undefined);
    labelButtons();
  };
  const startGame = (): void => {
    setMode("game");
    showFace("neutral");
    say(INVITE);
    find('[data-hand="0"]').focus();
  };
  const throwHand = (hand: Hand): void => {
    const result = play(hand, random(), rounds);
    rounds += 1;
    showFace(result.mood);
    say(result.say);
    if (result.outcome !== "you") return;
    if (cans.childElementCount < MAX_CANS) cans.insertAdjacentHTML("beforeend", '<img alt="Night cola" src="assets/cola-can.svg" width="21" height="33">');
    sound.play((s) => s.lampClick());
  };
  const leaveGame = (): void => {
    read();
    machine.focus();
  };
  /** The next any-night line in the box. It never touches a tour or a game that is running. */
  const quip = (): void => {
    if (mode !== "reading" && mode !== "chat") return;
    setMode("chat");
    showFace(quips % 2 === 0 ? "neutral" : "sip");
    say(quipFor(report.date, quips));
    quips += 1;
  };

  back.addEventListener("click", () => go(Math.max(0, at - 1)));
  next.addEventListener("click", forward);
  find("#skip").addEventListener("click", finish);
  face.addEventListener("click", quip);
  face.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    // Stops the click the browser would add to this key, so the line is not said twice.
    event.preventDefault();
    quip();
  });
  find("#replay").addEventListener("click", () => {
    go(0);
    next.focus();
  });
  find("#close").addEventListener("click", () => {
    read();
    face.focus();
  });
  machine.addEventListener("click", startGame);
  find("#leave").addEventListener("click", leaveGame);
  for (const button of dock.querySelectorAll<HTMLElement>("[data-hand]")) button.addEventListener("click", () => throwHand(Number(button.dataset["hand"]) as Hand));
  main.addEventListener("click", wander);
  nav.addEventListener("click", (event) => {
    const id = (event.target as Element).closest("a")?.getAttribute("href")?.slice(1);
    if (id === undefined) return;
    wander();
    markTab(id);
  });

  const gameKey = (key: string): boolean => {
    const hand = ["r", "p", "s"].indexOf(key);
    if (key === "escape") leaveGame();
    else if (hand >= 0) throwHand(hand as Hand);
    return key === "escape" || hand >= 0;
  };
  const tourKey = (key: string, onControl: boolean): boolean => {
    if (key === "escape" || key === "s") finish();
    else if (key === "arrowright" || (!onControl && (key === "enter" || key === " "))) forward();
    else if (key === "arrowleft") go(Math.max(0, at - 1));
    else return false;
    return true;
  };
  doc.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || mode === "reading" || mode === "chat") return;
    const key = event.key.toLowerCase();
    const onControl = event.target instanceof Element && event.target.closest("a, button, summary") !== null;
    if (mode === "game" ? gameKey(key) : tourKey(key, onControl)) event.preventDefault();
  });

  read();
  return {
    startTour() {
      go(0);
      next.focus({ preventScroll: true });
    },
  };
}
