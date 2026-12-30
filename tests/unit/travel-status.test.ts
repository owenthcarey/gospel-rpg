import { afterEach, describe, expect, it, vi } from 'vitest';
import { NameSteps } from '../../src/ui/labels';
import { Interface } from '../../src/ui/interface';
import { approachName } from '../../src/content/region';
import { newGame, type Point } from '../../src/game/types';
import { routePlan, type RoutePlan } from '../../src/game/connection/routes';

afterEach(() => vi.unstubAllGlobals());

/** Exercise the actual frame and pause handoffs with only the unrelated layout surfaces stubbed. */
function studio(plan?: RoutePlan) {
  const resume = {
    hidden: true,
    disabled: false,
    textContent: 'Resume route',
    dataset: {} as Record<string, string>,
  };
  const cancel = { hidden: false, disabled: false, textContent: 'Cancel walk' };
  const travel = {
    hidden: true,
    querySelector: (selector: string) => (selector.includes('route-resume') ? resume : cancel),
  };
  const guidance = { textContent: '', title: '', scrollTop: 0 };
  const minimap = { update: vi.fn(), setPaused: vi.fn(), clearDestination: vi.fn() };
  const dom = { activeElement: null as object | null, hidden: false };
  const canvas = {
    focus: vi.fn(() => {
      dom.activeElement = canvas;
    }),
  };
  const nearby = {
    hidden: true,
    setAttribute: vi.fn(),
    focus: () => {
      dom.activeElement = nearby;
    },
  };
  const fixture = Object.assign(Object.create(Interface.prototype), {
    root: {
      dataset: {},
      inert: false,
      clientHeight: 900,
      clientWidth: 1440,
      querySelector: (selector: string) =>
        selector === '#travel-status' ? travel : selector === '#nearby-action' ? nearby : null,
    },
    routeGuidance: guidance,
    travelPlan: plan,
    labelNodes: new Map(),
    steps: new NameSteps(),
    hudReservations: [],
    toastNode: { hidden: true },
    trayTargets: new Set(),
    lastNearest: null,
    within: null,
    labels: { inert: false },
    hud: { inert: false, querySelectorAll: () => [] },
    panel: null,
    minimap,
    worldPaused: false,
    graphicsPaused: false,
    hints: { move: () => false },
    setHintsFaded: vi.fn(),
    updateTray: vi.fn(),
    setNoticeClearance: vi.fn(),
    reserveQuestNoticeSpace: vi.fn(),
    pauseWorldControls: vi.fn(),
  });
  vi.stubGlobal(
    'document',
    Object.assign(dom, {
      querySelector: (selector: string) => (selector === '#game-canvas' ? canvas : null),
    }),
  );
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 1),
  );
  const ui = fixture as Interface;
  const frame = (target?: Point, destination?: string, nearest: string | null = null) =>
    ui.frame({ x: -1, z: -3 }, [], -Math.PI / 2, nearest, destination, target);
  return { ui, frame, fixture, resume, cancel, travel, guidance, minimap, dom, canvas, nearby };
}

/** Frames keep coming for a while, as they do in play. */
function stand(frame: () => void, milliseconds: number) {
  const now = performance.now();
  const clock = vi.spyOn(performance, 'now');
  for (let t = 0; t <= milliseconds; t += 45) {
    clock.mockReturnValue(now + t);
    frame();
  }
  clock.mockRestore();
}
const savedRoute = () => {
  const state = newGame();
  state.connection.route = { target: 'olive' };
  return routePlan(state)!;
};

