import { setUpDesk } from "./desk.js";
import { prepareIntro } from "./intro.js";
import { plainLinks } from "./render.js";
import type { Report, ReportLinks } from "./report.js";
import type { Seen } from "./seen.js";
import { makeSound, type Sfx } from "./sound.js";

/** What report-data.js and scene.js leave on `window`. */
export interface PageData {
  readonly NIGHTSHIFT_REPORT?: Report;
  readonly NIGHTSHIFT_LINKS?: ReportLinks;
  readonly NIGHTSHIFT_SCENE?: string;
}

export interface StartOptions {
  readonly data: PageData;
  readonly sfx: Sfx | undefined;
  readonly calm: boolean;
  readonly random: () => number;
  /** Whether this browser has already been through the intro. */
  readonly seen: Seen;
}

const REPLAY_LINK = '<a class="tool" href="#replay-intro" data-replay-intro>Replay intro</a>';
const NO_LINKS: ReportLinks = { report: null, onboarding: null };

/** Fills the page; false when there is no report, and then the page's own message stays. */
export function startPage(doc: Document, { data, sfx, calm, random, seen }: StartOptions): boolean {
  const { NIGHTSHIFT_REPORT: report, NIGHTSHIFT_LINKS: links, NIGHTSHIFT_SCENE: scene } = data;
  const intro = doc.querySelector<HTMLElement>("#intro");
  if (report === undefined || intro === null) return false;
  // Replays start from the intro as the page shipped it, before it is dressed.
  const template = intro.cloneNode(true) as HTMLElement;
  const sound = makeSound(sfx);
  const page = doc.querySelector<HTMLElement>("#page");
  doc.title = `Morning report, ${report.date}`;

  const fillLinks = (root: ParentNode): void => {
    for (const slot of root.querySelectorAll("[data-plain]")) {
      slot.innerHTML = plainLinks(links ?? NO_LINKS) + (scene !== undefined && slot.closest("#page") !== null ? REPLAY_LINK : "");
    }
  };
  const showSound = (): void => {
    for (const b of doc.querySelectorAll("[data-mute]")) {
      b.textContent = sound.on ? "Sound on" : "Sound off";
      b.setAttribute("aria-pressed", String(sound.on));
    }
  };
  const toggleSound = (): void => {
    sound.toggle();
    showSound();
  };
  fillLinks(doc);

  const desk = setUpDesk(doc, { report, sound, calm, random });
  let toured = false;
  let playing = false;
  const open = (): void => {
    playing = false;
    page?.removeAttribute("inert");
    if (toured) return;
    toured = true;
    desk.startTour();
  };
  /** Dresses `el` as the intro's first frame; null when the page lacks its parts, and then it is gone. */
  const mount = (el: HTMLElement, onDone: () => void): ReturnType<typeof prepareIntro> => {
    playing = true;
    page?.setAttribute("inert", "");
    el.hidden = false;
    el.classList.add("waiting");
    const controls = prepareIntro(el, { report, scene: scene ?? "", sound, calm, onDone });
    if (controls === null) el.remove();
    return controls;
  };

  doc.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("[data-mute]")) toggleSound();
    else if (target?.closest("[data-replay-intro]")) {
      event.preventDefault();
      if (!playing) replay();
    }
  });

  const replay = (): void => {
    const el = template.cloneNode(true) as HTMLElement;
    el.querySelector("#start")?.remove();
    doc.body.prepend(el);
    fillLinks(el);
    showSound();
    mount(el, () => {
      open();
      doc.querySelector<HTMLElement>("main")?.focus({ preventScroll: true });
    })?.play();
  };

  if (scene === undefined || seen.read()) {
    intro.remove();
    open();
    return true;
  }
  const controls = mount(intro, () => {
    seen.write();
    open();
  });
  const runHandover = intro.querySelector<HTMLElement>("#run-handover");
  const skipToReport = intro.querySelector<HTMLElement>("#skip-report");
  if (controls === null) return true;
  if (runHandover === null || skipToReport === null) {
    controls.play();
    return true;
  }
  const leave = (): void => doc.removeEventListener("keydown", onKey, true);
  const begin = (): void => {
    leave();
    intro.querySelector("#start")?.remove();
    if (!sound.on) toggleSound();
    controls.play();
  };
  const skip = (): void => {
    leave();
    controls.skip();
  };
  // The terminal waits at its prompt: Enter runs the command and Escape skips; other keys are ignored. A focused link or button keeps its own Enter.
  const onKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      skip();
    } else if (event.key === "Enter" && !(event.target instanceof Element && event.target.closest("a, [data-mute], #skip-report"))) {
      event.preventDefault();
      begin();
    }
  };
  runHandover.addEventListener("click", begin);
  skipToReport.addEventListener("click", skip);
  doc.addEventListener("keydown", onKey, true);
  runHandover.focus();
  return true;
}
