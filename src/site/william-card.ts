import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { moodOf } from "../page/tour.js";
import type { MorningReportJson } from "../report/json.js";

/** Discord can't show an SVG, so the night's William face is also written as a PNG for the card's thumbnail. */

export const WILLIAM_CARD_FILE = "william-card.png";
export const WILLIAM_CARD_SIZE = 256;

/** The face the page shows for the whole night, as a path under `assets/`. */
export function faceFile(report: MorningReportJson): string {
  const { mood, eyebags } = moodOf(report);
  return join("william", `${mood}-${eyebags}.svg`);
}

/** The SVG drawn as a square PNG, `size` pixels on a side. */
export function svgToPng(svg: string, size: number = WILLIAM_CARD_SIZE): Buffer {
  return new Resvg(svg, { fitTo: { mode: "width", value: size }, font: { loadSystemFonts: false } }).render().asPng();
}

/** Writes `<siteDir>/assets/william-card.png` from the night's face; returns its path. */
export function writeWilliamCard(siteDir: string, report: MorningReportJson): string {
  const assets = join(siteDir, "assets");
  const to = join(assets, WILLIAM_CARD_FILE);
  writeFileSync(to, svgToPng(readFileSync(join(assets, faceFile(report)), "utf8")));
  return to;
}
