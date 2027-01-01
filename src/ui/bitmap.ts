/** One tone's cells in a drawing of rows, as the fewest runs along each row. */
export const cellRuns = (rows: readonly string[], tone: string): string =>
  rows
    .flatMap((row, y) =>
      [...row.matchAll(new RegExp(`\\${tone}+`, 'g'))].map(
        (run) => `M${run.index} ${y}h${run[0].length}v1h-${run[0].length}z`,
      ),
    )
    .join('');

/** A drawing in named colors: a path for each, in the order they first appear. `.` is clear. */
export const bitmapPaths = (
  rows: readonly string[],
  colors: Readonly<Record<string, string>>,
): string => {
  const runs = new Map<string, string>();
  rows.forEach((row, y) => {
    for (const { 0: run, index: x } of row.matchAll(/([^.])\1*/g)) {
      const width = run.length;
      runs.set(run[0]!, `${runs.get(run[0]!) ?? ''}M${x} ${y}h${width}v1h-${width}z`);
    }
  });
  return [...runs].map(([cell, d]) => `<path fill="${colors[cell]}" d="${d}"/>`).join('');
};
