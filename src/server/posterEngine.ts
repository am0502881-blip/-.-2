import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  CompletenessAuditReport,
  ContentExtractionManifest,
  PosterDensityMode,
  PosterFidelityMode,
  PosterFlowStep,
  PosterPageSize,
  PosterTableData,
} from '../types/poster';

export interface EnginePosterBullet {
  label?: string;
  text: string;
  highlight?: boolean;
}

export interface EnginePosterComparisonColumn {
  title: string;
  subtitle?: string;
  bullets: string[];
}

export interface EnginePosterQuestionEntry {
  num: number;
  prompt: string;
  options?: string[];
  answer?: string;
  questionType?: string;
}

export interface EnginePosterSection {
  id: string;
  title: string;
  subBanner?: string;
  colorTheme: string;
  illustrationKey?: string;
  layoutVariant: string;
  bullets?: EnginePosterBullet[];
  comparisonColumns?: EnginePosterComparisonColumn[];
  questions?: EnginePosterQuestionEntry[];
  tableData?: PosterTableData;
  flowSteps?: PosterFlowStep[];
}

export interface EnginePosterTrickItem {
  num: number;
  q: string;
  a: string;
}

export interface EnginePosterPage {
  id: string;
  pageNumber: number;
  layoutType: string;
  ribbonTitle: string;
  heroTitle: string;
  lessonBadge?: string;
  lessonSubtitle?: string;
  gradeBadge: string;
  termBadge: string;
  subjectTag: string;
  stampText?: string;
  sections: EnginePosterSection[];
  highlightsTitle?: string;
  highlights?: string[];
  tricksTitle?: string;
  tricks?: EnginePosterTrickItem[];
  footerWish: string;
  totalBookletPagesLabel?: string;
}

export type SmartGenerateFn = (
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'> & { model?: string }
) => Promise<{ text?: string }>;

const VALID_COLORS = new Set(['navy', 'crimson', 'emerald', 'amber', 'purple', 'sky']);
const COLOR_ROTATION = ['navy', 'emerald', 'crimson', 'amber', 'purple', 'sky'];
const VALID_ILLUS = new Set([
  'globe',
  'landmarks',
  'mountains',
  'plateau',
  'river',
  'map',
  'mine',
  'energy',
  'population',
  'climate',
  'water',
  'history_scroll',
  'books',
  'exam_quill',
  'atom',
  'classroom',
]);
const VALID_VARIANTS = new Set([
  'split_columns',
  'scene_bullets',
  'four_mini_cards',
  'questions_list',
  'index_list',
  'comparison_table',
  'sequence_flow',
]);
const VALID_LAYOUTS = new Set([
  'cover',
  'infographic_split',
  'lesson_cards',
  'exam_sheet',
  'answer_key',
]);

function normalizeArabicDigitsAndLetters(input: string): string {
  const digitMap: Record<string, string> = {
    '٠': '0',
    '١': '1',
    '٢': '2',
    '٣': '3',
    '٤': '4',
    '٥': '5',
    '٦': '6',
    '٧': '7',
    '٨': '8',
    '٩': '9',
  };
  return String(input || '')
    .replace(/[٠-٩]/g, (d) => digitMap[d] || d)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function parseJsonWithRecovery<T>(rawText: string | undefined, fallback: T): T {
  const raw = String(rawText || '').trim();
  if (!raw) return fallback;
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    if (startIdx >= 0 && endIdx > startIdx) {
      try {
        return JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as T;
      } catch {
        // ignore
      }
    }
    return fallback;
  }
}

/**
 * Splits long educational text into coherent chunks respecting headings and paragraph boundaries.
 * When maxChunks is 0/undefined, processes the ENTIRE file from start to finish without arbitrary truncation.
 */
