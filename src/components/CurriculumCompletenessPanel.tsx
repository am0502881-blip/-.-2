import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  CheckCircle2,
  GitCompare,
  Layers,
  Sparkles,
} from 'lucide-react';
import { buildCurriculumKey, computeNotebookCompleteness } from '../services/platformService';
import type { CurriculumEntry } from '../types/curriculum';
import type { LibraryItem } from '../types';
import type { CurriculumNotebook } from '../types/productionCenter';

interface CurriculumCompletenessPanelProps {
  academicYear: string;
  educationSystem: string;
  stage: string;
  grade: string;
  subject: string;
  curriculumEntries: CurriculumEntry[];
  libraryItems: LibraryItem[];
  curriculumNotebooks: CurriculumNotebook[];
  onOpenProductionCenter?: () => void;
}

export const CurriculumCompletenessPanel: React.FC<CurriculumCompletenessPanelProps> = ({
  academicYear,
  educationSystem,
  stage,
  grade,
  subject,
  curriculumEntries,
  libraryItems,
  curriculumNotebooks,
  onOpenProductionCenter,
}) => {
  const cKey = buildCurriculumKey({
    academicYear,
    educationSystem,
    stage,
    grade,
    term: 'الترم الأول',
    subject,
  });
  const notebook = useMemo(
    () => curriculumNotebooks.find((n) => n.curriculumKey === cKey) || null,
    [curriculumNotebooks, cKey]
  );

  const { pct, report } = useMemo(
    () =>
      computeNotebookCompleteness({
        notebook,
        track: { academicYear, educationSystem, stage, grade, subject },
        curriculumEntries,
        libraryItems,
      }),
    [academicYear, educationSystem, stage, grade, subject, curriculumEntries, libraryItems, notebook]
  );

  return (
    <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-4 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-display font-bold flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-[#C89B3C]" />
            <span>خريطة تغطية واكتمال المنهج ({grade} — {subject})</span>
          </h3>
          <p className="text-[11px] text-slate-500">
            تحقق حقيقي من تغطية كل الدروس المعتمدة داخل المذكرة الرئيسية بدون تضليل أو تقريب تلقائي إلى 100%.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1 rounded-xl text-xs font-extrabold tabular-nums ${
              report.verifiedComplete
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            التغطية الفعلية: {pct}% ({report.coveredLessons} / {report.totalApprovedLessons} درس معتمد)
          </span>
          {onOpenProductionCenter && (
            <button
              type="button"
              onClick={onOpenProductionCenter}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-3 py-1.5 text-xs font-bold"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{notebook ? 'تحديث المذكرة الرئيسية' : 'بناء المذكرة الرئيسية'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full transition-all ${
            report.verifiedComplete ? 'bg-emerald-600' : 'bg-[#C89B3C]'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {report.verifiedComplete ? (
        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>تم التحقق من اكتمال تغطية جميع الدروس المعتمدة في المذكرة الرئيسية المستمرة (100% موثق).</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {report.missingLessons.length > 0 && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 space-y-1">
              <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>دروس غير مكتملة أو تحتاج تحديث المذكرة ({report.missingLessons.length}):</span>
              </p>
              <ul className="space-y-0.5 text-[11px] text-amber-800 dark:text-amber-300 max-h-24 overflow-y-auto">
                {report.missingLessons.map((m) => (
                  <li key={m.id}>
                    • {m.unit} — {m.lesson}: {m.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(report.unprocessedLibraryItems.length > 0 ||
            report.duplicateWarnings.length > 0 ||
            report.conflictWarnings.length > 0) && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-[11px]">
              <p className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>ملاحظات الربط والمصادر:</span>
              </p>
              {report.unprocessedLibraryItems.slice(0, 4).map((u) => (
                <p key={u.id} className="text-slate-600 dark:text-slate-400">
                  • ملف غير مربوط بالمنهج: {u.title}
                </p>
              ))}
              {report.duplicateWarnings.map((d, i) => (
                <p key={i} className="text-orange-700 dark:text-orange-300">
                  • {d}
                </p>
              ))}
              {report.conflictWarnings.map((c, i) => (
                <p key={i} className="text-rose-700 dark:text-rose-300">
                  • {c}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const CurriculumVersionDiffViewer: React.FC<{ entry: CurriculumEntry }> = ({ entry }) => {
  const [compareVersionNum, setCompareVersionNum] = useState<number>(
    entry.versions?.[0]?.versionNumber || entry.activeVersionNumber
  );

  const selectedSnap = useMemo(
    () => (entry.versions || []).find((v) => v.versionNumber === compareVersionNum) || null,
    [entry.versions, compareVersionNum]
  );

  if (!entry.versions || entry.versions.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 p-3 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold flex items-center gap-1.5 text-[#0A192F] dark:text-[#D4AF37]">
          <GitCompare className="w-3.5 h-3.5" />
          <span>مقارنة الإصدار النشط (v{entry.activeVersionNumber}) مع إصدار سابق</span>
        </span>
        <select
          value={compareVersionNum}
          onChange={(e) => setCompareVersionNum(Number(e.target.value))}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold"
        >
          {entry.versions.map((v) => (
            <option key={v.versionNumber} value={v.versionNumber}>
              الإصدار v{v.versionNumber} ({v.createdAt.slice(0, 10)})
            </option>
          ))}
        </select>
      </div>

      {selectedSnap && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 space-y-1">
            <span className="font-bold text-slate-500 block">
              المقارنة: الإصدار v{selectedSnap.versionNumber}
            </span>
            <p className="font-semibold">{selectedSnap.summary}</p>
            <p className="text-slate-500 max-h-28 overflow-y-auto whitespace-pre-wrap">
              {selectedSnap.extractedText.slice(0, 700)}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-300 bg-emerald-50/30 dark:bg-emerald-950/20 p-2.5 space-y-1">
            <span className="font-bold text-emerald-700 dark:text-emerald-300 block">
              النسخة المعتمدة الحالية v{entry.activeVersionNumber}
            </span>
            <p className="font-semibold">{entry.summary}</p>
            <p className="text-slate-600 dark:text-slate-300 max-h-28 overflow-y-auto whitespace-pre-wrap">
              {entry.extractedText.slice(0, 700)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