describe('active walk status', () => {
  it('raises no prompt on a chosen walk, for those passed or for what it leads to', () => {
    const { ui, frame, fixture, nearby } = studio();
    const at = { x: -7, z: -5 };
    // Someone beside the traveler as they set off goes on being offered while in reach.
    frame(undefined, undefined, 'ezra');
    frame(at, 'simon', 'ezra');
    expect(nearby.hidden).toBe(false);
    // Someone passed on the way is not, whether the walk is to a person or a spot of ground.
    frame(at, 'simon', 'miriam');
    expect(nearby.hidden).toBe(true);
    frame(at, undefined, 'ezra');
    expect(nearby.hidden).toBe(true);
    // The one walked to is not, on arriving nor in the frames before the talk opens.
    frame(at, 'simon', 'simon');
    expect(nearby.hidden).toBe(true);
    stand(() => frame(undefined, undefined, 'simon'), 90);
    expect(nearby.hidden).toBe(true);
    // However long the journey takes to save before it does.
    ui.setHandover(true);
    stand(() => frame(undefined, undefined, 'simon'), 900);
    ui.setHandover(false);
    expect(nearby.hidden).toBe(true);
    // Meeting them moves the journey on, which names everything afresh.
    fixture.lastNearest = null;
    fixture.panel = 'dialogue';
    stand(() => frame(undefined, undefined, 'simon'), 450);
    expect(nearby.hidden).toBe(true);
    // Afterward, or if the walk was given up beside them, they are within reach like anyone.
    fixture.panel = null;
    stand(() => frame(undefined, undefined, 'simon'), 270);
    expect(nearby.hidden).toBe(false);
    // Already offered when their walk begins, the prompt stays under the pointer that chose it.
    frame(at, 'simon', 'simon');
    expect(nearby.hidden).toBe(false);
  });

  it('raises no prompt when one long step both comes within reach and ends the walk', () => {
    const { ui, frame, nearby } = studio();
    // Where frames are few, nobody was within reach on the last frame of the walk.
    frame({ x: -7, z: -5 }, 'simon');
    frame(undefined, undefined, 'simon');
    expect(nearby.hidden).toBe(true);
    ui.setHandover(true);
    stand(() => frame(undefined, undefined, 'simon'), 900);
    ui.setHandover(false);
    expect(nearby.hidden).toBe(true);
    // Met without a walk before it, someone within reach is offered at once.
    frame();
    frame(undefined, undefined, 'miriam');
    expect(nearby.hidden).toBe(false);
  });

  it('describes an anonymous water course and its actual cancellation as steering', () => {
    const { frame, fixture, travel, resume, cancel, guidance, minimap } = studio();
    fixture.currentState = { ...newGame(), region: 'galilee-water' };
    const target = { x: 16, z: 12 };
    frame(target);
    expect(travel.hidden).toBe(false);
    expect(guidance.textContent).toBe('Steering to chosen point');
    expect(resume.hidden).toBe(true);
    expect(cancel).toEqual({ hidden: false, disabled: false, textContent: 'Cancel course' });
    expect(minimap.update.mock.calls.at(-1)?.at(-1)).toEqual(target);
  });

  it('shows an ordinary chosen point and Cancel only while an actual walk target exists', () => {
    const { frame, travel, resume, cancel, guidance, minimap } = studio();
    frame();
    expect(travel.hidden).toBe(true);
    const target = { x: -12, z: -3 };
    frame(target);
    expect(travel.hidden).toBe(false);
    expect(guidance.textContent).toBe('Walking to chosen point');
    expect(resume.hidden).toBe(true);
    expect(cancel).toEqual({ hidden: false, disabled: false, textContent: 'Cancel walk' });
    expect(minimap.update.mock.calls.at(-1)?.at(-1)).toEqual(target);
    // Both arrival and manual cancellation report an empty path through the next frame.
    frame();
    expect(travel.hidden).toBe(true);
    expect(guidance.textContent).toBe('');
    expect(minimap.update.mock.calls.at(-1)?.at(-1)).toBeUndefined();
  });

  it('clears an anonymous walk on pause before another world frame can arrive', () => {
    const { ui, frame, travel, resume, guidance, minimap, fixture } = studio();
    frame({ x: -12, z: -3 });
    ui.setWorldPaused(true);
    expect(fixture.activeWalkTarget).toBeUndefined();
    expect(travel.hidden).toBe(true);
    expect(guidance.textContent).toBe('');
    expect(resume.hidden).toBe(true);
    expect(minimap.clearDestination).toHaveBeenCalledOnce();
    ui.setWorldPaused(false);
    frame();
    expect(travel.hidden).toBe(true);
  });

  it('keeps the same cancellation control across land, lake, and landing frame handoffs', () => {
    const { frame, fixture, travel, cancel, guidance } = studio();
    fixture.currentState = newGame();
    const landState = fixture.currentState;
    frame({ x: -12, z: -3 });
    expect(cancel.textContent).toBe('Cancel walk');
    expect(travel.querySelector('[data-action="cancel-navigation"]')).toBe(cancel);
    fixture.currentState = { ...landState, region: 'galilee-water' };
    frame({ x: 16, z: 12 });
    expect(guidance.textContent).toBe('Steering to chosen point');
    expect(cancel.textContent).toBe('Cancel course');
    expect(travel.querySelector('[data-action="cancel-navigation"]')).toBe(cancel);
    fixture.currentState = { ...landState, region: 'reed-landing' };
    frame({ x: 4, z: 3 });
    expect(guidance.textContent).toBe('Walking to chosen point');
    expect(cancel.textContent).toBe('Cancel walk');
    expect(cancel.hidden).toBe(false);
    expect(cancel.disabled).toBe(false);
    expect(travel.querySelector('[data-action="cancel-navigation"]')).toBe(cancel);
  });

  it('retains the saved route and water cancellation name across pause and resume', () => {
    const plan = savedRoute();
    const { ui, frame, fixture, travel, cancel, resume, minimap } = studio(plan);
    fixture.currentState = { ...newGame(), region: 'galilee-water' };
    frame({ x: 16, z: 12 });
    ui.setWorldPaused(true);
    expect(cancel.textContent).toBe('Cancel course');
    expect(fixture.travelPlan).toBe(plan);
    expect(travel.hidden).toBe(false);
    expect(resume.hidden).toBe(false);
    expect(resume.textContent).toBe('Resume course');
    expect(minimap.clearDestination).toHaveBeenCalledOnce();
    ui.setWorldPaused(false);
    frame({ x: 17, z: 12 });
    expect(cancel.textContent).toBe('Cancel course');
    expect(cancel.hidden).toBe(false);
    expect(cancel.disabled).toBe(false);
    expect(fixture.travelPlan).toBe(plan);
  });

  it('does not describe a stale target as active while graphics are paused', () => {
    const { ui, frame, travel, guidance, fixture } = studio();
    frame({ x: -12, z: -3 });
    ui.setGraphicsPaused(true);
    expect(fixture.activeWalkTarget).toBeUndefined();
    expect(travel.hidden).toBe(true);
    expect(guidance.textContent).toBe('');
    frame({ x: -12, z: -3 });
    expect(fixture.activeWalkTarget).toBeUndefined();
    ui.setGraphicsPaused(false);
    expect(travel.hidden).toBe(true);
  });

  it('retains named approach text and hides Resume while approaching its saved destination', () => {
    const { frame, travel, resume, guidance } = studio(savedRoute());
    frame({ x: -7, z: -5 }, 'olive');
    expect(travel.hidden).toBe(false);
    expect(guidance.textContent).toBe('Approaching Olive grove');
    expect(resume.hidden).toBe(true);
    // A leading article falls to lowercase mid-sentence.
    frame({ x: -7, z: -5 }, 'landing');
    expect(guidance.textContent).toMatch(/^(.* · )?Approaching the landing$/);
    stand(frame, 270);
    expect(travel.hidden).toBe(false);
    expect(guidance.textContent).toBe('Olive grove · Your destination is in this region.');
    expect(resume.hidden).toBe(false);
    expect(resume.disabled).toBe(false);
  });

  it('never offers to resume a route in the moments before its walk begins and after it ends', () => {
    const { ui, frame, travel, resume, guidance } = studio(savedRoute());
    // Chosen on the map, the route is saved a few frames before the traveler sets off, or many.
    stand(frame, 90);
    expect(travel.hidden).toBe(true);
    ui.setHandover(true);
    stand(frame, 900);
    ui.setHandover(false);
    expect(travel.hidden).toBe(true);
    frame({ x: -7, z: -5 }, 'olive');
    expect(guidance.textContent).toBe('Approaching Olive grove');
    // They arrive a few frames before the route is put away.
    stand(frame, 90);
    expect(guidance.textContent).toBe('Approaching Olive grove');
    expect(resume.hidden).toBe(true);
    // A route left standing is offered soon enough.
    stand(frame, 270);
    expect(guidance.textContent).toBe('Olive grove · Your destination is in this region.');
    expect(resume.hidden).toBe(false);
  });

  it('never names a newly chosen route together with the walk it takes the place of', () => {
    for (const [target, words] of [
      ['landing', 'Approaching the landing'],
      [undefined, 'Walking to chosen point'],
    ] as const) {
      const { ui, frame, fixture, guidance } = studio();
      const at = { x: -7, z: -5 };
      frame(at, target);
      expect(guidance.textContent).toBe(words);
      // Chosen meanwhile, the route is saved before the traveler turns to it.
      ui.setHandover(true);
      fixture.travelPlan = savedRoute();
      stand(() => frame(at, target), 900);
      expect(guidance.textContent).toBe(words);
      frame(at, 'olive');
      expect(guidance.textContent).toBe('Approaching Olive grove');
      ui.setHandover(false);
      frame(at, 'olive');
      expect(guidance.textContent).toBe('Approaching Olive grove');
    }
  });

  it('keeps a saved destination resumable during an anonymous walk and after its interruption', () => {
    const { ui, frame, travel, resume, cancel, guidance } = studio(savedRoute());
    frame({ x: -12, z: -3 });
    expect(guidance.textContent).toBe('Olive grove · Walking to chosen point');
    expect(cancel.textContent).toBe('Cancel walk');
    expect(resume.hidden).toBe(false);
    expect(resume.disabled).toBe(false);
    ui.setWorldPaused(true);
    expect(travel.hidden).toBe(false);
    expect(guidance.textContent).toBe('Olive grove · Your destination is in this region.');
    expect(resume.hidden).toBe(false);
    // With no walk under way, the control only clears the saved route, and names it.
    expect(cancel.textContent).toBe('Cancel route');
  });

  it('preserves an unavailable saved route and its disabled Resume control', () => {
    const plan = { ...savedRoute(), available: false, message: 'There is no open route.' };
    const { frame, travel, resume, guidance } = studio(plan);
    stand(frame, 270);
    expect(travel.hidden).toBe(false);
    expect(guidance.textContent).toBe('Olive grove · There is no open route.');
    expect(resume.hidden).toBe(false);
    expect(resume.disabled).toBe(true);
  });
});

