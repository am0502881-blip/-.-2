import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CloudUpload,
  Copy,
  DatabaseBackup,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  Link2,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  AssistantTeacher,
  AuditLog,
  DiplomaDepartment,
  PlatformInvite,
  PlatformSettings,
  PreviewInvite,
  TeacherPermission,
} from '../types';
import {
  addAssistantTeacher,
  createOrRotatePreviewInvite,
  deletePreviewInvite,
  exportFullBackupJson,
  flushPendingSyncQueue,
  inspectBackupJson,
  restoreFullBackupJson,
  saveSettings,
  setPreviewInviteActive,
  toggleAssistantStatus,
  updateAssistantPermissions,
  updateAssistantScope,
  type BackupInspectionSummary,
  type BackupScope,
} from '../services/platformService';
import {
  getBackupHistory,
  getLastSyncTimestamp,
  getPendingSyncOps,
  listIdbSnapshotInfo,
} from '../lib/offlineSync';
import type { BackupHistoryRecord } from '../types';
import type { AssistantLocalStatePatch } from '../services/assistantEngine';
import { copyTextSafely, formatUserError, getShareableAppOrigin } from '../lib/clipboard';
import { CustomBandsManager } from './CustomBandsManager';
import { DivisionFeatureMatrixPanel } from './DivisionFeatureMatrixPanel';
import { InviteManagerPanel } from './InviteManagerPanel';
import { ConfirmModal, TeacherGalleryShowcase } from './TeacherBrand';
import { DashboardPinSettingsCard } from './DashboardPinLock';

interface SettingsBackupViewProps {
  settings: PlatformSettings;
  assistants: AssistantTeacher[];
  auditLogs: AuditLog[];
  diplomaDepartments?: DiplomaDepartment[];
  isOnline: boolean;
  isOwner?: boolean;
  readOnlyDemo?: boolean;
  subAction?: string;
  subActionNonce?: number;
  onPatchLocalState?: (patch: AssistantLocalStatePatch) => void;
  onRefresh: () => Promise<void>;
  onLaunchPreview?: (invite: PreviewInvite | PlatformInvite) => void;
  platformInvites?: PlatformInvite[];
  onUpdatePlatformInvites?: (invites: PlatformInvite[]) => void;
  onOpenDivisionWorkspace?: (divisionId: string) => void;
  onOpenSourceVault?: () => void;
  onOpenProductionCenter?: () => void;
  onLockDashboard?: () => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SettingsBackupView: React.FC<SettingsBackupViewProps> = ({
  settings,
  assistants,
  auditLogs,
  diplomaDepartments = [],
  isOnline,
  isOwner = false,
  readOnlyDemo = false,
  subAction,
  subActionNonce,
  onPatchLocalState,
  onRefresh,
  onLaunchPreview,
  platformInvites,
  onUpdatePlatformInvites,
  onOpenDivisionWorkspace,
  onOpenSourceVault,
  onOpenProductionCenter,
  onLockDashboard,
  notify,
}) => {
  const [sectionFocus, setSectionFocus] = useState<'all' | 'general' | 'divisions_matrix' | 'backup' | 'assistants' | 'audit'>('all');
  const [form, setForm] = useState<PlatformSettings>(settings);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [generatedPreviewUrl, setGeneratedPreviewUrl] = useState('');
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);
  const [pendingInspection, setPendingInspection] = useState<BackupInspectionSummary | null>(null);
  const [backupHistory, setBackupHistory] = useState<BackupHistoryRecord[]>([]);
  const [pendingOps, setPendingOps] = useState(getPendingSyncOps());
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(getLastSyncTimestamp());
  const [idbCount, setIdbCount] = useState(0);
  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [newStageInput, setNewStageInput] = useState('');
  const [newFolderInput, setNewFolderInput] = useState('');
  const [newExamCatInput, setNewExamCatInput] = useState('');
  const [backupScope, setBackupScope] = useState<BackupScope>('all');

