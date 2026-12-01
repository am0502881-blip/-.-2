import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  History,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  Trash2,
  Trophy,
} from 'lucide-react';
import type {
  DiplomaActivityLog,
  DiplomaMember,
  DiplomaQnaQuestion,
  DiplomaQnaReply,
} from '../../types';
import {
  awardDiplomaPoints,
  deleteDiplomaQnaQuestion,
  fetchDiplomaQnaReplies,
  logDiplomaActivity,
  makeId,
  markBestDiplomaQnaReply,
  saveDiplomaQnaQuestion,
  saveDiplomaQnaReply,
} from '../../services/platformService';
import { formatUserError } from '../../lib/clipboard';

interface DiplomaQnaAndLeaderboardPanelProps {
  departmentId: string;
  departmentName: string;
  courseOptions: string[];
  questions: DiplomaQnaQuestion[];
  members: DiplomaMember[];
  activityLogs: DiplomaActivityLog[];
  currentUserUid: string;
  currentUserName: string;
  effectiveRole: 'owner' | 'dept_admin' | 'member';
  canManageQna: boolean;
  readOnlyDemo?: boolean;
  onPatchLocalState: (patch: {
    diplomaQnaQuestions?: DiplomaQnaQuestion[];
    diplomaMembers?: DiplomaMember[];
  }) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const DiplomaQnaAndLeaderboardPanel: React.FC<DiplomaQnaAndLeaderboardPanelProps> = ({
  departmentId,
  departmentName,
  courseOptions,
  questions,
  members,
  activityLogs,
  currentUserUid,
  currentUserName,
  effectiveRole,
  canManageQna,
  readOnlyDemo = false,
  onPatchLocalState,
  notify,
}) => {
  const [qCourse, setQCourse] = useState(courseOptions[0] || 'عام');
  const [qTitle, setQTitle] = useState('');
  const [qBody, setQBody] = useState('');
  const [postingQ, setPostingQ] = useState(false);

  const [filterCourse, setFilterCourse] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'answered'>('all');

  const [expandedQId, setExpandedQId] = useState<string | null>(null);
  const [repliesMap, setRepliesMap] = useState<Record<string, DiplomaQnaReply[]>>({});
  const [loadingRepliesId, setLoadingRepliesId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);

  const filteredQuestions = useMemo(() => {
    return questions
      .filter((q) => departmentId === 'all' || !q.departmentId || q.departmentId === departmentId)
      .filter((q) => (filterCourse === 'all' ? true : q.courseName === filterCourse))
      .filter((q) => (filterStatus === 'all' ? true : q.status === filterStatus));
  }, [questions, departmentId, filterCourse, filterStatus]);

  const rankedMembers = useMemo(() => {
    return [...members]
      .filter((m) => m.active !== false)
      .filter((m) => departmentId === 'all' || !m.departmentId || m.departmentId === departmentId)
      .sort((a, b) => (b.points || 0) - (a.points || 0));
  }, [members, departmentId]);

  const visibleLogs = useMemo(() => {
    return activityLogs.filter(
      (l) => departmentId === 'all' || !l.departmentId || l.departmentId === departmentId
    );
  }, [activityLogs, departmentId]);

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyDemo || !currentUserUid) return;
    if (!qTitle.trim() || !qBody.trim()) {
      notify('error', 'اكتب عنوان السؤال وتفاصيله أولاً.');
      return;
    }
    const targetDeptId = departmentId === 'all' ? 'dept_general' : departmentId;
    setPostingQ(true);
    try {
      const now = new Date().toISOString();
      const qObj: DiplomaQnaQuestion = {
        id: makeId('dqna'),
        departmentId: targetDeptId,
        departmentName,
        courseName: qCourse || 'عام',
        title: qTitle.trim(),
        body: qBody.trim(),
        authorUid: currentUserUid,
        authorName: currentUserName,
        authorRole: effectiveRole,
        status: 'open',
        repliesCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await saveDiplomaQnaQuestion(qObj);
      onPatchLocalState({ diplomaQnaQuestions: [saved, ...questions] });
      setQTitle('');
      setQBody('');
      void awardDiplomaPoints(currentUserUid, 5);
      notify('success', 'تم نشر سؤالك في بنك الاستفسارات (+5 نقاط).');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر نشر السؤال.'));
    } finally {
      setPostingQ(false);
    }
  };

