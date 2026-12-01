import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  Archive,
  ArchiveRestore,
  Bell,
  Calendar,
  CheckCircle2,
  Compass,
  Flag,
  HelpCircle,
  Lock,
  MessageCircle,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import type {
  DiplomaChatMessage,
  DiplomaNotice,
  DiplomaNoticeType,
  DiplomaStudyGroup,
} from '../../types';
import {
  acknowledgeDiplomaNotice,
  DEFAULT_PLATFORM_SETTINGS,
  deleteDiplomaChatMessage,
  deleteDiplomaNoticeById,
  deleteDiplomaStudyGroupById,
  joinDiplomaStudyGroup,
  leaveDiplomaStudyGroup,
  makeId,
  resolveDiplomaContentReport,
  saveDiplomaCatalogSettings,
  saveDiplomaNotice,
  saveDiplomaStudyGroup,
  sendDiplomaChatMessage,
  sendScopedDiplomaNotification,
  submitDiplomaContentReport,
} from '../../services/platformService';
import { DiplomaQnaAndLeaderboardPanel } from './DiplomaQnaAndLeaderboardPanel';
import { DiplomaPracticumAndPlanPanel } from './DiplomaPracticumAndPlanPanel';
import { canAccessDepartment, hasDiplomaPerm, isDiplomaAdminUser, type DiplomaSharedContext } from './diplomaTypes';

interface DiplomaCommunityViewProps {
  ctx: DiplomaSharedContext;
}

