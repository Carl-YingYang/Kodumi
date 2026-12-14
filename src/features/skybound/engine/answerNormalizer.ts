/**
 * Answer text normalization for SKYBOUND grading.
 *
 * Deterministic and dependency-free. The grader matches on the NORMALIZED
 * form of canonical answers and aliases - never on substring containment.
 */

/**
 * Normalizes one answer string:
 * - trims leading/trailing whitespace,
 * - lowercases,
 * - collapses repeated spaces,
 * - removes punctuation (periods, commas, exclamation/question marks,
 *   quotes, parentheses - apostrophes inside words are kept, e.g. "adobo"),
 * - strips diacritics (NFD + combining-mark removal),
 * - strips leading articles "the"/"a"/"ang" as harmless formatting.
 *
 * The result is the single comparable key for an answer.
 */
export function normalizeAnswer(input: string): string {
  let value = input.trim().toLowerCase();
  // Collapse repeated whitespace.
  value = value.replace(/\s+/g, ' ');
  // Strip diacritics so "senorita" == "señorita" style variations match.
  value = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Remove punctuation except apostrophes inside words (piña -> pina already
  // handled above; "sangguniang kabataan" keeps spaces).
  value = value.replace(/[^a-z0-9\s']/g, '');
  // Keep in-word apostrophes only (drop stray leading/trailing ones).
  value = value.replace(/'\s|'/g, (match, offset: number, full: string) =>
    // preserve apostrophes that sit between two word characters
    offset > 0 && offset < full.length - 1 && /\w/.test(full[offset - 1] ?? '') && /\w/.test(full[offset + 1] ?? '')
      ? "'"
      : '',
  );
  value = value.trim();
  // Strip one leading harmless article (repeat twice for "the the sky"? no -
  // articles only strip once; repeated articles are not harmless).
  value = stripLeadingArticle(value);
  return value;
}

const ARTICLES = ['the', 'a', 'ang', 'si', 'ng'];

function stripLeadingArticle(value: string): string {
  for (const article of ARTICLES) {
    if (value === article) return '';
    if (value.startsWith(`${article} `)) return value.slice(article.length + 1).trim();
  }
  return value;
}

/** Builds the full normalized key set for one accepted answer entry. */
export function normalizedKeys(canonical: string, aliases: string[]): string[] {
  const keys = new Set<string>();
  const canonicalKey = normalizeAnswer(canonical);
  if (canonicalKey) keys.add(canonicalKey);
  for (const alias of aliases) {
    const key = normalizeAnswer(alias);
    if (key) keys.add(key);
  }
  return Array.from(keys);
}