  const handleToggleQuestion = async (qId: string) => {
    if (expandedQId === qId) {
      setExpandedQId(null);
      return;
    }
    setExpandedQId(qId);
    if (!repliesMap[qId]) {
      setLoadingRepliesId(qId);
      try {
        const list = await fetchDiplomaQnaReplies(qId);
        setRepliesMap((prev) => ({ ...prev, [qId]: list }));
      } catch {
        setRepliesMap((prev) => ({ ...prev, [qId]: [] }));
      } finally {
        setLoadingRepliesId(null);
      }
    }
  };

  const handleSendReply = async (q: DiplomaQnaQuestion) => {
    if (readOnlyDemo || !currentUserUid) return;
    const text = (replyDrafts[q.id] || '').trim();
    if (!text) return;
    setSendingReplyId(q.id);
    try {
      const reply: DiplomaQnaReply = {
        id: makeId('drep'),
        questionId: q.id,
        departmentId: q.departmentId,
        authorUid: currentUserUid,
        authorName: currentUserName,
        authorRole: effectiveRole,
        body: text,
        isBest: false,
        createdAt: new Date().toISOString(),
      };
      const saved = await saveDiplomaQnaReply(reply, q);
      setRepliesMap((prev) => ({
        ...prev,
        [q.id]: [...(prev[q.id] || []), saved],
      }));
      setReplyDrafts((prev) => ({ ...prev, [q.id]: '' }));
      onPatchLocalState({
        diplomaQnaQuestions: questions.map((item) =>
          item.id === q.id ? { ...item, repliesCount: (item.repliesCount || 0) + 1 } : item
        ),
      });
      void awardDiplomaPoints(currentUserUid, 5);
      notify('success', 'تمت إضافة إجابتك (+5 نقاط).');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر إرسال الرد.'));
    } finally {
      setSendingReplyId(null);
    }
  };

