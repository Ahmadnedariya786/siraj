/**
 * Returns the singular or plural noun form based on count.
 * Uses strict `count === 1` singular rule across English copy.
 */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return Math.abs(count) === 1 ? singular : plural;
}
