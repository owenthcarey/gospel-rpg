/**
 * When a journey was saved, in the game's own language.
 *
 * The date was written in the device's language, so a phone set to French, Arabic or Japanese
 * put a foreign month, another script and sometimes another reading direction into an English
 * frame, in whatever face the device fell back to. The game speaks English throughout; what a
 * reader keeps of their own is the clock, twelve hours or twenty-four, and for a reader of
 * English the order of day and month their own region uses.
 */
export function savedWhen(
  iso: string,
  languages: readonly string[] = globalThis.navigator?.languages ?? [],
  timeZone?: string,
): string {
  let locale = languages.find((language) => /^en(?:-|$)/i.test(language));
  if (!locale) {
    let twelve = true;
    try {
      twelve =
        new Intl.DateTimeFormat([...languages], { hour: 'numeric' }).resolvedOptions().hour12 !==
        false;
    } catch {
      // A language tag the browser does not know: the plain default.
    }
    locale = twelve ? 'en-US' : 'en-GB';
  }
  // The day and the time are written apart and joined, so that the time is the region's own
  // short time: a twenty-four hour clock reads 06:58, where asking for the two together in one
  // pattern gave 6:58.
  const written = (language: string): string => {
    const at = new Date(iso);
    const shared = { numberingSystem: 'latn', timeZone } as const;
    const day = at.toLocaleDateString(language, { ...shared, month: 'short', day: 'numeric' });
    return `${day}, ${at.toLocaleTimeString(language, { ...shared, timeStyle: 'short' })}`;
  };
  let text: string;
  try {
    text = written(locale);
  } catch {
    text = written('en-US');
  }
  // Newer browsers set a narrow no-break space before AM and PM, which the pixel face lacks.
  return text.replace(/[\u202f\u00a0]/g, ' ');
}
