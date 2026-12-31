import type { Point } from './types';

export interface ScreenRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
/** The reading panel, and the chatbox on the desktop frame, which a scene frames around. */
export interface ReadingRect extends ScreenRect {
  chatbox?: ScreenRect;
}

/** Shortest signed turn, including wraparound at north. */
export function angleDelta(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}
export function turnToward(from: number, to: number, dt: number, rate = 12): number {
  return from + angleDelta(from, to) * (1 - Math.exp(-Math.max(0, dt) * rate));
}
/** How a body brings itself round where it stands. */
export interface Turning {
  /** Radians per second at the most. */
  pace: number;
  /** Seconds it takes to come to that pace. */
  gathers: number;
  /** How sharply it slows for the last of the way: its pace there for each radian left. */
  slows: number;
}
/**
 * Someone standing, person or animal, brought round toward a heading: setting off into the turn
 * and easing out of it. `spin` is what the last such step gave, in radians per second.
 */
export function comeRound(
  from: number,
  spin: number,
  to: number,
  dt: number,
  { pace, gathers, slows }: Turning,
): { heading: number; spin: number } {
  const left = angleDelta(from, to),
    way = Math.sign(left),
    far = Math.abs(left);
  const now = Math.min(
    pace,
    Math.max(spin * way, 0) + (pace * Math.max(dt, 0)) / gathers,
    Math.max(far * slows, 0.4),
  );
  if (far <= now * dt) return { heading: from + left, spin: 0 };
  return { heading: from + way * now * dt, spin: way * now };
}
export function ease(t: number): number {
  const p = Math.max(0, Math.min(1, t));
  return p * p * (3 - 2 * p);
}
/** Choose an unobscured composition area with the title bar and screen edges reserved. */
export function compositionArea(width: number, height: number, panel?: ReadingRect): ScreenRect {
  const margin = Math.min(24, width * 0.035);
  const full = {
    left: margin,
    top: Math.min(86, height * 0.13),
    right: width - margin,
    bottom: height - margin,
  };
  if (!panel) return full;
  const candidates = [
    { ...full, right: Math.min(full.right, panel.left - margin) },
    { ...full, bottom: Math.min(full.bottom, panel.top - margin) },
    { ...full, left: Math.max(full.left, panel.right + margin) },
  ].filter((r) => r.right - r.left > 80 && r.bottom - r.top > 80);
  // What is framed is as tall as it is wide, so the shorter side says how near the camera comes.
  // By its square pixels the long strip over a talk won, and two people stood half as tall there.
  const wide = (r: ScreenRect) => r.right - r.left,
    tall = (r: ScreenRect) => r.bottom - r.top,
    room = (r: ScreenRect) => Math.min(wide(r), tall(r));
  const area =
    candidates.sort((a, b) => room(b) - room(a) || wide(b) * tall(b) - wide(a) * tall(a))[0] ??
    full;
  // A chatbox across most of the area's foot crops whatever stands in front, so the subject
  // sits above it while that still leaves a fair share of the screen.
  const chat = panel.chatbox;
  if (!chat || chat.top >= area.bottom) return area;
  const across = Math.min(area.right, chat.right) - Math.max(area.left, chat.left);
  const bottom = chat.top - margin;
  return across > (area.right - area.left) / 2 && bottom - area.top >= height * 0.45
    ? { ...area, bottom }
    : area;
}

/** Cosmetic time has a bounded step and never catches up after a hidden page. */
export class PresentationClock {
  elapsed = 0;
  advance(dt: number, active: boolean, reduced = false): number {
    if (active && !reduced && Number.isFinite(dt)) this.elapsed += Math.min(0.1, Math.max(0, dt));
    return reduced ? 0 : this.elapsed;
  }
  reset(): void {
    this.elapsed = 0;
  }
}

/** A shared deterministic profile for coherent, inexpensive stylized water. */
export function waterHeight(p: Point, time: number, strength: number): number {
  return (
    strength *
    (Math.sin(p.x * 0.56 + p.z * 0.31 - time * 1.2) * 0.62 +
      Math.sin(p.z * 0.85 - p.x * 0.17 + time * 0.72) * 0.24 +
      Math.sin(p.x * 1.6 + p.z * 0.8 - time * 1.9) * 0.14)
  );
}
export function noise(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