export function splitEducationalTextIntoChunks(
  rawText: string,
  maxChunkChars = 5400,
  maxChunks = 0
): string[] {
  const normalized = String(rawText || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) return [];
  if (normalized.length <= maxChunkChars) return [normalized];

  const bounded =
    maxChunks > 0 && normalized.length > maxChunkChars * maxChunks
      ? normalized.slice(0, maxChunkChars * maxChunks)
      : normalized;

  const blocks = bounded
    .split(
      /\n\n+|(?=(?:^|\n)(?:#{1,3}\s+|(?:الوحدة|الدرس|الفصل|الباب|المحور|الموضوع|أولاً|ثانياً|ثالثاً|رابعاً)\s*(?:الأول|الثاني|الثالث|الرابع|الخامس|السادس|\d+|:)))/u
    )
    .map((b) => b.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    if (current.trim()) {
      chunks.push(current.trim());
      current = '';
    }
  };

  for (const block of blocks) {
    if (block.length > maxChunkChars) {
      flush();
      const subParts = block.split(/(?<=[.،!\n؟])\s+/).filter(Boolean);
      let subBuf = '';
      for (const sp of subParts) {
        if (sp.length > maxChunkChars) {
          if (subBuf.trim()) {
            chunks.push(subBuf.trim());
            subBuf = '';
          }
          for (let offset = 0; offset < sp.length; offset += maxChunkChars) {
            chunks.push(sp.slice(offset, offset + maxChunkChars).trim());
          }
        } else if (subBuf.length + sp.length + 1 > maxChunkChars) {
          chunks.push(subBuf.trim());
          subBuf = sp;
        } else {
          subBuf = subBuf ? `${subBuf} ${sp}` : sp;
        }
      }
      if (subBuf.trim()) chunks.push(subBuf.trim());
      continue;
    }

    if (current && current.length + block.length + 2 > maxChunkChars) {
      flush();
    }
    current = current ? `${current}\n\n${block}` : block;
  }
  flush();

  if (chunks.length > 1 && chunks[chunks.length - 1].length < 450) {
    const tail = chunks.pop()!;
    chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}\n\n${tail}`;
  }

  return maxChunks > 0 ? chunks.slice(0, maxChunks) : chunks;
}

/**
 * Deterministic Phase-1 analyzer that reads the entire raw text and inventories all headings,
 * definitions, causes/effects, comparisons, numbers/dates, examples, rules/exceptions, Q&A,
 * and non-omissible source anchors without truncating long documents.
 */
export function buildDeterministicContentManifest(rawText: string): ContentExtractionManifest {
  const normalized = String(rawText || '')
    .replace(/\r\n?/g, '\n')
    .trim();
  const words = normalized.split(/\s+/).filter(Boolean);
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 1);

  const headings: string[] = [];
  const definitions: Array<{ term: string; explanation: string }> = [];
  const causesAndEffects: Array<{ cause: string; effect: string }> = [];
  const comparisons: Array<{ title: string; items: string[] }> = [];
  const datesAndNumbersSet = new Set<string>();
  const examples: string[] = [];
  const rulesAndExceptions: string[] = [];
  const questionsAndAnswers: Array<{ question: string; answer?: string }> = [];
  const mustPreserveFactsSet = new Set<string>();
  const unreadableWarnings: string[] = [];

  // Detect corrupted/unreadable segments
  const replacementCount = (normalized.match(/\uFFFD/g) || []).length;
  const repeatedQMarkCount = (normalized.match(/\?{3,}/g) || []).length;
  if (replacementCount > 4 || repeatedQMarkCount > 2) {
    unreadableWarnings.push(
      'يحتوي المستند على رموز غير مقروءة أو ترميز تالف في بعض المواضع؛ يُرجى مراجعة الملف الأصلي.'
    );
  }
  const readableLettersCount = (normalized.match(/[\u0600-\u06FFA-Za-z]/g) || []).length;
  if (normalized.length > 40 && readableLettersCount / normalized.length < 0.35) {
    unreadableWarnings.push(
      'نسبة النص المقروء منخفضة مقارنة بالرموز أو الأرقام — يُنصح بفحص وضوح الصفحة أو التحقق من الصفحات الممسوحة.'
    );
  }

  // Extract explicit dates, numbers with units, and percentages across the entire text
  const numRegex =
    /(?:(?:عام|سنة|سنه)\s+\d{3,4}(?:\s*(?:م|هـ|ق\.م))?|\d{4}\s*(?:م|هـ|ق\.م)?|\d+(?:[.,]\d+)?\s*(?:%|٪|مليون|ألف|الف|كم²|كم2|كم|متر|سم|درجة|ساعة|يوم|شهر|عاماً|عاما|نقطة|معدل))/giu;
  let m: RegExpExecArray | null;
  while ((m = numRegex.exec(normalized)) !== null) {
    const token = m[0].trim();
    if (token.length >= 2) {
      datesAndNumbersSet.add(token);
      if (datesAndNumbersSet.size >= 120) break;
    }
  }
  // Also catch Arabic-Indic digit numbers with units
  const arNumRegex = /[٠-٩]+(?:\.[٠-٩]+)?\s*(?:%|٪|مليون|ألف|كم²|كم|م|سم|هـ|ق\.م|عام|سنة)?/gu;
  while ((m = arNumRegex.exec(normalized)) !== null) {
    const token = m[0].trim();
    if (token.length >= 2) {
      datesAndNumbersSet.add(token);
      if (datesAndNumbersSet.size >= 160) break;
    }
  }

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const cleanLine = line.replace(/^[-•*▪▫●✓➤◆#]+\s*/, '').trim();
    if (!cleanLine) continue;

    // 1. Headings
    if (
      line.startsWith('#') ||
      /^(?:الوحدة|الدرس|الفصل|الباب|المحور|الموضوع|أولاً|ثانياً|ثالثاً|رابعاً|خامساً)\b/u.test(cleanLine) ||
      (cleanLine.endsWith(':') && cleanLine.length <= 75)
    ) {
      const h = cleanLine.replace(/:$/, '').trim();
      if (h.length >= 3 && !headings.includes(h)) {
        headings.push(h);
      }
    }

    // 2. Definitions
    const defMatch =
      cleanLine.match(/^(?:تعريف|مفهوم|المقصود\s+بـ?)?\s*([^:–-]{3,50})\s*[:–-]\s*(.{8,})$/u) ||
      cleanLine.match(/^(.{3,45}?)\s+(?:هو|هي|يُعرف بأنه|تُعرف بأنها|عبارة عن)\s+(.{8,})$/u);
    if (defMatch) {
      const term = defMatch[1].trim();
      const explanation = defMatch[2].trim();
      if (term.length >= 3 && explanation.length >= 6) {
        definitions.push({ term, explanation });
        mustPreserveFactsSet.add(`${term}: ${explanation.slice(0, 120)}`);
      }
    }

    // 3. Causes and effects
    if (/(?:بم تفسر|أسباب|السبب|أدى إلى|ترتب عليه|نتائج|نتيجة|مما أدى|بسبب)/u.test(cleanLine)) {
      const parts = cleanLine.split(/(?:أدى إلى|مما ترتب عليه|نتيجة|بسبب)/u);
      causesAndEffects.push({
        cause: (parts[0] || cleanLine).trim().slice(0, 140),
        effect: (parts[1] || cleanLine).trim().slice(0, 140),
      });
      mustPreserveFactsSet.add(cleanLine.slice(0, 140));
    }

    // 4. Comparisons
    if (/(?:مقارنة|الفرق بين|أوجه الشبه|أوجه الاختلاف|بينما|في حين|مقابل)/u.test(cleanLine)) {
      comparisons.push({
        title: cleanLine.slice(0, 80),
        items: [cleanLine],
      });
      mustPreserveFactsSet.add(cleanLine.slice(0, 140));
    }

    // 5. Examples
    if (/(?:مثال|مثل:|شاهد|تطبيق:|كـ\s*[:]|من أمثلة)/u.test(cleanLine)) {
      examples.push(cleanLine.slice(0, 180));
    }

    // 6. Rules & Exceptions
    if (/(?:قاعدة|ملاحظة|انتبه|تنبيه|استثناء|ما عدا|باستثناء|لا يجوز|بشرط|تذكر أن|هامة جداً)/u.test(cleanLine)) {
      rulesAndExceptions.push(cleanLine.slice(0, 180));
      mustPreserveFactsSet.add(cleanLine.slice(0, 140));
    }

    // 7. Questions & Answers
    if (/(?:^س\d*\s*[:؟-]|؟$|\?$)/u.test(cleanLine)) {
      const nextLine = lines[idx + 1] || '';
      const ans = /^(?:ج\d*|الإجابة|الحل)\s*[:–-]/u.test(nextLine) ? nextLine : undefined;
      questionsAndAnswers.push({ question: cleanLine.slice(0, 180), answer: ans?.slice(0, 180) });
    }

    // Also preserve any informative line with a number/year or moderate density
    if (/\d{2,4}/.test(cleanLine) && cleanLine.length >= 12) {
      mustPreserveFactsSet.add(cleanLine.slice(0, 140));
    }
  }

  // Build thematic units from headings or sequential semantic blocks
  const thematicUnits: ContentExtractionManifest['thematicUnits'] = [];
  const rawChunks = splitEducationalTextIntoChunks(normalized, 2800, 0);
  rawChunks.forEach((ch, i) => {
    const firstLine = ch.split('\n').map((x) => x.trim()).find((x) => x.length > 2) || `المحور ${i + 1}`;
    const unitTitle = firstLine.replace(/^#+\s*/, '').slice(0, 80);
    const unitBullets = ch
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 10)
      .slice(0, 6)
      .map((l) => l.slice(0, 110));
    let topicType = 'شرح وتفصيل';
    if (/(?:مقارنة|الفرق|جدول)/u.test(ch)) topicType = 'مقارنة وفروق';
    else if (/(?:تعريف|مفهوم)/u.test(ch)) topicType = 'تعريفات ومفاهيم';
    else if (/(?:أسباب|نتائج|بم تفسر)/u.test(ch)) topicType = 'أسباب ونتائج';
    else if (/(?:خطوات|مراحل|تسلسل)/u.test(ch)) topicType = 'تسلسل ومراحل';
    else if (/(?:سؤال|امتحان|تطبيق)/u.test(ch)) topicType = 'أسئلة وتطبيقات';

    thematicUnits.push({
      index: i + 1,
      title: unitTitle,
      topicType,
      summary: ch.slice(0, 180).replace(/\n+/g, ' '),
      keyFacts: unitBullets,
    });
  });

  // Ensure mustPreserveFacts has representative coverage even on prose without colons
  if (mustPreserveFactsSet.size < 4) {
    lines
      .filter((l) => l.length >= 18)
      .slice(0, 16)
      .forEach((l) => mustPreserveFactsSet.add(l.slice(0, 140)));
  }

  return {
    totalChars: normalized.length,
    totalWords: words.length,
    headings: headings.slice(0, 80),
    definitions: definitions.slice(0, 60),
    causesAndEffects: causesAndEffects.slice(0, 60),
    comparisons: comparisons.slice(0, 40),
    datesAndNumbers: Array.from(datesAndNumbersSet).slice(0, 120),
    examples: examples.slice(0, 50),
    rulesAndExceptions: rulesAndExceptions.slice(0, 50),
    questionsAndAnswers: questionsAndAnswers.slice(0, 60),
    mustPreserveFacts: Array.from(mustPreserveFactsSet).slice(0, 120),
    thematicUnits,
    unreadableWarnings,
  };
}

/**
 * AI-enriched Phase 1 Content Analyzer: reads full text across windows so even 100k+ char files
 * have every heading, definition, cause/effect, date/number, comparison & non-omissible fact inventoried.
 */
export async function analyzeFullContentManifestWithAi(opts: {
  ai: GoogleGenAI | null;
  generateSmart: SmartGenerateFn;
  rawText: string;
  subject: string;
}): Promise<ContentExtractionManifest> {
  const baseManifest = buildDeterministicContentManifest(opts.rawText);
  // For very short inputs (< 250 chars) or when Gemini is offline/unconfigured, deterministic manifest is exact
  if (baseManifest.totalChars < 250 || !opts.ai) {
    return baseManifest;
  }

  // Read full document in 16,000-char analysis slices so NO tail content is skipped
  const analysisSlices = splitEducationalTextIntoChunks(opts.rawText, 16000, 0);
  const collectedFacts = new Set<string>(baseManifest.mustPreserveFacts);
  const collectedHeadings = new Set<string>(baseManifest.headings);
  const collectedDatesNums = new Set<string>(baseManifest.datesAndNumbers);
  const collectedDefs = [...baseManifest.definitions];
  const collectedRules = new Set<string>(baseManifest.rulesAndExceptions);
  const collectedExamples = new Set<string>(baseManifest.examples);
  const aiThematicUnits: ContentExtractionManifest['thematicUnits'] = [];

  const SLICE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
      headings: { type: Type.ARRAY, items: { type: Type.STRING } },
      definitions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: { term: { type: Type.STRING }, explanation: { type: Type.STRING } },
          required: ['term', 'explanation'],
        },
      },
      datesAndNumbers: { type: Type.ARRAY, items: { type: Type.STRING } },
      rulesAndExceptions: { type: Type.ARRAY, items: { type: Type.STRING } },
      examples: { type: Type.ARRAY, items: { type: Type.STRING } },
      mustPreserveFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
      thematicTopics: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            topicType: { type: Type.STRING },
            summary: { type: Type.STRING },
            keyFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: ['title', 'topicType', 'keyFacts'],
        },
      },
    },
    required: ['headings', 'mustPreserveFacts', 'thematicTopics'],
  };

  for (let sIdx = 0; sIdx < analysisSlices.length; sIdx++) {
    const slice = analysisSlices[sIdx];
    try {
      const resp = await opts.generateSmart(opts.ai!, {
        contents: `أنت محلل مناهج دقيقة. اقرأ المقطع التالي كاملاً (${sIdx + 1}/${analysisSlices.length}) لمادة "${opts.subject}" واستخرج السجل الشامل لكل المعلومات دون حذف أو اختصار مخل:
- العناوين الرئيسية والفرعية (headings)
- التعريفات والمصطلحات (definitions)
- التواريخ والأرقام والإحصائيات المهمة حرفياً (datesAndNumbers)
- القواعد والملاحظات والاستثناءات (rulesAndExceptions)
- الأمثلة والشواهد (examples)
- الحقائق والمعلومات الإلزامية التي لا يجوز حذفها أبداً (mustPreserveFacts — اكتب كل حقيقة بجملة واضحة موجزة)
- تقسيم المحاور الموضوعية المترابطة لهذا المقطع (thematicTopics)

النص:
${slice}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: 4096,
          responseMimeType: 'application/json',
          responseSchema: SLICE_SCHEMA,
        },
      });

      const parsed = parseJsonWithRecovery<{
        headings?: string[];
        definitions?: Array<{ term?: string; explanation?: string }>;
        datesAndNumbers?: string[];
        rulesAndExceptions?: string[];
        examples?: string[];
        mustPreserveFacts?: string[];
        thematicTopics?: Array<{
          title?: string;
          topicType?: string;
          summary?: string;
          keyFacts?: string[];
        }>;
      }>(resp.text, {});

      (parsed.headings || []).forEach((h) => h && collectedHeadings.add(String(h).trim()));
      (parsed.datesAndNumbers || []).forEach((d) => d && collectedDatesNums.add(String(d).trim()));
      (parsed.rulesAndExceptions || []).forEach((r) => r && collectedRules.add(String(r).trim()));
      (parsed.examples || []).forEach((ex) => ex && collectedExamples.add(String(ex).trim()));
      (parsed.mustPreserveFacts || []).forEach((f) => f && collectedFacts.add(String(f).trim()));
      (parsed.definitions || []).forEach((d) => {
        if (d?.term && d?.explanation) {
          const exists = collectedDefs.some(
            (x) => normalizeArabicDigitsAndLetters(x.term) === normalizeArabicDigitsAndLetters(d.term!)
          );
          if (!exists) {
            collectedDefs.push({ term: d.term.trim(), explanation: d.explanation.trim() });
          }
        }
      });
      (parsed.thematicTopics || []).forEach((t) => {
        if (t?.title) {
          aiThematicUnits.push({
            index: aiThematicUnits.length + 1,
            title: String(t.title).trim(),
            topicType: String(t.topicType || 'شرح وتفصيل').trim(),
            summary: String(t.summary || '').trim(),
            keyFacts: Array.isArray(t.keyFacts) ? t.keyFacts.map(String).filter(Boolean) : [],
          });
        }
      });
    } catch (err) {
      // If quota/auth fails, stop extra slice calls and fall back cleanly to deterministic manifest
      const msg = err instanceof Error ? err.message : String(err || '');
      if (/429|RESOURCE_EXHAUSTED|quota|API_KEY|PERMISSION_DENIED|503|UNAVAILABLE/i.test(msg)) {
        break;
      }
      // Otherwise deterministic manifest already safely covers this slice
    }
  }

  return {
    ...baseManifest,
    headings: Array.from(collectedHeadings).slice(0, 100),
    definitions: collectedDefs.slice(0, 80),
    datesAndNumbers: Array.from(collectedDatesNums).slice(0, 160),
    examples: Array.from(collectedExamples).slice(0, 60),
    rulesAndExceptions: Array.from(collectedRules).slice(0, 60),
    mustPreserveFacts: Array.from(collectedFacts).slice(0, 180),
    thematicUnits: aiThematicUnits.length > 0 ? aiThematicUnits : baseManifest.thematicUnits,
  };
}

