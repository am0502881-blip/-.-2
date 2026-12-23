import { GoogleGenAI, Type } from '@google/genai';
import type {
  CurriculumEntry,
} from '../types/curriculum.ts';
import type {
  DesignCatalogTemplate,
} from '../types/designCatalog.ts';
import {
  DEFAULT_IDENTITY_PRINT_CONFIG,
  type ClassificationPreference,
  type CurriculumNotebook,
  type IdentityPrintConfig,
  type NotebookChapter,
  type NotebookCompletenessReport,
  type NotebookTocItem,
  type ProductionProductType,
} from '../types/productionCenter.ts';
import {
  composeMultiPagePosterBlueprint,
} from './posterEngine.ts';
import type { PosterDensityMode, PosterFidelityMode } from '../types/poster.ts';

// ─────────────────────────────────────────────────────────────────────────────
// 1. Free-Tier Usage & 429 Cooldown Tracker
// ─────────────────────────────────────────────────────────────────────────────

interface QuotaTrackerState {
  dateKey: string;
  requestsToday: number;
  fallbackCallsToday: number;
  cooldownUntilMs: number;
  lastErrorMessage: string;
}

const quotaState: QuotaTrackerState = {
  dateKey: new Date().toISOString().slice(0, 10),
  requestsToday: 0,
  fallbackCallsToday: 0,
  cooldownUntilMs: 0,
  lastErrorMessage: '',
};

function rollDayIfNeeded(): void {
  const today = new Date().toISOString().slice(0, 10);
  if (quotaState.dateKey !== today) {
    quotaState.dateKey = today;
    quotaState.requestsToday = 0;
    quotaState.fallbackCallsToday = 0;
    quotaState.cooldownUntilMs = 0;
    quotaState.lastErrorMessage = '';
  }
}

export function recordGeminiUsage(opts?: { isFallback?: boolean }): void {
  rollDayIfNeeded();
  quotaState.requestsToday += 1;
  if (opts?.isFallback) {
    quotaState.fallbackCallsToday += 1;
  }
}

export function recordGeminiRateLimit(retryAfterSec = 45, message = ''): void {
  rollDayIfNeeded();
  quotaState.cooldownUntilMs = Math.max(
    quotaState.cooldownUntilMs,
    Date.now() + Math.min(300, Math.max(15, retryAfterSec)) * 1000
  );
  quotaState.lastErrorMessage = message;
}

