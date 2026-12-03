/**
 * Eagerly load every self-hosted font face so nothing is fetched lazily after first load
 * (tech.md: zero network requests after load). Faces match the imports in base.css.
 */
const FACES: readonly string[] = [
  `300 1em 'Cormorant Garamond'`,
  `500 1em 'Cormorant Garamond'`,
  `italic 300 1em 'Cormorant Garamond'`,
  `400 1em Inter`,
  `500 1em Inter`,
];

/** Sample text that pulls in the latin subset, including curly quotes, dashes and the ellipsis. */
const SAMPLE = 'AaZz09 ?!.,:;\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u00d7\u2715';

/** Start loading all faces without blocking first paint. Failures are ignored. */
export function preloadFonts(): void {
  if (typeof document === 'undefined' || !document.fonts) return;
  for (const face of FACES) {
    document.fonts.load(face, SAMPLE).catch(() => undefined);
  }
}