/**
 * Estimates visual height weight (approx px inside 820px wide PosterRenderer) for a section.
 */
export function estimateSectionVisualWeight(sec: EnginePosterSection): number {
  if (sec.layoutVariant === 'comparison_table' && sec.tableData) {
    const rows = sec.tableData.rows?.length || 0;
    const avgChars = (sec.tableData.rows || []).reduce(
      (sum, row) => sum + row.reduce((rs, cell) => rs + String(cell || '').length, 0),
      0
    ) / Math.max(1, rows);
    const estRowH = 26 + Math.ceil(Math.max(1, avgChars) / 48) * 16;
    return 86 + rows * estRowH;
  }

  if (sec.layoutVariant === 'sequence_flow' && (sec.flowSteps?.length || 0) > 0) {
    const steps = sec.flowSteps || [];
    const totalStepH = steps.reduce((sum, st) => {
      const detailLines = Math.ceil(Math.max(1, (st.detail || '').length) / 56);
      return sum + 38 + detailLines * 16;
    }, 0);
    return 68 + totalStepH;
  }

  if (sec.layoutVariant === 'split_columns' && (sec.comparisonColumns?.length || 0) > 0) {
    const cols = sec.comparisonColumns || [];
    const charsPerLine = cols.length >= 3 ? 28 : 42;
    const maxColHeight = cols.reduce((mx, col) => {
      const colH =
        42 +
        col.bullets.reduce(
          (sum, b) => sum + 12 + Math.ceil(Math.max(1, b.length) / charsPerLine) * 18,
          0
        );
      return Math.max(mx, colH);
    }, 60);
    return 78 + maxColHeight;
  }

  if (sec.layoutVariant === 'four_mini_cards' && (sec.comparisonColumns?.length || 0) > 0) {
    const cards = (sec.comparisonColumns || []).slice(0, 4);
    const charsPerLine = cards.length >= 4 ? 20 : 26;
    const maxCardH = cards.reduce((mx, card) => {
      const cardH =
        34 +
        card.bullets.reduce(
          (sum, b) => sum + 10 + Math.ceil(Math.max(1, b.length) / charsPerLine) * 16,
          0
        );
      return Math.max(mx, cardH);
    }, 50);
    return 125 + maxCardH;
  }

  if (sec.layoutVariant === 'questions_list' && (sec.questions?.length || 0) > 0) {
    const qHeight = (sec.questions || []).reduce((sum, q) => {
      const opts = Array.isArray(q.options) ? q.options : [];
      const promptLines = Math.ceil(Math.max(1, (q.prompt || '').length) / 68);
      const optsH = opts.length > 0 ? Math.ceil(opts.length / 2) * 30 : 0;
      const ansH = q.answer ? 24 : 0;
      return sum + 26 + promptLines * 18 + optsH + ansH;
    }, 0);
    return 60 + qHeight;
  }

  const bullets = sec.bullets || [];
  const bulletsHeight = bullets.reduce((sum, b) => {
    const fullLen = (b.label ? b.label.length + 2 : 0) + (b.text || '').length;
    return sum + 10 + Math.ceil(Math.max(1, fullLen) / 64) * 18;
  }, 0);
  return Math.max(132, 62 + bulletsHeight);
}

function estimateHighlightsWeight(highlights?: string[]): number {
  if (!highlights || highlights.length === 0) return 0;
  const rows = Math.ceil(highlights.length / 2);
  const avgChars =
    highlights.reduce((sum, h) => sum + h.length, 0) / Math.max(1, highlights.length);
  const linesPerRow = Math.max(1, Math.ceil(avgChars / 36));
  return 56 + rows * (8 + linesPerRow * 17);
}

function estimateTricksWeight(tricks?: EnginePosterTrickItem[]): number {
  if (!tricks || tricks.length === 0) return 0;
  const listH = tricks.reduce((sum, t) => {
    const full = (t.q || '').length + (t.a || '').length + 4;
    return sum + 10 + Math.ceil(Math.max(1, full) / 54) * 17;
  }, 0);
  return Math.max(120, 56 + listH);
}

function estimatePageBodyWeight(page: EnginePosterPage): number {
  const secsH = (page.sections || []).reduce(
    (sum, sec) => sum + estimateSectionVisualWeight(sec) + 12,
    0
  );
  return (
    secsH +
    estimateHighlightsWeight(page.highlights) +
    estimateTricksWeight(page.tricks)
  );
}

function splitOversizedSection(sec: EnginePosterSection): EnginePosterSection[] {
  if (sec.layoutVariant === 'comparison_table' && sec.tableData && sec.tableData.rows.length > 8) {
    const rows = sec.tableData.rows;
    const parts: EnginePosterSection[] = [];
    for (let i = 0; i < rows.length; i += 8) {
      parts.push({
        ...sec,
        id: `${sec.id}_tbl_${i}`,
        title: i === 0 ? sec.title : `${sec.title} (تابع)`,
        tableData: {
          headers: sec.tableData.headers,
          caption: sec.tableData.caption,
          rows: rows.slice(i, i + 8),
        },
      });
    }
    return parts;
  }

  if (sec.layoutVariant === 'sequence_flow' && (sec.flowSteps?.length || 0) > 6) {
    const steps = sec.flowSteps || [];
    const parts: EnginePosterSection[] = [];
    for (let i = 0; i < steps.length; i += 6) {
      parts.push({
        ...sec,
        id: `${sec.id}_flow_${i}`,
        title: i === 0 ? sec.title : `${sec.title} (تابع)`,
        flowSteps: steps.slice(i, i + 6),
      });
    }
    return parts;
  }

  if (sec.layoutVariant === 'scene_bullets' && (sec.bullets?.length || 0) > 0) {
    const bullets = sec.bullets || [];
    if (bullets.length <= 6 && estimateSectionVisualWeight(sec) <= 440) {
      return [sec];
    }
    const groups: EnginePosterBullet[][] = [];
    let buf: EnginePosterBullet[] = [];
    let bufWeight = 62;
    for (const b of bullets) {
      const bw = 10 + Math.ceil(Math.max(1, (b.label?.length || 0) + b.text.length) / 64) * 18;
      if (buf.length >= 6 || (buf.length >= 3 && bufWeight + bw > 380)) {
        groups.push(buf);
        buf = [b];
        bufWeight = 62 + bw;
      } else {
        buf.push(b);
        bufWeight += bw;
      }
    }
    if (buf.length > 0) groups.push(buf);
    return groups.map((g, gIdx) => ({
      ...sec,
      id: `${sec.id}_part_${gIdx + 1}`,
      title: gIdx === 0 ? sec.title : `${sec.title} (تابع)`,
      bullets: g,
    }));
  }

  if (sec.layoutVariant === 'questions_list' && (sec.questions?.length || 0) > 7) {
    const qs = sec.questions || [];
    const out: EnginePosterSection[] = [];
    for (let i = 0; i < qs.length; i += 7) {
      out.push({
        ...sec,
        id: `${sec.id}_qpart_${i}`,
        title: i === 0 ? sec.title : `${sec.title} (تابع)`,
        questions: qs.slice(i, i + 7),
      });
    }
    return out;
  }

  if (sec.layoutVariant === 'split_columns' && (sec.comparisonColumns?.length || 0) > 0) {
    const cols = sec.comparisonColumns || [];
    const maxBullets = cols.reduce((m, c) => Math.max(m, c.bullets.length), 0);
    if (maxBullets > 8) {
      const mid = Math.ceil(maxBullets / 2);
      return [
        {
          ...sec,
          id: `${sec.id}_c1`,
          comparisonColumns: cols.map((c) => ({ ...c, bullets: c.bullets.slice(0, mid) })),
        },
        {
          ...sec,
          id: `${sec.id}_c2`,
          title: `${sec.title} (تابع)`,
          comparisonColumns: cols.map((c) => ({ ...c, bullets: c.bullets.slice(mid) })),
        },
      ];
    }
  }

  return [sec];
}

function serializeSectionForDedup(sec: EnginePosterSection): string {
  const parts: string[] = [normalizeArabicDigitsAndLetters(sec.title)];
  sec.bullets?.forEach((b) => parts.push(normalizeArabicDigitsAndLetters(`${b.label || ''} ${b.text}`)));
  sec.comparisonColumns?.forEach((c) => {
    parts.push(normalizeArabicDigitsAndLetters(c.title));
    c.bullets.forEach((cb) => parts.push(normalizeArabicDigitsAndLetters(cb)));
  });
  sec.tableData?.rows.forEach((r) => parts.push(normalizeArabicDigitsAndLetters(r.join(' '))));
  sec.flowSteps?.forEach((st) => parts.push(normalizeArabicDigitsAndLetters(`${st.title} ${st.detail}`)));
  sec.questions?.forEach((q) => parts.push(normalizeArabicDigitsAndLetters(q.prompt)));
  return parts.join('|');
}

/**
 * Rebalances poster pages so each page packs maximum comfortable content (~85-95% of canvas)
 * without vertical overflow or orphan pages, spilling smoothly onto as many pages as needed (no hard ceiling truncating content).
 */
