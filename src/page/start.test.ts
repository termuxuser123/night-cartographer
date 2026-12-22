// @vitest-environment happy-dom
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clockTurn, CONNECTED_MS, FADE_MS, handAngles, MISSED_MS, RING_AT, ZOOM_IN_MS, zoomTarget } from "./intro.js";
import { SEEN_KEY, seenIn, type Seen } from "./seen.js";
import { ANY_NIGHT, BAD_NIGHT, lineFor, quipFor } from "./signoffs.js";
import type { Sfx } from "./sound.js";
import { startPage, type StartOptions } from "./start.js";
import { dec22 } from "./test-report.js";
import { ALL_MOODS } from "./tour.js";

const site = (name: string): string => readFileSync(join(process.cwd(), "site", name), "utf8");
const LINKS = { report: "morning-report.md", onboarding: "onboarding.md" };
const $ = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector) as HTMLElement;
const text = (selector: string): string => $(selector).textContent ?? "";
const mode = (): string | undefined => $("#dock").dataset["mode"];
const dimmed = (): boolean => $("#view").classList.contains("dim") || document.querySelector(".lit") !== null;
const press = (key: string, on: Element = document.body, more: KeyboardEventInit = {}): boolean => on.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));

const fakeSfx = (): Sfx => ({ unlock: vi.fn(), setMuted: vi.fn(), zoom: vi.fn(), blinds: vi.fn(), birds: vi.fn(), lampClick: vi.fn(), shiftChime: vi.fn(), ringStart: vi.fn(), ringStop: vi.fn(), beep: vi.fn() });

/** A browser that has, or has not, been through the intro; `write` is spied on. */
const seenFlag = (value: boolean): Seen & { readonly write: ReturnType<typeof vi.fn<() => boolean>> } => ({ read: () => value, write: vi.fn(() => true) });

/** Opens the page as a returning visitor, who goes straight to the report; pass `seen: seenFlag(false)` for a first visit. */
function start(options: Partial<StartOptions> = {}): boolean {
  return startPage(document, { data: { NIGHTSHIFT_REPORT: dec22(), NIGHTSHIFT_LINKS: LINKS, NIGHTSHIFT_SCENE: site("assets/scene.svg") }, sfx: undefined, calm: true, random: () => 0, seen: seenFlag(true), ...options });
}

/** A first visit: the intro waits on its start card. */
const firstVisit = (options: Partial<StartOptions> = {}): Seen & { readonly write: ReturnType<typeof vi.fn<() => boolean>> } => {
  const seen = seenFlag(false);
  start({ calm: false, seen, ...options });
  return seen;
};
/** Runs the command at the prompt. */
const run = (): void => $("#run-handover").click();
/** The phone rings from RING_AT after the run; this is just past it. */
const RING_BY = RING_AT + 100;
/** Runs the command and lets the phone start ringing. */
const ringing = (options: Partial<StartOptions> = {}): ReturnType<typeof firstVisit> => {
  const seen = firstVisit(options);
  run();
  vi.advanceTimersByTime(RING_BY);
  return seen;
};

let page: AbortController;

beforeEach(() => {
  vi.useFakeTimers();
  // The page adds listeners to the document, which outlives a test.
  page = new AbortController();
  const add = document.addEventListener.bind(document);
  vi.spyOn(document, "addEventListener").mockImplementation((type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
    add(type, listener, { capture: options === true, signal: page.signal });
  });
  Element.prototype.animate = vi.fn() as unknown as Element["animate"];
  Element.prototype.scrollIntoView = vi.fn();
  document.body.innerHTML = (site("index.html").split("<body>")[1] ?? "").replace(/<script.*<\/script>/g, "");
});

