import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import type { EssayAppendixItem } from './lessonPackExporters';
import type { PosterDeckBlueprint, PosterPage } from '../types/poster';

export type LessonLevelMode = 'standard' | 'simplified' | 'advanced';

export interface CleanTextReport {
  cleanedText: string;
  removedDuplicates: number;
  removedEmptyOrNoise: number;
  fixedSpacing: number;
  summaryMessage: string;
}

export interface TimelineEntry {
  year: string;
  numericYear: number;
  event: string;
}

export interface ComparisonPair {
  title: string;
  rows: Array<{ aspect: string; text: string }>;
}

export interface LessonVersionDiff {
  added: string[];
  removed: string[];
  unchangedCount: number;
}

export interface LessonPrepPlan {
  title: string;
  durationMinutes: number;
  objectives: string[];
  timeSlots: Array<{ phase: string; minutes: number; focus: string }>;
  openingQuestions: string[];
  keyConcepts: string[];
  formattedMarkdown: string;
}

function normalizeForCompare(s: string): string {
  return String(s || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Cleans pasted or dictated Arabic educational text before conversion:
 * strips stray PDF artifacts, repairs spacing around Arabic punctuation,
 * removes exact/near duplicate lines, and structures headings cleanly.
 */
export function cleanAndStructureArabicText(rawText: string): CleanTextReport {
  const original = String(rawText || '');
  if (!original.trim()) {
    return {
      cleanedText: '',
      removedDuplicates: 0,
      removedEmptyOrNoise: 0,
      fixedSpacing: 0,
      summaryMessage: 'لا يوجد نص لتنظيفه.',
    };
  }

  let fixedSpacing = 0;
  let removedEmptyOrNoise = 0;
  let removedDuplicates = 0;

  const rawLines = original.replace(/\r\n?/g, '\n').split('\n');
  const seenNormalized = new Set<string>();
  const cleanedLines: string[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    let line = rawLines[i]
      // Strip invisible zero-width & PDF artifact chars
      .replace(/[\u200B-\u200F\u202A-\u202E\uFEFF\uFFFD]/g, '')
      .replace(/\t+/g, ' ');

    const beforeSpace = line;
    line = line
      .replace(/[ ]{2,}/g, ' ')
      .replace(/\s+([،؛:.!؟])/g, '$1')
      .replace(/([،؛])([^\s\d])/g, '$1 $2')
      .trim();
    if (line !== beforeSpace.trim()) fixedSpacing++;

    if (!line) {
      if (cleanedLines.length > 0 && cleanedLines[cleanedLines.length - 1] !== '') {
        cleanedLines.push('');
      } else {
        removedEmptyOrNoise++;
      }
      continue;
    }

    // Skip standalone page number artifacts like "صفحة 1" / "- 3 -" / "12"
    if (/^(?:[-–—]*\s*\d{1,3}\s*[-–—]*|صفح[ةه]\s*\d{1,3}(?:\s*من\s*\d{1,3})?)$/u.test(line)) {
      removedEmptyOrNoise++;
      continue;
    }

    const norm = normalizeForCompare(line);
    if (norm.length >= 16 && seenNormalized.has(norm)) {
      removedDuplicates++;
      continue;
    }
    if (norm.length >= 16) seenNormalized.add(norm);

    cleanedLines.push(line);
  }

  const finalText = cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const notes: string[] = [];
  if (removedDuplicates > 0) notes.push(`حذف ${removedDuplicates} سطر مكرر`);
  if (removedEmptyOrNoise > 0) notes.push(`إزالة ${removedEmptyOrNoise} فواصل/أرقام صفحات زائدة`);
  if (fixedSpacing > 0) notes.push(`تنظيم مسافات وعلامات ترقيم (${fixedSpacing} سطر)`);

  return {
    cleanedText: finalText,
    removedDuplicates,
    removedEmptyOrNoise,
    fixedSpacing,
    summaryMessage:
      notes.length > 0
        ? `تم تنظيف النص بنجاح: ${notes.join(' · ')}.`
        : 'النص مرتّب ونظيف بالفعل — جاهز للتحويل!',
  };
}

/**
 * Returns level-specific generation settings (simplified / standard / advanced).
 */
export function getLevelGenerationConfig(level: LessonLevelMode): {
  label: string;
  shortDesc: string;
  fidelityMode: 'strict_original' | 'light_rephrase';
  densityOverride?: 'detailed' | 'balanced' | 'dense';
  difficultyMix: { easy: number; medium: number; hard: number };
  promptTag: string;
} {
  if (level === 'simplified') {
    return {
      label: 'مبسّط جدًا (للطلاب المبتدئين)',
      shortDesc: 'جمل قصيرة وأمثلة قريبة وأسئلة أسهل',
      fidelityMode: 'light_rephrase',
      densityOverride: 'detailed',
      difficultyMix: { easy: 60, medium: 30, hard: 10 },
      promptTag: 'مستوى مبسّط وسهل الفهم بجمل قصيرة وواضحة',
    };
  }
  if (level === 'advanced') {
    return {
      label: 'متعمّق للمتفوقين',
      shortDesc: 'تركيز على الربط والمقارنات وأسئلة التفكير العليا',
      fidelityMode: 'strict_original',
      densityOverride: 'dense',
      difficultyMix: { easy: 15, medium: 35, hard: 50 },
      promptTag: 'مستوى متقدم للمتفوقين يبرز العلاقات والتعليل الدقيق والتريكات',
    };
  }
  return {
    label: 'مطابق للكتاب (القياسي)',
    shortDesc: 'تغطية حرفية شاملة ومتوازنة',
    fidelityMode: 'strict_original',
    difficultyMix: { easy: 30, medium: 50, hard: 20 },
    promptTag: 'مطابق للنص الأصلي بالكامل',
  };
}

/**
 * Builds an instant structured lesson preparation sheet for the teacher (Before Class).
 */
export function buildLessonPrepPlan(opts: {
  title: string;
  subject: string;
  grade: string;
  rawText: string;
  blueprint?: PosterDeckBlueprint;
  essayAppendix?: EssayAppendixItem[];
}): LessonPrepPlan {
  const lines = (opts.rawText || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 6);

  const headings = Array.from(
    new Set(
      (opts.blueprint?.pages || [])
        .flatMap((p) => (p.sections || []).map((s) => s.title))
        .concat(
          lines.filter(
            (l) =>
              l.length <= 75 &&
              /^(?:#{1,3}\s+|(?:الوحدة|الدرس|أولاً|ثانياً|ثالثاً|رابعاً|مفهوم|أهمية|أسباب|نتائج|مقارنة))/u.test(l)
          )
        )
        .map((h) => h.replace(/^#+\s*/, '').trim())
        .filter((h) => h.length >= 3)
    )
  ).slice(0, 6);

  const keyConcepts = Array.from(
    new Set(
      lines
        .filter((l) => l.includes(':') && !l.startsWith('http'))
        .map((l) => l.slice(0, l.indexOf(':')).trim())
        .filter((k) => k.length >= 3 && k.length <= 40)
    )
  ).slice(0, 8);

  const objectives =
    headings.length > 0
      ? headings.slice(0, 4).map((h) => `أن يتعرّف الطالب ويستوعب محور «${h}» ويطبّق عليه بدقة.`)
      : [
          `أن يشرح الطالب الأفكار الأساسية في درس «${opts.title}».`,
          `أن يميّز الطالب بين المفاهيم والقواعد والتفاصيل الهامة بالدرس.`,
          `أن يجيب الطالب بثقة عن أسئلة الفهم والتعليل والمقارنة.`,
        ];

  const openingQuestions = [
    `ما أول فكرة تخطر ببالك عند سماع عنوان «${opts.title}»؟`,
    keyConcepts[0]
      ? `هل سبق لك سماع مصطلح «${keyConcepts[0]}»؟ ماذا تتوقع أن يعني؟`
      : `لماذا يُعد درس «${opts.title}» مهمًا في حياتنا اليومية أو في الامتحان؟`,
    opts.essayAppendix?.[0]
      ? opts.essayAppendix[0].prompt
      : `ما الفرق بين الفكرة الرئيسية والأمثلة التطبيقية داخل هذا الدرس؟`,
  ];

  const timeSlots = [
    { phase: 'تمهيد وتهيئة', minutes: 5, focus: openingQuestions[0] },
    {
      phase: 'شرح المحاور الرئيسية',
      minutes: 25,
      focus: headings.length > 0 ? headings.slice(0, 4).join(' ← ') : 'عرض الشرائح والمذكرة بالتسلسل',
    },
    { phase: 'أسئلة شفوي ونشاط سريع', minutes: 10, focus: 'مسابقة شفهية وتطبيق على البطاقات التفاعلية' },
    { phase: 'تلخيص وتكليف الواجب', minutes: 5, focus: 'تأكيد أهم نقاط الحفظ وشرح الواجب المنزلي' },
  ];

  const formattedMarkdown = [
    `# ورقة تحضير سريعة — ${opts.title}`,
    `المادة: ${opts.subject} | الصف: ${opts.grade} | الزمن المقترح: 45 دقيقة`,
    '',
    '## أهداف الدرس:',
    ...objectives.map((o, i) => `${i + 1}. ${o}`),
    '',
    '## خطة توزيع الوقت:',
    ...timeSlots.map((s) => `- ${s.phase} (${s.minutes} د): ${s.focus}`),
    '',
    '## أسئلة افتتاحية لجذب انتباه الطلاب:',
    ...openingQuestions.map((q, i) => `${i + 1}. ${q}`),
    keyConcepts.length > 0 ? `\n## أهم المفاهيم والمصطلحات:\n${keyConcepts.join(' • ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    title: opts.title,
    durationMinutes: 45,
    objectives,
    timeSlots,
    openingQuestions,
    keyConcepts,
    formattedMarkdown,
  };
}

/**
 * Extracts chronological timeline entries and comparison sections from raw text.
 */
export function extractTimelineAndComparisons(rawText: string): {
  timeline: TimelineEntry[];
  comparisons: ComparisonPair[];
} {
  const lines = (rawText || '')
    .split(/[\n.!؟]+/)
    .map((l) => l.trim().replace(/^[-•*]\s*/, ''))
    .filter((l) => l.length >= 12);

  const timelineMap = new Map<string, TimelineEntry>();
  const digitMap: Record<string, string> = {
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  };

  const yearRegex = /(1[0-9]{3}|20[0-2][0-9]|[5-9][0-9]{2})\s*(ق\.م|هـ|م)?/g;
  for (const line of lines) {
    const normalizedDigits = line.replace(/[٠-٩]/g, (d) => digitMap[d] || d);
    yearRegex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = yearRegex.exec(normalizedDigits)) !== null) {
      const startIdx = match.index;
      const endIdx = startIdx + match[0].length;
      const prevChar = startIdx > 0 ? normalizedDigits[startIdx - 1] : '';
      const nextChar = endIdx < normalizedDigits.length ? normalizedDigits[endIdx] : '';
      if (/[0-9]/.test(prevChar) || /[0-9]/.test(nextChar)) continue;
      const yearLabel = match[0].trim();
      const num = parseInt(match[1], 10);
      const isBc = match[2] === 'ق.م';
      const sortVal = isBc ? -num : num;
      const key = `${yearLabel}_${line.slice(0, 28)}`;
      if (!timelineMap.has(key)) {
        timelineMap.set(key, {
          year: yearLabel,
          numericYear: sortVal,
          event: line.slice(0, 200),
        });
      }
    }
  }

  const timeline = Array.from(timelineMap.values())
    .sort((a, b) => a.numericYear - b.numericYear)
    .slice(0, 40);

  const comparisons: ComparisonPair[] = [];
  const compLines = lines.filter((l) => /(?:مقارنة|قارن|الفرق بين|وجه المقارنة|بينما|في حين أن|أما)/u.test(l));
  if (compLines.length > 0) {
    comparisons.push({
      title: 'المقارنات والفروق المستخرجة من النص',
      rows: compLines.slice(0, 20).map((l, idx) => {
        const colonIdx = l.indexOf(':');
        if (colonIdx > 2 && colonIdx < 40) {
          return { aspect: l.slice(0, colonIdx).trim(), text: l.slice(colonIdx + 1).trim() };
        }
        return { aspect: `مقارنة ${idx + 1}`, text: l };
      }),
    });
  }

  return { timeline, comparisons };
}

/**
 * Builds a clean printable PosterPage containing the extracted timeline & comparisons.
 */
export function buildTimelinePosterPage(
  timeline: TimelineEntry[],
  comparisons: ComparisonPair[],
  blueprint: PosterDeckBlueprint
): PosterPage {
  const nextPageNumber = (blueprint.pages?.length || 0) + 1;
  const sections: PosterPage['sections'] = [];

  if (timeline.length > 0) {
    sections.push({
      id: `sec_timeline_${Date.now()}`,
      title: 'الخط الزمني للتواريخ والأحداث بالترتيب',
      colorTheme: 'amber',
      illustrationKey: 'history_scroll',
      layoutVariant: 'sequence_flow',
      flowSteps: timeline.map((t, idx) => ({
        stepNumber: idx + 1,
        title: t.year,
        detail: t.event,
        badge: t.year,
      })),
    });
  }

  for (const comp of comparisons) {
    sections.push({
      id: `sec_comp_${Date.now()}_${sections.length}`,
      title: comp.title,
      colorTheme: 'navy',
      illustrationKey: 'books',
      layoutVariant: 'comparison_table',
      tableData: {
        headers: ['وجه المقارنة / النقطة', 'التفصيل من النص'],
        rows: comp.rows.map((r) => [r.aspect, r.text]),
      },
    });
  }

  return {
    id: `page_timeline_${Date.now()}`,
    pageNumber: nextPageNumber,
    layoutType: 'infographic_split',
    ribbonTitle: blueprint.title,
    heroTitle: 'ملحق الخط الزمني والمقارنات المنظّمة',
    lessonBadge: `خط زمني (${timeline.length}) · مقارنات`,
    lessonSubtitle: `${blueprint.subject} • ${blueprint.grade}`,
    gradeBadge: blueprint.grade,
    termBadge: blueprint.term,
    subjectTag: blueprint.subject,
    stampText: 'مراجعة بصرية شاملة ✓',
    sections,
    footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
    totalBookletPagesLabel: `${nextPageNumber} صفحة`,
  };
}

/**
 * Compares two versions of a lesson text (old vs updated) and reports exact additions & removals
 * so the teacher can update only what changed without rebuilding from scratch.
 */
export function compareLessonVersions(oldText: string, newText: string): LessonVersionDiff {
  const splitSentences = (t: string) =>
    (t || '')
      .split(/[\n.!؟]+/)
      .map((s) => s.trim().replace(/^[-•*]\s*/, ''))
      .filter((s) => s.length >= 10);

  const oldList = splitSentences(oldText);
  const newList = splitSentences(newText);

  const oldMap = new Map<string, string>();
  oldList.forEach((s) => {
    const k = normalizeForCompare(s);
    if (k.length >= 8 && !oldMap.has(k)) oldMap.set(k, s);
  });

  const newMap = new Map<string, string>();
  newList.forEach((s) => {
    const k = normalizeForCompare(s);
    if (k.length >= 8 && !newMap.has(k)) newMap.set(k, s);
  });

  const added: string[] = [];
  let unchangedCount = 0;
  newMap.forEach((orig, key) => {
    if (oldMap.has(key)) unchangedCount++;
    else added.push(orig);
  });

  const removed: string[] = [];
  oldMap.forEach((orig, key) => {
    if (!newMap.has(key)) removed.push(orig);
  });

  return { added, removed, unchangedCount };
}

/**
 * Exports a crisp Arabic RTL Remedial Worksheet PDF focusing ONLY on the weak points
 * selected by the teacher.
 */
export async function exportRemedialSheetPdf(opts: {
  title: string;
  subject: string;
  grade: string;
  teacherName: string;
  weakItems: Array<{ label: string; detail: string }>;
}): Promise<void> {
  if (opts.weakItems.length === 0) throw new Error('no_items');
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts.ready.catch(() => {});
  }

  const perPage = 8;
  const totalPages = Math.ceil(opts.weakItems.length / perPage);

  const stage = document.createElement('div');
  stage.style.position = 'fixed';
  stage.style.left = '-99999px';
  stage.style.top = '0';
  stage.style.pointerEvents = 'none';
  document.body.appendChild(stage);

  try {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();

    for (let pIdx = 0; pIdx < totalPages; pIdx++) {
      const slice = opts.weakItems.slice(pIdx * perPage, (pIdx + 1) * perPage);
      const sheet = document.createElement('div');
      sheet.dir = 'rtl';
      sheet.style.width = '794px';
      sheet.style.minHeight = '1123px';
      sheet.style.background = '#FFFFFF';
      sheet.style.padding = '28px';
      sheet.style.boxSizing = 'border-box';
      sheet.style.fontFamily = "'Cairo', 'IBM Plex Sans Arabic', sans-serif";
      sheet.style.color = '#0F172A';
      sheet.style.display = 'flex';
      sheet.style.flexDirection = 'column';
      sheet.style.gap = '14px';

      const header = document.createElement('div');
      header.style.background = '#0A192F';
      header.style.color = '#FFFFFF';
      header.style.borderBottom = '4px solid #C89B3C';
      header.style.borderRadius = '14px';
      header.style.padding = '14px 18px';
      header.style.display = 'flex';
      header.style.justifyContent = 'space-between';
      header.style.alignItems = 'center';

      const headerRight = document.createElement('div');
      const hTitle = document.createElement('div');
      hTitle.style.fontSize = '18px';
      hTitle.style.fontWeight = '900';
      hTitle.style.color = '#FDE68A';
      hTitle.textContent = 'مذكرة علاجية مركّزة — نقاط تحتاج تثبيت';
      const hSub = document.createElement('div');
      hSub.style.fontSize = '12px';
      hSub.style.color = '#E2E8F0';
      hSub.textContent = `${opts.title} • ${opts.subject} • ${opts.grade}`;
      headerRight.append(hTitle, hSub);

      const headerLeft = document.createElement('div');
      headerLeft.style.textAlign = 'left';
      headerLeft.style.fontSize = '11px';
      headerLeft.style.color = '#FDE68A';
      headerLeft.style.fontWeight = '800';
      const tName = document.createElement('div');
      tName.textContent = opts.teacherName || 'MR. Ahmed Aboo';
      const pLabel = document.createElement('div');
      pLabel.textContent = `صفحة ${pIdx + 1} من ${totalPages}`;
      headerLeft.append(tName, pLabel);
      header.append(headerRight, headerLeft);

      const listWrap = document.createElement('div');
      listWrap.style.display = 'flex';
      listWrap.style.flexDirection = 'column';
      listWrap.style.gap = '10px';
      listWrap.style.flex = '1';

      slice.forEach((it, idx) => {
        const card = document.createElement('div');
        card.style.border = '1.5px solid #F59E0B';
        card.style.borderRight = '6px solid #B45309';
        card.style.borderRadius = '12px';
        card.style.background = '#FFFBEB';
        card.style.padding = '12px 14px';

        const qEl = document.createElement('div');
        qEl.style.fontSize = '13px';
        qEl.style.fontWeight = '900';
        qEl.style.color = '#78350F';
        qEl.style.marginBottom = '4px';
        qEl.textContent = `${pIdx * perPage + idx + 1}. ${it.label}`;

        const dEl = document.createElement('div');
        dEl.style.fontSize = '12.5px';
        dEl.style.lineHeight = '1.6';
        dEl.style.color = '#0F172A';
        dEl.style.fontWeight = '600';
        dEl.textContent = it.detail;

        const hint = document.createElement('div');
        hint.style.marginTop = '8px';
        hint.style.paddingTop = '6px';
        hint.style.borderTop = '1px dashed #FCD34D';
        hint.style.fontSize = '11px';
        hint.style.color = '#64748B';
        hint.textContent = 'تأكد من الفهم وأعد كتابة الفكرة بأسلوبك: ................................................................';

        card.append(qEl, dEl, hint);
        listWrap.appendChild(card);
      });

      const footer = document.createElement('div');
      footer.style.textAlign = 'center';
      footer.style.fontSize = '11px';
      footer.style.color = '#64748B';
      footer.textContent = `تم إعداد هذه الورقة العلاجية تلقائيًا لمعالجة النقاط الصعبة فقط (${opts.weakItems.length} نقطة)`;

      sheet.append(header, listWrap, footer);

      stage.textContent = '';
      stage.appendChild(sheet);
      await new Promise((r) => window.setTimeout(r, 80));

      const actualHeight = Math.max(1123, sheet.scrollHeight || 1123);
      const dataUrl = await toPng(sheet, {
        pixelRatio: 1.8,
        cacheBust: true,
        width: 794,
        height: actualHeight,
        backgroundColor: '#ffffff',
      });
      if (pIdx > 0) pdf.addPage();
      const renderRatio = actualHeight / 794;
      let drawW = pageW;
      let drawH = drawW * renderRatio;
      let drawX = 0;
      if (drawH > pageH) {
        drawH = pageH;
        drawW = drawH / renderRatio;
        drawX = (pageW - drawW) / 2;
      }
      pdf.addImage(dataUrl, 'PNG', drawX, 0, drawW, drawH, undefined, 'FAST');
    }

    const safeName = (opts.title || 'remedial').replace(/[^\w\u0600-\u06FF-]+/g, '_');
    pdf.save(`${safeName}_مذكرة_علاجية.pdf`);
  } finally {
    document.body.removeChild(stage);
  }
}
