/**
 * Bilingual French / Arabic phonetic search engine tailored for
 * Oranian / Algerian family names and given names.
 *
 * Examples that match automatically:
 * - "بن علي" <-> "BENALI" <-> "Ben Ali" <-> "Bennali"
 * - "قدور" <-> "KADDOUR" <-> "Kadour" <-> "Qaddour"
 * - "بلقاسم" <-> "BELKACEM" <-> "Belkassem" <-> "Belqacem"
 * - "منصوري" <-> "MANSOURI" <-> "Manssouri"
 * - "محمد" <-> "Mohamed" <-> "Mohammed"
 * - "عبد القادر" <-> "Abdelkader" <-> "Abdel Kader"
 */

const ARABIC_CHAR_MAP: Record<string, string> = {
  '\u0627': 'a', // ا
  '\u0623': 'a', // أ
  '\u0625': 'i', // إ
  '\u0622': 'a', // آ
  '\u0671': 'a', // ٱ
  '\u0628': 'b', // ب
  '\u062A': 't', // ت
  '\u062B': 't', // ث
  '\u062C': 'dj', // ج
  '\u062D': 'h', // ح
  '\u062E': 'kh', // خ
  '\u062F': 'd', // د
  '\u0630': 'd', // ذ
  '\u0631': 'r', // ر
  '\u0632': 'z', // ز
  '\u0633': 's', // س
  '\u0634': 'ch', // ش
  '\u0635': 's', // ص
  '\u0636': 'd', // ض
  '\u0637': 't', // ط
  '\u0638': 'd', // ظ
  '\u0639': 'a', // ع
  '\u063A': 'gh', // غ
  '\u0641': 'f', // ف
  '\u0642': 'k', // ق
  '\u0643': 'k', // ك
  '\u0644': 'l', // ل
  '\u0645': 'm', // م
  '\u0646': 'n', // ن
  '\u0647': 'h', // ه
  '\u0629': 'a', // ة
  '\u0648': 'ou', // و
  '\u0624': 'ou', // ؤ
  '\u064A': 'i', // ي
  '\u0649': 'a', // ى
  '\u0626': 'i', // ئ
  '\u0621': '', // ء
  '\u0640': '', // tatweel
  // Maghrebi / extended Arabic letters occasionally used in names
  '\u06A4': 'v', // ڤ
  '\u06A8': 'g', // ڨ
  '\u06AF': 'g', // گ
  '\u067E': 'p', // پ
};

export function hasArabicScript(input: string): boolean {
  return /[\u0600-\u06FF]/.test(input);
}

