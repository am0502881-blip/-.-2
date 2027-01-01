// Arabic-aware, offline-capable universal search & ranking engine.
// Zero regex lookbehind (safe for older Safari/WebView) and zero innerHTML.

export type SearchMatchType =
  | 'exact'
  | 'prefix'
  | 'phone'
  | 'all_tokens'
  | 'phrase'
  | 'partial'
  | 'fuzzy';

export interface SearchFieldInput {
  key: string;
  label: string; // Arabic label describing where the match occurred
  text?: string | number | null;
  weight?: number; // Default 1; title ~ 4, code/phone ~ 3.5, meta ~ 2, body ~ 1
  isPhone?: boolean;
  isCode?: boolean;
  snippetEligible?: boolean;
}

export interface SearchScoreResult {
  score: number;
  matchType: SearchMatchType;
  matchedLabel: string;
  matchedFieldKey: string;
  snippet?: string;
}

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

function normalizeCharForSearch(ch: string): string {
  const code = ch.charCodeAt(0);
  // Eastern Arabic-Indic digits ٠-٩ (U+0660..U+0669)
  if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
  // Extended Arabic-Indic / Persian digits ۰-۹ (U+06F0..U+06F9)
  if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
  // Strip diacritics / tatweel
  if (
    (code >= 0x064b && code <= 0x065f) ||
    code === 0x0670 ||
    code === 0x0640 ||
    (code >= 0x06d6 && code <= 0x06ed)
  ) {
    return '';
  }
  if (ch === 'أ' || ch === 'إ' || ch === 'آ' || ch === 'ٱ') return 'ا';
  if (ch === 'ة') return 'ه';
  if (ch === 'ى') return 'ي';
  if (ch === 'ؤ') return 'و';
  if (ch === 'ئ') return 'ي';
  return ch.toLowerCase();
}

export function normalizeArabicDigits(raw: string): string {
  if (!raw) return '';
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code >= 0x0660 && code <= 0x0669) out += String(code - 0x0660);
    else if (code >= 0x06f0 && code <= 0x06f9) out += String(code - 0x06f0);
    else out += raw[i];
  }
  return out;
}

export function normalizeArabicSearch(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const str = String(raw);
  if (!str) return '';
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    out += normalizeCharForSearch(str[i]);
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function normalizePhoneDigits(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const digits = normalizeArabicDigits(String(raw)).replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0020') && digits.length >= 13) return '0' + digits.slice(4);
  if (digits.startsWith('20') && digits.length >= 12) return '0' + digits.slice(2);
  return digits;
}

export function tokenizeSearchQuery(query: string): string[] {
  const norm = normalizeArabicSearch(query);
  if (!norm) return [];
  const rawTokens = norm.split(' ').filter((t) => t.length > 0);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const t of rawTokens) {
    if (!seen.has(t)) {
      seen.add(t);
      unique.push(t);
    }
  }
  return unique;
}

export function levenshteinBounded(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j += 1) prev[j] = j;

  for (let i = 1; i <= la; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb];
}