  const handleMarkBest = async (q: DiplomaQnaQuestion, reply: DiplomaQnaReply) => {
    if (!canManageQna || readOnlyDemo) return;
    try {
      await markBestDiplomaQnaReply(q, reply);
      setRepliesMap((prev) => ({
        ...prev,
        [q.id]: (prev[q.id] || []).map((r) => ({ ...r, isBest: r.id === reply.id })),
      }));
      onPatchLocalState({
        diplomaQnaQuestions: questions.map((item) =>
          item.id === q.id
            ? { ...item, status: 'answered', bestReplyId: reply.id }
            : item
        ),
      });
      void logDiplomaActivity({
        departmentId: q.departmentId,
        departmentName: q.departmentName,
        actorUid: currentUserUid,
        actorName: currentUserName,
        actorRole: effectiveRole,
        action: 'اعتماد أفضل إجابة في Q&A',
        targetType: 'qna',
        targetTitle: q.title,
      });
      notify('success', `تم اعتماد إجابة ${reply.authorName} كأفضل إجابة (+15 نقطة).`);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر اعتماد الإجابة.'));
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Q&A Column */}
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-[#C89B3C]" />
            <span>طرح سؤال أو استفسار منهجي في بنك القسم (Q&A)</span>
          </h2>
          <form onSubmit={(e) => void handleAskQuestion(e)} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={qCourse}
                onChange={(e) => setQCourse(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {courseOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={qTitle}
                onChange={(e) => setQTitle(e.target.value)}
                placeholder="عنوان مختصر للسؤال..."
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              rows={2}
              required
              value={qBody}
              onChange={(e) => setQBody(e.target.value)}
              placeholder="اشرح النقطة أو الجزئية التي تحتاج توضيحاً من أدمن القسم أو الزملاء..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
            />
            <button
              type="submit"
              disabled={postingQ}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              {postingQ ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>نشر السؤال للجميع</span>
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              بنك الأسئلة والمناقشات المنظمة ({filteredQuestions.length})
            </h3>
            <div className="flex items-center gap-2 text-xs">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as 'all' | 'open' | 'answered')}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              >
                <option value="all">كل الحالات</option>
                <option value="open">بانتظار حل معتمد</option>
                <option value="answered">محلولة ومعتمدة</option>
              </select>
              <select
                value={filterCourse}
                onChange={(e) => setFilterCourse(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              >
                <option value="all">كل المقررات</option>
                {courseOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredQuestions.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              لا توجد أسئلة منشورة في هذا القسم حتى الآن.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredQuestions.map((q) => {
                const isOpen = expandedQId === q.id;
                const replies = repliesMap[q.id] || [];
                return (
                  <div
                    key={q.id}
                    className={`rounded-xl border p-4 space-y-2 ${
                      q.status === 'answered'
                        ? 'border-emerald-200 dark:border-emerald-900/50'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                          {q.courseName} · بواسطة {q.authorName} ·{' '}
                          <span
                            className={
                              q.status === 'answered'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-300'
                            }
                          >
                            {q.status === 'answered' ? 'تم اعتماد الحل' : 'مفتوح للنقاش'}
                          </span>
                        </p>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {q.title}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleQuestion(q.id)}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-bold tabular-nums"
                        >
                          {isOpen ? 'إخفاء' : `الإجابات (${q.repliesCount || 0})`}
                        </button>
                        {(canManageQna || q.authorUid === currentUserUid) && (
                          <button
                            type="button"
                            onClick={() =>
                              void deleteDiplomaQnaQuestion(q.id).then(() =>
                                onPatchLocalState({
                                  diplomaQnaQuestions: questions.filter((item) => item.id !== q.id),
                                })
                              )
                            }
                            className="p-1 text-slate-400 hover:text-red-600"
                            title="حذف السؤال"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                      {q.body}
                    </p>

                    {isOpen && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                        {loadingRepliesId === q.id ? (
                          <p className="text-slate-400">جاري تحميل الإجابات...</p>
                        ) : replies.length === 0 ? (
                          <p className="text-slate-400">لا توجد إجابات بعد — كن أول من يشارك!</p>
                        ) : (
                          replies.map((r) => (
                            <div
                              key={r.id}
                              className={`rounded-lg border p-2.5 space-y-1 ${
                                r.isBest
                                  ? 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/20'
                                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                                  {r.isBest && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                                  <span>{r.authorName}</span>
                                  {r.isBest && (
                                    <span className="text-emerald-700 dark:text-emerald-400">
                                      (أفضل إجابة معتمدة)
                                    </span>
                                  )}
                                </span>
                                {canManageQna && !r.isBest && (
                                  <button
                                    type="button"
                                    onClick={() => void handleMarkBest(q, r)}
                                    className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                                  >
                                    اعتماد كأفضل إجابة
                                  </button>
                                )}
                              </div>
                              <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                                {r.body}
                              </p>
                            </div>
                          ))
                        )}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={replyDrafts[q.id] || ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                            placeholder="اكتب إجابتك أو توضيحك..."
                            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                          />
                          <button
                            type="button"
                            disabled={sendingReplyId === q.id}
                            onClick={() => void handleSendReply(q)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
                          >
                            <Send className="w-3 h-3" />
                            <span>رد</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Leaderboard & Admin Activity Logs Column */}
      <div className="lg:col-span-5 space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#C89B3C]" />
            <span>لوحة الشرف ونقاط التميز في القسم ({rankedMembers.length})</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            تُحتسب النقاط تلقائياً من امتحانات البابل شيت (+10 إلى +20)، تسليم التكليفات (+15)، وتحضير الدروس والمشاركة في Q&A.
          </p>

          {rankedMembers.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              لا يوجد أعضاء مسجلون في هذا القسم بعد.
            </p>
          ) : (
            <div className="space-y-2">
              {rankedMembers.slice(0, 15).map((m, idx) => (
                <div
                  key={m.uid}
                  className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs ${
                    idx === 0
                      ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/15'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#0A192F] text-[#D4AF37] font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">
                        {m.displayName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {m.role === 'dept_admin' ? 'أدمن القسم' : 'طالب القسم'}
                        {m.studyStreakDays && m.studyStreakDays > 0
                          ? ` · سلسلة ${m.studyStreakDays} يوم`
                          : ''}
                        {m.earnedBadges && m.earnedBadges.length > 0 ? ` · ${m.earnedBadges[0]}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-[#9A721C] dark:text-[#D4AF37] tabular-nums shrink-0">
                    <Award className="w-3.5 h-3.5" />
                    <span>{m.points || 0} نقطة</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {(effectiveRole === 'owner' || effectiveRole === 'dept_admin') && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
            <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-4 h-4 text-[#C89B3C]" />
              <span>سجل نشاط وإدارة القسم ({visibleLogs.length})</span>
            </h3>
            {visibleLogs.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">لا توجد حركات مسجلة بعد.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pl-1 text-xs">
                {visibleLogs.slice(0, 25).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {log.actorName}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {new Date(log.createdAt).toLocaleDateString('ar-EG')}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      {log.action}: <strong>{log.targetTitle}</strong>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