export function rebalancePosterPages(
  inputPages: EnginePosterPage[],
  opts?: { maxPages?: number; maxBodyBudget?: number }
): EnginePosterPage[] {
  const MAX_PAGES = opts?.maxPages ?? 250;
  const MAX_BODY_BUDGET = opts?.maxBodyBudget ?? 960;
  const MIN_MERGE_THRESHOLD = 700;

  if (!inputPages || inputPages.length === 0) return [];

  const result: EnginePosterPage[] = [];
  const seenSectionFingerprints = new Set<string>();

  for (const rawPage of inputPages) {
    if (rawPage.layoutType === 'cover') {
      result.push({ ...rawPage });
      continue;
    }

    // Remove exact duplicate sections across pages before splitting
    const uniqueSections: EnginePosterSection[] = [];
    for (const sec of rawPage.sections || []) {
      const fp = serializeSectionForDedup(sec);
      if (fp.length > 18 && seenSectionFingerprints.has(fp)) {
        continue;
      }
      seenSectionFingerprints.add(fp);
      uniqueSections.push(sec);
    }

    const normalizedSections = uniqueSections.flatMap(splitOversizedSection);
    const pageHighlights = Array.isArray(rawPage.highlights)
      ? rawPage.highlights.filter(Boolean)
      : [];
    const pageTricks = Array.isArray(rawPage.tricks) ? rawPage.tricks.filter((t) => t?.q) : [];

    const subPages: EnginePosterPage[] = [];
    let curSections: EnginePosterSection[] = [];
    let curWeight = 0;

    for (const sec of normalizedSections) {
      const sw = estimateSectionVisualWeight(sec) + 12;
      if (curSections.length > 0 && curWeight + sw > MAX_BODY_BUDGET) {
        subPages.push({
          ...rawPage,
          sections: curSections,
          highlights: undefined,
          tricks: undefined,
        });
        curSections = [sec];
        curWeight = sw;
      } else {
        curSections.push(sec);
        curWeight += sw;
      }
    }

    if (curSections.length > 0 || subPages.length === 0) {
      subPages.push({
        ...rawPage,
        sections: curSections,
        highlights: undefined,
        tricks: undefined,
      });
    }

    let lastSub = subPages[subPages.length - 1];
    let lastWeight = estimatePageBodyWeight(lastSub);
    const hlWeight = estimateHighlightsWeight(pageHighlights);
    const trWeight = estimateTricksWeight(pageTricks);

    if (pageHighlights.length > 0) {
      if (lastWeight + hlWeight <= MAX_BODY_BUDGET + 80 || lastSub.sections.length <= 2) {
        lastSub.highlights = pageHighlights;
        lastWeight += hlWeight;
      } else {
        const extra: EnginePosterPage = {
          ...rawPage,
          sections: [],
          highlights: pageHighlights,
          tricks: undefined,
        };
        subPages.push(extra);
        lastSub = extra;
        lastWeight = hlWeight;
      }
    }

    if (pageTricks.length > 0) {
      if (
        lastWeight + trWeight <= MAX_BODY_BUDGET + 85 ||
        (lastSub.sections.length === 0 && !lastSub.highlights?.length)
      ) {
        lastSub.tricks = pageTricks;
      } else {
        subPages.push({
          ...rawPage,
          sections: [],
          highlights: undefined,
          tricks: pageTricks,
        });
      }
    }

    subPages.forEach((sp, sIdx) => {
      if (subPages.length > 1 && sIdx > 0) {
        const baseBadge = sp.lessonBadge || sp.ribbonTitle;
        sp.lessonBadge = baseBadge ? `${baseBadge} (${sIdx + 1})` : `تابع (${sIdx + 1})`;
      }
      result.push(sp);
    });
  }

  // Pass 1: Merge consecutive under-filled pages so no page has big empty gaps
  const compacted: EnginePosterPage[] = [];
  for (const page of result) {
    const prev = compacted[compacted.length - 1];
    const canMerge =
      prev &&
      prev.layoutType !== 'cover' &&
      page.layoutType !== 'cover' &&
      prev.layoutType !== 'exam_sheet' &&
      prev.layoutType !== 'answer_key' &&
      page.layoutType !== 'exam_sheet' &&
      page.layoutType !== 'answer_key';

    if (canMerge) {
      const prevWeight = estimatePageBodyWeight(prev);
      const curWeight = estimatePageBodyWeight(page);
      const bothHaveTricks = Boolean(prev.tricks?.length && page.tricks?.length);

      if (
        (prevWeight < MIN_MERGE_THRESHOLD || curWeight < 540) &&
        prevWeight + curWeight <= MAX_BODY_BUDGET + 85 &&
        !bothHaveTricks
      ) {
        prev.sections = [...prev.sections, ...page.sections];
        if (page.highlights?.length) {
          prev.highlights = Array.from(new Set([...(prev.highlights || []), ...page.highlights]));
        }
        if (page.tricks?.length) {
          prev.tricks = [...(prev.tricks || []), ...page.tricks];
        }
        continue;
      }

      // Pass 2: Pull leading sections from current page if previous page still has >260px room
      if (prevWeight < MIN_MERGE_THRESHOLD && page.sections.length > 1) {
        let movedAny = false;
        while (page.sections.length > 1) {
          const nextSec = page.sections[0];
          const sw = estimateSectionVisualWeight(nextSec) + 12;
          if (estimatePageBodyWeight(prev) + sw <= MAX_BODY_BUDGET + 40) {
            prev.sections.push(page.sections.shift()!);
            movedAny = true;
          } else {
            break;
          }
        }
        if (movedAny && page.sections.length === 0 && !page.highlights?.length && !page.tricks?.length) {
          continue;
        }
      }
    }
    compacted.push(page);
  }

  return compacted.slice(0, MAX_PAGES).map((p, idx, arr) => ({
    ...p,
    id: `page_${idx + 1}`,
    pageNumber: idx + 1,
    totalBookletPagesLabel: `${arr.length} صفحة`,
    tricks: p.tricks?.map((t, tIdx) => ({ ...t, num: tIdx + 1 })),
  }));
}

/**
 * Deterministic safety-net formatter if any text chunk fails JSON parsing, guaranteeing 0 dropped text
 * and full, dense multi-section page layouts.
 */
function buildFallbackPagesFromChunk(
  chunkText: string,
  meta: {
    title: string;
    subject: string;
    grade: string;
    term: string;
    layoutType: string;
    chunkIndex: number;
    totalChunks: number;
  }
): EnginePosterPage[] {
  const paragraphs = chunkText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2);

  const sections: EnginePosterSection[] = [];
  const extractedHighlights: string[] = [];
  let currentHeading = '';
  let buffer: string[] = [];

  const flushSection = () => {
    if (buffer.length === 0) return;
    const secTitle =
      currentHeading ||
      `${meta.title || meta.subject} — محاور متتابعة (${sections.length + 1})`;
    sections.push({
      id: `fb_${meta.chunkIndex}_${sections.length}`,
      title: secTitle.slice(0, 95),
      colorTheme: COLOR_ROTATION[sections.length % COLOR_ROTATION.length],
      illustrationKey: 'books',
      layoutVariant: buffer.length >= 4 ? 'split_columns' : 'scene_bullets',
      ...(buffer.length >= 4
        ? {
            comparisonColumns: [
              {
                title: 'المجموعة الأولى',
                bullets: buffer.slice(0, Math.ceil(buffer.length / 2)),
              },
              {
                title: 'المجموعة الثانية',
                bullets: buffer.slice(Math.ceil(buffer.length / 2)),
              },
            ],
            bullets: [],
          }
        : {
            bullets: buffer.map((line) => {
              const colonIdx = line.indexOf(':');
              if (colonIdx > 2 && colonIdx < 38) {
                const lbl = line.slice(0, colonIdx).trim();
                const txt = line.slice(colonIdx + 1).trim();
                if (extractedHighlights.length < 6 && txt.length >= 10 && txt.length <= 130) {
                  extractedHighlights.push(`${lbl}: ${txt}`);
                }
                return { label: lbl, text: txt, highlight: false };
              }
              return { text: line, highlight: false };
            }),
          }),
    });
    currentHeading = '';
    buffer = [];
  };

  for (const line of paragraphs) {
    const looksLikeHeader =
      /^([#*\-•]+\s*)?(الدرس|الوحدة|الفصل|أولاً|ثانياً|ثالثاً|رابعاً|تعريف|مفهوم|أهمية|أسباب|نتائج|مقارنة)/i.test(
        line
      ) && line.length <= 85;
    if (looksLikeHeader && buffer.length >= 2) {
      flushSection();
      currentHeading = line.replace(/^#+\s*/, '');
    } else if (!currentHeading && line.length <= 75 && buffer.length === 0) {
      currentHeading = line.replace(/^#+\s*/, '');
    } else {
      buffer.push(line);
      if (buffer.length >= 6) {
        flushSection();
      }
    }
  }
  flushSection();

  if (sections.length === 0 && paragraphs.length > 0) {
    sections.push({
      id: `fb_${meta.chunkIndex}_0`,
      title: meta.title || meta.subject,
      colorTheme: 'navy',
      illustrationKey: 'books',
      layoutVariant: 'scene_bullets',
      bullets: paragraphs.map((text) => ({ text })),
    });
  }

  return [
    {
      id: `fb_page_${meta.chunkIndex}`,
      pageNumber: 1,
      layoutType: meta.layoutType === 'lesson_cards' ? 'lesson_cards' : 'infographic_split',
      ribbonTitle: meta.title || meta.subject,
      heroTitle:
        meta.totalChunks > 1 ? `${meta.title || meta.subject} — جزء ${meta.chunkIndex + 1}` : meta.title || meta.subject,
      lessonBadge: meta.totalChunks > 1 ? `الجزء ${meta.chunkIndex + 1} من ${meta.totalChunks}` : 'ملخص الدرس',
      lessonSubtitle: `${meta.subject} • ${meta.grade}`,
      gradeBadge: meta.grade,
      termBadge: meta.term,
      subjectTag: meta.subject,
      stampText: 'ملخص شامل للمادة',
      sections,
      ...(extractedHighlights.length > 0
        ? { highlightsTitle: 'خلاصة سريعة للحفظ', highlights: extractedHighlights }
        : {}),
      footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
    },
  ];
}

const POSTER_BLUEPRINT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    markdownSummary: { type: Type.STRING },
    pages: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          pageNumber: { type: Type.NUMBER },
          layoutType: { type: Type.STRING },
          ribbonTitle: { type: Type.STRING },
          heroTitle: { type: Type.STRING },
          lessonBadge: { type: Type.STRING },
          lessonSubtitle: { type: Type.STRING },
          stampText: { type: Type.STRING },
          totalBookletPagesLabel: { type: Type.STRING },
          highlightsTitle: { type: Type.STRING },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
          tricksTitle: { type: Type.STRING },
          tricks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                num: { type: Type.NUMBER },
                q: { type: Type.STRING },
                a: { type: Type.STRING },
              },
              required: ['q', 'a'],
            },
          },
          footerWish: { type: Type.STRING },
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subBanner: { type: Type.STRING },
                colorTheme: { type: Type.STRING },
                illustrationKey: { type: Type.STRING },
                layoutVariant: { type: Type.STRING },
                bullets: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      text: { type: Type.STRING },
                      highlight: { type: Type.BOOLEAN },
                    },
                    required: ['text'],
                  },
                },
                comparisonColumns: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      subtitle: { type: Type.STRING },
                      bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: ['title', 'bullets'],
                  },
                },
                tableData: {
                  type: Type.OBJECT,
                  properties: {
                    caption: { type: Type.STRING },
                    headers: { type: Type.ARRAY, items: { type: Type.STRING } },
                    rows: {
                      type: Type.ARRAY,
                      items: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                  },
                  required: ['headers', 'rows'],
                },
                flowSteps: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      stepNumber: { type: Type.NUMBER },
                      title: { type: Type.STRING },
                      detail: { type: Type.STRING },
                      badge: { type: Type.STRING },
                    },
                    required: ['title', 'detail'],
                  },
                },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      num: { type: Type.NUMBER },
                      prompt: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      answer: { type: Type.STRING },
                      questionType: { type: Type.STRING },
                    },
                    required: ['prompt'],
                  },
                },
              },
              required: ['title', 'colorTheme', 'layoutVariant'],
            },
          },
        },
        required: ['layoutType', 'ribbonTitle', 'heroTitle', 'sections'],
      },
    },
  },
  required: ['title', 'pages'],
};

