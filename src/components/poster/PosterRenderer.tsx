import React from 'react';
import { ArrowDown, ArrowLeft, Check, CheckCircle2, Crown, MessageCircle, Phone, Star } from 'lucide-react';
import {
  POSTER_THEMES,
  type PosterDeckBlueprint,
  type PosterEdition,
  type PosterPage,
  type PosterPageSize,
  type PosterSection,
  type PosterSectionColor,
  type PublishedPosterDeck,
} from '../../types/poster';
import {
  CapAndBooksIllustration,
  GlobeIllustration,
  LandmarksSkylineSvg,
  LaurelPageBadge,
  TopicSceneSvg,
} from './PosterArtwork';
import { QrCodeSvg } from '../QrCodeSvg';

export function getPosterCanvasDimensions(pageSize?: PosterPageSize): {
  width: number;
  minHeight: number;
  isLandscape: boolean;
} {
  if (pageSize === 'wide_slide') {
    return { width: 1080, minHeight: 760, isLandscape: true };
  }
  return { width: 820, minHeight: 1150, isLandscape: false };
}

interface PosterRendererProps {
  blueprint: PosterDeckBlueprint;
  page: PosterPage;
  showAnswersInline?: boolean;
  edition?: PosterEdition;
  showQrCode?: boolean;
  qrTargetUrl?: string;
  totalPagesCount?: number;
  includeIllustrations?: boolean;
  pageSize?: PosterPageSize;
  continuousMode?: boolean;
  forwardRef?: React.Ref<HTMLDivElement>;
}

const SECTION_PILL_CLASSES: Record<PosterSectionColor, string> = {
  navy: 'bg-gradient-to-b from-[#163C7A] to-[#081C3A] text-[#FDE68A] border-[#D4AF37]',
  crimson: 'bg-gradient-to-b from-[#DC2626] to-[#991B1B] text-white border-[#FDE68A]',
  emerald: 'bg-gradient-to-b from-[#15803D] to-[#064E3B] text-white border-[#FDE68A]',
  amber: 'bg-gradient-to-b from-[#F59E0B] to-[#B45309] text-[#081C3A] border-[#FEF08A]',
  purple: 'bg-gradient-to-b from-[#7E22CE] to-[#4C1D95] text-white border-[#FDE68A]',
  sky: 'bg-gradient-to-b from-[#0284C7] to-[#075985] text-white border-[#BAE6FD]',
};

const MINI_CARD_TOP_CLASSES: Record<number, string> = {
  0: 'bg-gradient-to-b from-[#F59E0B] to-[#D97706] text-[#081C3A]',
  1: 'bg-gradient-to-b from-[#DC2626] to-[#991B1B] text-white',
  2: 'bg-gradient-to-b from-[#16A34A] to-[#166534] text-white',
  3: 'bg-gradient-to-b from-[#0284C7] to-[#075985] text-white',
};

const ARABIC_OPT_LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ'];

function cleanOptionPrefix(opt: string): string {
  return opt.replace(/^\s*(?:\(?[أابجدهـa-dA-D]\)?\s*[\)\.\-:]\s*)/, '').trim();
}

function maskForPractice(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '..............................';
  const withParensMasked = trimmed.replace(/\(([^()]{3,40})\)/g, '( ................ )');
  if (withParensMasked !== trimmed) return withParensMasked;
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 2 && colonIdx < trimmed.length - 4) {
    return `${trimmed.slice(0, colonIdx + 1)} ..............................`;
  }
  const words = trimmed.split(/\s+/);
  if (words.length >= 6) {
    return `${words.slice(0, Math.ceil(words.length / 2)).join(' ')} ..............................`;
  }
  return trimmed;
}

function transformSectionForEdition(sec: PosterSection, activeEdition: PosterEdition): PosterSection {
  if (activeEdition === 'full') return sec;
  if (activeEdition === 'student_practice') {
    return {
      ...sec,
      bullets: sec.bullets?.map((b) => ({
        ...b,
        text: b.label ? '........................................' : maskForPractice(b.text),
      })),
      comparisonColumns: sec.comparisonColumns?.map((c) => ({
        ...c,
        bullets: c.bullets.map((cb) => maskForPractice(cb)),
      })),
      questions: sec.questions?.map((q) => ({
        ...q,
        answer: undefined,
      })),
    };
  }
  // pocket_revision: concise high-yield bullets & questions
  const prioritizedBullets = sec.bullets
    ? [...sec.bullets].sort((a, b) => Number(Boolean(b.highlight)) - Number(a.highlight)).slice(0, 3)
    : undefined;
  return {
    ...sec,
    bullets: prioritizedBullets,
    comparisonColumns: sec.comparisonColumns?.map((c) => ({
      ...c,
      bullets: c.bullets.slice(0, 2),
    })),
    questions: sec.questions?.slice(0, 3),
    tableData: sec.tableData
      ? {
          ...sec.tableData,
          rows: sec.tableData.rows.slice(0, 4),
        }
      : undefined,
    flowSteps: sec.flowSteps?.slice(0, 4),
  };
}

const ParchmentGradeScroll: React.FC<{ grade: string; term: string }> = ({ grade, term }) => (
  <div className="relative w-36 shrink-0 select-none">
    {/* Top scroll curl */}
    <div className="h-3 mx-1 rounded-full bg-gradient-to-r from-[#B45309] via-[#FDE68A] to-[#B45309] border border-[#92400E] shadow-sm" />
    {/* Scroll body */}
    <div className="mx-2 px-2 py-2 bg-gradient-to-b from-[#FEF3C7] via-[#FDE68A] to-[#F59E0B]/85 border-x-2 border-[#B45309] text-center shadow-md">
      <p className="font-display font-black text-[12px] leading-tight text-[#081C3A]">{grade}</p>
      <div className="my-1 h-[1.5px] bg-[#B45309]/40" />
      <p className="font-display font-bold text-[10.5px] leading-tight text-[#7F1D1D]">{term}</p>
    </div>
    {/* Bottom scroll curl */}
    <div className="h-3 mx-1 rounded-full bg-gradient-to-r from-[#B45309] via-[#FDE68A] to-[#B45309] border border-[#92400E] shadow-sm" />
  </div>
);

