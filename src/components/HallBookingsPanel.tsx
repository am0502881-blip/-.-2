import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Plus,
  QrCode,
  Search,
  Ticket,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { ALL_GRADES, SUBJECTS, type Group, type HallBookingEntry, type HallBookingSession, type HallSeatCount, type PlatformSettings, type Student } from '../types';
import {
  cancelHallBooking,
  checkInHallBooking,
  makeId,
  saveHallSessionsToSettings,
} from '../services/platformService';
import { formatUserError } from '../lib/clipboard';
import { QRScannerModal } from './QRScannerModal';

interface HallBookingsPanelProps {
  settings?: PlatformSettings;
  students: Student[];
  groups: Group[];
  hallBookings: HallBookingEntry[];
  hallSeatCounts: HallSeatCount[];
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const HallBookingsPanel: React.FC<HallBookingsPanelProps> = ({
  settings,
  students,
  groups,
  hallBookings,
  hallSeatCounts,
  onRefresh,
  notify,
}) => {
  const sessions: HallBookingSession[] = settings?.hallSessions || [];
  const [title, setTitle] = useState('');
  const [hallName, setHallName] = useState('القاعة الرئيسية (أ)');
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('16:00');
  const [grade, setGrade] = useState(ALL_GRADES[6] || 'الصف الأول الإعدادي');
  const [subject, setSubject] = useState(settings?.subjects?.[0] || SUBJECTS[0]);
  const [maxSeats, setMaxSeats] = useState(60);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [selectedSessionId, setSelectedSessionId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [ticketQrOpen, setTicketQrOpen] = useState(false);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  const seatCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of hallSeatCounts) {
      map.set(c.sessionId, c.bookedCount);
    }
    return map;
  }, [hallSeatCounts]);

  const activeBookings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return hallBookings
      .filter((b) => {
        if (selectedSessionId !== 'all' && b.sessionId !== selectedSessionId) return false;
        if (q) {
          return (
            b.studentName.toLowerCase().includes(q) ||
            b.ticketCode.toLowerCase().includes(q) ||
            b.sessionTitle.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.seatNumber - b.seatNumber || b.createdAt.localeCompare(a.createdAt));
  }, [hallBookings, selectedSessionId, searchTerm]);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !hallName.trim()) {
      notify('error', 'أدخل عنوان الحصة / المراجعة واسم القاعة.');
      return;
    }
    setSaving(true);
    try {
      const nextSession: HallBookingSession = {
        id: makeId('hall'),
        title: title.trim(),
        hallName: hallName.trim(),
        sessionDate,
        startTime,
        grade,
        subject,
        maxSeats: Math.max(5, Math.min(2000, Number(maxSeats) || 50)),
        notes: notes.trim() || undefined,
        active: true,
        createdAt: new Date().toISOString(),
      };
      await saveHallSessionsToSettings([nextSession, ...sessions]);
      setTitle('');
      setNotes('');
      notify('success', `تم فتح الحجز لقاعة "${nextSession.title}" (${nextSession.maxSeats} مقعد).`);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ جلسة القاعة.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSession = async (sessionId: string) => {
    try {
      const updated = sessions.map((s) =>
        s.id === sessionId ? { ...s, active: !s.active } : s
      );
      await saveHallSessionsToSettings(updated);
      notify('info', 'تم تحديث حالة الحجز لهذه القاعة.');
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تحديث حالة القاعة.'));
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      const updated = sessions.filter((s) => s.id !== sessionId);
      await saveHallSessionsToSettings(updated);
      notify('info', 'تمت إزالة القاعة من الحجز.');
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حذف القاعة.'));
    }
  };

  const handleCheckIn = async (booking: HallBookingEntry) => {
    setBusyBookingId(booking.id);
    try {
      const stu = students.find((s) => s.id === booking.studentId);
      const grpId = stu?.groupIds?.[0] || groups.find((g) => g.grade === booking.grade)?.id;
      await checkInHallBooking(booking, grpId);
      notify('success', `تم تسجيل دخول ${booking.studentName} (مقعد #${booking.seatNumber}) ورصد الحضور.`);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تسجيل دخول الطالب.'));
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleScanTicket = async (rawCode: string): Promise<{ ok: boolean; message: string }> => {
    const clean = rawCode.trim().toUpperCase();
    const matched = hallBookings.find(
      (b) => b.ticketCode.toUpperCase() === clean || clean.includes(b.ticketCode.toUpperCase())
    );
    if (!matched) {
      return { ok: false, message: `لا توجد تذكرة حجز مطابقة للرمز (${rawCode}).` };
    }
    if (matched.status === 'cancelled') {
      return { ok: false, message: `تذكرة ${matched.studentName} ملغاة.` };
    }
    if (matched.status === 'checked_in') {
      return { ok: true, message: `تم تسجيل دخول ${matched.studentName} مسبقاً (مقعد #${matched.seatNumber}).` };
    }
    await handleCheckIn(matched);
    return {
      ok: true,
      message: `تم التحضير بنجاح: ${matched.studentName} — مقعد #${matched.seatNumber} (${matched.hallName})`,
    };
  };

  return (
    <div className="space-y-6">
      {/* Create New Hall Session Form */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#C89B3C]" />
              <span>حجز القاعات والمراجعات الكبرى + تذاكر الدخول بالـ QR</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              حدد سعة القاعة وموعد المراجعة ليحجز الطلاب مقاعدهم من بواباتهم ويظهر لهم رمز QR فوري لدخول القاعة
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTicketQrOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-4 py-2 text-xs font-bold"
          >
            <QrCode className="w-4 h-4" />
            <span>مسح تذكرة دخول قاعة (QR)</span>
          </button>
        </div>

        <form onSubmit={handleCreateSession} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="عنوان المراجعة (مثلاً: مراجعة ليلة الامتحان)"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <input
            type="text"
            required
            value={hallName}
            onChange={(e) => setHallName(e.target.value)}
            placeholder="اسم القاعة / السنتر"
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
          />
          <select
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
          >
            <option value="كل الصفوف">كل الصفوف</option>
            {ALL_GRADES.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
          </select>
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
          >
            {(settings?.subjects?.length ? settings.subjects : SUBJECTS).map((sub) => (
              <option key={sub} value={sub}>{sub}</option>
            ))}
          </select>
          <input
            type="date"
            value={sessionDate}
            onChange={(e) => setSessionDate(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
          />
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
          />
          <div className="flex items-center gap-2">
            <label className="text-slate-500 shrink-0">سعة المقاعد:</label>
            <input
              type="number"
              min={5}
              max={2000}
              value={maxSeats}
              onChange={(e) => setMaxSeats(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 tabular-nums font-bold"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 font-bold disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'جاري الفتح...' : 'فتح حجز القاعة'}</span>
          </button>
        </form>
      </div>

      {/* Sessions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sessions.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-10 text-center text-sm text-slate-400">
            لم يتم إنشاء قاعات حجز بعد. أضف أول جلسة مراجعة أو قاعة حصة بالأعلى.
          </div>
        ) : (
          sessions.map((sess) => {
            const booked = Math.max(
              seatCountMap.get(sess.id) || 0,
              hallBookings.filter((b) => b.sessionId === sess.id && b.status !== 'cancelled').length
            );
            const pct = Math.min(100, Math.round((booked / Math.max(1, sess.maxSeats)) * 100));
            return (
              <div
                key={sess.id}
                className={`rounded-2xl border p-4 bg-white dark:bg-[#0D1B30] space-y-3 ${
                  sess.active ? 'border-slate-200 dark:border-slate-800' : 'border-slate-200/60 opacity-70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">{sess.title}</h4>
                    <p className="text-xs text-[#9A721C] dark:text-[#D4AF37] font-semibold mt-0.5">
                      {sess.hallName} · {sess.grade}
                    </p>
                  </div>
                  <span className={`text-[11px] font-bold ${sess.active ? 'text-emerald-600' : 'text-slate-400'}`}>
                    {sess.active ? '● مفتوح' : '● مغلق'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
                  <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{sess.sessionDate}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{sess.startTime}</span>
                  <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" />{booked} / {sess.maxSeats} مقعد</span>
                </div>

                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${pct >= 90 ? 'bg-rose-500' : 'bg-[#C89B3C]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedSessionId(sess.id)}
                    className="text-[#0A192F] dark:text-[#D4AF37] font-bold hover:underline"
                  >
                    عرض الحجوزات ({hallBookings.filter((b) => b.sessionId === sess.id).length})
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleToggleSession(sess.id)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                    >
                      {sess.active ? 'إغلاق' : 'تفعيل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSession(sess.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      title="حذف القاعة"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Reservations Roster */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h4 className="text-sm font-display font-bold flex items-center gap-2">
            <Ticket className="w-4 h-4 text-[#C89B3C]" />
            <span>تذاكر الحجز الصادرة ({activeBookings.length})</span>
          </h4>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="بحث بالطالب أو كود التذكرة..."
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-3 py-1.5"
              />
            </div>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
            >
              <option value="all">كل القاعات</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>{s.title}</option>
              ))}
            </select>
          </div>
        </div>

        {activeBookings.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">لا توجد حجوزات مسجلة مطابقة للبحث.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-3">رقم المقعد</th>
                  <th className="py-2.5 px-3">الطالب</th>
                  <th className="py-2.5 px-3">القاعة والموعد</th>
                  <th className="py-2.5 px-3">رمز التذكرة</th>
                  <th className="py-2.5 px-3">الحالة</th>
                  <th className="py-2.5 px-3 text-left">تحضير</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeBookings.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-[#0A192F] dark:text-[#D4AF37]">
                      #{b.seatNumber}
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-bold text-slate-900 dark:text-white">{b.studentName}</p>
                      <p className="text-[11px] text-slate-400">{b.grade}</p>
                    </td>
                    <td className="py-2.5 px-3">
                      <p className="font-semibold">{b.sessionTitle}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">{b.hallName} · {b.sessionDate}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]" dir="ltr">{b.ticketCode}</td>
                    <td className="py-2.5 px-3 font-bold">
                      {b.status === 'checked_in' ? (
                        <span className="text-emerald-600">● حضر القاعة</span>
                      ) : b.status === 'cancelled' ? (
                        <span className="text-slate-400">● ملغي</span>
                      ) : (
                        <span className="text-amber-600">● محجوز</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-left">
                      <div className="inline-flex items-center gap-1.5">
                        {b.status === 'reserved' && (
                          <button
                            type="button"
                            disabled={busyBookingId === b.id}
                            onClick={() => void handleCheckIn(b)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 font-bold disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>تحضير الدخول</span>
                          </button>
                        )}
                        {b.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await cancelHallBooking(b);
                              notify('info', `تم إلغاء حجز مقعد #${b.seatNumber}.`);
                              await onRefresh();
                            }}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="إلغاء الحجز"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {ticketQrOpen && (
        <QRScannerModal
          open={ticketQrOpen}
          title="مسح تذكرة دخول القاعة (QR)"
          onClose={() => setTicketQrOpen(false)}
          onDetectedCode={(code) => {
            void handleScanTicket(code).then((res) => {
              notify(res.ok ? 'success' : 'error', res.message);
            });
          }}
        />
      )}
    </div>
  );
};
