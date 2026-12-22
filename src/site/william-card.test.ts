import { cpSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { MorningReportJson } from "../report/json.js";
import { tempDir } from "../test-helpers.js";
import { WILLIAM_CARD_FILE, faceFile, svgToPng, writeWilliamCard } from "./william-card.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const verdict = (text: string): MorningReportJson => ({ summary: { verdict: text } }) as MorningReportJson;

/** Width and height from a PNG's header, after checking its signature. */
function pngSize(png: Buffer): { width: number; height: number } {
  expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

describe("William's face for the card", () => {
  it("is the face the page shows for the night", () => {
    expect(faceFile(verdict("A bad night."))).toBe(join("william", "frazzled-3.svg"));
    expect(faceFile(verdict("A rough night."))).toBe(join("william", "frazzled-3.svg"));
    expect(faceFile(verdict("A clean night."))).toBe(join("william", "sip-1.svg"));
    expect(faceFile(verdict("A mixed night."))).toBe(join("william", "neutral-2.svg"));
  });

  it("is drawn as a 256 by 256 PNG, whatever size the SVG says", () => {
    expect(pngSize(svgToPng(readFileSync(join(root, "site/assets/william/frazzled-3.svg"), "utf8")))).toEqual({ width: 256, height: 256 });
    expect(pngSize(svgToPng('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>'))).toEqual({ width: 256, height: 256 });
    expect(pngSize(svgToPng('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>', 64))).toEqual({ width: 64, height: 64 });
  });

  it("has a face for every mood the page can pick, and each one renders", () => {
    const faces = readdirSync(join(root, "site/assets/william"));
    for (const text of ["A bad night.", "A clean night.", "A mixed night.", "A quiet night."]) {
      expect(faces).toContain(faceFile(verdict(text)).replace(/^william[\\/]/, ""));
    }
    for (const face of faces) expect(pngSize(svgToPng(readFileSync(join(root, "site/assets/william", face), "utf8"))).width).toBe(256);
  });

  it("is written next to the other assets", () => {
    const site = tempDir();
    cpSync(join(root, "site", "assets", "william"), join(site, "assets", "william"), { recursive: true });
    const path = writeWilliamCard(site, verdict("A bad night."));
    expect(path).toBe(join(site, "assets", WILLIAM_CARD_FILE));
    expect(pngSize(readFileSync(path))).toEqual({ width: 256, height: 256 });
    expect(readFileSync(path).equals(svgToPng(readFileSync(join(site, "assets", "william", "frazzled-3.svg"), "utf8")))).toBe(true);
  });
});
