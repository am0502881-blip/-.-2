import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Database,
  FilePlus2,
  FileSpreadsheet,
  History,
  ListChecks,
  PenTool,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AssistantGeneratedArtifact,
  DashboardAlertState,
  DashboardPriority,
  DashboardTask,
  Exam,
  LibraryItem,
  QuestionBankItem,
} from '../../types';
import { ALL_GRADES, SUBJECTS } from '../../types';
import { makeId } from '../../services/platformService';
import {
  loadAssistantArtifacts,
  loadLocalDraft,
  saveAssistantArtifact,
} from '../../lib/offlineSync';
import type { NavSection } from '../DashboardView';

// ---------- §6 Quick Create + Source-Grounded Guided Creation + Resume Last Work ----------

type QuickCreateType =
  | 'exam'
  | 'note'
  | 'summary'
  | 'homework'
  | 'revision'
  | 'qbank'
  | 'worksheet'
  | 'report';

interface QuickCreateSpec {
  id: QuickCreateType;
  label: string;
  desc: string;
  target: NavSection;
  sub?: string;
  accent?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

const QUICK_CREATE_ITEMS: QuickCreateSpec[] = [
  { id: 'exam', label: 'امتحان جديد', desc: 'من مكتبة المصادر أو البنك', target: 'exams', sub: 'factory', accent: true, icon: FileSpreadsheet },
  { id: 'note', label: 'مذكرة شرح', desc: 'إعداد وحفظ بالمكتبة', target: 'library', sub: 'add', icon: BookOpen },
  { id: 'summary', label: 'ملخص درس', desc: 'مرتبط بالوحدة والدرس', target: 'library', sub: 'add', icon: FilePlus2 },
  { id: 'homework', label: 'واجب منزلي', desc: 'تكليف موجه للطلاب', target: 'exams', sub: 'factory', icon: ClipboardCheck },
  { id: 'revision', label: 'مراجعة نهائية', desc: 'نقاط وأسئلة شاملة', target: 'ai_assistant', icon: Sparkles },
  { id: 'qbank', label: 'بنك أسئلة', desc: 'إضافة وتصنيف أسئلة', target: 'question_bank', icon: Database },
  { id: 'worksheet', label: 'ورقة عمل A4', desc: 'تنسيق استوديو الورقة', target: 'exams', sub: 'studio', icon: PenTool },
  { id: 'report', label: 'تقرير فوري', desc: 'استخراج من السجلات', target: 'results', icon: FileSpreadsheet },
];

export interface QuickCreateRegionProps {
  libraryItems: LibraryItem[];
  questionBank: QuestionBankItem[];
  exams: Exam[];
  onNavigate: (section: NavSection, subAction?: string) => void;
  onRunQuickReport?: () => void;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const QuickCreateRegion: React.FC<QuickCreateRegionProps> = ({
  libraryItems,
  questionBank,
  exams,
  onNavigate,
  onRunQuickReport,
  notify,
}) => {
  const [guidedType, setGuidedType] = useState<QuickCreateSpec | null>(null);
  const [grade, setGrade] = useState<string>(ALL_GRADES[0]);
  const [subject, setSubject] = useState<string>(SUBJECTS[0]);
  const [unit, setUnit] = useState('');
  const [lesson, setLesson] = useState('');
  const [title, setTitle] = useState('');
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [resuming, setResuming] = useState(false);

  const matchingSources = useMemo(() => {
    const u = unit.trim().toLowerCase();
    const l = lesson.trim().toLowerCase();
    return libraryItems.filter((item) => {
      if (grade && item.grade && item.grade !== grade) return false;
      if (subject && item.subject && item.subject !== subject) return false;
      if (u && !(item.unit || '').toLowerCase().includes(u) && !item.title.toLowerCase().includes(u)) {
        return false;
      }
      if (l && !(item.lesson || '').toLowerCase().includes(l) && !item.title.toLowerCase().includes(l)) {
        return false;
      }
      return true;
    });
  }, [libraryItems, grade, subject, unit, lesson]);

  const matchingBankQuestions = useMemo(() => {
    const u = unit.trim().toLowerCase();
    const l = lesson.trim().toLowerCase();
    return questionBank.filter((q) => {
      if (grade && q.grade && q.grade !== grade) return false;
      if (subject && q.subject && q.subject !== subject) return false;
      if (u && !(q.unit || '').toLowerCase().includes(u)) return false;
      if (l && !(q.lesson || '').toLowerCase().includes(l)) return false;
      return true;
    });
  }, [questionBank, grade, subject, unit, lesson]);

  const openGuidedModal = (spec: QuickCreateSpec) => {
    if (spec.id === 'report' && onRunQuickReport) {
      onRunQuickReport();
      return;
    }
    if (spec.id === 'qbank') {
      onNavigate('question_bank');
      return;
    }
    setGuidedType(spec);
    setTitle(`${spec.label} - ${subject}`);
    setSelectedSourceIds([]);
  };

  const handleResumeLastWork = async () => {
    setResuming(true);
    try {
      const artifacts = await loadAssistantArtifacts();
      const latestDraft = artifacts.find((a) => a.status === 'draft') || artifacts[0];
      const unpublishedExam = exams.find((e) => !e.published);
      const localExamDraft = loadLocalDraft<unknown>('exam_builder');

      if (unpublishedExam) {
        notify?.('info', `استكمال مسودة الامتحان: ${unpublishedExam.title}`);
        onNavigate('exams', 'exams');
        return;
      }
      if (localExamDraft) {
        notify?.('info', 'تم فتح مسودة مصنع الامتحانات المحفوظة تلقائياً.');
        onNavigate('exams', 'factory');
        return;
      }
      if (latestDraft) {
        notify?.('info', `استكمال العمل الأخير: ${latestDraft.title}`);
        onNavigate(latestDraft.kind === 'exam' ? 'exams' : 'library');
        return;
      }
      notify?.('info', 'لا توجد مسودة معلقة — تم فتح مصنع الامتحانات للبدء.');
      onNavigate('exams', 'factory');
    } finally {
      setResuming(false);
    }
  };

  const handleConfirmGuidedCreation = async () => {
    if (!guidedType) return;
    const chosenSources =
      selectedSourceIds.length > 0
        ? matchingSources.filter((s) => selectedSourceIds.includes(s.id))
        : matchingSources.slice(0, 3);

    const artifact: AssistantGeneratedArtifact = {
      id: makeId('art'),
      kind:
        guidedType.id === 'exam' || guidedType.id === 'homework'
          ? 'exam'
          : guidedType.id === 'worksheet'
          ? 'worksheet'
          : guidedType.id === 'revision'
          ? 'revision'
          : 'summary',
      title: title.trim() || `${guidedType.label} (${subject} - ${grade})`,
      grade,
      subject,
      unit: unit.trim() || undefined,
      createdAt: new Date().toISOString(),
      status: 'draft',
      sourceLibraryIds: chosenSources.map((s) => s.id),
      summaryMarkdown: [
        `# ${title.trim() || guidedType.label}`,
        `الصف: ${grade} | المادة: ${subject}${unit ? ` | الوحدة: ${unit}` : ''}${lesson ? ` | الدرس: ${lesson}` : ''}`,
        chosenSources.length > 0
          ? `## المصادر المرجعية المعتمدة من المكتبة (${chosenSources.length})\n` +
            chosenSources
              .map((s) => `- **${s.title}**: ${(s.extractedText || s.description || '').slice(0, 280)}`)
              .join('\n')
          : 'ملاحظة: لا توجد مصادر مكتبية مطابقة حالياً، تم الحفظ كمسودة لاستكمال الأسئلة أو المحتوى يدوياً.',
        matchingBankQuestions.length > 0
          ? `## أسئلة متوافقة في بنك الأسئلة (${matchingBankQuestions.length})\n` +
            matchingBankQuestions
              .slice(0, 5)
              .map((q, idx) => `${idx + 1}. ${q.prompt}`)
              .join('\n')
          : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    };

    await saveAssistantArtifact(artifact);
    const target = guidedType.target;
    const sub = guidedType.sub;
    setGuidedType(null);
    notify?.('success', `تم تجهيز مسودة «${artifact.title}» وربطها بالمصادر المختارة.`);
    onNavigate(target, sub);
  };

  return (
    <>
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              مركز الإنشاء السريع المعتمد على المصادر
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              أنشئ الاختبارات والمذكرات وأوراق العمل بربط مباشر مع مكتبة المصادر وبنك الأسئلة
            </p>
          </div>
          <button
            type="button"
            disabled={resuming}
            onClick={handleResumeLastWork}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 px-3.5 py-2 text-xs font-bold text-[#9A7220] dark:text-[#D4AF37] min-h-[38px]"
          >
            <History className="w-3.5 h-3.5" />
            <span>أكمل آخر عمل</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {QUICK_CREATE_ITEMS.map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => openGuidedModal(btn)}
                className={`flex flex-col items-start justify-between gap-2 rounded-xl border p-3 text-right transition-colors min-h-[84px] ${
                  btn.accent
                    ? 'border-[#C89B3C] bg-[#0A192F] text-white hover:bg-[#102A43]'
                    : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] bg-slate-50/50 dark:bg-slate-900/30'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <Icon className={`w-4 h-4 ${btn.accent ? 'text-[#D4AF37]' : 'text-[#C89B3C]'}`} />
                  <Plus className="w-3.5 h-3.5 opacity-60" />
                </div>
                <div>
                  <span className="text-xs font-bold block">{btn.label}</span>
                  <span className={`text-[10px] block truncate ${btn.accent ? 'text-slate-300' : 'text-slate-500'}`}>
                    {btn.desc}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Source-Grounded Guided Creation Modal */}
      {guidedType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
          onClick={() => setGuidedType(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#0A192F] text-white flex items-center justify-between gap-3">
              <div>
                <h4 className="font-display font-bold text-base">
                  إعداد موجّه بالمصادر: {guidedType.label}
                </h4>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  اختر الصف والمادة والوحدة لعرض المصادر الحقيقية المتوفرة في المكتبة قبل الفتح
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGuidedType(null)}
                className="p-2 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">العنوان المقترح</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">المادة</label>
                  <select
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    {SUBJECTS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">الصف الدراسي</label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    {ALL_GRADES.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">الوحدة (اختياري)</label>
                    <input
                      type="text"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="مثال: الوحدة الأولى"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 dark:text-slate-200 block mb-1">الدرس (اختياري)</label>
                    <input
                      type="text"
                      value={lesson}
                      onChange={(e) => setLesson(e.target.value)}
                      placeholder="اسم الدرس"
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">
                    المصادر المطابقة في المكتبة ({matchingSources.length}) · بنك الأسئلة ({matchingBankQuestions.length})
                  </span>
                </div>
                {matchingSources.length === 0 ? (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    لا توجد ملفات مطابقة لهذا الصف والمادة في المكتبة حالياً. يمكنك رفع ملف في المكتبة أو المتابعة لإعداد المحتوى مباشرة دون مصادر مرفقة.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {matchingSources.map((src) => {
                      const checked = selectedSourceIds.includes(src.id);
                      return (
                        <label
                          key={src.id}
                          className={`flex items-start gap-2 rounded-lg border p-2.5 cursor-pointer ${
                            checked
                              ? 'border-[#C89B3C] bg-[#C89B3C]/5'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedSourceIds((prev) =>
                                prev.includes(src.id)
                                  ? prev.filter((x) => x !== src.id)
                                  : [...prev, src.id]
                              )
                            }
                            className="mt-0.5 accent-[#C89B3C]"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-white truncate">{src.title}</p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {src.contentType} {src.unit ? `· ${src.unit}` : ''} {src.lesson ? `· ${src.lesson}` : ''}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  const t = guidedType.target;
                  const s = guidedType.sub;
                  setGuidedType(null);
                  onNavigate(t, s);
                }}
                className="text-slate-500 hover:text-slate-900 dark:hover:text-white font-semibold"
              >
                انتقال مباشر للقسم بدون مسودة
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setGuidedType(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleConfirmGuidedCreation}
                  className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 font-bold"
                >
                  حفظ المسودة والمتابعة
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

// ---------- §9 Deduplicated Alerts & Persistent IndexedDB Tasks ----------

export interface ComputedAlertItem {
  dedupKey: string;
  priority: DashboardPriority;
  category: string;
  title: string;
  detail: string;
  count: number;
  actionLabel: string;
  targetSection: NavSection;
  subAction?: string;
}

export interface AlertsAndTasksRegionProps {
  alerts: ComputedAlertItem[];
  alertStates: Record<string, DashboardAlertState>;
  onUpdateAlertState: (dedupKey: string, next: Partial<DashboardAlertState>) => void;
  onResetAlertStates: () => void;
  tasks: DashboardTask[];
  onSaveTask: (task: DashboardTask) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onNavigate: (section: NavSection, subAction?: string) => void;
  onOpenSmartAssistant?: (initialPrompt?: string) => void;
}

export const AlertsAndTasksRegion: React.FC<AlertsAndTasksRegionProps> = ({
  alerts,
  alertStates,
  onUpdateAlertState,
  onResetAlertStates,
  tasks,
  onSaveTask,
  onDeleteTask,
  onNavigate,
  onOpenSmartAssistant,
}) => {
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<DashboardPriority>('important');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [taskFilter, setTaskFilter] = useState<'open' | 'completed'>('open');
  const [showAddTask, setShowAddTask] = useState(false);

  const nowIso = new Date().toISOString();

  const visibleAlerts = useMemo(() => {
    const rank: Record<DashboardPriority, number> = { urgent: 0, important: 1, normal: 2 };
    return alerts
      .map((al) => {
        const st = alertStates[al.dedupKey];
        if (st?.dismissed) return null;
        if (st?.snoozedUntil && st.snoozedUntil > nowIso) return null;
        return {
          ...al,
          priority: st?.priorityOverride || al.priority,
        };
      })
      .filter((x): x is ComputedAlertItem => Boolean(x))
      .sort((a, b) => rank[a.priority] - rank[b.priority]);
  }, [alerts, alertStates, nowIso]);

  const hiddenCount = alerts.length - visibleAlerts.length;

  const filteredTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status === taskFilter)
        .sort((a, b) => {
          const rank: Record<DashboardPriority, number> = { urgent: 0, important: 1, normal: 2 };
          return rank[a.priority] - rank[b.priority] || b.createdAt.localeCompare(a.createdAt);
        }),
    [tasks, taskFilter]
  );

  const handleCreateManualTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    await onSaveTask({
      id: makeId('task'),
      title: newTaskTitle.trim(),
      priority: newTaskPriority,
      dueDate: newTaskDue || undefined,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    setNewTaskTitle('');
    setNewTaskDue('');
    setShowAddTask(false);
  };

  const handleConvertAlertToTask = async (al: ComputedAlertItem) => {
    await onSaveTask({
      id: makeId('task'),
      title: al.title,
      description: al.detail,
      priority: al.priority,
      sourceAlertKey: al.dedupKey,
      targetSection: al.targetSection,
      subAction: al.subAction,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    onUpdateAlertState(al.dedupKey, { dismissed: true });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Alerts Side */}
      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>التنبيهات الذكية المدمجة</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              مرتبة بالأولوية بدون تكرار مع إمكانية التأجيل أو التحويل لمهمة
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={onResetAlertStates}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-[#C89B3C]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>إظهار المؤجل ({hiddenCount})</span>
              </button>
            )}
            <span className="font-bold text-[#C89B3C] tabular-nums">{visibleAlerts.length} نشط</span>
          </div>
        </div>

        {visibleAlerts.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-1.5">
            <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-500" />
            <p>جميع المهام والجداول والمحتويات محدثة بدون تعارضات أو تنبيهات عاجلة.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {visibleAlerts.map((al) => (
              <div key={al.dedupKey} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 font-bold">
                    <span
                      className={
                        al.priority === 'urgent'
                          ? 'text-red-600 dark:text-red-400'
                          : al.priority === 'important'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-[#C89B3C]'
                      }
                    >
                      {al.priority === 'urgent' ? 'عاجل' : al.priority === 'important' ? 'مهم' : 'عادي'}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500">{al.category}</span>
                    {al.count > 1 && <span className="text-slate-400 tabular-nums">({al.count})</span>}
                  </div>
                  <p className="font-bold text-slate-900 dark:text-white">{al.title}</p>
                  <p className="text-[11px] text-slate-500">{al.detail}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleConvertAlertToTask(al)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-semibold hover:border-[#C89B3C]"
                    title="تحويل إلى مهمة"
                  >
                    لمهمة
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAlertState(al.dedupKey, {
                        snoozedUntil: new Date(Date.now() + 24 * 3600000).toISOString(),
                      })
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-semibold text-slate-500 hover:border-[#C89B3C]"
                    title="تأجيل 24 ساعة"
                  >
                    <Clock className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate(al.targetSection, al.subAction)}
                    className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3 py-1.5 font-bold"
                  >
                    {al.actionLabel}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tasks Side */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ListChecks className="w-4 h-4 text-[#C89B3C]" />
            <span>قائمة مهام المعلم</span>
          </h3>
          <div className="flex items-center gap-1.5 text-xs">
            {onOpenSmartAssistant && (
              <button
                type="button"
                onClick={() =>
                  onOpenSmartAssistant(
                    'لخّص أهم المهام اليومية والأعمال المعلقة والغياب والمراجعات المطلوبة الآن'
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C]/60 px-2.5 py-1.5 font-bold text-[#9A7220] dark:text-[#D4AF37]"
                title="تلخيص أهم المهام اليومية عبر المساعد"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>تلخيص ذكي</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddTask((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-2.5 py-1.5 font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>مهمة</span>
            </button>
          </div>
        </div>

        {showAddTask && (
          <form
            onSubmit={handleCreateManualTask}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3 space-y-2 text-xs"
          >
            <input
              type="text"
              required
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="عنوان المهمة (مثال: تصحيح واجبات ثانية إعدادي)..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as DashboardPriority)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-white"
              >
                <option value="urgent">عاجل</option>
                <option value="important">مهم</option>
                <option value="normal">عادي</option>
              </select>
              <input
                type="date"
                value={newTaskDue}
                onChange={(e) => setNewTaskDue(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setShowAddTask(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3 py-1.5 font-bold"
              >
                حفظ المهمة
              </button>
            </div>
          </form>
        )}

        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setTaskFilter('open')}
            className={`rounded-lg px-2.5 py-1 font-bold ${
              taskFilter === 'open'
                ? 'bg-[#0A192F] text-white dark:bg-[#C89B3C] dark:text-[#0A192F]'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
            }`}
          >
            مفتوحة ({tasks.filter((t) => t.status === 'open').length})
          </button>
          <button
            type="button"
            onClick={() => setTaskFilter('completed')}
            className={`rounded-lg px-2.5 py-1 font-bold ${
              taskFilter === 'completed'
                ? 'bg-[#0A192F] text-white dark:bg-[#C89B3C] dark:text-[#0A192F]'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
            }`}
          >
            مكتملة ({tasks.filter((t) => t.status === 'completed').length})
          </button>
        </div>

        {filteredTasks.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            {taskFilter === 'open' ? 'لا توجد مهام مفتوحة حالياً.' : 'لم تكتمل مهام بعد.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-72 overflow-y-auto">
            {filteredTasks.map((task) => (
              <div key={task.id} className="py-2.5 flex items-start justify-between gap-2">
                <label className="flex items-start gap-2 cursor-pointer min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={task.status === 'completed'}
                    onChange={() =>
                      void onSaveTask({
                        ...task,
                        status: task.status === 'completed' ? 'open' : 'completed',
                        completedAt: task.status === 'completed' ? undefined : new Date().toISOString(),
                      })
                    }
                    className="mt-0.5 accent-[#C89B3C]"
                  />
                  <div className="min-w-0">
                    <p
                      className={`font-bold ${
                        task.status === 'completed'
                          ? 'line-through text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className="text-[10px] text-slate-500 tabular-nums">
                      {task.priority === 'urgent' ? 'عاجل' : task.priority === 'important' ? 'مهم' : 'عادي'}
                      {task.dueDate ? ` · ${task.dueDate}` : ''}
                    </p>
                  </div>
                </label>
                <div className="flex items-center gap-1 shrink-0">
                  {task.targetSection && (
                    <button
                      type="button"
                      onClick={() => onNavigate(task.targetSection as NavSection, task.subAction)}
                      className="rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] font-semibold"
                    >
                      فتح
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void onDeleteTask(task.id)}
                    className="p-1 text-slate-400 hover:text-red-500"
                    aria-label="حذف المهمة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