describe('nearby prompt focus handoff', () => {
  it('returns its owned focus to the canvas when the nearest prompt disappears', () => {
    const { frame, nearby, dom, canvas } = studio();
    frame(undefined, undefined, 'miriam');
    expect(nearby.hidden).toBe(false);
    nearby.focus();
    expect(dom.activeElement).toBe(nearby);
    frame();
    expect(nearby.hidden).toBe(true);
    expect(dom.activeElement).toBe(canvas);
    expect(canvas.focus).toHaveBeenCalledOnce();
  });

  it('leaves a different HUD control focused when the nearest prompt disappears', () => {
    const { frame, nearby, dom, canvas, cancel, travel } = studio();
    const target = { x: -12, z: -3 };
    // She is beside the traveler as the walk begins.
    frame(undefined, undefined, 'miriam');
    frame(target, undefined, 'miriam');
    expect(nearby.hidden).toBe(false);
    expect(travel.hidden).toBe(false);
    expect(cancel.hidden).toBe(false);
    expect(cancel.disabled).toBe(false);
    dom.activeElement = cancel;
    frame(target);
    expect(nearby.hidden).toBe(true);
    expect(travel.hidden).toBe(false);
    expect(cancel.hidden).toBe(false);
    expect(cancel.disabled).toBe(false);
    expect(dom.activeElement).toBe(cancel);
    expect(canvas.focus).not.toHaveBeenCalled();
  });

  it('keeps the same visible prompt focused when a different person becomes nearest', () => {
    const { frame, nearby, dom, canvas } = studio();
    frame(undefined, undefined, 'miriam');
    expect(nearby.hidden).toBe(false);
    nearby.focus();
    frame(undefined, undefined, 'ezra');
    expect(nearby.hidden).toBe(false);
    expect(dom.activeElement).toBe(nearby);
    expect(canvas.focus).not.toHaveBeenCalled();
  });

  it.each(['journal', 'work', 'worldPaused', 'graphicsPaused', 'hudInert', 'rootInert', 'hidden'])(
    'does not return focus to the canvas while %s blocks the world owner',
    (guard) => {
      const { frame, nearby, dom, canvas, fixture } = studio();
      frame(undefined, undefined, 'miriam');
      expect(nearby.hidden).toBe(false);
      nearby.focus();
      if (guard === 'journal' || guard === 'work') fixture.panel = guard;
      else if (guard === 'hudInert') fixture.hud.inert = true;
      else if (guard === 'rootInert') fixture.root.inert = true;
      else if (guard === 'hidden') dom.hidden = true;
      else fixture[guard] = true;
      frame();
      expect(nearby.hidden).toBe(true);
      expect(canvas.focus).not.toHaveBeenCalled();
    },
  );
});

// A gateway is named as its own action, and the ribbon read "Approaching Continue to Nain".
describe('the approach ribbon names a gateway by where it leads', () => {
  it.each([
    ['Continue to Nain', 'the way to Nain'],
    ['Return to the lanes', 'the way to the lanes'],
    ['Enter Hannah’s bakehouse', 'Hannah’s bakehouse'],
    ['Enter the gathering house', 'the gathering house'],
    ['The landing', 'the landing'],
    ['Olive grove', 'Olive grove'],
  ])('%s', (name, approach) => {
    expect(approachName(name)).toBe(approach);
  });
});