function tokenMatchesCandidate(token: string, normText: string, words: string[]): {
  matched: boolean;
  quality: 'exact_word' | 'prefix' | 'substring' | 'fuzzy' | 'none';
} {
  if (!token || !normText) return { matched: false, quality: 'none' };

  // Strip common Arabic definite article "ال" when matching words
  const tokenNoAl = token.startsWith('ال') && token.length >= 4 ? token.slice(2) : '';

  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (w === token || (tokenNoAl && w === tokenNoAl)) {
      return { matched: true, quality: 'exact_word' };
    }
    const wNoAl = w.startsWith('ال') && w.length >= 4 ? w.slice(2) : '';
    if (tokenNoAl && wNoAl === tokenNoAl) {
      return { matched: true, quality: 'exact_word' };
    }
    if (w.startsWith(token) || (tokenNoAl && w.startsWith(tokenNoAl)) || (wNoAl && wNoAl.startsWith(token))) {
      return { matched: true, quality: 'prefix' };
    }
  }

  if (normText.includes(token) || (tokenNoAl && tokenNoAl.length >= 3 && normText.includes(tokenNoAl))) {
    return { matched: true, quality: 'substring' };
  }

  // Light fuzzy match for typos on tokens >= 4 chars
  if (token.length >= 4) {
    const maxDist = token.length >= 7 ? 2 : 1;
    const target = tokenNoAl && tokenNoAl.length >= 4 ? tokenNoAl : token;
    for (let i = 0; i < words.length; i += 1) {
      const w = words[i];
      if (Math.abs(w.length - target.length) > maxDist) continue;
      if (levenshteinBounded(target, w, maxDist) <= maxDist) {
        return { matched: true, quality: 'fuzzy' };
      }
      if (w.startsWith('ال') && w.length >= 5) {
        const wNoAl = w.slice(2);
        if (
          Math.abs(wNoAl.length - target.length) <= maxDist &&
          levenshteinBounded(target, wNoAl, maxDist) <= maxDist
        ) {
          return { matched: true, quality: 'fuzzy' };
        }
      }
    }
  }

  return { matched: false, quality: 'none' };
}

function extractNormalizedSnippet(rawText: string, tokens: string[]): string | undefined {
  if (!rawText) return undefined;
  const cleaned = rawText.replace(/\s+/g, ' ').trim();
  if (!cleaned) return undefined;

  // Build mapping from normalized index back to raw character index
  const normChars: string[] = [];
  const rawIndexMap: number[] = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    const mapped = normalizeCharForSearch(cleaned[i]);
    if (mapped) {
      for (let k = 0; k < mapped.length; k += 1) {
        normChars.push(mapped[k]);
        rawIndexMap.push(i);
      }
    }
  }
  const normStr = normChars.join('');

  let foundPos = -1;
  let foundLen = 0;
  for (const t of tokens) {
    const idx = normStr.indexOf(t);
    if (idx !== -1) {
      foundPos = idx;
      foundLen = t.length;
      break;
    }
    if (t.startsWith('ال') && t.length >= 4) {
      const alt = t.slice(2);
      const idx2 = normStr.indexOf(alt);
      if (idx2 !== -1) {
        foundPos = idx2;
        foundLen = alt.length;
        break;
      }
    }
  }

  if (foundPos === -1) return undefined;
  const rawStartMatch = rawIndexMap[foundPos] ?? 0;
  const rawEndMatch = rawIndexMap[Math.min(rawIndexMap.length - 1, foundPos + Math.max(0, foundLen - 1))] ?? rawStartMatch;

  const before = 42;
  const after = 72;
  const start = Math.max(0, rawStartMatch - before);
  const end = Math.min(cleaned.length, rawEndMatch + after);
  let slice = cleaned.slice(start, end).trim();
  if (start > 0) slice = `…${slice}`;
  if (end < cleaned.length) slice = `${slice}…`;
  return slice;
}