export function normalizeArabic(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // strip harakat & tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

export function transliterateArabicToLatin(input: string): string {
  const cleaned = normalizeArabic(input);
  let out = '';
  for (const ch of cleaned) {
    if (ARABIC_CHAR_MAP[ch] !== undefined) {
      out += ARABIC_CHAR_MAP[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

export function normalizeLatin(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Produces a phonetic skeleton so French and Arabic spellings of Algerian names
 * collapse into comparable consonant/vowel keys.
 */
export function toPhoneticKey(input: string): string {
  const base = hasArabicScript(input) ? transliterateArabicToLatin(input) : input;
  let s = normalizeLatin(base);
  if (!s) return '';

  // Remove spaces/hyphens so "ben ali" == "benali" and "abdel kader" == "abdelkader"
  s = s.replace(/\s+/g, '');

  // Common Maghrebi & French digraph canonicalization
  s = s
    .replace(/ph/g, 'f')
    .replace(/sh/g, 'ch')
    .replace(/sch/g, 'ch')
    .replace(/dj/g, 'j')
    .replace(/dz/g, 'z')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/th/g, 't')
    .replace(/dh/g, 'd')
    .replace(/ou/g, 'u')
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/ey|ei|ai|ay/g, 'i')
    .replace(/au|eau/g, 'o')
    .replace(/qu/g, 'k')
    .replace(/q/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/w/g, 'u')
    .replace(/y/g, 'i')
    .replace(/v/g, 'f')
    .replace(/p/g, 'b')
    .replace(/z/g, 's');

  // Drop silent 'h' except in 'ch'
  s = s.replace(/(?<!c)h/g, '');

  // Collapse repeated characters ("kaddour" -> "kadur", "mohammed" -> "mohamed")
  s = s.replace(/(.)\1+/g, '$1');

  return s;
}

/**
 * Consonant-only skeleton (removes short Arabic vowels often omitted in Arabic script,
 * e.g. "بلكاسم" -> "blksm" matches "BELKACEM" -> "blksm", "قدور" -> "kdr" matches "KADDOUR" -> "kdr").
 */
export function toConsonantSkeleton(input: string): string {
  const key = toPhoneticKey(input);
  if (key.length <= 2) return key;
  return key.replace(/[aeiou]/g, '');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

/**
 * Returns true if `query` matches `target` either directly (accent/case/Arabic-insensitive),
 * phonetically (French <-> Arabic), by consonant skeleton, or with minor typo tolerance.
 */
export function phoneticMatches(query: string, target: string): boolean {
  const qTrim = query.trim();
  const tTrim = target.trim();
  if (!qTrim || !tTrim) return false;

  // 1. Direct normalized substring match (same script)
  if (hasArabicScript(qTrim) && hasArabicScript(tTrim)) {
    if (normalizeArabic(tTrim).includes(normalizeArabic(qTrim))) return true;
  } else if (!hasArabicScript(qTrim) && !hasArabicScript(tTrim)) {
    const qLat = normalizeLatin(qTrim);
    const tLat = normalizeLatin(tTrim);
    if (qLat && tLat.includes(qLat)) return true;
    if (qLat.replace(/\s+/g, '') && tLat.replace(/\s+/g, '').includes(qLat.replace(/\s+/g, ''))) {
      return true;
    }
  }

  // 2. Phonetic key substring / equality match
  const qKey = toPhoneticKey(qTrim);
  const tKey = toPhoneticKey(tTrim);
  if (!qKey || !tKey) return false;
  if (tKey.includes(qKey) || qKey.includes(tKey)) {
    // Prevent ultra-short reverse match
    if (tKey.includes(qKey) || tKey.length >= 3) return true;
  }

  // 3. Consonant skeleton match (critical for unvocalized Arabic -> French Latin names)
  const qCons = toConsonantSkeleton(qTrim);
  const tCons = toConsonantSkeleton(tTrim);
  if (qCons.length >= 3 && tCons.length >= 3) {
    if (tCons.includes(qCons) || (qCons.length >= 4 && levenshtein(qCons, tCons) <= 1)) {
      return true;
    }
  }

  // 4. Token-by-token phonetic & typo-tolerant match
  const qTokens = qTrim.split(/\s+/).filter(Boolean);
  const tTokens = tTrim.split(/\s+/).filter(Boolean);
  if (qTokens.length > 0 && tTokens.length > 0) {
    const allTokensMatch = qTokens.every((qt) => {
      const qtk = toPhoneticKey(qt);
      if (qtk.length < 2) return true;
      return tTokens.some((tt) => {
        const ttk = toPhoneticKey(tt);
        if (ttk.includes(qtk)) return true;
        if (qtk.length >= 4 && ttk.length >= 4 && levenshtein(qtk, ttk) <= 1) return true;
        return false;
      });
    });
    if (allTokensMatch) return true;
  }

  // 5. Full phonetic key typo tolerance (distance <= 1 for >= 4 chars, <= 2 for >= 7 chars)
  const maxDist = qKey.length >= 7 ? 2 : qKey.length >= 4 ? 1 : 0;
  if (maxDist > 0 && Math.abs(qKey.length - tKey.length) <= maxDist) {
    if (levenshtein(qKey, tKey) <= maxDist) return true;
  }

  return false;
}
