import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Cpu,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  History,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Minimize2,
  Printer,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Star,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { copyTextSafely, formatUserError } from '../lib/clipboard';
import {
  ALL_GRADES,
  type AssistantActionLogEntry,
  type AssistantActionPlan,
  type AssistantChatMessage,
  type AssistantConflictItem,
  type AssistantConversation,
  type AssistantExamDraftPayload,
  type AssistantFavoriteCommand,
  type AssistantGeneratedArtifact,
  type AssistantMultiTurnDraft,
  type AssistantPlatformCommandPayload,
  type AssistantSuggestedAction,
  type AttendanceStatus,
  type BackupHistoryRecord,
  type Group,
  type Student,
} from '../types';
import {
  artifactToCsv,
  artifactToWordHtml,
  buildAutoDailySummary,
  buildOperationsSummary,
  buildSmartAssistantServerContext,
  createSuggestedGroupForStudent,
  ENGINE_STATUS_LABEL,
  executeAssistantPlan,
  getContextualAssistantSuggestions,
  parseAssistantTurn,
  recomputeStudentDraftForGroups,
  resolveAttendanceRowStudent,
  resolvePaymentRowStudent,
  saveFavoriteCommandHelper,
  scanPlatformConflicts,
  shouldUseDeterministicLocalRules,
  SMART_TEMPLATES,
  STARTER_PROMPTS,
  undoAssistantAction,
  type AssistantLocalStatePatch,
  type AssistantPlatformContext,
  type ContextualAssistantSuggestion,
  type OperationsSummaryData,
} from '../services/assistantEngine';
import {
  exportFullBackupJson,
  inspectBackupJson,
  makeId,
  restoreFullBackupJson,
  type BackupInspectionSummary,
} from '../services/platformService';
import {
  deleteAssistantArtifact,
  deleteAssistantConversation,
  deleteAssistantFavorite,
  getBackupHistory,
  loadAssistantActionLogs,
  loadAssistantArtifacts,
  loadAssistantConversations,
  loadAssistantFavorites,
  saveAssistantArtifact,
  saveAssistantConversation,
  saveAssistantFavorite,
} from '../lib/offlineSync';
import type { NavSection } from './DashboardView';
import type { IncomingExamDraft } from './ExamBuilderView';

export type AssistantViewMode = 'drawer' | 'expanded' | 'fullscreen';
type AssistantSubTab = 'chat' | 'operations' | 'artifacts' | 'tools';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SmartAssistantPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  platformContext: AssistantPlatformContext;
  onPatchLocalState: (patch: AssistantLocalStatePatch) => void;
  onNavigate: (section: NavSection, subAction?: string) => void;
  onOpenExamDraftInFactory: (draft: IncomingExamDraft) => void;
  onRefreshAll: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const CONFLICT_CATEGORY_LABELS: Record<AssistantConflictItem['category'], string> = {
  duplicate_student: 'تكرار طالب محتمل',
  duplicate_payment: 'دفعة مالية مكررة',
  attendance_conflict: 'تعارض سجل حضور',
  missing_group_data: 'طالب بدون مجموعة',
  grade_subject_mismatch: 'عدم تطابق الصف أو المادة',
  orphan_record: 'سجل يتيم أو مكرر',
};

const SYSTEM_OPTIONS = ['التربية والتعليم', 'الأزهر الشريف', 'الثانوية العامة', 'البكالوريا'];
type IntelligenceMode = 'hybrid' | 'offline_only';

function renderFormattedAssistantText(text: string): React.ReactNode {
  const lines = String(text || '').split('\n');
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, lineIdx) => {
        const cleanHeading = line.replace(/^#{1,4}\s+/, '');
        const isHeading = /^#{1,4}\s+/.test(line);
        const segments = cleanHeading.split(/(\*\*[^*]+\*\*)/g);
        const renderedSegments = segments.map((seg, sIdx) => {
          if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            return (
              <strong key={sIdx} className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                {seg.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={sIdx}>{seg}</React.Fragment>;
        });

        if (!line.trim()) {
          return <div key={lineIdx} className="h-1" />;
        }
        if (isHeading) {
          return (
            <p key={lineIdx} className="font-display font-bold text-[#0A192F] dark:text-[#D4AF37] pt-1">
              {renderedSegments}
            </p>
          );
        }
        return <p key={lineIdx}>{renderedSegments}</p>;
      })}
    </div>
  );
}