export function scoreSearchFields(
  query: string,
  fields: SearchFieldInput[]
): SearchScoreResult | null {
  const normQuery = normalizeArabicSearch(query);
  if (!normQuery) return null;

  const tokens = tokenizeSearchQuery(query);
  const queryPhoneDigits = normalizePhoneDigits(query);
  const looksLikePhoneQuery = queryPhoneDigits.length >= 3 && /^[0-9+\s\-().٠-٩۰-۹]+$/.test(query.trim());

  let bestScore = 0;
  let bestLabel = '';
  let bestFieldKey = '';
  let bestMatchType: SearchMatchType = 'partial';
  let bestSnippet: string | undefined;

  const tokenHits = new Array<boolean>(tokens.length).fill(false);
  let anyFuzzyOnly = true;
  let bestTokenFieldWeight = 0;

  for (let i = 0; i < fields.length; i += 1) {
    const field = fields[i];
    if (field.text === null || field.text === undefined) continue;
    const rawStr = String(field.text);
    if (!rawStr.trim()) continue;
    const weight = field.weight ?? 1;

    // 1. Phone / code fast exact matching
    if (field.isPhone && queryPhoneDigits.length >= 3) {
      const candidateDigits = normalizePhoneDigits(rawStr);
      if (candidateDigits) {
        if (candidateDigits === queryPhoneDigits) {
          const score = Math.round(1150 * Math.max(1, weight / 3));
          if (score > bestScore) {
            bestScore = score;
            bestLabel = field.label;
            bestFieldKey = field.key;
            bestMatchType = 'phone';
          }
          tokens.forEach((_, idx) => {
            tokenHits[idx] = true;
          });
          anyFuzzyOnly = false;
          continue;
        }
        if (candidateDigits.includes(queryPhoneDigits)) {
          const prefixBoost = candidateDigits.startsWith(queryPhoneDigits) ? 140 : 0;
          const score = Math.round((860 + prefixBoost) * Math.max(1, weight / 3));
          if (score > bestScore) {
            bestScore = score;
            bestLabel = field.label;
            bestFieldKey = field.key;
            bestMatchType = 'phone';
          }
          tokens.forEach((_, idx) => {
            tokenHits[idx] = true;
          });
          anyFuzzyOnly = false;
          continue;
        }
      }
    }

    if (looksLikePhoneQuery && !field.isPhone && !field.isCode) {
      // Allow phone-like numeric queries to still match numbers inside titles/notes/amounts
    }

    const normText = normalizeArabicSearch(rawStr);
    if (!normText) continue;

    // 2. Full query exact / prefix / phrase match on this field
    if (normText === normQuery) {
      const score = Math.round(1050 + weight * 140);
      if (score > bestScore) {
        bestScore = score;
        bestLabel = field.label;
        bestFieldKey = field.key;
        bestMatchType = 'exact';
      }
      tokens.forEach((_, idx) => {
        tokenHits[idx] = true;
      });
      anyFuzzyOnly = false;
      continue;
    }

    if (normText.startsWith(normQuery)) {
      const score = Math.round(800 + weight * 110);
      if (score > bestScore) {
        bestScore = score;
        bestLabel = field.label;
        bestFieldKey = field.key;
        bestMatchType = 'prefix';
      }
      tokens.forEach((_, idx) => {
        tokenHits[idx] = true;
      });
      anyFuzzyOnly = false;
      continue;
    }

    if (normQuery.length >= 2 && normText.includes(normQuery)) {
      const score = Math.round(520 + weight * 95);
      if (score > bestScore) {
        bestScore = score;
        bestLabel = field.label;
        bestFieldKey = field.key;
        bestMatchType = 'phrase';
        if (field.snippetEligible) {
          bestSnippet = extractNormalizedSnippet(rawStr, tokens);
        }
      }
      tokens.forEach((_, idx) => {
        tokenHits[idx] = true;
      });
      anyFuzzyOnly = false;
      continue;
    }

    // 3. Token-by-token matching (including Arabic prefix "ال" & bounded Levenshtein typo tolerance)
    const words = normText.split(' ').filter((w) => w.length > 0);
    let fieldMatchedCount = 0;
    let fieldQualityPoints = 0;
    let fieldHadNonFuzzy = false;

    for (let tIdx = 0; tIdx < tokens.length; tIdx += 1) {
      const res = tokenMatchesCandidate(tokens[tIdx], normText, words);
      if (res.matched) {
        tokenHits[tIdx] = true;
        fieldMatchedCount += 1;
        if (res.quality === 'exact_word') {
          fieldQualityPoints += 120;
          fieldHadNonFuzzy = true;
        } else if (res.quality === 'prefix') {
          fieldQualityPoints += 95;
          fieldHadNonFuzzy = true;
        } else if (res.quality === 'substring') {
          fieldQualityPoints += 65;
          fieldHadNonFuzzy = true;
        } else if (res.quality === 'fuzzy') {
          fieldQualityPoints += 40;
        }
      }
    }

    if (fieldMatchedCount > 0) {
      if (fieldHadNonFuzzy) anyFuzzyOnly = false;
      const ratio = fieldMatchedCount / tokens.length;
      const candidateScore = Math.round((fieldQualityPoints / tokens.length + ratio * 180) * (0.65 + weight * 0.25));
      if (candidateScore > bestScore && candidateScore > bestTokenFieldWeight) {
        bestTokenFieldWeight = candidateScore;
        bestLabel = field.label;
        bestFieldKey = field.key;
        bestMatchType = fieldHadNonFuzzy
          ? fieldMatchedCount === tokens.length
            ? 'all_tokens'
            : 'partial'
          : 'fuzzy';
        if (field.snippetEligible) {
          bestSnippet = extractNormalizedSnippet(rawStr, tokens);
        }
      }
    }
  }

  const matchedTokensTotal = tokenHits.filter(Boolean).length;
  if (matchedTokensTotal === 0) return null;

  // Multi-word queries: reward matching ALL tokens across fields (e.g., "احمد تانية" matches name + grade)
  let finalScore = Math.max(bestScore, bestTokenFieldWeight);
  if (tokens.length > 1) {
    if (matchedTokensTotal === tokens.length) {
      finalScore += 240;
      if (bestMatchType === 'partial') bestMatchType = 'all_tokens';
    } else {
      // Penalize partial multi-word matches so full matches always rank decisively above them
      const coverage = matchedTokensTotal / tokens.length;
      finalScore = Math.round(finalScore * (0.42 + coverage * 0.38));
      // Require at least half of tokens on 3+ word queries unless there's a strong direct hit
      if (tokens.length >= 3 && coverage < 0.5 && bestScore === 0) {
        return null;
      }
    }
  }

  if (anyFuzzyOnly && bestScore === 0) {
    finalScore = Math.max(40, Math.round(finalScore * 0.72));
    bestMatchType = 'fuzzy';
  }

  if (finalScore <= 0) return null;

  // Guarantee a snippet if the best field is long and snippet-eligible
  if (!bestSnippet) {
    const matchedField = fields.find((f) => f.key === bestFieldKey && f.snippetEligible);
    if (matchedField && matchedField.text) {
      bestSnippet = extractNormalizedSnippet(String(matchedField.text), tokens);
    }
  }

  return {
    score: finalScore,
    matchType: bestMatchType,
    matchedLabel: bestLabel,
    matchedFieldKey: bestFieldKey,
    snippet: bestSnippet,
  };
}

