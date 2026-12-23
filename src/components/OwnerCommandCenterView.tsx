import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArchiveRestore,
  Bot,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Laptop,
  Lock,
  MessageSquareOff,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Users,
} from 'lucide-react';
import {
  estimateLocalCacheSizeKb,
  getBackupHistory,
  getCloudOpsMetrics,
  getPendingSyncOps,
} from '../lib/offlineSync';
import {
  acknowledgeSecurityAlert,
  createAndVerifyBackupSnapshot,
  getOrCreateClientSessionId,
  loadActiveSessionsAsOwner,
  loadBackupSnapshotsAsOwner,
  loadDeletedRecordsAsOwner,
  loadSecurityAlertsAsOwner,
  permanentlyDeleteTrashRecordAsOwner,
  permanentlyDeleteTrashRecordsBatchAsOwner,
  previewRootDependenciesAsOwner,
  purgeEntityFromRootsAsOwner,
  restoreDeletedRecordAsOwner,
  revokeAllOtherSessionsAsOwner,
  revokeDeviceSessionAsOwner,
  savePlatformSettings,
  verifyBackupIntegrity,
  type RootDependencyPreview,
  type RootPurgeEntityType,
} from '../services/platformService';
import type {
  Announcement,
  AssistantTeacher,
  AttendanceRecord,
  AuditLog,
  BackupHistoryRecord,
  BackupSnapshotMeta,
  DeletedRecordEntry,
  DiplomaAttempt,
  DiplomaDepartment,
  DiplomaExam,
  DiplomaJoinRequest,
  DiplomaMember,
  DiplomaSource,
  DiplomaTask,
  Exam,
  ExamAttempt,
  Group,
  LibraryItem,
  Payment,
  PlatformExpense,
  PlatformSettings,
  SecurityAlertEntry,
  Student,
  UserSessionRecord,
} from '../types';
import type { CurriculumEntry } from '../types/curriculum';
import type {
  CurriculumNotebook,
  GeneratedContentProduct,
} from '../types/productionCenter';
import type { NavSection } from './DashboardView';

type CommandCenterTab =
  | 'reports'
  | 'members_preview'
  | 'security'
  | 'backup_ops'
  | 'governance';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'all';

interface OwnerCommandCenterViewProps {
  settings: PlatformSettings;
  students: Student[];
  groups: Group[];
  payments: Payment[];
  expenses: PlatformExpense[];
  attendance: AttendanceRecord[];
  exams: Exam[];
  attempts: ExamAttempt[];
  auditLogs: AuditLog[];
  assistants: AssistantTeacher[];
  libraryItems?: LibraryItem[];
  announcements?: Announcement[];
  curriculumEntries?: CurriculumEntry[];
  curriculumNotebooks?: CurriculumNotebook[];
  generatedProducts?: GeneratedContentProduct[];
  diplomaDepartments: DiplomaDepartment[];
  diplomaMembers: DiplomaMember[];
  diplomaSources: DiplomaSource[];
  diplomaExams: DiplomaExam[];
  diplomaAttempts: DiplomaAttempt[];
  diplomaTasks: DiplomaTask[];
  diplomaJoinRequests: DiplomaJoinRequest[];
  isOnline: boolean;
  onRefresh: () => void;
  onManualSync: () => Promise<void>;
  onNavigate: (section: NavSection, subAction?: string) => void;
  onPreviewCenterAssistant: (uid: string) => void;
  onPreviewDiplomaMember: (uid: string) => void;
  notify: (type: 'success' | 'error' | 'info', message: string) => void;
}

const ROLE_LABELS: Record<string, string> = {
  dept_admin: 'أدمن قسم / كلية',
  track_admin: 'أدمن مسار / فرقة',
  course_admin: 'أدمن مقرر',
  member: 'طالب / عضو',
};

const ENTITY_LABELS: Record<string, string> = {
  student: 'طالب سنتر',
  group: 'مجموعة دراسية',
  exam: 'امتحان إلكتروني',
  library_item: 'محتوى مكتبة',
  libraryItem: 'محتوى مكتبة',
  curriculum_entry: 'درس منهج',
  curriculum_notebook: 'مذكرة رئيسية',
  generated_product: 'مخرج إنتاج ذكي',
  poster_deck: 'بوستر وإنفوجرافيك',
  diploma_source: 'مرجع كليات',
  diploma_member: 'عضو كليات / دبلومة',
  diploma_task: 'تكليف جامعي',
  announcement: 'إعلان',
};

