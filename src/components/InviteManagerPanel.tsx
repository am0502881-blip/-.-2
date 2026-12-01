import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  GraduationCap,
  Link2,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ALL_GRADES,
  GRADES_BY_STAGE,
  STAGES,
  SUBJECTS,
  type PlatformInvite,
  type PlatformInviteType,
  type PlatformSettings,
  type StageType,
} from '../types';
import {
  buildPlatformInviteUrl,
  createUniqueInviteLink,
  deletePlatformInvite,
  listPlatformInvites,
  togglePlatformInviteActive,
} from '../services/platformService';
import { copyTextSafely, formatUserError } from '../lib/clipboard';
import { ConfirmModal } from './TeacherBrand';

interface InviteManagerPanelProps {
  settings: PlatformSettings;
  invites?: PlatformInvite[];
  readOnlyDemo?: boolean;
  compact?: boolean;
  onInvitesChanged?: (invites: PlatformInvite[]) => void;
  onLaunchInvitePreview?: (invite: PlatformInvite) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const INVITE_TYPE_META: Record<
  PlatformInviteType,
  { title: string; subtitle: string; badge: string }
> = {
  showcase: {
    title: 'معاينة وتجربة المنصة',
    subtitle: 'يفتح المنصة الكاملة للزائر ببيانات عرض نموذجية دون كشف بيانات طلابك',
    badge: 'معاينة آمنة',
  },
  student_register: {
    title: 'تسجيل طالب جديد مباشر',
    subtitle: 'يوجه الطالب لنموذج التسجيل فوراً مع تحديد المرحلة والمادة مسبقاً (اختياري)',
    badge: 'تسجيل طالب',
  },
  diploma_join: {
    title: 'انضمام لركن الدبلومة التربوية',
    subtitle: 'ينشئ دعوة موثقة تفتح مساحة المذاكرة المشتركة والبابل شيت لزميل الدبلومة',
    badge: 'الدبلومة التربوية',
  },
};

function getInviteHealth(inv: PlatformInvite): {
  label: string;
  tone: 'emerald' | 'amber' | 'red' | 'slate';
} {
  if (!inv.active) return { label: 'متوقف مؤقتاً', tone: 'slate' };
  if (inv.expiresAt) {
    const exp = new Date(inv.expiresAt).getTime();
    if (!Number.isNaN(exp) && exp <= Date.now()) {
      return { label: 'منتهي الصلاحية', tone: 'red' };
    }
  }
  if (inv.maxUses > 0 && inv.usedCount >= inv.maxUses) {
    return { label: 'مكتمل الاستخدام', tone: 'amber' };
  }
  return { label: 'نشط وموثّق في Firestore', tone: 'emerald' };
}

export const InviteManagerPanel: React.FC<InviteManagerPanelProps> = ({
  settings,
  invites: externalInvites,
  readOnlyDemo = false,
  compact = false,
  onInvitesChanged,
  onLaunchInvitePreview,
  notify,
}) => {
  const [invites, setInvites] = useState<PlatformInvite[]>(externalInvites || []);
  const [loadingList, setLoadingList] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [inviteType, setInviteType] = useState<PlatformInviteType>('showcase');
  const [label, setLabel] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [expiresHours, setExpiresHours] = useState<number>(0); // 0 = permanent
  const [maxUses, setMaxUses] = useState<number>(0); // 0 = unlimited

  const stageOptions = settings.stages?.length ? settings.stages : STAGES;
  const subjectOptions = settings.subjects?.length ? settings.subjects : SUBJECTS;
  const [preStage, setPreStage] = useState<string>('');
  const [preGrade, setPreGrade] = useState<string>('');
  const [preSubject, setPreSubject] = useState<string>('');

  const [latestInvite, setLatestInvite] = useState<PlatformInvite | null>(null);
  const [qrInvite, setQrInvite] = useState<PlatformInvite | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'ended'>('all');
  const [expandedLogsId, setExpandedLogsId] = useState<string | null>(null);
  const [deleteConfirmInvite, setDeleteConfirmInvite] = useState<PlatformInvite | null>(null);

  useEffect(() => {
    if (externalInvites) {
      setInvites(externalInvites);
    }
  }, [externalInvites]);

  const reloadInvites = async () => {
    if (readOnlyDemo) return;
    setLoadingList(true);
    try {
      const list = await listPlatformInvites();
      setInvites(list);
      onInvitesChanged?.(list);
    } catch {
      // ignore initial list failure if offline
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (!externalInvites && !readOnlyDemo) {
      void reloadInvites();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnlyDemo]);

  useEffect(() => {
    const target = qrInvite || latestInvite;
    if (!target) {
      setQrDataUrl('');
      return;
    }
    const url = buildPlatformInviteUrl(target.inviteId);
    QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
      color: { dark: '#0A192F', light: '#FFFFFF' },
    })
      .then((data) => setQrDataUrl(data))
      .catch(() => setQrDataUrl(''));
  }, [qrInvite, latestInvite]);

