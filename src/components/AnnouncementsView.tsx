import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarCheck, CheckCircle2, Info, Megaphone, MessageCircle, Pin, RefreshCw, Send, Trash2 } from 'lucide-react';
import type { Announcement, AttendanceRecord, Exam, ExamAttempt, Group, Payment, ScheduleSlot, Student } from '../types';
import { ALL_GRADES } from '../types';
import {
  checkAndDispatchConsecutiveAbsenceAlerts,
  deleteAnnouncementById,
  makeId,
  saveAnnouncement,
} from '../services/platformService';
import { buildWhatsAppUrl } from '../lib/whatsapp';

interface AnnouncementsViewProps {
  announcements: Announcement[];
  groups: Group[];
  students: Student[];
  attendance?: AttendanceRecord[];
  schedule?: ScheduleSlot[];
  payments?: Payment[];
  exams?: Exam[];
  attempts?: ExamAttempt[];
  subAction?: string;
  subActionNonce?: number;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const CATEGORIES = [
  'مواعيد الحصص',
  'الامتحانات',
  'الواجبات',
  'التذكيرات',
  'الأخبار',
  'التنبيهات',
];

export const AnnouncementsView: React.FC<AnnouncementsViewProps> = ({
  announcements,
  groups,
  students,
  attendance = [],
  schedule = [],
  payments = [],
  attempts = [],
  subAction,
  subActionNonce,
  onRefresh,
  notify,
}) => {
  const [subTab, setSubTab] = useState<'announcements' | 'whatsapp_queue'>('announcements');

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'whatsapp_queue') {
      setSubTab('whatsapp_queue');
    } else if (subAction === 'announcements') {
      setSubTab('announcements');
    }
  }, [subAction, subActionNonce]);
  const [waSegment, setWaSegment] = useState<'defaulters' | 'absentees' | 'top_scorers' | 'group_report'>('defaulters');
  const [waGroupId, setWaGroupId] = useState(groups[0]?.id || '');
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [targetType, setTargetType] = useState<Announcement['targetType']>('all');
  const [targetValue, setTargetValue] = useState('');
  const [pinned, setPinned] = useState(false);
  const [publishDate, setPublishDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [scanningAbsences, setScanningAbsences] = useState(false);

  const waQueueItems = useMemo(() => {
    const activeStudents = students.filter((s) => !s.isArchived && s.parentPhone);
    const curMonth = new Date().toISOString().slice(0, 7);

    if (waSegment === 'defaulters') {
      return activeStudents
        .filter((s) => {
          const monthPaid = payments
            .filter((p) => p.studentId === s.id && p.monthKey === curMonth)
            .reduce((acc, p) => acc + p.paidAmount, 0);
          return monthPaid < (s.monthlyFee || 250);
        })
        .map((s) => ({
          id: `wa_def_${s.id}`,
          student: s,
          badge: 'متأخر سداد الشهر',
          message: `ولي أمر الطالب/ة ${s.fullName} المحترم، تحية طيبة من منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜. نود تذكيركم بلطف بمستحقات شهر (${curMonth}) لانتظام اشتراك الطالب بالمنصة.`,
        }));
    }

    if (waSegment === 'absentees') {
      const latestAbsentMap = new Map<string, AttendanceRecord>();
      for (const a of attendance) {
        if (a.status !== 'absent') continue;
        const prev = latestAbsentMap.get(a.studentId);
        if (!prev || a.date > prev.date) latestAbsentMap.set(a.studentId, a);
      }
      return activeStudents
        .filter((s) => latestAbsentMap.has(s.id))
        .map((s) => {
          const rec = latestAbsentMap.get(s.id)!;
          return {
            id: `wa_abs_${s.id}_${rec.date}`,
            student: s,
            badge: `غاب يوم ${rec.date}`,
            message: `ولي أمر الطالب/ة ${s.fullName} المحترم، نود إحاطتكم بتغيب الطالب عن الحصة بتاريخ (${rec.date}). يرجى المتابعة مع الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 للاطمئنان وضمان تعويض الدرس.`,
          };
        });
    }

    if (waSegment === 'top_scorers') {
      const bestMap = new Map<string, ExamAttempt>();
      for (const att of attempts) {
        if (att.status === 'in_progress' || !att.maxScore) continue;
        const pct = ((att.totalScore ?? att.objectiveScore ?? 0) / att.maxScore) * 100;
        if (pct >= 90) bestMap.set(att.studentId, att);
      }
      return activeStudents
        .filter((s) => bestMap.has(s.id))
        .map((s) => {
          const att = bestMap.get(s.id)!;
          const sc = att.totalScore ?? att.objectiveScore ?? 0;
          return {
            id: `wa_top_${s.id}_${att.examId}`,
            student: s,
            badge: `تفوق (${sc}/${att.maxScore})`,
            message: `بشرى سارة من الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜! نهنئكم بتفوق الطالب/ة ${s.fullName} وحصوله على (${sc}/${att.maxScore}) في "${att.examTitle || 'الامتحان'}". شكراً لمتابعتكم ودعمكم المستمر!`,
          };
        });
    }

    return activeStudents
      .filter((s) => !waGroupId || s.groupIds.includes(waGroupId))
      .map((s) => {
        const presentCount = attendance.filter((a) => a.studentId === s.id && a.status === 'present').length;
        const absentCount = attendance.filter((a) => a.studentId === s.id && a.status === 'absent').length;
        return {
          id: `wa_grp_${s.id}`,
          student: s,
          badge: `حضور: ${presentCount} | غياب: ${absentCount}`,
          message: `التقرير الدوري من منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 لولي أمر الطالب/ة ${s.fullName} (${s.grade}): إجمالي الحضور (${presentCount}) حصة، والغياب (${absentCount}). يسعدنا تواصلكم الدائم لمتابعة مستوى الطالب.`,
        };
      });
  }, [students, payments, attendance, attempts, waSegment, waGroupId]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    await saveAnnouncement({
      id: makeId('ann'),
      title: title.trim(),
      body: body.trim(),
      category,
      targetType,
      targetValue: targetType === 'all' || targetType === 'parents' ? '' : targetValue,
      pinned,
      publishDate,
      expiryDate,
      createdAt: new Date().toISOString(),
    });
    setTitle('');
    setBody('');
    setPinned(false);
    notify('success', 'تم نشر الإعلان وإرساله إلى بوابات المستهدفين.');
    await onRefresh();
  };

  const handleRunConsecutiveAbsenceScan = async () => {
    setScanningAbsences(true);
    try {
      const latestRecords = attendance
        .filter((a) => a.status === 'absent')
        .sort((a, b) => b.date.localeCompare(a.date));
      const result = await checkAndDispatchConsecutiveAbsenceAlerts({
        savedRecords: latestRecords,
        allAttendance: attendance,
        students,
        groups,
        schedule,
        existingAnnouncements: announcements,
      });
      if (result.triggeredCount > 0) {
        notify('success', `تم اكتشاف ${result.triggeredCount} حالات غياب لحصتين متتاليتين وإصدار إشعارات تلقائية.`);
        await onRefresh();
      } else {
        notify('info', 'لا توجد حالات غياب جديدة لحصتين متتاليتين بدون إشعار مسبق.');
      }
    } finally {
      setScanningAbsences(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
        <button
          type="button"
          onClick={() => setSubTab('announcements')}
          className={`px-4 py-2 rounded-lg text-xs font-black transition-colors ${
            subTab === 'announcements'
              ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          الإعلانات والتنبيهات ({announcements.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('whatsapp_queue')}
          className={`px-4 py-2 rounded-lg text-xs font-black transition-colors flex items-center gap-1.5 ${
            subTab === 'whatsapp_queue'
              ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
          <span>طابور رسائل واتساب الجماعي لولي الأمر</span>
        </button>
      </div>

      {subTab === 'whatsapp_queue' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-display font-bold flex items-center gap-2">
                <Send className="w-4 h-4 text-emerald-600" />
                <span>طابور إرسال تقارير أولياء الأمور عبر واتساب</span>
              </h3>
              <p className="text-xs text-slate-500">
                اختر الفئة المستهدفة لتوليد رسائل مخصصة باسم كل طالب، وأرسلها لولي الأمر بنقرة واحدة مع تتبع ما تم إرساله
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'defaulters', label: 'المتأخرون عن السداد' },
                { id: 'absentees', label: 'المتغيبون مؤخراً' },
                { id: 'top_scorers', label: 'تهنئة المتفوقين (90%+)' },
                { id: 'group_report', label: 'تقرير حضور لمجموعة' },
              ].map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setWaSegment(seg.id as typeof waSegment)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black border ${
                    waSegment === seg.id
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>
          </div>

          {waSegment === 'group_report' && (
            <div className="max-w-xs">
              <select
                value={waGroupId}
                onChange={(e) => setWaGroupId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
              >
                <option value="">كل المجموعات</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
          )}

          {waQueueItems.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">
              لا يوجد أولياء أمور مطابقون لهذه الفئة حالياً.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {waQueueItems.map((item) => {
                const isSent = Boolean(sentIds[item.id]);
                const url = buildWhatsAppUrl(item.student.parentPhone, item.message);
                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-xl border space-y-2 ${
                      isSent
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/15'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-black text-[#0A192F] dark:text-white">
                        {item.student.fullName} ({item.student.parentName})
                      </span>
                      <span className="text-[11px] font-bold text-[#C89B3C]">{item.badge}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.message}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-mono text-slate-400">{item.student.parentPhone}</span>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setSentIds((prev) => ({ ...prev, [item.id]: true }))}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black ${
                          isSent
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        {isSent ? <CheckCircle2 className="w-3.5 h-3.5" /> : <MessageCircle className="w-3.5 h-3.5" />}
                        <span>{isSent ? 'تم فتح الإرسال ✓' : 'إرسال عبر واتساب'}</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handlePublish}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
        <h3 className="text-base font-display font-bold flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[#C89B3C]" />
          <span>إرسال إعلان أو إشعار جديد</span>
        </h3>

        <div>
          <label className="block text-xs font-semibold mb-1">عنوان الإعلان *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">التصنيف</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">الفئة المستهدفة</label>
            <select
              value={targetType}
              onChange={(e) => {
                setTargetType(e.target.value as Announcement['targetType']);
                setTargetValue('');
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="all">لكل الطلاب</option>
              <option value="group">لمجموعة محددة</option>
              <option value="grade">لصف معين</option>
              <option value="student">لطالب محدد</option>
              <option value="parents">لأولياء الأمور</option>
            </select>
          </div>
        </div>

        {targetType === 'group' && (
          <select
            required
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          >
            <option value="">اختر المجموعة...</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        )}

        {targetType === 'grade' && (
          <select
            required
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          >
            <option value="">اختر الصف...</option>
            {ALL_GRADES.map((gr) => (
              <option key={gr} value={gr}>{gr}</option>
            ))}
          </select>
        )}

        {targetType === 'student' && (
          <select
            required
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
          >
            <option value="">اختر الطالب...</option>
            {students
              .filter((s) => !s.isArchived)
              .map((s) => (
                <option key={s.id} value={s.id}>{s.fullName}</option>
              ))}
          </select>
        )}

        <div>
          <label className="block text-xs font-semibold mb-1">نص الإعلان *</label>
          <textarea
            required
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">تاريخ النشر</label>
            <input
              type="date"
              value={publishDate}
              onChange={(e) => setPublishDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">تاريخ الانتهاء (اختياري)</label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={pinned}
            onChange={(e) => setPinned(e.target.checked)}
          />
          <span>تثبيت الإعلان في أعلى البوابات</span>
        </label>

        <button
          type="submit"
          className="w-full rounded-xl bg-[#0A192F] text-white py-3 text-sm font-semibold"
        >
          نشر الإعلان
        </button>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs text-slate-500 flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#C89B3C]" />
          <span>
            تُرسل الإشعارات تلقائياً إلى بوابة ولي الأمر والطالب عند غياب الطالب عن حصتين متتاليتين وفق جدول الحصص، ويمكنك متابعتها بنقرة واتساب مباشرة.
          </span>
        </div>
      </form>

      <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-display font-bold flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#C89B3C]" />
            <span>الإعلانات والإشعارات التلقائية ({announcements.length})</span>
          </h3>
          {attendance.length > 0 && (
            <button
              type="button"
              disabled={scanningAbsences}
              onClick={handleRunConsecutiveAbsenceScan}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] px-3 py-1.5 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${scanningAbsences ? 'animate-spin' : ''}`} />
              <span>فحص الغياب المتتالي (حصتين) وإصدار تنبيه</span>
            </button>
          )}
        </div>

        {announcements.length === 0 ? (
          <p className="text-sm text-slate-400 py-10 text-center">لا توجد إعلانات منشورة حتى الآن.</p>
        ) : (
          <div className="space-y-3">
            {announcements
              .slice()
              .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
              .map((a) => {
                const isAutoAbsence = Boolean(a.autoEventKey?.startsWith('abs2_'));
                const targetStudent =
                  a.targetType === 'student' && a.targetValue
                    ? students.find((s) => s.id === a.targetValue)
                    : undefined;
                const waUrl = targetStudent
                  ? buildWhatsAppUrl(targetStudent.parentPhone, `${a.title}\n\n${a.body}`)
                  : '';

                return (
                  <div
                    key={a.id}
                    className={`rounded-xl border p-4 space-y-2 ${
                      isAutoAbsence
                        ? 'border-amber-300 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/15'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {a.pinned && <Pin className="w-4 h-4 text-[#C89B3C] shrink-0" />}
                        {isAutoAbsence && <CalendarCheck className="w-4 h-4 text-amber-600 shrink-0" />}
                        <h4 className="font-bold text-sm">{a.title}</h4>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-bold hover:bg-emerald-700"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>واتساب لولي الأمر</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteAnnouncementById(a.id);
                            notify('success', 'تم حذف الإعلان.');
                            await onRefresh();
                          }}
                          className="text-red-600 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{a.body}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isAutoAbsence ? 'إشعار غياب تلقائي مرتبط بالجدول' : a.category} · المستهدف:{' '}
                      {targetStudent ? targetStudent.fullName : a.targetType} · نشر:{' '}
                      {a.publishDate || a.createdAt.slice(0, 10)}
                    </p>
                  </div>
                );
              })}
          </div>
        )}
      </div>
        </div>
      )}
    </div>
  );
};
