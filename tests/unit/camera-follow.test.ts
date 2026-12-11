import { describe, expect, it } from 'vitest';
import { World } from '../../src/scene/world';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { newGame, type Point } from '../../src/game/types';
import type { ExplorationRegion } from '../../src/game/campaign/types';

/** Where the camera aims for a traveler at `point`, with the view pulled back to `radius`. */
function aim(region: ExplorationRegion, point: Point, radius?: number) {
  const state = newGame(),
    layout = campaignLayout(region)!;
  state.region = region;
  const fixture = Object.assign(Object.create(World.prototype), {
    state,
    layout,
    position: point,
    cameraAspectScale: 1,
    camera: { radius: radius ?? layout.camera.radius },
  });
  return { target: fixture.cameraTarget() as { x: number; z: number }, layout };
}

describe('camera follow near a region edge', () => {
  it('holds back from the edge at the usual height, as before', () => {
    const { target, layout } = aim('roadside-farm', { x: -13, z: 0 });
    expect(target.x).toBeCloseTo(-(layout.bounds.max - 9));
  });
  it('follows the traveler to the edge when zoomed all the way in', () => {
    const { layout } = aim('roadside-farm', { x: 0, z: 0 });
    const { target } = aim('roadside-farm', { x: -13, z: 0 }, layout.camera.min);
    expect(target.x).toBeCloseTo(-13);
  });
  it('follows the boat itself on the lake when zoomed in, and leans to the middle otherwise', () => {
    const boat = { x: -11.25, z: -8.125 };
    const usual = aim('galilee-water', boat).target;
    expect(usual.x).toBeCloseTo(boat.x * 0.65);
    const close = aim('galilee-water', boat, aim('galilee-water', boat).layout.camera.min).target;
    expect(close.x).toBeCloseTo(boat.x);
    expect(close.z).toBeCloseTo(boat.z + 2);
  });
});