export const SmartAssistantPanel: React.FC<SmartAssistantPanelProps> = ({
  open,
  onOpenChange,
  initialPrompt,
  onConsumeInitialPrompt,
  platformContext,
  onPatchLocalState,
  onNavigate,
  onOpenExamDraftInFactory,
  onRefreshAll,
  notify,
}) => {
  const [viewMode, setViewMode] = useState<AssistantViewMode>('drawer');
  const [subTab, setSubTab] = useState<AssistantSubTab>('chat');
  const [intelligenceMode, setIntelligenceMode] = useState<IntelligenceMode>(() => {
    try {
      return localStorage.getItem('mr_aboo_assistant_mode') === 'offline_only' ? 'offline_only' : 'hybrid';
    } catch {
      return 'hybrid';
    }
  });

  const [conversations, setConversations] = useState<AssistantConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>('');
  const [convSearch, setConvSearch] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [busyTurn, setBusyTurn] = useState(false);
  const [pendingUserEcho, setPendingUserEcho] = useState<string | null>(null);

  const [actionLogs, setActionLogs] = useState<AssistantActionLogEntry[]>([]);
  const [artifacts, setArtifacts] = useState<AssistantGeneratedArtifact[]>([]);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<AssistantFavoriteCommand[]>([]);
  const [backupHistory, setBackupHistory] = useState<BackupHistoryRecord[]>([]);
  const [operationsSummary, setOperationsSummary] = useState<OperationsSummaryData | null>(null);

  const [newFavLabel, setNewFavLabel] = useState('');
  const [newFavCmd, setNewFavCmd] = useState('');
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);
  const [pendingInspection, setPendingInspection] = useState<BackupInspectionSummary | null>(null);
  const [printableArtifact, setPrintableArtifact] = useState<AssistantGeneratedArtifact | null>(null);

  const [dictating, setDictating] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const abortedRef = useRef(false);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const toggleIntelligenceMode = (mode: IntelligenceMode) => {
    setIntelligenceMode(mode);
    try {
      localStorage.setItem('mr_aboo_assistant_mode', mode);
    } catch {
      // ignore storage errors
    }
  };

  const activeStudents = useMemo(
    () => platformContext.students.filter((s) => !s.isArchived),
    [platformContext.students]
  );

  const refreshAssistantStores = useCallback(async () => {
    const [convs, logs, files, favs, bkps, ops] = await Promise.all([
      loadAssistantConversations(),
      loadAssistantActionLogs(),
      loadAssistantArtifacts(),
      loadAssistantFavorites(),
      getBackupHistory(),
      buildOperationsSummary(platformContext),
    ]);
    setConversations(convs);
    setActionLogs(logs);
    setArtifacts(files);
    setFavorites(favs);
    setBackupHistory(bkps);
    setOperationsSummary(ops);
    setActiveConvId((prev) => {
      if (prev && convs.some((c) => c.id === prev)) return prev;
      return convs[0]?.id || '';
    });
  }, [platformContext]);

  useEffect(() => {
    void refreshAssistantStores();
  }, [refreshAssistantStores]);

  useEffect(() => {
    if (open) {
      void refreshAssistantStores();
    }
  }, [open, refreshAssistantStores]);

  // Create initial conversation if empty when opened
  const ensureConversation = useCallback(async (): Promise<AssistantConversation> => {
    const existing = conversations.find((c) => c.id === activeConvId) || conversations[0];
    if (existing) return existing;
    const now = new Date().toISOString();
    const fresh: AssistantConversation = {
      id: makeId('conv'),
      title: 'جلسة تشغيل جديدة',
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: makeId('msg'),
          role: 'assistant',
          text: buildAutoDailySummary(platformContext),
          createdAt: now,
          engineSource: 'local_rules',
        },
      ],
      activeDraft: null,
    };
    await saveAssistantConversation(fresh);
    setConversations((prev) => [fresh, ...prev]);
    setActiveConvId(fresh.id);
    return fresh;
  }, [conversations, activeConvId, platformContext]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || conversations[0] || null,
    [conversations, activeConvId]
  );

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.text.toLowerCase().includes(q))
    );
  }, [conversations, convSearch]);

  const updateConversationState = useCallback(async (updated: AssistantConversation) => {
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === updated.id);
      const next = exists ? prev.map((c) => (c.id === updated.id ? updated : c)) : [updated, ...prev];
      return next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
    await saveAssistantConversation(updated);
  }, []);

  const handleNewConversation = async () => {
    const now = new Date().toISOString();
    const conv: AssistantConversation = {
      id: makeId('conv'),
      title: `جلسة ${new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}`,
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: makeId('msg'),
          role: 'assistant',
          text: buildAutoDailySummary(platformContext),
          createdAt: now,
          engineSource: 'local_rules',
        },
      ],
      activeDraft: null,
    };
    await saveAssistantConversation(conv);
    setConversations((prev) => [conv, ...prev]);
    setActiveConvId(conv.id);
    setSubTab('chat');
  };

  const handleDeleteConversation = async (id: string) => {
    await deleteAssistantConversation(id);
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (activeConvId === id) {
        setActiveConvId(next[0]?.id || '');
      }
      return next;
    });
  };

  const handleSendCommand = useCallback(
    async (explicitText?: string) => {
      const raw = (explicitText ?? inputValue).trim();
      if (!raw || busyTurn) return;

      abortedRef.current = false;
      setBusyTurn(true);
      setPendingUserEcho(raw);
      if (!explicitText) setInputValue('');
      setSubTab('chat');

      window.setTimeout(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 40);

      try {
        const conv = await ensureConversation();
        const now = new Date().toISOString();
        const userMsg: AssistantChatMessage = {
          id: makeId('msg'),
          role: 'user',
          text: raw,
          createdAt: now,
          engineSource: 'local_rules',
        };

        const isWriteRule = shouldUseDeterministicLocalRules(raw, conv.activeDraft);
        const canTryGemini = intelligenceMode === 'hybrid' && navigator.onLine && !isWriteRule;

        let replyText = '';
        let engineSource: AssistantChatMessage['engineSource'] = 'local_analytics';
        let errorNotice: string | undefined;
        let plan: AssistantActionPlan | undefined;
        let ambiguities: AssistantChatMessage['ambiguities'];
        let artifact: AssistantGeneratedArtifact | undefined;
        let suggestedActions: AssistantSuggestedAction[] | undefined;
        let tablePreview: AssistantChatMessage['tablePreview'];
        let nextDraft: AssistantMultiTurnDraft | null | undefined;

        if (canTryGemini) {
          try {
            const headers = await getAuthHeader();
            const history = conv.messages
              .slice(-8)
              .map((m) => ({ role: m.role === 'user' ? ('user' as const) : ('model' as const), text: m.text }));
            const platformSnapshot = buildSmartAssistantServerContext(platformContext);

            const resp = await fetch('/api/ai/smart-agent', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...headers,
              },
              body: JSON.stringify({
                message: raw,
                history,
                platformSnapshot,
              }),
            });

            if (abortedRef.current) {
              return;
            }

            const data = (await resp.json().catch(() => ({}))) as {
              reply?: string;
              error?: string;
              draftExamArtifact?: AssistantExamDraftPayload;
              platformCommand?: AssistantPlatformCommandPayload;
              suggestedActions?: AssistantSuggestedAction[];
            };

            if (resp.ok && data.reply) {
              replyText = data.reply;
              engineSource = 'gemini_ai';
              suggestedActions = data.suggestedActions;

              if (data.platformCommand) {
                const cmd = data.platformCommand;
                let planTitle = 'تنفيذ أمر مباشر على المنصة';
                let planSummary = 'جاهز للمراجعة والاعتماد والحفظ الفوري.';
                let navHint: AssistantActionPlan['navigationHint'] = {
                  section: 'dashboard',
                  label: 'فتح لوحة التحكم',
                };

                if (cmd.kind === 'import_question_bank') {
                  planTitle = `إضافة ${cmd.questions.length} سؤالاً إلى بنك الأسئلة`;
                  planSummary = `${cmd.subject} · ${cmd.grade}${cmd.lesson ? ` · ${cmd.lesson}` : ''}`;
                  navHint = { section: 'question_bank', label: 'الانتقال إلى بنك الأسئلة' };
                } else if (cmd.kind === 'save_exam_direct') {
                  planTitle = `حفظ امتحان "${cmd.title}" (${cmd.questions.length} سؤالاً)`;
                  planSummary = `${cmd.subject} · ${cmd.grade} · ${cmd.published ? 'منشور للطلاب' : 'مسودة'}`;
                  navHint = {
                    section: 'exams',
                    subAction: 'exams',
                    label: 'فتح قائمة الامتحانات',
                  };
                } else if (cmd.kind === 'save_library_direct') {
                  planTitle = `حفظ "${cmd.title}" في المكتبة التعليمية`;
                  planSummary = `مجلد: ${cmd.folder} · ${cmd.contentType} · ${cmd.grade} (${cmd.subject})`;
                  navHint = { section: 'library', label: 'فتح المكتبة التعليمية' };
                } else if (cmd.kind === 'add_custom_band_or_setting') {
                  planTitle = `توسيع المنصة: ${cmd.label}`;
                  planSummary = cmd.bandTitle
                    ? `بند داخل قسم "${cmd.bandTitle}"`
                    : 'إضافة مباشرة إلى بنية المنصة وإعداداتها';
                  navHint = {
                    section: 'settings',
                    subAction: 'general',
                    label: 'عرض الأقسام والإعدادات',
                  };
                } else if (cmd.kind === 'approve_join_request') {
                  planTitle = `${cmd.mode === 'approve' ? 'قبول' : 'رفض'} ${cmd.requests.length} طلب انضمام`;
                  planSummary = cmd.requests.map((r) => r.studentName).join('، ');
                  navHint = {
                    section: 'students',
                    subAction: 'join_requests',
                    label: 'فتح طلبات التسجيل',
                  };
                } else if (cmd.kind === 'create_group') {
                  planTitle = `إنشاء مجموعة: ${cmd.name}`;
                  planSummary = `${cmd.grade} · ${cmd.subject} · ${cmd.monthlyFee} ج.م`;
                  navHint = {
                    section: 'students',
                    subAction: 'groups',
                    label: 'فتح إدارة المجموعات',
                  };
                } else if (cmd.kind === 'publish_announcement') {
                  planTitle = `نشر إعلان: ${cmd.title}`;
                  planSummary = `${cmd.category} · المستهدف: ${cmd.targetType}`;
                  navHint = { section: 'announcements', label: 'فتح الإعلانات' };
                } else if (cmd.kind === 'add_schedule_slot') {
                  planTitle = `إضافة حصة: ${cmd.dayOfWeek} (${cmd.startTime})`;
                  planSummary = `${cmd.groupName} · ${cmd.grade} (${cmd.subject})`;
                  navHint = { section: 'schedule_attendance', label: 'فتح الجدول والحضور' };
                }

                plan = {
                  planId: makeId('plan'),
                  intent: 'platform_command',
                  tier: 'approval',
                  title: planTitle,
                  summary: planSummary,
                  status: 'pending',
                  warnings: [],
                  platformCommand: cmd,
                  navigationHint: navHint,
                };
              } else if (data.draftExamArtifact) {
                const ed = data.draftExamArtifact;
                const artId = makeId('art');
                artifact = {
                  id: artId,
                  kind: ed.kind || 'exam',
                  title: ed.title,
                  grade: ed.grade,
                  subject: ed.subject,
                  unit: ed.unit,
                  createdAt: new Date().toISOString(),
                  status: 'draft',
                  sourceLibraryIds: ed.sourceLibraryIds || [],
                  examData: ed,
                  summaryMarkdown: ed.bodyMarkdown,
                };
                plan = {
                  planId: makeId('plan'),
                  intent: 'create_exam_or_note',
                  tier: 'approval',
                  title: `اعتماد وحفظ: ${ed.title}`,
                  summary:
                    ed.questions?.length > 0
                      ? `${ed.questions.length} سؤالاً مُولّداً عبر Gemini · ${ed.grade}`
                      : `مذكرة / ملخص تعليمي جاهز للحفظ في المكتبة · ${ed.grade}`,
                  status: 'pending',
                  warnings: ed.reviewNotes || [],
                  examDraft: ed,
                };
              }
            } else {
              errorNotice = data.error || 'تعذر الرد من محرك Gemini على الخادم؛ تم استخدام التحليل المحلي العميق.';
            }
          } catch {
            errorNotice = 'تعذر الاتصال بخدمة Gemini على الخادم؛ تم استخدام المحرك المحلي.';
          }
        }

        // Deterministic local rules OR fallback to deep local analytics if Gemini was skipped/unavailable
        if (!replyText) {
          const output = await parseAssistantTurn(raw, platformContext, conv.activeDraft);
          if (abortedRef.current) {
            return;
          }
          replyText = output.replyText;
          engineSource = output.engineSource || (output.plan ? 'local_rules' : 'local_analytics');
          plan = output.plan;
          ambiguities = output.ambiguities;
          artifact = output.artifact;
          suggestedActions = output.suggestedActions;
          tablePreview = output.tablePreview;
          nextDraft = output.nextDraft;
        }

        if (abortedRef.current) {
          return;
        }

        if (artifact) {
          await saveAssistantArtifact(artifact);
          setArtifacts((prev) => [artifact!, ...prev.filter((a) => a.id !== artifact!.id)]);
          setSelectedArtifactId(artifact.id);
        }

        const assistantMsg: AssistantChatMessage = {
          id: makeId('msg'),
          role: 'assistant',
          text: replyText,
          createdAt: new Date().toISOString(),
          engineSource,
          errorNotice,
          plan,
          ambiguities,
          artifactId: artifact?.id,
          artifactPreview: artifact,
          suggestedActions,
          tablePreview,
        };

        const isDefaultTitle = conv.title.startsWith('جلسة');
        const nextTitle = isDefaultTitle ? raw.slice(0, 38) + (raw.length > 38 ? '...' : '') : conv.title;
        const nextConv: AssistantConversation = {
          ...conv,
          title: nextTitle,
          updatedAt: new Date().toISOString(),
          messages: [...conv.messages, userMsg, assistantMsg],
          activeDraft: nextDraft === undefined ? conv.activeDraft : nextDraft,
        };

        await updateConversationState(nextConv);
        window.setTimeout(() => {
          chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      } finally {
        setPendingUserEcho(null);
        setBusyTurn(false);
      }
    },
    [inputValue, busyTurn, intelligenceMode, ensureConversation, platformContext, updateConversationState]
  );

  // Consume external initialPrompt (e.g., from WelcomeSection or TeacherAIAssistantView)
  useEffect(() => {
    if (open && initialPrompt && initialPrompt.trim()) {
      const promptToRun = initialPrompt.trim();
      onConsumeInitialPrompt?.();
      void handleSendCommand(promptToRun);
    }
  }, [open, initialPrompt, onConsumeInitialPrompt, handleSendCommand]);

  const handleAbortOperation = () => {
    abortedRef.current = true;
    setBusyTurn(false);
    notify('info', 'تم إيقاف العملية الجارية دون تغيير أي بيانات.');
  };

  const patchMessagePlan = useCallback(
    async (msgId: string, updater: (msg: AssistantChatMessage) => AssistantChatMessage) => {
      if (!activeConversation) return;
      const nextConv: AssistantConversation = {
        ...activeConversation,
        updatedAt: new Date().toISOString(),
        messages: activeConversation.messages.map((m) => (m.id === msgId ? updater(m) : m)),
      };
      await updateConversationState(nextConv);
    },
    [activeConversation, updateConversationState]
  );

  const handleExecutePlan = async (msgId: string, plan: AssistantActionPlan) => {
    if (busyTurn || abortedRef.current) return;
    // Block silent batch attendance/payment if unresolved ambiguous students remain
    if (
      plan.intent === 'batch_attendance_eval' &&
      plan.attendanceRows?.some((r) => (r.ambiguousCandidates?.length || 0) > 0 && !r.matchedStudentId)
    ) {
      notify('error', 'يرجى تحديد الطالب المقصود للأسماء المتشابهة في الجدول قبل الاعتماد.');
      return;
    }
    if (
      plan.intent === 'finance_action' &&
      plan.paymentRows?.some((r) => (r.ambiguousCandidates?.length || 0) > 0 && !r.matchedStudentId)
    ) {
      notify('error', 'يرجى تحديد الطالب المقصود للأسماء المتشابهة في الدفعات قبل الاعتماد.');
      return;
    }

    setBusyTurn(true);
    await patchMessagePlan(msgId, (m) => ({
      ...m,
      plan: m.plan ? { ...m.plan, status: 'executing', errorText: undefined } : undefined,
    }));

    try {
      const res = await executeAssistantPlan(plan, platformContext, onPatchLocalState);
      await patchMessagePlan(msgId, (m) => ({
        ...m,
        actionLogId: res.logEntry.id,
        plan: m.plan ? { ...m.plan, status: 'completed' } : undefined,
        artifactId: res.createdArtifact?.id || m.artifactId,
        artifactPreview: res.createdArtifact || m.artifactPreview,
      }));
      await refreshAssistantStores();
      notify('success', res.message);
      if (navigator.onLine) {
        void onRefreshAll();
      }
    } catch (err) {
      const errMsg = formatUserError(err, 'تعذر إتمام تنفيذ العملية.');
      await patchMessagePlan(msgId, (m) => ({
        ...m,
        plan: m.plan ? { ...m.plan, status: 'failed', errorText: errMsg } : undefined,
      }));
      notify('error', errMsg);
    } finally {
      setBusyTurn(false);
    }
  };

  const handleCancelPlan = async (msgId: string) => {
    await patchMessagePlan(msgId, (m) => ({
      ...m,
      plan: m.plan ? { ...m.plan, status: 'cancelled' } : undefined,
    }));
    notify('info', 'تم إلغاء المسودة دون تعديل السجلات.');
  };

  const handleCreateMissingGroup = async (
    msgId: string,
    plan: AssistantActionPlan,
    subject: string
  ) => {
    if (!plan.studentDraft) return;
    const d = plan.studentDraft;
    try {
      const newGroup = await createSuggestedGroupForStudent(
        {
          grade: d.grade,
          stage: d.stage,
          system: d.system,
          subject,
          monthlyFee: d.monthlyFee,
        },
        platformContext,
        onPatchLocalState
      );
      await patchMessagePlan(msgId, (m) => {
        if (!m.plan?.studentDraft) return m;
        const nextMatched = Array.from(new Set([...m.plan.studentDraft.matchedGroupIds, newGroup.id]));
        const nextMissing = m.plan.studentDraft.missingGroupSubjects.filter((s) => s !== subject);
        const nextDraft = {
          ...m.plan.studentDraft,
          matchedGroupIds: nextMatched,
          missingGroupSubjects: nextMissing,
        };
        return {
          ...m,
          plan: {
            ...m.plan,
            summary: `الصف: ${nextDraft.grade} · النظام: ${nextDraft.system} · المجموعات المطابقة: ${nextMatched.length}`,
            studentDraft: nextDraft,
          },
        };
      });
      notify('success', `تم إنشاء المجموعة "${newGroup.name}" وربطها بمسودة الطالب.`);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر إنشاء المجموعة المقترحة.'));
    }
  };

  const handleToggleDictation = () => {
    if (dictating && recognitionRef.current) {
      recognitionRef.current.stop();
      setDictating(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      notify('info', 'متصفحك الحالي لا يدعم الإملاء الصوتي المباشر؛ يمكنك كتابة الأمر أو لصقه.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'ar-EG';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results[0]?.[0]?.transcript || '';
        if (transcript) {
          setInputValue((prev) => (prev ? `${prev} ${transcript}` : transcript));
          notify('info', 'تم إدراج النص الصوتي للمراجعة والتعديل قبل الإرسال.');
        }
      };
      rec.onerror = () => {
        setDictating(false);
      };
      rec.onend = () => {
        setDictating(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setDictating(true);
    } catch {
      notify('error', 'تعذر تشغيل الميكروفون للإملاء الصوتي.');
      setDictating(false);
    }
  };

  const handleExportCsv = (artifact: AssistantGeneratedArtifact) => {
    const csv = artifactToCsv(artifact);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.slice(0, 40)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'تم تصدير الملف بصيغة Excel / CSV بنجاح.');
  };

  const handleExportWord = (artifact: AssistantGeneratedArtifact) => {
    const html = artifactToWordHtml(artifact, platformContext.settings.teacherName);
    const blob = new Blob(['\uFEFF', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.slice(0, 40)}.doc`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'تم تصدير المستند بصيغة Word (.doc) مع تنسيق عربي سليم.');
  };

  useEffect(() => {
    const clearPrintAttr = () => {
      document.body.removeAttribute('data-assistant-printing');
    };
    window.addEventListener('afterprint', clearPrintAttr);
    return () => {
      window.removeEventListener('afterprint', clearPrintAttr);
      clearPrintAttr();
    };
  }, []);

  const handlePrintA4 = (artifact: AssistantGeneratedArtifact) => {
    setPrintableArtifact(artifact);
    document.body.setAttribute('data-assistant-printing', 'true');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.removeAttribute('data-assistant-printing');
      }, 1000);
    }, 120);
  };

  const handleOpenArtifactInFactory = (artifact: AssistantGeneratedArtifact) => {
    if (!artifact.examData?.questions?.length) {
      notify('info', 'هذا الملف لا يحتوي على أسئلة قابلة للفتح في مصنع الامتحانات.');
      return;
    }
    onOpenExamDraftInFactory({
      title: artifact.examData.title,
      subject: artifact.examData.subject,
      grade: artifact.examData.grade,
      unit: artifact.examData.unit,
      lesson: artifact.examData.lesson,
      questions: artifact.examData.questions,
    });
    onOpenChange(false);
  };

  useEffect(() => {
    let cancelled = false;
    void buildOperationsSummary(platformContext).then((summary) => {
      if (!cancelled) setOperationsSummary(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [platformContext, open, subTab]);

  const platformConflicts = useMemo(() => scanPlatformConflicts(platformContext), [platformContext]);
  const contextualSuggestions = useMemo(
    () => getContextualAssistantSuggestions(platformContext),
    [platformContext]
  );
  const handleApplySuggestion = useCallback(
    (item: ContextualAssistantSuggestion) => {
      if (item.prompt) {
        void handleSendCommand(item.prompt);
        return;
      }
      if (item.prefillInput) {
        setInputValue(item.prefillInput);
        setSubTab('chat');
        window.setTimeout(() => {
          textareaRef.current?.focus();
        }, 40);
      }
    },
    [handleSendCommand]
  );
  const selectedArtifact = useMemo(
    () => artifacts.find((a) => a.id === selectedArtifactId) || artifacts[0] || null,
    [artifacts, selectedArtifactId]
  );

  // Desktop-only compact floating launcher when closed (keeps mobile sticky bars <= 15% of viewport!)
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => onOpenChange(true)}
        data-testid="smart-assistant-desktop-launcher"
        className="hidden lg:inline-flex fixed bottom-6 left-6 z-40 items-center gap-2.5 rounded-2xl border border-[#C89B3C] bg-[#0A192F] hover:bg-[#102A43] text-white px-4 py-3 text-xs font-bold shadow-lg transition-all min-h-[44px] no-print"
        title="فتح المساعد التشغيلي الشامل للمنصة (Ctrl+/)"
      >
        <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
        <span className="whitespace-nowrap">العقل التشغيلي للمنصة</span>
        {platformConflicts.length > 0 && (
          <span className="font-mono tabular-nums text-[#D4AF37]">
            · {platformConflicts.length}
          </span>
        )}
      </button>
    );
  }

  const shellClasses =
    viewMode === 'fullscreen'
      ? 'fixed inset-0 z-50 max-w-full bg-white dark:bg-[#0D1B30] flex flex-col overflow-hidden'
      : viewMode === 'expanded'
      ? 'fixed inset-2 sm:inset-6 z-50 max-w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] shadow-2xl flex flex-col overflow-hidden'
      : 'fixed inset-0 lg:inset-auto lg:top-16 lg:bottom-4 lg:left-4 lg:w-[540px] max-w-full z-50 lg:rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] shadow-2xl flex flex-col overflow-hidden';

  return (
    <>
      {viewMode !== 'fullscreen' && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] no-print"
          onClick={() => onOpenChange(false)}
        />
      )}

      <section
        dir="rtl"
        data-testid="smart-assistant-panel"
        aria-label="المساعد التشغيلي الذكي للمنصة"
        className={`${shellClasses} no-print`}
      >
        {/* Header */}
        <header className="border-b border-slate-200 dark:border-slate-800 bg-[#0A192F] text-white px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#C89B3C]/20 border border-[#C89B3C]/50 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-display font-bold truncate">
                العقل التشغيلي للمنصة · 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜
              </h2>
              <p className="text-[11px] text-slate-300 truncate">{ENGINE_STATUS_LABEL}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setViewMode((m) => (m === 'drawer' ? 'expanded' : m === 'expanded' ? 'fullscreen' : 'drawer'))
              }
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-700 hover:border-[#D4AF37] text-slate-200"
              title="تبديل حجم النافذة (جانبي / موسع / ملء الشاشة)"
            >
              {viewMode === 'fullscreen' ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-700 hover:border-red-400 text-slate-200"
              aria-label="إغلاق المساعد"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Sub-Tabs Navigation */}
        <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0A192F]/70 px-3 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {(
            [
              { id: 'chat', label: 'المحادثة والتنفيذ', icon: Sparkles },
              {
                id: 'operations',
                label: `المتابعة والتعارضات (${platformConflicts.length})`,
                icon: AlertTriangle,
              },
              { id: 'artifacts', label: `الملفات والتقارير (${artifacts.length})`, icon: FileText },
              { id: 'tools', label: 'القوالب والتراجع والنسخ', icon: History },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 min-h-[40px] transition-colors ${
                  active
                    ? 'bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F]'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: Chat & Interactive Execution */}
        {subTab === 'chat' && (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Conversation Switcher, Intelligence Mode & Search */}
            <div className="border-b border-slate-100 dark:border-slate-800 px-3 py-2 flex flex-wrap items-center gap-2 bg-white dark:bg-[#0D1B30] shrink-0">
              <button
                type="button"
                onClick={() => void handleNewConversation()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] dark:bg-slate-800 text-white px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>محادثة جديدة</span>
              </button>

              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleIntelligenceMode('hybrid')}
                  data-testid="assistant-mode-hybrid"
                  title="استخدام محرك Gemini الذكي مع سياق المنصة الحي + التنفيذ المحلي"
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                    intelligenceMode === 'hybrid'
                      ? 'bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Globe className="w-3 h-3" />
                  <span>ذكي (Gemini)</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleIntelligenceMode('offline_only')}
                  data-testid="assistant-mode-offline"
                  title="تشغيل التحليل والقواعد المحلية فقط بدون اتصال"
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                    intelligenceMode === 'offline_only'
                      ? 'bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <WifiOff className="w-3 h-3" />
                  <span>محلي فقط</span>
                </button>
              </div>

              <select
                value={activeConversation?.id || ''}
                onChange={(e) => setActiveConvId(e.target.value)}
                className="flex-1 min-w-[120px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold truncate min-h-[36px]"
              >
                {filteredConversations.length === 0 ? (
                  <option value="">جلسة جديدة عند أول أمر</option>
                ) : (
                  filteredConversations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))
                )}
              </select>

              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
                <input
                  type="text"
                  value={convSearch}
                  onChange={(e) => setConvSearch(e.target.value)}
                  placeholder="بحث..."
                  className="w-24 sm:w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-7 pl-2 py-1.5 text-[11px] min-h-[36px]"
                />
              </div>

              {activeConversation && (
                <button
                  type="button"
                  onClick={() => void handleDeleteConversation(activeConversation.id)}
                  title="حذف المحادثة الحالية"
                  className="p-2 rounded-lg text-slate-400 hover:text-red-500 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {(!activeConversation || activeConversation.messages.length <= 1) && (
                <div className="space-y-2.5 pb-2">
                  {!activeConversation && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0A192F]/60 p-3.5 text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {buildAutoDailySummary(platformContext)}
                    </div>
                  )}
                  <div className="space-y-2" data-testid="assistant-contextual-welcome">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#C89B3C]" />
                        <span>اقتراحات ذكية لصفحة: {contextualSuggestions.sectionLabel}</span>
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {contextualSuggestions.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleApplySuggestion(item)}
                          className="text-right rounded-xl border border-[#C89B3C]/40 hover:border-[#C89B3C] bg-[#0A192F]/[0.03] dark:bg-[#0A192F]/50 px-3 py-2.5 transition-colors space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {item.title}
                            </span>
                            {item.badge && (
                              <span className="text-[10px] font-bold text-[#C89B3C] shrink-0">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                            {item.description}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 pt-1">
                    أوامر عامة سريعة:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {STARTER_PROMPTS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => void handleSendCommand(sp)}
                        className="text-right rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors leading-snug"
                      >
                        {sp}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeConversation?.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-2 ${msg.role === 'user' ? 'items-start' : 'items-stretch'}`}
                >
                  <div
                    className={`rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0A192F] text-white max-w-[90%]'
                        : 'border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A192F]/60 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold opacity-80">
                        {msg.role === 'user' ? (
                          'الأستاذ أحمد'
                        ) : msg.engineSource === 'gemini_ai' ? (
                          <>
                            <Sparkles className="w-3 h-3 text-[#C89B3C]" />
                            <span>مساعد Gemini الذكي · بيانات المنصة الحية</span>
                          </>
                        ) : msg.engineSource === 'local_analytics' ? (
                          <>
                            <Cpu className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>التحليل المحلي العميق</span>
                          </>
                        ) : (
                          <span>محرك التنفيذ المحلي</span>
                        )}
                      </span>
                      {msg.role === 'user' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const fav = saveFavoriteCommandHelper(msg.text.slice(0, 28), msg.text);
                            await saveAssistantFavorite(fav);
                            setFavorites((prev) => [fav, ...prev]);
                            notify('success', 'تم حفظ الأمر في المفضلة.');
                          }}
                          title="حفظ في المفضلة"
                          className="text-[#D4AF37] hover:opacity-80"
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {msg.errorNotice && (
                      <p className="mb-2 rounded-lg border border-amber-300/70 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200">
                        {msg.errorNotice}
                      </p>
                    )}
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-line">{msg.text}</p>
                    ) : (
                      renderFormattedAssistantText(msg.text)
                    )}
                  </div>

                  {/* Clickable Smart Follow-up Actions */}
                  {msg.role === 'assistant' && msg.suggestedActions && msg.suggestedActions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.suggestedActions.map((act, aIdx) => (
                        <button
                          key={aIdx}
                          type="button"
                          onClick={async () => {
                            if (act.copyText) {
                              const copied = await copyTextSafely(act.copyText);
                              notify(copied ? 'success' : 'info', copied ? 'تم نسخ النص للحافظة.' : 'تعذر النسخ التلقائي في المتصفح.');
                            } else if (act.navSection) {
                              onNavigate(act.navSection as NavSection, act.navSubAction);
                              onOpenChange(false);
                            } else if (act.prompt) {
                              void handleSendCommand(act.prompt);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] hover:border-[#C89B3C] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                        >
                          {act.copyText ? (
                            <Copy className="w-3 h-3 text-[#C89B3C]" />
                          ) : act.navSection ? (
                            <ArrowLeft className="w-3 h-3 text-[#C89B3C]" />
                          ) : (
                            <Sparkles className="w-3 h-3 text-[#C89B3C]" />
                          )}
                          <span>{act.label}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Table Preview (Tier 1 Read/Search) */}
                  {msg.tablePreview && msg.tablePreview.rows.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden">
                      <div className="px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]">
                        {msg.tablePreview.title}
                      </div>
                      <div className="overflow-x-auto max-h-60">
                        <table className="w-full text-right text-[11px]">
                          <thead className="bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                            <tr>
                              {msg.tablePreview.columns.map((col, idx) => (
                                <th key={idx} className="px-3 py-2 font-bold whitespace-nowrap">
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {msg.tablePreview.rows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className="px-3 py-2 text-slate-700 dark:text-slate-200">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Ambiguity / Disambiguation Prompts */}
                  {msg.ambiguities && msg.ambiguities.length > 0 && (
                    <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 p-3 space-y-2.5">
                      {msg.ambiguities.map((amb, aIdx) => (
                        <div key={aIdx} className="space-y-1.5">
                          <p className="text-xs font-bold text-amber-900 dark:text-amber-200">{amb.question}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {amb.options.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  if (amb.field === 'student' && opt.payload?.rowId && opt.payload?.studentId) {
                                    const stu = platformContext.students.find(
                                      (s) => s.id === String(opt.payload!.studentId)
                                    );
                                    if (!stu || !msg.plan) return;
                                    const updatedPlan =
                                      msg.plan.intent === 'finance_action'
                                        ? resolvePaymentRowStudent(
                                            msg.plan,
                                            String(opt.payload.rowId),
                                            stu,
                                            platformContext.groups
                                          )
                                        : resolveAttendanceRowStudent(
                                            msg.plan,
                                            String(opt.payload.rowId),
                                            stu,
                                            platformContext.groups
                                          );
                                    void patchMessagePlan(msg.id, (m) => ({
                                      ...m,
                                      plan: updatedPlan,
                                      ambiguities: m.ambiguities?.filter((_, idx) => idx !== aIdx),
                                    }));
                                  } else {
                                    void handleSendCommand(opt.label);
                                  }
                                }}
                                className="rounded-lg border border-amber-400 dark:border-amber-700 bg-white dark:bg-[#0D1B30] hover:border-[#C89B3C] px-2.5 py-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap min-h-[36px]"
                              >
                                {opt.label}
                                {opt.sublabel ? ` (${opt.sublabel})` : ''}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Artifact Quick Actions (Report / Exam / Summary) */}
                  {msg.artifactPreview && (
                    <div className="rounded-xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {msg.artifactPreview.title}
                          </p>
                          {msg.artifactPreview.reportMeta && (
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              {msg.artifactPreview.reportMeta.periodLabel} · السجلات:{' '}
                              {msg.artifactPreview.reportMeta.recordCount}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleExportCsv(msg.artifactPreview!)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-bold hover:border-[#C89B3C] whitespace-nowrap"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                            <span>CSV / Excel</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExportWord(msg.artifactPreview!)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-bold hover:border-[#C89B3C] whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5 text-blue-600" />
                            <span>Word</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintA4(msg.artifactPreview!)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-bold hover:border-[#C89B3C] whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#C89B3C]" />
                            <span>طباعة A4 / PDF</span>
                          </button>
                          {msg.artifactPreview.examData?.questions?.length ? (
                            <button
                              type="button"
                              onClick={() => handleOpenArtifactInFactory(msg.artifactPreview!)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                            >
                              <span>مصنع الامتحانات</span>
                              <ArrowLeft className="w-3 h-3 text-[#D4AF37]" />
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {msg.artifactPreview.reportMeta && (
                        <div className="space-y-2">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                            {msg.artifactPreview.reportMeta.totals.map((tot, idx) => (
                              <div
                                key={idx}
                                className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-2.5 py-1.5"
                              >
                                <span className="text-slate-500 block">{tot.label}</span>
                                <strong className="text-slate-900 dark:text-white">{tot.value}</strong>
                              </div>
                            ))}
                          </div>
                          {msg.artifactPreview.reportMeta.rows.length > 0 && (
                            <div className="overflow-x-auto max-h-48 border border-slate-100 dark:border-slate-800 rounded-lg">
                              <table className="w-full text-right text-[11px]">
                                <thead className="bg-slate-50 dark:bg-slate-900">
                                  <tr>
                                    {msg.artifactPreview.reportMeta.columns.map((c, idx) => (
                                      <th key={idx} className="px-2.5 py-1.5 font-bold whitespace-nowrap">
                                        {c}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {msg.artifactPreview.reportMeta.rows.slice(0, 20).map((r, rIdx) => (
                                    <tr key={rIdx}>
                                      {r.map((cell, cIdx) => (
                                        <td key={cIdx} className="px-2.5 py-1.5">
                                          {cell}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Tier-2 & Tier-3 Interactive Editable Action Plan Card */}
                  {msg.plan && (
                    <div
                      className={`rounded-xl border p-3.5 space-y-3 bg-white dark:bg-[#0D1B30] ${
                        msg.plan.tier === 'special'
                          ? 'border-red-400 dark:border-red-800'
                          : 'border-[#C89B3C]/70'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            {msg.plan.tier === 'special' ? (
                              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                            ) : (
                              <ClipboardCheck className="w-4 h-4 text-[#C89B3C] shrink-0" />
                            )}
                            <span className="text-slate-900 dark:text-white">{msg.plan.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {msg.plan.summary}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-bold ${
                            msg.plan.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : msg.plan.status === 'cancelled'
                              ? 'text-slate-400'
                              : msg.plan.status === 'failed'
                              ? 'text-red-600'
                              : 'text-[#C89B3C]'
                          }`}
                        >
                          {msg.plan.status === 'completed'
                            ? 'تم الحفظ والاعتماد'
                            : msg.plan.status === 'cancelled'
                            ? 'ملغاة'
                            : msg.plan.status === 'failed'
                            ? 'تعذر التنفيذ'
                            : msg.plan.status === 'executing'
                            ? 'جاري التنفيذ...'
                            : msg.plan.tier === 'special'
                            ? 'يتطلب موافقة خاصة'
                            : 'بانتظار مراجعتك واعتمادك'}
                        </span>
                      </div>

                      {msg.plan.warnings.length > 0 && (
                        <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 p-2.5 space-y-1 text-[11px] text-amber-900 dark:text-amber-200">
                          {msg.plan.warnings.map((w, idx) => (
                            <p key={idx}>• {w}</p>
                          ))}
                        </div>
                      )}

                      {msg.plan.errorText && (
                        <p className="text-[11px] font-bold text-red-600">{msg.plan.errorText}</p>
                      )}

                      {/* Editable Student Draft */}
                      {msg.plan.studentDraft && msg.plan.status === 'pending' && (
                        <div className="space-y-2.5 text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                اسم الطالب
                              </label>
                              <input
                                type="text"
                                value={msg.plan.studentDraft.fullName}
                                onChange={(e) =>
                                  void patchMessagePlan(msg.id, (m) => ({
                                    ...m,
                                    plan: m.plan?.studentDraft
                                      ? {
                                          ...m.plan,
                                          title: `معاينة إضافة الطالب: ${e.target.value || 'طالب جديد'}`,
                                          studentDraft: { ...m.plan.studentDraft, fullName: e.target.value },
                                        }
                                      : m.plan,
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                الصف الدراسي
                              </label>
                              <select
                                value={msg.plan.studentDraft.grade}
                                onChange={(e) =>
                                  void patchMessagePlan(msg.id, (m) => {
                                    if (!m.plan?.studentDraft) return m;
                                    const updatedDraft = recomputeStudentDraftForGroups(
                                      { ...m.plan.studentDraft, grade: e.target.value },
                                      platformContext.groups,
                                      platformContext.settings.subjects
                                    );
                                    return {
                                      ...m,
                                      plan: {
                                        ...m.plan,
                                        summary: `الصف: ${updatedDraft.grade} · النظام: ${updatedDraft.system} · المجموعات المطابقة: ${updatedDraft.matchedGroupIds.length}`,
                                        studentDraft: updatedDraft,
                                      },
                                    };
                                  })
                                }
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                              >
                                {ALL_GRADES.map((g) => (
                                  <option key={g} value={g}>
                                    {g}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                النظام الدراسي
                              </label>
                              <select
                                value={msg.plan.studentDraft.system}
                                onChange={(e) =>
                                  void patchMessagePlan(msg.id, (m) => {
                                    if (!m.plan?.studentDraft) return m;
                                    const updatedDraft = recomputeStudentDraftForGroups(
                                      { ...m.plan.studentDraft, system: e.target.value },
                                      platformContext.groups,
                                      platformContext.settings.subjects
                                    );
                                    return {
                                      ...m,
                                      plan: {
                                        ...m.plan,
                                        summary: `الصف: ${updatedDraft.grade} · النظام: ${updatedDraft.system} · المجموعات المطابقة: ${updatedDraft.matchedGroupIds.length}`,
                                        studentDraft: updatedDraft,
                                      },
                                    };
                                  })
                                }
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                              >
                                {SYSTEM_OPTIONS.map((sys) => (
                                  <option key={sys} value={sys}>
                                    {sys}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                                رقم ولي الأمر (اختياري)
                              </label>
                              <input
                                type="tel"
                                dir="ltr"
                                value={msg.plan.studentDraft.parentPhone}
                                placeholder="اختياري"
                                onChange={(e) =>
                                  void patchMessagePlan(msg.id, (m) => ({
                                    ...m,
                                    plan: m.plan?.studentDraft
                                      ? {
                                          ...m.plan,
                                          studentDraft: { ...m.plan.studentDraft, parentPhone: e.target.value },
                                        }
                                      : m.plan,
                                  }))
                                }
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono"
                              />
                            </div>
                          </div>

                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            المواد: <strong>{msg.plan.studentDraft.subjects.join('، ')}</strong> · المجموعات المطابقة:{' '}
                            <strong>
                              {msg.plan.studentDraft.matchedGroupIds
                                .map((gid) => platformContext.groups.find((g) => g.id === gid)?.name || gid)
                                .join('، ') || 'سيتم الإنشاء والتخصيص التلقائي عند الحفظ'}
                            </strong>
                          </div>

                          {msg.plan.studentDraft.missingGroupSubjects.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {msg.plan.studentDraft.missingGroupSubjects
                                .filter((s) => platformContext.settings.subjects.includes(s))
                                .map((missingSubj) => (
                                  <button
                                    key={missingSubj}
                                    type="button"
                                    onClick={() =>
                                      void handleCreateMissingGroup(msg.id, msg.plan!, missingSubj)
                                    }
                                    className="rounded-lg border border-[#C89B3C] px-2.5 py-1 text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37]"
                                  >
                                    + إنشاء مجموعة {missingSubj} المقترحة
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Editable Batch Attendance / Recitation / Homework Table */}
                      {msg.plan.attendanceRows && msg.plan.attendanceRows.length > 0 && (
                        <div className="overflow-x-auto max-h-64 border border-slate-200 dark:border-slate-800 rounded-lg">
                          <table className="w-full text-right text-[11px]">
                            <thead className="bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                              <tr>
                                <th className="px-2 py-1.5 font-bold">الطالب</th>
                                <th className="px-2 py-1.5 font-bold">الحضور</th>
                                <th className="px-2 py-1.5 font-bold">تأخير (د)</th>
                                <th className="px-2 py-1.5 font-bold">التسميع</th>
                                <th className="px-2 py-1.5 font-bold">الواجب</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {msg.plan.attendanceRows.map((row) => (
                                <tr key={row.rowId}>
                                  <td className="px-2 py-1.5 min-w-[130px]">
                                    {msg.plan!.status === 'pending' ? (
                                      <select
                                        value={row.matchedStudentId || ''}
                                        onChange={(e) => {
                                          const stu = activeStudents.find((s) => s.id === e.target.value);
                                          if (!stu || !msg.plan) return;
                                          const nextPlan = resolveAttendanceRowStudent(
                                            msg.plan,
                                            row.rowId,
                                            stu,
                                            platformContext.groups
                                          );
                                          void patchMessagePlan(msg.id, (m) => ({ ...m, plan: nextPlan }));
                                        }}
                                        className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px]"
                                      >
                                        <option value="">
                                          {row.unmatched
                                            ? `غير معروف: ${row.rawName}`
                                            : `اختر (${row.rawName})`}
                                        </option>
                                        {activeStudents.map((s) => (
                                          <option key={s.id} value={s.id}>
                                            {s.fullName}
                                          </option>
                                        ))}
                                      </select>
                                    ) : (
                                      <span className="font-semibold">
                                        {row.matchedStudentName || row.rawName}
                                      </span>
                                    )}
                                    {row.conflictWarning && (
                                      <span className="block text-[10px] text-amber-600">
                                        {row.conflictWarning}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-2 py-1.5">
                                    <select
                                      disabled={msg.plan!.status !== 'pending'}
                                      value={row.status || 'present'}
                                      onChange={(e) => {
                                        const val = e.target.value as AttendanceStatus;
                                        void patchMessagePlan(msg.id, (m) => ({
                                          ...m,
                                          plan: m.plan?.attendanceRows
                                            ? {
                                                ...m.plan,
                                                attendanceRows: m.plan.attendanceRows.map((r) =>
                                                  r.rowId === row.rowId ? { ...r, status: val } : r
                                                ),
                                              }
                                            : m.plan,
                                        }));
                                      }}
                                      className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px]"
                                    >
                                      <option value="present">حاضر</option>
                                      <option value="absent">غائب</option>
                                      <option value="late">متأخر</option>
                                      <option value="excused">معذور</option>
                                    </select>
                                  </td>
                                  <td className="px-2 py-1.5 w-16">
                                    <input
                                      type="number"
                                      min={0}
                                      disabled={msg.plan!.status !== 'pending'}
                                      value={row.lateMinutes ?? ''}
                                      placeholder="—"
                                      onChange={(e) => {
                                        const v = e.target.value ? Number(e.target.value) : undefined;
                                        void patchMessagePlan(msg.id, (m) => ({
                                          ...m,
                                          plan: m.plan?.attendanceRows
                                            ? {
                                                ...m.plan,
                                                attendanceRows: m.plan.attendanceRows.map((r) =>
                                                  r.rowId === row.rowId ? { ...r, lateMinutes: v } : r
                                                ),
                                              }
                                            : m.plan,
                                        }));
                                      }}
                                      className="w-14 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px] tabular-nums"
                                    />
                                  </td>
                                  <td className="px-2 py-1.5">
                                    <select
                                      disabled={msg.plan!.status !== 'pending'}
                                      value={row.recitationExplicit ? row.recitation || '' : ''}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        void patchMessagePlan(msg.id, (m) => ({
                                          ...m,
                                          plan: m.plan?.attendanceRows
                                            ? {
                                                ...m.plan,
                                                attendanceRows: m.plan.attendanceRows.map((r) =>
                                                  r.rowId === row.rowId
                                                    ? {
                                                        ...r,
                                                        recitation: v || undefined,
                                                        recitationExplicit: Boolean(v),
                                                      }
                                                    : r
                                                ),
                                              }
                                            : m.plan,
                                        }));
                                      }}
                                      className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px]"
                                    >
                                      <option value="">لم يُذكر</option>
                                      <option value="ممتاز / تم التسميع">سمّع</option>
                                      <option value="جيد جداً">جيد جداً</option>
                                      <option value="جيد">جيد</option>
                                      <option value="مقبول">مقبول</option>
                                      <option value="ضعيف">ضعيف</option>
                                      <option value="لم يسمع">لم يسمع</option>
                                    </select>
                                  </td>
                                  <td className="px-2 py-1.5">
                                    <select
                                      disabled={msg.plan!.status !== 'pending'}
                                      value={row.homeworkExplicit ? row.homework || '' : ''}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        void patchMessagePlan(msg.id, (m) => ({
                                          ...m,
                                          plan: m.plan?.attendanceRows
                                            ? {
                                                ...m.plan,
                                                attendanceRows: m.plan.attendanceRows.map((r) =>
                                                  r.rowId === row.rowId
                                                    ? {
                                                        ...r,
                                                        homework: v || undefined,
                                                        homeworkExplicit: Boolean(v),
                                                      }
                                                    : r
                                                ),
                                              }
                                            : m.plan,
                                        }));
                                      }}
                                      className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px]"
                                    >
                                      <option value="">لم يُذكر</option>
                                      <option value="مكتمل">مكتمل</option>
                                      <option value="لم يحل">لم يحل</option>
                                    </select>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* Editable Batch Payments Table */}
                      {msg.plan.paymentRows && msg.plan.paymentRows.length > 0 && (
                        <div className="space-y-2">
                          <div className="overflow-x-auto max-h-60 border border-slate-200 dark:border-slate-800 rounded-lg">
                            <table className="w-full text-right text-[11px]">
                              <thead className="bg-slate-50 dark:bg-slate-900">
                                <tr>
                                  <th className="px-2 py-1.5 font-bold">الطالب</th>
                                  <th className="px-2 py-1.5 font-bold">المبلغ (ج.م)</th>
                                  <th className="px-2 py-1.5 font-bold">الوسيلة</th>
                                  <th className="px-2 py-1.5 font-bold">سداد كامل</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {msg.plan.paymentRows.map((prow) => (
                                  <tr key={prow.rowId}>
                                    <td className="px-2 py-1.5 min-w-[130px]">
                                      {msg.plan!.status === 'pending' ? (
                                        <select
                                          value={prow.matchedStudentId || ''}
                                          onChange={(e) => {
                                            const stu = activeStudents.find((s) => s.id === e.target.value);
                                            if (!stu || !msg.plan) return;
                                            const nextPlan = resolvePaymentRowStudent(
                                              msg.plan,
                                              prow.rowId,
                                              stu,
                                              platformContext.groups
                                            );
                                            void patchMessagePlan(msg.id, (m) => ({ ...m, plan: nextPlan }));
                                          }}
                                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px]"
                                        >
                                          <option value="">
                                            {prow.unmatched
                                              ? `غير معروف: ${prow.rawName}`
                                              : `اختر (${prow.rawName})`}
                                          </option>
                                          {activeStudents.map((s) => (
                                            <option key={s.id} value={s.id}>
                                              {s.fullName}
                                            </option>
                                          ))}
                                        </select>
                                      ) : (
                                        <span className="font-semibold">
                                          {prow.matchedStudentName || prow.rawName}
                                        </span>
                                      )}
                                      {prow.duplicateWarning && (
                                        <span className="block text-[10px] text-amber-600">
                                          {prow.duplicateWarning}
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-2 py-1.5 w-24">
                                      <input
                                        type="number"
                                        min={0}
                                        disabled={msg.plan!.status !== 'pending'}
                                        value={prow.amount}
                                        onChange={(e) => {
                                          const val = Number(e.target.value) || 0;
                                          void patchMessagePlan(msg.id, (m) => ({
                                            ...m,
                                            plan: m.plan?.paymentRows
                                              ? {
                                                  ...m.plan,
                                                  paymentRows: m.plan.paymentRows.map((r) =>
                                                    r.rowId === prow.rowId ? { ...r, amount: val } : r
                                                  ),
                                                }
                                              : m.plan,
                                          }));
                                        }}
                                        className="w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px] tabular-nums"
                                      />
                                    </td>
                                    <td className="px-2 py-1.5">
                                      <select
                                        disabled={msg.plan!.status !== 'pending'}
                                        value={prow.method}
                                        onChange={(e) => {
                                          const v = e.target.value;
                                          void patchMessagePlan(msg.id, (m) => ({
                                            ...m,
                                            plan: m.plan?.paymentRows
                                              ? {
                                                  ...m.plan,
                                                  paymentRows: m.plan.paymentRows.map((r) =>
                                                    r.rowId === prow.rowId ? { ...r, method: v } : r
                                                  ),
                                                }
                                              : m.plan,
                                          }));
                                        }}
                                        className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px]"
                                      >
                                        <option value="نقدي">نقدي</option>
                                        <option value="فودافون كاش">فودافون كاش</option>
                                        <option value="إنستاباي">إنستاباي</option>
                                        <option value="تحويل بنكي">تحويل بنكي</option>
                                      </select>
                                    </td>
                                    <td className="px-2 py-1.5 text-center">
                                      <input
                                        type="checkbox"
                                        disabled={msg.plan!.status !== 'pending'}
                                        checked={prow.isFullSettlementExplicit}
                                        onChange={(e) => {
                                          const ck = e.target.checked;
                                          void patchMessagePlan(msg.id, (m) => ({
                                            ...m,
                                            plan: m.plan?.paymentRows
                                              ? {
                                                  ...m.plan,
                                                  paymentRows: m.plan.paymentRows.map((r) =>
                                                    r.rowId === prow.rowId
                                                      ? { ...r, isFullSettlementExplicit: ck }
                                                      : r
                                                  ),
                                                }
                                              : m.plan,
                                          }));
                                        }}
                                      />
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                            الإجمالي الفعلي للعملية:{' '}
                            {msg.plan.paymentRows
                              .reduce((s, r) => s + (Number(r.amount) || 0), 0)
                              .toLocaleString('ar-EG')}{' '}
                            ج.م
                          </p>
                        </div>
                      )}

                      {/* Editable Exam / Note Draft Preview */}
                      {msg.plan.examDraft && (
                        <div className="space-y-2 text-xs">
                          {msg.plan.status === 'pending' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={msg.plan.examDraft.title}
                                onChange={(e) =>
                                  void patchMessagePlan(msg.id, (m) => ({
                                    ...m,
                                    plan: m.plan?.examDraft
                                      ? {
                                          ...m.plan,
                                          examDraft: { ...m.plan.examDraft, title: e.target.value },
                                        }
                                      : m.plan,
                                  }))
                                }
                                className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-bold"
                              />
                              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                                <input
                                  type="checkbox"
                                  checked={msg.plan.examDraft.includeAnswerKey}
                                  onChange={(e) =>
                                    void patchMessagePlan(msg.id, (m) => ({
                                      ...m,
                                      plan: m.plan?.examDraft
                                        ? {
                                            ...m.plan,
                                            examDraft: {
                                              ...m.plan.examDraft,
                                              includeAnswerKey: e.target.checked,
                                            },
                                          }
                                        : m.plan,
                                    }))
                                  }
                                />
                                <span>تضمين نموذج الإجابة والشرح</span>
                              </label>
                              <select
                                value={msg.plan.examDraft.variantsCount}
                                onChange={(e) =>
                                  void patchMessagePlan(msg.id, (m) => ({
                                    ...m,
                                    plan: m.plan?.examDraft
                                      ? {
                                          ...m.plan,
                                          examDraft: {
                                            ...m.plan.examDraft,
                                            variantsCount: e.target.value === '2' ? 2 : 1,
                                          },
                                        }
                                      : m.plan,
                                  }))
                                }
                                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px]"
                              >
                                <option value="1">نموذج واحد</option>
                                <option value="2">نسختان (نموذج A + نموذج B)</option>
                              </select>
                            </div>
                          )}

                          {msg.plan.examDraft.questions.length > 0 && (
                            <div className="max-h-40 overflow-y-auto space-y-1.5 border border-slate-100 dark:border-slate-800 rounded-lg p-2">
                              {msg.plan.examDraft.questions.slice(0, 6).map((q, qIdx) => (
                                <div key={q.id || qIdx} className="text-[11px] border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-1">
                                  <p className="font-bold text-slate-900 dark:text-white">
                                    {qIdx + 1}. [{q.type}] {q.prompt}
                                  </p>
                                  {msg.plan?.examDraft?.includeAnswerKey && (
                                    <p className="text-emerald-700 dark:text-emerald-400">
                                      الإجابة: {q.correctAnswer}
                                    </p>
                                  )}
                                </div>
                              ))}
                              {msg.plan.examDraft.questions.length > 6 && (
                                <p className="text-[10px] text-slate-500">
                                  + {msg.plan.examDraft.questions.length - 6} سؤالاً إضافياً محفوظاً بالمسودة
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Tier-3 Financial Correction or Student Delete Summary */}
                      {msg.plan.financialCorrection && (
                        <div className="rounded-lg bg-red-50/70 dark:bg-red-950/20 p-2.5 text-xs space-y-1">
                          <p className="font-bold text-red-700 dark:text-red-300">
                            قيد تسوية للطالب: {msg.plan.financialCorrection.studentName}
                          </p>
                          <p className="tabular-nums text-[11px]">
                            من {msg.plan.financialCorrection.oldAmount} ج.م إلى{' '}
                            {msg.plan.financialCorrection.newAmount} ج.م (يُحفظ كقيد تصحيح مستقل)
                          </p>
                        </div>
                      )}

                      {msg.plan.deleteTargetStudent && (
                        <div className="rounded-lg bg-red-50/70 dark:bg-red-950/20 p-2.5 text-xs space-y-1">
                          <p className="font-bold text-red-700 dark:text-red-300">
                            {msg.plan.deleteTargetStudent.mode === 'archive' ? 'أرشفة' : 'حذف'} ملف الطالب:{' '}
                            {msg.plan.deleteTargetStudent.fullName}
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            الصف: {msg.plan.deleteTargetStudent.grade}
                          </p>
                        </div>
                      )}

                      {/* Direct Platform Command Preview (Exams / Bank / Library / Custom Bands / Join Requests / Groups / Schedule) */}
                      {msg.plan.platformCommand && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2 text-xs">
                          {msg.plan.platformCommand.kind === 'save_exam_direct' && (
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 dark:text-white">
                                  امتحان: {msg.plan.platformCommand.title}
                                </span>
                                <span className="text-[11px] font-semibold text-[#C89B3C]">
                                  {msg.plan.platformCommand.grade} · {msg.plan.platformCommand.subject} ·{' '}
                                  {msg.plan.platformCommand.published ? 'سيُنشر مباشرة' : 'سيُحفظ كمسودة'}
                                </span>
                              </div>
                              <div className="max-h-40 overflow-y-auto space-y-1.5 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-[#0D1B30] p-2">
                                {msg.plan.platformCommand.questions.slice(0, 8).map((q, qIdx) => (
                                  <div
                                    key={q.id || qIdx}
                                    className="text-[11px] border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-1"
                                  >
                                    <p className="font-bold text-slate-900 dark:text-white">
                                      {qIdx + 1}. [{q.type}] {q.prompt}
                                    </p>
                                    {q.correctAnswer && (
                                      <p className="text-emerald-700 dark:text-emerald-400">
                                        الإجابة: {q.correctAnswer}
                                      </p>
                                    )}
                                  </div>
                                ))}
                                {msg.plan.platformCommand.questions.length > 8 && (
                                  <p className="text-[10px] text-slate-500">
                                    + {msg.plan.platformCommand.questions.length - 8} سؤالاً إضافياً جاهزاً للحفظ
                                  </p>
                                )}
                              </div>
                            </div>
                          )}

                          {msg.plan.platformCommand.kind === 'import_question_bank' && (
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 dark:text-white">
                                  استيراد إلى بنك الأسئلة ({msg.plan.platformCommand.questions.length})
                                </span>
                                <span className="text-[11px] text-[#C89B3C] font-semibold">
                                  {msg.plan.platformCommand.grade} · {msg.plan.platformCommand.subject}
                                </span>
                              </div>
                              <div className="max-h-40 overflow-y-auto space-y-1.5 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-[#0D1B30] p-2">
                                {msg.plan.platformCommand.questions.slice(0, 8).map((q, qIdx) => (
                                  <div
                                    key={q.id || qIdx}
                                    className="text-[11px] border-b last:border-b-0 border-slate-100 dark:border-slate-800 pb-1"
                                  >
                                    <p className="font-bold text-slate-900 dark:text-white">
                                      {qIdx + 1}. {q.prompt}
                                    </p>
                                    {q.correctAnswer && (
                                      <p className="text-emerald-700 dark:text-emerald-400">
                                        الإجابة: {q.correctAnswer}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {msg.plan.platformCommand.kind === 'save_library_direct' && (
                            <div className="space-y-1">
                              <p className="font-bold text-slate-900 dark:text-white">
                                {msg.plan.platformCommand.title}
                              </p>
                              <p className="text-[11px] text-[#C89B3C] font-semibold">
                                المجلد: {msg.plan.platformCommand.folder} · {msg.plan.platformCommand.contentType} ·{' '}
                                {msg.plan.platformCommand.grade} ({msg.plan.platformCommand.subject})
                              </p>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-3 whitespace-pre-line">
                                {msg.plan.platformCommand.extractedText}
                              </p>
                            </div>
                          )}

                          {msg.plan.platformCommand.kind === 'add_custom_band_or_setting' && (
                            <div className="space-y-1">
                              <p className="font-bold text-slate-900 dark:text-white">
                                التعديل الهيكلي: {msg.plan.platformCommand.label}
                              </p>
                              {msg.plan.platformCommand.bandTitle && (
                                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                  القسم: {msg.plan.platformCommand.bandTitle}
                                </p>
                              )}
                              {msg.plan.platformCommand.value && (
                                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                  التفاصيل: {msg.plan.platformCommand.value}
                                </p>
                              )}
                            </div>
                          )}

                          {msg.plan.platformCommand.kind === 'approve_join_request' && (
                            <div className="space-y-1.5">
                              {msg.plan.platformCommand.requests.map((r) => (
                                <div
                                  key={r.requestId}
                                  className="flex flex-wrap items-center justify-between gap-2 text-[11px] border-b last:border-b-0 border-slate-200 dark:border-slate-800 pb-1"
                                >
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    {r.studentName} ({r.grade} · {r.subject})
                                  </span>
                                  <span className="text-slate-500">
                                    المجموعة: {r.matchedGroupName || 'بدون مجموعة مطابقة حالياً'}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          {msg.plan.platformCommand.kind === 'create_group' && (
                            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              المجموعة: {msg.plan.platformCommand.name} · {msg.plan.platformCommand.grade} ·{' '}
                              {msg.plan.platformCommand.subject} · الرسوم: {msg.plan.platformCommand.monthlyFee} ج.م
                            </p>
                          )}

                          {msg.plan.platformCommand.kind === 'publish_announcement' && (
                            <div className="space-y-1 text-[11px]">
                              <p className="font-bold text-slate-900 dark:text-white">
                                {msg.plan.platformCommand.title}
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">
                                {msg.plan.platformCommand.body}
                              </p>
                            </div>
                          )}

                          {msg.plan.platformCommand.kind === 'add_schedule_slot' && (
                            <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              {msg.plan.platformCommand.dayOfWeek} · {msg.plan.platformCommand.startTime}–
                              {msg.plan.platformCommand.endTime} · {msg.plan.platformCommand.groupName}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Plan Execution Buttons */}
                      {msg.plan.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busyTurn}
                            onClick={() => void handleExecutePlan(msg.id, msg.plan!)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap min-h-[40px] disabled:opacity-50 ${
                              msg.plan.tier === 'special'
                                ? 'bg-red-600 hover:bg-red-700 text-white'
                                : 'bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F]'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>
                              {msg.plan.tier === 'special'
                                ? 'موافقة خاصة وتنفيذ نهائي'
                                : msg.plan.intent === 'platform_command'
                                ? 'اعتماد وتنفيذ في المكان الصحيح'
                                : 'اعتماد وحفظ في المنصة'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={busyTurn}
                            onClick={() => void handleCancelPlan(msg.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:border-red-400 whitespace-nowrap min-h-[40px]"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>إلغاء</span>
                          </button>
                        </div>
                      )}

                      {msg.plan.status === 'completed' && msg.plan.navigationHint && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              onNavigate(
                                msg.plan!.navigationHint!.section as NavSection,
                                msg.plan!.navigationHint!.subAction
                              );
                              onOpenChange(false);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] hover:bg-[#C89B3C]/10"
                          >
                            <span>{msg.plan.navigationHint.label}</span>
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {busyTurn && pendingUserEcho && (
                <div className="flex flex-col gap-2 items-stretch">
                  <div className="self-start rounded-2xl px-4 py-3 text-xs sm:text-sm bg-[#0A192F] text-white max-w-[90%]">
                    <span className="text-[10px] font-bold opacity-75 block mb-1">الأستاذ أحمد</span>
                    <p className="whitespace-pre-line">{pendingUserEcho}</p>
                  </div>
                  <div className="rounded-2xl px-4 py-3 text-xs border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A192F]/60 text-slate-600 dark:text-slate-300 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 text-[#C89B3C] animate-spin shrink-0" />
                    <span>
                      {intelligenceMode === 'hybrid' && navigator.onLine
                        ? 'جاري التحليل الذكي عبر Gemini وبيانات المنصة الحية...'
                        : 'جاري التحليل في السجلات المحلية...'}
                    </span>
                  </div>
                </div>
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Persistent Context-Aware Quick Suggestions Bar */}
            <div
              data-testid="assistant-contextual-bar"
              className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0A192F]/50 px-3 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0"
            >
              <span className="text-[10px] font-bold text-[#0A192F] dark:text-[#D4AF37] whitespace-nowrap shrink-0 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#C89B3C]" />
                <span>{contextualSuggestions.sectionLabel}:</span>
              </span>
              {contextualSuggestions.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={busyTurn}
                  onClick={() => handleApplySuggestion(item)}
                  title={item.description}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                >
                  <span>{item.title}</span>
                  {item.badge && (
                    <span className="text-[10px] font-bold text-[#C89B3C]">({item.badge})</span>
                  )}
                </button>
              ))}
            </div>

            {/* Bottom Command Input + Voice Dictation + Abort */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendCommand();
              }}
              className="border-t border-slate-200 dark:border-slate-800 p-3 bg-white dark:bg-[#0D1B30] flex items-end gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={handleToggleDictation}
                title="إملاء صوتي إلى مربع النص (لا يرسل تلقائياً)"
                className={`inline-flex items-center justify-center w-11 h-11 rounded-xl border shrink-0 transition-colors ${
                  dictating
                    ? 'border-red-500 bg-red-600 text-white'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#C89B3C]'
                }`}
              >
                {dictating ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#C89B3C]" />}
              </button>

              <textarea
                ref={textareaRef}
                rows={2}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSendCommand();
                  }
                }}
                data-testid="smart-assistant-input"
                placeholder="اكتب أمراً أو الصق امتحاناً أو قائمة أسئلة أو ملخصاً لحفظه في مكانه الصحيح (Shift+Enter لسطر جديد)..."
                className="flex-1 min-w-0 max-h-40 resize-y rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs sm:text-sm min-h-[44px]"
              />

              {busyTurn ? (
                <button
                  type="button"
                  onClick={handleAbortOperation}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 text-white px-4 py-2.5 text-xs font-bold whitespace-nowrap shrink-0 min-h-[44px]"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>إيقاف</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputValue.trim()}
                  data-testid="smart-assistant-send-btn"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2.5 text-xs font-bold whitespace-nowrap shrink-0 min-h-[44px] disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>تنفيذ</span>
                </button>
              )}
            </form>
          </div>
        )}

        {/* TAB 2: Operations Follow-up & Conflict Scanner */}
        {subTab === 'operations' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
            {/* Operations Sections */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  مركز متابعة الأعمال والالتزام اليومي
                </h3>
                <button
                  type="button"
                  onClick={() => void refreshAssistantStores()}
                  className="text-[11px] font-bold text-[#C89B3C] hover:underline"
                >
                  تحديث الفحص
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                  <p className="font-bold text-emerald-700 dark:text-emerald-400">منجز اليوم</p>
                  {!operationsSummary || operationsSummary.completedToday.length === 0 ? (
                    <p className="text-slate-500">لم تُسجل عمليات مكتملة لليوم بعد.</p>
                  ) : (
                    operationsSummary.completedToday.map((it, idx) => (
                      <p key={idx} className="text-slate-600 dark:text-slate-300">
                        • {it}
                      </p>
                    ))
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                  <p className="font-bold text-[#C89B3C]">أعمال غداً والمجدولة</p>
                  {!operationsSummary || operationsSummary.tomorrowTasks.length === 0 ? (
                    <p className="text-slate-500">لا توجد حصص مجدولة لغد.</p>
                  ) : (
                    operationsSummary.tomorrowTasks.map((sl, idx) => (
                      <p key={idx} className="text-slate-700 dark:text-slate-200 tabular-nums">
                        • {sl}
                      </p>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                <p className="font-bold text-slate-900 dark:text-white">بانتظار مراجعة المدرس</p>
                {!operationsSummary || operationsSummary.pendingTeacherReview.length === 0 ? (
                  <p className="text-slate-500">لا توجد مراجعات أو طلبات معلقة حالياً.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {operationsSummary.pendingTeacherReview.map((pr, idx) => (
                      <div key={idx} className="py-2 flex items-center justify-between gap-2">
                        <span className="font-medium">{pr.label}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold tabular-nums text-[#C89B3C]">
                            {pr.count}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onNavigate(pr.targetSection as NavSection, pr.subAction);
                              onOpenChange(false);
                            }}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold hover:border-[#C89B3C]"
                          >
                            فتح القسم
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {operationsSummary &&
                (operationsSummary.overdueItems.length > 0 ||
                  operationsSummary.failedOrPendingSync.length > 0) && (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 p-3.5 space-y-1.5">
                    <p className="font-bold text-amber-800 dark:text-amber-300">
                      مهام متأخرة وعمليات مزامنة معلقة
                    </p>
                    {operationsSummary.overdueItems.map((ov, idx) => (
                      <p key={`ov-${idx}`}>• {ov}</p>
                    ))}
                    {operationsSummary.failedOrPendingSync.map((ps, idx) => (
                      <p key={`ps-${idx}`}>• {ps}</p>
                    ))}
                  </div>
                )}

              {operationsSummary && operationsSummary.latestActivities.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                  <p className="font-bold text-slate-900 dark:text-white">أحدث الأنشطة التشغيلية</p>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {operationsSummary.latestActivities.map((act) => (
                      <div key={act.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-700 dark:text-slate-300">{act.title}</span>
                        <span className="text-slate-400 tabular-nums shrink-0">
                          {new Date(act.time).toLocaleString('ar-EG', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Platform Conflicts Scanner */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  كاشف التعارضات والتكرارات والأخطاء ({platformConflicts.length})
                </h3>
              </div>

              {platformConflicts.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-slate-500">
                  <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1.5" />
                  <p>سجلات الطلاب والحضور والمدفوعات والمكتبة سليمة بدون تعارضات.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {platformConflicts.map((conf) => (
                    <div
                      key={conf.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">{conf.title}</span>
                        <span
                          className={`text-[10px] font-bold shrink-0 ${
                            conf.severity === 'high'
                              ? 'text-red-600 dark:text-red-400'
                              : conf.severity === 'medium'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {CONFLICT_CATEGORY_LABELS[conf.category]}
                        </span>
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">{conf.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: Generated Artifacts & Exports */}
        {subTab === 'artifacts' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                مركز الملفات والتقارير الناتجة
              </h3>
              <span className="text-slate-500 tabular-nums">{artifacts.length} ملف محفوظ</span>
            </div>

            {artifacts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-8 text-center text-slate-500 space-y-2">
                <FileText className="w-7 h-7 mx-auto opacity-40" />
                <p>لم يتم توليد ملفات أو تقارير بعد. اطلب إنشاء امتحان أو ملخص أو تقرير من المحادثة.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="space-y-2">
                  {artifacts.map((art) => (
                    <div
                      key={art.id}
                      className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors ${
                        selectedArtifact?.id === art.id
                          ? 'border-[#C89B3C] bg-slate-50 dark:bg-[#0A192F]/70'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                      onClick={() => setSelectedArtifactId(art.id)}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{art.title}</p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {art.kind} · {art.createdAt.slice(0, 16).replace('T', ' ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleExportCsv(art)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 font-bold hover:border-[#C89B3C]"
                        >
                          CSV
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportWord(art)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 font-bold hover:border-[#C89B3C]"
                        >
                          Word
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintA4(art)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 font-bold hover:border-[#C89B3C]"
                        >
                          A4
                        </button>
                        {art.examData?.questions?.length ? (
                          <button
                            type="button"
                            onClick={() => handleOpenArtifactInFactory(art)}
                            className="rounded-lg bg-[#0A192F] text-white px-2.5 py-1 font-bold"
                          >
                            المصنع
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteAssistantArtifact(art.id);
                            setArtifacts((prev) => prev.filter((x) => x.id !== art.id));
                          }}
                          className="p-1 text-slate-400 hover:text-red-500"
                          aria-label="حذف الملف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {selectedArtifact && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-white dark:bg-[#0D1B30]">
                    <p className="font-bold text-sm text-[#0A192F] dark:text-[#D4AF37]">
                      معاينة: {selectedArtifact.title}
                    </p>
                    {selectedArtifact.summaryMarkdown && (
                      <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 dark:text-slate-200 leading-relaxed max-h-60 overflow-y-auto">
                        {selectedArtifact.summaryMarkdown}
                      </pre>
                    )}
                    {selectedArtifact.examData?.questions && (
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {selectedArtifact.examData.questions.map((q, idx) => (
                          <div key={q.id || idx} className="border-b border-slate-100 dark:border-slate-800 pb-1.5">
                            <p className="font-semibold">
                              {idx + 1}. {q.prompt}
                            </p>
                            <p className="text-emerald-700 dark:text-emerald-400">
                              الإجابة: {q.correctAnswer}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                    {selectedArtifact.reportMeta && (
                      <div className="overflow-x-auto max-h-60">
                        <table className="w-full text-right text-[11px]">
                          <thead className="bg-slate-50 dark:bg-slate-900">
                            <tr>
                              {selectedArtifact.reportMeta.columns.map((c, idx) => (
                                <th key={idx} className="px-2 py-1.5 font-bold">
                                  {c}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {selectedArtifact.reportMeta.rows.map((r, rIdx) => (
                              <tr key={rIdx}>
                                {r.map((cell, cIdx) => (
                                  <td key={cIdx} className="px-2 py-1.5">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: Templates, Favorites, Action Logs & Undo, Local Backup */}
        {subTab === 'tools' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-6 text-xs">
            {/* Smart Templates */}
            <div className="space-y-2.5">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                القوالب الذكية الجاهزة
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SMART_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      setInputValue(tpl.command);
                      setSubTab('chat');
                    }}
                    className="text-right rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] p-3 space-y-1 transition-colors"
                  >
                    <p className="font-bold text-slate-900 dark:text-white">
                      {tpl.title} · <span className="text-[#C89B3C]">{tpl.category}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{tpl.command}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Favorite Commands */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Bookmark className="w-4 h-4 text-[#C89B3C]" />
                <span>الأوامر المفضلة</span>
              </h3>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newFavLabel}
                  onChange={(e) => setNewFavLabel(e.target.value)}
                  placeholder="اسم مختصر..."
                  className="sm:w-36 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                />
                <input
                  type="text"
                  value={newFavCmd}
                  onChange={(e) => setNewFavCmd(e.target.value)}
                  placeholder="نص الأمر..."
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newFavLabel.trim() || !newFavCmd.trim()) return;
                    const fav = saveFavoriteCommandHelper(newFavLabel.trim(), newFavCmd.trim());
                    await saveAssistantFavorite(fav);
                    setFavorites((prev) => [fav, ...prev]);
                    setNewFavLabel('');
                    setNewFavCmd('');
                  }}
                  className="rounded-lg bg-[#0A192F] text-white px-3 py-2 font-bold whitespace-nowrap"
                >
                  حفظ مفضلة
                </button>
              </div>
              {favorites.length > 0 && (
                <div className="space-y-1.5">
                  {favorites.map((fav) => (
                    <div
                      key={fav.id}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => void handleSendCommand(fav.command)}
                        className="text-right min-w-0 flex-1 hover:text-[#C89B3C]"
                      >
                        <strong className="block truncate">{fav.label}</strong>
                        <span className="text-[11px] text-slate-500 block truncate">{fav.command}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteAssistantFavorite(fav.id);
                          setFavorites((prev) => prev.filter((x) => x.id !== fav.id));
                        }}
                        className="p-1 text-slate-400 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Action Audit Log & Safe Undo */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                سجل عمليات المساعد والتراجع الآمن ({actionLogs.length})
              </h3>
              {actionLogs.length === 0 ? (
                <p className="text-slate-500">لم تُنفذ عمليات تعديل أو حفظ عبر المساعد بعد.</p>
              ) : (
                <div className="space-y-2">
                  {actionLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white">{log.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {log.summary} ·{' '}
                          <span className="font-mono tabular-nums">
                            {log.createdAt.slice(0, 16).replace('T', ' ')}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {log.status === 'undone' ? (
                          <span className="text-[11px] font-bold text-slate-400">تم التراجع</span>
                        ) : log.undoable && log.status === 'completed' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await undoAssistantAction(log, platformContext, onPatchLocalState);
                              notify(res.success ? 'success' : 'error', res.message);
                              await refreshAssistantStores();
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>تراجع آمن</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Local Backup Export / Inspect / Tier-3 Restore */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <DatabaseBackup className="w-4 h-4 text-[#C89B3C]" />
                <span>النسخ الاحتياطي المحلي الفوري (JSON)</span>
              </h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const json = await exportFullBackupJson('all');
                    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `mr-aboo-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    notify('success', 'تم تنزيل النسخة الاحتياطية الكاملة بنجاح.');
                    await refreshAssistantStores();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 font-bold min-h-[40px]"
                >
                  <Download className="w-4 h-4 text-[#D4AF37]" />
                  <span>تنزيل نسخة كاملة الآن</span>
                </button>

                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 font-bold min-h-[40px]">
                  <Upload className="w-4 h-4 text-[#C89B3C]" />
                  <span>فحص واستعادة نسخة JSON</span>
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const txt = await file.text();
                      const info = inspectBackupJson(txt);
                      if (!info.valid) {
                        notify('error', info.error || 'ملف النسخة غير صالح.');
                        return;
                      }
                      setPendingRestoreJson(txt);
                      setPendingInspection(info);
                    }}
                  />
                </label>
              </div>

              {pendingRestoreJson && pendingInspection && (
                <div className="rounded-xl border border-red-400 bg-red-50/70 dark:bg-red-950/20 p-3 space-y-2">
                  <p className="font-bold text-red-700 dark:text-red-300">
                    موافقة خاصة: استعادة نسخة ({pendingInspection.totalRecords} سجل · النطاق:{' '}
                    {pendingInspection.scope})
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    تاريخ التصدير: {pendingInspection.exportedAt.slice(0, 19).replace('T', ' ')}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await restoreFullBackupJson(pendingRestoreJson);
                        notify('success', `تمت استعادة ${res.restoredCount} سجل بنجاح.`);
                        setPendingRestoreJson(null);
                        setPendingInspection(null);
                        await onRefreshAll();
                        await refreshAssistantStores();
                      }}
                      className="rounded-lg bg-red-600 text-white px-3 py-1.5 font-bold"
                    >
                      تأكيد الاستعادة
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingRestoreJson(null);
                        setPendingInspection(null);
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              )}

              {backupHistory.length > 0 && (
                <div className="space-y-1 text-[11px] text-slate-500">
                  <p className="font-bold text-slate-700 dark:text-slate-300">آخر عمليات النسخ:</p>
                  {backupHistory.slice(0, 4).map((b) => (
                    <p key={b.id} className="tabular-nums">
                      • {b.action === 'export' ? 'تصدير' : 'استعادة'} ({b.recordCount} سجل) —{' '}
                      {b.createdAt.slice(0, 16).replace('T', ' ')} · {b.note}
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Printable A4 Sheet (no window.open — prints natively via window.print + @media print) */}
      {printableArtifact && (
        <div className="hidden print-only p-6 text-slate-900 bg-white" dir="rtl">
          <div className="border-b-2 border-[#0A192F] pb-3 mb-4 flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500">{platformContext.settings.teacherName}</p>
              <h1 className="text-xl font-display font-bold">{printableArtifact.title}</h1>
            </div>
            <p className="text-xs font-mono">{printableArtifact.createdAt.slice(0, 10)}</p>
          </div>
          {printableArtifact.reportMeta && (
            <div className="space-y-4">
              <div className="grid grid-cols-4 gap-3 text-xs border p-3 rounded">
                {printableArtifact.reportMeta.totals.map((t, i) => (
                  <div key={i}>
                    <span className="text-slate-500 block">{t.label}</span>
                    <strong>{t.value}</strong>
                  </div>
                ))}
              </div>
              <table className="w-full text-right text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100">
                    {printableArtifact.reportMeta.columns.map((c, i) => (
                      <th key={i} className="border border-slate-300 p-2 font-bold">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {printableArtifact.reportMeta.rows.map((r, rIdx) => (
                    <tr key={rIdx}>
                      {r.map((cell, cIdx) => (
                        <td key={cIdx} className="border border-slate-300 p-2">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {printableArtifact.examData && (
            <div className="space-y-4">
              {printableArtifact.examData.bodyMarkdown && (
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed">
                  {printableArtifact.examData.bodyMarkdown}
                </pre>
              )}
              {printableArtifact.examData.questions.map((q, idx) => (
                <div key={q.id || idx} className="exam-question-block border border-slate-200 rounded p-3 text-xs space-y-1">
                  <p className="font-bold">
                    س{idx + 1} [{q.type}]: {q.prompt}
                  </p>
                  {q.options && q.options.length > 0 && (
                    <ul className="list-disc pr-5 space-y-0.5">
                      {q.options.map((opt, oIdx) => (
                        <li key={oIdx}>{opt}</li>
                      ))}
                    </ul>
                  )}
                  {printableArtifact.examData?.includeAnswerKey && (
                    <p className="text-emerald-800 pt-1">
                      الإجابة النموذجية: {q.correctAnswer}
                      {q.explanation ? ` — ${q.explanation}` : ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
          {printableArtifact.summaryMarkdown && !printableArtifact.examData && (
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed">
              {printableArtifact.summaryMarkdown}
            </pre>
          )}
        </div>
      )}
    </>
  );
};
