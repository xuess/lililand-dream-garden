import { isCoarsePointer } from "./utils.js";

const nav = typeof navigator !== "undefined" ? navigator : null;

/**
 * iPadOS 13+ can request the desktop site and report a Macintosh user agent.
 * In that case multi-touch support is the reliable signal that we are on iPad.
 */
export function isIPadDevice() {
  if (!nav) return false;
  const ua = nav.userAgent || "";
  if (/iPad/i.test(ua)) return true;
  const touchPoints = nav.maxTouchPoints || 0;
  const macLike = /Macintosh/i.test(ua) || nav.platform === "MacIntel";
  return macLike && touchPoints > 1;
}

export function isTouchFirst() {
  if (!nav) return false;
  const touchPoints = nav.maxTouchPoints || 0;
  if (touchPoints > 0) return true;
  return "ontouchend" in window || isCoarsePointer();
}

/**
 * Tablets get the dedicated iPad-style rendering profile. Android / other
 * large touch screens also benefit from the cheaper lighting and batching.
 */
export function isTabletDevice() {
  if (typeof window === "undefined") return false;
  if (isIPadDevice()) return true;
  if (!isCoarsePointer()) return false;
  const screenW = window.screen?.width || window.innerWidth;
  const screenH = window.screen?.height || window.innerHeight;
  return Math.min(screenW, screenH) >= 600;
}
