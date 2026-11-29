// What api.library.shutterSeconds answers, for the tests: "1/250", "2.5s" or a
// bare number read as seconds; null without a usable speed. Core owns the real
// one and tests it.

import type { ExifData } from "../safelight";

const SHUTTER = /^(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?s?$/;

export function shutterSeconds(exif: Pick<ExifData, "shutterSpeed">): number | null {
  const match = exif.shutterSpeed ? SHUTTER.exec(exif.shutterSpeed.trim()) : null;
  if (!match) return null;
  const seconds = match[2] === undefined ? Number(match[1]) : Number(match[1]) / Number(match[2]);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}