export function getMatchTypeBadgeLabel(matchType: SearchMatchType, matchedLabel: string): string {
  if (matchType === 'exact') return `تطابق تام · ${matchedLabel}`;
  if (matchType === 'phone') return matchedLabel || 'برقم الهاتف';
  if (matchType === 'prefix') return `بداية · ${matchedLabel}`;
  if (matchType === 'fuzzy') return `تقريبي · ${matchedLabel}`;
  return matchedLabel;
}

/**
 * Safely splits `text` into highlighted and non-highlighted segments using
 * Arabic-aware normalization without regex lookbehind or HTML injection.
 */
export function buildHighlightSegments(text: string, query: string): HighlightSegment[] {
  if (!text) return [];
  const tokens = tokenizeSearchQuery(query).filter((t) => t.length >= 2 || /^[0-9]$/.test(t));
  if (tokens.length === 0) return [{ text, highlight: false }];

  // Expand tokens to also highlight without "ال"
  const searchTerms: string[] = [];
  for (const t of tokens) {
    searchTerms.push(t);
    if (t.startsWith('ال') && t.length >= 4) searchTerms.push(t.slice(2));
  }
  searchTerms.sort((a, b) => b.length - a.length);

  // Build normalized string with raw index ranges per normalized char
  const normChars: string[] = [];
  const rawStarts: number[] = [];
  const rawEnds: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const mapped = normalizeCharForSearch(text[i]);
    if (mapped) {
      for (let k = 0; k < mapped.length; k += 1) {
        normChars.push(mapped[k]);
        rawStarts.push(i);
        rawEnds.push(i + 1);
      }
    }
  }
  const normStr = normChars.join('');
  if (!normStr) return [{ text, highlight: false }];

  const highlightedMask = new Uint8Array(text.length);
  for (const term of searchTerms) {
    let from = 0;
    while (from < normStr.length) {
      const idx = normStr.indexOf(term, from);
      if (idx === -1) break;
      const rs = rawStarts[idx];
      const re = rawEnds[Math.min(rawEnds.length - 1, idx + term.length - 1)];
      for (let p = rs; p < re && p < text.length; p += 1) {
        highlightedMask[p] = 1;
      }
      from = idx + Math.max(1, term.length);
    }
  }

  // Merge adjacent mask flags into segments
  const segments: HighlightSegment[] = [];
  let segStart = 0;
  let currentFlag = highlightedMask[0] === 1;
  for (let i = 1; i < text.length; i += 1) {
    const flag = highlightedMask[i] === 1;
    if (flag !== currentFlag) {
      segments.push({ text: text.slice(segStart, i), highlight: currentFlag });
      segStart = i;
      currentFlag = flag;
    }
  }
  segments.push({ text: text.slice(segStart), highlight: currentFlag });
  return segments;
}

