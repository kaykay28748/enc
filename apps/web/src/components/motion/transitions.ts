export const MOTION_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const PAGE_TRANSITION = {
  duration: 0.2,
  ease: MOTION_EASE,
} as const;

export const FAST_TRANSITION = {
  duration: 0.18,
  ease: MOTION_EASE,
} as const;

export const TACTILE_TAP = {
  scale: 0.985,
} as const;

export function clampProgress(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}