const PosterContactFooter: React.FC<{
  blueprint: PosterDeckBlueprint;
  pageNumber: number;
  totalPagesCount?: number;
  subLabel?: string;
  primaryNavy: string;
  qrValue?: string;
}> = ({ blueprint, pageNumber, totalPagesCount, subLabel, primaryNavy, qrValue }) => (
  <div
    className="relative mt-auto pt-2 px-5 pb-3 flex items-center justify-between gap-3 border-t-[3px] border-[#D4AF37]"
    style={{ backgroundColor: primaryNavy }}
  >
    {/* Right side in RTL: Laurel Badge + Teacher Brand */}
    <div className="flex items-center gap-2.5">
      <LaurelPageBadge
        pageNumber={pageNumber}
        subLabel={subLabel || (totalPagesCount ? `من ${totalPagesCount}` : undefined)}
      />
      <div className="text-right">
        <p className="font-display font-extrabold text-[15px] tracking-wide text-[#FDE68A] leading-tight">
          {blueprint.teacherName}
        </p>
        <p className="text-[11px] font-bold text-sky-100 flex items-center gap-1">
          <Star className="w-3 h-3 fill-[#FBBF24] text-[#FBBF24]" />
          <span>معكم دائماً نحو القمة</span>
        </p>
      </div>
    </div>

    {/* Left side in RTL: Contact numbers + Optional QR */}
    <div className="flex items-center gap-2.5">
      <div className="flex items-center gap-2.5 text-white font-display font-extrabold text-[14px] tabular-nums" dir="ltr">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-[#D4AF37]/60 px-3 py-1">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#16A34A] text-white">
            <MessageCircle className="w-3.5 h-3.5" />
          </span>
          <span className="text-[#FEF08A]">{blueprint.phonePrimary}</span>
        </div>
        {blueprint.phoneSecondary && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-[#D4AF37]/60 px-3 py-1">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#0284C7] text-white">
              <Phone className="w-3.5 h-3.5" />
            </span>
            <span className="text-white">{blueprint.phoneSecondary}</span>
          </div>
        )}
      </div>
      {qrValue && (
        <div className="rounded-xl bg-white p-1 border-2 border-[#D4AF37] shadow-sm shrink-0">
          <QrCodeSvg value={qrValue} size={46} className="border-0 p-0" />
        </div>
      )}
    </div>
  </div>
);

const SectionBlockCard: React.FC<{
  section: PosterSection;
  showAnswersInline?: boolean;
  compact?: boolean;
  showIllustrations?: boolean;
  primaryNavy?: string;
}> = ({
  section,
  showAnswersInline = false,
  compact = false,
  showIllustrations = true,
  primaryNavy = '#081C3A',
}) => {
  const pillClass = SECTION_PILL_CLASSES[section.colorTheme] || SECTION_PILL_CLASSES.navy;

  if (
    section.layoutVariant === 'comparison_table' &&
    section.tableData &&
    section.tableData.headers.length > 0 &&
    section.tableData.rows.length > 0
  ) {
    const { headers, rows, caption } = section.tableData;
    return (
      <div className="rounded-2xl border-2 border-[#D4AF37] bg-white/95 shadow-md overflow-hidden">
        <div className="px-3 py-2 flex items-center justify-between gap-2 bg-gradient-to-r from-[#EFF6FF] via-[#FFFBEB] to-[#EFF6FF] border-b border-[#D4AF37]/50">
          <div className={`inline-flex items-center gap-1.5 rounded-full border-2 px-4 py-0.5 shadow-sm font-display font-black text-[13px] ${pillClass}`}>
            <Star className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{section.title}</span>
          </div>
          {caption && (
            <span className="text-[10.5px] font-bold text-[#7F1D1D] bg-amber-100/80 border border-[#D4AF37]/50 rounded-full px-2.5 py-0.5">
              {caption}
            </span>
          )}
        </div>
        <div className="p-2.5">
          <table className="w-full border-collapse text-right rounded-xl overflow-hidden border border-[#D4AF37]/60">
            <thead>
              <tr style={{ backgroundColor: primaryNavy }}>
                {headers.map((h, hIdx) => (
                  <th
                    key={hIdx}
                    className="px-2.5 py-1.5 font-display font-black text-[12px] text-[#FDE68A] border-l border-[#D4AF37]/40 last:border-l-0"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIdx) => (
                <tr
                  key={rIdx}
                  className={rIdx % 2 === 0 ? 'bg-white' : 'bg-[#F0F9FF]/75'}
                >
                  {headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-2.5 py-1.5 text-[11.2px] leading-snug border-t border-l border-[#CBD5E1] last:border-l-0 ${
                        cIdx === 0 ? 'font-display font-extrabold text-[#081C3A] bg-amber-50/50' : 'font-semibold text-slate-900'
                      }`}
                    >
                      {row[cIdx] || '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section.layoutVariant === 'sequence_flow' && (section.flowSteps?.length || 0) > 0) {
    const steps = section.flowSteps || [];
    const useGridFlow = steps.length >= 3 && steps.length <= 4;
    return (
      <div className="rounded-2xl border-2 border-[#D4AF37] bg-white/95 shadow-md overflow-hidden">
        <div className="px-3 py-2 flex items-center justify-between gap-2 bg-gradient-to-r from-[#EFF6FF] via-[#FFFBEB] to-[#EFF6FF] border-b border-[#D4AF37]/50">
          <div className={`inline-flex items-center gap-1.5 rounded-full border-2 px-4 py-0.5 shadow-sm font-display font-black text-[13px] ${pillClass}`}>
            <Star className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{section.title}</span>
          </div>
          <span className="text-[10.5px] font-bold text-[#081C3A] bg-sky-100 border border-sky-300 rounded-full px-2.5 py-0.5 tabular-nums">
            {steps.length} مراحل متسلسلة
          </span>
        </div>
        <div className="p-2.5">
          {useGridFlow ? (
            <div className="flex items-stretch gap-1.5">
              {steps.map((st, sIdx) => (
                <React.Fragment key={sIdx}>
                  <div className="flex-1 rounded-xl border border-[#93C5FD] bg-gradient-to-b from-[#F0F9FF] to-white p-2 flex flex-col gap-1 shadow-sm">
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className="w-5 h-5 rounded-full text-[#FDE68A] font-display font-black text-[11px] flex items-center justify-center shrink-0 tabular-nums border border-[#D4AF37]"
                        style={{ backgroundColor: primaryNavy }}
                      >
                        {st.stepNumber || sIdx + 1}
                      </span>
                      {st.badge && (
                        <span className="text-[9.5px] font-bold bg-amber-100 text-[#7F1D1D] rounded-full px-1.5 py-0.5 truncate">
                          {st.badge}
                        </span>
                      )}
                    </div>
                    <p className="font-display font-black text-[11.8px] text-[#081C3A] leading-snug">
                      {st.title}
                    </p>
                    <p className="text-[10.8px] leading-snug text-slate-800 font-semibold">
                      {st.detail}
                    </p>
                  </div>
                  {sIdx < steps.length - 1 && (
                    <div className="flex items-center justify-center text-[#B91C1C] shrink-0">
                      <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              {steps.map((st, sIdx) => (
                <div key={sIdx} className="space-y-1">
                  <div className="rounded-xl border border-[#93C5FD] bg-gradient-to-l from-[#F0F9FF] to-white px-3 py-1.5 flex items-start gap-2.5 shadow-sm">
                    <span
                      className="mt-0.5 w-6 h-6 rounded-full text-[#FDE68A] font-display font-black text-[11.5px] flex items-center justify-center shrink-0 tabular-nums border border-[#D4AF37]"
                      style={{ backgroundColor: primaryNavy }}
                    >
                      {st.stepNumber || sIdx + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display font-black text-[12px] text-[#081C3A]">
                          {st.title}
                        </span>
                        {st.badge && (
                          <span className="text-[10px] font-bold bg-amber-100 text-[#7F1D1D] rounded-full px-2 py-0.5">
                            {st.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[11.2px] leading-snug text-slate-800 font-semibold mt-0.5">
                        {st.detail}
                      </p>
                    </div>
                  </div>
                  {sIdx < steps.length - 1 && (
                    <div className="flex justify-center text-[#B91C1C]">
                      <ArrowDown className="w-3.5 h-3.5 stroke-[2.5]" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section.layoutVariant === 'split_columns' && (section.comparisonColumns?.length || 0) > 0) {
    const cols = section.comparisonColumns || [];
    return (
      <div className="rounded-2xl border-2 border-[#D4AF37] bg-white/92 shadow-md overflow-hidden">
        <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 bg-gradient-to-r from-[#EFF6FF] via-[#FFFBEB] to-[#EFF6FF] border-b border-[#D4AF37]/50">
          <div className={`inline-flex items-center gap-1.5 rounded-full border-2 px-4 py-1 shadow-sm font-display font-black text-[13px] ${pillClass}`}>
            <Star className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{section.title}</span>
          </div>
          {showIllustrations && section.illustrationKey && (
            <div className="w-20 h-11 rounded-lg overflow-hidden border border-[#D4AF37]/70 shadow-sm shrink-0">
              <TopicSceneSvg scene={section.illustrationKey} />
            </div>
          )}
        </div>
        <div
          className={`p-2.5 grid gap-2.5 ${
            cols.length >= 3 ? 'grid-cols-3' : cols.length === 2 ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {cols.map((col, idx) => (
            <div
              key={`${section.id}_col_${idx}`}
              className="rounded-xl border border-[#93C5FD] bg-gradient-to-b from-[#F0F9FF] to-[#FFFFFF] p-2.5 shadow-sm"
            >
              <div className="mb-1.5 rounded-lg bg-gradient-to-b from-[#0F2E5C] to-[#081C3A] text-[#FDE68A] px-2.5 py-1 text-center font-display font-extrabold text-[12.5px] border border-[#D4AF37]/80">
                {col.title}
                {col.subtitle && (
                  <span className="block text-[10px] font-semibold text-sky-200">{col.subtitle}</span>
                )}
              </div>
              <ul className="space-y-1 text-[11.5px] leading-snug text-slate-900 font-semibold">
                {col.bullets.map((b, bIdx) => (
                  <li key={bIdx} className="flex items-start gap-1.5">
                    <span className="mt-1 w-2 h-2 rotate-45 bg-[#B91C1C] shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section.layoutVariant === 'four_mini_cards' && (section.comparisonColumns?.length || 0) > 0) {
    const cards = section.comparisonColumns || [];
    return (
      <div className="rounded-2xl border-2 border-[#D4AF37] bg-white/92 shadow-md p-2.5 space-y-2">
        <div className="flex items-center justify-center">
          <div className={`inline-flex items-center gap-1.5 rounded-full border-2 px-5 py-1 shadow-sm font-display font-black text-[13px] ${pillClass}`}>
            <Star className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{section.title}</span>
          </div>
        </div>
        <div className={`grid gap-2 ${cards.length >= 4 ? 'grid-cols-4' : cards.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {cards.map((card, cIdx) => (
            <div
              key={`${section.id}_mini_${cIdx}`}
              className="rounded-xl border border-[#D4AF37]/80 bg-[#FFFDF5] overflow-hidden flex flex-col shadow-sm"
            >
              <div className={`py-1 px-2 text-center font-display font-black text-[12px] ${MINI_CARD_TOP_CLASSES[cIdx % 4]}`}>
                {card.title}
              </div>
              <ul className="p-2 space-y-1 text-[10.8px] leading-snug text-slate-900 font-semibold flex-1">
                {card.bullets.map((b, bIdx) => (
                  <li key={bIdx} className="flex items-start gap-1">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#B91C1C] shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              {showIllustrations && (
                <div className="h-14 border-t border-[#D4AF37]/40 overflow-hidden">
                  <TopicSceneSvg
                    scene={
                      cIdx === 0
                        ? 'mountains'
                        : cIdx === 1
                        ? 'plateau'
                        : cIdx === 2
                        ? 'river'
                        : section.illustrationKey || 'water'
                    }
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section.layoutVariant === 'questions_list' && (section.questions?.length || 0) > 0) {
    const questions = section.questions || [];
    return (
      <div className="rounded-2xl border-2 border-[#D4AF37] bg-white/95 shadow-md overflow-hidden">
        <div className="px-4 py-1.5 bg-gradient-to-r from-[#EFF6FF] via-[#FFFBEB] to-[#EFF6FF] border-b border-[#D4AF37]/50 flex items-center justify-between gap-2">
          <div className={`inline-flex items-center gap-1.5 rounded-full border-2 px-4 py-0.5 shadow-sm font-display font-black text-[13px] ${pillClass}`}>
            <Star className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{section.title}</span>
          </div>
          <span className="text-[11px] font-display font-bold text-[#081C3A] bg-[#FEF3C7] border border-[#D4AF37] rounded-full px-2.5 py-0.5 tabular-nums">
            {questions.length} أسئلة
          </span>
        </div>

        <div className="p-3 space-y-2">
          {questions.map((q, qIdx) => {
            const opts = Array.isArray(q.options) ? q.options : [];
            return (
              <div
                key={`${section.id}_q_${qIdx}`}
                className="rounded-xl border border-slate-200 bg-gradient-to-r from-[#F8FAFC] to-[#FFFDF7] px-3 py-2 shadow-[0_1px_2px_rgba(8,28,58,0.06)]"
              >
                <div className="flex items-start gap-2">
                  <span className="w-6 h-6 rounded-full bg-gradient-to-b from-[#DC2626] to-[#991B1B] text-white border border-[#FDE68A] font-display font-black text-[12px] flex items-center justify-center shrink-0 tabular-nums shadow-sm">
                    {q.num}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-display font-bold text-[12.5px] leading-snug text-[#081C3A]">
                      {q.prompt}
                    </p>
                    {opts.length > 0 && (
                      <div className={`mt-1.5 grid gap-1.5 ${opts.length <= 2 ? 'grid-cols-2' : 'grid-cols-2'}`}>
                        {opts.map((opt, oIdx) => {
                          const letter = ARABIC_OPT_LETTERS[oIdx] || String(oIdx + 1);
                          const cleaned = cleanOptionPrefix(opt);
                          const isCorrect =
                            showAnswersInline &&
                            q.answer &&
                            (opt.trim() === q.answer.trim() || cleaned === cleanOptionPrefix(q.answer));
                          return (
                            <div
                              key={oIdx}
                              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                                isCorrect
                                  ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold'
                                  : 'bg-white border-sky-200/80 text-slate-800'
                              }`}
                            >
                              <span className="w-4 h-4 rounded-full bg-[#081C3A] text-[#FDE68A] text-[9.5px] font-black flex items-center justify-center shrink-0">
                                {letter}
                              </span>
                              <span className="truncate">{cleaned || opt}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {(showAnswersInline || opts.length === 0) && q.answer && (opts.length === 0 || showAnswersInline) && (
                      <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-300 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>الإجابة: {q.answer}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Default: scene_bullets (vivid illustration panel + clean bullets)
  const bullets = section.bullets || [];
  return (
    <div className="rounded-2xl border-2 border-[#D4AF37] bg-white/94 shadow-md overflow-hidden">
      <div className="flex items-stretch gap-3 p-2.5">
        {showIllustrations && section.illustrationKey && (
          <div
            className={`${
              compact ? 'w-28 h-24' : 'w-32 h-28'
            } rounded-xl overflow-hidden border-2 border-[#D4AF37]/80 shadow-sm shrink-0 bg-sky-50`}
          >
            <TopicSceneSvg scene={section.illustrationKey} />
          </div>
        )}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <div className="mb-1.5 flex items-center gap-2">
            <div className={`inline-flex items-center gap-1.5 rounded-full border-2 px-4 py-0.5 shadow-sm font-display font-black text-[12.5px] ${pillClass}`}>
              <Star className="w-3 h-3 fill-current shrink-0" />
              <span>{section.title}</span>
            </div>
            {section.subBanner && (
              <span className="text-[11px] font-bold text-[#7F1D1D] bg-amber-100 rounded-full px-2 py-0.5">
                {section.subBanner}
              </span>
            )}
          </div>
          <ul className="space-y-1 text-[11.5px] leading-snug text-slate-900 font-semibold">
            {bullets.map((b, bIdx) => (
              <li key={bIdx} className="flex items-start gap-1.5">
                <span
                  className={`mt-1 w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 text-[9px] text-white ${
                    b.highlight ? 'bg-[#16A34A]' : 'bg-[#B91C1C]'
                  }`}
                >
                  {b.highlight ? '✓' : '●'}
                </span>
                <span>
                  {b.label && <strong className="text-[#081C3A] ml-1">{b.label}:</strong>}
                  {b.text}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export const PosterRenderer: React.FC<PosterRendererProps> = ({
  blueprint,
  page,
  showAnswersInline = false,
  edition,
  showQrCode,
  qrTargetUrl,
  totalPagesCount,
  includeIllustrations,
  pageSize,
  continuousMode = false,
  forwardRef,
}) => {
  const theme = POSTER_THEMES.find((t) => t.id === blueprint.themeId) || POSTER_THEMES[0];
  const activeEdition: PosterEdition = edition || blueprint.edition || 'full';
  const qrEnabled = showQrCode ?? blueprint.showQrCode ?? false;
  const resolvedQrUrl = qrTargetUrl || blueprint.qrTargetUrl || 'https://mr-ahmed-aboo.edu';
  const resolvedTotalPages = totalPagesCount || blueprint.pages?.length || 1;
  const effectiveShowAnswers = activeEdition === 'student_practice' ? false : showAnswersInline;
  const showIllus = includeIllustrations ?? blueprint.includeIllustrations ?? true;
  const effectivePageSize: PosterPageSize = pageSize || blueprint.pageSize || 'a4_portrait';
  const dims = getPosterCanvasDimensions(effectivePageSize);

  // Shared Sky Sunburst Backdrop Style
  const bgStyle: React.CSSProperties = {
    background: `radial-gradient(circle at 50% 24%, #FFFFFF 0%, ${theme.skyTop} 46%, ${theme.skyBottom} 100%)`,
    width: `${dims.width}px`,
    minHeight: continuousMode ? 'auto' : `${dims.minHeight}px`,
  };

  if (page.layoutType === 'cover') {
    const indexSection = page.sections.find((s) => s.layoutVariant === 'index_list') || page.sections[0];
    const extraSections = page.sections.filter((s) => s.id !== indexSection?.id);
    const indexRows =
      indexSection?.bullets && indexSection.bullets.length > 0
        ? indexSection.bullets
        : (indexSection?.comparisonColumns || []).map((c, idx) => ({
            label: `المحور ${idx + 1}`,
            text: c.title,
          }));

    return (
      <div
        ref={forwardRef}
        dir="rtl"
        style={bgStyle}
        className="relative overflow-hidden flex flex-col justify-between shadow-2xl border-[4px] border-[#D4AF37] select-none font-sans text-slate-900"
      >
        {/* Top Ornamental Header */}
        <div className="relative px-5 pt-4 pb-1 flex items-start justify-between gap-2">
          <div className="pt-1 shrink-0">
            <GlobeIllustration className="w-28 h-28 drop-shadow-md" />
          </div>

          <div className="flex-1 flex flex-col items-center text-center pt-1">
            <Crown className="w-7 h-7 text-[#F59E0B] fill-[#FDE68A] -mb-2 z-10 drop-shadow" />
            <div
              className="px-8 py-2 rounded-[26px] border-[3px] border-[#D4AF37] shadow-lg"
              style={{
                background: `linear-gradient(180deg, ${theme.secondaryNavy} 0%, ${theme.primaryNavy} 100%)`,
              }}
            >
              <p className="font-display font-black text-[24px] tracking-wide text-white leading-none">
                {blueprint.teacherName}
              </p>
            </div>
            <div className="-mt-2 px-6 py-0.5 rounded-full bg-gradient-to-r from-[#D97706] via-[#FDE68A] to-[#D97706] border border-[#92400E] shadow-md flex items-center gap-2">
              <Star className="w-3 h-3 fill-[#081C3A] text-[#081C3A]" />
              <span className="font-display font-black text-[12.5px] text-[#081C3A]">
                {blueprint.teacherSubtitle || blueprint.subject}
              </span>
              <Star className="w-3 h-3 fill-[#081C3A] text-[#081C3A]" />
            </div>
          </div>

          <div className="pt-1 shrink-0">
            <CapAndBooksIllustration className="w-28 h-28 drop-shadow-md" />
          </div>
        </div>

        {/* Hero Ribbons Stack */}
        <div className="px-6 flex flex-col items-center text-center -mt-2">
          <div
            className="w-full max-w-[640px] py-2.5 px-8 rounded-[30px] border-[3px] border-[#D4AF37] shadow-xl"
            style={{
              background: `linear-gradient(180deg, ${theme.secondaryNavy} 0%, ${theme.primaryNavy} 100%)`,
            }}
          >
            <h1 className="font-display font-black text-[34px] leading-tight text-[#FDE68A] drop-shadow">
              {page.ribbonTitle}
            </h1>
          </div>
          <div
            className="-mt-2.5 px-9 py-1.5 rounded-full border-2 border-[#FEF08A] shadow-lg"
            style={{
              background: `linear-gradient(180deg, #DC2626 0%, ${theme.crimson} 100%)`,
            }}
          >
            <p className="font-display font-black text-[19px] text-white">{page.heroTitle}</p>
          </div>
          {page.lessonSubtitle && (
            <div className="mt-2 px-7 py-1 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FEF08A] to-[#F59E0B] border-2 border-[#B45309] shadow-md flex items-center gap-2">
              <Star className="w-4 h-4 fill-[#B45309] text-[#B45309]" />
              <span className="font-display font-black text-[14px] text-[#081C3A]">
                {page.lessonSubtitle}
              </span>
              <Star className="w-4 h-4 fill-[#B45309] text-[#B45309]" />
            </div>
          )}
        </div>

        {/* Cover Two-Column Content */}
        <div className="px-6 py-4 grid grid-cols-12 gap-4 items-stretch z-10">
          {/* Right Column in RTL (5 cols): Parchment + Brand + Contact */}
          <div className="col-span-5 flex flex-col gap-3">
            <div className="rounded-2xl border-2 border-[#D4AF37] bg-gradient-to-b from-[#FEF3C7] via-[#FDE68A] to-[#F59E0B]/80 p-3.5 text-center shadow-lg">
              <p className="font-display font-black text-[15px] text-[#081C3A]">لجميع طلاب</p>
              <p className="font-display font-black text-[20px] text-[#B91C1C] leading-tight mt-0.5">
                {page.gradeBadge}
              </p>
              <div className="my-2 inline-block px-4 py-0.5 rounded-full bg-[#081C3A] text-[#FDE68A] font-display font-bold text-[11px] border border-[#D4AF37]">
                بإشراف {blueprint.teacherName}
              </div>
              <p className="text-[12px] font-display font-bold text-[#081C3A]">{page.termBadge}</p>
              <div className="mt-2 rounded-xl bg-white/80 border border-[#B45309]/40 py-1 px-2 text-[11px] font-display font-black text-[#081C3A]">
                {blueprint.subject} · {blueprint.stage}
              </div>
            </div>

            {/* Contact Box */}
            <div className="rounded-2xl border-2 border-[#D4AF37] bg-white/95 shadow-lg overflow-hidden flex-1 flex flex-col justify-between">
              <div
                className="py-1.5 text-center font-display font-black text-[14px] text-[#FDE68A] border-b border-[#D4AF37]"
                style={{ backgroundColor: theme.primaryNavy }}
              >
                للتواصل والاستفسار
              </div>
              <div className="p-3 space-y-2 text-center" dir="ltr">
                <div className="flex items-center justify-center gap-2 font-display font-black text-[18px] text-[#081C3A] tabular-nums">
                  <span className="w-7 h-7 rounded-full bg-[#16A34A] text-white flex items-center justify-center">
                    <MessageCircle className="w-4 h-4" />
                  </span>
                  <span>{blueprint.phonePrimary}</span>
                </div>
                {blueprint.phoneSecondary && (
                  <div className="flex items-center justify-center gap-2 font-display font-black text-[18px] text-[#081C3A] tabular-nums">
                    <span className="w-7 h-7 rounded-full bg-[#0284C7] text-white flex items-center justify-center">
                      <Phone className="w-4 h-4" />
                    </span>
                    <span>{blueprint.phoneSecondary}</span>
                  </div>
                )}
                {qrEnabled && (
                  <div className="pt-1 flex flex-col items-center gap-1" dir="rtl">
                    <QrCodeSvg value={resolvedQrUrl} size={64} />
                    <span className="text-[10px] font-display font-bold text-slate-600">
                      امسح للدخول السريع للملخص والاختبار
                    </span>
                  </div>
                )}
              </div>
              <div className="bg-amber-50 border-t border-[#D4AF37]/50 py-1.5 text-center font-display font-black text-[13px] text-[#B91C1C]">
                معاً نحو التفوق والامتياز
              </div>
            </div>
          </div>

          {/* Left Column in RTL (7 cols): Index Card + Booklet Contents */}
          <div className="col-span-7 flex flex-col gap-3">
            {/* Unit / Lesson Index Card */}
            <div className="rounded-2xl border-2 border-[#D4AF37] bg-white/95 shadow-lg p-3 space-y-2">
              <div className="flex justify-center">
                <div
                  className="px-6 py-1 rounded-full border-2 border-[#D4AF37] text-[#FDE68A] font-display font-black text-[15px] flex items-center gap-2 shadow"
                  style={{ backgroundColor: theme.primaryNavy }}
                >
                  <Star className="w-3.5 h-3.5 fill-[#FBBF24] text-[#FBBF24]" />
                  <span>{indexSection?.title || 'فهرس المحتويات والدروس'}</span>
                  <Star className="w-3.5 h-3.5 fill-[#FBBF24] text-[#FBBF24]" />
                </div>
              </div>

              <div className={indexRows.length > 6 ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'}>
                {indexRows.map((row, rIdx) => (
                  <div
                    key={rIdx}
                    className="flex items-center gap-2 rounded-full border border-[#D4AF37]/80 bg-gradient-to-l from-[#FFFBEB] to-white p-1 shadow-sm min-w-0"
                  >
                    <span
                      className="px-2.5 py-0.5 rounded-full text-white font-display font-bold text-[10.5px] shrink-0 border border-[#D4AF37]/70"
                      style={{ backgroundColor: theme.primaryNavy }}
                    >
                      {row.label || `البند ${rIdx + 1}`}
                    </span>
                    <span className="font-display font-bold text-[11.5px] text-[#081C3A] truncate pl-1">
                      {row.text}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Contents / Highlights Card */}
            <div className="rounded-2xl border-2 border-[#D4AF37] bg-white/95 shadow-lg p-3 flex-1 flex flex-col justify-between">
              <div className="flex justify-center mb-1.5">
                <div
                  className="px-6 py-1 rounded-full border-2 border-[#D4AF37] text-[#FDE68A] font-display font-black text-[14px]"
                  style={{ backgroundColor: theme.primaryNavy }}
                >
                  {page.highlightsTitle || 'محتويات ومميزات المذكرة'}
                </div>
              </div>
              <ul className="space-y-1.5 text-[12px] font-display font-bold text-[#081C3A]">
                {(page.highlights && page.highlights.length > 0
                  ? page.highlights
                  : extraSections.flatMap((s) => (s.bullets || []).map((b) => b.text))
                ).map((h, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <Star className="w-4 h-4 fill-[#F59E0B] text-[#D97706] shrink-0" />
                      <span>{h}</span>
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Landmarks + Seal */}
        <div className="relative mt-auto">
          <div className="flex justify-center -mb-3 relative z-20">
            <div
              className="px-7 py-1 rounded-full border-2 border-[#D4AF37] text-[#FDE68A] font-display font-black text-[14px] flex items-center gap-2 shadow-lg"
              style={{ backgroundColor: theme.primaryNavy }}
            >
              <Star className="w-3.5 h-3.5 fill-[#FBBF24] text-[#FBBF24]" />
              <span>مذاكرة ذكية .. نجاح أكيد</span>
              <Star className="w-3.5 h-3.5 fill-[#FBBF24] text-[#FBBF24]" />
            </div>
          </div>

          <LandmarksSkylineSvg className="w-full h-36" />

          {/* Corner Booklet Page Count Seal */}
          <div className="absolute bottom-3 right-5 z-20 flex items-center gap-2">
            <LaurelPageBadge
              pageNumber={page.totalBookletPagesLabel?.replace(/[^\d]/g, '') || resolvedTotalPages}
              subLabel={
                activeEdition === 'student_practice'
                  ? 'نسخة الطالب'
                  : activeEdition === 'pocket_revision'
                  ? 'ليلة الامتحان'
                  : 'النسخة الكاملة'
              }
            />
          </div>

          {/* Bottom Navy & Gold Ribbon */}
          <div
            className="px-5 py-2 flex items-center justify-between text-white border-t-[3px] border-[#D4AF37]"
            style={{ backgroundColor: theme.primaryNavy }}
          >
            <div className="w-16" />
            <div className="px-5 py-1 rounded-full bg-gradient-to-r from-[#F59E0B] via-[#FEF08A] to-[#F59E0B] text-[#081C3A] font-display font-black text-[12px] border border-[#92400E]">
              {page.footerWish}
            </div>
            <div className="px-4 py-1 rounded-full bg-[#B91C1C] border border-[#FDE68A] font-display font-black text-[13px] text-white shadow">
              {blueprint.teacherName}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Shared Top Header for Infographic Split, Lesson Cards, Exam Sheet & Answer Key
  return (
    <div
      ref={forwardRef}
      dir="rtl"
      style={bgStyle}
      className={`relative overflow-hidden flex flex-col justify-start shadow-2xl select-none font-sans text-slate-900 ${
        continuousMode ? 'border-x-[4px] border-b-[2px] border-[#D4AF37]' : 'border-[4px] border-[#D4AF37]'
      }`}
    >
      {/* Top Header Strip */}
      <div className="px-5 pt-3 pb-2 flex items-start justify-between gap-3">
        {showIllus ? (
          <div className="shrink-0 -mt-1">
            <GlobeIllustration className="w-24 h-24 drop-shadow" />
          </div>
        ) : (
          <div className="w-6 shrink-0" />
        )}

        <div className="flex-1 flex flex-col items-center text-center">
          <div
            className="px-7 py-1.5 rounded-[22px] border-2 border-[#D4AF37] shadow-lg"
            style={{
              background: `linear-gradient(180deg, ${theme.secondaryNavy} 0%, ${theme.primaryNavy} 100%)`,
            }}
          >
            <p className="font-display font-black text-[22px] text-white leading-none">
              {blueprint.teacherName}
            </p>
          </div>
          <div className="-mt-1.5 px-5 py-0.5 rounded-full bg-gradient-to-r from-[#D97706] via-[#FDE68A] to-[#D97706] border border-[#92400E] shadow text-[11.5px] font-display font-black text-[#081C3A]">
            {blueprint.teacherSubtitle || blueprint.subject}
          </div>

          {/* Main Unit / Exam Arched Banner */}
          <div
            className="mt-2 w-full py-1.5 px-5 rounded-full border-2 border-[#D4AF37] shadow-md text-center"
            style={{
              background:
                page.layoutType === 'answer_key'
                  ? 'linear-gradient(180deg, #15803D 0%, #064E3B 100%)'
                  : `linear-gradient(180deg, ${theme.secondaryNavy} 0%, ${theme.primaryNavy} 100%)`,
            }}
          >
            <p className="font-display font-black text-[18px] text-[#FDE68A] leading-tight">
              {page.ribbonTitle}
            </p>
            {page.heroTitle && page.heroTitle !== page.ribbonTitle && (
              <p className="font-display font-bold text-[13px] text-white leading-snug">
                {page.heroTitle}
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0">
          <ParchmentGradeScroll grade={page.gradeBadge} term={page.termBadge} />
        </div>
      </div>

      {/* Lesson / Exam Subtitle Capsule */}
      {(page.lessonBadge || page.lessonSubtitle || activeEdition !== 'full') && (
        <div className="px-6 mb-2 flex flex-col items-center text-center gap-1">
          {activeEdition !== 'full' && (
            <div
              className={`px-4 py-0.5 rounded-full border text-[11px] font-display font-black shadow-sm ${
                activeEdition === 'student_practice'
                  ? 'bg-amber-100 border-[#B45309] text-[#78350F]'
                  : 'bg-purple-100 border-purple-700 text-purple-950'
              }`}
            >
              {activeEdition === 'student_practice'
                ? 'نسخة الطالب التدريبية — أكمل الفراغات والإجابات بنفسك'
                : 'نسخة ليلة الامتحان المركّزة — أهم الخلاصات'}
            </div>
          )}
          {page.lessonBadge && (
            <div
              className="z-10 px-6 py-0.5 rounded-full border-2 border-[#FEF08A] text-white font-display font-black text-[13.5px] shadow"
              style={{
                background:
                  page.layoutType === 'answer_key'
                    ? 'linear-gradient(180deg, #16A34A 0%, #166534 100%)'
                    : `linear-gradient(180deg, #DC2626 0%, ${theme.crimson} 100%)`,
              }}
            >
              {page.lessonBadge}
            </div>
          )}
          {page.lessonSubtitle && (
            <div className="-mt-2 pt-2.5 pb-1 px-8 rounded-full bg-gradient-to-r from-[#FEF08A] via-[#FDE68A] to-[#FEF08A] border border-[#D4AF37] text-[#081C3A] font-display font-extrabold text-[13px] shadow-sm">
              {page.lessonSubtitle}
            </div>
          )}
        </div>
      )}

      {/* Main Content Sections */}
      <div className={`px-5 py-1 flex-1 ${effectivePageSize === 'compact_a4' ? 'space-y-1.5' : 'space-y-2.5'}`}>
        {page.sections.map((rawSec) => {
          const sec = transformSectionForEdition(rawSec, activeEdition);
          return (
            <SectionBlockCard
              key={sec.id}
              section={sec}
              showAnswersInline={
                activeEdition === 'student_practice'
                  ? false
                  : effectiveShowAnswers || page.layoutType === 'answer_key'
              }
              compact={page.sections.length >= 4 || effectivePageSize === 'compact_a4'}
              showIllustrations={showIllus}
              primaryNavy={theme.primaryNavy}
            />
          );
        })}

        {/* Highlights Box (Green Checkmarks) */}
        {page.highlights && page.highlights.length > 0 && (
          <div className="rounded-2xl border-2 border-[#D4AF37] bg-gradient-to-b from-[#FFFBEB] to-[#FEF3C7] shadow-md p-2.5">
            <div className="flex justify-center -mt-4 mb-1.5">
              <div
                className="px-6 py-0.5 rounded-full border-2 border-[#FDE68A] text-white font-display font-black text-[13px] flex items-center gap-1.5 shadow"
                style={{ backgroundColor: theme.crimson }}
              >
                <Star className="w-3.5 h-3.5 fill-[#FBBF24] text-[#FBBF24]" />
                <span>{page.highlightsTitle || 'أهم النقاط للحفظ'}</span>
                <Star className="w-3.5 h-3.5 fill-[#FBBF24] text-[#FBBF24]" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11.5px] font-display font-bold text-[#081C3A]">
              {(activeEdition === 'pocket_revision' ? page.highlights.slice(0, 4) : page.highlights).map((pt, idx) => (
                <div key={idx} className="flex items-start gap-1.5">
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-[#16A34A] text-white flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                  <span>{activeEdition === 'student_practice' ? maskForPractice(pt) : pt}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Exam Tricks Box + Yellow Tilted Stamp */}
        {page.tricks && page.tricks.length > 0 && (
          <div className="rounded-2xl border-2 border-[#93C5FD] bg-gradient-to-r from-[#EFF6FF] to-[#FFFFFF] shadow-md p-2.5 flex items-center gap-3">
            <div className="flex-1 space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#7E22CE] to-[#4C1D95] border border-[#FDE68A] text-white px-4 py-0.5 font-display font-black text-[12.5px] shadow-sm">
                <span>{page.tricksTitle || 'تريكات وأسئلة امتحانات هامة'}</span>
              </div>
              <div className="space-y-1">
                {(activeEdition === 'pocket_revision' ? page.tricks.slice(0, 3) : page.tricks).map((tr, tIdx) => (
                  <div key={tIdx} className="flex items-start gap-2 text-[11.2px] leading-snug">
                    <span className="w-4.5 h-4.5 rounded-full bg-[#B91C1C] text-white font-display font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                      {tr.num || tIdx + 1}
                    </span>
                    <div>
                      <span className="font-display font-extrabold text-[#7F1D1D]">{tr.q} </span>
                      <span className="font-semibold text-slate-900">
                        {activeEdition === 'student_practice'
                          ? 'ج: ........................................'
                          : `ج: ${tr.a}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Tilted Sticky Revision Stamp */}
            <div className="w-32 shrink-0 -rotate-6 rounded-xl bg-gradient-to-b from-[#FEF08A] to-[#FACC15] border-[3px] border-[#DC2626] p-2 text-center shadow-lg">
              <p className="font-display font-black text-[13px] leading-tight text-[#B91C1C]">
                {page.stampText || 'مراجعة شاملة للامتحان'}
              </p>
              <div className="mt-1 inline-flex items-center justify-center w-6 h-6 rounded-full border-2 border-[#B91C1C] text-[#B91C1C]">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Golden Wish Scroll & Contact Footer anchored at bottom without stretching gaps */}
      <div className="mt-auto pt-2">
        <div className="px-6 py-2">
          <div className="mx-auto max-w-[540px] rounded-full bg-gradient-to-r from-[#D97706] via-[#FEF08A] to-[#D97706] border-2 border-[#B45309] py-1 px-6 text-center shadow-md">
            <p className="font-display font-black text-[16px] text-[#081C3A]">{page.footerWish}</p>
          </div>
        </div>

        <PosterContactFooter
          blueprint={blueprint}
          pageNumber={page.pageNumber}
          totalPagesCount={resolvedTotalPages}
          primaryNavy={theme.primaryNavy}
          qrValue={qrEnabled ? resolvedQrUrl : undefined}
        />
      </div>
    </div>
  );
};

interface UnifiedCurriculumPosterBoardProps {
  grade: string;
  subject: string;
  stage?: string;
  decks: PublishedPosterDeck[];
  edition?: PosterEdition;
  showAnswersInline?: boolean;
  showQrCode?: boolean;
  forwardRef?: (el: HTMLDivElement | null) => void;
}

export const UnifiedCurriculumPosterBoard: React.FC<UnifiedCurriculumPosterBoardProps> = ({
  grade,
  subject,
  stage,
  decks,
  edition = 'full',
  showAnswersInline = false,
  showQrCode = false,
  forwardRef,
}) => {
  const firstBp = decks[0]?.blueprint;
  const totalPages = decks.reduce((sum, d) => sum + (d.blueprint?.pages?.length || 0), 0);
  const theme = POSTER_THEMES.find((t) => t.id === firstBp?.themeId) || POSTER_THEMES[0];

  return (
    <div
      ref={forwardRef}
      dir="rtl"
      className="mx-auto w-[820px] rounded-2xl overflow-hidden border-[4px] border-[#D4AF37] shadow-2xl bg-white"
    >
      {/* Unified Curriculum Masthead */}
      <div
        className="px-6 py-5 text-center text-white border-b-[4px] border-[#D4AF37]"
        style={{ background: `linear-gradient(135deg, ${theme.primaryNavy} 0%, ${theme.secondaryNavy} 100%)` }}
      >
        <p className="font-display font-extrabold text-xs text-[#FDE68A] tracking-wide">
          {stage ? `${stage} · ` : ''}
          {grade} · {subject}
        </p>
        <h2 className="font-display font-black text-2xl text-white mt-1">
          الإنفوجرافيك المجمّع الكامل لمنهج {subject}
        </h2>
        <p className="text-xs text-slate-200 mt-1 tabular-nums">
          يضم {decks.length} {decks.length === 1 ? 'بوستر' : 'بوسترات مدمجة'} بإجمالي {totalPages} صفحة متصلة بدون فواصل فراغ · إعداد {firstBp?.teacherName || 'MR. Ahmed Aboo'}
        </p>
      </div>

      {/* Stacked Continuous Curriculum Sections */}
      {decks.map((deck, dIdx) => {
        const bp = deck.blueprint;
        const pages = bp?.pages || [];
        return (
          <div key={deck.id} className="w-full">
            <div className="bg-gradient-to-l from-[#0A192F] via-[#13294B] to-[#0A192F] border-y-2 border-[#D4AF37] px-5 py-2 flex items-center justify-between text-white">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2.5 py-0.5 rounded-md bg-[#C89B3C] text-[#0A192F] font-display font-black text-xs shrink-0 tabular-nums">
                  الجزء {dIdx + 1}
                </span>
                <span className="font-display font-bold text-sm text-[#FDE68A] truncate">
                  {deck.unit || deck.title}
                </span>
              </div>
              <span className="text-[11px] text-slate-300 shrink-0 tabular-nums">
                {pages.length} {pages.length === 1 ? 'صفحة' : 'صفحات'}
              </span>
            </div>

            {pages.map((pg, pIdx) => (
              <PosterRenderer
                key={`${deck.id}_${pg.id}_${pIdx}`}
                blueprint={bp}
                page={pg}
                edition={edition}
                showAnswersInline={showAnswersInline}
                showQrCode={showQrCode && dIdx === decks.length - 1 && pIdx === pages.length - 1}
                totalPagesCount={totalPages}
                continuousMode={true}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
};