export const DiplomaCommunityView: React.FC<DiplomaCommunityViewProps> = ({ ctx }) => {
  const [subTab, setSubTab] = useState<
    'chats' | 'qna' | 'study_groups' | 'notices_schedule' | 'practicum' | 'reports_queue'
  >('chats');

  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    ctx.memberProfile?.departmentId || ctx.departments[0]?.id || 'all'
  );

  // Real-time chat messages
  const [chatMessages, setChatMessages] = useState<DiplomaChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  // Study Groups Modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [grpName, setGrpName] = useState('');
  const [grpDesc, setGrpDesc] = useState('');
  const [grpCourseName, setGrpCourseName] = useState('');

  // Notice Publisher Modal
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [ntcTitle, setNtcTitle] = useState('');
  const [ntcBody, setNtcBody] = useState('');
  const [ntcType, setNtcType] = useState<DiplomaNoticeType>('urgent_alert');
  const [ntcEventDate, setNtcEventDate] = useState('');
  const [ntcEventTime, setNtcEventTime] = useState('');
  const [ntcLocation, setNtcLocation] = useState('');
  const [ntcPinned, setNtcPinned] = useState(true);
  const [showArchivedNotices, setShowArchivedNotices] = useState(false);

  const isScopedAdmin = isDiplomaAdminUser(ctx) && !ctx.isOwner;
  const canManageNotices = ctx.isOwner || hasDiplomaPerm(ctx, 'notices');
  const canManageQna = ctx.isOwner || hasDiplomaPerm(ctx, 'qna');
  const canManagePracticum = ctx.isOwner || hasDiplomaPerm(ctx, 'practicum');
  const canModerateReports =
    ctx.isOwner ||
    hasDiplomaPerm(ctx, 'content_approval') ||
    hasDiplomaPerm(ctx, 'students_manage') ||
    hasDiplomaPerm(ctx, 'qna');

  const allowedSubTabs = useMemo(() => {
    const out: Array<'chats' | 'qna' | 'study_groups' | 'notices_schedule' | 'practicum' | 'reports_queue'> = [];
    if (!isScopedAdmin || canManageQna) {
      out.push('chats', 'qna', 'study_groups');
    }
    if (!isScopedAdmin || canManageNotices) {
      out.push('notices_schedule');
    }
    if (!isScopedAdmin || canManagePracticum) {
      out.push('practicum');
    }
    if (canModerateReports) {
      out.push('reports_queue');
    }
    return out;
  }, [isScopedAdmin, canManageQna, canManageNotices, canManagePracticum, canModerateReports]);

  useEffect(() => {
    if (allowedSubTabs.length > 0 && !allowedSubTabs.includes(subTab)) {
      setSubTab(allowedSubTabs[0]);
    }
  }, [allowedSubTabs, subTab]);

  useEffect(() => {
    const q =
      !ctx.isOwner && selectedDeptId !== 'all'
        ? query(
            collection(db, 'diplomaChats'),
            where('departmentId', '==', selectedDeptId),
            orderBy('createdAt', 'desc')
          )
        : query(collection(db, 'diplomaChats'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setChatMessages(snap.docs.slice(0, 60).map((d) => d.data() as DiplomaChatMessage).reverse());
      },
      () => {
        setChatMessages([]);
      }
    );
    return () => unsub();
  }, [ctx.isOwner, selectedDeptId]);

  const effectiveDeptObj = useMemo(
    () => ctx.departments.find((d) => d.id === selectedDeptId) || ctx.departments[0],
    [ctx.departments, selectedDeptId]
  );

  const courseOptions = useMemo(
    () => ctx.courses.filter((c) => !c.archived).map((c) => c.name),
    [ctx.courses]
  );

  const visibleStudyGroups = useMemo(() => {
    return ctx.studyGroups.filter(
      (g) => !g.departmentId || canAccessDepartment(ctx, g.departmentId)
    );
  }, [ctx]);

  const archivedNoticeIds = useMemo(
    () => ctx.platformSettings?.archivedNoticeIds || [],
    [ctx.platformSettings?.archivedNoticeIds]
  );

  const visibleNotices = useMemo(() => {
    return ctx.notices
      .filter((n) => !n.departmentId || canAccessDepartment(ctx, n.departmentId))
      .filter((n) => (showArchivedNotices ? true : !archivedNoticeIds.includes(n.id)))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  }, [ctx, archivedNoticeIds, showArchivedNotices]);

  const isChatLockedForDept = useMemo(() => {
    if (ctx.isOwner) return false;
    const deptKey = effectiveDeptObj?.id || 'dept_general';
    return Boolean(ctx.platformSettings?.disabledChatDepartmentIds?.includes(deptKey));
  }, [ctx.isOwner, ctx.platformSettings?.disabledChatDepartmentIds, effectiveDeptObj?.id]);

  const handleToggleArchiveNotice = async (noticeId: string) => {
    if (ctx.readOnlyDemo) return;
    const base = ctx.platformSettings || DEFAULT_PLATFORM_SETTINGS;
    const current = base.archivedNoticeIds || [];
    const exists = current.includes(noticeId);
    const nextIds = exists ? current.filter((x) => x !== noticeId) : [...current, noticeId];
    const updated = { ...base, archivedNoticeIds: nextIds, updatedAt: new Date().toISOString() };
    await saveDiplomaCatalogSettings({ archivedNoticeIds: nextIds });
    ctx.onPatchLocalState({ platformSettings: updated });
    ctx.notify('info', exists ? 'تم استعادة التنبيه من الأرشيف.' : 'تمت أرشفة التنبيه بنجاح.');
  };

  const mappedRoleForPanel: 'owner' | 'dept_admin' | 'member' = ctx.isOwner
    ? 'owner'
    : ctx.memberRole !== 'member'
    ? 'dept_admin'
    : 'member';

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isChatLockedForDept) return;
    setSendingChat(true);
    try {
      await sendDiplomaChatMessage({
        senderUid: ctx.currentUserUid,
        senderName: ctx.currentUserName,
        senderRole: ctx.memberRole,
        departmentId: effectiveDeptObj?.id || 'dept_general',
        departmentName: effectiveDeptObj?.name || 'الدبلومة التربوية',
        text: chatInput.trim(),
        disabledChatDepartmentIds: ctx.platformSettings?.disabledChatDepartmentIds,
      });
      setChatInput('');
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر إرسال الرسالة.');
    } finally {
      setSendingChat(false);
    }
  };

  const handleCreateStudyGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grpName.trim()) return;
    const saved = await saveDiplomaStudyGroup({
      id: makeId('dsgp'),
      name: grpName.trim(),
      description: grpDesc.trim() || undefined,
      courseName: grpCourseName.trim() || undefined,
      departmentId: effectiveDeptObj?.id,
      creatorUid: ctx.currentUserUid,
      creatorName: ctx.currentUserName,
      memberUids: [ctx.currentUserUid],
      memberNames: [ctx.currentUserName],
      maxMembers: 30,
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    ctx.onPatchLocalState({ diplomaStudyGroups: [saved, ...ctx.studyGroups] });
    setGroupModalOpen(false);
    setGrpName('');
    setGrpDesc('');
    ctx.notify('success', `تم إنشاء مجموعة المذاكرة "${saved.name}".`);
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ntcTitle.trim() || !ntcBody.trim()) return;
    const saved = await saveDiplomaNotice({
      id: makeId('dntc'),
      departmentId: effectiveDeptObj?.id || 'dept_general',
      departmentName: effectiveDeptObj?.name || 'التربوي',
      title: ntcTitle.trim(),
      body: ntcBody.trim(),
      noticeType: ntcType,
      eventDate: ntcEventDate || undefined,
      eventTime: ntcEventTime || undefined,
      location: ntcLocation || undefined,
      pinned: ntcPinned,
      createdByUid: ctx.currentUserUid,
      createdByName: ctx.currentUserName,
      createdByRole: ctx.isOwner ? 'owner' : 'dept_admin',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    ctx.onPatchLocalState({ diplomaNotices: [saved, ...ctx.notices] });
    void sendScopedDiplomaNotification({
      departmentId: saved.departmentId,
      kind: ntcType === 'urgent_alert' ? 'notice_urgent' : 'general',
      title: saved.title,
      body: saved.body.slice(0, 200),
      linkTab: 'community',
      linkEntityId: saved.id,
    });
    setNoticeModalOpen(false);
    setNtcTitle('');
    setNtcBody('');
    ctx.notify('success', 'تم نشر التنبيه وإرسال إشعار لأعضاء النطاق.');
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation + Dept scope filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-1 gap-1">
          {[
            { id: 'chats' as const, label: 'ساحة المناقشات', icon: MessageCircle },
            { id: 'qna' as const, label: 'بنك الأسئلة المتفاعلة', icon: HelpCircle },
            { id: 'study_groups' as const, label: `مجموعات المذاكرة (${visibleStudyGroups.length})`, icon: Users },
            { id: 'notices_schedule' as const, label: `التنبيهات والمواعيد (${visibleNotices.length})`, icon: Bell },
            { id: 'practicum' as const, label: 'التربية العملية', icon: Compass },
            {
              id: 'reports_queue' as const,
              label: `البلاغات (${ctx.contentReports.filter((r) => r.status === 'open').length})`,
              icon: Flag,
            },
          ]
            .filter((item) => allowedSubTabs.includes(item.id))
            .map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                  subTab === item.id
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <select
          value={selectedDeptId}
          onChange={(e) => setSelectedDeptId(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
        >
          {ctx.isOwner && <option value="all">جميع التخصصات</option>}
          {ctx.departments
            .filter((d) => !d.isShared && canAccessDepartment(ctx, d.id))
            .map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
        </select>
      </div>

      {/* Chats */}
      {subTab === 'chats' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            ساحة الحوار العلمي والنقاشات المباشرة
          </h3>
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {chatMessages.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">
                لا توجد رسائل في هذه الساحة حتى الآن — ابدأ النقاش العلمي!
              </p>
            ) : (
              chatMessages.map((msg) => {
                const isMine = msg.senderUid === ctx.currentUserUid;
                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border p-3 text-xs space-y-1 ${
                      isMine
                        ? 'border-[#C89B3C]/60 bg-amber-50/40 dark:bg-amber-950/15'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {msg.senderName} ·{' '}
                        <span className="text-[10px] text-slate-500">
                          {msg.departmentName || 'التربوي'}
                        </span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                          {msg.createdAt.slice(11, 16)}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await submitDiplomaContentReport({
                              reporterUid: ctx.currentUserUid,
                              reporterName: ctx.currentUserName,
                              targetType: 'chat',
                              targetId: msg.id,
                              departmentId: msg.departmentId,
                              reason: 'مخالفة آداب الحوار أو محتوى غير مناسب',
                              details: msg.text.slice(0, 120),
                            });
                            ctx.notify('info', 'تم الإبلاغ عن الرسالة للمسؤولين.');
                          }}
                          className="text-slate-400 hover:text-rose-600"
                          title="إبلاغ"
                        >
                          <Flag className="w-3 h-3" />
                        </button>
                        {(isMine || ctx.isOwner) && (
                          <button
                            type="button"
                            onClick={() => void deleteDiplomaChatMessage(msg.id)}
                            className="text-rose-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{msg.text}</p>
                  </div>
                );
              })
            )}
          </div>
          {isChatLockedForDept ? (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <Lock className="w-4 h-4 shrink-0" />
              <span>تم تعطيل الشات في هذا التخصص مؤقتاً بواسطة المالك من مركز القيادة.</span>
            </div>
          ) : (
            <form onSubmit={handleSendChat} className="flex items-center gap-2 pt-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="اكتب مشاركتك أو سؤالك العلمي..."
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs"
              />
              <button
                type="submit"
                disabled={sendingChat}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 text-xs font-bold"
              >
                <Send className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>إرسال</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* Q&A + Leaderboard */}
      {subTab === 'qna' && (
        <DiplomaQnaAndLeaderboardPanel
          departmentId={selectedDeptId}
          departmentName={effectiveDeptObj?.name || 'الدبلومة التربوية'}
          courseOptions={courseOptions}
          questions={ctx.qnaQuestions}
          members={ctx.members}
          activityLogs={ctx.activityLogs}
          currentUserUid={ctx.currentUserUid}
          currentUserName={ctx.currentUserName}
          effectiveRole={mappedRoleForPanel}
          canManageQna={canManageQna}
          readOnlyDemo={ctx.readOnlyDemo}
          onPatchLocalState={(patch) => ctx.onPatchLocalState(patch)}
          notify={ctx.notify}
        />
      )}

      {/* Study Groups */}
      {subTab === 'study_groups' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              مجموعات المذاكرة التعاونية بين الطلاب
            </h3>
            <button
              type="button"
              onClick={() => setGroupModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>إنشاء مجموعة مذاكرة</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleStudyGroups.length === 0 ? (
              <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
                لا توجد مجموعات مذاكرة بعد — أنشئ أول مجموعة للمذاكرة مع زملائك!
              </div>
            ) : (
              visibleStudyGroups.map((grp: DiplomaStudyGroup) => {
                const isMember = grp.memberUids.includes(ctx.currentUserUid);
                const isCreatorOrOwner =
                  ctx.isOwner || grp.creatorUid === ctx.currentUserUid;
                return (
                  <div
                    key={grp.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                          {ctx.departments.find((d) => d.id === grp.departmentId)?.name || 'الدبلومة التربوية'} · {grp.courseName || 'عام'}
                        </p>
                        <h4 className="text-base font-bold text-slate-900 dark:text-white">
                          {grp.name}
                        </h4>
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-500 tabular-nums">
                        {grp.memberUids.length} / {grp.maxMembers}
                      </span>
                    </div>
                    {grp.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{grp.description}</p>
                    )}
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {!isMember ? (
                        <button
                          type="button"
                          onClick={async () => {
                            const updated = await joinDiplomaStudyGroup(
                              grp,
                              ctx.currentUserUid,
                              ctx.currentUserName
                            );
                            ctx.onPatchLocalState({
                              diplomaStudyGroups: ctx.studyGroups.map((x) =>
                                x.id === updated.id ? updated : x
                              ),
                            });
                            ctx.notify('success', `انضممت إلى "${grp.name}".`);
                          }}
                          className="rounded-xl bg-[#0A192F] text-white px-4 py-1.5 text-xs font-bold"
                        >
                          انضمام للمجموعة
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            const updated = await leaveDiplomaStudyGroup(grp, ctx.currentUserUid);
                            ctx.onPatchLocalState({
                              diplomaStudyGroups: ctx.studyGroups.map((x) =>
                                x.id === updated.id ? updated : x
                              ),
                            });
                            ctx.notify('info', `غادرت مجموعة "${grp.name}".`);
                          }}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                        >
                          مغادرة المجموعة
                        </button>
                      )}
                      {isCreatorOrOwner && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDiplomaStudyGroupById(grp.id);
                            ctx.onPatchLocalState({
                              diplomaStudyGroups: ctx.studyGroups.filter((x) => x.id !== grp.id),
                            });
                          }}
                          className="p-1.5 rounded-xl border border-rose-200 text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Notices & Schedule */}
      {subTab === 'notices_schedule' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              لوحة الإنذارات الهامة ومواعيد المحاضرات والسكاشن
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {archivedNoticeIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowArchivedNotices((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  <Archive className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>
                    {showArchivedNotices
                      ? 'إخفاء المؤرشف'
                      : `عرض المؤرشف (${archivedNoticeIds.length})`}
                  </span>
                </button>
              )}
              {canManageNotices && (
                <button
                  type="button"
                  onClick={() => setNoticeModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                >
                  <Plus className="w-4 h-4 text-[#D4AF37]" />
                  <span>نشر تنبيه / موعد</span>
                </button>
              )}
            </div>
          </div>
          <div className="space-y-3">
            {visibleNotices.map((n: DiplomaNotice) => {
              const isNoticeArchived = archivedNoticeIds.includes(n.id);
              return (
              <div
                key={n.id}
                className={`rounded-2xl border p-4 space-y-2 ${
                  isNoticeArchived
                    ? 'border-amber-200 dark:border-amber-800/50 bg-amber-50/30 dark:bg-amber-950/10 opacity-85'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                      {n.departmentName || 'التربوي'} · بواسطة {n.createdByName}
                      {isNoticeArchived && ' · مؤرشف'}
                    </p>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await acknowledgeDiplomaNotice(n, ctx.currentUserUid, ctx.currentUserName);
                        ctx.notify('success', 'تم تسجيل قراءة وعلمك بالتنبيه.');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-[11px] font-bold"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>تمت القراءة</span>
                    </button>
                    {canManageNotices && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleToggleArchiveNotice(n.id)}
                          className="p-1.5 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-300"
                          title={isNoticeArchived ? 'إلغاء الأرشفة' : 'أرشفة التنبيه'}
                        >
                          {isNoticeArchived ? (
                            <ArchiveRestore className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDiplomaNoticeById(n.id);
                            ctx.onPatchLocalState({
                              diplomaNotices: ctx.notices.filter((x) => x.id !== n.id),
                            });
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{n.body}</p>
                {(n.eventDate || n.eventTime || n.location) && (
                  <p className="text-[11px] font-mono text-slate-500 flex items-center gap-1.5 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>
                      {[n.eventDate, n.eventTime, n.location].filter(Boolean).join(' · ')}
                    </span>
                  </p>
                )}
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Practicum & Study Plan */}
      {subTab === 'practicum' && (
        <DiplomaPracticumAndPlanPanel
          departmentId={selectedDeptId === 'all' ? undefined : selectedDeptId}
          departmentName={effectiveDeptObj?.name}
          courseOptions={courseOptions}
          sources={ctx.sources}
          tasks={ctx.tasks}
          taskSubmissions={ctx.taskSubmissions}
          lessonPlans={ctx.lessonPlans}
          studyProgress={ctx.studyProgress}
          currentUserUid={ctx.currentUserUid}
          currentUserName={ctx.currentUserName}
          effectiveRole={mappedRoleForPanel}
          canManagePracticum={canManagePracticum}
          readOnlyDemo={ctx.readOnlyDemo}
          onPatchLocalState={(patch) => ctx.onPatchLocalState(patch)}
          notify={ctx.notify}
        />
      )}

      {/* Content Reports Queue (Admins/Owner) */}
      {subTab === 'reports_queue' && canModerateReports && (
        <div className="space-y-3">
          {ctx.contentReports.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
              لا توجد بلاغات عن محتوى في الوقت الحالي.
            </div>
          ) : (
            ctx.contentReports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                    بلاغ من {rep.reporterName} · الحالة: {rep.status === 'open' ? 'مفتوح' : rep.status === 'resolved' ? 'تمت المعالجة' : 'مغلق'}
                  </p>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    [{rep.targetType}] {rep.reason}
                  </h4>
                  {rep.details && <p className="text-xs text-slate-600 dark:text-slate-300">{rep.details}</p>}
                </div>
                {rep.status === 'open' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = await resolveDiplomaContentReport({
                          report: rep,
                          status: 'resolved',
                          resolverUid: ctx.currentUserUid,
                          resolverName: ctx.currentUserName,
                        });
                        ctx.onPatchLocalState({
                          diplomaContentReports: ctx.contentReports.map((x) =>
                            x.id === updated.id ? updated : x
                          ),
                        });
                        ctx.notify('success', 'تمت معالجة البلاغ بنجاح.');
                      }}
                      className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold"
                    >
                      تمت المعالجة
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = await resolveDiplomaContentReport({
                          report: rep,
                          status: 'dismissed',
                          resolverUid: ctx.currentUserUid,
                          resolverName: ctx.currentUserName,
                        });
                        ctx.onPatchLocalState({
                          diplomaContentReports: ctx.contentReports.map((x) =>
                            x.id === updated.id ? updated : x
                          ),
                        });
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                    >
                      تجاهل
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Create Study Group Modal */}
      {groupModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateStudyGroup}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              إنشاء مجموعة مذاكرة جديدة
            </h3>
            <input
              required
              value={grpName}
              onChange={(e) => setGrpName(e.target.value)}
              placeholder="اسم المجموعة (مثال: مذاكرة علم النفس التربوي)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <input
              value={grpCourseName}
              onChange={(e) => setGrpCourseName(e.target.value)}
              placeholder="المقرر (اختياري)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={grpDesc}
              onChange={(e) => setGrpDesc(e.target.value)}
              placeholder="هدف المجموعة ومواعيد التجمع"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                إنشاء المجموعة
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Publish Notice Modal */}
      {noticeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateNotice}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              نشر تنبيه هام أو موعد محاضرة/سيكشن
            </h3>
            <select
              value={ntcType}
              onChange={(e) => setNtcType(e.target.value as DiplomaNoticeType)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            >
              <option value="urgent_alert">إنذار / تنبيه عاجل</option>
              <option value="lecture">موعد محاضرة</option>
              <option value="section">موعد سيكشن</option>
              <option value="exam_date">موعد امتحان</option>
              <option value="general">إعلان عام</option>
            </select>
            <input
              required
              value={ntcTitle}
              onChange={(e) => setNtcTitle(e.target.value)}
              placeholder="عنوان التنبيه"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={3}
              value={ntcBody}
              onChange={(e) => setNtcBody(e.target.value)}
              placeholder="نص التنبيه الكامل الذي سيصل للأعضاء..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                value={ntcEventDate}
                onChange={(e) => setNtcEventDate(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
              <input
                value={ntcEventTime}
                onChange={(e) => setNtcEventTime(e.target.value)}
                placeholder="الساعة (مثال: 6:00 مساءً)"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <input
              value={ntcLocation}
              onChange={(e) => setNtcLocation(e.target.value)}
              placeholder="المدرج / الرابط (اختياري)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={ntcPinned}
                onChange={(e) => setNtcPinned(e.target.checked)}
              />
              <span>تثبيت التنبيه في أعلى اللوحة</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                نشر التنبيه
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