function formatBytesKb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const OwnerCommandCenterView: React.FC<OwnerCommandCenterViewProps> = ({
  settings,
  students,
  groups,
  payments,
  expenses,
  attendance,
  exams,
  attempts,
  auditLogs,
  assistants,
  libraryItems = [],
  announcements = [],
  curriculumEntries = [],
  curriculumNotebooks = [],
  generatedProducts = [],
  diplomaDepartments,
  diplomaMembers,
  diplomaSources,
  diplomaExams,
  diplomaAttempts,
  diplomaTasks,
  diplomaJoinRequests,
  isOnline,
  onRefresh,
  onManualSync,
  onNavigate,
  onPreviewCenterAssistant,
  onPreviewDiplomaMember,
  notify,
}) => {
  const [activeTab, setActiveTab] = useState<CommandCenterTab>('reports');
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('monthly');
  const [loadingSecurity, setLoadingSecurity] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmTrashDeleteId, setConfirmTrashDeleteId] = useState<string | null>(null);

  // Unified Cloud Recycle Bin filter & bulk selection
  const [trashFilterType, setTrashFilterType] = useState<string>('all');
  const [trashSearch, setTrashSearch] = useState('');
  const [selectedTrashIds, setSelectedTrashIds] = useState<Set<string>>(new Set());
  const [confirmBulkTrashDelete, setConfirmBulkTrashDelete] = useState(false);

  // Root Cascading Purge Center state
  const [rootPurgeType, setRootPurgeType] = useState<RootPurgeEntityType>('student');
  const [rootPurgeSearch, setRootPurgeSearch] = useState('');
  const [rootPurgeTargetId, setRootPurgeTargetId] = useState('');
  const [rootKeepBackup, setRootKeepBackup] = useState(true);
  const [rootPreview, setRootPreview] = useState<RootDependencyPreview | null>(null);
  const [scanningRoots, setScanningRoots] = useState(false);
  const [purgingRoots, setPurgingRoots] = useState(false);
  const [confirmRootPurgeStep, setConfirmRootPurgeStep] = useState(false);

  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlertEntry[]>([]);
  const [deletedRecords, setDeletedRecords] = useState<DeletedRecordEntry[]>([]);
  const [activeSessions, setActiveSessions] = useState<UserSessionRecord[]>([]);
  const [backupSnapshots, setBackupSnapshots] = useState<BackupSnapshotMeta[]>([]);
  const [idbBackupHistory, setIdbBackupHistory] = useState<BackupHistoryRecord[]>([]);

  const [auditSearch, setAuditSearch] = useState('');
  const [integrityCheckResult, setIntegrityCheckResult] = useState<{
    fileName: string;
    valid: boolean;
    checksum: string;
    recordCount: number;
    collections: number;
    warnings: string[];
    error?: string;
  } | null>(null);

  const { sessionId: currentSessionId } = useMemo(() => getOrCreateClientSessionId(), []);
  const cloudOps = getCloudOpsMetrics();
  const pendingOps = getPendingSyncOps();
  const localCacheKb = estimateLocalCacheSizeKb();

  const loadOwnerSecurityData = useCallback(async () => {
    setLoadingSecurity(true);
    try {
      const [alertsRes, deletedRes, sessionsRes, snapsRes, idbHistRes] = await Promise.all([
        loadSecurityAlertsAsOwner().catch(() => []),
        loadDeletedRecordsAsOwner().catch(() => []),
        loadActiveSessionsAsOwner().catch(() => []),
        loadBackupSnapshotsAsOwner().catch(() => []),
        getBackupHistory().catch(() => []),
      ]);
      setSecurityAlerts(alertsRes);
      setDeletedRecords(deletedRes);
      setActiveSessions(sessionsRes);
      setBackupSnapshots(snapsRes);
      setIdbBackupHistory(idbHistRes);
    } finally {
      setLoadingSecurity(false);
    }
  }, []);

  useEffect(() => {
    void loadOwnerSecurityData();
  }, [loadOwnerSecurityData]);

  // Period date cutoff for analytical reports
  const periodStartMs = useMemo(() => {
    const now = Date.now();
    if (reportPeriod === 'daily') return now - 24 * 60 * 60 * 1000;
    if (reportPeriod === 'weekly') return now - 7 * 24 * 60 * 60 * 1000;
    if (reportPeriod === 'monthly') return now - 30 * 24 * 60 * 60 * 1000;
    return 0;
  }, [reportPeriod]);

  const inPeriod = useCallback(
    (iso?: string) => {
      if (!periodStartMs) return true;
      if (!iso) return false;
      const ms = new Date(iso).getTime();
      return Number.isFinite(ms) && ms >= periodStartMs;
    },
    [periodStartMs]
  );

  const analytics = useMemo(() => {
    const activeStudents = students.filter((s) => !s.isArchived);
    const archivedStudents = students.filter((s) => s.isArchived);
    const activeGroups = groups.filter((g) => g.status === 'active');

    const periodPayments = payments.filter((p) =>
      p.status === 'paid' && inPeriod(p.paymentDate || p.createdAt)
    );
    const totalPaidPeriod = periodPayments.reduce(
      (sum, p) => sum + (Number(p.paidAmount) || Number(p.requiredAmount) || 0),
      0
    );
    const pendingPaymentsCount = payments.filter((p) => p.status !== 'paid').length;
    const totalPendingDue = payments
      .filter((p) => p.status !== 'paid')
      .reduce((sum, p) => sum + Math.max(0, (Number(p.requiredAmount) || 0) - (Number(p.paidAmount) || 0)), 0);

    const periodExpenses = expenses.filter((e) => inPeriod(e.date || e.createdAt));
    const totalExpensesPeriod = periodExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const netSurplus = totalPaidPeriod - totalExpensesPeriod;

    const periodAttempts = attempts.filter((a) => inPeriod(a.submittedAt));
    const avgExamPct =
      periodAttempts.length > 0
        ? Math.round(
            periodAttempts.reduce((acc, a) => {
              const max = Number(a.maxScore) || 0;
              const tot = Number(a.totalScore) || 0;
              const pct = max > 0 ? (tot / max) * 100 : 0;
              return acc + pct;
            }, 0) / periodAttempts.length
          )
        : 0;
    const strugglingAttempts = periodAttempts.filter((a) => {
      const max = Number(a.maxScore) || 0;
      const tot = Number(a.totalScore) || 0;
      return max > 0 && (tot / max) * 100 < 60;
    }).length;

    const periodAttendance = attendance.filter((a) => inPeriod(a.createdAt || a.date));
    const presentCount = periodAttendance.filter((a) => a.status === 'present').length;
    const attendanceRate =
      periodAttendance.length > 0
        ? Math.round((presentCount / periodAttendance.length) * 100)
        : 0;

    const periodAudits = auditLogs.filter((l) => inPeriod(l.createdAt));
    const diplomaAdmins = diplomaMembers.filter((m) => m.role !== 'member' && m.active);
    const activeAssistants = assistants.filter((a) => a.active);
    const pendingJoinReqs = diplomaJoinRequests.filter(
      (r) => r.status === 'new' || r.status === 'under_review'
    ).length;
    const pendingSources = diplomaSources.filter((s) => s.approvalStatus === 'pending_review').length;
    const examApprovedSources = diplomaSources.filter((s) => s.approvedForExams === true).length;

    // Stage breakdown for center
    const stageRows = Array.from(new Set(activeStudents.map((s) => s.stage || 'غير مصنف'))).map(
      (stage) => {
        const stuList = activeStudents.filter((s) => (s.stage || 'غير مصنف') === stage);
        const ids = new Set(stuList.map((s) => s.id));
        const stPaid = periodPayments
          .filter((p) => ids.has(p.studentId))
          .reduce((sum, p) => sum + (Number(p.paidAmount) || Number(p.requiredAmount) || 0), 0);
        const stAttempts = periodAttempts.filter((a) => ids.has(a.studentId));
        const stAvg =
          stAttempts.length > 0
            ? Math.round(
                stAttempts.reduce((acc, a) => {
                  const max = Number(a.maxScore) || 0;
                  const tot = Number(a.totalScore) || 0;
                  return acc + (max > 0 ? (tot / max) * 100 : 0);
                }, 0) / stAttempts.length
              )
            : 0;
        return {
          label: stage,
          studentsCount: stuList.length,
          paidTotal: stPaid,
          attemptsCount: stAttempts.length,
          avgPct: stAvg,
        };
      }
    );

    return {
      activeStudentsCount: activeStudents.length,
      archivedStudentsCount: archivedStudents.length,
      activeGroupsCount: activeGroups.length,
      diplomaMembersCount: diplomaMembers.length,
      diplomaAdminsCount: diplomaAdmins.length,
      activeAssistantsCount: activeAssistants.length,
      totalPaidPeriod,
      totalExpensesPeriod,
      netSurplus,
      pendingPaymentsCount,
      totalPendingDue,
      periodAttemptsCount: periodAttempts.length,
      avgExamPct,
      strugglingAttempts,
      attendanceRate,
      periodAuditsCount: periodAudits.length,
      pendingJoinReqs,
      pendingSources,
      examApprovedSources,
      totalDiplomaSources: diplomaSources.length,
      totalDiplomaExams: diplomaExams.length,
      totalDiplomaAttempts: diplomaAttempts.length,
      totalDiplomaTasks: diplomaTasks.length,
      stageRows,
      diplomaAdmins,
    };
  }, [
    assistants,
    attempts,
    attendance,
    auditLogs,
    diplomaAttempts.length,
    diplomaExams.length,
    diplomaJoinRequests,
    diplomaMembers,
    diplomaSources,
    diplomaTasks.length,
    expenses,
    groups,
    inPeriod,
    payments,
    students,
  ]);

  const periodTitle =
    reportPeriod === 'daily'
      ? 'تقرير اليوم (آخر 24 ساعة)'
      : reportPeriod === 'weekly'
      ? 'التقرير الأسبوعي (آخر 7 أيام)'
      : reportPeriod === 'monthly'
      ? 'التقرير الشهري (آخر 30 يوماً)'
      : 'التقرير الشامل منذ التأسيس';

  const handleExportExcelCsv = () => {
    const rows: string[][] = [
      ['منصة الأستاذ أحمد أبو التعليمية — التقرير التنفيذي', periodTitle, new Date().toLocaleString('ar-EG')],
      [],
      ['المؤشر', 'القيمة', 'ملاحظات'],
      ['الطلاب النشطون بالسنتر', String(analytics.activeStudentsCount), `مؤرشف: ${analytics.archivedStudentsCount}`],
      ['أعضاء الكليات والدبلومة', String(analytics.diplomaMembersCount), `أدمن الكليات: ${analytics.diplomaAdminsCount}`],
      ['المساعدون الإداريون النشطون', String(analytics.activeAssistantsCount), `إجمالي عمليات التدقيق: ${analytics.periodAuditsCount}`],
      ['التحصيل المالي خلال الفترة', `${analytics.totalPaidPeriod} ج.م`, `المصروفات: ${analytics.totalExpensesPeriod} ج.م`],
      ['صافي الفائض المالي', `${analytics.netSurplus} ج.م`, `مستحقات معلقة (${analytics.pendingPaymentsCount}): ${analytics.totalPendingDue} ج.م`],
      ['محاولات الامتحانات', String(analytics.periodAttemptsCount), `متوسط الدرجات: ${analytics.avgExamPct}% | متعثرون (<60%): ${analytics.strugglingAttempts}`],
      ['نسبة الحضور والالتزام', `${analytics.attendanceRate}%`, `مجموعات نشطة: ${analytics.activeGroupsCount}`],
      [],
      ['المرحلة التعليمية', 'عدد الطلاب', 'تحصيل الفترة (ج.م)', 'محاولات الامتحانات', 'متوسط الأداء (%)'],
      ...analytics.stageRows.map((r) => [
        r.label,
        String(r.studentsCount),
        String(r.paidTotal),
        String(r.attemptsCount),
        `${r.avgPct}%`,
      ]),
    ];
    const csvContent =
      '\uFEFF' +
      rows
        .map((row) => row.map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `executive-report-${reportPeriod}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('success', 'تم تصدير التقرير التفصيلي بصيغة Excel (CSV UTF-8).');
  };

  const handleExportWordDoc = () => {
    const html = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="utf-8" />
<title>التقرير التنفيذي للمنصة</title>
<style>
  body { font-family: Tahoma, Arial, sans-serif; direction: rtl; padding: 24px; color: #0f172a; }
  h1 { color: #0A192F; border-bottom: 3px solid #C89B3C; padding-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; }
  th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: right; font-size: 13px; }
  th { background: #0A192F; color: #ffffff; }
</style>
</head>
<body>
  <h1>التقرير التنفيذي الشامل — ${settings.teacherName}</h1>
  <p><strong>النطاق الزمني:</strong> ${periodTitle} | <strong>تاريخ الإصدار:</strong> ${new Date().toLocaleString('ar-EG')}</p>
  <table>
    <tr><th>المؤشر الإداري والأكاديمي</th><th>القيمة</th></tr>
    <tr><td>الطلاب النشطون بالسنتر</td><td>${analytics.activeStudentsCount} (مؤرشف: ${analytics.archivedStudentsCount})</td></tr>
    <tr><td>أعضاء الكليات والدبلومة التربوية</td><td>${analytics.diplomaMembersCount} (أدمن الكليات: ${analytics.diplomaAdminsCount})</td></tr>
    <tr><td>مساعدو الإدارة النشطون</td><td>${analytics.activeAssistantsCount}</td></tr>
    <tr><td>التحصيل المالي خلال الفترة</td><td>${analytics.totalPaidPeriod} ج.م</td></tr>
    <tr><td>المصروفات خلال الفترة</td><td>${analytics.totalExpensesPeriod} ج.م</td></tr>
    <tr><td>صافي الفائض المالي</td><td>${analytics.netSurplus} ج.م</td></tr>
    <tr><td>مستحقات قيد التحصيل</td><td>${analytics.totalPendingDue} ج.م (${analytics.pendingPaymentsCount} فاتورة)</td></tr>
    <tr><td>متوسط أداء الامتحانات</td><td>${analytics.avgExamPct}% (من ${analytics.periodAttemptsCount} محاولة — تعثر: ${analytics.strugglingAttempts})</td></tr>
    <tr><td>نسبة الحضور</td><td>${analytics.attendanceRate}%</td></tr>
    <tr><td>المصادر المعتمدة للامتحانات</td><td>${analytics.examApprovedSources} من أصل ${analytics.totalDiplomaSources}</td></tr>
  </table>
  <h2>توزيع المراحل التعليمية</h2>
  <table>
    <tr><th>المرحلة</th><th>الطلاب</th><th>التحصيل</th><th>المحاولات</th><th>المتوسط</th></tr>
    ${analytics.stageRows
      .map(
        (r) =>
          `<tr><td>${r.label}</td><td>${r.studentsCount}</td><td>${r.paidTotal} ج.م</td><td>${r.attemptsCount}</td><td>${r.avgPct}%</td></tr>`
      )
      .join('')}
  </table>
</body>
</html>`;
    const blob = new Blob(['\uFEFF', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `executive-report-${reportPeriod}-${new Date().toISOString().slice(0, 10)}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify('success', 'تم تصدير التقرير بصيغة Word (.doc) جاهز للطباعة والتعديل.');
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    setBusyActionId(alertId);
    try {
      await acknowledgeSecurityAlert(alertId);
      setSecurityAlerts((prev) =>
        prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a))
      );
      notify('success', 'تمت مراجعة التنبيه الأمني وتوثيقه.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تحديث التنبيه.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRestoreDeleted = async (rec: DeletedRecordEntry) => {
    setBusyActionId(rec.id);
    try {
      const res = await restoreDeletedRecordAsOwner(rec);
      setDeletedRecords((prev) => prev.filter((item) => item.id !== rec.id));
      setSelectedTrashIds((prev) => {
        const next = new Set(prev);
        next.delete(rec.id);
        return next;
      });
      onRefresh();
      notify(
        'success',
        res.restoredLinkedCount > 0
          ? `تمت استعادة "${rec.title}" مع ${res.restoredLinkedCount} سجل مرتبط من السلة الموحدة بنجاح.`
          : `تمت استعادة "${rec.title}" من سلة المحذوفات بنجاح.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر استعادة السجل.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handlePermanentTrashDelete = async (rec: DeletedRecordEntry) => {
    setBusyActionId(rec.id);
    try {
      await permanentlyDeleteTrashRecordAsOwner(rec.id, rec.title);
      setDeletedRecords((prev) => prev.filter((item) => item.id !== rec.id));
      setSelectedTrashIds((prev) => {
        const next = new Set(prev);
        next.delete(rec.id);
        return next;
      });
      setConfirmTrashDeleteId(null);
      notify('success', `تم مسح "${rec.title}" نهائياً من السلة.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر مسح السجل.');
    } finally {
      setBusyActionId(null);
    }
  };

  const rootCandidateItems = useMemo(() => {
    const q = rootPurgeSearch.trim().toLowerCase();
    let list: Array<{ id: string; title: string; subtitle: string }> = [];
    if (rootPurgeType === 'student') {
      list = students.map((s) => ({
        id: s.id,
        title: s.fullName,
        subtitle: `${s.stage} · ${s.grade}${s.isArchived ? ' (مؤرشف)' : ''}`,
      }));
    } else if (rootPurgeType === 'group') {
      list = groups.map((g) => ({
        id: g.id,
        title: g.name,
        subtitle: `${g.grade} · ${g.subject}`,
      }));
    } else if (rootPurgeType === 'exam') {
      list = exams.map((ex) => ({
        id: ex.id,
        title: ex.title,
        subtitle: `${ex.grade} · ${ex.subject}`,
      }));
    } else if (rootPurgeType === 'library_item') {
      list = libraryItems.map((lib) => ({
        id: lib.id,
        title: lib.title,
        subtitle: `${lib.grade} · ${lib.subject} (${lib.contentType})`,
      }));
    } else if (rootPurgeType === 'curriculum_entry') {
      list = curriculumEntries.map((ce) => ({
        id: ce.id,
        title: ce.lesson,
        subtitle: `${ce.grade} · ${ce.subject} · ${ce.unit}`,
      }));
    } else if (rootPurgeType === 'curriculum_notebook') {
      list = curriculumNotebooks.map((nb) => ({
        id: nb.id,
        title: nb.title,
        subtitle: `${nb.grade} · ${nb.subject}`,
      }));
    } else if (rootPurgeType === 'generated_product') {
      list = generatedProducts.map((gp) => ({
        id: gp.id,
        title: gp.title,
        subtitle: `${gp.grade} · ${gp.subject}`,
      }));
    } else if (rootPurgeType === 'announcement') {
      list = announcements.map((ann) => ({
        id: ann.id,
        title: ann.title,
        subtitle: `${ann.category} · ${ann.createdAt.slice(0, 10)}`,
      }));
    } else if (rootPurgeType === 'diploma_member') {
      list = diplomaMembers.map((m) => ({
        id: m.uid,
        title: m.displayName,
        subtitle: `${m.departmentName || 'الدبلومة التربوية'} · ${ROLE_LABELS[m.role] || m.role}`,
      }));
    }
    if (!q) return list;
    return list.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
    );
  }, [
    rootPurgeType,
    rootPurgeSearch,
    students,
    groups,
    exams,
    libraryItems,
    curriculumEntries,
    curriculumNotebooks,
    generatedProducts,
    announcements,
    diplomaMembers,
  ]);

  const selectedRootCandidate = useMemo(
    () => rootCandidateItems.find((x) => x.id === rootPurgeTargetId) || null,
    [rootCandidateItems, rootPurgeTargetId]
  );

  const handleScanRootDependencies = async () => {
    if (!rootPurgeTargetId) {
      notify('error', 'اختر العنصر المطلوب فحص ارتباطاته أولاً.');
      return;
    }
    setScanningRoots(true);
    setConfirmRootPurgeStep(false);
    try {
      const preview = await previewRootDependenciesAsOwner(rootPurgeType, rootPurgeTargetId);
      setRootPreview(preview);
      notify(
        'info',
        preview.totalLinkedDocs > 0
          ? `تم العثور على ${preview.totalLinkedDocs} سجل مرتبط في الجذور السحابية.`
          : 'العنصر مستقل دون سجلات فرعية مرتبطة — جاهز للإزالة الفورية.'
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر فحص الارتباطات.');
    } finally {
      setScanningRoots(false);
    }
  };

  const handleExecuteRootPurge = async () => {
    if (!selectedRootCandidate) return;
    setPurgingRoots(true);
    try {
      const res = await purgeEntityFromRootsAsOwner({
        entityType: rootPurgeType,
        entityId: selectedRootCandidate.id,
        title: selectedRootCandidate.title,
        subtitle: selectedRootCandidate.subtitle,
        keepUnifiedBackup: rootKeepBackup,
      });
      setRootPurgeTargetId('');
      setRootPreview(null);
      setConfirmRootPurgeStep(false);
      await loadOwnerSecurityData();
      onRefresh();
      notify(
        'success',
        `تمت الإزالة من الجذور (${res.deletedCount} سجل)${res.backedUpToTrash ? ' مع حفظ حزمة استعادة كاملة في سلة المحذوفات الموحدة' : ' نهائياً دون نسخة'}.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تنفيذ الحذف الجذري.');
    } finally {
      setPurgingRoots(false);
    }
  };

  const filteredDeletedRecords = useMemo(() => {
    const q = trashSearch.trim().toLowerCase();
    return deletedRecords.filter((rec) => {
      if (trashFilterType !== 'all') {
        if (trashFilterType === 'library_curriculum') {
          if (
            !['library_item', 'libraryItem', 'curriculum_entry', 'curriculum_notebook', 'generated_product', 'poster_deck'].includes(
              rec.entityType
            )
          ) {
            return false;
          }
        } else if (trashFilterType === 'diploma') {
          if (!['diploma_member', 'diploma_source', 'diploma_task'].includes(rec.entityType)) {
            return false;
          }
        } else if (rec.entityType !== trashFilterType) {
          return false;
        }
      }
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        (rec.subtitle || '').toLowerCase().includes(q) ||
        (rec.deletedByName || '').toLowerCase().includes(q)
      );
    });
  }, [deletedRecords, trashFilterType, trashSearch]);

  const handleBulkRestoreSelectedTrash = async () => {
    const targets = filteredDeletedRecords.filter((r) => selectedTrashIds.has(r.id));
    if (targets.length === 0) return;
    setBusyActionId('bulk_restore');
    let okCount = 0;
    try {
      for (const rec of targets) {
        await restoreDeletedRecordAsOwner(rec);
        okCount += 1;
      }
      setDeletedRecords((prev) => prev.filter((r) => !selectedTrashIds.has(r.id)));
      setSelectedTrashIds(new Set());
      onRefresh();
      notify('success', `تمت استعادة ${okCount} عنصر من السلة الموحدة بنجاح.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر استعادة بعض العناصر.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleBulkDeleteSelectedTrash = async () => {
    const targets = filteredDeletedRecords.filter((r) => selectedTrashIds.has(r.id));
    if (targets.length === 0) return;
    setBusyActionId('bulk_delete');
    try {
      const count = await permanentlyDeleteTrashRecordsBatchAsOwner(
        targets.map((t) => ({ id: t.id, title: t.title }))
      );
      setDeletedRecords((prev) => prev.filter((r) => !selectedTrashIds.has(r.id)));
      setSelectedTrashIds(new Set());
      setConfirmBulkTrashDelete(false);
      notify('success', `تم المسح النهائي لعدد ${count} سجل من سلة المحذوفات الموحدة.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر المسح الجماعي.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setBusyActionId(sessionId);
    try {
      await revokeDeviceSessionAsOwner(sessionId);
      setActiveSessions((prev) =>
        prev.map((s) =>
          s.sessionId === sessionId ? { ...s, revokedAt: new Date().toISOString() } : s
        )
      );
      notify('success', 'تم إنهاء جلسة الجهاز بنجاح — سيُطلب منه إعادة الدخول.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر إنهاء الجلسة.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleRevokeAllOthers = async () => {
    setBusyActionId('revoke_all');
    try {
      const count = await revokeAllOtherSessionsAsOwner(settings, currentSessionId);
      await loadOwnerSecurityData();
      onRefresh();
      notify(
        'success',
        `تم تسجيل الخروج الإجباري لجميع الأجهزة الأخرى (${count} جلسة منتهية) مع إبقاء جهازك الحالي نشطاً.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تنفيذ الخروج الجماعي.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCreateVerifiedBackupNow = async () => {
    setBusyActionId('manual_backup');
    try {
      const { rawJson, meta } = await createAndVerifyBackupSnapshot({
        trigger: 'manual',
        scope: 'all',
      });
      await savePlatformSettings({
        ...settings,
        lastAutoBackupAt: meta.createdAt,
        updatedAt: meta.createdAt,
      });
      const blob = new Blob([rawJson], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `mr-aboo-verified-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      await loadOwnerSecurityData();
      onRefresh();
      notify(
        meta.integrityStatus === 'verified' ? 'success' : 'error',
        meta.integrityStatus === 'verified'
          ? `تم إنشاء النسخة الاحتياطية وفحص سلامتها (${meta.recordCount} سجل • البصمة ${meta.checksum}).`
          : 'تم رصد خلل في سلامة النسخة الاحتياطية وتسجيل تنبيه أمني.'
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر إنشاء النسخة الاحتياطية.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCheckUploadedBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = verifyBackupIntegrity(text);
      setIntegrityCheckResult({
        fileName: file.name,
        ...res,
      });
      notify(
        res.valid ? 'success' : 'error',
        res.valid
          ? `ملف النسخة الاحتياطية سليم (${res.recordCount} سجل في ${res.collections} مجموعة).`
          : res.error || 'ملف النسخة الاحتياطية تالف.'
      );
    } catch {
      notify('error', 'تعذر قراءة الملف المحدد.');
    }
    e.target.value = '';
  };

  const handleToggleDepartmentChat = async (deptId: string, deptName: string) => {
    const prevList = settings.disabledChatDepartmentIds || [];
    const exists = prevList.includes(deptId);
    const nextList = exists ? prevList.filter((id) => id !== deptId) : [...prevList, deptId];
    setBusyActionId(`chat_${deptId}`);
    try {
      await savePlatformSettings({
        ...settings,
        disabledChatDepartmentIds: nextList,
        updatedAt: new Date().toISOString(),
      });
      onRefresh();
      notify(
        'success',
        exists
          ? `تم تفعيل المحادثة الجماعية لقسم "${deptName}".`
          : `تم تعطيل المحادثة الجماعية لقسم "${deptName}" بواسطة المالك.`
      );
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر تحديث إعداد المحادثة.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleToggleSettingFlag = async (
    field: 'autoBackupEnabled' | 'aiStrictSourceDefault',
    nextVal: boolean,
    label: string
  ) => {
    setBusyActionId(`flag_${field}`);
    try {
      await savePlatformSettings({
        ...settings,
        [field]: nextVal,
        updatedAt: new Date().toISOString(),
      });
      onRefresh();
      notify('success', `تم ${nextVal ? 'تفعيل' : 'إيقاف'} "${label}".`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'تعذر حفظ الإعداد.');
    } finally {
      setBusyActionId(null);
    }
  };

  const filteredAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    const sorted = [...auditLogs].sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    if (!q) return sorted.slice(0, 60);
    return sorted
      .filter(
        (l) =>
          (l.action || '').toLowerCase().includes(q) ||
          (l.summary || '').toLowerCase().includes(q) ||
          (l.actorEmail || '').toLowerCase().includes(q)
      )
      .slice(0, 60);
  }, [auditLogs, auditSearch]);

  const unacknowledgedAlertsCount = securityAlerts.filter((a) => !a.acknowledged).length;

  const tabs: Array<{ id: CommandCenterTab; label: string; badge?: number; icon: React.ReactNode }> = [
    {
      id: 'reports',
      label: 'التحليلات والتقارير',
      icon: <FileSpreadsheet className="w-4 h-4" />,
    },
    {
      id: 'members_preview',
      label: 'الأعضاء والمعاينة الشاملة',
      badge: analytics.activeAssistantsCount + analytics.diplomaAdminsCount,
      icon: <Eye className="w-4 h-4" />,
    },
    {
      id: 'security',
      label: 'الأمان والمحذوفات والجلسات',
      badge: unacknowledgedAlertsCount + deletedRecords.length,
      icon: <ShieldAlert className="w-4 h-4" />,
    },
    {
      id: 'backup_ops',
      label: 'النسخ الاحتياطي والتشغيل',
      badge: pendingOps.length || undefined,
      icon: <Database className="w-4 h-4" />,
    },
    {
      id: 'governance',
      label: 'التحكم المركزي والذكاء',
      icon: <Lock className="w-4 h-4" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Command Header */}
      <div className="rounded-2xl border border-[#C89B3C]/40 bg-[#0A192F] text-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#D4AF37]">
              <ShieldCheck className="w-4 h-4" />
              <span>مركز القيادة والتحكم المركزي — حصري للمالك الرئيسي</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-display font-bold">
              غرفة إدارة المنصة والأمان والتقارير الشاملة
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              إشراف كامل على التقارير التنفيذية، معاينة رتب الأدمن والمساعدين، سلة المحذوفات السحابية، إدارة الأجهزة النشطة، فحص سلامة النسخ الاحتياطية، والتحكم في محادثات الأقسام.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() => void loadOwnerSecurityData()}
              disabled={loadingSecurity}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800/70 hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#D4AF37] ${loadingSecurity ? 'animate-spin' : ''}`} />
              <span>تحديث السجلات</span>
            </button>
            <button
              type="button"
              onClick={handleCreateVerifiedBackupNow}
              disabled={busyActionId === 'manual_backup'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#b5892f] text-[#0A192F] px-4 py-2 text-xs font-bold transition-colors disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {busyActionId === 'manual_backup'
                  ? 'جاري النسخ والفحص...'
                  : 'نسخة احتياطية مفحوصة الآن'}
              </span>
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-700/80 pt-4 no-print">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#C89B3C] text-[#0A192F]'
                    : 'bg-slate-800/60 text-slate-200 hover:bg-slate-800'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-mono ${
                      active ? 'bg-[#0A192F] text-[#D4AF37]' : 'bg-slate-700 text-slate-100'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: ANALYTICS & EXECUTIVE REPORTS */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">نطاق التقرير:</span>
              {(
                [
                  { id: 'daily', label: 'يومي (24 ساعة)' },
                  { id: 'weekly', label: 'أسبوعي (7 أيام)' },
                  { id: 'monthly', label: 'شهري (30 يوماً)' },
                  { id: 'all', label: 'شامل' },
                ] as Array<{ id: ReportPeriod; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setReportPeriod(p.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition-colors ${
                    reportPeriod === p.id
                      ? 'border-[#0A192F] bg-[#0A192F] text-[#D4AF37]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={handleExportExcelCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 px-3 py-1.5 text-xs font-bold hover:bg-emerald-100"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>تصدير Excel</span>
              </button>
              <button
                type="button"
                onClick={handleExportWordDoc}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-600/40 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 px-3 py-1.5 text-xs font-bold hover:bg-blue-100"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>تصدير Word</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3 py-1.5 text-xs font-bold hover:bg-[#102A43]"
              >
                <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>طباعة / PDF</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">طلاب السنتر والكليات</p>
              <p className="text-2xl font-display font-bold text-slate-900 dark:text-white tabular-nums">
                {analytics.activeStudentsCount + analytics.diplomaMembersCount}
              </p>
              <p className="text-[11px] text-slate-500">
                {analytics.activeStudentsCount} بالسنتر • {analytics.diplomaMembersCount} بالكليات •{' '}
                {analytics.activeGroupsCount} مجموعة
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">الأداء الأكاديمي والحضور</p>
              <p className="text-2xl font-display font-bold text-slate-900 dark:text-white tabular-nums">
                {analytics.avgExamPct}%
              </p>
              <p className="text-[11px] text-slate-500">
                {analytics.periodAttemptsCount} محاولة • تعثر (&lt;60%): {analytics.strugglingAttempts} • حضور{' '}
                {analytics.attendanceRate}%
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">الإدارة المالية للفترة</p>
              <p className="text-2xl font-display font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {analytics.netSurplus.toLocaleString('ar-EG')} ج.م
              </p>
              <p className="text-[11px] text-slate-500">
                محصّل: {analytics.totalPaidPeriod} • مصروف: {analytics.totalExpensesPeriod} • معلق:{' '}
                {analytics.totalPendingDue}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">نشاط الأدمن والاعتماد</p>
              <p className="text-2xl font-display font-bold text-slate-900 dark:text-white tabular-nums">
                {analytics.periodAuditsCount}
              </p>
              <p className="text-[11px] text-slate-500">
                عملية مسجلة • {analytics.activeAssistantsCount + analytics.diplomaAdminsCount} مسؤول نشط •{' '}
                {analytics.pendingSources} مرجع قيد المراجعة
              </p>
            </div>
          </div>

          {/* Stage Distribution Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                توزيع المراحل والأداء والتحصيل ({periodTitle})
              </h3>
              <span className="text-[11px] text-slate-500">{analytics.stageRows.length} مرحلة</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 font-bold">
                  <tr>
                    <th className="px-4 py-2.5">المرحلة التعليمية</th>
                    <th className="px-4 py-2.5">عدد الطلاب</th>
                    <th className="px-4 py-2.5">التحصيل خلال الفترة</th>
                    <th className="px-4 py-2.5">محاولات الامتحان</th>
                    <th className="px-4 py-2.5">متوسط الدرجات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {analytics.stageRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        لا توجد بيانات طلاب نشطة لعرضها حالياً.
                      </td>
                    </tr>
                  ) : (
                    analytics.stageRows.map((row) => (
                      <tr key={row.label} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-white">{row.label}</td>
                        <td className="px-4 py-2.5 tabular-nums">{row.studentsCount}</td>
                        <td className="px-4 py-2.5 tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                          {row.paidTotal.toLocaleString('ar-EG')} ج.م
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">{row.attemptsCount}</td>
                        <td className="px-4 py-2.5 tabular-nums font-bold">{row.avgPct}%</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MEMBERS & GLOBAL ROLE PREVIEW */}
      {activeTab === 'members_preview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Center Assistants */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#C89B3C]" />
                  <span>مساعدو إدارة السنتر ({assistants.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  عاين المنصة تماماً كما يراها أي مساعد مع احترام نطاق مراحله وصلاحياته.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('settings', 'assistants')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                تعديل الصلاحيات
              </button>
            </div>

            {assistants.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
                لا يوجد مساعدون مسجلون في إدارة السنتر بعد. يمكنك ترقية أي حساب من ملفه أو من الإعدادات.
              </div>
            ) : (
              <div className="space-y-2.5">
                {assistants.map((asst) => (
                  <div
                    key={asst.uid}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {asst.displayName}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            asst.active
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {asst.active ? 'نشط' : 'موقوف'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate font-mono">{asst.email}</p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        الصلاحيات: {asst.permissions?.length || 0} | النطاق:{' '}
                        {asst.scopedStages && asst.scopedStages.length > 0
                          ? asst.scopedStages.join('، ')
                          : 'جميع المراحل'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPreviewCenterAssistant(asst.uid)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-3.5 py-2 text-xs font-bold shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>معاينة حية كمساعد</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Diploma / Colleges Admins */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#C89B3C]" />
                  <span>أدمن الكليات والدبلومة التربوية ({analytics.diplomaAdmins.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  معاينة فورية لزاوية رؤية كل أدمن قسم أو مسار أو مقرر داخل ركن الكليات.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('teacher_diploma')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                فتح ركن الكليات
              </button>
            </div>

            {analytics.diplomaAdmins.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
                لا يوجد أدمن فرعيون مضافون في ركن الكليات بعد.
              </div>
            ) : (
              <div className="space-y-2.5">
                {analytics.diplomaAdmins.map((m) => (
                  <div
                    key={m.uid}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                          {m.displayName}
                        </span>
                        <span className="rounded-md bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 text-[10px] font-bold">
                          {ROLE_LABELS[m.role] || m.role}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {m.departmentName || 'التربية العامة'} {m.trackName ? `• ${m.trackName}` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        صلاحيات فرعية: {m.adminPermissions?.length || 'الافتراضية'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPreviewDiplomaMember(m.uid)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-3.5 py-2 text-xs font-bold shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>معاينة حية كأدمن</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SECURITY ALERTS, CLOUD RECYCLE BIN, SESSIONS & AUDIT LOG */}
      {activeTab === 'security' && (
        <div className="space-y-6">
          {/* Security Alerts */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                <span>التنبيهات الأمنية الحساسة ({securityAlerts.length})</span>
              </h3>
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                غير مراجَع: {unacknowledgedAlertsCount}
              </span>
            </div>
            {securityAlerts.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                لا توجد تنبيهات أمنية مسجلة حتى الآن — يتم التوثيق تلقائياً عند تغيير الصلاحيات أو الحذف أو دمج الطلاب.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {securityAlerts.slice(0, 30).map((alert) => (
                  <div
                    key={alert.id}
                    className={`rounded-xl border p-3 flex flex-wrap items-start justify-between gap-3 ${
                      alert.acknowledged
                        ? 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/30 opacity-75'
                        : alert.severity === 'critical' || alert.severity === 'high'
                        ? 'border-rose-300 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/20'
                        : 'border-amber-300 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-xs text-slate-900 dark:text-white">
                          {alert.title}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {new Date(alert.createdAt).toLocaleString('ar-EG')}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{alert.details}</p>
                      <p className="text-[10px] text-slate-500">بواسطة: {alert.actorName}</p>
                    </div>
                    {!alert.acknowledged ? (
                      <button
                        type="button"
                        disabled={busyActionId === alert.id}
                        onClick={() => void handleAcknowledgeAlert(alert.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1.5 text-[11px] font-bold shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>تمت المراجعة</span>
                      </button>
                    ) : (
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                        مُراجَع ✓
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Active Devices / Sessions Registry */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-[#C89B3C]" />
                  <span>الأجهزة والجلسات المسجلة ({activeSessions.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  تتبّع الأجهزة المفتوحة للحسابات الإدارية والطلاب مع إمكانية إنهاء أي جلسة فوراً.
                </p>
              </div>
              <button
                type="button"
                disabled={busyActionId === 'revoke_all'}
                onClick={() => void handleRevokeAllOthers()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-60"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {busyActionId === 'revoke_all'
                    ? 'جاري الإنهاء...'
                    : 'تسجيل الخروج من جميع الأجهزة الأخرى'}
                </span>
              </button>
            </div>

            {activeSessions.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">لا توجد جلسات مسجلة بعد.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
                {activeSessions.slice(0, 30).map((sess) => {
                  const isCurrent = sess.sessionId === currentSessionId;
                  const revoked = Boolean(sess.revokedAt);
                  const isMobile = (sess.deviceLabel || '').includes('محمول');
                  return (
                    <div
                      key={sess.sessionId}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                        revoked
                          ? 'border-slate-200 dark:border-slate-800 opacity-60'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                          {isMobile ? <Smartphone className="w-4 h-4" /> : <Laptop className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-xs text-slate-900 dark:text-white truncate">
                              {sess.displayName}
                            </span>
                            {isCurrent && (
                              <span className="rounded bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 text-[10px] font-bold">
                                هذا الجهاز
                              </span>
                            )}
                            {revoked && (
                              <span className="rounded bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 text-[10px] font-bold">
                                منتهية
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300">
                            {sess.roleLabel} • {sess.deviceLabel}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            آخر نشاط: {new Date(sess.lastActiveAt).toLocaleString('ar-EG')}
                          </p>
                        </div>
                      </div>
                      {!isCurrent && !revoked && (
                        <button
                          type="button"
                          disabled={busyActionId === sess.sessionId}
                          onClick={() => void handleRevokeSession(sess.sessionId)}
                          className="rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold shrink-0"
                        >
                          إنهاء
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Root Cascading Purge Center */}
          <div className="rounded-2xl border border-rose-300/70 dark:border-rose-900/60 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-rose-600" />
                  <span>مركز الحذف والإزالة الشاملة من الجذور (Cascade Root Purge)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                  افحص جميع السجلات المرتبطة (حضور، مدفوعات، امتحانات، بوابة، حصص جدول) قبل الحذف، ثم أزل العنصر وجذوره بضغطة واحدة مع خيار الاحتفاظ بنسخة موحدة للاستعادة.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3 py-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={rootKeepBackup}
                  onChange={(e) => setRootKeepBackup(e.target.checked)}
                  className="rounded border-slate-300 accent-[#0A192F]"
                />
                <span className="font-semibold">حفظ حزمة استعادة في السلة الموحدة</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
              <div className="md:col-span-3">
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">نوع العنصر</label>
                <select
                  value={rootPurgeType}
                  onChange={(e) => {
                    setRootPurgeType(e.target.value as RootPurgeEntityType);
                    setRootPurgeTargetId('');
                    setRootPreview(null);
                    setConfirmRootPurgeStep(false);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                >
                  <option value="student">طالب سنتر ({students.length})</option>
                  <option value="group">مجموعة دراسية ({groups.length})</option>
                  <option value="exam">امتحان إلكتروني ({exams.length})</option>
                  <option value="library_item">محتوى مكتبة ({libraryItems.length})</option>
                  <option value="curriculum_entry">درس منهج ({curriculumEntries.length})</option>
                  <option value="curriculum_notebook">مذكرة رئيسية ({curriculumNotebooks.length})</option>
                  <option value="generated_product">مخرج إنتاج ذكي ({generatedProducts.length})</option>
                  <option value="announcement">إعلان ({announcements.length})</option>
                  <option value="diploma_member">عضو دبلومة/كليات ({diplomaMembers.length})</option>
                </select>
              </div>
              <div className="md:col-span-4">
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">تصفية سريعة</label>
                <input
                  type="text"
                  value={rootPurgeSearch}
                  onChange={(e) => setRootPurgeSearch(e.target.value)}
                  placeholder="ابحث بالاسم أو الصف..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">اختر السجل المطلوب</label>
                <div className="flex items-center gap-2">
                  <select
                    value={rootPurgeTargetId}
                    onChange={(e) => {
                      setRootPurgeTargetId(e.target.value);
                      setRootPreview(null);
                      setConfirmRootPurgeStep(false);
                    }}
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    <option value="">— اختر العنصر ({rootCandidateItems.length}) —</option>
                    {rootCandidateItems.slice(0, 120).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} ({item.subtitle})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!rootPurgeTargetId || scanningRoots}
                    onClick={() => void handleScanRootDependencies()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-3.5 py-2 font-bold disabled:opacity-50 whitespace-nowrap"
                  >
                    <Search className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>{scanningRoots ? 'جاري الفحص...' : 'فحص الجذور'}</span>
                  </button>
                </div>
              </div>
            </div>

            {selectedRootCandidate && rootPreview && rootPreview.entityId === selectedRootCandidate.id && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      نتائج فحص جذور «{selectedRootCandidate.title}»
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      إجمالي السجلات المرتبطة المكتشفة: <strong className="tabular-nums">{rootPreview.totalLinkedDocs}</strong>
                      {rootPreview.unlinksNeeded > 0 && ` · وفك ارتباط ${rootPreview.unlinksNeeded} طالب من المجموعة`}
                    </p>
                  </div>
                  {!confirmRootPurgeStep ? (
                    <button
                      type="button"
                      onClick={() => setConfirmRootPurgeStep(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 font-bold whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>إزالة من الجذور الآن</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={purgingRoots}
                        onClick={() => void handleExecuteRootPurge()}
                        className="rounded-xl bg-rose-700 hover:bg-rose-800 text-white px-4 py-2 font-bold disabled:opacity-60 whitespace-nowrap"
                      >
                        {purgingRoots
                          ? 'جاري التنفيذ...'
                          : rootKeepBackup
                          ? 'تأكيد الإزالة مع حفظ نسخة بالسلة'
                          : 'تأكيد الحذف النهائي بلا نسخة'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRootPurgeStep(false)}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold"
                      >
                        تراجع
                      </button>
                    </div>
                  )}
                </div>

                {rootPreview.breakdown.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {rootPreview.breakdown.map((b) => (
                      <span
                        key={b.collection}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <span>{b.label}</span>
                        <span className="font-mono font-bold text-rose-600 tabular-nums">{b.count}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Unified Cloud Recycle Bin */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ArchiveRestore className="w-4 h-4 text-[#C89B3C]" />
                  <span>سلة المحذوفات السحابية الموحدة ({deletedRecords.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  كل سجل أو حزمة جذور تُحذف من المنصة أو المكتبة أو مركز المناهج تُحفظ هنا سحابياً للاستعادة الفورية أو المسح النهائي.
                </p>
              </div>
              {deletedRecords.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  {filteredDeletedRecords.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const allSelected =
                          filteredDeletedRecords.length > 0 &&
                          filteredDeletedRecords.every((r) => selectedTrashIds.has(r.id));
                        if (allSelected) {
                          setSelectedTrashIds(new Set());
                        } else {
                          setSelectedTrashIds(new Set(filteredDeletedRecords.map((r) => r.id)));
                        }
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {filteredDeletedRecords.length > 0 &&
                      filteredDeletedRecords.every((r) => selectedTrashIds.has(r.id))
                        ? 'إلغاء التحديد'
                        : 'تحديد المعروض'}
                    </button>
                  )}
                  {selectedTrashIds.size > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={busyActionId === 'bulk_restore'}
                        onClick={() => void handleBulkRestoreSelectedTrash()}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>استعادة المحدد ({selectedTrashIds.size})</span>
                      </button>
                      {confirmBulkTrashDelete ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyActionId === 'bulk_delete'}
                            onClick={() => void handleBulkDeleteSelectedTrash()}
                            className="rounded-lg bg-rose-600 text-white px-3 py-1.5 text-xs font-bold"
                          >
                            تأكيد مسح ({selectedTrashIds.size}) نهائياً
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkTrashDelete(false)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmBulkTrashDelete(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 px-3 py-1.5 text-xs font-bold"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>مسح المحدد نهائياً</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {deletedRecords.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all', label: 'الكل' },
                    { id: 'student', label: 'الطلاب' },
                    { id: 'group', label: 'المجموعات' },
                    { id: 'exam', label: 'الامتحانات' },
                    { id: 'library_curriculum', label: 'المكتبة والمناهج' },
                    { id: 'announcement', label: 'الإعلانات' },
                    { id: 'diploma', label: 'الكليات والدبلومة' },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTrashFilterType(f.id)}
                      className={`rounded-lg px-2.5 py-1 font-bold border transition-colors ${
                        trashFilterType === f.id
                          ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2" />
                  <input
                    type="text"
                    value={trashSearch}
                    onChange={(e) => setTrashSearch(e.target.value)}
                    placeholder="بحث في السلة..."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}

            {filteredDeletedRecords.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                {deletedRecords.length === 0
                  ? 'سلة المحذوفات السحابية فارغة حالياً.'
                  : 'لا توجد عناصر تطابق التصفية الحالية في السلة.'}
              </p>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {filteredDeletedRecords.map((rec) => {
                  const checked = selectedTrashIds.has(rec.id);
                  return (
                    <div
                      key={rec.id}
                      className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                        checked
                          ? 'border-[#C89B3C] bg-amber-50/30 dark:bg-amber-950/15'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedTrashIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(rec.id)) next.delete(rec.id);
                              else next.add(rec.id);
                              return next;
                            })
                          }
                          className="mt-1 rounded border-slate-300 accent-[#0A192F]"
                        />
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                              {ENTITY_LABELS[rec.entityType] || rec.entityType}
                            </span>
                            {rec.isCascadeBundle && (
                              <span className="rounded bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold tabular-nums">
                                حزمة جذور (+{rec.linkedRecordsCount || 0} مرتبط)
                              </span>
                            )}
                            <span className="font-bold text-xs text-slate-900 dark:text-white">
                              {rec.title}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {rec.subtitle ? `${rec.subtitle} • ` : ''}حذفه: {rec.deletedByName} في{' '}
                            {new Date(rec.deletedAt).toLocaleString('ar-EG')}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyActionId === rec.id}
                          onClick={() => void handleRestoreDeleted(rec)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>استعادة</span>
                        </button>
                        {confirmTrashDeleteId === rec.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyActionId === rec.id}
                              onClick={() => void handlePermanentTrashDelete(rec)}
                              className="rounded-lg bg-rose-600 text-white px-2.5 py-1.5 text-[11px] font-bold"
                            >
                              تأكيد المسح
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmTrashDeleteId(null)}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-[11px]"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmTrashDeleteId(rec.id)}
                            className="rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 p-1.5 hover:bg-rose-50"
                            title="مسح نهائي"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Comprehensive Audit Log Search */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                سجل المراقبة والعمليات الشامل ({auditLogs.length})
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="بحث بالإجراء أو اسم المنفذ..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-3 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredAudits.map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">{log.action}: </span>
                    <span className="text-slate-600 dark:text-slate-300">{log.summary}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {log.actorEmail} • {new Date(log.createdAt).toLocaleString('ar-EG')}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BACKUPS, INTEGRITY & REAL OPS TELEMETRY */}
      {activeTab === 'backup_ops' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
              <p className="text-[11px] font-bold text-slate-500">عمليات القراءة / الكتابة (الجلسة)</p>
              <p className="text-xl font-display font-bold text-slate-900 dark:text-white tabular-nums">
                {cloudOps.reads} / {cloudOps.writes}
              </p>
              <p className="text-[11px] text-slate-500">استرداد من الكاش: {cloudOps.cacheHits}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
              <p className="text-[11px] font-bold text-slate-500">حجم التخزين المحلي (Local)</p>
              <p className="text-xl font-display font-bold text-slate-900 dark:text-white tabular-nums">
                {localCacheKb} KB
              </p>
              <p className="text-[11px] text-slate-500">
                الحالة الآن: {isOnline ? 'متصل بالسحابة' : 'وضع Offline نشط'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
              <p className="text-[11px] font-bold text-slate-500">عمليات معلقة للمزامنة</p>
              <p className="text-xl font-display font-bold text-slate-900 dark:text-white tabular-nums">
                {pendingOps.length}
              </p>
              <button
                type="button"
                onClick={() => void onManualSync()}
                className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] underline"
              >
                مزامنة الآن
              </button>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
              <p className="text-[11px] font-bold text-slate-500">آخر نسخة احتياطية مفحوصة</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {settings.lastAutoBackupAt
                  ? new Date(settings.lastAutoBackupAt).toLocaleString('ar-EG')
                  : 'لم تُسجّل بعد'}
              </p>
              <p className="text-[11px] text-slate-500">
                تلقائي كل 24 ساعة: {settings.autoBackupEnabled !== false ? 'مفعّل' : 'موقوف'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-[#C89B3C]" />
                  <span>فحص سلامة النسخ الاحتياطية والجدولة التلقائية</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  توليد لقطة احتياطية كاملة مع بصمة تحقق Checksum وفحص أي ملف JSON للتأكد من عدم تلفه.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyActionId === 'flag_autoBackupEnabled'}
                  onClick={() =>
                    void handleToggleSettingFlag(
                      'autoBackupEnabled',
                      settings.autoBackupEnabled === false,
                      'النسخ الاحتياطي التلقائي كل 24 ساعة'
                    )
                  }
                  className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                    settings.autoBackupEnabled !== false
                      ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600'
                  }`}
                >
                  {settings.autoBackupEnabled !== false
                    ? 'النسخ التلقائي 24س: مفعّل ✓'
                    : 'النسخ التلقائي 24س: متوقف'}
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>فحص سلامة ملف JSON</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleCheckUploadedBackupFile(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {integrityCheckResult && (
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                  integrityCheckResult.valid
                    ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-200'
                    : 'border-rose-300 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                }`}
              >
                <p className="font-bold flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4" />
                  <span>
                    نتيجة فحص «{integrityCheckResult.fileName}»:{' '}
                    {integrityCheckResult.valid ? 'سليم وصالح للاستعادة' : 'تالف أو غير صالح'}
                  </span>
                </p>
                <p className="font-mono text-[11px]">
                  Checksum: {integrityCheckResult.checksum} | المجموعات: {integrityCheckResult.collections} |
                  السجلات: {integrityCheckResult.recordCount}
                </p>
                {integrityCheckResult.error && <p>{integrityCheckResult.error}</p>}
                {integrityCheckResult.warnings.map((w, idx) => (
                  <p key={idx} className="text-amber-700 dark:text-amber-300">
                    • تنبيه: {w}
                  </p>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                سجل لقطات النسخ الاحتياطي السحابية والمحلية
              </h4>
              {backupSnapshots.length === 0 && idbBackupHistory.length === 0 ? (
                <p className="text-xs text-slate-500">لم تُسجّل لقطات بعد.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-64 overflow-y-auto">
                  {backupSnapshots.map((snap) => (
                    <div key={snap.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold">
                          {snap.trigger === 'auto' ? 'نسخة تلقائية (24س)' : 'نسخة يدوية مفحوصة'}
                        </span>{' '}
                        <span className="text-slate-500">
                          • {snap.recordCount} سجل ({formatBytesKb(snap.sizeBytes)})
                        </span>
                        <span className="block font-mono text-[10px] text-slate-400">
                          {snap.checksum}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            snap.integrityStatus === 'verified'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {snap.integrityStatus === 'verified' ? 'مفحوصة ✓' : 'فشل التحقق'}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(snap.createdAt).toLocaleString('ar-EG')}
                        </span>
                      </div>
                    </div>
                  ))}
                  {backupSnapshots.length === 0 &&
                    idbBackupHistory.map((h) => (
                      <div key={h.id} className="py-2 flex items-center justify-between gap-2">
                        <span>
                          {h.note} ({h.recordCount} سجل)
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(h.createdAt).toLocaleString('ar-EG')}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: GOVERNANCE, DEPARTMENT CHAT LOCKS & CENTRAL AI */}
      {activeTab === 'governance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Chat Restrictions Per Department */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <MessageSquareOff className="w-4 h-4 text-[#C89B3C]" />
                <span>التحكم في محادثات الأقسام والتخصصات</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                تعطيل أو تفعيل الشات التعاوني لأي قسم أو تخصص فورياً (يُطبّق في الواجهة وقواعد السحابة معاً).
              </p>
            </div>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {[
                { id: 'dept_general', name: 'القسم العام / التربوي الموحد' },
                ...diplomaDepartments.map((d) => ({ id: d.id, name: d.name })),
              ].map((dept) => {
                const isDisabled = (settings.disabledChatDepartmentIds || []).includes(dept.id);
                return (
                  <div
                    key={dept.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                        {dept.name}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {isDisabled ? 'المحادثة مقفلة للأعضاء والأدمن الفرعي' : 'المحادثة متاحة ومفعّلة'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyActionId === `chat_${dept.id}`}
                      onClick={() => void handleToggleDepartmentChat(dept.id, dept.name)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold shrink-0 ${
                        isDisabled
                          ? 'bg-emerald-600 text-white'
                          : 'border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50'
                      }`}
                    >
                      {isDisabled ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>{isDisabled ? 'إعادة الفتح' : 'إيقاف الشات'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Centralized AI Hub Governance */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#C89B3C]" />
                <span>محرك الذكاء الاصطناعي المركزي والمكتبة المعتمدة</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                إدارة سياسات الذكاء الاصطناعي، قصر الامتحانات على المصادر المعتمدة، وحوكمة الاعتماد.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3">
                <p className="text-[11px] text-slate-500">مراجع معتمدة للامتحانات</p>
                <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {analytics.examApprovedSources} / {analytics.totalDiplomaSources}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3">
                <p className="text-[11px] text-slate-500">ملفات وتكليفات بانتظار المراجعة</p>
                <p className="text-lg font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                  {analytics.pendingSources + analytics.pendingJoinReqs}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  تقييد الذكاء الاصطناعي بالمكتبة المعتمدة فقط
                </p>
                <p className="text-[11px] text-slate-500">
                  يمنع توليد أي امتحان رسمي من خارج الكتب والمراجع التي وافق عليها الأدمن.
                </p>
              </div>
              <button
                type="button"
                disabled={busyActionId === 'flag_aiStrictSourceDefault'}
                onClick={() =>
                  void handleToggleSettingFlag(
                    'aiStrictSourceDefault',
                    !(settings.aiStrictSourceDefault !== false),
                    'تقييد الامتحانات بالمصادر المعتمدة'
                  )
                }
                className={`rounded-xl px-3 py-1.5 text-xs font-bold shrink-0 ${
                  settings.aiStrictSourceDefault !== false
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'border border-slate-300 text-slate-600'
                }`}
              >
                {settings.aiStrictSourceDefault !== false ? 'مقيّد بالمعتمد ✓' : 'حر غير مقيّد'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('ai_assistant')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white py-2.5 px-3 text-xs font-bold"
              >
                <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                <span>فتح المساعد الذكي المركزي</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('source_vault')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] py-2.5 px-3 text-xs font-bold hover:bg-amber-50/40"
              >
                <Activity className="w-4 h-4" />
                <span>خزنة المصادر واعتمادها</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
