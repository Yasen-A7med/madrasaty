const ARABIC_DIACRITICS_REGEX = /[\u064B-\u065F\u0670\u0640]/g;
const EASTERN_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

/**
 * Normalizes Arabic & Latin search strings so equivalent orthographies match reliably:
 * - Alef variants (أ / إ / آ / ٱ) -> ا
 * - Teh Marbuta (ة) -> ه
 * - Alef Maksura (ى) -> ي
 * - Strips Arabic Tashkeel diacritics and Tatweel elongation
 * - Normalizes Eastern Arabic (٠-٩) & Persian (۰-۹) numerals to ASCII digits
 */
export function normalizeArabicSearchText(input: string | null | undefined): string {
  if (!input) {
    return "";
  }

  let normalized = input
    .trim()
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_REGEX, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ");

  normalized = normalized.replace(/[٠-٩]/g, (d) => String(EASTERN_DIGITS.indexOf(d)));
  normalized = normalized.replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));

  return normalized;
}

/**
 * Performs diacritic- and spelling-tolerant Arabic/Latin substring matching.
 */
export function matchesArabicQuery(
  haystack: string | null | undefined,
  query: string
): boolean {
  const normalizedQuery = normalizeArabicSearchText(query);
  if (!normalizedQuery) {
    return true;
  }
  return normalizeArabicSearchText(haystack).includes(normalizedQuery);
}
