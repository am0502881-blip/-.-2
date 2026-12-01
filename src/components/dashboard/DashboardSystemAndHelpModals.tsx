import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Cloud,
  CloudOff,
  Database,
  Download,
  HardDrive,
  HelpCircle,
  ListChecks,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AssistantConflictItem,
  DashboardPriority,
  DashboardTask,
  NotificationHistoryEntry,
  PlatformSettings,
  SystemErrorLogEntry,
} from '../../types';
import {
  clearSystemErrorLog,
  getLastSyncTimestamp,
  getLastVerifiedSaveInfo,
  getPendingSyncOps,
  getSystemErrorLog,
  listIdbSnapshotInfo,
  loadNotificationHistory,
  saveNotificationHistoryEntry,
  type PendingSyncOp,
} from '../../lib/offlineSync';
import {
  exportFullBackupJson,
  inspectBackupJson,
  restoreFullBackupJson,
  type BackupInspectionSummary,
} from '../../services/platformService';
import {
  scanPlatformConflicts,
  type AssistantPlatformContext,
} from '../../services/assistantEngine';
import { ConfirmModal } from '../TeacherBrand';
import type { NavSection } from '../DashboardView';

// ---------- §12 & §20 System Health, Backup, Errors & Conflict Diagnostics Modal ----------

