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
  // Preserve ة ('a') and ى ('a') for accurate phonetic transliteration (e.g. فلة -> fla, مصطفى -> mstfa)
  const cleaned = input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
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

function isSubsequence(sub: string, full: string): boolean {
  let i = 0;
  for (let j = 0; j < full.length && i < sub.length; j++) {
    if (sub[i] === full[j]) i++;
  }
  return i === sub.length;
}

function matchesCrossScriptShortConsonants(
  qKey: string,
  tKey: string,
  qCons: string,
  tCons: string,
): boolean {
  if (qCons.length !== 2 || tCons.length !== 2 || qCons !== tCons) {
    return false;
  }
  if (isSubsequence(qKey, tKey) || isSubsequence(tKey, qKey)) return true;
  if (levenshtein(qKey, tKey) <= 1) return true;
  if (/^[aeiou]/.test(qKey) && /^[aeiou]/.test(tKey)) return true;
  return false;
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

function stripNameParticles(input: string): string {
  if (hasArabicScript(input)) {
    return normalizeArabic(input)
      .replace(/(?:^|\s)(?:ابن|بن|ولد|ال)(?=\s|$)/g, ' ')
      .replace(/(?:^|\s)ال(?=[\u0621-\u064A]{2,})/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return normalizeLatin(input)
    .replace(/(?:^|\s)(?:ben|ibn|ould|el|al)(?=\s|$)/g, ' ')
    .replace(/(?:^|\s)(?:el|al)(?=[a-z]{3,})/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns true if `query` matches `target` either directly (accent/case/Arabic-insensitive),
 * phonetically (French <-> Arabic), by consonant skeleton, with particle neutralization, or minor typo tolerance.
 */
export function phoneticMatches(query: string, target: string): boolean {
  const qTrim = query.trim();
  const tTrim = target.trim();
  if (!qTrim || !tTrim) return false;

  const isCrossScript = hasArabicScript(qTrim) !== hasArabicScript(tTrim);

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
  } else if (isCrossScript && matchesCrossScriptShortConsonants(qKey, tKey, qCons, tCons)) {
    return true;
  }

  // 4. Token-by-token phonetic & typo-tolerant match
  const qTokens = qTrim.split(/\s+/).filter(Boolean);
  const tTokens = tTrim.split(/\s+/).filter(Boolean);
  if (qTokens.length > 0 && tTokens.length > 0) {
    const allTokensMatch = qTokens.every((qt) => {
      const qtk = toPhoneticKey(qt);
      if (qtk.length < 2) return true;
      const qtkCons = toConsonantSkeleton(qt);
      return tTokens.some((tt) => {
        const ttk = toPhoneticKey(tt);
        if (ttk.includes(qtk)) return true;
        if (qtk.length >= 4 && ttk.length >= 4 && levenshtein(qtk, ttk) <= 1) return true;
        const ttkCons = toConsonantSkeleton(tt);
        if (qtkCons.length >= 3 && ttkCons.length >= 3 && ttkCons.includes(qtkCons)) {
          return true;
        }
        if (
          hasArabicScript(qt) !== hasArabicScript(tt) &&
          matchesCrossScriptShortConsonants(qtk, ttk, qtkCons, ttkCons)
        ) {
          return true;
        }
        return false;
      });
    });
    if (allTokensMatch) return true;
  }

  // 5. Particle-neutralized match ("Ould Dahmane" <-> "Dahmane", "الدحمان" <-> "دحمان")
  const qCore = stripNameParticles(qTrim);
  const tCore = stripNameParticles(tTrim);
  if (qCore && tCore && (qCore !== qTrim || tCore !== tTrim)) {
    const qCoreKey = toPhoneticKey(qCore);
    const tCoreKey = toPhoneticKey(tCore);
    if (qCoreKey.length >= 3 && tCoreKey.length >= 3) {
      if (tCoreKey.includes(qCoreKey) || qCoreKey.includes(tCoreKey)) return true;
      const qCoreCons = toConsonantSkeleton(qCore);
      const tCoreCons = toConsonantSkeleton(tCore);
      if (qCoreCons.length >= 3 && tCoreCons.length >= 3 && tCoreCons.includes(qCoreCons)) {
        return true;
      }
    }
  }

  // 6. Full phonetic key typo tolerance (distance <= 1 for >= 4 chars, <= 2 for >= 7 chars)
  const maxDist = qKey.length >= 7 ? 2 : qKey.length >= 4 ? 1 : 0;
  if (maxDist > 0 && Math.abs(qKey.length - tKey.length) <= maxDist) {
    if (levenshtein(qKey, tKey) <= maxDist) return true;
  }

  return false;
}

export interface TombeSearchFilterCriteria {
  nom: string;
  prenom?: string;
  carre?: string;
  region?: string;
  annee?: string;
  includePending?: boolean;
}

export interface TombeSearchMatchResult {
  matched: boolean;
  matchedViaSpouse: boolean;
}

/**
 * Unified online (Supabase/API) and offline (device cache) search matcher.
 * Implements `OR` logic across `nom` (birth surname) and `nomConjoint` (spouse surname)
 * in both French and Arabic scripts, combined with `AND` on optional `prenom` / filters.
 */
export function evaluateTombeSearchMatch(
  tombe: {
    nom: string;
    prenom: string;
    nomFr?: string | null;
    nomAr?: string | null;
    prenomFr?: string | null;
    prenomAr?: string | null;
    nomConjoint?: string | null;
    nomConjointFr?: string | null;
    nomConjointAr?: string | null;
    carre: string;
    regionCarre: string;
    dateDeces: string | null;
    statut: string;
    cibleTombeId?: string | null;
  },
  filter: TombeSearchFilterCriteria,
): TombeSearchMatchResult {
  if (tombe.statut === 'en_attente' && tombe.cibleTombeId) {
    return { matched: false, matchedViaSpouse: false };
  }
  if (tombe.statut === 'non_identifiee') {
    return { matched: false, matchedViaSpouse: false };
  }
  if (!filter.includePending && tombe.statut !== 'valide' && tombe.statut !== 'en_attente') {
    return { matched: false, matchedViaSpouse: false };
  }

  const surnameQuery = filter.nom.trim();
  if (surnameQuery.length < 2) {
    return { matched: false, matchedViaSpouse: false };
  }

  const uniqueNonEmpty = (vals: Array<string | null | undefined>): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const v of vals) {
      const clean = (v ?? '').trim();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
    return out;
  };

  const nomVariants = uniqueNonEmpty([tombe.nom, tombe.nomFr, tombe.nomAr]);
  const prenomVariants = uniqueNonEmpty([tombe.prenom, tombe.prenomFr, tombe.prenomAr]);
  const spouseVariants = uniqueNonEmpty([
    tombe.nomConjoint,
    tombe.nomConjointFr,
    tombe.nomConjointAr,
  ]);

  const matchesPrimaryNom = nomVariants.some((v) => phoneticMatches(surnameQuery, v));

  let matchesSpouseNom = false;
  for (const sp of spouseVariants) {
    if (phoneticMatches(surnameQuery, sp)) {
      matchesSpouseNom = true;
      break;
    }
    for (const nv of nomVariants) {
      if (phoneticMatches(surnameQuery, `${nv} ${sp}`)) {
        matchesSpouseNom = true;
        break;
      }
    }
    if (matchesSpouseNom) break;
    for (const pv of prenomVariants) {
      if (
        phoneticMatches(surnameQuery, `${pv} ${sp}`) ||
        phoneticMatches(surnameQuery, `${sp} ${pv}`)
      ) {
        matchesSpouseNom = true;
        break;
      }
    }
    if (matchesSpouseNom) break;
  }

  let matchesPrimaryComposite = prenomVariants.some((pv) => phoneticMatches(surnameQuery, pv));
  if (!matchesPrimaryComposite) {
    for (const nv of nomVariants) {
      for (const pv of prenomVariants) {
        if (
          phoneticMatches(surnameQuery, `${nv} ${pv}`) ||
          phoneticMatches(surnameQuery, `${pv} ${nv}`)
        ) {
          matchesPrimaryComposite = true;
          break;
        }
      }
      if (matchesPrimaryComposite) break;
    }
  }

  if (!matchesPrimaryNom && !matchesSpouseNom && !matchesPrimaryComposite) {
    return { matched: false, matchedViaSpouse: false };
  }

  const firstNameQuery = (filter.prenom ?? '').trim();
  if (firstNameQuery.length >= 2) {
    const matchesFirst =
      prenomVariants.some((pv) => phoneticMatches(firstNameQuery, pv)) ||
      nomVariants.some((nv) => phoneticMatches(firstNameQuery, nv)) ||
      spouseVariants.some((sp) => phoneticMatches(firstNameQuery, sp)) ||
      nomVariants.some((nv) =>
        prenomVariants.some((pv) => phoneticMatches(firstNameQuery, `${nv} ${pv}`)),
      );
    if (!matchesFirst) {
      return { matched: false, matchedViaSpouse: false };
    }
  }

  if (filter.carre && filter.carre !== 'all') {
    const extractCarreDigits = (val: string): string | null => {
      const m = /(?:carr[ée]\s*|^)(\d{1,3})\b/i.exec(val.trim());
      return m ? String(Number(m[1])) : null;
    };
    const filterNum = extractCarreDigits(filter.carre);
    const tombeNum = extractCarreDigits(tombe.carre);
    if (filterNum && tombeNum) {
      if (filterNum !== tombeNum) {
        return { matched: false, matchedViaSpouse: false };
      }
    } else if (tombe.carre.trim().toLowerCase() !== filter.carre.trim().toLowerCase()) {
      return { matched: false, matchedViaSpouse: false };
    }
  }
  if (
    filter.region &&
    filter.region !== 'all' &&
    !tombe.regionCarre.toLowerCase().includes(filter.region.toLowerCase())
  ) {
    return { matched: false, matchedViaSpouse: false };
  }
  if (filter.annee && /^\d{4}$/.test(filter.annee)) {
    const targetYear = Number(filter.annee);
    const rawDate = (tombe.dateDeces ?? '').trim();
    const isoMatch = /^(\d{4})(?:[-/]|$)/.exec(rawDate);
    const dmyMatch = /^\d{1,2}[-/]\d{1,2}[-/](\d{4})$/.exec(rawDate);
    const anyYear = /\b(1[89]\d{2}|20\d{2}|2100)\b/.exec(rawDate);
    const extracted = isoMatch?.[1] ?? dmyMatch?.[1] ?? anyYear?.[1] ?? null;
    if (!extracted) {
      return { matched: false, matchedViaSpouse: false };
    }
    const deathYear = Number(extracted);
    if (Math.abs(deathYear - targetYear) > 2) {
      return { matched: false, matchedViaSpouse: false };
    }
  }

  const matchedViaSpouse = Boolean(matchesSpouseNom && !matchesPrimaryNom);
  return { matched: true, matchedViaSpouse };
}

/**
 * Curated Oranian / Algerian surname, given-name & particle transliteration lexicon
 * used to offer instant 1-click Arabic phonetic suggestions while typing Latin characters.
 */
const LATIN_TO_ARABIC_LEXICON: Array<[string, string[]]> = [
  ['benali', ['بن علي', 'بنالي']],
  ['ben ali', ['بن علي']],
  ['kaddour', ['قدور']],
  ['kadour', ['قدور']],
  ['qaddour', ['قدور']],
  ['dahmane', ['دحمان']],
  ['dahman', ['دحمان']],
  ['dahmani', ['دحماني']],
  ['bencherif', ['بن شريف']],
  ['ben cherif', ['بن شريف']],
  ['belkacem', ['بلقاسم']],
  ['belkassem', ['بلقاسم']],
  ['belqacem', ['بلقاسم']],
  ['mansouri', ['منصوري']],
  ['manssouri', ['منصوري']],
  ['mansour', ['منصور']],
  ['benmansour', ['بن منصور']],
  ['mohamed', ['محمد']],
  ['mohammed', ['محمد']],
  ['mahmoud', ['محمود']],
  ['abdelkader', ['عبد القادر']],
  ['abdel kader', ['عبد القادر']],
  ['abdelkrim', ['عبد الكريم']],
  ['abdelhak', ['عبد الحق']],
  ['abderrahmane', ['عبد الرحمان']],
  ['abdallah', ['عبد الله']],
  ['fatima', ['فاطمة']],
  ['fatma', ['فاطمة']],
  ['zineb', ['زينب']],
  ['zaineb', ['زينب']],
  ['ahmed', ['أحمد']],
  ['ali', ['علي']],
  ['omar', ['عمر']],
  ['khaled', ['خالد']],
  ['khalid', ['خالد']],
  ['yacine', ['ياسين']],
  ['yassine', ['ياسين']],
  ['karim', ['كريم']],
  ['amina', ['أمينة']],
  ['khadija', ['خديجة']],
  ['khadidja', ['خديجة']],
  ['aicha', ['عائشة']],
  ['meriem', ['مريم']],
  ['meryem', ['مريم']],
  ['hocine', ['حسين']],
  ['houcine', ['حسين']],
  ['hassan', ['حسن']],
  ['hacene', ['حسن']],
  ['brahim', ['إبراهيم']],
  ['ibrahim', ['إبراهيم']],
  ['ismail', ['إسماعيل']],
  ['mustapha', ['مصطفى']],
  ['mostefa', ['مصطفى']],
  ['rachid', ['رشيد']],
  ['farid', ['فريد']],
  ['said', ['سعيد']],
  ['djamel', ['جمال']],
  ['jamal', ['جمال']],
  ['kamel', ['كمال']],
  ['kamal', ['كمال']],
  ['noureddine', ['نور الدين']],
  ['salah', ['صلاح']],
  ['tahar', ['طاهر']],
  ['lakhal', ['لكحل']],
  ['boudjemaa', ['بوجمعة']],
  ['boumediene', ['بومدين']],
  ['belaid', ['بلعيد']],
  ['benahmed', ['بن أحمد']],
  ['benamar', ['بن عمار']],
  ['bensaid', ['بن سعيد']],
  ['benslimane', ['بن سليمان']],
  ['benyahia', ['بن يحيى']],
  ['benkaddour', ['بن قدور']],
  ['belhadj', ['بلحاج']],
  ['bouchikhi', ['بوشيخي']],
  ['meftah', ['مفتاح']],
  ['mekki', ['مكي']],
  ['zitouni', ['زيتوني']],
  ['cherifi', ['شريفي']],
  ['cherif', ['شريف']],
  ['toumi', ['تومي']],
  ['ghalem', ['غالم']],
  ['hadj', ['حاج', 'الحاج']],
  ['elhadj', ['الحاج']],
  ['zerrouki', ['زروقي']],
  ['hamdi', ['حمدي']],
  ['hamidou', ['حميدو']],
  ['messaoudi', ['مسعودي']],
  ['messaoud', ['مسعود']],
  ['charef', ['شارف']],
  ['ben', ['بن']],
  ['ould', ['ولد']],
  ['el', ['ال']],
  ['al', ['ال']],
];

const LEXICON_BY_PHONETIC = (() => {
  const map = new Map<string, string[]>();
  for (const [latin, arList] of LATIN_TO_ARABIC_LEXICON) {
    const k = toPhoneticKey(latin);
    if (!k) continue;
    const existing = map.get(k) ?? [];
    for (const ar of arList) {
      if (!existing.includes(ar)) existing.push(ar);
    }
    map.set(k, existing);
  }
  return map;
})();

function ruleBasedLatinWordToArabic(rawWord: string): string {
  const w = normalizeLatin(rawWord);
  if (!w) return '';

  let s = w;
  let prefix = '';

  if (s.startsWith('abdel') && s.length > 5) {
    prefix = 'عبد ال';
    s = s.slice(5);
  } else if (s.startsWith('ben') && s.length > 4) {
    prefix = 'بن ';
    s = s.slice(3);
  } else if (s.startsWith('bel') && s.length > 4) {
    prefix = 'بل';
    s = s.slice(3);
  } else if (s.startsWith('bou') && s.length > 4) {
    prefix = 'بو';
    s = s.slice(3);
  } else if (s.startsWith('ould') && s.length > 5) {
    prefix = 'ولد ';
    s = s.slice(4);
  } else if (s.startsWith('el') && s.length > 3) {
    prefix = 'ال';
    s = s.slice(2);
  }

  let out = '';
  let i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    if (rest.startsWith('kh')) {
      out += 'خ';
      i += 2;
    } else if (rest.startsWith('gh')) {
      out += 'غ';
      i += 2;
    } else if (rest.startsWith('ch') || rest.startsWith('sh')) {
      out += 'ش';
      i += 2;
    } else if (rest.startsWith('dj')) {
      out += 'ج';
      i += 2;
    } else if (rest.startsWith('dh')) {
      out += 'ذ';
      i += 2;
    } else if (rest.startsWith('th')) {
      out += 'ث';
      i += 2;
    } else if (rest.startsWith('ph')) {
      out += 'ف';
      i += 2;
    } else if (rest.startsWith('ou') || rest.startsWith('oo')) {
      out += 'و';
      i += 2;
    } else if (rest.startsWith('ai') || rest.startsWith('ei') || rest.startsWith('ay') || rest.startsWith('ey')) {
      out += 'ي';
      i += 2;
    } else {
      const ch = s[i];
      const next = s[i + 1] ?? '';
      // Collapse Latin double consonants (dd -> د, ss -> س)
      if (ch === next && !'aeoiuy'.includes(ch)) {
        i += 1;
        continue;
      }
      switch (ch) {
        case 'a':
          out += i === 0 || i === s.length - 1 ? 'ا' : '';
          break;
        case 'e':
          out += i === 0 ? 'إ' : i === s.length - 1 && rest === 'e' ? '' : '';
          break;
        case 'i':
        case 'y':
          out += 'ي';
          break;
        case 'o':
        case 'u':
        case 'w':
          out += 'و';
          break;
        case 'b':
        case 'p':
          out += 'ب';
          break;
        case 'c':
          out += next === 'e' || next === 'i' || next === 'y' ? 'س' : 'ك';
          break;
        case 'd':
          out += 'د';
          break;
        case 'f':
        case 'v':
          out += 'ف';
          break;
        case 'g':
          out += 'ق';
          break;
        case 'h':
          out += i === 0 ? 'ح' : i === s.length - 1 ? 'ة' : 'ه';
          break;
        case 'j':
          out += 'ج';
          break;
        case 'k':
          out += 'ك';
          break;
        case 'l':
          out += 'ل';
          break;
        case 'm':
          out += 'م';
          break;
        case 'n':
          out += 'ن';
          break;
        case 'q':
          out += 'ق';
          break;
        case 'r':
          out += 'ر';
          break;
        case 's':
          out += 'س';
          break;
        case 't':
          out += 'ت';
          break;
        case 'z':
          out += 'ز';
          break;
        default:
          break;
      }
      i += 1;
    }
  }

  const combined = `${prefix}${out}`.trim();
  return combined;
}

/**
 * Generates up to 3 probable Arabic phonetic equivalents while the user types Latin letters.
 * Returns [] if the input contains fewer than 2 Latin letters or is purely Arabic.
 */
export function suggestArabicVariants(input: string): string[] {
  const trimmed = input.trim();
  if (!trimmed || !/[a-zA-Z]{2,}/.test(trimmed)) return [];

  const normalized = normalizeLatin(trimmed);
  if (!normalized || normalized.length < 2) return [];

  const results: string[] = [];
  const pushUnique = (val: string) => {
    const clean = val.trim();
    if (clean && hasArabicScript(clean) && !results.includes(clean)) {
      results.push(clean);
    }
  };

  // 1. Direct full-phrase lexicon match
  for (const [latin, arList] of LATIN_TO_ARABIC_LEXICON) {
    if (latin === normalized) {
      arList.forEach(pushUnique);
    }
  }

  // 2. Phonetic key lexicon match ("bennali" -> "بن علي", "kadour" -> "قدور")
  const fullKey = toPhoneticKey(normalized);
  if (fullKey && LEXICON_BY_PHONETIC.has(fullKey)) {
    LEXICON_BY_PHONETIC.get(fullKey)!.forEach(pushUnique);
  }

  // 3. Prefix match for partial typing (>= 3 Latin chars, e.g. "benal" -> "بن علي", "dahm" -> "دحمان")
  if (normalized.length >= 3) {
    for (const [latin, arList] of LATIN_TO_ARABIC_LEXICON) {
      if (latin.length > normalized.length && latin.startsWith(normalized)) {
        arList.forEach(pushUnique);
        if (results.length >= 3) break;
      }
    }
  }

  // 4. Token-by-token translation for multi-word names ("Ben Ali" / "Ould Kaddour")
  const tokens = normalized.split(' ').filter(Boolean);
  if (tokens.length > 1) {
    const translatedTokens = tokens.map((tok) => {
      const tk = toPhoneticKey(tok);
      const dictHit = tk ? LEXICON_BY_PHONETIC.get(tk)?.[0] : undefined;
      return dictHit ?? ruleBasedLatinWordToArabic(tok);
    });
    const joined = translatedTokens.filter(Boolean).join(' ');
    if (joined) pushUnique(joined);
  } else if (results.length < 2) {
    // 5. Fallback rule-based Arabic phonetic transliteration for any unknown surname/given name
    const generated = ruleBasedLatinWordToArabic(normalized);
    if (generated) pushUnique(generated);
  }

  return results.slice(0, 3);
}

const ARABIC_TO_LATIN_LEXICON: Map<string, string> = (() => {
  const map = new Map<string, string>();
  for (const [latin, arList] of LATIN_TO_ARABIC_LEXICON) {
    for (const ar of arList) {
      const normAr = normalizeArabic(ar);
      if (normAr && !map.has(normAr)) {
        map.set(normAr, latin);
      }
      const noSpaceAr = normAr.replace(/\s+/g, '');
      if (noSpaceAr && !map.has(noSpaceAr)) {
        map.set(noSpaceAr, latin);
      }
    }
  }
  return map;
})();

function formatLatinCasing(raw: string, casing: 'upper' | 'title'): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (casing === 'upper') return clean.toUpperCase();
  return clean
    .split(' ')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

function ruleBasedArabicWordToLatin(rawWord: string): string {
  const clean = normalizeArabic(rawWord);
  if (!clean) return '';

  // Handle common Arabic prefix particles cleanly
  if (clean.startsWith('عبد') && clean.length > 3) {
    const rest = clean.slice(3).trim();
    const restLat = ARABIC_TO_LATIN_LEXICON.get(rest) ?? ruleBasedArabicWordToLatin(rest);
    return `abdel${restLat.replace(/\s+/g, '')}`;
  }
  if (clean.startsWith('ال') && clean.length > 3) {
    const rest = clean.slice(2);
    const restLat = ARABIC_TO_LATIN_LEXICON.get(rest) ?? ruleBasedArabicWordToLatin(rest);
    return `el ${restLat}`;
  }

  const lat = transliterateArabicToLatin(clean);
  return lat.replace(/^(a|i)/, (m) => (m === 'a' ? 'a' : 'i'));
}

/**
 * Generates an editable French/Latin phonetic transliteration from Arabic script.
 */
export function autoTransliterateToLatin(
  arabicInput: string,
  casing: 'upper' | 'title' = 'title',
): string {
  const trimmed = arabicInput.trim();
  if (!trimmed || !hasArabicScript(trimmed)) return '';

  const norm = normalizeArabic(trimmed);
  const direct = ARABIC_TO_LATIN_LEXICON.get(norm) ?? ARABIC_TO_LATIN_LEXICON.get(norm.replace(/\s+/g, ''));
  if (direct) {
    // Handle multi-word lexicon tokens cleanly ("ben ali" -> "BENALI" for surname or "Ben Ali")
    return formatLatinCasing(casing === 'upper' ? direct.replace(/\s+/g, '') : direct, casing);
  }

  // Handle "بن شريف" / "ولد قدور" / "عبد القادر"
  const tokens = norm.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    const first = tokens[0];
    if ((first === 'بن' || first === 'ابن') && tokens.length === 2) {
      const secondLat =
        ARABIC_TO_LATIN_LEXICON.get(tokens[1]) ?? ruleBasedArabicWordToLatin(tokens[1]);
      return formatLatinCasing(`ben${secondLat.replace(/\s+/g, '')}`, casing);
    }
    if (first === 'ولد' && tokens.length >= 2) {
      const rest = tokens.slice(1).join(' ');
      const restLat = ARABIC_TO_LATIN_LEXICON.get(rest) ?? tokens.slice(1).map(ruleBasedArabicWordToLatin).join(' ');
      return formatLatinCasing(`ould ${restLat}`, casing);
    }
    if (first === 'عبد' && tokens.length >= 2) {
      const rest = tokens.slice(1).join(' ');
      const restNorm = rest.startsWith('ال') ? rest.slice(2) : rest;
      const restLat = ARABIC_TO_LATIN_LEXICON.get(restNorm) ?? ruleBasedArabicWordToLatin(restNorm);
      return formatLatinCasing(`abdel${restLat.replace(/\s+/g, '')}`, casing);
    }
    const joined = tokens
      .map((tok) => ARABIC_TO_LATIN_LEXICON.get(tok) ?? ruleBasedArabicWordToLatin(tok))
      .filter(Boolean)
      .join(' ');
    return formatLatinCasing(joined, casing);
  }

  return formatLatinCasing(ruleBasedArabicWordToLatin(norm), casing);
}

/**
 * Generates an editable Arabic phonetic transliteration from French/Latin script.
 */
export function autoTransliterateToArabic(latinInput: string): string {
  const trimmed = latinInput.trim();
  if (!trimmed || hasArabicScript(trimmed)) return '';
  if (!/[a-zA-Z]{2,}/.test(trimmed)) return '';
  const variants = suggestArabicVariants(trimmed);
  if (variants.length > 0) return variants[0];
  return ruleBasedLatinWordToArabic(trimmed);
}

export interface BilingualDisplayLine {
  prenom: string;
  nom: string;
  nomConjoint: string | null;
  dir: 'ltr' | 'rtl';
  lang: 'fr' | 'ar';
}

export interface BilingualDisplayParts {
  referenceLang: 'fr' | 'ar';
  primaryLine: BilingualDisplayLine;
  secondaryLine: BilingualDisplayLine | null;
}

/**
 * Resolves priority primary & secondary display lines honoring contributor's `langueReference`.
 * - If `langueReference === 'ar'`: Arabic line first (`dir="rtl"`), French line underneath (`dir="ltr"`).
 * - If `langueReference === 'fr'`: French line first (`dir="ltr"`), Arabic line underneath (`dir="rtl"`).
 */
export function getBilingualDisplayParts(tombe: {
  nom: string;
  prenom: string;
  nomFr?: string | null;
  nomAr?: string | null;
  prenomFr?: string | null;
  prenomAr?: string | null;
  nomConjoint?: string | null;
  nomConjointFr?: string | null;
  nomConjointAr?: string | null;
  langueReference?: 'fr' | 'ar';
}): BilingualDisplayParts {
  const inferredRef: 'fr' | 'ar' =
    tombe.langueReference === 'ar' || tombe.langueReference === 'fr'
      ? tombe.langueReference
      : hasArabicScript(tombe.nom)
        ? 'ar'
        : 'fr';

  const nomFr =
    tombe.nomFr?.trim() || (!hasArabicScript(tombe.nom) ? tombe.nom.trim() : '');
  const prenomFr =
    tombe.prenomFr?.trim() || (!hasArabicScript(tombe.prenom) ? tombe.prenom.trim() : '');
  const nomConjointFr =
    tombe.nomConjointFr?.trim() ||
    (tombe.nomConjoint && !hasArabicScript(tombe.nomConjoint) ? tombe.nomConjoint.trim() : null);

  const nomAr =
    tombe.nomAr?.trim() || (hasArabicScript(tombe.nom) ? tombe.nom.trim() : '');
  const prenomAr =
    tombe.prenomAr?.trim() || (hasArabicScript(tombe.prenom) ? tombe.prenom.trim() : '');
  const nomConjointAr =
    tombe.nomConjointAr?.trim() ||
    (tombe.nomConjoint && hasArabicScript(tombe.nomConjoint) ? tombe.nomConjoint.trim() : null);

  const frLine: BilingualDisplayLine = {
    prenom: prenomFr,
    nom: nomFr,
    nomConjoint: nomConjointFr || null,
    dir: 'ltr',
    lang: 'fr',
  };
  const arLine: BilingualDisplayLine = {
    prenom: prenomAr,
    nom: nomAr,
    nomConjoint: nomConjointAr || null,
    dir: 'rtl',
    lang: 'ar',
  };

  const hasFr = Boolean(frLine.nom || frLine.prenom);
  const hasAr = Boolean(arLine.nom || arLine.prenom);

  if (inferredRef === 'ar') {
    const primaryLine = hasAr ? arLine : frLine;
    const secondaryLine = hasAr && hasFr ? frLine : null;
    return {
      referenceLang: 'ar',
      primaryLine,
      secondaryLine,
    };
  }

  const primaryLine = hasFr ? frLine : arLine;
  const secondaryLine = hasFr && hasAr ? arLine : null;
  return {
    referenceLang: 'fr',
    primaryLine,
    secondaryLine,
  };
}
