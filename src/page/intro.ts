import { clockOf, shiftText, terminalHtml } from "./render.js";
import type { Report } from "./report.js";
import type { Sound } from "./sound.js";
import { isBadNight } from "./tour.js";

/** Night terminal, sunrise, phone, desk. It waits at the prompt for the visitor to run the command, then at the ringing phone until it is answered; Escape skips it. */

export interface HandAngles {
  readonly hour: number;
  readonly minute: number;
}

/** Where the clock's hands point at `HH:MM`, in degrees. */
export function handAngles(clock: string): HandAngles {
  const [hours = 0, minutes = 0] = clock.split(":").map(Number);
  return { hour: ((hours % 12) + minutes / 60) * 30, minute: minutes * 6 };
}

/** The hands from the shift's start to its end, always turning forward. */
export function clockTurn(start: string, end: string): { readonly from: HandAngles; readonly to: HandAngles } {
  const minutesOf = (clock: string): number => {
    const [h = 0, m = 0] = clock.split(":").map(Number);
    return h * 60 + m;
  };
  const passed = (minutesOf(end) - minutesOf(start) + 1440) % 1440;
  const from = handAngles(start);
  return { from, to: { hour: from.hour + passed / 2, minute: from.minute + passed * 6 } };
}

// Times in ms from the moment the visitor runs the command.
const ZOOM_AT = 500;
const SUNRISE_AT = 1000;
export const RING_AT = 4400;
/** The phone rings this long before it shows a missed call. */
export const MISSED_MS = 30_000;
/** The camera goes back into the monitor, which then reads CONNECTED for a beat before the desk fades in. */
export const ZOOM_IN_MS = 700;
export const CONNECTED_MS = 600;
const CONNECTED_TEXT = "CONNECTED · WILLIAM A., NIGHT DESK";
const MISSED_TEXT = "1 missed call";

type Frames = Keyframe[];
const fade = (from: number, to: number): Frames => [{ opacity: from }, { opacity: to }];
const move = (from: string, to: string): Frames => [{ transform: from }, { transform: to }];

/** What moves at sunrise: element, frames, delay and duration in ms. */
function sunriseSteps(start: string, end: string): [string, Frames, number, number][] {
  const { from, to } = clockTurn(start, end);
  const day = ["#wall-day", "#band-day", "#desk-day", "#vignette-day"].map((id): [string, Frames, number, number] => [id, fade(0, 1), 1900, 1300]);
  return [
    ["#stars", fade(0.7, 0), 0, 900],
    ["#moon", move("translateY(0)", "translateY(210px)"), 0, 1600],
    ["#sky-dawn", fade(0, 1), 100, 1100],
    ["#city-lights", fade(0.8, 0), 600, 900],
    ["#blinds-down", [{ transform: "scaleY(1)", opacity: 0.92 }, { transform: "scaleY(.1)", opacity: 0.92, offset: 0.8 }, { transform: "scaleY(.1)", opacity: 0 }], 900, 900],
    ["#blinds-up", fade(0, 1), 1500, 300],
    ["#sun", move("translateY(150px)", "translateY(0)"), 1100, 1600],
    ["#skyline", [{ fill: "#0b1222" }, { fill: "#7d8aa3" }], 1100, 1700],
    ["#sky-day", fade(0, 1), 1500, 1300],
    ["#lamp-glow", fade(1, 0), 1900, 90],
    ["#lamp-pool", fade(1, 0), 1900, 90],
    ["#lamp-bulb-off", fade(0, 1), 1900, 90],
    ["#window-frame", [{ fill: "#20252f" }, { fill: "#e9e2d5" }], 1900, 1300],
    ["#vignette-night", fade(1, 0), 1900, 1300],
    ["#sunlight", fade(0, 0.13), 2200, 1100],
    ...day,
    ["#clock-hour", move(`rotate(${from.hour}deg)`, `rotate(${to.hour}deg)`), 0, 3200],
    ["#clock-minute", move(`rotate(${from.minute}deg)`, `rotate(${to.minute}deg)`), 0, 3200],
    ["#monitor-night", fade(1, 0), 2600, 350],
    ["#monitor-day", fade(0, 1), 2750, 350],
  ];
}