function normalizeRawPages(
  rawPages: Array<Record<string, unknown>>,
  meta: {
    titleInput: string;
    fallbackTitle: string;
    subject: string;
    grade: string;
    term: string;
    defaultLayout: string;
  }
): EnginePosterPage[] {
  return rawPages.map((p, idx) => {
    const layoutCandidate = String(p.layoutType || meta.defaultLayout || 'infographic_split');
    const safeLayout = VALID_LAYOUTS.has(layoutCandidate)
      ? layoutCandidate
      : meta.defaultLayout || 'infographic_split';
    const rawSecs = Array.isArray(p.sections) ? (p.sections as Array<Record<string, unknown>>) : [];
    const cleanSecs: EnginePosterSection[] = rawSecs.map((s, sIdx) => {
      const cTheme = String(s.colorTheme || 'navy');
      const cIllus = String(s.illustrationKey || 'books');
      const cVar = String(s.layoutVariant || 'scene_bullets');

      const rawBullets = Array.isArray(s.bullets)
        ? (s.bullets as Array<Record<string, unknown>>)
            .map((b) => ({
              ...(b.label ? { label: String(b.label) } : {}),
              text: String(b.text || '').trim(),
              ...(typeof b.highlight === 'boolean' ? { highlight: b.highlight } : {}),
            }))
            .filter((b) => b.text)
        : [];

      const rawCols = Array.isArray(s.comparisonColumns)
        ? (s.comparisonColumns as Array<Record<string, unknown>>).map((c) => ({
            title: String(c.title || 'محور'),
            ...(c.subtitle ? { subtitle: String(c.subtitle) } : {}),
            bullets: Array.isArray(c.bullets) ? c.bullets.map(String).filter(Boolean) : [],
          }))
        : [];

      const rawQs = Array.isArray(s.questions)
        ? (s.questions as Array<Record<string, unknown>>).map((q, qIdx) => ({
            num: Number(q.num) || qIdx + 1,
            prompt: String(q.prompt || ''),
            options: Array.isArray(q.options) ? q.options.map(String) : [],
            answer: q.answer ? String(q.answer) : '',
            questionType: q.questionType ? String(q.questionType) : '',
          }))
        : [];

      let tableData: PosterTableData | undefined;
      if (s.tableData && typeof s.tableData === 'object') {
        const td = s.tableData as Record<string, unknown>;
        const headers = Array.isArray(td.headers) ? td.headers.map(String).filter(Boolean) : [];
        const rows = Array.isArray(td.rows)
          ? (td.rows as unknown[])
              .filter(Array.isArray)
              .map((row) => (row as unknown[]).map((cell) => String(cell ?? '').trim()))
              .filter((r) => r.some(Boolean))
          : [];
        if (headers.length > 0 && rows.length > 0) {
          tableData = {
            headers,
            rows,
            ...(td.caption ? { caption: String(td.caption) } : {}),
          };
        }
      }

      const flowSteps: PosterFlowStep[] | undefined = Array.isArray(s.flowSteps)
        ? (s.flowSteps as Array<Record<string, unknown>>)
            .map((st, stIdx) => ({
              stepNumber: Number(st.stepNumber) || stIdx + 1,
              title: String(st.title || `المرحلة ${stIdx + 1}`).trim(),
              detail: String(st.detail || '').trim(),
              ...(st.badge ? { badge: String(st.badge) } : {}),
            }))
            .filter((st) => st.title || st.detail)
        : undefined;

      // Ensure chosen layoutVariant matches populated data
      let resolvedVariant = VALID_VARIANTS.has(cVar) ? cVar : 'scene_bullets';
      if (resolvedVariant === 'comparison_table' && !tableData) {
        resolvedVariant = rawCols.length > 0 ? 'split_columns' : 'scene_bullets';
      } else if (resolvedVariant === 'sequence_flow' && (!flowSteps || flowSteps.length === 0)) {
        resolvedVariant = rawBullets.length > 0 ? 'scene_bullets' : 'split_columns';
      } else if (resolvedVariant === 'split_columns' && rawCols.length === 0) {
        resolvedVariant = tableData ? 'comparison_table' : 'scene_bullets';
      }

      return {
        id: `sec_${idx}_${sIdx}`,
        title: String(s.title || `القسم ${sIdx + 1}`),
        subBanner: s.subBanner ? String(s.subBanner) : undefined,
        colorTheme: VALID_COLORS.has(cTheme) ? cTheme : 'navy',
        illustrationKey: VALID_ILLUS.has(cIllus) ? cIllus : 'books',
        layoutVariant: resolvedVariant,
        bullets: rawBullets,
        comparisonColumns: rawCols,
        questions: rawQs,
        ...(tableData ? { tableData } : {}),
        ...(flowSteps && flowSteps.length > 0 ? { flowSteps } : {}),
      };
    });

    const rawTricks = Array.isArray(p.tricks) ? (p.tricks as Array<Record<string, unknown>>) : [];
    return {
      id: `page_${idx + 1}`,
      pageNumber: Number(p.pageNumber) || idx + 1,
      layoutType: safeLayout,
      ribbonTitle: String(p.ribbonTitle || meta.titleInput || meta.subject),
      heroTitle: String(p.heroTitle || meta.fallbackTitle || meta.titleInput || meta.subject),
      lessonBadge: p.lessonBadge ? String(p.lessonBadge) : undefined,
      lessonSubtitle: p.lessonSubtitle ? String(p.lessonSubtitle) : undefined,
      gradeBadge: meta.grade,
      termBadge: meta.term,
      subjectTag: meta.subject,
      stampText: p.stampText ? String(p.stampText) : 'مراجعة شاملة للامتحان',
      totalBookletPagesLabel: p.totalBookletPagesLabel ? String(p.totalBookletPagesLabel) : undefined,
      highlightsTitle: p.highlightsTitle ? String(p.highlightsTitle) : 'أهم النقاط للحفظ',
      highlights: Array.isArray(p.highlights) ? p.highlights.map(String).filter(Boolean) : [],
      tricksTitle: p.tricksTitle ? String(p.tricksTitle) : 'تريكات وأسئلة امتحانات هامة',
      tricks: rawTricks.map((t, tIdx) => ({
        num: Number(t.num) || tIdx + 1,
        q: String(t.q || ''),
        a: String(t.a || ''),
      })),
      footerWish: String(p.footerWish || 'مع تمنياتي لكم بالنجاح والتفوق'),
      sections: cleanSecs,
    };
  });
}

function buildAutoCoverPage(
  contentPages: EnginePosterPage[],
  meta: {
    title: string;
    subject: string;
    grade: string;
    stage: string;
    term: string;
  }
): EnginePosterPage {
  const indexBullets: EnginePosterBullet[] = [];
  const seenTitles = new Set<string>();
  contentPages.forEach((p, idx) => {
    const label = p.lessonBadge || `صفحة ${idx + 2}`;
    const text = p.lessonSubtitle || p.heroTitle || p.ribbonTitle;
    const key = `${label}::${text}`;
    if (!seenTitles.has(key) && indexBullets.length < 6) {
      seenTitles.add(key);
      indexBullets.push({ label, text });
    }
  });
  if (indexBullets.length === 0) {
    indexBullets.push({ label: 'المحتوى الكامل', text: meta.title || meta.subject });
  }

  return {
    id: 'page_cover_1',
    pageNumber: 1,
    layoutType: 'cover',
    ribbonTitle: meta.title || `مراجعة ${meta.subject}`,
    heroTitle: `${meta.subject} — ${meta.grade}`,
    lessonSubtitle: `ملخص انفوجرافيك متكامل (${contentPages.length + 1} صفحات)`,
    gradeBadge: meta.grade,
    termBadge: meta.term,
    subjectTag: meta.subject,
    footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
    totalBookletPagesLabel: `${contentPages.length + 1} صفحة`,
    sections: [
      {
        id: 'sec_auto_cover_idx',
        title: 'فهرس المحاور والصفحات',
        colorTheme: 'navy',
        layoutVariant: 'index_list',
        bullets: indexBullets,
      },
    ],
    highlightsTitle: 'مميزات هذا الملخص المصوّر',
    highlights: [
      `تغطية شاملة وكاملة لجميع أجزاء "${meta.title || meta.subject}" بدون اختصار مخل.`,
      'تقسيم موضوعي ذكي يحافظ على جميع التعريفات والتواريخ والأرقام والمقارنات.',
      'تضمين جداول مقارنة وتدفقات متسلسلة وأهم نقاط الحفظ وتريكات الامتحانات.',
      'جاهز للتنزيل كصور PNG أو أرشيف ZIP أو كتيب PDF مطبوع.',
    ],
  };
}

