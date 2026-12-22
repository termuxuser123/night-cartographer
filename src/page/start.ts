import { setUpDesk } from "./desk.js";
import { playIntro } from "./intro.js";
import { plainLinks } from "./render.js";
import type { Report, ReportLinks } from "./report.js";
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
}

/** Fills the page; false when there is no report, and then the page's own message stays. */
export function startPage(doc: Document, { data, sfx, calm, random }: StartOptions): boolean {
  const { NIGHTSHIFT_REPORT: report, NIGHTSHIFT_LINKS: links, NIGHTSHIFT_SCENE: scene } = data;
  const intro = doc.querySelector<HTMLElement>("#intro");
  if (report === undefined || intro === null) return false;
  const sound = makeSound(sfx);
  doc.title = `Morning report, ${report.date}`;
  for (const slot of doc.querySelectorAll("[data-plain]")) slot.innerHTML = plainLinks(links ?? { report: null, onboarding: null });
  const mutes = [...doc.querySelectorAll<HTMLElement>("[data-mute]")];
  for (const button of mutes) {
    button.addEventListener("click", () => {
      sound.toggle();
      for (const b of mutes) {
        b.textContent = sound.on ? "Sound on" : "Sound off";
        b.setAttribute("aria-pressed", String(sound.on));
      }
    });
  }
  const desk = setUpDesk(doc, { report, sound, calm, random });
  const page = doc.querySelector<HTMLElement>("#page");
  const open = (): void => {
    page?.removeAttribute("inert");
    desk.startTour();
  };
  if (calm || scene === undefined) {
    intro.remove();
    open();
    return true;
  }
  page?.setAttribute("inert", "");
  intro.hidden = false;
  playIntro(intro, { report, scene, sound, onDone: open });
  return true;
}
