// One timeline for the HTML overlays, WebGL controller and reel compositor.
export const OPENING = Object.freeze({
  enter: 1.15,
  turn: 4.12,
  approach: 5.65,
  land: 7.45,
  end: 9.20
});
export const BOOT_MS = Math.round(OPENING.end * 1000);
const holds = {
  identity: 1250, channels: 1250, depart: 1450, hop: 900,
  compose: 1850, union: 2250, return: 780
};
export const transitionMs = beat => holds[beat] ?? holds.hop;
