/** The corner text for a hovered interface control, in the classic manner. */
export function interfaceHover(
  target: Element,
): { verb: string; item?: string; more?: number } | undefined {
  const slot = target.closest<HTMLElement>('.satchel-slot-button');
  if (slot)
    return {
      verb: 'Examine',
      item: slot.getAttribute('title') ?? slot.dataset.quietTitle ?? '',
    };
  // A window's red cross, whichever window it is.
  if (target.closest('.icon-button[data-action="close"]')) return { verb: 'Close' };
  // The journal's entries: what a click does with the story, and the story's name.
  const entry = target.closest<HTMLElement>('.story-actions button');
  const does = { 'open-story': 'Read', 'follow-story': 'Follow' }[entry?.dataset.action ?? ''];
  const story = does && entry?.closest('article')?.querySelector('h3')?.textContent?.trim();
  if (does && story) return { verb: does, item: story };
  // Emotes and music tracks say what a click does with them, as the classic tabs' entries do:
  // the action in white and the name in the items' orange. A track's first text is its title
  // (the hidden heard/playing state follows it), and one not yet heard answers with where it
  // plays.
  const emote = target.closest<HTMLElement>('.emote-grid button');
  if (emote?.textContent?.trim()) return { verb: 'Perform', item: emote.textContent.trim() };
  const track = target.closest<HTMLElement>('.music-panel :is(.music-track, .music-locked)');
  const title = track?.childNodes[0]?.textContent?.trim();
  if (track && title)
    return { verb: track.matches('.music-locked') ? 'Unlock hint' : 'Play', item: title };
  // A click on the minimap walks, or steers the boat, so it reads as the ground does.
  const minimap = target.closest<HTMLElement>('.minimap');
  if (minimap)
    return {
      verb: minimap.getAttribute('aria-label')?.startsWith('Steer') ? 'Steer here' : 'Walk here',
    };
  // The chatbox's three stones say which lines each one keeps.
  const lines = { all: 'All messages', game: 'Game messages', public: 'Public chat' }[
    target.closest<HTMLElement>('.chat-filter')?.dataset.chatFilter ?? ''
  ];
  if (lines) return { verb: lines };
  const control = target.closest<HTMLElement>(
    '.toolbar button,.minimap-compass,.run-orb,.minimap-open,.camera-command-buttons button,.control-hints [data-action]',
  );
  if (!control) return undefined;
  const action = control.dataset.action;
  const names: Record<string, string> = {
    journal: 'Journal',
    inventory: 'Satchel',
    emotes: 'Emotes',
    music: 'Music',
    'logout-panel': 'Rest',
    map: control.matches('.minimap-open') ? 'Local Map' : 'Map',
    settings: 'Settings',
    'face-north': 'Look North',
    'run-toggle': 'Toggle Run',
    messages: 'Messages',
    help: 'Controls',
  };
  const verb = (action && names[action]) ?? control.getAttribute('aria-label');
  // What a right-click offers besides: the compass's other three ways to look, and the globe's
  // other map. The corner counts them, as it does for anything in the world.
  const more = control.matches('.minimap-compass') ? 3 : control.matches('.minimap-open') ? 1 : 0;
  return verb ? { verb, ...(more ? { more } : {}) } : undefined;
}