export interface SystemHealthModalProps {
  open: boolean;
  onClose: () => void;
  isOnline: boolean;
  aiHealth: { checked: boolean; serverOk: boolean; aiConfigured: boolean };
  settings?: PlatformSettings;
  assistantContext: AssistantPlatformContext;
  onManualSync?: () => Promise<void>;
  onRefresh?: () => Promise<void>;
  onNavigate: (section: NavSection, subAction?: string) => void;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SystemHealthModal: React.FC<SystemHealthModalProps> = ({
  open,
  onClose,
  isOnline,
  aiHealth,
  settings,
  assistantContext,
  onManualSync,
  onRefresh,
  onNavigate,
  notify,
}) => {
  const [tab, setTab] = useState<'health' | 'diagnostics' | 'errors' | 'backup'>('health');
  const [pendingOps, setPendingOps] = useState<PendingSyncOp[]>([]);
  const [idbSnapshots, setIdbSnapshots] = useState<Array<{ key: string; updatedAt: string }>>([]);
  const [verifiedSave, setVerifiedSave] = useState(() => getLastVerifiedSaveInfo());
  const [storageInfo, setStorageInfo] = useState<{ usageMb: number; quotaMb: number } | null>(null);
  const [errors, setErrors] = useState<SystemErrorLogEntry[]>([]);
  const [conflicts, setConflicts] = useState<AssistantConflictItem[] | null>(null);
  const [syncingNow, setSyncingNow] = useState(false);

  const [restoreJsonText, setRestoreJsonText] = useState('');
  const [restoreInspection, setRestoreInspection] = useState<BackupInspectionSummary | null>(null);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPendingOps(getPendingSyncOps());
    setVerifiedSave(getLastVerifiedSaveInfo());
    setErrors(getSystemErrorLog());
    void listIdbSnapshotInfo().then(setIdbSnapshots);

    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          setStorageInfo({
            usageMb: Math.round(((est.usage || 0) / (1024 * 1024)) * 10) / 10,
            quotaMb: Math.round(((est.quota || 0) / (1024 * 1024)) * 10) / 10,
          });
        })
        .catch(() => setStorageInfo(null));
    }
  }, [open]);

  if (!open) return null;

  const handleRunDiagnostics = () => {
    const found = scanPlatformConflicts(assistantContext);
    setConflicts(found);
    setTab('diagnostics');
  };

  const handleExportBackup = async () => {
    try {
      const json = await exportFullBackupJson('all');
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mr_aboo_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify?.('success', 'تم تنزيل نسخة احتياطية كاملة بصيغة JSON بنجاح.');
    } catch (err) {
      notify?.('error', err instanceof Error ? err.message : 'تعذر تصدير النسخة الاحتياطية.');
    }
  };

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      setRestoreJsonText(text);
      setRestoreInspection(inspectBackupJson(text));
    };
    reader.readAsText(file);
  };

  const handleConfirmRestore = async () => {
    if (!restoreJsonText || !restoreInspection?.valid) return;
    setRestoring(true);
    try {
      const res = await restoreFullBackupJson(restoreJsonText);
      setConfirmRestoreOpen(false);
      setRestoreJsonText('');
      setRestoreInspection(null);
      if (onRefresh) await onRefresh();
      notify?.('success', `تمت استعادة ${res.restoredCount} سجل بنجاح.`);
    } catch (err) {
      notify?.('error', err instanceof Error ? err.message : 'فشلت عملية الاستعادة.');
    } finally {
      setRestoring(false);
    }
  };

  const lastSyncAt = getLastSyncTimestamp();

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
        onClick={onClose}
      >
        <div
          className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-6 py-4 bg-[#0A192F] text-white flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-base">
                صحة المنصة، التخزين المحلي، والتشخيص
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                متابعة حقيقية لحفظ IndexedDB والمزامنة واكتشاف التعارضات والنسخ الاحتياطي
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-300 hover:text-white"
              aria-label="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-6 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-2 text-xs">
            {(
              [
                { id: 'health', label: 'الحفظ والمزامنة' },
                { id: 'diagnostics', label: 'فحص التعارضات والأخطاء' },
                { id: 'errors', label: `سجل الأعطال (${errors.length})` },
                { id: 'backup', label: 'النسخ الاحتياطي الآمن' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  if (t.id === 'diagnostics' && conflicts === null) {
                    handleRunDiagnostics();
                  } else {
                    setTab(t.id);
                  }
                }}
                className={`rounded-lg px-3 py-1.5 font-bold transition-colors ${
                  tab === t.id
                    ? 'bg-[#0A192F] text-white dark:bg-[#C89B3C] dark:text-[#0A192F]'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
            {tab === 'health' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>التخزين المحلي المؤكد (IndexedDB)</span>
                      <Database className="w-4 h-4 text-[#C89B3C]" />
                    </div>
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      {verifiedSave
                        ? `محفوظ محلياً (${verifiedSave.label})`
                        : idbSnapshots.length > 0
                        ? `تم تحميل ${idbSnapshots.length} لقطات محلية`
                        : 'لم يتم تأكيد حفظ محلي بعد'}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {verifiedSave
                        ? `آخر تأكيد كتابة: ${new Date(verifiedSave.savedAt).toLocaleString('ar-EG')}`
                        : 'يتم تأكيد الحفظ فقط بعد إتمام معاملة IndexedDB فعلياً.'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>الاتصال والمزامنة</span>
                      {isOnline ? (
                        <Cloud className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <CloudOff className="w-4 h-4 text-amber-600" />
                      )}
                    </div>
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      {isOnline ? 'متصل بالسحابة' : 'وضع العمل المحلي (Offline-First)'}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      العمليات المعلقة: {pendingOps.length} · آخر مزامنة:{' '}
                      {lastSyncAt ? new Date(lastSyncAt).toLocaleString('ar-EG') : 'لم تُسجل'}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>مساحة التخزين المستخدمة</span>
                      <HardDrive className="w-4 h-4 text-[#C89B3C]" />
                    </div>
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                      {storageInfo
                        ? `${storageInfo.usageMb} م.ب من ${storageInfo.quotaMb.toLocaleString('ar-EG')} م.ب`
                        : `${idbSnapshots.length} مخازن نشطة`}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>جاهزية الذكاء الاصطناعي والمحرك المحلي</span>
                      <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                    </div>
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      محرك القواعد المحلي نشط دون إنترنت
                    </p>
                    <p className="text-[11px] text-slate-500">
                      خادم الذكاء: {!isOnline ? 'غير متاح (أوفلاين)' : aiHealth.aiConfigured ? 'متصل وجاهز' : 'غير مُعد'} · الوضع الصارم: {settings?.aiStrictSourceDefault ? 'مفعّل' : 'متوازن'}
                    </p>
                  </div>
                </div>

                {pendingOps.length > 0 && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-800 dark:text-amber-300">
                        عمليات في انتظار المزامنة السحابية ({pendingOps.length})
                      </span>
                      {isOnline && onManualSync && (
                        <button
                          type="button"
                          disabled={syncingNow}
                          onClick={async () => {
                            setSyncingNow(true);
                            try {
                              await onManualSync();
                              setPendingOps(getPendingSyncOps());
                            } finally {
                              setSyncingNow(false);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                          <span>مزامنة الآن</span>
                        </button>
                      )}
                    </div>
                    <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                      {pendingOps.slice(0, 6).map((op) => (
                        <li key={op.id}>• {op.label} ({op.createdAt.slice(0, 10)})</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}

            {tab === 'diagnostics' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-slate-600 dark:text-slate-300">
                    فحص حقيقي لتعارضات البيانات (التكرار، الحضور المتضارب، نقص بيانات المجموعات) بدون أي حذف أو تعديل تلقائي.
                  </p>
                  <button
                    type="button"
                    onClick={handleRunDiagnostics}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C]"
                  >
                    إعادة الفحص
                  </button>
                </div>

                {!conflicts || conflicts.length === 0 ? (
                  <div className="py-8 text-center space-y-1.5 text-slate-500">
                    <ShieldCheck className="w-8 h-8 mx-auto text-emerald-500" />
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      لم يتم رصد أي تكرار أو تعارض في السجلات الحالية.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {conflicts.map((c) => (
                      <div key={c.id} className="py-3 flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <AlertTriangle
                              className={`w-3.5 h-3.5 ${
                                c.severity === 'high' ? 'text-red-500' : 'text-amber-500'
                              }`}
                            />
                            <span>{c.title}</span>
                          </p>
                          <p className="text-[11px] text-slate-500">{c.description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigate(
                              c.category === 'duplicate_payment'
                                ? 'payments'
                                : c.category === 'attendance_conflict'
                                ? 'schedule_attendance'
                                : 'students'
                            );
                          }}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:border-[#C89B3C] shrink-0"
                        >
                          مراجعة يدوية
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'errors' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 dark:text-slate-300">
                    الأخطاء الفعلية المسجلة أثناء الحفظ أو المزامنة المحلية
                  </span>
                  {errors.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        clearSystemErrorLog();
                        setErrors([]);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>مسح السجل</span>
                    </button>
                  )}
                </div>

                {errors.length === 0 ? (
                  <p className="py-8 text-center text-slate-500">لا توجد أخطاء مسجلة في النظام.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {errors.map((e) => (
                      <div key={e.id} className="py-2.5">
                        <p className="font-bold text-red-600 dark:text-red-400">
                          {e.source} · {new Date(e.createdAt).toLocaleString('ar-EG')}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">{e.message}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'backup' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      تصدير نسخة احتياطية كاملة (JSON)
                    </p>
                    <p className="text-[11px] text-slate-500">
                      تحفظ جميع بيانات الطلاب والمجموعات والحضور والمدفوعات والامتحانات والمكتبة
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportBackup}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 font-bold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تصدير الآن</span>
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">
                        استيراد وفحص نسخة احتياطية سابقة
                      </p>
                      <p className="text-[11px] text-slate-500">
                        يتم فحص الملف وعرض عدد السجلات أولاً قبل طلب موافقتك على الاستعادة
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold cursor-pointer hover:border-[#C89B3C]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>اختيار ملف JSON</span>
                      <input
                        type="file"
                        accept=".json,application/json"
                        className="hidden"
                        onChange={(e) => handleFilePick(e.target.files?.[0])}
                      />
                    </label>
                  </div>

                  {restoreInspection && (
                    <div
                      className={`rounded-xl border p-3.5 space-y-2 ${
                        restoreInspection.valid
                          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20'
                      }`}
                    >
                      {!restoreInspection.valid ? (
                        <p className="font-bold text-red-700 dark:text-red-400">
                          {restoreInspection.error}
                        </p>
                      ) : (
                        <>
                          <p className="font-bold text-emerald-800 dark:text-emerald-300">
                            نسخة صالحة ({restoreInspection.totalRecords} سجل إجمالاً) · تاريخ التصدير:{' '}
                            {restoreInspection.exportedAt.slice(0, 10)}
                          </p>
                          <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                            {restoreInspection.collectionCounts.map((c) => (
                              <span key={c.name}>
                                {c.name}: {c.count}
                              </span>
                            ))}
                          </div>
                          <div className="pt-1 flex justify-end">
                            <button
                              type="button"
                              disabled={restoring}
                              onClick={() => setConfirmRestoreOpen(true)}
                              className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-4 py-2 font-bold"
                            >
                              استعادة هذه النسخة (بعد التأكيد)
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('settings');
              }}
              className="text-[#C89B3C] font-semibold hover:underline"
            >
              الانتقال لإعدادات النسخ المتقدمة
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmRestoreOpen}
        danger
        title="تأكيد استعادة النسخة الاحتياطية"
        message={`سيتم استيراد ${restoreInspection?.totalRecords || 0} سجل من الملف المحدد إلى المنصة وتحديث التخزين المحلي. هل تريد المتابعة؟`}
        confirmLabel={restoring ? 'جاري الاستعادة...' : 'تأكيد الاستعادة الآن'}
        onCancel={() => setConfirmRestoreOpen(false)}
        onConfirm={handleConfirmRestore}
      />
    </>
  );
};

// ---------- §13 Comprehensive Notification & Alert History Modal ----------

export interface DashboardNotificationModalProps {
  open: boolean;
  onClose: () => void;
  liveAlerts: Array<{
    dedupKey: string;
    title: string;
    detail: string;
    priority: DashboardPriority;
    category: string;
    targetSection: NavSection;
    subAction?: string;
    count: number;
  }>;
  onConvertAlertToTask: (alert: {
    dedupKey: string;
    title: string;
    detail: string;
    priority: DashboardPriority;
    targetSection: NavSection;
    subAction?: string;
  }) => void;
  onNavigate: (section: NavSection, subAction?: string) => void;
}

export const DashboardNotificationModal: React.FC<DashboardNotificationModalProps> = ({
  open,
  onClose,
  liveAlerts,
  onConvertAlertToTask,
  onNavigate,
}) => {
  const [history, setHistory] = useState<NotificationHistoryEntry[]>([]);
  const [filterPriority, setFilterPriority] = useState<'all' | DashboardPriority>('all');
  const [viewTab, setViewTab] = useState<'live' | 'history'>('live');

  useEffect(() => {
    if (!open) return;
    void loadNotificationHistory().then(setHistory);
  }, [open]);

  if (!open) return null;

  const filteredLive = liveAlerts
    .filter((a) => filterPriority === 'all' || a.priority === filterPriority)
    .sort((a, b) => {
      const rank = { urgent: 0, important: 1, normal: 2 };
      return rank[a.priority] - rank[b.priority];
    });

  const handleArchiveAsRead = async (al: (typeof liveAlerts)[number]) => {
    const entry: NotificationHistoryEntry = {
      id: `nh_${al.dedupKey}_${Date.now()}`,
      dedupKey: al.dedupKey,
      title: al.title,
      detail: al.detail,
      priority: al.priority,
      category: al.category,
      targetSection: al.targetSection,
      subAction: al.subAction,
      count: al.count,
      read: true,
      createdAt: new Date().toISOString(),
    };
    await saveNotificationHistoryEntry(entry);
    setHistory((p) => [entry, ...p]);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#0A192F] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="font-display font-bold text-base">مركز الإشعارات الذكي</h3>
              <p className="text-[11px] text-slate-300 tabular-nums">
                مرتب حسب الأولوية مع دمج التكرار وسجل الإشعارات المقروءة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewTab('live')}
              className={`rounded-lg px-3 py-1.5 font-bold ${
                viewTab === 'live'
                  ? 'bg-[#0A192F] text-white dark:bg-[#C89B3C] dark:text-[#0A192F]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              الحالية ({liveAlerts.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('history')}
              className={`rounded-lg px-3 py-1.5 font-bold ${
                viewTab === 'history'
                  ? 'bg-[#0A192F] text-white dark:bg-[#C89B3C] dark:text-[#0A192F]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              السجل المحفوظ ({history.length})
            </button>
          </div>

          <div className="flex items-center gap-1">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'urgent', label: 'عاجل' },
                { id: 'important', label: 'مهم' },
                { id: 'normal', label: 'عادي' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterPriority(f.id)}
                className={`rounded-lg px-2.5 py-1 font-semibold ${
                  filterPriority === f.id
                    ? 'border border-[#C89B3C] text-[#C89B3C]'
                    : 'text-slate-500'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3 text-xs">
          {viewTab === 'live' &&
            (filteredLive.length === 0 ? (
              <div className="py-10 text-center space-y-2 text-slate-500">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
                <p>لا توجد إشعارات في هذا التصنيف حالياً.</p>
              </div>
            ) : (
              filteredLive.map((al) => (
                <div
                  key={al.dedupKey}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-bold">
                      <span
                        className={
                          al.priority === 'urgent'
                            ? 'text-red-600 dark:text-red-400'
                            : al.priority === 'important'
                            ? 'text-amber-600 dark:text-amber-400'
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
                    <p className="text-slate-500 dark:text-slate-400">{al.detail}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onConvertAlertToTask(al);
                        void handleArchiveAsRead(al);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold hover:border-[#C89B3C]"
                    >
                      <ListChecks className="w-3.5 h-3.5" />
                      <span>تحويل لمهمة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleArchiveAsRead(al)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold hover:border-[#C89B3C]"
                    >
                      تمت القراءة
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate(al.targetSection, al.subAction);
                      }}
                      className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3 py-1.5 font-bold"
                    >
                      فتح
                    </button>
                  </div>
                </div>
              ))
            ))}

          {viewTab === 'history' &&
            (history.length === 0 ? (
              <p className="py-10 text-center text-slate-500">لا توجد إشعارات مؤرشفة في السجل بعد.</p>
            ) : (
              history.map((h) => (
                <div
                  key={h.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3 opacity-80"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{h.title}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {h.category} · {new Date(h.createdAt).toLocaleString('ar-EG')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate(h.targetSection as NavSection, h.subAction);
                    }}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold shrink-0"
                  >
                    عرض
                  </button>
                </div>
              ))
            ))}
        </div>
      </div>
    </div>
  );
};

// ---------- §21 Interactive Arabic Help & Guided Manual Modal ----------

interface HelpTopic {
  id: string;
  title: string;
  sectionLabel: string;
  target: NavSection;
  subAction?: string;
  steps: string[];
  troubleshooting?: string;
}

const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'h_session',
    title: 'إدارة الحصة المباشرة ورصد الحضور والتسميع والواجب',
    sectionLabel: 'ملخص اليوم / الحضور',
    target: 'schedule_attendance',
    subAction: 'attendance',
    steps: [
      'اضغط زر «ابدأ الحصة» بجانب أي حصة اليوم أو اختر مجموعة مباشرة.',
      'حدد حالة كل طالب (حاضر، متأخر مع الدقائق، غائب، معذور).',
      'التسميع والواجب اختياريان تماماً: اتركهما «لم يُسجّل» إذا لم يُرصدا دون افتراض رسوب الطالب.',
      'اضغط «حفظ وإتمام الحصة» ليتم حفظ السجل في IndexedDB والمزامنة عند توفر الإنترنت.',
    ],
  },
  {
    id: 'h_source_create',
    title: 'إنشاء امتحان أو مذكرة معتمدة على مصادر المكتبة',
    sectionLabel: 'مصنع الامتحانات / المكتبة',
    target: 'exams',
    subAction: 'factory',
    steps: [
      'من «مركز الإنشاء السريع» اختر نوع المحتوى (امتحان، مذكرة، ورقة عمل، مراجعة).',
      'حدد الصف والمادة والوحدة والدرس ليتم فحص مصادر المكتبة وبنك الأسئلة المتوفرة.',
      'راجع المصادر المرتبطة وعدّل الأسئلة ثم احفظها أو افتحها في المصنع أو استوديو الطباعة A4.',
    ],
  },
  {
    id: 'h_assistant',
    title: 'تنفيذ المهام عبر المساعد التشغيلي المحلي (بدون إنترنت)',
    sectionLabel: 'المساعد التشغيلي',
    target: 'ai_assistant',
    steps: [
      'اكتب أمرك بالعربية أو العامية المصرية في شريط المساعد داخل الرئيسية (مثل: سجل حضور المجموعة...).',
      'المساعد يراجع السجلات الحقيقية ويطلب توضيحاً عند تشابه الأسماء ولا يحذف أو يعتمد مبالغ إلا بموافقتك.',
      'يمكنك التراجع (Undo) عن الإجراءات المدعومة من سجل العمليات.',
    ],
  },
  {
    id: 'h_offline',
    title: 'العمل بدون إنترنت والنسخ الاحتياطي الآمن',
    sectionLabel: 'الإعدادات وصحة النظام',
    target: 'settings',
    steps: [
      'كل حفظ يتم تخزينه أولاً في IndexedDB المحلي، ويظهر مؤشر الحفظ الأخضر بعد إتمام المعاملة فعلياً.',
      'عند انقطاع الإنترنت تتجمع التعديلات في قائمة الانتظار وتُزامَن تلقائياً فور عودة الاتصال.',
      'للاستعادة من نسخة احتياطية JSON، استخدم تبويب النسخ الاحتياطي لمعاينة السجلات قبل تأكيد الاستعادة.',
    ],
    troubleshooting: 'إذا ظهرت مساحة تخزين ممتلئة، صدّر نسخة احتياطية JSON ثم نظف المرفقات الكبيرة من الإعدادات.',
  },
];

export const InteractiveHelpModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onNavigate: (section: NavSection, subAction?: string) => void;
}> = ({ open, onClose, onNavigate }) => {
  const [query, setQuery] = useState('');

  const filteredTopics = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return HELP_TOPICS;
    return HELP_TOPICS.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.sectionLabel.toLowerCase().includes(q) ||
        t.steps.some((s) => s.toLowerCase().includes(q))
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-[#0A192F] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="font-display font-bold text-base">مركز المساعدة والدليل التفاعلي</h3>
              <p className="text-[11px] text-slate-300">خطوات واضحة للعمل اليومي وحل المشكلات الشائعة</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن خطوة أو وظيفة (الحضور، الامتحانات، النسخ الاحتياطي...)"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-[#C89B3C]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {filteredTopics.length === 0 ? (
            <p className="py-8 text-center text-slate-500">لا توجد موضوعات مساعدة مطابقة للبحث.</p>
          ) : (
            filteredTopics.map((topic) => (
              <div
                key={topic.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold text-[#C89B3C]">{topic.sectionLabel}</span>
                    <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                      {topic.title}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigate(topic.target, topic.subAction);
                    }}
                    className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3 py-1.5 font-bold shrink-0"
                  >
                    تجربة الآن
                  </button>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                  {topic.steps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ol>
                {topic.troubleshooting && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-300 flex items-center gap-1.5 pt-1">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>{topic.troubleshooting}</span>
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