function setText(root: ParentNode, selector: string, text: string): void {
  const node = root.querySelector(selector);
  if (node !== null) node.textContent = text;
}

function animate(root: ParentNode, selector: string, frames: Frames, delay: number, duration: number): void {
  root.querySelector(selector)?.animate(frames, { delay, duration, easing: "ease-in-out", fill: "both" });
}

/** Everything written in the scene comes from the report. */
export function dressScene(stage: ParentNode, report: Report): void {
  setText(stage, "#scene-shift", shiftText(report));
  setText(stage, "#scene-end", clockOf(report.facts.end, report));
  setText(stage, "#scene-verdict", report.summary.verdict.replace(/^An? /, "").replace(/\.$/, "").toUpperCase());
  stage.querySelector("#scene-verdict-box")?.setAttribute("fill", isBadNight(report) ? "#a83c28" : "#1f8a4c");
}

/** Shrinks the terminal onto the monitor in the scene. */
function leaveTerminal(intro: HTMLElement, term: HTMLElement): void {
  const screen = intro.querySelector("#monitor-screen")?.getBoundingClientRect();
  const { innerWidth, innerHeight } = window;
  const small = screen === undefined ? "scale(.3)" : `translate(${screen.left}px, ${screen.top}px) scale(${screen.width / innerWidth}, ${screen.height / innerHeight})`;
  term.animate([{ transform: "none", opacity: 1 }, { transform: small, opacity: 1, offset: 0.85 }, { transform: small, opacity: 0 }], { duration: 600, easing: "ease-in", fill: "forwards" });
}

export interface ZoomTarget {
  /** Scale about `origin` (the screen's centre) that fills the window with the screen. */
  readonly scale: number;
  readonly origin: { readonly x: number; readonly y: number };
  /** Where that centre moves to: the window's centre. */
  readonly shift: { readonly x: number; readonly y: number };
}

/** How the camera frames the monitor's screen (`box`) in a window of `width` by `height`. An empty box, as in a page not laid out, gets a plain 4x. */
export function zoomTarget(box: { readonly left: number; readonly top: number; readonly width: number; readonly height: number }, width: number, height: number): ZoomTarget {
  const origin = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const scale = box.width > 0 && box.height > 0 ? Math.min(width / box.width, height / box.height) : 4;
  return { scale, origin, shift: { x: width / 2 - origin.x, y: height / 2 - origin.y } };
}

/** The camera moves from the desk into the monitor. */
function enterMonitor(intro: HTMLElement, stage: HTMLElement): void {
  const box = intro.querySelector("#monitor-screen")?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0, height: 0 };
  const { scale, origin, shift } = zoomTarget(box, window.innerWidth, window.innerHeight);
  stage.style.transformOrigin = `${origin.x}px ${origin.y}px`;
  stage.animate([{ transform: "none" }, { transform: `translate(${shift.x}px, ${shift.y}px) scale(${scale})` }], { duration: ZOOM_IN_MS, easing: "ease-in", fill: "forwards" });
}

export interface IntroOptions {
  readonly report: Report;
  readonly scene: string;
  readonly sound: Sound;
  /** Reduced motion: no sunrise, just a short fade to the desk. */
  readonly calm: boolean;
  readonly onDone: () => void;
}

export interface IntroControls {
  /** Runs the command: the intro goes on from the prompt; nothing moves before this. */
  play(): void;
  /** Ends the intro now, played or not. */
  skip(): void;
}

export const FADE_MS = 400;

/** The scene's clock hands, set still (not animated) to where the shift began. */
function setHands(stage: ParentNode, start: string, end: string): void {
  const { from } = clockTurn(start, end);
  for (const [selector, angle] of [["#clock-hour", from.hour], ["#clock-minute", from.minute]] as const) {
    const hand = stage.querySelector<SVGElement>(selector);
    if (hand !== null) hand.style.transform = `rotate(${angle}deg)`;
  }
}

/**
 * Lays out the intro's first frame, still, and returns what starts or ends it; `onDone` runs once, when it ends or is skipped.
 * Null when the page lacks the parts, and then `onDone` has already run.
 */
