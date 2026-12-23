import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import PptxGenJS from 'pptxgenjs';
import type { QuestionItem } from '../types';
import type { PosterDeckBlueprint, PosterPage, PosterSection } from '../types/poster';

export interface SourceOutlinePreview {
  charCount: number;
  wordCount: number;
  estimatedPages: number;
  headings: string[];
  questionCount: number;
  datesCount: number;
  openingSnippet: string;
  closingSnippet: string;
}

export interface EssayAppendixItem {
  category: 'عرّف' | 'بم تفسر' | 'ما النتائج' | 'قارن / فرّق' | 'قاعدة / ملاحظة هامة' | 'سؤال وتطبيق';
  prompt: string;
  answer: string;
}

export interface AudioChapter {
  index: number;
  title: string;
  spokenText: string;
}

const FONT_NAME = 'Cairo';
const NAVY_HEX = '0A192F';
const GOLD_HEX = 'C89B3C';
const LIGHT_GOLD_HEX = 'FFFBEB';
const SLATE_HEX = '334155';
const EMERALD_HEX = '065F46';

/**
 * Deterministic instant preview of merged source text so the teacher can verify
 * that ALL sections (from the very first line to the very last line) were captured.
 */
export function analyzeSourceOutline(rawText: string): SourceOutlinePreview {
  const clean = (rawText || '').trim();
  if (!clean) {
    return {
      charCount: 0,
      wordCount: 0,
      estimatedPages: 0,
      headings: [],
      questionCount: 0,
      datesCount: 0,
      openingSnippet: '',
      closingSnippet: '',
    };
  }

  const lines = clean
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const words = clean.split(/\s+/).filter(Boolean);

  const headings: string[] = [];
  let questionCount = 0;
  for (const line of lines) {
    if (
      /^(?:#{1,3}\s+|(?:الوحدة|الدرس|الفصل|الباب|المحور|الموضوع|أولاً|ثانياً|ثالثاً|رابعاً|خامساً)\b)/u.test(
        line
      ) &&
      line.length <= 95
    ) {
      const cleanedHeading = line.replace(/^#+\s*/, '').trim();
      if (!headings.includes(cleanedHeading)) headings.push(cleanedHeading);
    } else if (
      line.length >= 6 &&
      line.length <= 65 &&
      line.endsWith(':') &&
      !line.includes('،')
    ) {
      const cleanedHeading = line.slice(0, -1).trim();
      if (!headings.includes(cleanedHeading)) headings.push(cleanedHeading);
    }
    if (/(?:\?|؟|^(?:س\s*\d+|اختر|علل|بم تفسر|ما النتائج|صح أم خطأ|أكمل))/u.test(line)) {
      questionCount++;
    }
  }

  const datesMatches = clean.match(/\b(?:\d{3,4}\s*(?:م|هـ|ق\.م)?|\d+%|١|٢|٣)\b/g) || [];
  const openingSnippet = lines.slice(0, 2).join(' — ').slice(0, 140);
  const closingSnippet = lines.slice(-2).join(' — ').slice(0, 140);

  return {
    charCount: clean.length,
    wordCount: words.length,
    estimatedPages: Math.max(1, Math.ceil(words.length / 180)),
    headings: headings.slice(0, 30),
    questionCount,
    datesCount: datesMatches.length,
    openingSnippet,
    closingSnippet,
  };
}

/**
 * Extracts a comprehensive essay/recall appendix (definitions, causes, effects, rules, tricks)
 * directly from the full source text and poster blueprint without truncation.
 */
export function extractEssayAppendixItems(
  rawText: string,
  blueprint?: PosterDeckBlueprint
): EssayAppendixItem[] {
  const items: EssayAppendixItem[] = [];
  const seenPrompts = new Set<string>();

  const pushUnique = (item: EssayAppendixItem) => {
    const key = item.prompt.trim().toLowerCase();
    if (key.length < 6 || seenPrompts.has(key)) return;
    seenPrompts.add(key);
    items.push(item);
  };

  // 1. From blueprint tricks & questions first
  if (blueprint?.pages) {
    for (const p of blueprint.pages) {
      for (const tr of p.tricks || []) {
        if (tr.q?.trim()) {
          pushUnique({
            category: 'سؤال وتطبيق',
            prompt: tr.q.trim(),
            answer: tr.a?.trim() || 'راجع الشرح داخل المذكرة.',
          });
        }
      }
      for (const sec of p.sections || []) {
        for (const q of sec.questions || []) {
          if (q.prompt?.trim()) {
            pushUnique({
              category: 'سؤال وتطبيق',
              prompt: q.prompt.trim(),
              answer: q.answer?.trim() || 'راجع الدرس.',
            });
          }
        }
      }
    }
  }

  // 2. Deterministic scan across the entire raw text
  const lines = (rawText || '')
    .split('\n')
    .map((l) => l.trim().replace(/^[-•*]\s*/, ''))
    .filter((l) => l.length >= 12);

  for (const line of lines) {
    if (line.includes(':') && !line.startsWith('http')) {
      const colonIdx = line.indexOf(':');
      const term = line.slice(0, colonIdx).trim();
      const body = line.slice(colonIdx + 1).trim();
      if (term.length >= 3 && term.length <= 48 && body.length >= 10) {
        if (/بم تفسر|علل|السبب|أسباب/u.test(term)) {
          pushUnique({ category: 'بم تفسر', prompt: line.includes('؟') ? term : `بم تفسر: ${term}؟`, answer: body });
        } else if (/نتائج|النتيجة|أثر|آثار/u.test(term)) {
          pushUnique({ category: 'ما النتائج', prompt: `ما النتائج المترتبة على: ${term}؟`, answer: body });
        } else if (/مقارنة|قارن|الفرق/u.test(term)) {
          pushUnique({ category: 'قارن / فرّق', prompt: `وضّح / قارن: ${term}`, answer: body });
        } else if (/قاعدة|قانون|تنبيه|ملحوظة|هام|استثناء/u.test(term)) {
          pushUnique({ category: 'قاعدة / ملاحظة هامة', prompt: `${term}`, answer: body });
        } else {
          pushUnique({ category: 'عرّف', prompt: `عرّف / وضّح المقصود بـ «${term}»؟`, answer: body });
        }
        continue;
      }
    }

    if (/(?:أدى إلى|مما ترتب عليه|نتيجة لـ)/u.test(line)) {
      const parts = line.split(/(?:أدى إلى|مما ترتب عليه|نتيجة لـ)/u);
      if (parts[0]?.trim() && parts[1]?.trim()) {
        pushUnique({
          category: 'ما النتائج',
          prompt: `ما النتائج المترتبة على: ${parts[0].trim()}؟`,
          answer: line,
        });
      }
    } else if (/بسبب|لأن/u.test(line) && line.length <= 240) {
      const parts = line.split(/بسبب|لأن/u);
      if (parts[0]?.trim().length >= 8 && parts[1]?.trim().length >= 5) {
        pushUnique({
          category: 'بم تفسر',
          prompt: `بم تفسر: ${parts[0].trim()}؟`,
          answer: `بسبب ${parts[1].trim()}`,
        });
      }
    }
  }

  return items;
}

/**
 * Builds a clean matching continuation page from pasted text and appends it onto
 * an existing PosterDeckBlueprint without disturbing or regenerating previous pages.
 */
export function buildContinuationPosterPage(
  extraText: string,
  blueprint: PosterDeckBlueprint,
  customHeading?: string
): PosterPage {
  const lines = extraText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const nextPageNumber = (blueprint.pages?.length || 0) + 1;
  const pageTitle = customHeading?.trim() || `صفحة تكملة — إضافة رقم ${nextPageNumber}`;

  const sections: PosterSection[] = [];
  let currentTitle = 'معلومات وتفاصيل مضافة';
  let buffer: Array<{ label?: string; text: string; highlight?: boolean }> = [];

  const flush = () => {
    if (buffer.length === 0) return;
    sections.push({
      id: `sec_ext_${Date.now()}_${sections.length}`,
      title: currentTitle,
      colorTheme: sections.length % 2 === 0 ? 'navy' : 'emerald',
      illustrationKey: 'books',
      layoutVariant: 'scene_bullets',
      bullets: buffer,
    });
    buffer = [];
  };

  for (const line of lines) {
    if (/^#{1,3}\s+/.test(line) || (line.endsWith(':') && line.length <= 65)) {
      flush();
      currentTitle = line.replace(/^#+\s*/, '').replace(/:$/, '').trim();
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx > 2 && colonIdx < 42 && !line.startsWith('http')) {
      buffer.push({
        label: line.slice(0, colonIdx).trim(),
        text: line.slice(colonIdx + 1).trim(),
        highlight: true,
      });
    } else {
      buffer.push({ text: line.replace(/^[-•*]\s*/, '') });
    }
    if (buffer.length >= 10) {
      flush();
      currentTitle = `${pageTitle} (تابع)`;
    }
  }
  flush();

  return {
    id: `page_ext_${Date.now()}`,
    pageNumber: nextPageNumber,
    layoutType: 'infographic_split',
    ribbonTitle: blueprint.title,
    heroTitle: pageTitle,
    lessonBadge: `إضافة وتكملة (ص ${nextPageNumber})`,
    lessonSubtitle: `${blueprint.subject} • ${blueprint.grade}`,
    gradeBadge: blueprint.grade,
    termBadge: blueprint.term,
    subjectTag: blueprint.subject,
    stampText: 'محتوى مُستكمَل ✓',
    sections,
    footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
    totalBookletPagesLabel: `${nextPageNumber} صفحة`,
  };
}

/**
 * Builds an appendix PosterPage containing essay/recall questions & answers.
 */
export function buildEssayAppendixPosterPage(
  items: EssayAppendixItem[],
  blueprint: PosterDeckBlueprint
): PosterPage {
  const nextPageNumber = (blueprint.pages?.length || 0) + 1;
  return {
    id: `page_appendix_${Date.now()}`,
    pageNumber: nextPageNumber,
    layoutType: 'lesson_cards',
    ribbonTitle: blueprint.title,
    heroTitle: 'ملحق الأسئلة المقالية والتعليل والتريكات الشاملة',
    lessonBadge: `بنك الأسئلة المقالية (${items.length} سؤال)`,
    lessonSubtitle: `${blueprint.subject} • ${blueprint.grade}`,
    gradeBadge: blueprint.grade,
    termBadge: blueprint.term,
    subjectTag: blueprint.subject,
    stampText: 'إجابات نموذجية كاملة ✓',
    sections: [
      {
        id: `sec_essay_appendix_${Date.now()}`,
        title: 'أهم أسئلة (عرّف · بم تفسر · ما النتائج · قارن · تريكات)',
        colorTheme: 'crimson',
        illustrationKey: 'exam_quill',
        layoutVariant: 'questions_list',
        questions: items.map((it, idx) => ({
          num: idx + 1,
          prompt: `[${it.category}] ${it.prompt}`,
          answer: it.answer,
          questionType: it.category,
        })),
      },
    ],
    footerWish: 'مع تمنياتي لكم بالنجاح والتفوق',
    totalBookletPagesLabel: `${nextPageNumber} صفحة`,
  };
}

/**
 * Exports a REAL editable Microsoft Word (.docx) document containing EVERY page, section,
 * table, flow step, highlight, trick, essay appendix, and optional exam + answer key.
 * Fully RTL Arabic styled in Royal Navy & Gold.
 */
export async function exportLessonPackDocx(opts: {
  title: string;
  subject: string;
  grade: string;
  teacherName: string;
  phone?: string;
  rawText: string;
  blueprint?: PosterDeckBlueprint;
  essayAppendix?: EssayAppendixItem[];
  examQuestions?: QuestionItem[];
  studentPracticeMode?: boolean;
  pocketRevisionMode?: boolean;
}): Promise<void> {
  const rtlP = (
    text: string,
    cfg?: {
      bold?: boolean;
      size?: number;
      color?: string;
      heading?: (typeof HeadingLevel)[keyof typeof HeadingLevel];
      align?: (typeof AlignmentType)[keyof typeof AlignmentType];
      spaceAfter?: number;
      spaceBefore?: number;
      shadingFill?: string;
    }
  ) =>
    new Paragraph({
      bidirectional: true,
      alignment: cfg?.align || AlignmentType.RIGHT,
      heading: cfg?.heading,
      spacing: {
        before: cfg?.spaceBefore ?? 60,
        after: cfg?.spaceAfter ?? 100,
      },
      shading: cfg?.shadingFill
        ? { type: ShadingType.CLEAR, color: 'auto', fill: cfg.shadingFill }
        : undefined,
      children: [
        new TextRun({
          text,
          bold: cfg?.bold,
          size: cfg?.size ?? 22,
          color: cfg?.color || '0F172A',
          font: FONT_NAME,
          rightToLeft: true,
        }),
      ],
    });

  const children: Array<Paragraph | Table> = [];

  // Executive Cover Header
  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: NAVY_HEX },
              margins: { top: 260, bottom: 260, left: 260, right: 260 },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 12, color: GOLD_HEX },
                bottom: { style: BorderStyle.SINGLE, size: 12, color: GOLD_HEX },
                left: { style: BorderStyle.SINGLE, size: 12, color: GOLD_HEX },
                right: { style: BorderStyle.SINGLE, size: 12, color: GOLD_HEX },
              },
              children: [
                rtlP(opts.teacherName || 'MR. Ahmed Aboo', {
                  bold: true,
                  size: 28,
                  color: 'FDE68A',
                  align: AlignmentType.CENTER,
                  spaceAfter: 80,
                }),
                rtlP(opts.title, {
                  bold: true,
                  size: 36,
                  color: 'FFFFFF',
                  align: AlignmentType.CENTER,
                  spaceAfter: 100,
                }),
                rtlP(
                  `${opts.subject}  •  ${opts.grade}${opts.phone ? `  •  ${opts.phone}` : ''}${
                    opts.pocketRevisionMode
                      ? '  •  مراجعة ليلة الامتحان المركّزة'
                      : opts.studentPracticeMode
                      ? '  •  نسخة الطالب (مفرّغة للتدريب)'
                      : '  •  النسخة الكاملة الشاملة'
                  }`,
                  {
                    bold: true,
                    size: 20,
                    color: 'E2E8F0',
                    align: AlignmentType.CENTER,
                    spaceAfter: 0,
                  }
                ),
              ],
            }),
          ],
        }),
      ],
    })
  );
  children.push(rtlP('', { spaceAfter: 120 }));

  const pages = opts.blueprint?.pages || [];
  if (pages.length > 0) {
    // Full Table of Contents
    children.push(
      rtlP('فهرس محتويات المذكرة الكاملة', {
        bold: true,
        size: 26,
        color: NAVY_HEX,
        heading: HeadingLevel.HEADING_2,
        shadingFill: LIGHT_GOLD_HEX,
      })
    );
    pages.forEach((p, idx) => {
      children.push(
        rtlP(`${idx + 1}. ${p.heroTitle || p.ribbonTitle}${p.lessonBadge ? ` — ${p.lessonBadge}` : ''}`, {
          size: 21,
          color: SLATE_HEX,
          spaceAfter: 40,
        })
      );
    });

    // Every single page & section without any truncation
    pages.forEach((page, pIdx) => {
      if (page.layoutType === 'cover' && pIdx === 0) return;
      children.push(new Paragraph({ children: [new PageBreak()] }));
      children.push(
        rtlP(
          `صفحة ${page.pageNumber} — ${page.heroTitle || page.ribbonTitle}`,
          {
            bold: true,
            size: 28,
            color: 'FFFFFF',
            shadingFill: NAVY_HEX,
            spaceAfter: 140,
            spaceBefore: 40,
          }
        )
      );

      for (const sec of page.sections || []) {
        if (opts.pocketRevisionMode) {
          // Ultra-focused revision: keep key labeled points/highlights/tables compact
          const keyBullets = (sec.bullets || []).filter((b) => b.highlight || b.label);
          if (keyBullets.length > 0) {
            children.push(
              rtlP(`■ ${sec.title}`, {
                bold: true,
                size: 22,
                color: NAVY_HEX,
                shadingFill: LIGHT_GOLD_HEX,
                spaceBefore: 80,
                spaceAfter: 50,
              })
            );
            for (const b of keyBullets) {
              children.push(
                rtlP(`• ${b.label ? `${b.label}: ${b.text}` : b.text}`, {
                  size: 20,
                  spaceAfter: 40,
                })
              );
            }
          }
          continue;
        }
        children.push(
          rtlP(`■ ${sec.title}`, {
            bold: true,
            size: 24,
            color: NAVY_HEX,
            shadingFill: LIGHT_GOLD_HEX,
            spaceBefore: 120,
            spaceAfter: 80,
          })
        );

        // Bullets
        for (const b of sec.bullets || []) {
          const bodyText = opts.studentPracticeMode && b.label
            ? `${b.label}: .............................................`
            : b.label
            ? `${b.label}: ${b.text}`
            : b.text;
          children.push(rtlP(`• ${bodyText}`, { size: 21, spaceAfter: 60 }));
        }

        // Comparison columns
        if (sec.comparisonColumns && sec.comparisonColumns.length > 0) {
          const cols = sec.comparisonColumns;
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: cols.map(
                    (c) =>
                      new TableCell({
                        shading: { type: ShadingType.CLEAR, color: 'auto', fill: NAVY_HEX },
                        margins: { top: 80, bottom: 80, left: 100, right: 100 },
                        children: [
                          rtlP(c.title, {
                            bold: true,
                            size: 20,
                            color: 'FDE68A',
                            align: AlignmentType.CENTER,
                            spaceAfter: 0,
                          }),
                        ],
                      })
                  ),
                }),
                new TableRow({
                  children: cols.map(
                    (c) =>
                      new TableCell({
                        margins: { top: 80, bottom: 80, left: 100, right: 100 },
                        children: c.bullets.map((b) =>
                          rtlP(
                            opts.studentPracticeMode ? '• ............................' : `• ${b}`,
                            { size: 19, spaceAfter: 40 }
                          )
                        ),
                      })
                  ),
                }),
              ],
            })
          );
          children.push(rtlP('', { spaceAfter: 80 }));
        }

        // Table Data
        if (sec.tableData && sec.tableData.rows.length > 0) {
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: sec.tableData.headers.map(
                    (h) =>
                      new TableCell({
                        shading: { type: ShadingType.CLEAR, color: 'auto', fill: NAVY_HEX },
                        margins: { top: 80, bottom: 80, left: 80, right: 80 },
                        children: [
                          rtlP(h, {
                            bold: true,
                            size: 20,
                            color: 'FDE68A',
                            align: AlignmentType.CENTER,
                            spaceAfter: 0,
                          }),
                        ],
                      })
                  ),
                }),
                ...sec.tableData.rows.map(
                  (row) =>
                    new TableRow({
                      children: row.map(
                        (cell, cIdx) =>
                          new TableCell({
                            margins: { top: 60, bottom: 60, left: 80, right: 80 },
                            children: [
                              rtlP(
                                opts.studentPracticeMode && cIdx > 0
                                  ? '..................'
                                  : cell,
                                { size: 19, spaceAfter: 0 }
                              ),
                            ],
                          })
                      ),
                    })
                ),
              ],
            })
          );
          children.push(rtlP('', { spaceAfter: 80 }));
        }

        // Sequence Flow Steps
        for (const step of sec.flowSteps || []) {
          children.push(
            rtlP(
              `(${step.stepNumber}) ${step.title}: ${
                opts.studentPracticeMode ? '..........................' : step.detail
              }`,
              { size: 21, spaceAfter: 60 }
            )
          );
        }

        // Questions inside section
        for (const q of sec.questions || []) {
          children.push(rtlP(`س${q.num}: ${q.prompt}`, { bold: true, size: 21, spaceAfter: 40 }));
          if (q.options && q.options.length > 0) {
            children.push(rtlP(`   ( ${q.options.join('  /  ')} )`, { size: 20, color: SLATE_HEX, spaceAfter: 40 }));
          }
          if (q.answer) {
            children.push(
              rtlP(
                opts.studentPracticeMode
                  ? '   الإجابة: ........................................................'
                  : `   الإجابة: ${q.answer}`,
                { size: 20, color: EMERALD_HEX, spaceAfter: 70 }
              )
            );
          }
        }
      }

      if (page.highlights?.length) {
        children.push(
          rtlP(`★ ${page.highlightsTitle || 'أهم النقاط للحفظ'}`, {
            bold: true,
            size: 22,
            color: NAVY_HEX,
            shadingFill: LIGHT_GOLD_HEX,
            spaceBefore: 100,
          })
        );
        page.highlights.forEach((h) => {
          children.push(rtlP(`✓ ${opts.studentPracticeMode ? '............................' : h}`, { size: 20, spaceAfter: 40 }));
        });
      }

      if (page.tricks?.length) {
        children.push(
          rtlP(`⚡ ${page.tricksTitle || 'تريكات وأسئلة امتحانات هامة'}`, {
            bold: true,
            size: 22,
            color: '7F1D1D',
            spaceBefore: 100,
          })
        );
        page.tricks.forEach((tr) => {
          children.push(rtlP(`• ${tr.q}`, { bold: true, size: 20, spaceAfter: 20 }));
          children.push(
            rtlP(
              opts.studentPracticeMode
                ? '  ج: ...............................................'
                : `  ج: ${tr.a}`,
              { size: 20, color: EMERALD_HEX, spaceAfter: 50 }
            )
          );
        });
      }
    });
  } else {
    // Fallback: include 100% of raw pasted text neatly formatted
    opts.rawText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => children.push(rtlP(line, { size: 22, spaceAfter: 80 })));
  }

  // Essay & Recall Appendix
  if (opts.essayAppendix && opts.essayAppendix.length > 0) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(
      rtlP(`ملحق الأسئلة المقالية والتعليل والتريكات (${opts.essayAppendix.length} سؤالاً)`, {
        bold: true,
        size: 26,
        color: 'FFFFFF',
        shadingFill: NAVY_HEX,
        spaceAfter: 140,
      })
    );
    opts.essayAppendix.forEach((it, idx) => {
      children.push(rtlP(`${idx + 1}. [${it.category}] ${it.prompt}`, { bold: true, size: 21, spaceAfter: 30 }));
      children.push(
        rtlP(
          opts.studentPracticeMode
            ? '   الإجابة: ................................................................'
            : `   الإجابة النموذجية: ${it.answer}`,
          { size: 20, color: EMERALD_HEX, spaceAfter: 80 }
        )
      );
    });
  }

  // Generated Exam + Model Answer Key
  if (opts.examQuestions && opts.examQuestions.length > 0) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(
      rtlP(`امتحان تقييمي شامل — ${opts.title} (${opts.examQuestions.length} سؤال)`, {
        bold: true,
        size: 26,
        color: 'FFFFFF',
        shadingFill: NAVY_HEX,
        spaceAfter: 140,
      })
    );
    opts.examQuestions.forEach((q, idx) => {
      children.push(
        rtlP(`س${idx + 1} (${q.points} د) [${q.type}]: ${q.prompt}`, {
          bold: true,
          size: 21,
          spaceAfter: 40,
        })
      );
      if (q.options?.length) {
        children.push(
          rtlP(`   ${q.options.map((o, i) => `${['أ', 'ب', 'ج', 'د'][i] || i + 1}) ${o}`).join('   |   ')}`, {
            size: 20,
            color: SLATE_HEX,
            spaceAfter: 50,
          })
        );
      } else {
        children.push(rtlP('   ...................................................................', { size: 20, color: SLATE_HEX, spaceAfter: 50 }));
      }
    });

    if (!opts.studentPracticeMode) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
      children.push(
        rtlP('نموذج الإجابة المعتمد للامتحان', {
          bold: true,
          size: 26,
          color: 'FFFFFF',
          shadingFill: EMERALD_HEX,
          spaceAfter: 140,
        })
      );
      opts.examQuestions.forEach((q, idx) => {
        children.push(
          rtlP(
            `س${idx + 1}: ${q.correctAnswer || '—'}${q.explanation ? ` — ${q.explanation}` : ''}`,
            { size: 21, color: EMERALD_HEX, spaceAfter: 60 }
          )
        );
      });
    }
  }

  const doc = new Document({
    creator: opts.teacherName || 'MR. Ahmed Aboo',
    title: opts.title,
    sections: [
      {
        properties: {
          page: {
            margin: { top: 850, right: 850, bottom: 850, left: 850 },
          },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeBase = (opts.title || 'lesson_pack').replace(/[^\w\u0600-\u06FF-]+/g, '_');
  const suffix = opts.pocketRevisionMode
    ? '_مراجعة_ليلة_الامتحان'
    : opts.studentPracticeMode
    ? '_نسخة_الطالب'
    : '_كاملة_قابلة_للتعديل';
  a.href = url;
  a.download = `${safeBase}${suffix}.docx`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports a REAL native PowerPoint (.pptx) deck (16:9 widescreen, Royal Navy & Gold)
 * with every lesson page, section, comparison, highlight, trick, essay appendix, and exam slide.
 */
export async function exportLessonPackPptx(opts: {
  title: string;
  subject: string;
  grade: string;
  teacherName: string;
  phone?: string;
  blueprint?: PosterDeckBlueprint;
  essayAppendix?: EssayAppendixItem[];
  examQuestions?: QuestionItem[];
}): Promise<number> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = opts.teacherName || 'MR. Ahmed Aboo';
  pptx.title = opts.title;

  let slideCount = 0;

  // Slide 1: Executive Cover
  const cover = pptx.addSlide();
  cover.background = { color: NAVY_HEX };
  cover.addShape(pptx.ShapeType.rect, {
    x: 0.35,
    y: 0.35,
    w: 9.3,
    h: 4.92,
    line: { color: GOLD_HEX, width: 2 },
    fill: { color: NAVY_HEX },
  });
  cover.addText(opts.teacherName || 'MR. Ahmed Aboo', {
    x: 0.8,
    y: 1.0,
    w: 8.4,
    h: 0.5,
    align: 'center',
    fontSize: 20,
    bold: true,
    color: 'FDE68A',
    fontFace: FONT_NAME,
    rtlMode: true,
  });
  cover.addText(opts.title, {
    x: 0.8,
    y: 1.85,
    w: 8.4,
    h: 1.4,
    align: 'center',
    fontSize: 32,
    bold: true,
    color: 'FFFFFF',
    fontFace: FONT_NAME,
    rtlMode: true,
  });
  cover.addText(
    `${opts.subject}  •  ${opts.grade}${opts.phone ? `  •  ${opts.phone}` : ''}`,
    {
      x: 0.8,
      y: 3.65,
      w: 8.4,
      h: 0.5,
      align: 'center',
      fontSize: 16,
      color: 'CBD5E1',
      fontFace: FONT_NAME,
      rtlMode: true,
    }
  );
  slideCount++;

  const addContentSlide = (headerTitle: string, badge: string, lines: string[], accentHex = GOLD_HEX) => {
    const chunkSize = 8;
    const chunks: string[][] = [];
    for (let i = 0; i < lines.length; i += chunkSize) {
      chunks.push(lines.slice(i, i + chunkSize));
    }
    if (chunks.length === 0) chunks.push(['']);

    chunks.forEach((chunk, cIdx) => {
      const s = pptx.addSlide();
      s.background = { color: 'FFFFFF' };
      // Top Navy Header Bar
      s.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 10, h: 0.95, fill: { color: NAVY_HEX } });
      s.addShape(pptx.ShapeType.rect, { x: 0, y: 0.95, w: 10, h: 0.06, fill: { color: accentHex } });
      s.addText(cIdx > 0 ? `${headerTitle} (تابع ${cIdx + 1})` : headerTitle, {
        x: 0.4,
        y: 0.16,
        w: 7.5,
        h: 0.62,
        align: 'right',
        fontSize: 20,
        bold: true,
        color: 'FFFFFF',
        fontFace: FONT_NAME,
        rtlMode: true,
      });
      s.addText(badge, {
        x: 8.0,
        y: 0.25,
        w: 1.7,
        h: 0.45,
        align: 'center',
        fontSize: 10,
        bold: true,
        color: 'FDE68A',
        fontFace: FONT_NAME,
        rtlMode: true,
      });

      const bodyText = chunk.filter(Boolean).map((l) => `• ${l}`).join('\n');
      s.addText(bodyText, {
        x: 0.55,
        y: 1.2,
        w: 8.9,
        h: 3.9,
        align: 'right',
        valign: 'top',
        fontSize: 15,
        color: '0F172A',
        fontFace: FONT_NAME,
        lineSpacingMultiple: 1.35,
        rtlMode: true,
      });

      s.addText(`${opts.teacherName || 'MR. Ahmed Aboo'}  •  ${opts.subject}`, {
        x: 0.4,
        y: 5.2,
        w: 9.2,
        h: 0.3,
        align: 'center',
        fontSize: 9,
        color: '64748B',
        fontFace: FONT_NAME,
        rtlMode: true,
      });
      slideCount++;
    });
  };

  // Every page & section from blueprint — ZERO truncation
  for (const page of opts.blueprint?.pages || []) {
    if (page.layoutType === 'cover') continue;
    for (const sec of page.sections || []) {
      const lines: string[] = [];
      for (const b of sec.bullets || []) {
        lines.push(b.label ? `${b.label}: ${b.text}` : b.text);
      }
      for (const col of sec.comparisonColumns || []) {
        lines.push(`[${col.title}] ${col.bullets.join(' — ')}`);
      }
      if (sec.tableData?.rows?.length) {
        lines.push(sec.tableData.headers.join(' | '));
        sec.tableData.rows.forEach((r) => lines.push(r.join(' | ')));
      }
      for (const st of sec.flowSteps || []) {
        lines.push(`${st.stepNumber}) ${st.title}: ${st.detail}`);
      }
      for (const q of sec.questions || []) {
        lines.push(`س${q.num}: ${q.prompt}${q.answer ? ` ← ${q.answer}` : ''}`);
      }
      if (lines.length > 0) {
        addContentSlide(sec.title || page.heroTitle, `صفحة ${page.pageNumber}`, lines);
      }
    }

    if (page.highlights?.length) {
      addContentSlide(
        page.highlightsTitle || 'أهم النقاط للحفظ',
        `خلاصة ص ${page.pageNumber}`,
        page.highlights,
        EMERALD_HEX
      );
    }

    if (page.tricks?.length) {
      addContentSlide(
        page.tricksTitle || 'تريكات وأسئلة امتحانات',
        `امتحان ص ${page.pageNumber}`,
        page.tricks.map((tr) => `${tr.q} ← ${tr.a}`),
        'B91C1C'
      );
    }
  }

  if (opts.essayAppendix?.length) {
    addContentSlide(
      'أسئلة مقالية وتعليل شاملة',
      `ملحق (${opts.essayAppendix.length} س)`,
      opts.essayAppendix.map((it) => `[${it.category}] ${it.prompt} — ج: ${it.answer}`),
      'B91C1C'
    );
  }

  if (opts.examQuestions?.length) {
    addContentSlide(
      'اختبار سريع للمراجعة في الحصة',
      `${opts.examQuestions.length} سؤال`,
      opts.examQuestions.map(
        (q, i) => `س${i + 1}: ${q.prompt}${q.options?.length ? ` (${q.options.join(' / ')})` : ''}`
      ),
      GOLD_HEX
    );
    addContentSlide(
      'نموذج الإجابة المعتمد',
      'إجابات',
      opts.examQuestions.map((q, i) => `س${i + 1}: ${q.correctAnswer || '—'}`),
      EMERALD_HEX
    );
  }

  const safeBase = (opts.title || 'lesson_slides').replace(/[^\w\u0600-\u06FF-]+/g, '_');
  await pptx.writeFile({ fileName: `${safeBase}_عرض_تقديمي.pptx` });
  return slideCount;
}

/**
 * Splits a full lesson blueprint into chapter-by-chapter audio tracks so speech synthesis
 * plays the entire lesson smoothly without cutting off halfway.
 */
export function buildAudioChapters(
  blueprint?: PosterDeckBlueprint,
  fallbackText?: string
): AudioChapter[] {
  const chapters: AudioChapter[] = [];
  if (blueprint?.pages?.length) {
    blueprint.pages.forEach((p, idx) => {
      if (p.layoutType === 'cover') return;
      const parts: string[] = [p.heroTitle || p.ribbonTitle];
      for (const sec of p.sections || []) {
        parts.push(sec.title);
        for (const b of sec.bullets || []) {
          parts.push(b.label ? `${b.label}: ${b.text}` : b.text);
        }
        for (const col of sec.comparisonColumns || []) {
          parts.push(`${col.title}. ${col.bullets.join('. ')}`);
        }
        for (const st of sec.flowSteps || []) {
          parts.push(`${st.title}: ${st.detail}`);
        }
      }
      if (p.highlights?.length) {
        parts.push(`أهم النقاط للحفظ: ${p.highlights.join('. ')}`);
      }
      const spoken = parts.filter(Boolean).join('. ');
      if (spoken.trim().length > 10) {
        chapters.push({
          index: chapters.length + 1,
          title: p.heroTitle || `الجزء ${idx + 1}`,
          spokenText: spoken,
        });
      }
    });
  }
  if (chapters.length === 0 && fallbackText?.trim()) {
    const paragraphs = fallbackText
      .split(/\n{2,}/)
      .map((s) => s.trim())
      .filter((s) => s.length > 10);
    paragraphs.forEach((p, idx) => {
      chapters.push({
        index: idx + 1,
        title: `الفقرة ${idx + 1}`,
        spokenText: p,
      });
    });
  }
  return chapters;
}

export function buildWhatsappShareMessage(opts: {
  title: string;
  subject: string;
  grade: string;
  teacherName: string;
  pagesCount: number | null;
  flashcardsCount: number;
  examQuestionsCount: number;
  unit?: string;
  lesson?: string;
}): string {
  const lines = [
    `📚 *${opts.title}*`,
    `🎓 ${opts.subject} — ${opts.grade}`,
    opts.unit || opts.lesson ? `📌 ${[opts.unit, opts.lesson].filter(Boolean).join(' / ')}` : '',
    `👨‍🏫 إعداد: ${opts.teacherName || 'MR. Ahmed Aboo'}`,
    '',
    'تم تجهيز الحزمة التعليمية الكاملة على المنصة:',
    opts.pagesCount ? `✅ مذكرة مصوّرة وPDF كاملة (${opts.pagesCount} صفحة بدون اختصار)` : '',
    opts.flashcardsCount > 0 ? `✅ ${opts.flashcardsCount} بطاقة مراجعة سريعة` : '',
    opts.examQuestionsCount > 0 ? `✅ اختبار تقييمي كامل (${opts.examQuestionsCount} سؤال + نموذج إجابة)` : '',
    '',
    'بالتوفيق والنجاح الدائم 🌟',
  ];
  return lines.filter((l, i, arr) => l !== '' || (i > 0 && arr[i - 1] !== '')).join('\n').trim();
}

/**
 * Exports printable cut-out flashcards (8 cards per A4 page with dashed cut lines)
 * using offscreen HTML -> PNG -> jsPDF so Arabic RTL shaping renders crisply with zero garbling.
 */
export async function exportPrintableFlashcardsPdf(opts: {
  title: string;
  subject: string;
  grade: string;
  teacherName: string;
  cards: Array<{ front: string; back?: string }>;
}): Promise<number> {
  const cleanCards = opts.cards.filter((c) => c.front.trim().length > 0);
  if (cleanCards.length === 0) {
    throw new Error('no_cards');
  }

  const CARDS_PER_PAGE = 8; // 2 cols x 4 rows per A4 sheet
  const totalSheets = Math.ceil(cleanCards.length / CARDS_PER_PAGE);

  if (typeof document !== 'undefined' && 'fonts' in document) {
    await (document as unknown as { fonts: { ready: Promise<unknown> } }).fonts.ready.catch(() => {});
  }

  const stage = document.createElement('div');
  stage.style.position = 'fixed';
  stage.style.left = '-99999px';
  stage.style.top = '0';
  stage.style.zIndex = '-1';
  stage.style.pointerEvents = 'none';
  document.body.appendChild(stage);

  try {
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();

    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    for (let sIdx = 0; sIdx < totalSheets; sIdx++) {
      const slice = cleanCards.slice(sIdx * CARDS_PER_PAGE, (sIdx + 1) * CARDS_PER_PAGE);
      const sheet = document.createElement('div');
      sheet.dir = 'rtl';
      sheet.style.width = '794px';
      sheet.style.minHeight = '1123px';
      sheet.style.background = '#ffffff';
      sheet.style.padding = '22px';
      sheet.style.boxSizing = 'border-box';
      sheet.style.fontFamily = "'Cairo', 'IBM Plex Sans Arabic', sans-serif";
      sheet.style.color = '#0f172a';
      sheet.style.display = 'flex';
      sheet.style.flexDirection = 'column';
      sheet.style.gap = '12px';

      const cardsHtml = slice
        .map((card, cIdx) => {
          const num = sIdx * CARDS_PER_PAGE + cIdx + 1;
          return `
            <div style="
              border: 2px dashed #C89B3C;
              border-radius: 14px;
              background: #FFFDF7;
              display: flex;
              flex-direction: column;
              overflow: hidden;
              height: 232px;
              box-sizing: border-box;
            ">
              <div style="
                background: #0A192F;
                color: #FDE68A;
                padding: 7px 12px;
                display: flex;
                justify-content: space-between;
                align-items: center;
                font-size: 12px;
                font-weight: 800;
              ">
                <span>بطاقة #${num}</span>
                <span style="color: #E2E8F0; font-size: 10px;">${escapeHtml(opts.subject)}</span>
              </div>
              <div style="
                flex: 1;
                padding: 12px;
                display: flex;
                flex-direction: column;
                justify-content: center;
                gap: 8px;
                font-size: 13px;
                line-height: 1.55;
                font-weight: 700;
                text-align: right;
              ">
                <div>${escapeHtml(card.front)}</div>
                ${
                  card.back
                    ? `<div style="border-top: 1px solid #E2E8F0; padding-top: 6px; color: #065F46; font-size: 11.5px;">ج: ${escapeHtml(card.back)}</div>`
                    : ''
                }
              </div>
            </div>
          `;
        })
        .join('');

      sheet.innerHTML = `
        <div style="
          background: #0A192F;
          color: #FFFFFF;
          border-bottom: 3px solid #C89B3C;
          border-radius: 12px;
          padding: 10px 16px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        ">
          <div>
            <div style="font-size: 16px; font-weight: 900; color: #FDE68A;">✂ بطاقات مراجعة قابلة للقصّ والطباعة</div>
            <div style="font-size: 12px; color: #E2E8F0;">${escapeHtml(opts.title)} — ${escapeHtml(opts.grade)}</div>
          </div>
          <div style="font-size: 11px; color: #FDE68A; font-weight: 800; text-align: left;">
            <div>${escapeHtml(opts.teacherName || 'MR. Ahmed Aboo')}</div>
            <div>ورقة ${sIdx + 1} من ${totalSheets}</div>
          </div>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px; flex: 1;">
          ${cardsHtml}
        </div>
        <div style="text-align: center; font-size: 10px; color: #64748B; padding-top: 4px;">
          قصّ البطاقات على الخط المتقطع الذهبي • إجمالي ${cleanCards.length} بطاقة
        </div>
      `;

      stage.innerHTML = '';
      stage.appendChild(sheet);
      await new Promise((r) => window.setTimeout(r, 80));

      const dataUrl = await toPng(sheet, {
        pixelRatio: 1.8,
        cacheBust: true,
        width: 794,
        backgroundColor: '#ffffff',
      });

      if (sIdx > 0) pdf.addPage();
      pdf.addImage(dataUrl, 'PNG', 0, 0, pageW, pageH, undefined, 'FAST');
    }

    const safeBase = (opts.title || 'flashcards').replace(/[^\w\u0600-\u06FF-]+/g, '_');
    pdf.save(`${safeBase}_بطاقات_للقص.pdf`);
    return totalSheets;
  } finally {
    document.body.removeChild(stage);
  }
}
