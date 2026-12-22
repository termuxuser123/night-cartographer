// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clockTurn, handAngles, INTRO_MS } from "./intro.js";
import type { Sfx } from "./sound.js";
import { startPage, type StartOptions } from "./start.js";
import { dec22 } from "./test-report.js";

const site = (name: string): string => readFileSync(join(process.cwd(), "site", name), "utf8");
const LINKS = { report: "morning-report.md", onboarding: "onboarding.md" };
const $ = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector) as HTMLElement;
const text = (selector: string): string => $(selector).textContent ?? "";
const mode = (): string | undefined => $("#dock").dataset["mode"];
const dimmed = (): boolean => $("#view").classList.contains("dim") || document.querySelector(".lit") !== null;
const press = (key: string, on: Element = document.body, more: KeyboardEventInit = {}): boolean => on.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));

const fakeSfx = (): Sfx => ({ unlock: vi.fn(), setMuted: vi.fn(), zoom: vi.fn(), blinds: vi.fn(), birds: vi.fn(), lampClick: vi.fn(), shiftChime: vi.fn(), ringStart: vi.fn(), ringStop: vi.fn(), beep: vi.fn() });

function start(options: Partial<StartOptions> = {}): boolean {
  return startPage(document, { data: { NIGHTSHIFT_REPORT: dec22(), NIGHTSHIFT_LINKS: LINKS, NIGHTSHIFT_SCENE: site("assets/scene.svg") }, sfx: undefined, calm: true, random: () => 0, ...options });
}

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
  it("shows a fact at once, binds the scene to the run, and ends by itself in under ten seconds", () => {
    const sfx = fakeSfx();
    start({ calm: false, sfx });
    $("#intro [data-mute]").click();
    expect(text("#term")).toContain("38 runs were lost to the same error");
    expect(text("#scene-verdict")).toBe("BAD NIGHT");
    expect([text("#scene-shift"), text("#scene-end")]).toEqual(["05:44–13:44", "13:44"]);
    expect($("#page").hasAttribute("inert")).toBe(true);
    vi.advanceTimersByTime(INTRO_MS - 1);
    expect(text("#typed")).toBe("handover");
    expect($("#answer").hidden).toBe(false);
    expect(sfx.ringStart).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1);
    expect(INTRO_MS).toBeLessThan(10_000);
    expect(document.querySelector("#intro")).toBeNull();
    expect($("#page").hasAttribute("inert")).toBe(false);
    expect(mode()).toBe("tour");
  });

  it("is skipped by any key, but not by Tab, shortcuts, or the controls that stay", () => {
    start({ calm: false });
    press("Tab");
    press("r", document.body, { ctrlKey: true });
    press("Enter", $("#intro [data-mute]"));
    $("#intro [data-mute]").click();
    expect(document.querySelector("#intro")).not.toBeNull();
    expect(press("x")).toBe(false);
    expect(document.querySelector("#intro")).toBeNull();
    expect(text("#live")).toContain("Rough night: 37 PRs");
  });

  it("is skipped by a click anywhere else", () => {
    start({ calm: false });
    $("#term").click();
    expect(document.querySelector("#intro")).toBeNull();
    vi.advanceTimersByTime(INTRO_MS);
    expect(text("#line")).toBe(text("#live"));
  });

  it("does not play for reduced motion", () => {
    start();
    expect(document.querySelector("#intro")).toBeNull();
    expect(text("#line")).toContain("Rough night");
  });

  it("goes on to the desk when its parts are missing", () => {
    $("#answer").remove();
    start({ calm: false });
    expect(mode()).toBe("tour");
  });

  it("turns the clock forward from start to end", () => {
    expect(handAngles("15:30")).toEqual({ hour: 105, minute: 180 });
    expect(clockTurn("23:00", "01:00")).toEqual({ from: { hour: 330, minute: 0 }, to: { hour: 390, minute: 720 } });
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
    expect([...document.querySelectorAll(".tools a")].map((a) => a.getAttribute("href"))).toEqual(["morning-report.md", "onboarding.md"]);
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
    expect(targets).toHaveLength(8);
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
    expect(seen).toEqual(["postcard", "look-first", "around", "human", "your-call", "postcard"]);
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
    $('#nav a[href="#docs"]').click();
    expect([dimmed(), text("#next")]).toEqual([false, "Resume"]);
    expect($('#nav a[href="#docs"]').getAttribute("aria-current")).toBe("true");
    $("#next").click();
    expect(document.querySelector(".lit")?.id).toBe("look-first");
    $("#ready summary").click();
    expect(dimmed()).toBe(false);
    $("#nav").click();
    expect(text("#next")).toBe("Resume");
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