  const availableGrades = preStage
    ? GRADES_BY_STAGE[preStage as StageType] || ALL_GRADES
    : ALL_GRADES;

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — توليد الروابط الموثقة متاح في حساب الأستاذ الرسمي.');
      return;
    }
    setCreating(true);
    try {
      const res = await createUniqueInviteLink({
        settings,
        inviteType,
        label: label.trim() || undefined,
        recipientName: recipientName.trim() || undefined,
        expiresInHours: expiresHours > 0 ? expiresHours : null,
        maxUses,
        preselectedStage: inviteType === 'student_register' && preStage ? preStage : undefined,
        preselectedGrade: inviteType === 'student_register' && preGrade ? preGrade : undefined,
        preselectedSubject:
          inviteType === 'student_register' && preSubject ? preSubject : undefined,
      });
      const updatedList = [res.invite, ...invites.filter((i) => i.inviteId !== res.invite.inviteId)];
      setInvites(updatedList);
      onInvitesChanged?.(updatedList);
      setLatestInvite(res.invite);
      setQrInvite(res.invite);
      setLabel('');
      setRecipientName('');
      const copied = await copyTextSafely(res.url);
      notify(
        'success',
        copied
          ? 'تم توليد رابط دعوة فريد وحفظه في Firestore ونسخه للحافظة بنجاح!'
          : 'تم توليد رابط دعوة فريد وحفظه في Firestore بنجاح.'
      );
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر توليد رابط الدعوة وحفظه في Firestore.'));
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (inv: PlatformInvite) => {
    if (readOnlyDemo) return;
    setBusyId(inv.inviteId);
    try {
      const nextActive = !inv.active;
      const saved = await togglePlatformInviteActive(inv, nextActive);
      const updated = invites.map((item) =>
        item.inviteId === inv.inviteId
          ? saved || { ...item, active: nextActive, updatedAt: new Date().toISOString() }
          : item
      );
      setInvites(updated);
      onInvitesChanged?.(updated);
      if (latestInvite?.inviteId === inv.inviteId) {
        setLatestInvite(saved || { ...latestInvite, active: nextActive });
      }
      if (qrInvite?.inviteId === inv.inviteId) {
        setQrInvite(saved || { ...qrInvite, active: nextActive });
      }
      notify('success', nextActive ? 'تم إعادة تفعيل رابط الدعوة بنجاح.' : 'تم إيقاف رابط الدعوة مؤقتاً بنجاح.');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تحديث حالة رابط الدعوة في قاعدة البيانات.'));
    } finally {
      setBusyId(null);
    }
  };

  const executeDelete = async (inv: PlatformInvite) => {
    if (readOnlyDemo) return;
    setBusyId(inv.inviteId);
    try {
      await deletePlatformInvite(inv.inviteId);
      const updated = invites.filter((item) => item.inviteId !== inv.inviteId);
      setInvites(updated);
      onInvitesChanged?.(updated);
      if (latestInvite?.inviteId === inv.inviteId) setLatestInvite(null);
      if (qrInvite?.inviteId === inv.inviteId) setQrInvite(null);
      notify('success', 'تم حذف رابط الدعوة نهائياً من Firestore.');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حذف رابط الدعوة من قاعدة البيانات.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (inv: PlatformInvite) => {
    if (readOnlyDemo) return;
    if (inv.usedCount > 0) {
      setDeleteConfirmInvite(inv);
      return;
    }
    await executeDelete(inv);
  };

  const filteredInvites = invites.filter((inv) => {
    if (statusFilter === 'all') return true;
    const h = getInviteHealth(inv);
    if (statusFilter === 'active') return h.tone === 'emerald';
    if (statusFilter === 'paused') return !inv.active;
    return h.tone === 'red' || h.tone === 'amber';
  });

  const activeQrTarget = qrInvite || latestInvite;
  const activeQrUrl = activeQrTarget ? buildPlatformInviteUrl(activeQrTarget.inviteId) : '';

  return (
    <div className="space-y-4 text-xs">
      {/* Header badge */}
      <div className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/15 p-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <ShieldCheck className="w-5 h-5 text-[#C89B3C] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-bold text-sm text-slate-900 dark:text-white">
              مولّد روابط الدعوة الفريدة الموثّقة (Firestore)
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              كل رابط يُحفظ برمز مشفّر مستقل في قاعدة البيانات ويتم التحقق الفوري من صلاحيته، عدد مرات فتحه، وتاريخ انتهائه عند فتحه مع توجيه المستخدم مباشرة.
            </p>
          </div>
        </div>
        {!readOnlyDemo && (
          <button
            type="button"
            disabled={loadingList}
            onClick={() => void reloadInvites()}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#C89B3C] ${loadingList ? 'animate-spin' : ''}`} />
            <span>تحديث السجل</span>
          </button>
        )}
      </div>

      {/* Invite Type Selector */}
      <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(Object.keys(INVITE_TYPE_META) as PlatformInviteType[]).map((typeKey) => {
            const meta = INVITE_TYPE_META[typeKey];
            const selected = inviteType === typeKey;
            const Icon =
              typeKey === 'showcase'
                ? Eye
                : typeKey === 'student_register'
                ? UserPlus
                : GraduationCap;
            return (
              <button
                key={typeKey}
                type="button"
                onClick={() => setInviteType(typeKey)}
                className={`text-right rounded-xl border p-3 transition-all ${
                  selected
                    ? 'border-[#C89B3C] bg-[#0A192F] text-white shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 hover:border-[#C89B3C]/60'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <Icon className={`w-4 h-4 shrink-0 ${selected ? 'text-[#D4AF37]' : 'text-[#C89B3C]'}`} />
                  <span>{meta.title}</span>
                </div>
                <p
                  className={`mt-1 text-[11px] leading-relaxed ${
                    selected ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {meta.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block font-semibold mb-1">اسم المستلم / الجهة (اختياري)</label>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder={
                inviteType === 'diploma_join'
                  ? 'مثال: د. محمد أو زميل الدبلومة'
                  : inviteType === 'student_register'
                  ? 'مثال: طلاب الصف الثالث الثانوي'
                  : 'مثال: ولي أمر / موجه المادة'
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">وصف مخصص للرابط (اختياري)</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={INVITE_TYPE_META[inviteType].title}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">مدة الصلاحية</label>
            <select
              value={expiresHours}
              onChange={(e) => setExpiresHours(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value={0}>دائم (حتى إيقافه يدوياً)</option>
              <option value={24}>24 ساعة (يوم واحد)</option>
              <option value={168}>7 أيام (أسبوع)</option>
              <option value={720}>30 يوماً (شهر)</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">الحد الأقصى للفتح</label>
            <select
              value={maxUses}
              onChange={(e) => setMaxUses(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value={0}>مفتوح (غير محدود)</option>
              <option value={1}>استخدام واحد فقط</option>
              <option value={5}>5 مرات</option>
              <option value={25}>25 مرة</option>
              <option value={100}>100 مرة (مجموعة/دفعة)</option>
            </select>
          </div>
        </div>

        {inviteType === 'student_register' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block font-semibold mb-1">تحديد المرحلة تلقائياً للطالب (اختياري)</label>
              <select
                value={preStage}
                onChange={(e) => {
                  const v = e.target.value;
                  setPreStage(v);
                  setPreGrade('');
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="">يختار الطالب بنفسه</option>
                {stageOptions.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">الصف الدراسي المحدد مسبقاً</label>
              <select
                value={preGrade}
                onChange={(e) => setPreGrade(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="">يختار الطالب بنفسه</option>
                {availableGrades.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">المادة المحددة مسبقاً</label>
              <select
                value={preSubject}
                onChange={(e) => setPreSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              >
                <option value="">يختار الطالب بنفسه</option>
                {subjectOptions.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={creating || readOnlyDemo}
            data-testid="create-unique-invite-btn"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 font-bold hover:bg-[#102A43] disabled:opacity-60"
          >
            <Plus className="w-4 h-4 text-[#D4AF37]" />
            <span>{creating ? 'جاري التوليد والحفظ في Firestore...' : 'توليد رابط دعوة فريد ونسخه'}</span>
          </button>
        </div>
      </form>

      {/* Latest Generated Link + Instant QR Box */}
      {activeQrTarget && (
        <div className="rounded-xl border-2 border-[#C89B3C] bg-white dark:bg-[#0D1B30] p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-8 space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-bold text-sm text-slate-900 dark:text-white">
                {activeQrTarget.label}
              </span>
              {activeQrTarget.recipientName && (
                <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold">
                  {activeQrTarget.recipientName}
                </span>
              )}
              {activeQrTarget.diplomaInviteCode && (
                <span className="rounded-md bg-purple-100 dark:bg-purple-900/30 text-purple-800 dark:text-purple-200 px-2 py-0.5 font-mono text-[11px] font-bold">
                  كود الدبلومة: {activeQrTarget.diplomaInviteCode}
                </span>
              )}
            </div>
            <input
              type="text"
              readOnly
              dir="ltr"
              value={activeQrUrl}
              onClick={(e) => e.currentTarget.select()}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 font-mono text-[11px]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextSafely(activeQrUrl);
                  notify(
                    ok ? 'success' : 'info',
                    ok ? 'تم نسخ رابط الدعوة الموثق.' : 'اضغط على الرابط لتحديده ونسخه.'
                  );
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
              >
                <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>نسخ الرابط</span>
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `تفضل رابط الدعوة الخاص بمنصة الأستاذ ${settings.teacherName || 'أحمد أبو'} (${activeQrTarget.label}):\n${activeQrUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 font-bold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>إرسال واتساب</span>
              </a>
              {onLaunchInvitePreview && (
                <button
                  type="button"
                  onClick={() => onLaunchInvitePreview(activeQrTarget)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#C89B3C] text-[#0A192F] px-3 py-1.5 font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>تجربة فتح الرابط الآن</span>
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-4 flex flex-col items-center justify-center gap-2 border-t md:border-t-0 md:border-r border-slate-200 dark:border-slate-800 pt-3 md:pt-0 md:pr-4">
            {qrDataUrl ? (
              <>
                <img
                  src={qrDataUrl}
                  alt="QR Code رابط الدعوة"
                  className="w-28 h-28 rounded-lg border border-slate-200 bg-white p-1"
                />
                <a
                  href={qrDataUrl}
                  download={`invite-${activeQrTarget.inviteId.slice(0, 12)}.png`}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37] hover:underline"
                >
                  <Download className="w-3 h-3" />
                  <span>حفظ صورة QR</span>
                </a>
              </>
            ) : (
              <div className="w-28 h-28 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-slate-400">
                <QrCode className="w-7 h-7" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Firestore Stored Invites List */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Link2 className="w-4 h-4 text-[#C89B3C]" />
            <span>سجل روابط الدعوة المحفوظة في Firestore ({invites.length})</span>
          </p>
          {invites.length > 0 && (
            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 text-[11px]">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'active', label: 'النشطة' },
                  { id: 'paused', label: 'الموقوفة' },
                  { id: 'ended', label: 'المنتهية' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-2 py-1 rounded-md font-bold transition-colors ${
                    statusFilter === f.id
                      ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37] shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredInvites.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-slate-500">
            {invites.length === 0
              ? 'لا توجد روابط دعوة فريدة محفوظة بعد — اضغط «توليد رابط دعوة فريد ونسخه» بالأعلى للبدء.'
              : 'لا توجد روابط تطابق الفلتر المحدد حالياً.'}
          </div>
        ) : (
          <div className={`space-y-2 ${compact ? 'max-h-64 overflow-y-auto pl-1' : 'max-h-96 overflow-y-auto pl-1'}`}>
            {filteredInvites.map((inv) => {
              const health = getInviteHealth(inv);
              const url = buildPlatformInviteUrl(inv.inviteId);
              const isBusy = busyId === inv.inviteId;
              const toneClass =
                health.tone === 'emerald'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : health.tone === 'amber'
                  ? 'text-amber-700 dark:text-amber-300'
                  : health.tone === 'red'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-500';
              return (
                <div
                  key={inv.inviteId}
                  className={`rounded-xl border bg-white dark:bg-[#0D1B30] p-3 space-y-2 transition-opacity ${
                    inv.active
                      ? 'border-slate-200 dark:border-slate-800'
                      : 'border-amber-300/70 dark:border-amber-800/60 bg-slate-50/70 dark:bg-slate-900/50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {inv.label}
                        </span>
                        {inv.recipientName && (
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            · {inv.recipientName}
                          </span>
                        )}
                        <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold">
                          {INVITE_TYPE_META[inv.inviteType]?.badge || inv.inviteType}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                        <span className={`font-bold ${toneClass}`}>● {health.label}</span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" />
                          الاستخدام: {inv.usedCount} / {inv.maxUses > 0 ? inv.maxUses : 'غير محدود'}
                        </span>
                        {inv.expiresAt && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            ينتهي: {inv.expiresAt.slice(0, 16).replace('T', ' ')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQrInvite(inv)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]"
                        title="عرض QR والرابط"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#C89B3C]" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextSafely(url);
                          notify(
                            ok ? 'success' : 'info',
                            ok ? 'تم نسخ الرابط.' : 'اضغط عرض QR لنسخ الرابط يدوياً.'
                          );
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]"
                        title="نسخ الرابط"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      {onLaunchInvitePreview && (
                        <button
                          type="button"
                          onClick={() => onLaunchInvitePreview(inv)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]"
                          title="تجربة فتح الرابط"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-[#0A192F] dark:text-[#D4AF37]" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy || readOnlyDemo}
                        onClick={() => void handleToggle(inv)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors disabled:opacity-60 ${
                          inv.active
                            ? 'border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
                            : 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                        }`}
                        title={inv.active ? 'إيقاف مؤقت' : 'إعادة تفعيل'}
                      >
                        {inv.active ? (
                          <PauseCircle className="w-3.5 h-3.5" />
                        ) : (
                          <PlayCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{isBusy ? 'جاري...' : inv.active ? 'إيقاف' : 'تفعيل'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || readOnlyDemo}
                        onClick={() => void handleDelete(inv)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[11px] font-bold disabled:opacity-60"
                        title="حذف الرابط نهائياً"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>

                  {inv.usageLogs && inv.usageLogs.length > 0 && (
                    <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedLogsId((prev) => (prev === inv.inviteId ? null : inv.inviteId))
                        }
                        className="text-[10px] font-bold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                      >
                        {expandedLogsId === inv.inviteId
                          ? 'إخفاء سجل الاستخدام ▲'
                          : `عرض سجل الاستخدام (${inv.usageLogs.length}) ▼`}
                      </button>
                      {expandedLogsId === inv.inviteId && (
                        <div className="mt-1.5 space-y-1 max-h-28 overflow-y-auto text-[10px] text-slate-600 dark:text-slate-300">
                          {inv.usageLogs.map((logItem, idx) => (
                            <div
                              key={`${logItem.claimedAt || ''}-${logItem.uid || idx}`}
                              className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/60 rounded px-2 py-1"
                            >
                              <span>
                                {logItem.displayName || 'زائر بالرابط'}
                                {logItem.email ? ` (${logItem.email})` : ''}
                              </span>
                              <span className="font-mono" dir="ltr">
                                {(logItem.claimedAt || '').slice(0, 16).replace('T', ' ')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteConfirmInvite)}
        title="تأكيد حذف رابط مستخدم مسبقاً"
        message={`تم استخدام رابط "${deleteConfirmInvite?.label || ''}" عدد (${deleteConfirmInvite?.usedCount || 0}) مرة. هل أنت متأكد من حذفه نهائياً؟`}
        confirmLabel="تأكيد الحذف النهائي"
        danger
        onCancel={() => setDeleteConfirmInvite(null)}
        onConfirm={async () => {
          const target = deleteConfirmInvite;
          setDeleteConfirmInvite(null);
          if (target) await executeDelete(target);
        }}
      />
    </div>
  );
};
