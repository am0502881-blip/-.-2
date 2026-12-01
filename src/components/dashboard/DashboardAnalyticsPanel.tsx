import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Download,
  Filter,
  PieChart,
  Printer,
  RotateCcw,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AuditLog,
  DashboardChartMode,
  Exam,
  ExamAttempt,
  Group,
  LibraryItem,
  Payment,
  PlatformExpense,
  QuestionBankItem,
  Student,
} from '../../types';
import { ALL_GRADES, SUBJECTS } from '../../types';
import type { NavSection } from '../DashboardView';

type PeriodFilter = 'today' | 'week' | 'month' | 'custom';
type AnalyticsCardId =
  | 'attendance'
  | 'performance'
  | 'groups_compare'
  | 'finance'
  | 'production'
  | 'activity';

interface AnalyticsPrefs {
  chartMode: DashboardChartMode;
  cardOrder: AnalyticsCardId[];
}

const DEFAULT_CARD_ORDER: AnalyticsCardId[] = [
  'attendance',
  'performance',
  'groups_compare',
  'finance',
  'production',
  'activity',
];

const ANALYTICS_PREFS_KEY = 'mr_aboo_analytics_prefs_v1';

interface SeriesDatum {
  label: string;
  value: number;
  secondaryValue?: number;
  detailText: string;
}

interface DashboardAnalyticsPanelProps {
  students: Student[];
  groups: Group[];
  attendance: AttendanceRecord[];
  payments: Payment[];
  expenses?: PlatformExpense[];
  exams: Exam[];
  attempts: ExamAttempt[];
  libraryItems: LibraryItem[];
  questionBank: QuestionBankItem[];
  auditLogs: AuditLog[];
  initialChartMode?: DashboardChartMode;
  onChangeChartMode?: (mode: DashboardChartMode) => void;
  onNavigate: (section: NavSection, subAction?: string) => void;
}