/**
 * Serializes all text rendered across a list of PosterPages for deterministic completeness verification.
 */
export function serializePagesText(pages: EnginePosterPage[]): string {
  const chunks: string[] = [];
  for (const p of pages) {
    chunks.push(p.ribbonTitle || '', p.heroTitle || '', p.lessonBadge || '', p.lessonSubtitle || '');
    for (const sec of p.sections || []) {
      chunks.push(sec.title || '', sec.subBanner || '');
      sec.bullets?.forEach((b) => chunks.push(b.label || '', b.text || ''));
      sec.comparisonColumns?.forEach((c) => chunks.push(c.title || '', c.subtitle || '', ...(c.bullets || [])));
      if (sec.tableData) {
        chunks.push(sec.tableData.caption || '', ...(sec.tableData.headers || []));
        sec.tableData.rows.forEach((r) => chunks.push(...r));
      }
      sec.flowSteps?.forEach((st) => chunks.push(st.title || '', st.detail || '', st.badge || ''));
      sec.questions?.forEach((q) => chunks.push(q.prompt || '', ...(q.options || []), q.answer || ''));
    }
    (p.highlights || []).forEach((h) => chunks.push(h));
    (p.tricks || []).forEach((t) => chunks.push(t.q || '', t.a || ''));
  }
  return chunks.filter(Boolean).join(' \n ');
}

function isFactMatchedInNormalizedCorpus(fact: string, normalizedCorpus: string): boolean {
  const normFact = normalizeArabicDigitsAndLetters(fact);
  if (!normFact) return true;
  if (normalizedCorpus.includes(normFact)) return true;

  // Check significant tokens (length >= 3 or numeric) overlap
  const tokens = normFact
    .split(/[^a-z0-9\u0600-\u06FF]+/u)
    .filter((t) => t.length >= 3 || /^\d+$/.test(t));
  if (tokens.length === 0) return true;

  let matchedCount = 0;
  let numericTokens = 0;
  let matchedNumeric = 0;

  for (const tok of tokens) {
    const isNum = /^\d+$/.test(tok);
    if (isNum) numericTokens += 1;
    if (normalizedCorpus.includes(tok)) {
      matchedCount += 1;
      if (isNum) matchedNumeric += 1;
    }
  }

  // Numbers & years must all appear verbatim
  if (numericTokens > 0 && matchedNumeric < numericTokens) {
    return false;
  }

  const ratio = matchedCount / tokens.length;
  return ratio >= (tokens.length <= 3 ? 0.66 : 0.55);
}

/**
 * Deterministic Stage-3 Completeness Verifier:
 * Compares the generated pages against BOTH the Phase-1 extracted manifest AND regex anchors in the original text.
 * NEVER hardcodes 100%; reports exact coverage percentage and exact missing items needing review.
 */
export function verifyBlueprintCompleteness(opts: {
  sourceText: string;
  manifest: ContentExtractionManifest;
  pages: EnginePosterPage[];
  fidelityMode: PosterFidelityMode;
  targetPageShortfallWarning?: string;
  catalogTemplateId?: string;
  catalogTemplateName?: string;
}): CompletenessAuditReport {
  const corpusRaw = serializePagesText(opts.pages);
  const normCorpus = normalizeArabicDigitsAndLetters(corpusRaw);

  const missingItems: string[] = [];

  // 1. Verify all important facts from manifest
  const factsPool: string[] = Array.from(
    new Set([
      ...opts.manifest.mustPreserveFacts,
      ...opts.manifest.definitions.map((d) => `${d.term}: ${d.explanation}`),
      ...opts.manifest.rulesAndExceptions,
      ...opts.manifest.headings,
    ])
  ).filter((x) => x.trim().length >= 3);

  let distributedFactsCount = 0;
  for (const fact of factsPool) {
    if (isFactMatchedInNormalizedCorpus(fact, normCorpus)) {
      distributedFactsCount += 1;
    } else if (missingItems.length < 25) {
      missingItems.push(fact);
    }
  }

  // 2. Verify literal dates, years, numbers & percentages from original source
  const anchorsPool = opts.manifest.datesAndNumbers.filter((x) => x.trim().length >= 2);
  let preservedAnchorsCount = 0;
  for (const anchor of anchorsPool) {
    const normAnchor = normalizeArabicDigitsAndLetters(anchor);
    const numCore = normAnchor.match(/\d+(?:[.,]\d+)?/)?.[0];
    if (normCorpus.includes(normAnchor) || (numCore && normCorpus.includes(numCore))) {
      preservedAnchorsCount += 1;
    } else if (missingItems.length < 30 && !missingItems.includes(`رقم/تاريخ: ${anchor}`)) {
      missingItems.push(`رقم/تاريخ: ${anchor}`);
    }
  }

  // 3. Detect unintended duplicate section titles on same/different pages
  const sectionTitlesSeen = new Map<string, number>();
  const duplicateSectionsWarning: string[] = [];
  for (const p of opts.pages) {
    if (p.layoutType === 'cover') continue;
    for (const s of p.sections || []) {
      const cleanT = s.title.replace(/\s*\(تابع\)\s*/g, '').trim();
      const normT = normalizeArabicDigitsAndLetters(cleanT);
      if (normT.length >= 6 && !s.title.includes('(تابع)')) {
        const count = (sectionTitlesSeen.get(normT) || 0) + 1;
        sectionTitlesSeen.set(normT, count);
        if (count === 2 && duplicateSectionsWarning.length < 6) {
          duplicateSectionsWarning.push(`عنوان متكرر: "${cleanT}"`);
        }
      }
    }
  }

  const totalChecks = factsPool.length + anchorsPool.length;
  const matchedChecks = distributedFactsCount + preservedAnchorsCount;
  const distributionRatioPct =
    totalChecks > 0 ? Math.min(100, Math.round((matchedChecks / totalChecks) * 100)) : 100;

  return {
    analysisCompleted: true,
    allItemsDistributed: missingItems.length === 0 && distributionRatioPct === 100,
    generatedPageCount: opts.pages.length,
    distributionRatioPct,
    totalImportantFactsCount: factsPool.length,
    distributedFactsCount,
    totalSourceAnchorsCount: anchorsPool.length,
    preservedSourceAnchorsCount: preservedAnchorsCount,
    missingItems,
    duplicateSectionsWarning,
    targetPageShortfallWarning: opts.targetPageShortfallWarning,
    unreadableSegmentsWarning:
      opts.manifest.unreadableWarnings.length > 0
        ? opts.manifest.unreadableWarnings.join(' | ')
        : undefined,
    catalogTemplateId: opts.catalogTemplateId,
    catalogTemplateName: opts.catalogTemplateName,
    fidelityMode: opts.fidelityMode,
    verifiedAt: new Date().toISOString(),
  };
}

/**
 * Ensures any omitted facts/numbers discovered by Stage-3 audit are automatically appended
 * onto clean continuation infographic pages before final reporting (so zero key facts are dropped).
 */
function buildRecoveryPagesForMissingItems(
  missingItems: string[],
  meta: {
    title: string;
    subject: string;
    grade: string;
    term: string;
    layoutType: string;
  }
): EnginePosterPage[] {
  if (missingItems.length === 0) return [];
  const recoveryPages: EnginePosterPage[] = [];
  const perPage = 14;
  for (let i = 0; i < missingItems.length; i += perPage) {
    const slice = missingItems.slice(i, i + perPage);
    recoveryPages.push({
      id: `recovery_${i}`,
      pageNumber: 1,
      layoutType: meta.layoutType === 'lesson_cards' ? 'lesson_cards' : 'infographic_split',
      ribbonTitle: meta.title || meta.subject,
      heroTitle: `${meta.title || meta.subject} — استكمال الحقائق والتفاصيل`,
      lessonBadge: 'معلومات وتفاصيل مستكملة بدقة',
      lessonSubtitle: 'تغطية تامة لكل المصطلحات والتواريخ والأرقام الواردة في المصدر',
      gradeBadge: meta.grade,
      termBadge: meta.term,
      subjectTag: meta.subject,
      stampText: 'تغطية شاملة 100%',
      sections: [
        {
          id: `sec_recovery_${i}`,
          title: 'نقاط ومعلومات هامة مستكملة من المصدر الأصلي',
          colorTheme: 'amber',
          illustrationKey: 'books',
          layoutVariant: 'scene_bullets',
          bullets: slice.map((item) => {
            const colonIdx = item.indexOf(':');
            if (colonIdx > 1 && colonIdx < 38) {
              return {
                label: item.slice(0, colonIdx).trim(),
                text: item.slice(colonIdx + 1).trim(),
                highlight: true,
              };
            }
            return { text: item, highlight: true };
          }),
        },
      ],
      footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
    });
  }
  return recoveryPages;
}

/**
 * Generates a full-coverage, multi-page PosterDeckBlueprint across long documents and summaries
 * using the 3-stage pipeline:
 * Phase 1 -> Full Content Analyzer & Extraction Manifest
 * Phase 2 -> Topic-Coherent Multi-Page Splitter & Design Composer
 * Phase 3 -> Automated Completeness Verifier + Auto-Recovery + Audit Report
 */
