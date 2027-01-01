import type { GameState, Point, Settings } from '../../game/types';
import type { Scene } from '@babylonjs/core/scene';
export interface RegionView {
  readonly scene: Scene;
  load(progress: (message: string) => void): Promise<void>;
  activate(): void;
  deactivate(): void;
  renderFrame(): void;
  /** Schedule a repaint, discarding suspension time unless this is a live resize. */
  refreshFrame(resetClock?: boolean): void;
  update(state: GameState): void;
  applySettings(settings: Settings): void;
  setPaused(paused: boolean): void;
  /**
   * Whether the reader has stopped an account's motion. Each page turned to is then shown played
   * out: the picture still belongs to the words, and nothing in it moves.
   */
  setStill?(still: boolean): void;
  setReadingBounds?(rect?: import('../../game/presence').ReadingRect): void;
  getPosition(): Point;
  dispose(): void;
}

export interface ExplorationView extends RegionView {
  setWorkFocus(
    target?: import('../../content/exploration/work').WorkTarget,
    preview?: import('../../content/exploration/work').ScreenPreview,
  ): void;
  setWorkBounds(rect?: import('../work').WorkRect): void;
  frameWork(): void;
  setPosition(point: Point, snap?: boolean): void;
  navigate(id: string): void;
  stop(): void;
  nearest(): import('../../content/region').Interactable | undefined;
  rotate(direction: number): void;
  zoom(direction: number, glide?: boolean): void;
  resetCamera(glide?: boolean): void;
  performInteraction(
    motion?: import('../../content/campaign/actions').ActionMotion,
    target?: string,
  ): boolean;
  getCompanionPosition(): Point | undefined;
  getRoadCompanionPosition(): Point | undefined;
}
export function isExplorationView(view: RegionView | undefined): view is ExplorationView {
  return Boolean(view && 'navigate' in view && 'setPosition' in view);
}