// Local offline-saved creations readers (Auto A4 Notebooks + One-Click Lesson Packs)

export interface LocalAutoNotebookSummary {
  id: string;
  title: string;
  subject: string;
  stage: string;
  grade: string;
  teacherName: string;
  createdAt: string;
  pageCount: number;
  searchBody: string;
  pagesPreview: Array<{
    pageNumber: number;
    title: string;
    bullets: string[];
    questionsCount: number;
  }>;
}

export interface LocalLessonPackSummary {
  id: string;
  title: string;
  subject: string;
  grade: string;
  stage: string;
  createdAt: string;
  flashcardsCount: number;
  examQuestionsCount: number;
  searchBody: string;
  quickCards: string[];
  questionsPreview: string[];
}

export const AUTO_NOTEBOOKS_STORAGE_KEY = 'mr_aboo_auto_notebooks_v1';
export const LESSON_PACK_HISTORY_STORAGE_KEY = 'mr_aboo_lesson_pack_history_v1';
export const RECENT_SEARCH_QUERIES_KEY = 'mr_aboo_recent_queries_v1';

export function loadLocalAutoNotebooksForSearch(): LocalAutoNotebookSummary[] {
  try {
    const raw = localStorage.getItem(AUTO_NOTEBOOKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object' && item.id)
      .map((nb) => {
        const pages = Array.isArray(nb.pages) ? nb.pages : [];
        const parts: string[] = [];
        const pagesPreview: LocalAutoNotebookSummary['pagesPreview'] = [];
        for (let i = 0; i < pages.length; i += 1) {
          const p = pages[i];
          if (!p || typeof p !== 'object') continue;
          const pTitle = String(p.title || `صفحة ${i + 1}`);
          parts.push(pTitle);
          const bulletsRaw = Array.isArray(p.explanationBullets) ? p.explanationBullets : [];
          const bulletTexts: string[] = [];
          for (const b of bulletsRaw) {
            if (b && typeof b === 'object') {
              const txt = `${b.heading || ''} ${b.detail || ''}`.trim();
              if (txt) {
                bulletTexts.push(txt);
                parts.push(txt);
              }
            } else if (typeof b === 'string') {
              bulletTexts.push(b);
              parts.push(b);
            }
          }
          const termsRaw = Array.isArray(p.keyTerms) ? p.keyTerms : [];
          for (const kt of termsRaw) {
            if (kt && typeof kt === 'object') {
              parts.push(`${kt.term || ''} ${kt.definition || ''}`.trim());
            }
          }
          const qsRaw = Array.isArray(p.examQuestions) ? p.examQuestions : [];
          for (const q of qsRaw) {
            if (q && typeof q === 'object') {
              parts.push(`${q.prompt || ''} ${q.modelAnswer || ''}`.trim());
            }
          }
          pagesPreview.push({
            pageNumber: Number(p.pageNumber || i + 1),
            title: pTitle,
            bullets: bulletTexts.slice(0, 6),
            questionsCount: qsRaw.length,
          });
        }
        return {
          id: String(nb.id),
          title: String(nb.title || 'مذكرة A4 محفوظة'),
          subject: String(nb.subject || ''),
          stage: String(nb.stage || ''),
          grade: String(nb.grade || ''),
          teacherName: String(nb.teacherName || ''),
          createdAt: String(nb.createdAt || ''),
          pageCount: pages.length,
          searchBody: parts.join(' · ').slice(0, 18000),
          pagesPreview: pagesPreview.slice(0, 12),
        };
      });
  } catch {
    return [];
  }
}

export function loadLocalLessonPacksForSearch(): LocalLessonPackSummary[] {
  try {
    const raw = localStorage.getItem(LESSON_PACK_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object')
      .map((pack, idx) => {
        const quickCards = Array.isArray(pack.quickCards)
          ? pack.quickCards.map((c: unknown) => String(c || '')).filter(Boolean)
          : [];
        const qs = Array.isArray(pack.examQuestions) ? pack.examQuestions : [];
        const qPrompts = qs
          .map((q: { prompt?: string }) => String(q?.prompt || '').trim())
          .filter(Boolean);
        const essays = Array.isArray(pack.essayAppendix) ? pack.essayAppendix : [];
        const essayTexts = essays
          .map((e: { question?: string; answer?: string; title?: string }) =>
            `${e?.title || ''} ${e?.question || ''} ${e?.answer || ''}`.trim()
          )
          .filter(Boolean);
        return {
          id: String(pack.id || pack.posterId || `pack_${idx}_${pack.createdAt || ''}`),
          title: String(pack.title || pack.examSavedTitle || 'حزمة درس محفوظة'),
          subject: String(pack.subject || ''),
          grade: String(pack.grade || ''),
          stage: String(pack.stage || ''),
          createdAt: String(pack.createdAt || ''),
          flashcardsCount: Number(pack.flashcardsCount || quickCards.length || 0),
          examQuestionsCount: qs.length,
          searchBody: [...quickCards, ...qPrompts, ...essayTexts].join(' · ').slice(0, 18000),
          quickCards: quickCards.slice(0, 10),
          questionsPreview: qPrompts.slice(0, 8),
        };
      });
  } catch {
    return [];
  }
}

export function loadRecentSearchQueries(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCH_QUERIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => typeof x === 'string' && x.trim().length > 0).slice(0, 8);
  } catch {
    return [];
  }
}

export function saveRecentSearchQuery(query: string): string[] {
  const cleaned = query.trim();
  if (cleaned.length < 2) return loadRecentSearchQueries();
  const prev = loadRecentSearchQueries().filter(
    (q) => normalizeArabicSearch(q) !== normalizeArabicSearch(cleaned)
  );
  const next = [cleaned, ...prev].slice(0, 8);
  try {
    localStorage.setItem(RECENT_SEARCH_QUERIES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearRecentSearchQueries(): void {
  try {
    localStorage.removeItem(RECENT_SEARCH_QUERIES_KEY);
  } catch {
    // ignore
  }
}

export function formatSearchDateArabic(iso: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('ar-EG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  } catch {
    return '';
  }
}