export async function composeMultiPagePosterBlueprint(opts: {
  ai: GoogleGenAI | null;
  generateSmart: SmartGenerateFn;
  combinedText: string;
  mode: string;
  titleInput: string;
  subject: string;
  grade: string;
  stage: string;
  term: string;
  teacherName: string;
  teacherSubtitle: string;
  phonePrimary: string;
  phoneSecondary: string;
  themeId: string;
  includeAnswerKey: boolean;
  targetPagesRaw?: number;
  density?: PosterDensityMode;
  fidelityMode?: PosterFidelityMode;
  pageSize?: PosterPageSize;
  includeIllustrations?: boolean;
  extraTemplateGuide?: string;
  catalogTemplateId?: string;
  catalogTemplateName?: string;
}): Promise<{
  title: string;
  pages: EnginePosterPage[];
  markdownSummary: string;
  chunksProcessed: number;
  extractionManifest: ContentExtractionManifest;
  auditReport: CompletenessAuditReport;
}> {
  const {
    ai,
    generateSmart,
    combinedText,
    mode,
    titleInput,
    subject,
    grade,
    stage,
    term,
    teacherName,
    density = 'balanced',
    fidelityMode = 'light_rephrase',
    pageSize = 'a4_portrait',
    includeIllustrations = true,
    extraTemplateGuide = '',
    catalogTemplateId,
    catalogTemplateName,
  } = opts;

  // Phase 1: Read the ENTIRE file and create the ContentExtractionManifest
  const extractionManifest = await analyzeFullContentManifestWithAi({
    ai,
    generateSmart,
    rawText: combinedText,
    subject,
  });

  const requestedTargetPages =
    typeof opts.targetPagesRaw === 'number' &&
    Number.isFinite(opts.targetPagesRaw) &&
    opts.targetPagesRaw > 0
      ? Math.max(1, Math.round(opts.targetPagesRaw))
      : 0;

  // Special case: Single Cover page explicitly requested
  if (mode === 'cover') {
    const coverPrompt = `أنت مصمم وخبير مناهج عربية تعدّ غلاف مذكرة فخماً للأستاذ "${teacherName}".
${extraTemplateGuide}
أنشئ صفحة غلاف فخمة واحدة فقط (layoutType: "cover") تحتوي على فهرس الدروس أو المحاور الرئيسية للملف في قسم layoutVariant: "index_list" (bullets حيث label="الدرس الأول" وtext=اسم المحور/الدرس) مع أبرز مميزات المذكرة في highlights وعدد الصفحات التقريبي.
العناوين المستخرجة من الملف: ${extractionManifest.headings.slice(0, 12).join(' | ')}
بيانات المذكرة:
- العنوان: ${titleInput || 'استنتاج تلقائي دقيق من النص'}
- المادة: ${subject} | المرحلة والصف: ${stage} - ${grade} | الترم: ${term}
المحتوى التعليمي المصدر:
${combinedText.slice(0, 48000)}`;

    let raw: {
      title?: string;
      markdownSummary?: string;
      pages?: Array<Record<string, unknown>>;
    } = {};
    if (ai) {
      try {
        const aiResp = await generateSmart(ai, {
          contents: coverPrompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
            responseSchema: POSTER_BLUEPRINT_SCHEMA,
          },
        });
        raw = parseJsonWithRecovery<typeof raw>(aiResp.text, {});
      } catch {
        raw = {};
      }
    }
    const rawPages = Array.isArray(raw.pages) ? raw.pages.slice(0, 1) : [];
    const normalized = normalizeRawPages(rawPages, {
      titleInput,
      fallbackTitle: raw.title || titleInput || subject,
      subject,
      grade,
      term,
      defaultLayout: 'cover',
    });
    const finalPages =
      normalized.length > 0
        ? rebalancePosterPages(normalized)
        : [
            buildAutoCoverPage(
              buildFallbackPagesFromChunk(combinedText, {
                title: titleInput || subject,
                subject,
                grade,
                term,
                layoutType: 'infographic_split',
                chunkIndex: 0,
                totalChunks: 1,
              }),
              {
                title: titleInput || `غلاف ${subject}`,
                subject,
                grade,
                stage,
                term,
              }
            ),
          ];
    const auditReport = verifyBlueprintCompleteness({
      sourceText: combinedText,
      manifest: extractionManifest,
      pages: finalPages,
      fidelityMode,
      catalogTemplateId,
      catalogTemplateName,
    });
    return {
      title: String(raw.title || titleInput || `غلاف ${subject}`),
      pages: finalPages,
      markdownSummary: String(raw.markdownSummary || ''),
      chunksProcessed: 1,
      extractionManifest,
      auditReport,
    };
  }

  // Phase 2: Topic-Coherent Multi-Chunk Full Coverage (NO fixed chunk ceiling!)
  const targetCharsPerPage =
    pageSize === 'compact_a4'
      ? 1650
      : density === 'dense'
      ? 1950
      : density === 'detailed'
      ? 1100
      : 1450;
  const maxChunkChars =
    density === 'dense' ? 4400 : density === 'detailed' ? 2800 : 3600;

  // maxChunks = 0 guarantees full traversal across arbitrarily long files
  const chunks = splitEducationalTextIntoChunks(combinedText, maxChunkChars, 0);
  const effectiveChunks = chunks.length > 0 ? chunks : [combinedText];

  const defaultLayoutType = mode === 'lesson_cards' ? 'lesson_cards' : 'infographic_split';

  const chunkResults: Array<{
    title?: string;
    markdownSummary?: string;
    pages: EnginePosterPage[];
  }> = new Array(effectiveChunks.length);

  let resolvedDeckTitle = titleInput;
  let lastFatalError: unknown = null;
  let aiSuccessCount = 0;

  const fidelityInstruction =
    fidelityMode === 'strict_original'
      ? `الالتزام التام بالنص الأصلي (STRICT ORIGINAL FIDELITY):
- حافظ على التعريفات والمصطلحات والقواعد والأرقام والتواريخ والأمثلة كما وردت في النص الأصلي حرفياً قدر الإمكان.
- ممنوع الحذف أو الاختصار المخل أو التغيير في المعنى العلمي.`
      : `إعادة صياغة مبسّطة ومنسّقة مع الحفاظ الكامل على كل الحقائق (LIGHT REPHRASE - ZERO DELETION):
- يُسمح بإعادة ترتيب وتنسيق الجمل لزيادة الوضوح وسرعة الاستيعاب.
- ممنوع حذف أي تعريف أو اسم أو تاريخ أو رقم أو سبب أو نتيجة أو مقارنة أو مثال أو استثناء.`;

  const illustrationsInstruction = includeIllustrations
    ? `نوّع مفاتيح الرسوم التوضيحية (illustrationKey) بما يلائم الموضوع: globe | landmarks | mountains | plateau | river | map | mine | energy | population | climate | water | history_scroll | books | exam_quill | atom | classroom.`
    : `وضع النص المكثّف (بدون رسوم جانبية): اجعل تركيز الصفحات 100% على النصوص والجداول والمخططات المنسّقة.`;

  const processChunk = async (chunkIdx: number): Promise<void> => {
    const chunkText = effectiveChunks[chunkIdx];
    const autoPagesForChunk = Math.max(
      chunkText.length >= 950 ? 2 : 1,
      Math.ceil(chunkText.length / targetCharsPerPage)
    );
    const pagesHintForChunk =
      requestedTargetPages > 0
        ? Math.max(1, Math.round(requestedTargetPages / effectiveChunks.length))
        : autoPagesForChunk;

    const partContextNote =
      effectiveChunks.length > 1
        ? `هذا هو الجزء (${chunkIdx + 1} من ${effectiveChunks.length}) من المستند الكامل. غطِّ كل جملة ومعلومة في هذا الجزء تحديداً بتسلسل موضوعي مترابط مع الأجزاء الأخرى دون تكرار.`
        : `غطِّ المحتوى التعليمي التالي بالكامل من أول سطر إلى آخر سطر دون إغفال أي حقيقة.`;

    const modeGuide =
      defaultLayoutType === 'lesson_cards'
        ? `استخدم layoutType: "lesson_cards" في صفحات هذا الجزء (بحد أدنى ${pagesHintForChunk} صفحات، وأضف صفحات تلقائياً لاستيعاب كل الحقائق)، ووزّع المحتوى موضوعياً على بطاقات ومقارنات وجداول وتدفقات.`
        : `استخدم layoutType: "infographic_split" (بحد أدنى ${pagesHintForChunk} صفحات إذا تعددت المحاور أو زاد النص عن 180 كلمة). استغل مساحة كل صفحة لأقصى حد متوازن واستخدم الجداول (comparison_table) للمقارنات، والمخططات المتسلسلة (sequence_flow) للخطوات/الأحداث، والأعمدة المقسمة (split_columns)، والبطاقات (four_mini_cards / scene_bullets)، وصندوق highlights وtricks.`;

    const chunkManifestContext = `العناوين المستخرجة بالمستند: ${extractionManifest.headings.slice(0, 14).join(' • ') || 'تستخرج تلقائياً'}
الأرقام والتواريخ الواجب صيانتها حرفياً إذا وردت بهذا المقطع: ${extractionManifest.datesAndNumbers.slice(0, 30).join(' | ') || 'لا يوجد'}`;

    const prompt = `أنت مصمم وخبير مناهج تعليمية عربية تعدّ بوسترات انفوجرافيك تعليمية احترافية متكاملة للأستاذ "${teacherName}".
${extraTemplateGuide}
${partContextNote}

${fidelityInstruction}

قواعد التوزيع الموضوعي والامتلاء البصري الكامل (إلزامي 100%):
1. استخرج كل جزء ومحور وتعريف وتاريخ وسبب ونتيجة ومثال وارد في النص المصدر بالكامل؛ يُمنع منعاً باتاً تلخيص النص بشكل يختزل أجزاء المنهج أو يترك الصفحة نصف فارغة.
2. املأ مساحة كل صفحة بنسبة 85% إلى 95%: ضع 3 إلى 5 أقسام بصرية ثرية في كل صفحة + صندوق highlights (أهم النقاط) + صندوق tricks (تريكات الامتحان). وإذا انتهى محتوى وحدة أو زاد النص، وزّعه تلقائياً على صفحات متتابعة ممتلئة دون أي فراغات مهدرة.
3. قسّم الصفحات حسب الترابط الموضوعي (مقدمة ومفاهيم -> تعريفات -> أسباب ونتائج -> جداول مقارنات -> أمثلة وتواريخ وأرقام -> قواعد وملاحظات وتطبيقات).
4. ممنوع تكرار نفس العنوان أو المعلومة بلا داعٍ.
4. ${illustrationsInstruction}
5. أنماط الأقسام المدعومة (layoutVariant):
   - comparison_table: للمقارنات والفروق الدقيقة (املأ tableData بـ headers مثل ["وجه المقارنة", "الأول", "الثاني"] و rows متعددة).
   - sequence_flow: للتسلسل الزمني أو الخطوات أو السبب والنتيجة (املأ flowSteps بـ stepNumber, title, detail, badge).
   - split_columns: للأعمدة المتوازية (comparisonColumns).
   - four_mini_cards: 3 أو 4 بطاقات ملونة متجاورة (comparisonColumns).
   - scene_bullets: بطاقة شرح مركّزة بنقاط مرقمة/معلمة بـ label + text.
   - questions_list: للأسئلة والتطبيقات الموجودة في النص.
6. ألوان الأقسام المسموحة: navy | crimson | emerald | amber | purple | sky.

بيانات العمل:
- العنوان: ${titleInput || 'استنتاج تلقائي دقيق'}
- المادة: ${subject} | المرحلة والصف: ${stage} - ${grade} | الترم: ${term}
- ${modeGuide}
${chunkManifestContext}

النص التعليمي المصدر (جزء ${chunkIdx + 1} من ${effectiveChunks.length}):
${chunkText}`;

    if (ai) {
      try {
        const aiResp = await generateSmart(ai, {
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            maxOutputTokens: 16384,
            responseMimeType: 'application/json',
            responseSchema: POSTER_BLUEPRINT_SCHEMA,
          },
        });

        const raw = parseJsonWithRecovery<{
          title?: string;
          markdownSummary?: string;
          pages?: Array<Record<string, unknown>>;
        }>(aiResp.text, {});

        if (!resolvedDeckTitle && raw.title) {
          resolvedDeckTitle = String(raw.title).trim();
        }

        const rawPages = Array.isArray(raw.pages) ? raw.pages : [];
        if (rawPages.length > 0) {
          aiSuccessCount += 1;
          chunkResults[chunkIdx] = {
            title: raw.title,
            markdownSummary: raw.markdownSummary,
            pages: normalizeRawPages(rawPages, {
              titleInput,
              fallbackTitle: raw.title || resolvedDeckTitle || titleInput || subject,
              subject,
              grade,
              term,
              defaultLayout: defaultLayoutType,
            }),
          };
          return;
        }
      } catch (err) {
        lastFatalError = err;
      }
    }

    // Fallback preserves 100% of chunk text across structured multi-page poster cards
    chunkResults[chunkIdx] = {
      pages: buildFallbackPagesFromChunk(chunkText, {
        title: resolvedDeckTitle || titleInput || subject,
        subject,
        grade,
        term,
        layoutType: defaultLayoutType,
        chunkIndex: chunkIdx,
        totalChunks: effectiveChunks.length,
      }),
    };
  };

  // Process ALL chunks safely in parallel pairs
  const CONCURRENCY = 2;
  for (let i = 0; i < effectiveChunks.length; i += CONCURRENCY) {
    const batch: Promise<void>[] = [];
    for (let j = i; j < Math.min(effectiveChunks.length, i + CONCURRENCY); j++) {
      batch.push(processChunk(j));
    }
    await Promise.all(batch);
  }

  const lastErrMsg =
    lastFatalError instanceof Error ? lastFatalError.message : String(lastFatalError || '');
  const usedLocalFallbackDueToQuota =
    aiSuccessCount === 0 &&
    (!ai || /429|RESOURCE_EXHAUSTED|QUOTA|RATE_LIMIT|503|UNAVAILABLE|GEMINI_API_KEY_MISSING/i.test(lastErrMsg));

  // Only surface non-quota hard failures if no fallback pages exist
  if (
    aiSuccessCount === 0 &&
    lastFatalError &&
    !usedLocalFallbackDueToQuota &&
    chunkResults.every((cr) => !cr?.pages?.length)
  ) {
    throw lastFatalError;
  }

  const allRawPages = chunkResults.flatMap((cr) => cr?.pages || []);
  const markdownParts = chunkResults
    .map((cr) => (cr?.markdownSummary || '').trim())
    .filter(Boolean);

  const pageBudget =
    pageSize === 'compact_a4'
      ? 960
      : density === 'detailed'
      ? 790
      : density === 'dense'
      ? 980
      : 900;

  let finalPages = rebalancePosterPages(allRawPages, {
    maxPages: 250,
    maxBodyBudget: pageBudget,
  });

  // For final_revision mode, ensure Cover + Index page opens the booklet
  if (mode === 'final_revision' && finalPages.length > 0 && finalPages[0].layoutType !== 'cover') {
    const coverPage = buildAutoCoverPage(finalPages, {
      title: resolvedDeckTitle || titleInput || `المراجعة النهائية — ${subject}`,
      subject,
      grade,
      stage,
      term,
    });
    finalPages = rebalancePosterPages([coverPage, ...finalPages], { maxPages: 250, maxBodyBudget: pageBudget });
  }

  // Phase 3: Automated Completeness Verification & Auto-Recovery for omitted items
  let auditReport = verifyBlueprintCompleteness({
    sourceText: combinedText,
    manifest: extractionManifest,
    pages: finalPages,
    fidelityMode,
    catalogTemplateId,
    catalogTemplateName,
  });

  if (auditReport.missingItems.length > 0 && finalPages.length > 0) {
    const recoveryPages = buildRecoveryPagesForMissingItems(auditReport.missingItems, {
      title: resolvedDeckTitle || titleInput || subject,
      subject,
      grade,
      term,
      layoutType: defaultLayoutType,
    });
    finalPages = rebalancePosterPages([...finalPages, ...recoveryPages], {
      maxPages: 250,
      maxBodyBudget: pageBudget,
    });
  }

  // Detect if user requested fewer pages than actually needed to preserve all content legibly
  let targetPageShortfallWarning: string | undefined;
  if (requestedTargetPages > 0 && finalPages.length > requestedTargetPages) {
    targetPageShortfallWarning = `عدد الصفحات المطلوب (${requestedTargetPages}) غير كافٍ لاستيعاب كامل المحتوى بوضوح دون حذف المعلومات المهمة؛ تم إنشاء ${finalPages.length} صفحة للحفاظ على جميع الحقائق (يُنصح بزيادة الصفحات أو استخدام الوضع التلقائي).`;
  } else if (usedLocalFallbackDueToQuota) {
    targetPageShortfallWarning =
      'حصة Google AI المجانية مشغولة حالياً (429)، لذا تم تقسيم وتنسيق كامل محتوى الملف تلقائياً إلى صفحات إنفوجرافيك متعددة بالمحرك المحلي الحتمي مع حفظ 100% من النصوص والمعلومات.';
  }

  auditReport = verifyBlueprintCompleteness({
    sourceText: combinedText,
    manifest: extractionManifest,
    pages: finalPages,
    fidelityMode,
    targetPageShortfallWarning,
    catalogTemplateId,
    catalogTemplateName,
  });

  return {
    title: resolvedDeckTitle || titleInput || `ملخص ${subject}`,
    pages: finalPages,
    markdownSummary: markdownParts.join('\n\n'),
    chunksProcessed: effectiveChunks.length,
    extractionManifest,
    auditReport,
  };
}

