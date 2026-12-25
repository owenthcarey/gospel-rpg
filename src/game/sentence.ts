/** Names set into a sentence: "a", "a and b", "a, b and c". */
export function listed(names: readonly string[]): string {
  return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names.join('');
}
/** A name as it opens a sentence or stands on a label: "filled jug" is "Filled jug". */
export function sentenceStart(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}