afterEach(() => {
  page.abort();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("the intro", () => {
  it("shows a fact at once, binds the scene to the run, and waits at the ringing phone for the visitor", () => {
    const sfx = fakeSfx();
    firstVisit({ sfx });
    run();
    expect(text("#term")).toContain("38 runs were lost to the same error");
    expect(text("#scene-verdict")).toBe("BAD NIGHT");
    expect([text("#scene-shift"), text("#scene-end")]).toEqual(["05:44–13:44", "13:44"]);
    expect($("#page").hasAttribute("inert")).toBe(true);
    vi.advanceTimersByTime(RING_AT - 1);
    expect($("#answer").hidden).toBe(true);
    expect(sfx.ringStart).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect($("#answer").hidden).toBe(false);
    expect($("#intro").classList.contains("ringing")).toBe(true);
    expect(text("#phone-count")).toBe("1");
    expect(sfx.ringStart).toHaveBeenCalledOnce();
    // Nobody answers it for a good while, and the phone does not answer itself.
    vi.advanceTimersByTime(MISSED_MS - 1);
    expect(document.querySelector("#intro")).not.toBeNull();
    expect(sfx.beep).not.toHaveBeenCalled();
    expect(sfx.zoom).not.toHaveBeenCalledWith("in");
    expect($("#page").hasAttribute("inert")).toBe(true);
  });

  it("keeps the ring going and shows a missed call after 30 seconds, with the button still there", () => {
    const sfx = fakeSfx();
    ringing({ sfx });
    expect(sfx.ringStop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(MISSED_MS - 100 - 1);
    expect(text("#phone-count")).toBe("1");
    expect(sfx.ringStop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(sfx.ringStop).toHaveBeenCalledOnce();
    expect(text("#phone-count")).toBe("1 missed call");
    expect($("#intro").classList.contains("ringing")).toBe(false);
    expect($("#answer").hidden).toBe(false);
    vi.advanceTimersByTime(MISSED_MS * 4);
    expect(document.querySelector("#intro")).not.toBeNull();
    // It can still be answered.
    $("#answer").click();
    expect(sfx.beep).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(ZOOM_IN_MS + CONNECTED_MS + FADE_MS);
    expect(document.querySelector("#intro")).toBeNull();
  });

  it.each([
    ["the button", () => $("#answer").click()],
    ["Enter", () => press("Enter")],
    ["a click on the phone", () => $("#phone").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))],
  ])("is answered with %s: ring stops, beep, zoom in, CONNECTED, then the desk", (_, answer) => {
    const sfx = fakeSfx();
    const seen = ringing({ sfx });
    const calls: string[] = [];
    vi.mocked(sfx.ringStop).mockImplementation(() => void calls.push("ringStop"));
    vi.mocked(sfx.beep).mockImplementation(() => void calls.push("beep"));
    vi.mocked(sfx.zoom).mockImplementation((d) => void calls.push(`zoom ${d}`));
    const stage = $("#stage");
    const animations = vi.mocked(Element.prototype.animate).mock;
    const before = animations.calls.length;
    answer();
    expect(calls).toEqual(["ringStop", "beep", "zoom in"]);
    expect($("#answer").hidden).toBe(true);
    expect($("#intro").classList.contains("ringing")).toBe(false);
    expect(animations.calls.length).toBe(before + 1);
    expect(animations.contexts[before]).toBe(stage);
    expect(animations.calls[before]?.[1]).toMatchObject({ duration: ZOOM_IN_MS });
    expect(stage.style.transformOrigin).not.toBe("");
    // The monitor reads CONNECTED once the zoom is in, and not before.
    vi.advanceTimersByTime(ZOOM_IN_MS - 1);
    expect(text("#mon-call")).toBe("1 CALL WAITING");
    vi.advanceTimersByTime(1);
    expect(text("#mon-call")).toBe("CONNECTED · WILLIAM A., NIGHT DESK");
    expect($("#mon-who").getAttribute("opacity")).toBe("0");
    vi.advanceTimersByTime(CONNECTED_MS - 1);
    expect(document.querySelector("#intro")).not.toBeNull();
    expect(animations.calls.length).toBe(before + 1);
    vi.advanceTimersByTime(1);
    expect(animations.calls[before + 1]?.[1]).toMatchObject({ duration: FADE_MS });
    expect(seen.write).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FADE_MS);
    expect(document.querySelector("#intro")).toBeNull();
    expect(seen.write).toHaveBeenCalledOnce();
    expect($("#page").hasAttribute("inert")).toBe(false);
    expect(mode()).toBe("tour");
    expect(calls).toEqual(["ringStop", "beep", "zoom in", "ringStop"]);
  });

  it("answers only once, and not before the phone rings", () => {
    const sfx = fakeSfx();
    firstVisit({ sfx });
    run();
    press("Enter");
    $("#phone").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(sfx.beep).not.toHaveBeenCalled();
    vi.advanceTimersByTime(RING_BY);
    press("Enter");
    press("Enter");
    $("#answer").click();
    expect(sfx.beep).toHaveBeenCalledOnce();
    expect(sfx.zoom).toHaveBeenCalledTimes(2);
  });

  it("ignores other keys, shortcuts and stray clicks, and leaves Enter on buttons and links alone", () => {
    ringing();
    press("x");
    press("Tab");
    press("Enter", document.body, { ctrlKey: true });
    press("Enter", $("#intro [data-mute]"));
    press("Enter", $("#intro [data-plain] a"));
    $("#intro [data-mute]").click();
    $("#term").click();
    $("#stage").click();
    expect(document.querySelector("#intro")).not.toBeNull();
    expect($("#answer").hidden).toBe(false);
    expect(vi.mocked(Element.prototype.animate).mock.calls.every((call) => (call[1] as KeyframeAnimationOptions).duration !== ZOOM_IN_MS)).toBe(true);
  });

  it("is skipped by Escape or the Skip intro button, with no zoom, at any point", () => {
    for (const skip of [() => press("Escape"), () => $("#intro [data-skip-hint]").click()]) {
      document.body.innerHTML = (site("index.html").split("<body>")[1] ?? "").replace(/<script.*<\/script>/g, "");
      const sfx = fakeSfx();
      firstVisit({ sfx });
      run();
      vi.advanceTimersByTime(RING_BY);
      vi.mocked(Element.prototype.animate).mockClear();
      skip();
      expect(document.querySelector("#intro")).toBeNull();
      expect(sfx.ringStop).toHaveBeenCalled();
      expect(sfx.zoom).not.toHaveBeenCalledWith("in");
      expect(sfx.beep).not.toHaveBeenCalled();
      expect(Element.prototype.animate).not.toHaveBeenCalled();
      expect(text("#live")).toContain("Rough night: 37 PRs");
      expect(mode()).toBe("tour");
    }
  });

  it("stops the ring when skipped while it rings, and never opens the desk twice", () => {
    const sfx = fakeSfx();
    const seen = ringing({ sfx });
    press("Escape");
    expect(sfx.ringStop).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(MISSED_MS * 2);
    expect(sfx.ringStop).toHaveBeenCalledOnce();
    expect(seen.write).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does the zoom's maths: the screen fills the window and its centre goes to the window's centre", () => {
    const { scale, origin, shift } = zoomTarget({ left: 100, top: 50, width: 400, height: 200 }, 1000, 800);
    expect(scale).toBe(2.5);
    expect(origin).toEqual({ x: 300, y: 150 });
    expect(shift).toEqual({ x: 200, y: 250 });
    expect(zoomTarget({ left: 0, top: 0, width: 0, height: 0 }, 1000, 800).scale).toBe(4);
    expect(zoomTarget({ left: 0, top: 0, width: 100, height: 0 }, 1000, 800).scale).toBe(4);
  });

  it("goes on to the desk when its parts are missing", () => {
    $("#answer").remove();
    const seen = firstVisit();
    expect(mode()).toBe("tour");
    expect(document.querySelector("#intro")).toBeNull();
    expect(seen.write).toHaveBeenCalledOnce();
  });

  it("turns the clock forward from start to end", () => {
    expect(handAngles("15:30")).toEqual({ hour: 105, minute: 180 });
    expect(clockTurn("23:00", "01:00")).toEqual({ from: { hour: 330, minute: 0 }, to: { hour: 390, minute: 720 } });
  });
});

describe("the start card", () => {
  const animated = (): number => vi.mocked(Element.prototype.animate).mock.calls.length;

  it("is the terminal prompt: the command waits typed, with a cursor, and nothing moves or types until a press", () => {
    firstVisit();
    expect($("#intro").hidden).toBe(false);
    expect($("#intro").classList.contains("waiting")).toBe(true);
    expect([...document.querySelectorAll("#start button")].map((b) => b.textContent)).toEqual(["Run handover", "Skip to the report"]);
    expect($("#run-handover").classList.contains("primary")).toBe(true);
    expect(document.activeElement).toBe($("#run-handover"));
    expect(text("#term")).toContain("38 runs were lost to the same error");
    expect(text("#term-hint")).toBe("Press Enter to hand over · Esc to skip to the report");
    expect(text("#typed")).toBe("handover");
    expect(document.querySelector("#cursor-term")).not.toBeNull();
    expect(text("#scene-verdict")).toBe("BAD NIGHT");
    expect($("#clock-hour").style.transform).toMatch(/^rotate\(/);
    expect($("#page").hasAttribute("inert")).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(animated()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(text("#typed")).toBe("handover");
    expect($("#answer").hidden).toBe(true);
    expect(document.querySelector("#intro")).not.toBeNull();
  });
  it("says the lost runs once in the terminal: the counts line only adds what the verdict line did not", () => {
    firstVisit();
    const lines = [...document.querySelectorAll("#term p")].map((p) => p.textContent);
    expect(lines[0]).toBe("A bad night. 38 runs were lost to the same error, and the run budget ran out at 12:00.");
    expect(lines[1]).toBe("37 PRs to review, 5 calls for you.");
    expect(text("#term").match(/38 runs/g)).toHaveLength(1);
  });
  it("ignores other keys at the prompt, and the click on the terminal, without typing them in", () => {
    firstVisit();
    press("x");
    press("a");
    press("Enter", document.body, { ctrlKey: true });
    $("#term").click();
    expect(document.querySelector("#start")).not.toBeNull();
    expect(text("#typed")).toBe("handover");
    expect(vi.getTimerCount()).toBe(0);
    expect(animated()).toBe(0);
  });
  it("stops the cursor and keeps the typed line when the command runs", () => {
    firstVisit();
    expect($("#term").classList.contains("ran")).toBe(false);
    run();
    expect($("#term").classList.contains("ran")).toBe(true);
    expect(document.querySelector("#term-hint")).toBeNull();
    expect(text("#typed")).toBe("handover");
  });
  it("turns sound on and plays the intro with it when the command runs", () => {
    const sfx = fakeSfx();
    firstVisit({ sfx });
    expect(sfx.unlock).not.toHaveBeenCalled();
    run();
    expect(sfx.unlock).toHaveBeenCalledOnce();
    expect(sfx.setMuted).toHaveBeenLastCalledWith(false);
    expect(document.querySelector("#start")).toBeNull();
    expect($("#intro [data-mute]").textContent).toBe("Sound on");
    vi.advanceTimersByTime(RING_BY);
    expect(sfx.zoom).toHaveBeenCalledWith("out");
    expect(sfx.birds).toHaveBeenCalled();
    expect(sfx.ringStart).toHaveBeenCalledOnce();
    expect(text("#typed")).toBe("handover");
    expect(animated()).toBeGreaterThan(0);
  });
  it.each([
    ["focused on the button", () => press("Enter", $("#run-handover"))],
    ["anywhere else", () => press("Enter")],
  ])("runs the command on Enter %s, with sound, and not twice", (_, enter) => {
    const sfx = fakeSfx();
    firstVisit({ sfx });
    expect(enter()).toBe(false);
    expect(sfx.unlock).toHaveBeenCalledOnce();
    expect(document.querySelector("#start")).toBeNull();
    // Enter now picks up the phone, not the command again: it does nothing before the ring.
    vi.advanceTimersByTime(RING_AT - 1);
    press("Enter");
    expect(sfx.beep).not.toHaveBeenCalled();
    expect(document.querySelector("#intro")).not.toBeNull();
  });
  it("leaves sound off when skipped with the button, and goes to the report", () => {
    const sfx = fakeSfx();
    const seen = firstVisit({ sfx });
    $("#skip-report").click();
    expect(sfx.unlock).not.toHaveBeenCalled();
    expect(document.querySelector("#intro")).toBeNull();
    expect($("#page").hasAttribute("inert")).toBe(false);
    expect(mode()).toBe("tour");
    expect($("[data-mute]").textContent).toBe("Sound off");
    expect(seen.write).toHaveBeenCalledOnce();
    expect(animated()).toBe(0);
  });
  it("skips on Escape and keeps Enter on the skip button, the plain links and the sound toggle", () => {
    const sfx = fakeSfx();
    firstVisit({ sfx });
    press("Enter", $("#skip-report"));
    press("Enter", $("#intro [data-mute]"));
    press("Enter", document.body, { metaKey: true });
    expect(document.querySelector("#start")).not.toBeNull();
    expect(press("Escape")).toBe(false);
    expect(document.querySelector("#intro")).toBeNull();
    expect(sfx.unlock).not.toHaveBeenCalled();
    press("Enter");
    expect(sfx.unlock).not.toHaveBeenCalled();
  });
  it("keeps the sound toggle working on the card, in the intro and on the desk", () => {
    const sfx = fakeSfx();
    firstVisit({ sfx });
    $("#intro [data-mute]").click();
    expect(sfx.unlock).toHaveBeenCalledOnce();
    expect($("#intro [data-mute]").textContent).toBe("Sound on");
    $("#skip-report").click();
    expect($("#page [data-mute]").textContent).toBe("Sound on");
    $("#page [data-mute]").click();
    expect($("#page [data-mute]").textContent).toBe("Sound off");
    expect(sfx.setMuted).toHaveBeenLastCalledWith(true);
  });
  it("runs the command by itself when the card is missing, and still waits for the phone to be answered", () => {
    $("#start").remove();
    firstVisit();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    vi.advanceTimersByTime(RING_BY + MISSED_MS);
    expect(document.querySelector("#intro")).not.toBeNull();
    press("Enter");
    vi.advanceTimersByTime(ZOOM_IN_MS + CONNECTED_MS + FADE_MS);
    expect(document.querySelector("#intro")).toBeNull();
  });
  it("opens the page when the intro lacks its parts", () => {
    $("#stage").remove();
    const seen = firstVisit();
    expect(document.querySelector("#intro")).toBeNull();
    expect($("#page").hasAttribute("inert")).toBe(false);
    expect(seen.write).toHaveBeenCalledOnce();
  });
  it("writes the seen flag only once the phone is answered and the desk opens", () => {
    const seen = firstVisit();
    run();
    vi.advanceTimersByTime(RING_BY + MISSED_MS);
    expect(seen.write).not.toHaveBeenCalled();
    $("#answer").click();
    vi.advanceTimersByTime(ZOOM_IN_MS + CONNECTED_MS + FADE_MS);
    expect(seen.write).toHaveBeenCalledOnce();
    expect(mode()).toBe("tour");
  });
  it("goes straight to the report for a returning visitor, with a Replay intro link", () => {
    start();
    expect(document.querySelector("#intro")).toBeNull();
    expect($("#page").hasAttribute("inert")).toBe(false);
    expect([...document.querySelectorAll(".tools a")].map((a) => a.textContent)).toEqual(["Plain report", "Onboarding", "Replay intro"]);
    expect(document.querySelectorAll("[data-replay-intro]")).toHaveLength(1);
  });
  it("has no replay link without a scene to play", () => {
    start({ data: { NIGHTSHIFT_REPORT: dec22(), NIGHTSHIFT_LINKS: LINKS } });
    expect(document.querySelector("[data-replay-intro]")).toBeNull();
    expect(document.querySelector("#intro")).toBeNull();
  });
  it("replays the intro on request, once at a time, and leaves the tour alone", () => {
    const sfx = fakeSfx();
    const seen = seenFlag(true);
    start({ calm: false, sfx, seen });
    expect(mode()).toBe("tour");
    $("#skip").click();
    const replay = $("[data-replay-intro]");
    const opened = vi.spyOn(HTMLElement.prototype, "focus");
    replay.click();
    expect($("#intro").hidden).toBe(false);
    expect(document.querySelector("#start")).toBeNull();
    expect($("#page").hasAttribute("inert")).toBe(true);
    expect(text("#term")).toContain("38 runs were lost to the same error");
    expect(document.querySelectorAll("#intro [data-plain] a")).toHaveLength(2);
    replay.click();
    expect(document.querySelectorAll("#intro")).toHaveLength(1);
    // A replay has no card: it runs the command at once, and waits for the phone like the first time.
    vi.advanceTimersByTime(RING_BY + MISSED_MS);
    expect(text("#typed")).toBe("handover");
    expect(document.querySelector("#intro")).not.toBeNull();
    press("Enter");
    vi.advanceTimersByTime(ZOOM_IN_MS + CONNECTED_MS + FADE_MS);
    expect(document.querySelector("#intro")).toBeNull();
    expect($("#page").hasAttribute("inert")).toBe(false);
    expect(seen.write).not.toHaveBeenCalled();
    expect(opened.mock.contexts.some((el) => (el as HTMLElement).tagName === "MAIN")).toBe(true);
    expect(mode()).not.toBe("tour");
    $("[data-replay-intro]").click();
    expect($("#intro").hidden).toBe(false);
  });
  it("replays with the sound as the reader left it", () => {
    const sfx = fakeSfx();
    start({ calm: false, sfx });
    $("#page [data-mute]").click();
    $("[data-replay-intro]").click();
    expect($("#intro [data-mute]").textContent).toBe("Sound on");
    vi.advanceTimersByTime(RING_BY);
    expect(sfx.ringStart).toHaveBeenCalledOnce();
  });
  it("keeps the card for reduced motion; the phone rings, and answering it is a short fade with no zoom or sunrise", () => {
    const sfx = fakeSfx();
    const seen = seenFlag(false);
    start({ calm: true, sfx, seen });
    expect($("#run-handover")).toBe(document.activeElement);
    expect(animated()).toBe(0);
    run();
    expect(sfx.unlock).toHaveBeenCalledOnce();
    expect(animated()).toBe(0);
    expect($("#answer").hidden).toBe(false);
    expect(sfx.ringStart).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(MISSED_MS * 2);
    expect(document.querySelector("#intro")).not.toBeNull();
    $("#answer").click();
    expect(sfx.beep).toHaveBeenCalledOnce();
    expect(sfx.zoom).not.toHaveBeenCalled();
    expect(animated()).toBe(1);
    expect(vi.mocked(Element.prototype.animate).mock.calls[0]?.[1]).toMatchObject({ duration: FADE_MS });
    expect(document.querySelector("#intro")).not.toBeNull();
    vi.advanceTimersByTime(FADE_MS);
    expect(document.querySelector("#intro")).toBeNull();
    expect(seen.write).toHaveBeenCalledOnce();
    expect(mode()).toBe("tour");
    expect(animated()).toBe(1);
  });
  it("lets Escape skip the reduced-motion intro", () => {
    start({ calm: true, seen: seenFlag(false) });
    run();
    press("Escape");
    expect(document.querySelector("#intro")).toBeNull();
    expect(animated()).toBe(0);
  });
});

describe("the seen flag", () => {
  const storage = (): Storage & { items: Map<string, string> } => {
    const items = new Map<string, string>();
    return { items, getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) } as unknown as Storage & { items: Map<string, string> };
  };
  it("is kept under nightdesk.introSeen", () => {
    const store = storage();
    const seen = seenIn(() => store);
    expect(SEEN_KEY).toBe("nightdesk.introSeen");
    expect(seen.read()).toBe(false);
    expect(seen.write()).toBe(true);
    expect(store.items.get("nightdesk.introSeen")).toBe("1");
    expect(seen.read()).toBe(true);
    expect(seenIn(() => store).read()).toBe(true);
  });
  it("reads an unrelated value as not seen", () => {
    const store = storage();
    store.setItem(SEEN_KEY, "0");
    expect(seenIn(() => store).read()).toBe(false);
  });
  it("shrugs off a storage that throws, on reading and on writing", () => {
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
    const seen = seenIn(() => broken);
    expect(seen.read()).toBe(false);
    expect(seen.write()).toBe(false);
  });
  it("shrugs off a localStorage that cannot even be reached", () => {
    const seen = seenIn(() => { throw new DOMException("denied", "SecurityError"); });
    expect(seen.read()).toBe(false);
    expect(seen.write()).toBe(false);
  });
  it("still plays the intro and finishes it when storage throws", () => {
    const seen = seenIn(() => { throw new Error("denied"); });
    start({ calm: false, seen });
    expect($("#start")).not.toBeNull();
    $("#skip-report").click();
    expect(document.querySelector("#intro")).toBeNull();
    expect(mode()).toBe("tour");
  });
  it("opens straight on the report once a skipped intro was remembered", () => {
    const store = storage();
    const seen = seenIn(() => store);
    start({ calm: false, seen });
    $("#skip-report").click();
    document.body.innerHTML = (site("index.html").split("<body>")[1] ?? "").replace(/<script.*<\/script>/g, "");
    start({ calm: false, seen: seenIn(() => store) });
    expect(document.querySelector("#intro")).toBeNull();
    expect(mode()).toBe("tour");
  });
});
describe("the page", () => {
  it("keeps its own message when there is no report", () => {
    expect(start({ data: {} })).toBe(false);
    expect(text("#view")).toContain("npm run site");
  });

  it("always shows the plain copies and mute, and plays sound only when asked", () => {
    const sfx = fakeSfx();
    start({ sfx });
    expect([...document.querySelectorAll(".tools a")].map((a) => a.getAttribute("href"))).toEqual(["morning-report.md", "onboarding.md", "#replay-intro"]);
    expect(sfx.unlock).not.toHaveBeenCalled();
    const mute = $(".tools [data-mute]");
    mute.click();
    expect([mute.textContent, mute.getAttribute("aria-pressed")]).toEqual(["Sound on", "true"]);
    mute.click();
    expect(mute.textContent).toBe("Sound off");
    expect(sfx.setMuted).toHaveBeenLastCalledWith(true);
  });

  it("has a target for every tab, and no plain links when there are no copies", () => {
    start({ data: { NIGHTSHIFT_REPORT: dec22() } });
    const targets = [...document.querySelectorAll("#nav a")].map((a) => a.getAttribute("href")?.slice(1) ?? "");
    expect([...document.querySelectorAll("#nav a")].map((a) => a.textContent)).toEqual(["Postcard", "To review", "What went wrong", "Your call"]);
    expect(targets).toEqual(["postcard", "ready", "around", "your-call"]);
    expect(targets.every((id) => document.getElementById(id) !== null)).toBe(true);
    expect(document.querySelectorAll(".tools a")).toHaveLength(0);
  });
});

describe("the tour", () => {
  it("goes stop by stop and leaves nothing dimmed", () => {
    start();
    expect(dimmed()).toBe(true);
    const seen: string[] = [];
    while (mode() === "tour") {
      seen.push(document.querySelector(".lit")?.id ?? "");
      $("#next").click();
    }
    expect(seen).toEqual(["postcard", "look-first", "around", "human", "your-call", "postcard", "postcard"]);
    expect(dimmed()).toBe(false);
    expect($("#face").hasAttribute("disabled")).toBe(false);
  });

  it("finishes a line before going on, and goes back", () => {
    start({ calm: false, data: { NIGHTSHIFT_REPORT: dec22() } });
    vi.advanceTimersByTime(100);
    expect(text("#line").length).toBeLessThan(text("#live").length);
    $("#next").click();
    expect(text("#line")).toBe(text("#live"));
    $("#next").click();
    expect(text("#live")).toContain("PR #52");
    $("#back").click();
    expect(text("#live")).toContain("Rough night");
    expect($("#back").hasAttribute("disabled")).toBe(true);
  });

  it.each(["skip button", "s", "Escape"])("un-dims after Skip all: %s", (how) => {
    start();
    if (how === "skip button") $("#skip").click();
    else press(how);
    expect([mode(), dimmed()]).toEqual(["reading", false]);
    $("#face").click();
    expect(mode()).toBe("chat");
    $("#replay").click();
    expect(mode()).toBe("tour");
  });

  it("works from the keyboard and leaves other keys and controls alone", () => {
    start();
    press("ArrowRight");
    press(" ");
    expect(document.querySelector(".lit")?.id).toBe("around");
    press("ArrowLeft");
    expect(document.querySelector(".lit")?.id).toBe("look-first");
    expect(press("Enter", $("#next"))).toBe(true);
    expect(press("q")).toBe(true);
    expect(press("s", document.body, { metaKey: true })).toBe(true);
    expect(document.querySelector(".lit")?.id).toBe("look-first");
  });

  it("pauses when the reader looks around, and resumes where it was", () => {
    start();
    $("#next").click();
    $('#nav a[href="#your-call"]').click();
    expect([dimmed(), text("#next")]).toEqual([false, "Resume"]);
    expect($('#nav a[href="#your-call"]').getAttribute("aria-current")).toBe("true");
    $("#next").click();
    expect(document.querySelector(".lit")?.id).toBe("look-first");
    $("#ready summary").click();
    expect(dimmed()).toBe(false);
    $("#nav").click();
    expect(text("#next")).toBe("Resume");
  });
});

describe("the sign-off and the portrait quips", () => {
  const face = (): string => document.querySelector("#face img")?.getAttribute("src") ?? "";
  const lastStop = (): string => {
    while (text("#next") !== "Finish") $("#next").click();
    return text("#live");
  };

  it("says one date-picked bad-night line at the end of the tour, before the catchphrase", () => {
    start();
    const said: string[] = [];
    while (mode() === "tour") {
      said.push(text("#live"));
      $("#next").click();
    }
    expect(said.slice(-2)).toEqual([lineFor(BAD_NIGHT, "2026-12-22"), "Welp, time to sleep!"]);
    expect(ANY_NIGHT).not.toContain(said.at(-2));
  });

  it("is the same line every time the page is made again", () => {
    start();
    const first = $("#view").innerHTML;
    document.body.innerHTML = (site("index.html").split("<body>")[1] ?? "").replace(/<script.*<\/script>/g, "");
    start();
    expect($("#view").innerHTML).toBe(first);
    expect(lastStop()).toBe("Welp, time to sleep!");
  });

  it("is labelled for people who cannot see it, and reachable by keyboard", () => {
    start();
    expect($("#face").tagName).toBe("BUTTON");
    expect($("#face").getAttribute("aria-label")).toBe("Talk to William");
    expect($("#face").hasAttribute("tabindex")).toBe(false);
  });

  it("cycles through the any-night pool from the date's place, and swaps neutral and sip faces", () => {
    start();
    $("#skip").click();
    const said: string[] = [];
    const faces: string[] = [];
    for (let i = 0; i < ANY_NIGHT.length + 1; i++) {
      $("#face").click();
      said.push(text("#live"));
      faces.push(face());
    }
    expect(said).toEqual(Array.from({ length: ANY_NIGHT.length + 1 }, (_, n) => quipFor("2026-12-22", n)));
    expect(said.at(-1)).toBe(said[0]);
    expect(mode()).toBe("chat");
    expect(faces.slice(0, 2).map((f) => f.split("/").at(-1)?.split("-")[0])).toEqual(["neutral", "sip"]);
    expect(text("#line")).toBe(said.at(-1));
  });

  it("works from the keyboard, with Enter on the portrait", () => {
    start();
    $("#skip").click();
    expect(press("Enter", $("#face"))).toBe(false);
    expect(text("#live")).toBe(quipFor("2026-12-22", 0));
    press("Enter", $("#face"));
    expect(text("#live")).toBe(quipFor("2026-12-22", 1));
    press("a", $("#face"));
    expect(text("#live")).toBe(quipFor("2026-12-22", 1));
    expect(press("Enter")).toBe(true);
    expect(press("s")).toBe(true);
    expect(mode()).toBe("chat");
  });

  it("does nothing while the tour is running", () => {
    start();
    expect($("#face").hasAttribute("disabled")).toBe(true);
    const before = [text("#live"), face(), mode()];
    $("#face").click();
    press("Enter", $("#face"));
    expect([text("#live"), face(), mode()]).toEqual(before);
    $("#next").click();
    $("#face").click();
    expect(text("#live")).toContain("PR #52");
  });

  it("does nothing during the cola game", () => {
    start();
    $("#skip").click();
    $("#machine").click();
    const before = text("#live");
    $("#face").click();
    expect([text("#live"), mode()]).toEqual([before, "game"]);
  });

  it("closes back to reading, and the cola machine still works from it", () => {
    start();
    $("#skip").click();
    $("#face").click();
    $("#machine").click();
    expect(mode()).toBe("game");
    $("#leave").click();
    $("#face").click();
    $("#close").click();
    expect([mode(), document.activeElement?.id, dimmed()]).toEqual(["reading", "face", false]);
    expect(text("#live")).toBe("");
  });

  it("starts the tour again from the box", () => {
    start();
    $("#skip").click();
    $("#face").click();
    $("#replay").click();
    expect([mode(), text("#live")]).toEqual(["tour", expect.stringContaining("Rough night")]);
    expect(document.activeElement?.id).toBe("next");
  });
});

describe("the cola machine", () => {
  it("plays by click and key, keeps the cans, and goes back to an undimmed desk", () => {
    const sfx = fakeSfx();
    start({ sfx });
    $(".tools [data-mute]").click();
    $("#skip").click();
    $("#machine").click();
    expect(mode()).toBe("game");
    $('[data-hand="1"]').click();
    expect(text("#line")).toBe("Rock. My wife's not going to be happy about this.");
    expect(sfx.lampClick).toHaveBeenCalledOnce();
    press("s");
    expect(text("#line")).toBe("Rock. House always wins. The house is me.");
    expect(press("x")).toBe(true);
    for (let i = 0; i < 8; i++) press("p");
    expect($("#cans").childElementCount).toBe(6);
    press("Escape");
    expect([mode(), dimmed()]).toEqual(["reading", false]);
    $("#machine").click();
    $("#leave").click();
    expect(mode()).toBe("reading");
    expect($("#cans").childElementCount).toBe(6);
  });

  it("needs the page's own elements", () => {
    $("#machine").remove();
    expect(() => start()).toThrow("index.html has no #machine");
  });
});

describe("the spotlight", () => {
  const current = (): string | null => document.querySelector('#nav a[aria-current]')?.textContent ?? null;

  it("rings a line and keeps its sheet lit, and marks the tab that holds it", () => {
    start();
    expect([document.querySelector(".lit")?.id, current(), document.querySelector(".holds")]).toEqual(["postcard", "Postcard", null]);
    $("#next").click();
    const row = $(".lit");
    expect([row.id, row.tagName, row.classList.contains("look")]).toEqual(["look-first", "LI", true]);
    expect(row.closest(".sheet")?.id).toBe("ready");
    expect($("#ready").classList.contains("holds")).toBe(true);
    expect($("#ready").classList.contains("lit")).toBe(false);
    expect([$("#view").classList.contains("dim"), current()]).toEqual([true, "To review"]);
    expect(row.querySelector("details")?.hasAttribute("open")).toBe(true);
    expect(row.querySelector(".note")?.textContent).toBe("high risk: database migrations");
    $("#next").click();
    expect([$(".lit").id, document.querySelector(".holds"), current()]).toEqual(["around", null, "What went wrong"]);
    $("#next").click();
    expect(current()).toBe("What went wrong");
    $("#next").click();
    expect([$(".lit").id, $(".lit").tagName, current()]).toEqual(["your-call", "SECTION", "Your call"]);
    expect($("#your-call").querySelectorAll(".slip")).toHaveLength(5);
  });

  it("puts everything back with Skip all, and scrolls to the middle of the screen without smoothing when calm", () => {
    start();
    $("#next").click();
    expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith({ block: "center", behavior: "auto" });
    $("#skip").click();
    expect([document.querySelector(".lit"), document.querySelector(".holds"), $("#view").classList.contains("dim"), current()]).toEqual([null, null, false, "Postcard"]);
  });

  it("scrolls smoothly when motion is allowed", () => {
    start({ calm: false });
    $("#next").click();
    $("#next").click();
    expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith({ block: "center", behavior: "smooth" });
  });
});

describe("William's faces", () => {
  const face = (): string => document.querySelector("#face img")?.getAttribute("src") ?? "";
  const faceIn = (mood: string): string => `assets/william/${mood}-3.svg`;

  it("starts on a vector face, and the tour only ever shows vector faces of the night's eyebags", () => {
    expect(face()).toBe("assets/william/neutral-2.svg");
    start();
    const seen: string[] = [];
    while (mode() === "tour") {
      seen.push(face());
      $("#next").click();
    }
    expect(seen[0]).toBe(faceIn("frazzled"));
    expect(seen.at(-1)).toBe(faceIn("sigh"));
    expect(seen.every((src) => /^assets\/william\/[a-z]+-3\.svg$/.test(src))).toBe(true);
    expect(face()).toBe(faceIn("neutral"));
  });

  it("shows the cola machine's reactions with the same portrait", () => {
    start();
    $("#skip").click();
    $("#machine").click();
    const faces = [1, 0, 2].map((hand) => {
      $(`[data-hand="${hand}"]`).click();
      return face();
    });
    expect(faces).toEqual([faceIn("sheepish"), faceIn("neutral"), faceIn("sip")]);
    $("#leave").click();
    expect(face()).toBe(faceIn("neutral"));
  });

  it("draws the brand in pixel letters", () => {
    start();
    expect($("#brand svg").getAttribute("aria-label")).toBe("Night desk");
  });
});

describe("the site's files", () => {
  const moods = [...ALL_MOODS];
  const css = site("style.css");

  it("has every face as a vector, and no pixel William anywhere", () => {
    const files = readdirSync(join(process.cwd(), "site/assets/william")).sort();
    expect(files).toEqual(moods.flatMap((m) => [1, 2, 3].map((n) => `${m}-${n}.svg`)).sort());
    expect(files).toHaveLength(18);
    expect(site("index.html")).not.toMatch(/\.png|yawn/);
    expect(site("index.html")).toContain('rel="icon" type="image/svg+xml" href="assets/william/neutral-2.svg"');
    expect(site("index.html")).toContain('<button id="face"');
  });

  it("sets one body font, Courier Prime, with its licence", () => {
    for (const file of ["CourierPrime-Regular.ttf", "CourierPrime-Bold.ttf", "CourierPrime-Italic.ttf", "OFL.txt"]) expect(existsSync(join(process.cwd(), "site/assets/fonts", file))).toBe(true);
    expect(css).toContain('font-family: "Courier Prime"');
    expect(css).not.toMatch(/Georgia|DejaVu/);
  });

  it("keeps crisp pixels only where the art is pixel art, and uses the approved palette", () => {
    expect(css).not.toMatch(/(^|\n)\s*img\s*\{/);
    expect(css.match(/image-rendering: pixelated/g)).toHaveLength(2);
    for (const colour of ["#2e4a3f", "#ffffff", "#1c2541", "#4f7cac", "#c9d7e8", "#b8312f", "#ffe45c", "#6b7280", "#c9a66b"]) expect(css).toContain(colour);
    expect(css).not.toMatch(/#(3f6f6d|f8efd8|efe2c2)/i);
  });
});

describe("main", () => {
  it("starts the page from what the data scripts left on window", async () => {
    vi.stubGlobal("NIGHTSHIFT_REPORT", dec22());
    vi.stubGlobal("SFX", fakeSfx());
    await import("./main.js");
    expect(document.title).toBe("Morning report, 2026-12-22");
    $("#skip").click();
    $("#machine").click();
    $('[data-hand="0"]').click();
    expect(text("#live")).toMatch(/^(Rock|Paper|Scissors)\. /);
    vi.unstubAllGlobals();
  });
});