export function getGeminiQuotaStatus() {
  rollDayIfNeeded();
  const now = Date.now();
  const retryAfterSec =
    quotaState.cooldownUntilMs > now
      ? Math.ceil((quotaState.cooldownUntilMs - now) / 1000)
      : 0;
  return {
    dateKey: quotaState.dateKey,
    requestsToday: quotaState.requestsToday,
    fallbackCallsToday: quotaState.fallbackCallsToday,
    freeTierLimitHint: 1500,
    isCoolingDown: retryAfterSec > 0,
    retryAfterSec,
    primaryModel: 'gemini-4-hydrogen',
    fallbackModel: 'gemini-3.5-flash-lite',
    lastErrorMessage: quotaState.lastErrorMessage,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Shared Text & Smart Classification Helpers
// ─────────────────────────────────────────────────────────────────────────────

export function normalizeAr(raw?: string): string {
  return String(raw || '')
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

function deterministicClassifyArabicText(params: {
  rawText: string;
  titleHint?: string;
  preferences: ClassificationPreference[];
  existingEntries: Array<{
    id: string;
    academicYear: string;
    educationSystem: string;
    stage: string;
    grade: string;
    term: string;
    subject: string;
    unit: string;
    lesson: string;
    approvedForOutputs: boolean;
    activeVersionNumber: number;
  }>;
}) {
  const sample = `${params.titleHint || ''}\n${params.rawText.slice(0, 4500)}`;
  const norm = normalizeAr(sample);

  // First check teacher learned preferences
  let bestPref: ClassificationPreference | null = null;
  let bestPrefHits = 0;
  for (const pref of params.preferences) {
    const words = normalizeAr(pref.keywordSignature)
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    const hits = words.filter((w) => norm.includes(w)).length;
    if (hits > bestPrefHits) {
      bestPrefHits = hits;
      bestPref = pref;
    }
  }

  let subject = bestPref?.subject || 'اللغة العربية';
  if (!bestPrefHits) {
    if (/خريط|جغراف|مناخ|تضاريس|دول|قاره|نهض|ثور|حمل|مماليك|عثمان|معرك|تاريخ/.test(norm)) {
      subject = /ثانوي/.test(norm) ? 'التاريخ' : 'الدراسات الاجتماعية';
    } else if (/تربوي|سيكولوج|منهج|تقويم|اداره صف|دبلوم|فروق فرديه/.test(norm)) {
      subject = 'التربوي';
    }
  }

  let stage = bestPref?.stage || 'المرحلة الإعدادية';
  let grade = bestPref?.grade || 'الصف الأول الإعدادي';
  if (!bestPrefHits) {
    if (/اول ابتدائي|رابع ابتدائي|خامس ابتدائي|سادس ابتدائي|ابتدائي/.test(norm)) {
      stage = 'المرحلة الابتدائية';
      if (/سادس/.test(norm)) grade = 'الصف السادس الابتدائي';
      else if (/خامس/.test(norm)) grade = 'الصف الخامس الابتدائي';
      else if (/رابع/.test(norm)) grade = 'الصف الرابع الابتدائي';
      else grade = 'الصف الرابع الابتدائي';
    } else if (/اول ثانوي|ثاني ثانوي|ثالث ثانوي|ثانوي|بكالوريا/.test(norm)) {
      stage = 'المرحلة الثانوية';
      if (/ثالث/.test(norm)) grade = 'الصف الثالث الثانوي';
      else if (/ثاني/.test(norm)) grade = 'الصف الثاني الثانوي';
      else grade = 'الصف الأول الثانوي';
    } else if (/دبلوم|تربوي/.test(norm)) {
      stage = 'الدبلومة التربوية (التربوي)';
      grade = 'الدبلومة التربوية العامة (نظام السنة الواحدة)';
    } else {
      if (/ثالث اعدادي|شهاده اعدادي/.test(norm)) grade = 'الصف الثالث الإعدادي';
      else if (/ثاني اعدادي/.test(norm)) grade = 'الصف الثاني الإعدادي';
      else grade = 'الصف الأول الإعدادي';
    }
  }

  const educationSystem =
    bestPref?.system ||
    (/ازهر/.test(norm)
      ? 'التعليم الأزهري'
      : stage.includes('الدبلومة')
      ? 'الدبلومة التربوية'
      : 'التعليم العام');

  const unitMatch = sample.match(/(?:الوحدة|المحور|الفصل)\s*(?:الأولى|الثانية|الثالثة|الرابعة|الخامسة|\d+)?\s*[:\-–]?\s*([^\n]{3,65})/);
  const lessonMatch = sample.match(/(?:الدرس)\s*(?:الأول|الثاني|الثالث|الرابع|الخامس|\d+)?\s*[:\-–]?\s*([^\n]{3,75})/);
  const firstLine = sample.split('\n').map((l) => l.trim()).find((l) => l.length >= 4) || '';

  const unit = bestPref?.unit || (unitMatch ? unitMatch[0].trim() : 'الوحدة الأولى');
  const lesson =
    bestPref?.lesson ||
    (lessonMatch ? lessonMatch[0].trim() : params.titleHint?.trim() || firstLine.slice(0, 70) || 'درس غير معنون');

  const existingMatch = params.existingEntries.find(
    (e) =>
      normalizeAr(e.grade) === normalizeAr(grade) &&
      normalizeAr(e.subject) === normalizeAr(subject) &&
      normalizeAr(e.lesson) === normalizeAr(lesson)
  );

  return {
    title: params.titleHint?.trim() || `${unit} — ${lesson}`,
    academicYear: '2026 / 2027',
    educationSystem,
    stage,
    grade,
    term: /ترم ثاني|فصل دراسي ثان/.test(norm) ? 'الترم الثاني' : 'الترم الأول',
    subject,
    unit,
    lesson,
    topic: firstLine.slice(0, 90),
    contentType: /امتحان|اختبار|اسئله|اختر|صح وخطا/.test(norm)
      ? 'أسئلة'
      : /ملخص|نقاط رئيسية/.test(norm)
      ? 'ملخص'
      : /مراجعه/.test(norm)
      ? 'مراجعة'
      : 'شرح',
    summary: params.rawText.trim().slice(0, 380),
    objectives: [`فهم واستيعاب محتوى ${lesson}`, `التطبيق العملي وحل الأسئلة على ${unit}`],
    keyConcepts: Array.from(
      new Set(
        (sample.match(/[\u0600-\u06FF]{4,}/g) || [])
          .filter((w) => w.length >= 5)
          .slice(0, 8)
      )
    ),
    certaintyScore: bestPrefHits > 0 ? 84 : unitMatch && lessonMatch ? 78 : 62,
    certaintyReason:
      bestPrefHits > 0
        ? `تطابق مع تفضيلات التصنيف المتعلمة (${bestPref?.subject} - ${bestPref?.grade})`
        : unitMatch && lessonMatch
        ? 'تم رصد اسم الوحدة والدرس صراحةً داخل النص'
        : 'تصنيف تقديري مبني على مفردات النص — يُنصح بمراجعة المعلم قبل الدمج',
    relationshipToExisting: existingMatch ? 'update_existing_lesson' : 'new_lesson_in_unit',
    matchedExistingId: existingMatch?.id || '',
    classificationSource: bestPrefHits > 0 ? ('preference' as const) : ('ai' as const),
  };
}

export async function analyzeContentForSmartLibrary(params: {
  ai: GoogleGenAI | null;
  runWithFallback: (req: Parameters<GoogleGenAI['models']['generateContent']>[0]) => Promise<{ text?: string }>;
  rawText: string;
  titleHint?: string;
  preferences: ClassificationPreference[];
  existingEntries: Array<{
    id: string;
    academicYear: string;
    educationSystem: string;
    stage: string;
    grade: string;
    term: string;
    subject: string;
    unit: string;
    lesson: string;
    approvedForOutputs: boolean;
    activeVersionNumber: number;
  }>;
}) {
  const deterministic = deterministicClassifyArabicText({
    rawText: params.rawText,
    titleHint: params.titleHint,
    preferences: params.preferences,
    existingEntries: params.existingEntries,
  });

  if (!params.ai || getGeminiQuotaStatus().isCoolingDown) {
    return deterministic;
  }

  const catalogPreview = params.existingEntries
    .slice(0, 40)
    .map(
      (e) =>
        `${e.id} | ${e.educationSystem} | ${e.stage} | ${e.grade} | ${e.subject} | ${e.unit} | ${e.lesson}`
    )
    .join('\n');

  const prefsPreview = params.preferences
    .slice(0, 15)
    .map(
      (p) =>
        `كلمات: "${p.keywordSignature}" -> ${p.system} / ${p.stage} / ${p.grade} / ${p.subject} / ${p.unit || ''}`
    )
    .join('\n');

  try {
    recordGeminiUsage();
    const response = await params.runWithFallback({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `أنت محلل مناهج مصري خبير. حلل النص التعليمي التالي وصنّفه بدقة للمكتبة المركزية:

عنوان مقترح: ${params.titleHint || 'غير محدد'}

تفضيلات التصنيف السابقة للمعلم:
${prefsPreview || 'لا يوجد'}

أمثلة من الدروس المسجلة حالياً في المكتبة المركزية:
${catalogPreview || 'لا يوجد'}

النص المراد تحليله:
"""
${params.rawText.slice(0, 20000)}
"""

القواعد:
- لا تؤلف معلومات خارج النص.
- اعرض certaintyScore من 0 إلى 100 تعكس يقينك الفعلي من التصنيف.
- إذا تطابق النص مع درس موجود أعلاه اذكر matchedExistingId وحدد relationshipToExisting كـ update_existing_lesson أو duplicate_or_supplement.`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            academicYear: { type: Type.STRING },
            educationSystem: { type: Type.STRING },
            stage: { type: Type.STRING },
            grade: { type: Type.STRING },
            term: { type: Type.STRING },
            subject: { type: Type.STRING },
            unit: { type: Type.STRING },
            lesson: { type: Type.STRING },
            topic: { type: Type.STRING },
            contentType: { type: Type.STRING },
            summary: { type: Type.STRING },
            objectives: { type: Type.ARRAY, items: { type: Type.STRING } },
            keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
            certaintyScore: { type: Type.NUMBER },
            certaintyReason: { type: Type.STRING },
            relationshipToExisting: { type: Type.STRING },
            matchedExistingId: { type: Type.STRING },
          },
          required: [
            'title',
            'educationSystem',
            'stage',
            'grade',
            'term',
            'subject',
            'unit',
            'lesson',
            'summary',
            'certaintyScore',
            'certaintyReason',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as Partial<typeof deterministic>;
    return {
      ...deterministic,
      ...parsed,
      objectives: Array.isArray(parsed.objectives) && parsed.objectives.length > 0 ? parsed.objectives : deterministic.objectives,
      keyConcepts: Array.isArray(parsed.keyConcepts) && parsed.keyConcepts.length > 0 ? parsed.keyConcepts : deterministic.keyConcepts,
      classificationSource: 'ai' as const,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      recordGeminiRateLimit(45, msg);
    }
    return deterministic;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Renewable Master Curriculum Notebook Builder & Completeness Engine
// ─────────────────────────────────────────────────────────────────────────────

function formatDeterministicChapterMarkdown(entry: CurriculumEntry): string {
  const parts: string[] = [];
  if (entry.summary?.trim()) {
    parts.push(`## خلاصة الدرس\n${entry.summary.trim()}`);
  }
  if ((entry.objectives || []).length > 0) {
    parts.push(
      `## أهداف التعلم\n${entry.objectives.map((o, i) => `${i + 1}. ${o}`).join('\n')}`
    );
  }
  if ((entry.keyConcepts || []).length > 0) {
    parts.push(
      `## أهم المفاهيم والمصطلحات\n${entry.keyConcepts.map((c) => `- ${c}`).join('\n')}`
    );
  }
  if (entry.extractedText?.trim()) {
    parts.push(`## الشرح التفصيلي المعتمد\n${entry.extractedText.trim()}`);
  }
  return parts.join('\n\n') || entry.summary || 'محتوى قيد الاستكمال.';
}

export async function buildLivingMasterNotebookServer(params: {
  ai: GoogleGenAI | null;
  runWithFallback: (req: Parameters<GoogleGenAI['models']['generateContent']>[0]) => Promise<{ text?: string }>;
  curriculumKey: string;
  title?: string;
  academicYear: string;
  educationSystem: string;
  branch?: string;
  stage: string;
  grade: string;
  term: string;
  subject: string;
  entries: CurriculumEntry[];
  existingNotebook?: CurriculumNotebook | null;
  designTemplate?: DesignCatalogTemplate | null;
  libraryItemsCount?: number;
  forceRebuildAll?: boolean;
}): Promise<CurriculumNotebook> {
  const now = new Date().toISOString();
  const approvedPool = params.entries.filter(
    (e) => e.approvedForOutputs || e.approvalStatus === 'approved'
  );
  const workingEntries = (approvedPool.length > 0 ? approvedPool : params.entries)
    .slice()
    .sort(
      (a, b) =>
        (a.unitOrder || 1) - (b.unitOrder || 1) ||
        a.unit.localeCompare(b.unit, 'ar') ||
        (a.lessonOrder || 1) - (b.lessonOrder || 1)
    );

  const existingByEntryId = new Map<string, NotebookChapter>();
  for (const ch of params.existingNotebook?.chapters || []) {
    existingByEntryId.set(ch.curriculumEntryId, ch);
  }

  const nextChapters: NotebookChapter[] = [];
  let updatedChaptersCount = 0;

  for (const entry of workingEntries) {
    const existing = existingByEntryId.get(entry.id);
    if (
      existing &&
      !params.forceRebuildAll &&
      existing.sourceVersionNumber >= (entry.activeVersionNumber || 1)
    ) {
      // Incremental preservation: do NOT rewrite untouched up-to-date chapters!
      nextChapters.push(existing);
      continue;
    }

    updatedChaptersCount += 1;
    let chapterMarkdown = formatDeterministicChapterMarkdown(entry);
    let keyPoints = entry.keyConcepts || [];

    if (params.ai && !getGeminiQuotaStatus().isCoolingDown && (entry.extractedText || '').length >= 80) {
      try {
        recordGeminiUsage();
        const subjectGuide =
          params.subject.includes('عربي')
            ? 'نظم المحتوى بأسلوب اللغة العربية (الفكرة العامة، اللغويات والمعاني، الشرح والتذوق الجمالي، والقواعد النحوية/الأدبية والتدريبات).'
            : params.subject.includes('دراسات') || params.subject.includes('تاريخ') || params.subject.includes('جغراف')
            ? 'نظم المحتوى بأسلوب التاريخ والجغرافيا (التسلسل الزمني والتواريخ، الخرائط والمعالم، أسباب ونتائج، مقارنات ثنائية، وتعريفات).'
            : 'نظم المحتوى في محاور تربوية واضحة مع التعريفات والنقاط التطبيقية والأسئلة.';

        const resp = await params.runWithFallback({
          model: 'gemini-4-hydrogen',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `أنت مؤلف مذكرة الأستاذ الرئيسية (𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜).
حوّل هذا الدرس المعتمد فقط إلى فصل احترافي في المذكرة الرئيسية دون إضافة أي معلومات غير موجودة في النص المصدر.
المادة: ${params.subject} | الصف: ${params.grade} | الوحدة: ${entry.unit} | الدرس: ${entry.lesson}
توجيه المادة: ${subjectGuide}
${params.designTemplate?.promptInstructions ? `توجيهات القالب: ${params.designTemplate.promptInstructions}` : ''}

النص المصدر المعتمد:
"""
${(entry.extractedText || entry.summary || '').slice(0, 18000)}
"""`,
                },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                markdownContent: { type: Type.STRING },
                keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['markdownContent', 'keyPoints'],
            },
          },
        });
        const parsed = JSON.parse(resp.text || '{}') as {
          markdownContent?: string;
          keyPoints?: string[];
        };
        if (parsed.markdownContent && parsed.markdownContent.trim().length > 40) {
          chapterMarkdown = parsed.markdownContent.trim();
        }
        if (Array.isArray(parsed.keyPoints) && parsed.keyPoints.length > 0) {
          keyPoints = parsed.keyPoints;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
          recordGeminiRateLimit(45, msg);
        }
      }
    }

    nextChapters.push({
      id: existing?.id || `chap_${entry.id}`,
      curriculumEntryId: entry.id,
      unit: entry.unit,
      unitOrder: entry.unitOrder || 1,
      lesson: entry.lesson,
      lessonOrder: entry.lessonOrder || 1,
      sourceVersionNumber: entry.activeVersionNumber || 1,
      title: `${entry.unit} — ${entry.lesson}`,
      markdownContent: chapterMarkdown,
      keyPoints,
      sourceIds: (entry.sources || []).map((s) => s.id),
      updatedAt: now,
    });
  }

  const tocItems: NotebookTocItem[] = nextChapters.map((ch, idx) => ({
    chapterId: ch.id,
    order: idx + 1,
    unit: ch.unit,
    lesson: ch.lesson,
    sectionLabel: `${idx + 1}. ${ch.unit}: ${ch.lesson}`,
  }));

  const missingLessons: NotebookCompletenessReport['missingLessons'] = [];
  for (const e of workingEntries) {
    if (!nextChapters.some((c) => c.curriculumEntryId === e.id)) {
      missingLessons.push({
        id: e.id,
        unit: e.unit,
        lesson: e.lesson,
        reason: 'غير مضمّن في فصول المذكرة.',
      });
    }
  }

  const totalApproved = workingEntries.length;
  const coveredCount = totalApproved - missingLessons.length;
  const verifiedComplete = totalApproved > 0 && missingLessons.length === 0;
  const completenessPct = verifiedComplete
    ? 100
    : totalApproved === 0
    ? 0
    : Math.min(99, Math.round((coveredCount / totalApproved) * 100));

  const nextVer = (params.existingNotebook?.activeVersionNumber || 0) + 1;
  const baseTitle =
    params.title?.trim() ||
    params.existingNotebook?.title ||
    `المذكرة الرئيسية الشاملة — ${params.subject} (${params.grade})`;

  const report: NotebookCompletenessReport = {
    totalApprovedLessons: totalApproved,
    coveredLessons: coveredCount,
    missingLessons,
    unprocessedLibraryItems: [],
    duplicateWarnings: [],
    conflictWarnings: [],
    checkedAt: now,
    verifiedComplete,
  };

  return {
    id: params.existingNotebook?.id || `nb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    curriculumKey: params.curriculumKey,
    title: baseTitle,
    academicYear: params.academicYear,
    educationSystem: params.educationSystem,
    branch: params.branch || 'عام',
    stage: params.stage,
    grade: params.grade,
    term: params.term,
    subject: params.subject,
    tocItems,
    chapters: nextChapters,
    completenessPct,
    completenessReport: report,
    activeVersionNumber: nextVer,
    versions: [
      {
        versionNumber: nextVer,
        chaptersCount: nextChapters.length,
        completenessPct,
        summaryNote:
          updatedChaptersCount > 0
            ? `تحديث تلقائي ذكي شمل ${updatedChaptersCount} درساً مع الحفاظ على باقي الفصول`
            : 'تحقق وبناء بدون تغييرات جديدة',
        chaptersSnapshot: nextChapters.slice(0, 60),
        createdAt: now,
      },
      ...(params.existingNotebook?.versions || []),
    ].slice(0, 15),
    designTemplateId: params.designTemplate?.id || params.existingNotebook?.designTemplateId,
    status: verifiedComplete ? 'reviewed' : 'draft',
    createdAt: params.existingNotebook?.createdAt || now,
    updatedAt: now,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Unified 15-Product Content Production Engine
// ─────────────────────────────────────────────────────────────────────────────

export async function generateUnifiedEducationalProduct(params: {
  ai: GoogleGenAI | null;
  runWithFallback: (req: Parameters<GoogleGenAI['models']['generateContent']>[0]) => Promise<{ text?: string }>;
  productType: ProductionProductType;
  title: string;
  stage: string;
  grade: string;
  educationSystem: string;
  subject: string;
  unit?: string;
  lesson?: string;
  combinedSourceText: string;
  designTemplate?: DesignCatalogTemplate | null;
  posterDensity?: PosterDensityMode;
  posterFidelity?: PosterFidelityMode;
}): Promise<{
  markdownBody: string;
  structuredPayload?: Record<string, unknown>;
}> {
  if (params.productType === 'educational_infographic') {
    if (params.ai && !getGeminiQuotaStatus().isCoolingDown) {
      try {
        const composed = await composeMultiPagePosterBlueprint({
          ai: params.ai,
          generateSmart: async (_aiClient, req) =>
            params.runWithFallback({
              ...req,
              model: req.model || 'gemini-4-hydrogen',
            }),
          combinedText: params.combinedSourceText,
          mode: 'infographic_split',
          titleInput: params.title,
          subject: params.subject,
          grade: params.grade,
          stage: params.stage,
          term: params.educationSystem || 'عام',
          teacherName: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
          teacherSubtitle: `معلم ${params.subject} (${params.educationSystem})`,
          phonePrimary: '01069128848',
          phoneSecondary: '01120296310',
          themeId: params.designTemplate?.themeId || 'royal_navy_gold',
          includeAnswerKey: true,
          pageSize: 'a4_portrait',
          density: params.posterDensity || 'balanced',
          fidelityMode: params.posterFidelity || 'strict_original',
          includeIllustrations: true,
          catalogTemplateId: params.designTemplate?.id,
          catalogTemplateName: params.designTemplate?.name,
          extraTemplateGuide: params.designTemplate?.promptInstructions || '',
        });
        return {
          markdownBody: composed.markdownSummary || params.combinedSourceText.slice(0, 4000),
          structuredPayload: {
            posterBlueprint: {
              title: composed.title || params.title,
              mode: 'infographic_split',
              subject: params.subject,
              grade: params.grade,
              stage: params.stage,
              term: params.educationSystem,
              themeId: params.designTemplate?.themeId || 'royal_navy_gold',
              pageSize: 'a4_portrait',
              density: params.posterDensity || 'balanced',
              fidelityMode: params.posterFidelity || 'strict_original',
              includeIllustrations: true,
              teacherName: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
              phonePrimary: '01069128848',
              phoneSecondary: '01120296310',
              pages: composed.pages,
              auditReport: composed.auditReport,
              extractionManifest: composed.extractionManifest,
            },
          },
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
          recordGeminiRateLimit(45, msg);
        }
      }
    }
    // Deterministic multi-page fallback preserving full source paragraphs
    const paragraphs = params.combinedSourceText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const pages: Array<Record<string, unknown>> = [];
    for (let i = 0; i < Math.max(1, paragraphs.length); i += 3) {
      const slice = paragraphs.slice(i, i + 3);
      pages.push({
        id: `pg-${Math.floor(i / 3) + 1}`,
        pageNumber: Math.floor(i / 3) + 1,
        heroTitle: `${params.title} — صفحة ${Math.floor(i / 3) + 1}`,
        subtitle: `${params.subject} · ${params.grade}`,
        layoutType: 'infographic_split',
        sections: slice.map((chunk, idx) => ({
          title: chunk.split('\n')[0].slice(0, 80) || `محور ${idx + 1}`,
          layoutVariant: 'cards',
          bullets: chunk
            .split('\n')
            .filter(Boolean)
            .slice(0, 8)
            .map((line) => ({ label: 'نقطة', text: line.trim() })),
        })),
      });
    }
    return {
      markdownBody: params.combinedSourceText.slice(0, 8000),
      structuredPayload: {
        posterBlueprint: {
          title: params.title,
          mode: 'infographic_split',
          subject: params.subject,
          grade: params.grade,
          stage: params.stage,
          themeId: params.designTemplate?.themeId || 'royal_navy_gold',
          pageSize: 'a4_portrait',
          teacherName: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
          phonePrimary: '01069128848',
          phoneSecondary: '01120296310',
          pages,
        },
      },
    };
  }

  const deterministicMarkdown = `## ${params.title}\n\n**المادة:** ${params.subject} · **الصف:** ${params.grade}\n\n${params.combinedSourceText.slice(0, 12000)}`;

  if (!params.ai || getGeminiQuotaStatus().isCoolingDown) {
    return { markdownBody: deterministicMarkdown };
  }

  const templateGuidance = params.designTemplate
    ? `قالب التصميم المختار: ${params.designTemplate.name}\nالتعليمات: ${params.designTemplate.promptInstructions}`
    : '';

  try {
    recordGeminiUsage();
    const response = await params.runWithFallback({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `أنت محرك إنتاج المحتوى التعليمي داخل منصة 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜.
المطلوب إنتاج: "${params.productType}" بعنوان "${params.title}".
المادة: ${params.subject} | الصف: ${params.grade} | النظام: ${params.educationSystem}
${templateGuidance}

قواعد صارمة:
1) التزم تماماً بالمحتوى المصدري المرفق أدناه ولا تختلق أي حقيقة غير موجودة فيه.
2) نسّق markdownBody بعناوين واضحة ## و ### ونقاط منظمة باللغة العربية الفصحى التعليمية.
3) أضف structuredPayload مناسب لنوع المخرج عند الحاجة (جداول مقارنة، بطاقات س/ج، تفرعات خريطة ذهنية، أو أسئلة بإجاباتها).

النص المصدري المعتمد:
"""
${params.combinedSourceText.slice(0, 35000)}
"""`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            markdownBody: { type: Type.STRING },
            comparisonColumns: { type: Type.ARRAY, items: { type: Type.STRING } },
            comparisonRows: {
              type: Type.ARRAY,
              items: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            flashcards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  front: { type: Type.STRING },
                  back: { type: Type.STRING },
                  tag: { type: Type.STRING },
                },
              },
            },
            mindMapBranches: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  children: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
            },
          },
          required: ['markdownBody'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}') as {
      markdownBody?: string;
      comparisonColumns?: string[];
      comparisonRows?: string[][];
      flashcards?: Array<{ front: string; back: string; tag?: string }>;
      mindMapBranches?: Array<{ title: string; children: string[] }>;
    };

    const structuredPayload: Record<string, unknown> = {};
    if (Array.isArray(parsed.comparisonColumns) && parsed.comparisonColumns.length > 0) {
      structuredPayload.comparisonColumns = parsed.comparisonColumns;
    }
    if (Array.isArray(parsed.comparisonRows) && parsed.comparisonRows.length > 0) {
      structuredPayload.comparisonRows = parsed.comparisonRows;
    }
    if (Array.isArray(parsed.flashcards) && parsed.flashcards.length > 0) {
      structuredPayload.flashcards = parsed.flashcards;
    }
    if (Array.isArray(parsed.mindMapBranches) && parsed.mindMapBranches.length > 0) {
      structuredPayload.mindMapBranches = parsed.mindMapBranches;
    }

    return {
      markdownBody: parsed.markdownBody?.trim() || deterministicMarkdown,
      structuredPayload: Object.keys(structuredPayload).length > 0 ? structuredPayload : undefined,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      recordGeminiRateLimit(45, msg);
    }
    return { markdownBody: deterministicMarkdown };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Visual Design Reference Image Style Extractor (gemini-4-hydrogen Vision)
// ─────────────────────────────────────────────────────────────────────────────

export async function analyzeTemplateReferenceImage(params: {
  ai: GoogleGenAI | null;
  runWithFallback: (req: Parameters<GoogleGenAI['models']['generateContent']>[0]) => Promise<{ text?: string }>;
  imageDataUrl: string;
  templateName?: string;
}) {
  const defaultTokens = {
    primaryHex: '#0A192F',
    accentHex: '#C89B3C',
    surfaceHex: '#FFFDF7',
    headerStyle: 'royal_ribbon' as const,
    typographyScale: 'standard' as const,
    referenceLayoutNotes:
      'إطار تعليمي كحلي وذهبي منسق بترويسة علوية واضحة وبطاقات منظمة للنص العربي RTL.',
    promptInstructions:
      'التزم بتوزيع العناصر في بطاقات متدرجة مع إبراز العناوين والمفاهيم في صناديق ملونة متوازنة بدون تكدس.',
    extractedStyleTokens: {
      frameStyle: 'double_border_gold',
      cardArrangement: 'balanced_grid',
      coverLogoOnly: true,
    },
  };

  if (!params.ai || getGeminiQuotaStatus().isCoolingDown) {
    return defaultTokens;
  }

  const match = params.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return defaultTokens;
  const [, mimeType, base64Data] = match;

  try {
    recordGeminiUsage();
    const response = await params.runWithFallback({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType, data: base64Data } },
            {
              text: `حلل صورة القالب التعليمي المرفقة (${params.templateName || 'قالب تصميم'}) لاستخراج خصائص التنسيق والهوية البصرية حتى نعيد إنتاج تصميم عربي نصي نظيف بنفس الروح بدون قص أو كتابة عشوائية فوق الصورة:
أرجع JSON دقيقاً فيه:
- primaryHex (لون رئيسي HEX مثل #0A192F)
- accentHex (لون ثانوي/ذهبي HEX مثل #C89B3C)
- surfaceHex (لون خلفية الصفحة HEX مثل #FFFFFF)
- headerStyle (واحد فقط من: royal_ribbon, classic_box, azhar_arch, modern_split, card_grid)
- typographyScale (واحد فقط من: compact, standard, large)
- referenceLayoutNotes (وصف عربي مختصر لترتيب الترويسة والإطار والبطاقات)
- promptInstructions (تعليمات توليد للمحرك ليحافظ على نفس نمط التصميم)`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            primaryHex: { type: Type.STRING },
            accentHex: { type: Type.STRING },
            surfaceHex: { type: Type.STRING },
            headerStyle: { type: Type.STRING },
            typographyScale: { type: Type.STRING },
            referenceLayoutNotes: { type: Type.STRING },
            promptInstructions: { type: Type.STRING },
            frameStyle: { type: Type.STRING },
            cardArrangement: { type: Type.STRING },
          },
          required: ['primaryHex', 'accentHex', 'surfaceHex', 'referenceLayoutNotes', 'promptInstructions'],
        },
      },
    });
    const parsed = JSON.parse(response.text || '{}') as Record<string, string>;
    const validHeaders = ['royal_ribbon', 'classic_box', 'azhar_arch', 'modern_split', 'card_grid'];
    const validScales = ['compact', 'standard', 'large'];
    return {
      primaryHex: /^#[0-9A-Fa-f]{6}$/.test(parsed.primaryHex || '') ? parsed.primaryHex : defaultTokens.primaryHex,
      accentHex: /^#[0-9A-Fa-f]{6}$/.test(parsed.accentHex || '') ? parsed.accentHex : defaultTokens.accentHex,
      surfaceHex: /^#[0-9A-Fa-f]{6}$/.test(parsed.surfaceHex || '') ? parsed.surfaceHex : defaultTokens.surfaceHex,
      headerStyle: (validHeaders.includes(parsed.headerStyle) ? parsed.headerStyle : 'royal_ribbon') as typeof defaultTokens.headerStyle,
      typographyScale: (validScales.includes(parsed.typographyScale) ? parsed.typographyScale : 'standard') as typeof defaultTokens.typographyScale,
      referenceLayoutNotes: parsed.referenceLayoutNotes || defaultTokens.referenceLayoutNotes,
      promptInstructions: parsed.promptInstructions || defaultTokens.promptInstructions,
      extractedStyleTokens: {
        frameStyle: parsed.frameStyle || 'classic_frame',
        cardArrangement: parsed.cardArrangement || 'grid',
        coverLogoOnly: true,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
      recordGeminiRateLimit(45, msg);
    }
    return defaultTokens;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Editable Arabic RTL Word (.docx) Builder (Cover vs Inner Pages)
// ─────────────────────────────────────────────────────────────────────────────

export async function buildCustomProductionDocxBuffer(input: {
  title: string;
  subtitle?: string;
  stage?: string;
  grade?: string;
  subject?: string;
  academicYear?: string;
  tocItems?: string[];
  sections: Array<{
    heading: string;
    body: string;
    keyPoints?: string[];
    tableHeaders?: string[];
    tableRows?: string[][];
  }>;
  identity?: IdentityPrintConfig;
  primaryHex?: string;
  accentHex?: string;
}): Promise<Buffer> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Footer,
    Header,
    Packer,
    PageBreak,
    PageNumber,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import('docx');

  const idCfg = input.identity || DEFAULT_IDENTITY_PRINT_CONFIG;
  const brand = idCfg.brandTitle || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜';
  const phonesLine = (idCfg.phones?.length ? idCfg.phones : ['01069128848', '01120296310']).join('  |  ');
  const primary = (input.primaryHex || '#0A192F').replace('#', '');
  const accent = (input.accentHex || '#C89B3C').replace('#', '');

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

  // Dedicated Cover Block (Page 1)
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      visuallyRightToLeft: true,
      borders: {
        top: { style: BorderStyle.DOUBLE, size: 14, color: primary },
        bottom: { style: BorderStyle.DOUBLE, size: 14, color: accent },
        left: { style: BorderStyle.SINGLE, size: 8, color: primary },
        right: { style: BorderStyle.SINGLE, size: 8, color: primary },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              children: [
                ...(idCfg.showCoverLogo
                  ? [
                      new Paragraph({
                        bidirectional: true,
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 180, after: 80 },
                        children: [
                          new TextRun({
                            text: brand,
                            bold: true,
                            size: 36,
                            color: primary,
                          }),
                        ],
                      }),
                    ]
                  : []),
                new Paragraph({
                  bidirectional: true,
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 100 },
                  children: [
                    new TextRun({
                      text: `${idCfg.customTagline || 'المنصة التعليمية والإدارية الذكية'}  ·  ${phonesLine}`,
                      size: 20,
                      color: '8A661B',
                    }),
                  ],
                }),
                new Paragraph({
                  bidirectional: true,
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 240, after: 120 },
                  children: [
                    new TextRun({
                      text: input.title,
                      bold: true,
                      size: 38,
                      color: primary,
                    }),
                  ],
                }),
                ...(input.subtitle
                  ? [
                      new Paragraph({
                        bidirectional: true,
                        alignment: AlignmentType.CENTER,
                        spacing: { after: 120 },
                        children: [
                          new TextRun({
                            text: input.subtitle,
                            size: 24,
                            color: '334155',
                          }),
                        ],
                      }),
                    ]
                  : []),
                new Paragraph({
                  bidirectional: true,
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 200 },
                  children: [
                    new TextRun({
                      text: [input.subject, input.grade, input.academicYear]
                        .filter(Boolean)
                        .join('   |   '),
                      bold: true,
                      size: 22,
                      color: '1E293B',
                    }),
                  ],
                }),
                ...(idCfg.showCoverSignature || idCfg.showCoverStamp
                  ? [
                      new Paragraph({
                        bidirectional: true,
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 120, after: 160 },
                        children: [
                          new TextRun({
                            text: `${idCfg.showCoverSignature ? `توقيع الأستاذ: ${brand}` : ''}${
                              idCfg.showCoverSignature && idCfg.showCoverStamp ? '   —   ' : ''
                            }${idCfg.showCoverStamp ? 'النسخة التعليمية المعتمدة' : ''}`,
                            size: 19,
                            color: '475569',
                          }),
                        ],
                      }),
                    ]
                  : []),
              ],
            }),
          ],
        }),
      ],
    })
  );

  // Table of Contents on cover / intro
  if (input.tocItems && input.tocItems.length > 0) {
    children.push(
      new Paragraph({
        bidirectional: true,
        spacing: { before: 220, after: 80 },
        children: [
          new TextRun({
            text: 'فهرس المحتويات:',
            bold: true,
            size: 24,
            color: primary,
          }),
        ],
      })
    );
    input.tocItems.forEach((item, idx) => {
      children.push(
        new Paragraph({
          bidirectional: true,
          spacing: { before: 30, after: 30 },
          children: [
            new TextRun({
              text: `${idx + 1}. ${item}`,
              size: 20,
              color: '1E293B',
            }),
          ],
        })
      );
    });
  }

  // Page Break after Cover
  children.push(new Paragraph({ children: [new PageBreak()] }));

  // Content Sections
  for (const sec of input.sections) {
    children.push(
      new Paragraph({
        bidirectional: true,
        keepNext: true,
        spacing: { before: 220, after: 90 },
        children: [
          new TextRun({
            text: sec.heading,
            bold: true,
            size: 28,
            color: primary,
          }),
        ],
      })
    );

    const lines = String(sec.body || '').split('\n');
    for (const line of lines) {
      const t = line.trim();
      if (!t) continue;
      const isHeading = t.startsWith('## ') || t.startsWith('### ');
      const cleanLine = t.replace(/^#{2,3}\s+/, '');
      children.push(
        new Paragraph({
          bidirectional: true,
          spacing: { before: isHeading ? 110 : 40, after: 45 },
          children: [
            new TextRun({
              text: cleanLine,
              bold: isHeading,
              size: isHeading ? 23 : 21,
              color: isHeading ? primary : '0F172A',
            }),
          ],
        })
      );
    }

    if (sec.keyPoints && sec.keyPoints.length > 0) {
      children.push(
        new Paragraph({
          bidirectional: true,
          spacing: { before: 90, after: 40 },
          children: [
            new TextRun({
              text: 'خلاصة المفاهيم والنقاط الرئيسية:',
              bold: true,
              size: 21,
              color: '8A661B',
            }),
          ],
        })
      );
      for (const kp of sec.keyPoints) {
        children.push(
          new Paragraph({
            bidirectional: true,
            indent: { right: 240 },
            spacing: { before: 20, after: 20 },
            children: [new TextRun({ text: `• ${kp}`, size: 20, color: '1E293B' })],
          })
        );
      }
    }

    if (sec.tableHeaders && sec.tableHeaders.length > 0 && sec.tableRows?.length) {
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          visuallyRightToLeft: true,
          rows: [
            new TableRow({
              children: sec.tableHeaders.map(
                (h) =>
                  new TableCell({
                    children: [
                      new Paragraph({
                        bidirectional: true,
                        children: [new TextRun({ text: h, bold: true, size: 20, color: primary })],
                      }),
                    ],
                  })
              ),
            }),
            ...sec.tableRows.map(
              (row) =>
                new TableRow({
                  children: row.map(
                    (cell) =>
                      new TableCell({
                        children: [
                          new Paragraph({
                            bidirectional: true,
                            children: [new TextRun({ text: cell, size: 19, color: '0F172A' })],
                          }),
                        ],
                      })
                  ),
                })
            ),
          ],
        })
      );
    }
  }

  const innerHeader = idCfg.showInnerHeader
    ? new Header({
        children: [
          new Paragraph({
            bidirectional: true,
            alignment: AlignmentType.LEFT,
            children: [
              new TextRun({
                text: `${input.title}${idCfg.showInnerLogo ? `  |  ${brand}` : ''}`,
                size: 16,
                color: '64748B',
              }),
            ],
          }),
        ],
      })
    : undefined;

  const innerFooter = idCfg.showInnerFooter
    ? new Footer({
        children: [
          new Paragraph({
            bidirectional: true,
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({
                text: `${brand}  |  ${phonesLine}${idCfg.showInnerStamp ? '  |  نسخة معتمدة' : ''}   —   صفحة `,
                size: 16,
                color: '64748B',
              }),
              new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' }),
            ],
          }),
        ],
      })
    : undefined;

  const doc = new Document({
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: { width: 11906, height: 16838 }, // A4
            margin: { top: 850, bottom: 850, left: 850, right: 850 },
          },
        },
        headers: innerHeader ? { default: innerHeader } : undefined,
        footers: innerFooter ? { default: innerFooter } : undefined,
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