export const DashboardAnalyticsPanel: React.FC<DashboardAnalyticsPanelProps> = ({
  students,
  groups,
  attendance,
  payments,
  expenses = [],
  exams,
  attempts,
  libraryItems,
  questionBank,
  auditLogs,
  initialChartMode,
  onChangeChartMode,
  onNavigate,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('month');
  const [customFrom, setCustomFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [gradeFilter, setGradeFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [groupFilter, setGroupFilter] = useState('');

  const [prefs, setPrefs] = useState<AnalyticsPrefs>(() => {
    try {
      const raw = localStorage.getItem(ANALYTICS_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AnalyticsPrefs>;
        return {
          chartMode: initialChartMode || parsed.chartMode || 'auto',
          cardOrder:
            parsed.cardOrder && parsed.cardOrder.length === DEFAULT_CARD_ORDER.length
              ? parsed.cardOrder
              : DEFAULT_CARD_ORDER,
        };
      }
    } catch {
      // ignore
    }
    return { chartMode: initialChartMode || 'auto', cardOrder: DEFAULT_CARD_ORDER };
  });

  useEffect(() => {
    if (initialChartMode && initialChartMode !== prefs.chartMode) {
      setPrefs((p) => ({ ...p, chartMode: initialChartMode }));
    }
  }, [initialChartMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      localStorage.setItem(ANALYTICS_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore quota
    }
  }, [prefs]);

  const [drillCard, setDrillCard] = useState<AnalyticsCardId | null>(null);
  const [printingAnalytics, setPrintingAnalytics] = useState(false);

  const dateRange = useMemo(() => {
    const now = new Date();
    const toIso = now.toISOString().slice(0, 10);
    if (period === 'today') return { from: toIso, to: toIso };
    if (period === 'week') {
      const d = new Date(now);
      d.setDate(d.getDate() - 7);
      return { from: d.toISOString().slice(0, 10), to: toIso };
    }
    if (period === 'month') {
      const d = new Date(now);
      d.setDate(d.getDate() - 30);
      return { from: d.toISOString().slice(0, 10), to: toIso };
    }
    return { from: customFrom || '2000-01-01', to: customTo || '2099-12-31' };
  }, [period, customFrom, customTo]);

  const inRange = (isoDate?: string) => {
    if (!isoDate) return false;
    const d = isoDate.slice(0, 10);
    return d >= dateRange.from && d <= dateRange.to;
  };

  // Filtered base students & groups
  const filteredStudents = useMemo(
    () =>
      students.filter((s) => {
        if (s.isArchived) return false;
        if (gradeFilter && s.grade !== gradeFilter) return false;
        if (subjectFilter && !s.subjects.includes(subjectFilter)) return false;
        if (groupFilter && !s.groupIds.includes(groupFilter)) return false;
        return true;
      }),
    [students, gradeFilter, subjectFilter, groupFilter]
  );

  const filteredStudentIds = useMemo(
    () => new Set(filteredStudents.map((s) => s.id)),
    [filteredStudents]
  );

  // 1. Attendance Dataset
  const attendanceData = useMemo<SeriesDatum[]>(() => {
    const rows = attendance.filter(
      (a) =>
        inRange(a.date) &&
        (!groupFilter || a.groupId === groupFilter) &&
        (filteredStudents.length === students.filter((s) => !s.isArchived).length ||
          filteredStudentIds.has(a.studentId))
    );
    if (rows.length === 0) return [];
    const present = rows.filter((r) => r.status === 'present').length;
    const late = rows.filter((r) => r.status === 'late').length;
    const absent = rows.filter((r) => r.status === 'absent').length;
    const excused = rows.filter((r) => r.status === 'excused').length;
    return [
      { label: 'حاضر', value: present, detailText: `${present} سجل حضور` },
      { label: 'متأخر', value: late, detailText: `${late} سجل تأخير` },
      { label: 'غائب', value: absent, detailText: `${absent} سجل غياب` },
      { label: 'معذور', value: excused, detailText: `${excused} غياب بعذر` },
    ];
  }, [attendance, dateRange, groupFilter, filteredStudents.length, students, filteredStudentIds]);

  // 2. Student Exam Performance Dataset
  const performanceData = useMemo<SeriesDatum[]>(() => {
    const valid = attempts.filter(
      (a) =>
        a.status !== 'in_progress' &&
        (a.maxScore || 0) > 0 &&
        inRange(a.submittedAt || a.startedAt) &&
        filteredStudentIds.has(a.studentId)
    );
    if (valid.length === 0) return [];
    const byExam = new Map<string, { title: string; sumPct: number; count: number }>();
    valid.forEach((a) => {
      const ex = exams.find((e) => e.id === a.examId);
      if (gradeFilter && ex?.grade !== gradeFilter) return;
      if (subjectFilter && ex?.subject !== subjectFilter) return;
      const pct = Math.round(((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100);
      const cur = byExam.get(a.examId) || { title: a.examTitle || ex?.title || 'امتحان', sumPct: 0, count: 0 };
      cur.sumPct += pct;
      cur.count += 1;
      byExam.set(a.examId, cur);
    });
    return Array.from(byExam.values())
      .slice(0, 6)
      .map((item) => ({
        label: item.title.slice(0, 18),
        value: Math.round(item.sumPct / item.count),
        detailText: `${Math.round(item.sumPct / item.count)}% من ${item.count} تسليم`,
      }));
  }, [attempts, exams, dateRange, filteredStudentIds, gradeFilter, subjectFilter]);

  // 3. Groups Comparison Dataset
  const groupsCompareData = useMemo<SeriesDatum[]>(() => {
    const activeGroups = groups.filter(
      (g) =>
        g.status === 'active' &&
        (!gradeFilter || g.grade === gradeFilter) &&
        (!subjectFilter || g.subject === subjectFilter) &&
        (!groupFilter || g.id === groupFilter)
    );
    return activeGroups
      .map((g) => {
        const gStudents = filteredStudents.filter((s) => s.groupIds.includes(g.id)).length;
        const gAtt = attendance.filter((a) => a.groupId === g.id && inRange(a.date));
        const gRate =
          gAtt.length > 0
            ? Math.round((gAtt.filter((a) => a.status === 'present' || a.status === 'late').length / gAtt.length) * 100)
            : 0;
        return {
          label: g.name.split('-')[0].trim().slice(0, 18),
          value: gStudents,
          secondaryValue: gRate,
          detailText: `${gStudents} طالب · حضور ${gAtt.length > 0 ? `${gRate}%` : 'غير مسجل'}`,
        };
      })
      .filter((x) => x.value > 0 || attendance.some((a) => a.groupId))
      .slice(0, 6);
  }, [groups, filteredStudents, attendance, gradeFilter, subjectFilter, groupFilter, dateRange]);

  // 4. Financial Collection vs Remaining Dataset
  const financeData = useMemo<SeriesDatum[]>(() => {
    const relPayments = payments.filter(
      (p) => inRange(p.paymentDate) && filteredStudentIds.has(p.studentId)
    );
    const relExpenses = expenses.filter((e) => inRange(e.date));
    if (relPayments.length === 0 && relExpenses.length === 0) return [];
    const collected = relPayments.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
    const remaining = relPayments.reduce((s, p) => s + (Number(p.remainingAmount) || 0), 0);
    const expTotal = relExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    return [
      { label: 'المحصّل', value: collected, detailText: `${collected.toLocaleString('ar-EG')} ج.م` },
      { label: 'المتبقي', value: remaining, detailText: `${remaining.toLocaleString('ar-EG')} ج.م` },
      { label: 'المصروفات', value: expTotal, detailText: `${expTotal.toLocaleString('ar-EG')} ج.م` },
    ];
  }, [payments, expenses, dateRange, filteredStudentIds]);

  // 5. Educational Production Dataset
  const productionData = useMemo<SeriesDatum[]>(() => {
    const relExams = exams.filter(
      (e) =>
        inRange(e.createdAt) &&
        (!gradeFilter || e.grade === gradeFilter) &&
        (!subjectFilter || e.subject === subjectFilter)
    ).length;
    const relNotes = libraryItems.filter(
      (l) =>
        inRange(l.createdAt) &&
        (!gradeFilter || l.grade === gradeFilter) &&
        (!subjectFilter || l.subject === subjectFilter)
    ).length;
    const relBank = questionBank.filter(
      (q) =>
        inRange(q.createdAt) &&
        (!gradeFilter || q.grade === gradeFilter) &&
        (!subjectFilter || q.subject === subjectFilter)
    ).length;
    if (relExams === 0 && relNotes === 0 && relBank === 0) return [];
    return [
      { label: 'الامتحانات', value: relExams, detailText: `${relExams} امتحان` },
      { label: 'المكتبة والمذكرات', value: relNotes, detailText: `${relNotes} ملف/مذكرة` },
      { label: 'بنك الأسئلة', value: relBank, detailText: `${relBank} سؤال` },
    ];
  }, [exams, libraryItems, questionBank, dateRange, gradeFilter, subjectFilter]);

  // 6. Platform Daily Activity Dataset (Last 6 active dates)
  const activityData = useMemo<SeriesDatum[]>(() => {
    const map = new Map<string, number>();
    [
      ...auditLogs.map((a) => a.createdAt),
      ...attendance.map((a) => a.date),
      ...payments.map((p) => p.paymentDate),
    ].forEach((dt) => {
      if (!inRange(dt)) return;
      const day = dt.slice(0, 10);
      map.set(day, (map.get(day) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-7)
      .map(([day, count]) => ({
        label: day.slice(5),
        value: count,
        detailText: `${count} نشاط بتاريخ ${day}`,
      }));
  }, [auditLogs, attendance, payments, dateRange]);

  const datasets: Record<
    AnalyticsCardId,
    { title: string; autoMode: Exclude<DashboardChartMode, 'auto'>; data: SeriesDatum[]; unit: string; target: NavSection }
  > = {
    attendance: {
      title: 'تحليل الحضور والغياب',
      autoMode: 'donut',
      data: attendanceData,
      unit: 'سجل',
      target: 'schedule_attendance',
    },
    performance: {
      title: 'أداء الطلاب في الامتحانات',
      autoMode: 'bar',
      data: performanceData,
      unit: '%',
      target: 'results',
    },
    groups_compare: {
      title: 'مقارنة المجموعات النشطة',
      autoMode: 'comparison',
      data: groupsCompareData,
      unit: 'طالب',
      target: 'students',
    },
    finance: {
      title: 'التحصيل المالي والمصروفات',
      autoMode: 'bar',
      data: financeData,
      unit: 'ج.م',
      target: 'payments',
    },
    production: {
      title: 'الإنتاج التعليمي والمكتبة',
      autoMode: 'kpi_cards',
      data: productionData,
      unit: 'عنصر',
      target: 'library',
    },
    activity: {
      title: 'نشاط المنصة اليومي',
      autoMode: 'area',
      data: activityData,
      unit: 'عملية',
      target: 'settings',
    },
  };

  const resolveMode = (cardId: AnalyticsCardId): Exclude<DashboardChartMode, 'auto'> => {
    if (prefs.chartMode !== 'auto') return prefs.chartMode;
    return datasets[cardId].autoMode;
  };

  const moveCard = (cardId: AnalyticsCardId, dir: -1 | 1) => {
    setPrefs((prev) => {
      const idx = prev.cardOrder.indexOf(cardId);
      const nextIdx = idx + dir;
      if (idx === -1 || nextIdx < 0 || nextIdx >= prev.cardOrder.length) return prev;
      const copy = [...prev.cardOrder];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return { ...prev, cardOrder: copy };
    });
  };

  const handleSetMode = (mode: DashboardChartMode) => {
    setPrefs((prev) => ({ ...prev, chartMode: mode }));
    onChangeChartMode?.(mode);
  };

  const handleExportCsv = () => {
    const rows: string[][] = [['القسم التحليلي', 'البند', 'القيمة', 'التفصيل']];
    prefs.cardOrder.forEach((cid) => {
      const ds = datasets[cid];
      if (ds.data.length === 0) {
        rows.push([ds.title, 'لا توجد بيانات', '0', 'لا توجد سجلات في الفترة المحددة']);
      } else {
        ds.data.forEach((d) => {
          rows.push([ds.title, d.label, String(d.value), d.detailText]);
        });
      }
    });
    const csv = rows
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `تقرير_تحليلات_المنصة_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    setPrintingAnalytics(true);
    document.body.setAttribute('data-assistant-printing', 'true');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.removeAttribute('data-assistant-printing');
        setPrintingAnalytics(false);
      }, 600);
    }, 100);
  };

  const renderChartVisual = (cardId: AnalyticsCardId, data: SeriesDatum[], mode: Exclude<DashboardChartMode, 'auto'>) => {
    if (data.length === 0) {
      return (
        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          لا توجد بيانات كافية في الفترة/التصفية المحددة لعرض استنتاجات دقيقة.
        </div>
      );
    }

    const maxVal = Math.max(...data.map((d) => d.value), 1);

    if (mode === 'kpi_cards') {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {data.map((d) => (
            <div
              key={d.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3"
            >
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{d.label}</p>
              <p className="text-lg font-display font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
                {d.value.toLocaleString('ar-EG')}
              </p>
              <p className="text-[10px] text-[#C89B3C] truncate">{d.detailText}</p>
            </div>
          ))}
        </div>
      );
    }

    if (mode === 'donut') {
      const total = data.reduce((s, d) => s + d.value, 0) || 1;
      const colors = ['#059669', '#D97706', '#DC2626', '#64748B', '#0A192F', '#C89B3C'];
      let offset = 0;
      return (
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <svg viewBox="0 0 120 120" className="w-28 h-28 shrink-0">
            {data.map((d, idx) => {
              const pct = (d.value / total) * 100;
              const dash = `${pct} ${100 - pct}`;
              const curOffset = 25 - offset;
              offset += pct;
              return (
                <circle
                  key={d.label}
                  cx="60"
                  cy="60"
                  r="42"
                  fill="transparent"
                  stroke={colors[idx % colors.length]}
                  strokeWidth="16"
                  strokeDasharray={dash}
                  strokeDashoffset={curOffset}
                  pathLength={100}
                />
              );
            })}
            <text
              x="60"
              y="64"
              textAnchor="middle"
              className="fill-slate-800 dark:fill-white text-[14px] font-bold"
            >
              {total.toLocaleString('ar-EG')}
            </text>
          </svg>
          <div className="flex-1 w-full space-y-1.5 text-xs">
            {data.map((d, idx) => (
              <div key={d.label} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: colors[idx % colors.length] }}
                  />
                  <span>{d.label}</span>
                </span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">
                  {d.value.toLocaleString('ar-EG')} ({Math.round((d.value / total) * 100)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (mode === 'line' || mode === 'area') {
      const w = 320;
      const h = 110;
      const pts = data.map((d, idx) => {
        const x = data.length === 1 ? w / 2 : 16 + (idx * (w - 32)) / (data.length - 1);
        const y = h - 18 - (d.value / maxVal) * (h - 36);
        return { x, y, d };
      });
      const polyPoints = pts.map((p) => `${p.x},${p.y}`).join(' ');
      const areaPoints = `${pts[0].x},${h - 14} ${polyPoints} ${pts[pts.length - 1].x},${h - 14}`;
      return (
        <div className="space-y-2">
          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-32">
            {mode === 'area' && (
              <polygon points={areaPoints} className="fill-[#C89B3C]/20 dark:fill-[#D4AF37]/20" />
            )}
            <polyline
              fill="none"
              stroke="#C89B3C"
              strokeWidth="2.5"
              strokeLinejoin="round"
              points={polyPoints}
            />
            {pts.map((p) => (
              <g key={p.d.label}>
                <circle cx={p.x} cy={p.y} r="4" className="fill-[#0A192F] dark:fill-[#D4AF37]" />
                <text
                  x={p.x}
                  y={h - 2}
                  textAnchor="middle"
                  className="fill-slate-500 text-[9px]"
                >
                  {p.d.label.slice(0, 8)}
                </text>
              </g>
            ))}
          </svg>
        </div>
      );
    }

    if (mode === 'comparison') {
      return (
        <div className="space-y-2.5 text-xs">
          {data.map((d) => {
            const pct = Math.max(8, Math.round((d.value / maxVal) * 100));
            return (
              <div key={d.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">{d.label}</span>
                  <span className="tabular-nums text-slate-500 shrink-0">{d.detailText}</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                  <div className="h-full bg-[#0A192F] dark:bg-[#C89B3C] transition-all duration-300" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // Default: Vertical Bar chart
    return (
      <div className="flex items-end gap-2.5 h-32 pt-3 border-b border-slate-100 dark:border-slate-800">
        {data.map((d) => {
          const heightPct = Math.max(10, Math.round((d.value / maxVal) * 100));
          return (
            <div key={d.label} className="flex-1 min-w-0 flex flex-col items-center gap-1" title={d.detailText}>
              <span className="text-[10px] font-bold tabular-nums text-slate-700 dark:text-slate-200">
                {d.value.toLocaleString('ar-EG')}
              </span>
              <div
                className="w-full max-w-[38px] rounded-t-md bg-[#0A192F] dark:bg-[#C89B3C] transition-all duration-300"
                style={{ height: `${heightPct}%` }}
              />
              <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate w-full text-center">
                {d.label}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 sm:p-6 space-y-5">
      {/* Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#C89B3C]" />
            <span>لوحة التحليلات الديناميكية</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            تغيير تلقائي أو يدوي لأشكال الرسوم مع الفلترة حسب الفترة والصف والمادة والمجموعة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            data-testid="analytics-export-csv-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>تصدير Excel/CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrintPdf}
            data-testid="analytics-print-pdf-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 text-xs font-semibold"
          >
            <Printer className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>طباعة PDF</span>
          </button>
        </div>
      </div>

      {/* Filters & Chart Type Selector */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A192F]/50 p-3.5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Period Buttons */}
          <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-[#0D1B30] p-1 rounded-lg border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'today', label: 'اليوم' },
                { id: 'week', label: 'الأسبوع' },
                { id: 'month', label: 'الشهر' },
                { id: 'custom', label: 'فترة مخصصة' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                  period === p.id
                    ? 'bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Chart Visual Mode Switcher */}
          <div className="flex flex-wrap items-center gap-1.5">
            <PieChart className="w-3.5 h-3.5 text-[#C89B3C]" />
            <select
              aria-label="نمط الرسم البياني"
              value={prefs.chartMode}
              onChange={(e) => handleSetMode(e.target.value as DashboardChartMode)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-xs font-semibold"
            >
              <option value="auto">اختيار الشكل تلقائياً حسب البيانات</option>
              <option value="bar">رسم الأعمدة</option>
              <option value="line">رسم الخطوط</option>
              <option value="donut">رسم دائري</option>
              <option value="area">رسم مساحي</option>
              <option value="comparison">أشرطة المقارنات</option>
              <option value="kpi_cards">بطاقات المؤشرات</option>
            </select>
            <button
              type="button"
              onClick={() => setPrefs({ chartMode: 'auto', cardOrder: DEFAULT_CARD_ORDER })}
              title="استعادة ترتيب التحليلات"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Grade / Subject / Group / Custom Date Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <select
              aria-label="تصفية بالصف"
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30]"
            >
              <option value="">كل الصفوف</option>
              {ALL_GRADES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <select
            aria-label="تصفية بالمادة"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30]"
          >
            <option value="">كل المواد</option>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            aria-label="تصفية بالمجموعة"
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30]"
          >
            <option value="">كل المجموعات</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>

          {period === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="flex-1 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-[11px]"
              />
              <span className="text-slate-400">–</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="flex-1 h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] text-[11px]"
              />
            </div>
          )}
        </div>
      </div>

      {/* 6 Dynamic Analytics Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {prefs.cardOrder.map((cardId, idx) => {
          const ds = datasets[cardId];
          const activeMode = resolveMode(cardId);
          return (
            <div
              key={cardId}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3 hover:border-[#C89B3C]/60 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setDrillCard(cardId)}
                  className="text-right font-display font-bold text-sm text-slate-900 dark:text-white hover:text-[#C89B3C] transition-colors flex items-center gap-1.5"
                >
                  <BarChart3 className="w-4 h-4 text-[#C89B3C]" />
                  <span>{ds.title}</span>
                </button>
                <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
                  <button
                    type="button"
                    onClick={() => moveCard(cardId, idx === 0 ? 1 : -1)}
                    title="تبديل ترتيب البطاقة"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrillCard(cardId)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] px-2.5 py-1 font-semibold"
                  >
                    التفاصيل
                  </button>
                </div>
              </div>

              <div
                role="button"
                tabIndex={0}
                onClick={() => setDrillCard(cardId)}
                onKeyDown={(e) => e.key === 'Enter' && setDrillCard(cardId)}
                className="cursor-pointer"
              >
                {renderChartVisual(cardId, ds.data, activeMode)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Printable Report Sheet (visible only during print) */}
      {printingAnalytics && (
        <div className="print-only p-6 space-y-4 text-slate-900">
          <h2 className="text-xl font-bold">تقرير التحليلات الشامل — منصة الأستاذ أحمد أبو</h2>
          <p className="text-xs">الفترة: {dateRange.from} إلى {dateRange.to}</p>
          {prefs.cardOrder.map((cid) => (
            <div key={cid} className="border-t pt-3">
              <h3 className="font-bold text-sm">{datasets[cid].title}</h3>
              {datasets[cid].data.length === 0 ? (
                <p className="text-xs">لا توجد بيانات مسجلة</p>
              ) : (
                <ul className="text-xs space-y-1">
                  {datasets[cid].data.map((d) => (
                    <li key={d.label}>{d.label}: {d.detailText}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Drill-down Details Modal */}
      {drillCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
          onClick={() => setDrillCard(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h4 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {datasets[drillCard].title}
              </h4>
              <button
                type="button"
                onClick={() => setDrillCard(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {datasets[drillCard].data.length === 0 ? (
                <p className="text-slate-500 py-6 text-center">
                  لا توجد بيانات مسجلة في هذا البعد التحليلي بعد.
                </p>
              ) : (
                datasets[drillCard].data.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{item.label}</span>
                    <span className="tabular-nums font-bold text-[#C89B3C]">{item.detailText}</span>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDrillCard(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = datasets[drillCard].target;
                  setDrillCard(null);
                  onNavigate(target);
                }}
                className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 text-xs font-bold"
              >
                فتح القسم الكامل
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