  const [asstUid, setAsstUid] = useState('');
  const [asstEmail, setAsstEmail] = useState('');
  const [asstName, setAsstName] = useState('');
  const [asstPerms, setAsstPerms] = useState<TeacherPermission[]>(['attendance']);
  const [asstScopedStages, setAsstScopedStages] = useState<string[]>([]);
  const [asstScopedDivisionIds, setAsstScopedDivisionIds] = useState<string[]>([]);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'assistants' && !isOwner) {
      setSectionFocus('all');
      return;
    }
    if (subAction === 'divisions_matrix' && !isOwner) {
      setSectionFocus('all');
      return;
    }
    if (
      subAction === 'general' ||
      subAction === 'divisions_matrix' ||
      subAction === 'backup' ||
      subAction === 'assistants' ||
      subAction === 'audit'
    ) {
      setSectionFocus(subAction);
    } else {
      setSectionFocus('all');
    }
  }, [subAction, subActionNonce, isOwner]);

  useEffect(() => {
    void listIdbSnapshotInfo().then((rows) => setIdbCount(rows.length));
    void getBackupHistory().then((rows) => setBackupHistory(rows));
    const onSyncChange = () => {
      setPendingOps(getPendingSyncOps());
      setLastSyncAt(getLastSyncTimestamp());
      void listIdbSnapshotInfo().then((rows) => setIdbCount(rows.length));
      void getBackupHistory().then((rows) => setBackupHistory(rows));
    };
    window.addEventListener('mr-aboo-sync-changed', onSyncChange);
    return () => window.removeEventListener('mr-aboo-sync-changed', onSyncChange);
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط دون تعديل.');
      return;
    }
    try {
      await saveSettings(form);
      onPatchLocalState?.({ settings: form });
      notify('success', 'تم حفظ إعدادات المنصة بنجاح.');
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ إعدادات المنصة.'));
    }
  };

  const handleGenerateOrCopyPreviewLink = async (rotate = false, launchPreviewAfter = false) => {
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — متاح للأستاذ في حسابه الرسمي فقط.');
      return;
    }
    setPreviewBusy(true);
    try {
      const result = await createOrRotatePreviewInvite(form, rotate);
      const nextSettings: PlatformSettings = result.settings;
      setForm(nextSettings);
      setGeneratedPreviewUrl(result.url);
      onPatchLocalState?.({ settings: nextSettings });
      if (launchPreviewAfter && onLaunchPreview) {
        onLaunchPreview(result.invite);
        return;
      }
      const copied = await copyTextSafely(result.url);
      if (copied) {
        notify(
          'success',
          rotate
            ? 'تم إنشاء رابط دعوة جديد وإلغاء القديم ونسخه — يمكنك إرساله الآن.'
            : 'تم توليد ونسخ رابط الدعوة للمنصة بنجاح!'
        );
      } else {
        notify(
          'success',
          'تم توليد رابط الدعوة وحفظه — يمكنك نسخه من الحقل الظاهر أو إرساله عبر واتساب.'
        );
      }
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر توليد رابط الدعوة للاطلاع.'));
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleTogglePreviewActive = async () => {
    if (readOnlyDemo || !form.previewInviteToken) return;
    setPreviewBusy(true);
    try {
      const nextActive = form.previewInviteActive === false;
      const nextSettings = await setPreviewInviteActive(form.previewInviteToken, nextActive, form);
      setForm(nextSettings);
      onPatchLocalState?.({ settings: nextSettings });
      notify('success', nextActive ? 'تم تفعيل رابط الدعوة للاطلاع.' : 'تم إيقاف رابط الدعوة مؤقتاً.');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تغيير حالة رابط الاطلاع.'));
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleDeletePreviewInvite = async () => {
    if (readOnlyDemo || !form.previewInviteToken) return;
    setPreviewBusy(true);
    try {
      const nextSettings = await deletePreviewInvite(form.previewInviteToken, form);
      setForm(nextSettings);
      setGeneratedPreviewUrl('');
      onPatchLocalState?.({ settings: nextSettings });
      notify('success', 'تم حذف رابط الدعوة للاطلاع نهائياً.');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حذف رابط الدعوة للاطلاع.'));
    } finally {
      setPreviewBusy(false);
    }
  };

  const handleExportBackup = async (scope: BackupScope = backupScope) => {
    try {
      const json = await exportFullBackupJson(scope);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mr-ahmed-aboo-backup-${scope}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      try {
        localStorage.setItem('mr_aboo_last_backup_at', new Date().toISOString());
      } catch {
        // ignore storage errors
      }
      void getBackupHistory().then((rows) => setBackupHistory(rows));
      notify('success', 'تم تنزيل النسخة الاحتياطية بنجاح.');
    } catch {
      notify('error', 'فشل إنشاء النسخة الاحتياطية.');
    }
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const summary = inspectBackupJson(text);
      if (!summary.valid) {
        notify('error', summary.error || 'ملف النسخة الاحتياطية غير صالح أو تالف.');
        return;
      }
      setPendingInspection(summary);
      setPendingRestoreJson(text);
    } catch {
      notify('error', 'تعذر قراءة ملف النسخة الاحتياطية.');
    }
  };

  const handleAddAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    if (!asstUid.trim() || !asstEmail.trim() || !asstName.trim()) {
      notify('error', 'يرجى إدخال معرف UID والبريد الإلكتروني واسم المساعد.');
      return;
    }
    if (asstPerms.length === 0) {
      notify('error', 'اختر صلاحية واحدة على الأقل للمساعد الإداري.');
      return;
    }
    try {
      await addAssistantTeacher({
        uid: asstUid.trim(),
        email: asstEmail.trim().toLowerCase(),
        displayName: asstName.trim(),
        role: 'assistant',
        active: true,
        permissions: asstPerms,
        allowDiplomaAccess: asstPerms.includes('teacher_diploma'),
        scopedStages: asstScopedStages.length > 0 ? asstScopedStages : undefined,
        scopedDivisionIds: asstScopedDivisionIds.length > 0 ? asstScopedDivisionIds : undefined,
        createdAt: new Date().toISOString(),
      });
      setAsstUid('');
      setAsstEmail('');
      setAsstName('');
      setAsstPerms(['attendance']);
      setAsstScopedStages([]);
      setAsstScopedDivisionIds([]);
      notify('success', 'تم إضافة المساعد الإداري بالصلاحيات والنطاق المحددين فقط.');
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر إضافة المساعد الإداري.'));
    }
  };

  const handleFlushSync = async () => {
    const res = await flushPendingSyncQueue();
    setPendingOps(getPendingSyncOps());
    notify(
      res.failed === 0 ? 'success' : 'info',
      `تمت مزامنة ${res.processed} عملية. المتبقي: ${res.failed}`
    );
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
        {(
          [
            { id: 'all', label: 'جميع الإعدادات' },
            ...(isOwner ? [{ id: 'general' as const, label: 'الإعدادات والهوية' }] : []),
            ...(isOwner ? [{ id: 'divisions_matrix' as const, label: 'الأقسام ومصفوفة الميزات' }] : []),
            { id: 'backup', label: 'المزامنة والنسخ' },
            ...(isOwner ? [{ id: 'assistants' as const, label: 'المساعدون والصلاحيات' }] : []),
            { id: 'audit', label: 'سجل المراجعة والتدقيق' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectionFocus(tab.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              sectionFocus === tab.id
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {!isOwner && (
        <div className="rounded-2xl border border-amber-300/70 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <Shield className="w-4 h-4 shrink-0 mt-0.5 text-[#C89B3C]" />
          <p>
            <strong>صلاحيات محدودة:</strong> أساسيات المنصة (الأكواد المصدرية، تعديل هوية المنصة،
            النسخ الاحتياطي الكامل، روابط الدعوة، وإدارة صلاحيات المساعدين والأدمن) مخصصة{' '}
            <strong>لمالك المنصة فقط</strong>. يظهر لك هنا فقط ما تم تحديده لك من المزامنة وسجل المراجعة.
          </p>
        </div>
      )}

      {(sectionFocus === 'all' || sectionFocus === 'general') && !readOnlyDemo && (
        <DashboardPinSettingsCard notify={notify} onLockNow={onLockDashboard} />
      )}

      {isOwner && (sectionFocus === 'all' || sectionFocus === 'general') && (
        <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-display font-bold flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#C89B3C]" />
                <span>روابط المنصة — تسجيل الطلاب ورابط الدعوة للاطلاع والتجربة</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                رابط للطلاب الجدد لتقديم طلب التسجيل، ورابط خاص لك تدعو به أي زائر لتجربة كافة صفحات المنصة ومنتجاتها مع إخفاء بيانات طلابك الحقيقيين بالكامل.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/40">
              <p className="font-bold text-sm text-slate-900 dark:text-white">
                1. رابط التسجيل الأساسي للطلاب الجدد
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                يفتح نافذة تسجيل طالب جديد لإدخال الاسم والهاتف والمرحلة الدراسية.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  onClick={(e) => e.currentTarget.select()}
                  value={`${getShareableAppOrigin()}/?register=1`}
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const url = `${getShareableAppOrigin()}/?register=1`;
                    const copied = await copyTextSafely(url);
                    if (copied) {
                      notify('success', 'تم نسخ رابط التسجيل الأساسي للطلاب.');
                    } else {
                      notify('info', 'تعذر النسخ التلقائي في المتصفح — اضغط على حقل الرابط لنسخه يدوياً.');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold shrink-0"
                >
                  <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>نسخ</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[#C89B3C]/60 p-4 space-y-2.5 bg-amber-50/30 dark:bg-amber-950/10">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-[#C89B3C]" />
                  <span>2. رابط الدعوة للاطلاع والتجربة (للأستاذ)</span>
                </p>
                {(form.previewInviteToken || generatedPreviewUrl) && (
                  <span
                    className={`font-bold text-[11px] ${
                      form.previewInviteActive !== false ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    {form.previewInviteActive !== false ? '● مفعّل' : '● متوقف مؤقتاً'}
                  </span>
                )}
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                يعرض جميع صفحات ومنتجات المنصة وإنجازاتها ببيانات عرض نموذجية دون كشف أي اسم طالب حقيقي — يفتح مباشرة عند إرساله لأي شخص.
              </p>
              {form.previewInviteToken || generatedPreviewUrl ? (
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  onClick={(e) => e.currentTarget.select()}
                  value={
                    generatedPreviewUrl ||
                    `${getShareableAppOrigin()}/?preview=${encodeURIComponent(form.previewInviteToken || '')}`
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono text-[11px]"
                />
              ) : (
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  لم يتم توليد رابط اطلاع بعد — اضغط الزر أدناه لإنشائه ونسخه وإرساله فوراً.
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={previewBusy}
                  onClick={() => void handleGenerateOrCopyPreviewLink(false, false)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold disabled:opacity-60"
                >
                  <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>
                    {previewBusy
                      ? 'جاري التجهيز...'
                      : form.previewInviteToken || generatedPreviewUrl
                      ? 'نسخ رابط الدعوة'
                      : 'توليد ونسخ رابط الدعوة'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={previewBusy}
                  onClick={() => void handleGenerateOrCopyPreviewLink(false, true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#C89B3C] text-[#0A192F] px-3 py-1.5 font-bold disabled:opacity-60"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>تجربة فتح الرابط الآن</span>
                </button>
                {(form.previewInviteToken || generatedPreviewUrl) && (
                  <>
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(
                        `تفضل رابط الاطلاع وتجربة منصة الأستاذ ${form.teacherName || 'أحمد أبو'}:\n${
                          generatedPreviewUrl ||
                          `${getShareableAppOrigin()}/?preview=${encodeURIComponent(form.previewInviteToken || '')}`
                        }`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400 text-emerald-700 dark:text-emerald-300 px-2.5 py-1.5 font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>واتساب</span>
                    </a>
                    {form.previewInviteToken && (
                      <button
                        type="button"
                        disabled={previewBusy}
                        onClick={() => void handleTogglePreviewActive()}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold"
                      >
                        {form.previewInviteActive !== false ? (
                          <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        <span>{form.previewInviteActive !== false ? 'إيقاف مؤقت' : 'تفعيل الرابط'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={previewBusy}
                      onClick={() => void handleGenerateOrCopyPreviewLink(true, false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>تجديد الرابط</span>
                    </button>
                    {form.previewInviteToken && (
                      <button
                        type="button"
                        disabled={previewBusy}
                        onClick={() => void handleDeletePreviewInvite()}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 px-2.5 py-1.5 font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف الرابط</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <InviteManagerPanel
              settings={form}
              invites={platformInvites}
              readOnlyDemo={readOnlyDemo}
              onInvitesChanged={onUpdatePlatformInvites}
              onLaunchInvitePreview={onLaunchPreview}
              notify={notify}
            />
          </div>
        </div>
      )}

      {(sectionFocus === 'all' || (isOwner && sectionFocus === 'general') || sectionFocus === 'backup') && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* General Settings (Owner Only) */}
        {isOwner && (sectionFocus === 'all' || sectionFocus === 'general') && (
        <form
          onSubmit={handleSaveSettings}
          className={`${sectionFocus === 'general' ? 'lg:col-span-12' : 'lg:col-span-6'} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4`}
        >
          <h3 className="text-base font-display font-bold flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#C89B3C]" />
            <span>إعدادات المنصة وهوية المعلم</span>
          </h3>

          <TeacherGalleryShowcase />

          <div>
            <label className="block text-xs font-semibold mb-1">اسم المدرس في الترويسات</label>
            <input
              type="text"
              value={form.teacherName}
              onChange={(e) => setForm({ ...form, teacherName: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">رقم التواصل 1</label>
              <input
                type="tel"
                dir="ltr"
                value={form.phones[0] || ''}
                onChange={(e) =>
                  setForm({ ...form, phones: [e.target.value, form.phones[1] || ''] })
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">رقم التواصل 2</label>
              <input
                type="tel"
                dir="ltr"
                value={form.phones[1] || ''}
                onChange={(e) =>
                  setForm({ ...form, phones: [form.phones[0] || '', e.target.value] })
                }
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">الرسوم الشهرية الافتراضية</label>
              <input
                type="number"
                value={form.defaultMonthlyFee}
                onChange={(e) => setForm({ ...form, defaultMonthlyFee: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">زمن الامتحان الافتراضي (د)</label>
              <input
                type="number"
                value={form.defaultExamDuration}
                onChange={(e) => setForm({ ...form, defaultExamDuration: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">الشعار الترحيبي (Hero Tagline)</label>
            <input
              type="text"
              value={form.heroTagline || ''}
              onChange={(e) => setForm({ ...form, heroTagline: e.target.value })}
              placeholder="مثال: نظام متكامل للغة العربية والدراسات والتاريخ بأعلى مستوى احترافي"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">النبذة التعريفية للمدرس (تظهر في صفحة الدخول والواجهة العامة)</label>
            <textarea
              rows={3}
              value={form.teacherBio || ''}
              onChange={(e) => setForm({ ...form, teacherBio: e.target.value })}
              placeholder="اكتب نبذة مختصرة عن خبرتك ومؤهلاتك وأسلوبك التعليمي..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
            />
          </div>

          <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            <label className="block text-xs font-semibold">المراحل الدراسية المعتمدة في المنصة</label>
            <div className="flex flex-wrap gap-1.5">
              {(form.stages || []).map((st) => (
                <span
                  key={st}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold"
                >
                  <span>{st}</span>
                  {(form.stages || []).length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, stages: (form.stages || []).filter((s) => s !== st) })
                      }
                      className="text-slate-400 hover:text-red-500"
                      title="إزالة المرحلة"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newStageInput}
                onChange={(e) => setNewStageInput(e.target.value)}
                placeholder="إضافة مرحلة دراسية جديدة (تظهر مباشرة في تسجيل الطلاب)..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const v = newStageInput.trim();
                  if (!v || (form.stages || []).includes(v)) return;
                  setForm({
                    ...form,
                    stages: [...(form.stages || []), v],
                  });
                  setNewStageInput('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:border-[#C89B3C]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            <label className="block text-xs font-semibold">المواد الدراسية المعتمدة في المنصة</label>
            <div className="flex flex-wrap gap-1.5">
              {form.subjects.map((sub) => (
                <span
                  key={sub}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold"
                >
                  <span>{sub}</span>
                  {form.subjects.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, subjects: form.subjects.filter((s) => s !== sub) })
                      }
                      className="text-slate-400 hover:text-red-500"
                      title="إزالة المادة"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newSubjectInput}
                onChange={(e) => setNewSubjectInput(e.target.value)}
                placeholder="إضافة مادة جديدة مستقبلاً (اختياري)..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const v = newSubjectInput.trim();
                  if (!v || form.subjects.includes(v)) return;
                  setForm({
                    ...form,
                    subjects: [...form.subjects, v],
                    customSubjects: Array.from(new Set([...(form.customSubjects || []), v])),
                  });
                  setNewSubjectInput('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:border-[#C89B3C]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            <label className="block text-xs font-semibold">مجلدات المكتبة المخصصة</label>
            <div className="flex flex-wrap gap-1.5">
              {(form.customLibraryFolders || []).map((fld) => (
                <span
                  key={fld}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold"
                >
                  <span>{fld}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        customLibraryFolders: (form.customLibraryFolders || []).filter((f) => f !== fld),
                      })
                    }
                    className="text-slate-400 hover:text-red-500"
                    title="إزالة المجلد"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newFolderInput}
                onChange={(e) => setNewFolderInput(e.target.value)}
                placeholder="مثال: مذكرات المراجعة النهائية..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const v = newFolderInput.trim();
                  if (!v || (form.customLibraryFolders || []).includes(v)) return;
                  setForm({
                    ...form,
                    customLibraryFolders: [...(form.customLibraryFolders || []), v],
                  });
                  setNewFolderInput('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:border-[#C89B3C]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            <label className="block text-xs font-semibold">تصنيفات الامتحانات المخصصة</label>
            <div className="flex flex-wrap gap-1.5">
              {(form.customExamCategories || []).map((cat) => (
                <span
                  key={cat}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold"
                >
                  <span>{cat}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        customExamCategories: (form.customExamCategories || []).filter((c) => c !== cat),
                      })
                    }
                    className="text-slate-400 hover:text-red-500"
                    title="إزالة التصنيف"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newExamCatInput}
                onChange={(e) => setNewExamCatInput(e.target.value)}
                placeholder="مثال: اختبار تفاعلي سريع..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const v = newExamCatInput.trim();
                  if (!v || (form.customExamCategories || []).includes(v)) return;
                  setForm({
                    ...form,
                    customExamCategories: [...(form.customExamCategories || []), v],
                  });
                  setNewExamCatInput('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:border-[#C89B3C]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة</span>
              </button>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3">
            <h4 className="text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]">
              بيانات الدفع الإلكتروني والتحويلات (فودافون كاش وإنستاباي)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">رقم فودافون كاش</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.vodafoneCashNumber || ''}
                  onChange={(e) => setForm({ ...form, vodafoneCashNumber: e.target.value })}
                  placeholder="01069128848"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">عنوان إنستاباي (InstaPay)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.instaPayHandle || ''}
                  onChange={(e) => setForm({ ...form, instaPayHandle: e.target.value })}
                  placeholder="ahmed.aboo@instapay"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">كود فوري (اختياري)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.fawryCode || ''}
                  onChange={(e) => setForm({ ...form, fawryCode: e.target.value })}
                  placeholder="كود الخدمة إن وجد"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.aiStrictSourceDefault}
                onChange={(e) => setForm({ ...form, aiStrictSourceDefault: e.target.checked })}
              />
              <span>إلزام الذكاء الاصطناعي بالالتزام بمصدر المكتبة افتراضياً</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.reduceMotion)}
                onChange={(e) => setForm({ ...form, reduceMotion: e.target.checked })}
              />
              <span>تقليل الحركة والمؤثرات البصرية (تحسين الأداء والبطارية على الهاتف)</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.notificationsEnabled !== false}
                onChange={(e) => setForm({ ...form, notificationsEnabled: e.target.checked })}
              />
              <span>تفعيل تنبيهات المتصفح والسبورة المباشرة للطلاب والمعلم</span>
            </label>
          </div>

          <div className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/15 p-3.5 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-[#0A192F] dark:text-[#D4AF37]">
                <BookOpen className="w-4 h-4 text-[#C89B3C]" />
                <span>مركز صناعة المحتوى وهوية الطباعة (الغلاف والصفحات الداخلية)</span>
              </div>
              {onOpenProductionCenter && (
                <button
                  type="button"
                  onClick={onOpenProductionCenter}
                  className="rounded-lg bg-[#0A192F] text-[#D4AF37] px-3 py-1.5 text-[11px] font-bold"
                >
                  فتح مركز صناعة المحتوى
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              الأتمتة التلقائية:{' '}
              <strong>{form.aiWorkflowConfig?.autoClassifyOnInput === false ? 'يدوية' : 'مفعّلة'}</strong> · الدمج التراكمي للمناهج:{' '}
              <strong>{form.aiWorkflowConfig?.autoMergeCurriculum === false ? 'متوقف' : 'مفعّل'}</strong> · هوية الغلاف:{' '}
              <strong>{form.identityPrintConfig?.brandTitle || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜'}</strong>
            </p>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-[#0A192F] text-white py-2.5 text-sm font-semibold"
          >
            حفظ الإعدادات
          </button>
        </form>
        )}

        {/* Backup, Restore & Offline Sync */}
        {(sectionFocus === 'all' || sectionFocus === 'backup') && (
        <div className={`${sectionFocus === 'backup' || !isOwner ? 'lg:col-span-12' : 'lg:col-span-6'} space-y-6`}>
          {isOwner && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
            <h3 className="text-base font-display font-bold flex items-center gap-2">
              <DatabaseBackup className="w-4 h-4 text-[#C89B3C]" />
              <span>النسخ الاحتياطي واستعادة البيانات</span>
            </h3>
            <p className="text-xs text-slate-500">
              يمكنك تصدير نسخة كاملة أو نسخة مخصصة لجزء محدد من المنصة بصيغة JSON، مع فحص سلامة الملف قبل الاستعادة.
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={backupScope}
                onChange={(e) => setBackupScope(e.target.value as BackupScope)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
              >
                <option value="all">نسخة كاملة لجميع الأقسام</option>
                <option value="students">نسخة الطلاب والمجموعات والحضور</option>
                <option value="library">نسخة المكتبة التعليمية والأنشطة</option>
                <option value="exams">نسخة الامتحانات وبنك الأسئلة</option>
                <option value="results">نسخة النتائج والتدريبات العلاجية</option>
                <option value="payments">نسخة المدفوعات والمصروفات والمذكرات</option>
                <option value="diploma">نسخة منظومة الدبلومة التربوية</option>
              </select>
              <button
                type="button"
                onClick={() => handleExportBackup(backupScope)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-4 py-2 font-semibold"
              >
                <Download className="w-4 h-4 text-[#D4AF37]" />
                <span>تنزيل النسخة المحددة</span>
              </button>
              <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold">
                <CloudUpload className="w-4 h-4" />
                <span>استعادة نسخة سابقة</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleBackupFileSelected}
                  className="hidden"
                />
              </label>
            </div>
            {backupHistory.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[11px] text-slate-500">
                <p className="font-bold text-slate-700 dark:text-slate-300">سجل عمليات النسخ الاحتياطي:</p>
                {backupHistory.slice(0, 4).map((b) => (
                  <p key={b.id} className="tabular-nums">
                    • {b.action === 'export' ? 'تصدير' : 'استعادة'} ({b.recordCount} سجل · {b.scope}) —{' '}
                    {b.createdAt.slice(0, 16).replace('T', ' ')}
                  </p>
                ))}
              </div>
            )}
          </div>
          )}

          {isOwner && onOpenSourceVault && (
            <div className="rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 space-y-3">
              <h3 className="text-base font-display font-bold flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#C89B3C]" />
                <span>أكواد المنصة البرمجية والتصدير الكامل (ZIP)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-300 leading-relaxed">
                هل تريد تنزيل كود المشروع نفسه بالكامل مع جميع الإضافات والصفحات والخادم وقواعد
                Firebase بصيغة <span className="font-mono font-semibold">ZIP</span> لتشغيله في أي
                مكان آخر؟
              </p>
              <button
                type="button"
                onClick={onOpenSourceVault}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 text-xs font-bold whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>فتح قسم الأكواد وتنزيل ZIP الكامل</span>
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-[#C89B3C]" />
                <span>التخزين المحلي (IndexedDB) والمزامنة السحابية</span>
              </h3>
              <span className="text-xs font-semibold">
                {isOnline ? 'متصل بالسحابة' : 'وضع عدم الاتصال'}
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              <strong>تعمل دون إنترنت:</strong> استعراض الطلاب والمجموعات والجدول والمكتبة والامتحانات المحفوظة محلياً في IndexedDB، تسجيل الحضور، حفظ مسودات التقييم وإجابات الامتحانات.
              <br />
              <strong>تتطلب اتصالاً:</strong> توليد الامتحانات بالذكاء الاصطناعي، استخراج OCR، التصحيح النهائي، والمزامنة السحابية.
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="space-y-0.5 tabular-nums">
                <p>نسخ IndexedDB المحلية: <strong>{idbCount} مجموعات محفوظة</strong> · المعلقة: <strong>{pendingOps.length}</strong></p>
                <p className="text-[11px] text-slate-400">
                  آخر وقت مزامنة: {lastSyncAt ? lastSyncAt.slice(0, 19).replace('T', ' ') : 'تمت التهيئة'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleFlushSync}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold"
              >
                مزامنة الآن
              </button>
            </div>
          </div>
        </div>
        )}
      </div>
      )}

      {/* Assistant Admin Management (Owner Only) & Audit Logs */}
      {((isOwner && (sectionFocus === 'all' || sectionFocus === 'assistants')) || sectionFocus === 'all' || sectionFocus === 'audit') && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {isOwner && (sectionFocus === 'all' || sectionFocus === 'assistants') && (
        <div className={`${sectionFocus === 'assistants' ? 'lg:col-span-2' : ''} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4`}>
          <h3 className="text-base font-display font-bold flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#C89B3C]" />
            <span>إدارة المساعدين الإداريين</span>
          </h3>
          <form onSubmit={handleAddAssistant} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="اسم المساعد"
                value={asstName}
                onChange={(e) => setAsstName(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
              />
              <input
                type="email"
                placeholder="البريد الإلكتروني (Google)"
                value={asstEmail}
                onChange={(e) => setAsstEmail(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
              />
              <div className="flex gap-1">
                <input
                  type="text"
                  placeholder="Firebase UID"
                  value={asstUid}
                  onChange={(e) => setAsstUid(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 font-mono"
                />
                <button type="submit" className="px-3 rounded-lg bg-[#0A192F] text-white" title="إضافة المساعد">
                  <UserPlus className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-slate-50/70 dark:bg-slate-900/50">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                حدّد الأقسام المسموح لهذا المساعد بالوصول إليها فقط:
              </p>
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    { id: 'students', label: 'الطلاب' },
                    { id: 'attendance', label: 'الحضور والجدول' },
                    { id: 'payments', label: 'المدفوعات' },
                    { id: 'exams', label: 'الامتحانات والبنك' },
                    { id: 'library', label: 'المكتبة' },
                    { id: 'announcements', label: 'الإعلانات' },
                    { id: 'settings', label: 'المزامنة والتدقيق' },
                    { id: 'teacher_diploma', label: 'الدبلومة التربوية والكليات (مقيّد)' },
                  ] as Array<{ id: TeacherPermission; label: string }>
                ).map((pl) => {
                  const checked = asstPerms.includes(pl.id);
                  return (
                    <label key={`new_perm_${pl.id}`} className="inline-flex items-center gap-1.5 cursor-pointer text-[11px]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setAsstPerms((prev) =>
                            e.target.checked
                              ? Array.from(new Set([...prev, pl.id]))
                              : prev.filter((p) => p !== pl.id)
                          )
                        }
                      />
                      <span>{pl.label}</span>
                    </label>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <p className="font-semibold text-slate-700 dark:text-slate-200">
                  تقييد مراحل أو أقسام المساعد (اختياري — اتركه فارغاً للسماح بكل المراحل المصرح بها):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(form.stages || []).map((st) => {
                    const active = asstScopedStages.includes(st);
                    return (
                      <button
                        key={`new_stage_${st}`}
                        type="button"
                        onClick={() =>
                          setAsstScopedStages((prev) =>
                            prev.includes(st) ? prev.filter((s) => s !== st) : [...prev, st]
                          )
                        }
                        className={`px-2 py-1 rounded-lg border text-[10px] font-semibold ${
                          active
                            ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                  {(form.customDivisions || []).map((div) => {
                    const active = asstScopedDivisionIds.includes(div.id);
                    return (
                      <button
                        key={`new_div_${div.id}`}
                        type="button"
                        onClick={() =>
                          setAsstScopedDivisionIds((prev) =>
                            prev.includes(div.id) ? prev.filter((id) => id !== div.id) : [...prev, div.id]
                          )
                        }
                        className={`px-2 py-1 rounded-lg border text-[10px] font-semibold ${
                          active
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        قسم: {div.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                لن يرى هذا المساعد أي قسم أو مرحلة غير محددة هنا، وتبقى الأكواد والنسخ الاحتياطي للمالك فقط.
              </p>
            </div>
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {assistants.map((a) => {
              const currentPerms = (
                Array.isArray(a.permissions) ? a.permissions : []
              ) as TeacherPermission[];
              const currentStages = Array.isArray(a.scopedStages) ? a.scopedStages : [];
              const currentDivs = Array.isArray(a.scopedDivisionIds) ? a.scopedDivisionIds : [];
              const permLabels: Array<{ id: TeacherPermission; label: string }> = [
                { id: 'students', label: 'الطلاب' },
                { id: 'attendance', label: 'الحضور والجدول' },
                { id: 'payments', label: 'المدفوعات' },
                { id: 'exams', label: 'الامتحانات والبنك' },
                { id: 'library', label: 'المكتبة' },
                { id: 'announcements', label: 'الإعلانات' },
                { id: 'settings', label: 'المزامنة والتدقيق' },
                { id: 'teacher_diploma', label: 'الدبلومة التربوية والكليات (مقيّد)' },
              ];
              return (
                <div key={a.uid} className="py-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold">
                        {a.displayName} · <span className="text-[11px] text-slate-500">{a.active ? 'نشط' : 'موقوف'}</span>
                      </p>
                      <p className="text-slate-400">{a.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleAssistantStatus(a);
                        await onRefresh();
                      }}
                      className="text-blue-600 hover:underline font-semibold"
                    >
                      {a.active ? 'إيقاف الصلاحية' : 'تفعيل'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {permLabels.map((pl) => {
                      const checked = currentPerms.includes(pl.id);
                      return (
                        <label key={pl.id} className="inline-flex items-center gap-1 cursor-pointer text-[11px]">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={async (e) => {
                              const next = e.target.checked
                                ? Array.from(new Set([...currentPerms, pl.id]))
                                : currentPerms.filter((p) => p !== pl.id);
                              await updateAssistantPermissions(a, next);
                              notify('success', `تم تحديث صلاحيات ${a.displayName}.`);
                              await onRefresh();
                            }}
                          />
                          <span>{pl.label}</span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="text-[10px] font-bold text-slate-500">نطاق المراحل والأقسام:</span>
                    {(form.stages || []).map((st) => {
                      const checked = currentStages.includes(st);
                      return (
                        <button
                          key={`${a.uid}_st_${st}`}
                          type="button"
                          onClick={async () => {
                            const nextStages = checked
                              ? currentStages.filter((s) => s !== st)
                              : Array.from(new Set([...currentStages, st]));
                            await updateAssistantScope(a, { scopedStages: nextStages });
                            notify('success', `تم تحديث نطاق مراحل ${a.displayName}.`);
                            await onRefresh();
                          }}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            checked
                              ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500'
                          }`}
                        >
                          {st}
                        </button>
                      );
                    })}
                    {(form.customDivisions || []).map((div) => {
                      const checked = currentDivs.includes(div.id);
                      return (
                        <button
                          key={`${a.uid}_div_${div.id}`}
                          type="button"
                          onClick={async () => {
                            const nextDivs = checked
                              ? currentDivs.filter((id) => id !== div.id)
                              : Array.from(new Set([...currentDivs, div.id]));
                            await updateAssistantScope(a, { scopedDivisionIds: nextDivs });
                            notify('success', `تم تحديث أقسام ${a.displayName}.`);
                            await onRefresh();
                          }}
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${
                            checked
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500'
                          }`}
                        >
                          قسم: {div.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {assistants.length === 0 && (
              <p className="text-slate-400 py-3">لا يوجد مساعدون إداريون مضافون حالياً.</p>
            )}
          </div>
        </div>
        )}

        {(sectionFocus === 'all' || sectionFocus === 'audit') && (
        <div className={`${sectionFocus === 'audit' || !isOwner ? 'lg:col-span-2' : ''} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6`}>
          <h3 className="text-base font-display font-bold mb-3">سجل المراجعة والعمليات الإدارية</h3>
          <div className="space-y-2 max-h-56 overflow-y-auto text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="border-b border-slate-100 dark:border-slate-800 pb-2">
                <div className="flex justify-between font-semibold">
                  <span>{log.action}</span>
                  <span className="font-mono text-slate-400">{log.createdAt.slice(0, 16).replace('T', ' ')}</span>
                </div>
                <p className="text-slate-500">{log.summary}</p>
              </div>
            ))}
          </div>
        </div>
        )}
      </div>
      )}

      {isOwner && (sectionFocus === 'all' || sectionFocus === 'general' || sectionFocus === 'divisions_matrix') && (
        <DivisionFeatureMatrixPanel
          settings={form}
          diplomaDepartments={diplomaDepartments}
          readOnlyDemo={readOnlyDemo}
          onSaveSettings={async (nextSettings) => {
            setForm(nextSettings);
            await saveSettings(nextSettings);
            onPatchLocalState?.({ settings: nextSettings });
            await onRefresh();
          }}
          onOpenDivisionWorkspace={onOpenDivisionWorkspace}
          notify={notify}
        />
      )}

      {isOwner && (sectionFocus === 'all' || sectionFocus === 'general') && (
        <CustomBandsManager
          settings={form}
          onSaveSettings={async (nextSettings) => {
            setForm(nextSettings);
            await saveSettings(nextSettings);
            onPatchLocalState?.({ settings: nextSettings });
            await onRefresh();
          }}
          notify={notify}
        />
      )}

      {/* Arabic User Guide */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-3">
        <h3 className="text-base font-display font-bold flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#C89B3C]" />
          <span>دليل الاستخدام السريع للمنصة</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <div>
            <p className="font-bold text-slate-900 dark:text-white mb-1">1. الطلاب والمجموعات والجدول</p>
            عند إضافة طالب، اختر الصف والنظام والمادة ليتم تحديد المجموعة المطابقة تلقائياً. يمنحك النظام كوداً للطالب وكوداً لولي الأمر لتفعيل بوابتيهما.
          </div>
          <div>
            <p className="font-bold text-slate-900 dark:text-white mb-1">2. المكتبة ومولّد الامتحانات الذكي</p>
            ارفع ملفات PDF أو Word في المكتبة التعليمية، ثم اختر الدرس في مولّد الامتحانات لإنشاء حتى 200 سؤال مع نماذج A وB وC وتصدير PDF وWord.
          </div>
          <div>
            <p className="font-bold text-slate-900 dark:text-white mb-1">3. الأمان والنسخ الاحتياطي</p>
            إجابات الامتحانات مشفرة على الخادم ولا تظهر للطالب قبل السماح. صدّر نسخة احتياطية JSON دورياً من هذه الصفحة لضمان أمان بياناتك.
          </div>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(pendingRestoreJson)}
        title="تأكيد استعادة النسخة الاحتياطية"
        message={
          pendingInspection
            ? `تم فحص الملف بنجاح (${pendingInspection.totalRecords} سجل عبر ${pendingInspection.collectionCounts.length} قسم · تاريخ التصدير: ${pendingInspection.exportedAt.slice(0, 19).replace('T', ' ')}). هل تريد الاستعادة والدمج الآن؟`
            : 'سيتم دمج واستعادة جميع السجلات من ملف النسخة الاحتياطية. هل تريد المتابعة؟'
        }
        confirmLabel="نعم، استعد البيانات"
        danger
        onCancel={() => {
          setPendingRestoreJson(null);
          setPendingInspection(null);
        }}
        onConfirm={async () => {
          if (!pendingRestoreJson) return;
          try {
            const res = await restoreFullBackupJson(pendingRestoreJson);
            notify('success', `تمت استعادة ${res.restoredCount} سجل بنجاح.`);
            setPendingRestoreJson(null);
            setPendingInspection(null);
            void getBackupHistory().then((rows) => setBackupHistory(rows));
            await onRefresh();
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'فشل استعادة النسخة.');
          }
        }}
      />
    </div>
  );
};