export function prepareIntro(intro: HTMLElement, { report, scene, sound, calm, onDone }: IntroOptions): IntroControls | null {
  const stage = intro.querySelector<HTMLElement>("#stage");
  const term = intro.querySelector<HTMLElement>("#term");
  const answer = intro.querySelector<HTMLElement>("#answer");
  const doc = intro.ownerDocument;
  if (stage === null || term === null || answer === null) {
    onDone();
    return null;
  }
  stage.innerHTML = scene;
  dressScene(stage, report);
  term.innerHTML = terminalHtml(report);
  const startShift = clockOf(report.facts.start, report);
  const endShift = clockOf(report.facts.end, report);
  setHands(stage, startShift, endShift);

  let over = false;
  let ringing = false;
  let answered = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const later = (ms: number, run: () => void): void => {
    timers.push(setTimeout(run, ms));
  };
  const finish = (): void => {
    if (over) return;
    over = true;
    for (const timer of timers) clearTimeout(timer);
    doc.removeEventListener("keydown", onKey, true);
    doc.removeEventListener("click", onClick, true);
    sound.play((s) => s.ringStop());
    intro.remove();
    onDone();
  };
  /** The phone starts to ring, and keeps on until it is answered or 30 s pass. */
  const ring = (): void => {
    ringing = true;
    intro.classList.add("ringing");
    setText(stage, "#phone-count", "1");
    answer.hidden = false;
    sound.play((s) => s.ringStart());
    later(MISSED_MS, () => {
      if (answered) return;
      intro.classList.remove("ringing");
      const count = stage.querySelector("#phone-count");
      count?.setAttribute("font-size", "10");
      count?.setAttribute("x", "224");
      setText(stage, "#phone-count", MISSED_TEXT);
      sound.play((s) => s.ringStop());
    });
  };
  /** Picks up: the ring stops, a beep, the camera goes into the monitor, CONNECTED for a beat, then the desk. */
  const pickUp = (): void => {
    if (over || !ringing || answered) return;
    answered = true;
    intro.classList.remove("ringing");
    answer.hidden = true;
    sound.play((s) => {
      s.ringStop();
      s.beep();
    });
    const toDesk = (): void => {
      intro.animate(fade(1, 0), { duration: FADE_MS, easing: "ease-out", fill: "forwards" });
      later(FADE_MS, finish);
    };
    if (calm) {
      toDesk();
      return;
    }
    enterMonitor(intro, stage);
    sound.play((s) => s.zoom("in"));
    later(ZOOM_IN_MS, () => {
      setText(stage, "#mon-call", CONNECTED_TEXT);
      for (const id of ["#mon-who", "#mon-prompt"]) stage.querySelector(id)?.setAttribute("opacity", "0");
    });
    later(ZOOM_IN_MS + CONNECTED_MS, toDesk);
  };
  // Once the command is run: Escape skips, Enter picks up the phone, and other keys do nothing. Buttons and links keep their own Enter.
  const onKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      finish();
    } else if (event.key === "Enter" && !(event.target instanceof Element && event.target.closest("a, button"))) {
      event.preventDefault();
      pickUp();
    }
  };
  // The phone and its button pick up and "Skip intro" skips; the mute toggle and the links work as they are.
  const onClick = (event: MouseEvent): void => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("#answer, #phone")) {
      event.stopPropagation();
      pickUp();
    } else if (target?.closest("[data-skip-hint]")) {
      event.stopPropagation();
      finish();
    }
  };
  return {
    play() {
      if (over) return;
      intro.classList.remove("waiting");
      term.classList.add("ran");
      term.querySelector("#term-hint")?.remove();
      doc.addEventListener("keydown", onKey, true);
      doc.addEventListener("click", onClick, true);
      if (calm) {
        term.hidden = true;
        ring();
        return;
      }
      later(ZOOM_AT, () => {
        leaveTerminal(intro, term);
        sound.play((s) => s.zoom("out"));
      });
      later(SUNRISE_AT, () => {
        for (const [selector, frames, delay, duration] of sunriseSteps(startShift, endShift)) animate(stage, selector, frames, delay, duration);
        sound.play((s) => { s.blinds(0.9); s.birds(6, 3); });
      });
      later(SUNRISE_AT + 200, () => { term.hidden = true; });
      later(RING_AT, ring);
    },
    skip: finish,
  };
}