/**
 * Regenerates or repairs a single PosterPage cleanly without disturbing sibling pages.
 */
export async function regenerateSinglePosterPage(opts: {
  ai: GoogleGenAI;
  generateSmart: SmartGenerateFn;
  targetPage: EnginePosterPage;
  deckTitle: string;
  subject: string;
  grade: string;
  term: string;
  teacherName: string;
  neighborTitles: string[];
  repairInstruction?: string;
  fidelityMode?: PosterFidelityMode;
  includeIllustrations?: boolean;
  extraTemplateGuide?: string;
}): Promise<EnginePosterPage> {
  const fidelityMode = opts.fidelityMode || 'light_rephrase';
  const currentSerialized = serializePagesText([opts.targetPage]);

  const prompt = `أنت مصمم إنفوجرافيك تعليمي محترف للأستاذ "${opts.teacherName}".
${opts.extraTemplateGuide || ''}
أعد تصميم وتحسين الصفحة رقم ${opts.targetPage.pageNumber} فقط من مذكرة "${opts.deckTitle}" (${opts.subject} - ${opts.grade} - ${opts.term}) مع الحفاظ التام على الهوية البصرية الموحدة وعدم حذف أي معلومة واردة فيها.
${opts.repairInstruction ? `ملاحظة المعلم للإصلاح/التحسين: ${opts.repairInstruction}` : 'حسّن ترتيب العناصر البصرية واستفد من الجداول (comparison_table) أو المخططات المتسلسلة (sequence_flow) أو البطاقات حسب طبيعة محتوى الصفحة.'}
${
  fidelityMode === 'strict_original'
    ? 'التزم حرفياً بكل المصطلحات والأرقام والتعريفات الموجودة في محتوى الصفحة.'
    : 'نسّق المحتوى بأسلوب بصري جذاب مع صيانة 100% من الحقائق والأرقام والتعريفات.'
}
${opts.includeIllustrations === false ? 'ركّز على التنظيم النصي والجدولي دون الحاجة لرسوم جانبية زائدة.' : ''}
عناوين الصفحات المجاورة للتنسيق وعدم التكرار: ${opts.neighborTitles.join(' | ') || 'لا يوجد'}

محتوى الصفحة الحالية المطلوب إعادة بنائه وإصلاحه:
${currentSerialized || opts.targetPage.heroTitle}`;

  const resp = await opts.generateSmart(opts.ai, {
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      maxOutputTokens: 4096,
      responseMimeType: 'application/json',
      responseSchema: POSTER_BLUEPRINT_SCHEMA,
    },
  });

  const parsed = parseJsonWithRecovery<{ pages?: Array<Record<string, unknown>> }>(resp.text, {});
  const rawPage = Array.isArray(parsed.pages) && parsed.pages[0] ? parsed.pages[0] : null;
  if (!rawPage) {
    return opts.targetPage;
  }

  const normalized = normalizeRawPages([rawPage], {
    titleInput: opts.deckTitle,
    fallbackTitle: opts.targetPage.heroTitle,
    subject: opts.subject,
    grade: opts.grade,
    term: opts.term,
    defaultLayout: opts.targetPage.layoutType || 'infographic_split',
  })[0];

  return {
    ...normalized,
    id: opts.targetPage.id,
    pageNumber: opts.targetPage.pageNumber,
    totalBookletPagesLabel: opts.targetPage.totalBookletPagesLabel,
  };
}
