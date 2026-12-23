import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  Copy,
  MessageCircle,
  ShieldAlert,
  TrendingDown,
  Users,
} from 'lucide-react';
import {
  getEnabledFeaturesCount,
  PLATFORM_FEATURE_CATALOG,
  type AttendanceRecord,
  type ExamAttempt,
  type Payment,
  type PlatformSettings,
  type Student,
} from '../../types';
import type { NavSection } from '../DashboardView';
import { buildWhatsAppUrl, isValidWhatsAppPhone } from '../../lib/whatsapp';
import { copyTextSafely } from '../../lib/clipboard';

type RadarCategoryFilter = 'all' | 'grades' | 'absence' | 'payment';

interface SmartEarlyWarningRadarProps {
  students: Student[];
  attempts: ExamAttempt[];
  attendance: AttendanceRecord[];
  payments: Payment[];
  settings: PlatformSettings;
  isOwner?: boolean;
  onNavigate: (section: NavSection, subAction?: string) => void;
}

export const SmartEarlyWarningRadar: React.FC<SmartEarlyWarningRadarProps> = ({
  students,
  attempts,
  attendance,
  payments,
  settings,
  isOwner = false,
  onNavigate,
}) => {
  const [viewMode, setViewMode] = useState<'radar' | 'executive'>('radar');
  const [categoryFilter, setCategoryFilter] = useState<RadarCategoryFilter>('all');
  const [copiedSummary, setCopiedSummary] = useState(false);

  const currentMonthKey = new Date().toISOString().slice(0, 7);

  const atRiskStudents = useMemo(() => {
    const activeStudents = students.filter((s) => !s.isArchived);
    const list: Array<{
      student: Student;
      reasons: string[];
      categories: Set<Exclude<RadarCategoryFilter, 'all'>>;
      severity: number;
      latestPct?: number;
    }> = [];

    for (const s of activeStudents) {
      const reasons: string[] = [];
      const categories = new Set<Exclude<RadarCategoryFilter, 'all'>>();
      let severity = 0;

      const stuAttempts = attempts
        .filter((a) => a.studentId === s.id && a.status !== 'in_progress' && (a.maxScore || 0) > 0)
        .sort((a, b) => (b.submittedAt || b.startedAt).localeCompare(a.submittedAt || a.startedAt));

      let latestPct: number | undefined;
      if (stuAttempts.length >= 1) {
        const latest = stuAttempts[0];
        latestPct = Math.round(((latest.totalScore || 0) / (latest.maxScore || 1)) * 100);
        if (latestPct < 60) {
          reasons.push(`انخفاض الدرجة في آخر امتحان (${latestPct}%)`);
          categories.add('grades');
          severity += 2;
        }
        if (stuAttempts.length >= 2) {
          const prev = stuAttempts[1];
          const prevPct = Math.round(((prev.totalScore || 0) / (prev.maxScore || 1)) * 100);
          if (prevPct - latestPct >= 12) {
            reasons.push(`تراجع ${prevPct - latestPct}% مقارنة بالامتحان السابق`);
            categories.add('grades');
            severity += 2;
          }
        }
      }

      const absentCount = attendance.filter(
        (att) => att.studentId === s.id && att.status === 'absent'
      ).length;
      if (absentCount >= 2) {
        reasons.push(`غياب متكرر (${absentCount} حصص)`);
        categories.add('absence');
        severity += absentCount >= 3 ? 3 : 2;
      }

      if ((s.monthlyFee || 0) > 0) {
        const paidThisMonth = payments.some(
          (p) => p.studentId === s.id && p.monthKey === currentMonthKey && p.paidAmount > 0
        );
        if (!paidThisMonth) {
          reasons.push('لم يُسجّل سداد الشهر الحالي');
          categories.add('payment');
          severity += 1;
        }
      }

      if (reasons.length > 0) {
        list.push({ student: s, reasons, categories, severity, latestPct });
      }
    }

    return list.sort((a, b) => b.severity - a.severity).slice(0, 16);
  }, [students, attempts, attendance, payments, currentMonthKey]);

  const filteredAtRisk = useMemo(() => {
    if (categoryFilter === 'all') return atRiskStudents;
    return atRiskStudents.filter((item) => item.categories.has(categoryFilter));
  }, [atRiskStudents, categoryFilter]);

  const handleCopyFollowupSummary = async () => {
    if (filteredAtRisk.length === 0) return;
    const lines = [
      `تقرير المتابعة العاجلة — منصة ${settings.teacherName} (${new Date().toISOString().slice(0, 10)})`,
      ...filteredAtRisk.map(
        (item, idx) =>
          `${idx + 1}. ${item.student.fullName} (${item.student.grade}) — ${item.reasons.join(' | ')}${
            item.student.parentPhone ? ` — هاتف ولي الأمر: ${item.student.parentPhone}` : ''
          }`
      ),
    ];
    const ok = await copyTextSafely(lines.join('\n'));
    if (ok) {
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    }
  };

  const executiveRows = useMemo(() => {
    const activeStudents = students.filter((s) => !s.isArchived);
    const divs = settings.customDivisions || [];
    const items: Array<{
      key: string;
      name: string;
      kind: string;
      studentCount: number;
      avgScorePct: number;
      attendancePct: number;
      collected: number;
      enabledCount: number;
    }> = [];

    for (const d of divs) {
      const matched = activeStudents.filter(
        (s) =>
          (!d.stageFilter || s.stage === d.stageFilter) &&
          (!d.gradeFilter || s.grade === d.gradeFilter) &&
          (!d.subjectFilter || s.subjects.includes(d.subjectFilter))
      );
      const ids = new Set(matched.map((s) => s.id));
      const matchedAtts = attempts.filter(
        (a) => ids.has(a.studentId) && a.status !== 'in_progress' && (a.maxScore || 0) > 0
      );
      const avgScorePct =
        matchedAtts.length > 0
          ? Math.round(
              matchedAtts.reduce((acc, a) => acc + ((a.totalScore || 0) / (a.maxScore || 1)) * 100, 0) /
                matchedAtts.length
            )
          : 0;
      const matchedRec = attendance.filter((a) => ids.has(a.studentId));
      const attendancePct =
        matchedRec.length > 0
          ? Math.round(
              (matchedRec.filter((a) => a.status === 'present' || a.status === 'late').length /
                matchedRec.length) *
                100
            )
          : 0;
      const collected = payments
        .filter((p) => ids.has(p.studentId))
        .reduce((acc, p) => acc + (p.paidAmount || 0), 0);

      items.push({
        key: `div:${d.id}`,
        name: d.name,
        kind: 'قسم مخصص',
        studentCount: matched.length,
        avgScorePct,
        attendancePct,
        collected,
        enabledCount: getEnabledFeaturesCount(settings, `div:${d.id}`),
      });
    }

    for (const st of settings.stages || []) {
      const matched = activeStudents.filter((s) => s.stage === st);
      const ids = new Set(matched.map((s) => s.id));
      const matchedAtts = attempts.filter(
        (a) => ids.has(a.studentId) && a.status !== 'in_progress' && (a.maxScore || 0) > 0
      );
      const avgScorePct =
        matchedAtts.length > 0
          ? Math.round(
              matchedAtts.reduce((acc, a) => acc + ((a.totalScore || 0) / (a.maxScore || 1)) * 100, 0) /
                matchedAtts.length
            )
          : 0;
      const matchedRec = attendance.filter((a) => ids.has(a.studentId));
      const attendancePct =
        matchedRec.length > 0
          ? Math.round(
              (matchedRec.filter((a) => a.status === 'present' || a.status === 'late').length /
                matchedRec.length) *
                100
            )
          : 0;
      const collected = payments
        .filter((p) => ids.has(p.studentId))
        .reduce((acc, p) => acc + (p.paidAmount || 0), 0);

      items.push({
        key: `stage:${st}`,
        name: st,
        kind: 'مرحلة',
        studentCount: matched.length,
        avgScorePct,
        attendancePct,
        collected,
        enabledCount: getEnabledFeaturesCount(settings, `stage:${st}`),
      });
    }

    return items;
  }, [students, attempts, attendance, payments, settings]);

  return (
    <div className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-[#C89B3C]" />
          <div>
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
              {viewMode === 'radar'
                ? `رادار الإنذار المبكر لتراجع الطلاب (${atRiskStudents.length})`
                : 'المقارنة التنفيذية الشاملة لأداء الأقسام والمراحل'}
            </h3>
            <p className="text-[11px] text-slate-500">
              {viewMode === 'radar'
                ? 'رصد تلقائي للطلاب ذوي التراجع في الدرجات أو الغياب المتكرر مع زر متابعة واتساب فوري.'
                : 'نظرة مقارنة سريعة للطلاب والدرجات والحضور والتحصيل ومستوى الميزات المفعّلة.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewMode === 'radar' && filteredAtRisk.length > 0 && (
            <button
              type="button"
              onClick={handleCopyFollowupSummary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap"
            >
              {copiedSummary ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-600">تم النسخ</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>نسخ كشف المتابعة</span>
                </>
              )}
            </button>
          )}
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('radar')}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold whitespace-nowrap ${
                viewMode === 'radar'
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <TrendingDown className="w-3.5 h-3.5" />
              <span>رادار التراجع ({atRiskStudents.length})</span>
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={() => setViewMode('executive')}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-bold whitespace-nowrap ${
                  viewMode === 'executive'
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>مقارنة الأقسام</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {viewMode === 'radar' && atRiskStudents.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { id: 'all', label: `الكل (${atRiskStudents.length})` },
              {
                id: 'grades',
                label: `تراجع درجات (${atRiskStudents.filter((i) => i.categories.has('grades')).length})`,
              },
              {
                id: 'absence',
                label: `غياب متكرر (${atRiskStudents.filter((i) => i.categories.has('absence')).length})`,
              },
              {
                id: 'payment',
                label: `مستحقات شهرية (${atRiskStudents.filter((i) => i.categories.has('payment')).length})`,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setCategoryFilter(f.id)}
              className={`px-3 py-1 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                categoryFilter === f.id
                  ? 'bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F]'
                  : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#C89B3C]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {viewMode === 'radar' ? (
        filteredAtRisk.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <Users className="w-4 h-4 shrink-0" />
            <span>
              {atRiskStudents.length === 0
                ? 'ممتاز — لا توجد حالات تراجع حادة أو غياب متكرر حالياً بناءً على السجلات المسجلة.'
                : 'لا توجد حالات مطابقة لهذا التصنيف حالياً.'}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {filteredAtRisk.map((item) => {
              const targetPhone = item.student.parentPhone || item.student.studentPhone || '';
              const waMessage = `السلام عليكم ولي أمر الطالب/ة (${item.student.fullName})، معكم فريق الأستاذ ${
                settings.teacherName
              }.\nنود متابعة مستوى الطالب/ة للأسباب التالية:\n- ${item.reasons.join(
                '\n- '
              )}\nنرجو التواصل للاطمئنان ووضع خطة دعم سريعة.`;
              return (
                <div
                  key={item.student.id}
                  className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/10 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <AlertTriangle
                          className={`w-3.5 h-3.5 shrink-0 ${
                            item.severity >= 3 ? 'text-red-600' : 'text-amber-600'
                          }`}
                        />
                        <span>{item.student.fullName}</span>
                        {item.severity >= 3 && (
                          <span className="text-[10px] font-bold text-red-600 dark:text-red-400">
                            · عاجل
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500">{item.student.grade}</p>
                    </div>
                    {typeof item.latestPct === 'number' && (
                      <span className="rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-bold tabular-nums">
                        آخر درجة: {item.latestPct}%
                      </span>
                    )}
                  </div>
                  <ul className="space-y-0.5 text-[11px] text-rose-700 dark:text-rose-300">
                    {item.reasons.map((r) => (
                      <li key={r}>• {r}</li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {isValidWhatsAppPhone(targetPhone) && (
                      <a
                        href={buildWhatsAppUrl(targetPhone, waMessage)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 font-bold whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>متابعة واتساب الآن</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate('students', 'profiles')}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-2.5 py-1.5 font-semibold whitespace-nowrap"
                    >
                      ملف الطالب
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 dark:bg-slate-900/70">
              <tr>
                <th className="p-3 font-bold">القسم / المرحلة</th>
                <th className="p-3 font-bold text-center">الطلاب</th>
                <th className="p-3 font-bold text-center">متوسط الدرجات</th>
                <th className="p-3 font-bold text-center">الحضور</th>
                <th className="p-3 font-bold text-center">التحصيل (ج.م)</th>
                <th className="p-3 font-bold text-center">المميزات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {executiveRows.map((r) => (
                <tr key={r.key}>
                  <td className="p-3">
                    <p className="font-bold">{r.name}</p>
                    <p className="text-[10px] text-slate-500">{r.kind}</p>
                  </td>
                  <td className="p-3 text-center font-bold tabular-nums">{r.studentCount}</td>
                  <td className="p-3 text-center font-bold tabular-nums">{r.avgScorePct}%</td>
                  <td className="p-3 text-center font-bold tabular-nums">{r.attendancePct}%</td>
                  <td className="p-3 text-center font-bold tabular-nums">
                    {r.collected.toLocaleString('ar-EG')}
                  </td>
                  <td className="p-3 text-center font-bold tabular-nums text-emerald-600">
                    {r.enabledCount} / {PLATFORM_FEATURE_CATALOG.length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
