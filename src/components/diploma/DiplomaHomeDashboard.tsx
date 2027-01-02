import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  CheckCheck,
  ClipboardCheck,
  FileText,
  Flame,
  GraduationCap,
  Layers,
  Link2,
  Megaphone,
  Search,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import {
  fetchPublishedPosterDecks,
  markDiplomaNotificationRead,
  voteInDiplomaCustomBlock,
} from '../../services/platformService';
import { getStudiedItemIdsLocal } from '../../lib/posterStudyUtils';
import type { PublishedPosterDeck } from '../../types/poster';
import { SmartStudyProgressAndReportCard } from '../SmartStudyProgressAndReportCard';
import {
  canAccessCourse,
  canAccessDepartment,
  canAccessScopedTask,
  DIPLOMA_PERMISSION_LABELS,
  hasDiplomaPerm,
  isDiplomaAdminUser,
  TASK_STATUS_META,
  type DiplomaSharedContext,
} from './diplomaTypes';
import { LearningTechBundleBanner } from './LearningTechBundleBanner';
import { TeachingSkillsBundleBanner } from './TeachingSkillsBundleBanner';
import { ActionResearchBundleBanner } from './ActionResearchBundleBanner';
import { InclusiveDesignBundleBanner } from './InclusiveDesignBundleBanner';
import { EduResearchActionBundleBanner } from './EduResearchActionBundleBanner';
import { EduThoughtAppsBundleBanner } from './EduThoughtAppsBundleBanner';
import { SubjectKnowledgeBundleBanner } from './SubjectKnowledgeBundleBanner';
import { TeachingSubjectKnowledge1BundleBanner } from './TeachingSubjectKnowledge1BundleBanner';
import { SocialPsychologyBundleBanner } from './SocialPsychologyBundleBanner';
import { ActionResearchCurrBundleBanner } from './ActionResearchCurrBundleBanner';
import { AssessmentLearning1BundleBanner } from './AssessmentLearning1BundleBanner';
import { PublicDiplomaLinkManagerModal } from './PublicDiplomaLinkManagerModal';

interface DiplomaHomeDashboardProps {
  ctx: DiplomaSharedContext;
}

export const DiplomaHomeDashboard: React.FC<DiplomaHomeDashboardProps> = ({ ctx }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [publicLinkOpen, setPublicLinkOpen] = useState(false);
  const [diplomaPosters, setDiplomaPosters] = useState<PublishedPosterDeck[]>([]);

  useEffect(() => {
    let active = true;
    fetchPublishedPosterDecks('diploma')
      .then((list) => {
        if (active) setDiplomaPosters(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const visibleCourses = useMemo(
    () => ctx.courses.filter((c) => !c.archived && canAccessCourse(ctx, c)),
    [ctx]
  );

  const sharedCourses = useMemo(
    () => visibleCourses.filter((c) => c.isShared).sort((a, b) => a.sortOrder - b.sortOrder),
    [visibleCourses]
  );

  const visibleDepartments = useMemo(
    () =>
      ctx.departments.filter(
        (d) => !d.archived && d.active && !d.isShared && canAccessDepartment(ctx, d.id)
      ),
    [ctx]
  );

  const isAdminScoped = isDiplomaAdminUser(ctx) && !ctx.isOwner;
  const canSeeCourses =
    !isAdminScoped ||
    hasDiplomaPerm(ctx, 'sources') ||
    hasDiplomaPerm(ctx, 'exams') ||
    hasDiplomaPerm(ctx, 'tasks') ||
    hasDiplomaPerm(ctx, 'content_approval') ||
    hasDiplomaPerm(ctx, 'practicum') ||
    hasDiplomaPerm(ctx, 'qna');
  const canSeeTasks = !isAdminScoped || hasDiplomaPerm(ctx, 'tasks');
  const canSeeExams = !isAdminScoped || hasDiplomaPerm(ctx, 'exams');
  const canSeeSources = !isAdminScoped || hasDiplomaPerm(ctx, 'sources') || hasDiplomaPerm(ctx, 'content_approval');
  const canSeeNotices =
    !isAdminScoped ||
    hasDiplomaPerm(ctx, 'notices') ||
    hasDiplomaPerm(ctx, 'qna') ||
    hasDiplomaPerm(ctx, 'practicum');
  const canSeeTracksDepts =
    !isAdminScoped ||
    hasDiplomaPerm(ctx, 'students_manage') ||
    hasDiplomaPerm(ctx, 'dept_reports') ||
    ctx.memberRole === 'track_admin' ||
    ctx.memberRole === 'dept_admin';
  const canSeeCompetitions =
    !isAdminScoped ||
    hasDiplomaPerm(ctx, 'students_manage') ||
    hasDiplomaPerm(ctx, 'exams') ||
    hasDiplomaPerm(ctx, 'dept_reports');

  const scopedTasks = useMemo(() => {
    if (!canSeeTasks) return [];
    return ctx.tasks.filter((t) => canAccessScopedTask(ctx, t));
  }, [ctx, canSeeTasks]);

  const urgentNotices = useMemo(() => {
    return ctx.notices
      .filter((n) => canAccessDepartment(ctx, n.departmentId))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 4);
  }, [ctx]);

  const userNotifications = useMemo(() => {
    return ctx.notifications
      .filter((n) => {
        if (n.recipientUid) return n.recipientUid === ctx.currentUserUid || ctx.isOwner;
        if (n.departmentId) return canAccessDepartment(ctx, n.departmentId);
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [ctx]);

  const unreadCount = useMemo(
    () => userNotifications.filter((n) => !n.readByUids.includes(ctx.currentUserUid)).length,
    [userNotifications, ctx.currentUserUid]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return null;

    const matchedCourses = visibleCourses.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q)
    );
    const accessibleCourseIds = new Set(visibleCourses.map((c) => c.id));
    const matchedUnits = ctx.units.filter(
      (u) =>
        accessibleCourseIds.has(u.courseId) &&
        (u.approvalStatus === 'approved' || ctx.isOwner || ctx.memberRole !== 'member') &&
        (u.title.toLowerCase().includes(q) || (u.description || '').toLowerCase().includes(q))
    );
    const matchedLessons = ctx.lessons.filter(
      (l) =>
        accessibleCourseIds.has(l.courseId) &&
        (l.approvalStatus === 'approved' || ctx.isOwner || ctx.memberRole !== 'member') &&
        (l.title.toLowerCase().includes(q) || l.explanation.toLowerCase().includes(q))
    );
    const matchedSources = ctx.sources.filter(
      (s) =>
        canAccessDepartment(ctx, s.departmentId) &&
        (s.title.toLowerCase().includes(q) ||
          s.courseName.toLowerCase().includes(q) ||
          s.bookName.toLowerCase().includes(q))
    );
    const matchedExams = ctx.exams.filter(
      (e) =>
        (!e.isPrivate || e.createdByUid === ctx.currentUserUid) &&
        canAccessDepartment(ctx, e.departmentId) &&
        (e.title.toLowerCase().includes(q) || e.courseName.toLowerCase().includes(q))
    );
    const matchedTasks = scopedTasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.courseName.toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q)
    );
    const matchedQna = ctx.qnaQuestions.filter(
      (item) =>
        canAccessDepartment(ctx, item.departmentId) &&
        (item.title.toLowerCase().includes(q) || item.body.toLowerCase().includes(q))
    );

    return {
      courses: matchedCourses.slice(0, 6),
      units: matchedUnits.slice(0, 6),
      lessons: matchedLessons.slice(0, 8),
      sources: matchedSources.slice(0, 6),
      exams: matchedExams.slice(0, 6),
      tasks: matchedTasks.slice(0, 6),
      qna: matchedQna.slice(0, 6),
    };
  }, [searchQuery, visibleCourses, ctx, scopedTasks]);

  const handleMarkNotificationRead = async (notifId: string) => {
    const found = ctx.notifications.find((n) => n.id === notifId);
    if (!found) return;
    try {
      const updated = await markDiplomaNotificationRead(found, ctx.currentUserUid);
      ctx.onPatchLocalState({
        diplomaNotifications: ctx.notifications.map((n) => (n.id === updated.id ? updated : n)),
      });
    } catch {
      // ignore offline
    }
  };

  const myActiveTrack = ctx.tracks.find((t) => t.id === ctx.memberProfile?.trackId);
  const myActiveDept = ctx.departments.find((d) => d.id === ctx.memberProfile?.departmentId);

  const visibleCustomBlocks = useMemo(() => {
    return ctx.customBlocks
      .filter((b) => {
        if (!b.active) return false;
        if (ctx.isOwner) return true;
        if (b.scopeMode === 'all') return true;
        if (b.scopeMode === 'track') {
          return !b.trackId || b.trackId === ctx.memberProfile?.trackId;
        }
        if (b.scopeMode === 'department') {
          return !b.departmentId || canAccessDepartment(ctx, b.departmentId);
        }
        return true;
      })
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt.localeCompare(a.createdAt));
  }, [ctx]);

  const topOneMember = useMemo(() => {
    return [...ctx.members]
      .filter((m) => m.active !== false)
      .filter((m) => !ctx.memberProfile?.departmentId || !m.departmentId || m.departmentId === ctx.memberProfile.departmentId || ctx.isOwner)
      .sort((a, b) => (b.points || 0) - (a.points || 0))[0] || null;
  }, [ctx.members, ctx.memberProfile?.departmentId, ctx.isOwner]);

  const activeCompsCount = useMemo(
    () => ctx.competitions.filter((c) => c.status !== 'completed').length,
    [ctx.competitions]
  );

  return (
    <div className="space-y-6">
      {/* Main Overview Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#9A721C] dark:text-[#D4AF37]">
              الدبلومة التربوية · المجتمع التعليمي والإداري
            </p>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
              مرحباً {ctx.currentUserName}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {ctx.isFullDiplomaDirector
                ? 'صلاحية مدير الدبلوم الكامل (داخل الدبلومة التربوية فقط): كافة صلاحيات الإدارة والتحكم في المسارات والتخصصات والطلاب والأدمن داخل التربوي دون أي ظهور لبيانات السنتر.'
                : ctx.isOwner
                ? 'صلاحية المدير العام: إدارة كاملة للمسارات والتخصصات والمقررات المشتركة والامتحانات والتكليفات والاعتمادات.'
                : `${myActiveTrack?.name || 'مسارات الدبلومة'} · ${myActiveDept?.name || 'التخصص والمقررات المشتركة'}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setNotificationsOpen((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4 text-[#C89B3C]" />
              <span>مركز الإشعارات</span>
              <span className="font-mono tabular-nums text-[#9A721C] dark:text-[#D4AF37]">
                ({unreadCount})
              </span>
            </button>
            {(ctx.isOwner || hasDiplomaPerm(ctx, 'exams')) && (
              <button
                type="button"
                onClick={() => setPublicLinkOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#C89B3C] bg-amber-50/80 dark:bg-amber-950/30 text-[#8A661B] dark:text-[#F5DC8B] px-4 py-2.5 text-xs font-extrabold hover:bg-amber-100 dark:hover:bg-amber-950/50 transition-colors whitespace-nowrap shrink-0"
              >
                <Link2 className="w-4 h-4 text-[#C89B3C]" />
                <span>رابط الامتحانات العام</span>
              </button>
            )}
            {canSeeCourses && (
              <button
                type="button"
                onClick={() => ctx.navigateHubSection('shared_courses')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 text-xs font-semibold hover:bg-[#102A43] transition-colors whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-4 h-4 text-[#D4AF37]" />
                <span>المقررات التربوية المشتركة</span>
              </button>
            )}
          </div>
        </div>

        {isAdminScoped && (
          <div className="mt-4 rounded-xl border border-[#C89B3C]/40 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 text-xs space-y-1.5">
            <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
              نطاق أدمن مقيّد ومخصّص: تظهر لك فقط الأقسام والمهام والصلاحيات الممنوحة لك دون إزعاج من أي مسار أو قسم آخر.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ctx.adminPermissions.length === 0 ? (
                <span className="text-slate-500">لا توجد صلاحيات إدارية إضافية محددة حالياً — تواصل مع مالك المنصة.</span>
              ) : (
                ctx.adminPermissions.map((p) => (
                  <span
                    key={p}
                    className="rounded-lg bg-white dark:bg-[#0A192F] border border-[#C89B3C]/40 px-2.5 py-0.5 text-[10px] font-bold text-[#8A661B] dark:text-[#D4AF37]"
                  >
                    ✓ {DIPLOMA_PERMISSION_LABELS[p]}
                  </span>
                ))
              )}
            </div>
          </div>
        )}

        {/* Permission-Filtered Global Search */}
        <div className="mt-5 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث داخل الدبلومة (المقررات، الوحدات، الدروس، المكتبات، الامتحانات، التكليفات، الأسئلة)..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 pr-10 pl-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
            />
          </div>

          {searchResults && (
            <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {canSeeCourses && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                  <p className="font-bold text-slate-900 dark:text-white">
                    المقررات والدروس ({searchResults.courses.length + searchResults.lessons.length})
                  </p>
                  {searchResults.courses.length === 0 && searchResults.lessons.length === 0 ? (
                    <p className="text-slate-500">لا توجد نتائج مطابقة.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {searchResults.courses.map((c) => (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => ctx.openCourseWorkspace(c.id)}
                            className="text-right font-semibold text-[#0A192F] dark:text-[#D4AF37] hover:underline"
                          >
                            مقرر: {c.name}
                          </button>
                        </li>
                      ))}
                      {searchResults.lessons.map((l) => (
                        <li key={l.id}>
                          <button
                            type="button"
                            onClick={() => ctx.openCourseWorkspace(l.courseId)}
                            className="text-right text-slate-700 dark:text-slate-300 hover:underline"
                          >
                            درس: {l.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {(canSeeSources || canSeeExams) && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                  <p className="font-bold text-slate-900 dark:text-white">
                    المكتبات والامتحانات ({(canSeeSources ? searchResults.sources.length : 0) + (canSeeExams ? searchResults.exams.length : 0)})
                  </p>
                  {(canSeeSources ? searchResults.sources.length : 0) === 0 && (canSeeExams ? searchResults.exams.length : 0) === 0 ? (
                    <p className="text-slate-500">لا توجد نتائج مطابقة.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {canSeeSources && searchResults.sources.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => ctx.navigateHubSection('libraries')}
                            className="text-right text-slate-700 dark:text-slate-300 hover:underline"
                          >
                            مرجع: {s.title} · {s.courseName}
                          </button>
                        </li>
                      ))}
                      {canSeeExams && searchResults.exams.map((ex) => (
                        <li key={ex.id}>
                          <button
                            type="button"
                            onClick={() => ctx.navigateHubSection('exams')}
                            className="text-right text-slate-700 dark:text-slate-300 hover:underline"
                          >
                            امتحان: {ex.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {(canSeeTasks || canSeeNotices) && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                  <p className="font-bold text-slate-900 dark:text-white">
                    التكليفات والمناقشات ({(canSeeTasks ? searchResults.tasks.length : 0) + (canSeeNotices ? searchResults.qna.length : 0)})
                  </p>
                  {(canSeeTasks ? searchResults.tasks.length : 0) === 0 && (canSeeNotices ? searchResults.qna.length : 0) === 0 ? (
                    <p className="text-slate-500">لا توجد نتائج مطابقة.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {canSeeTasks && searchResults.tasks.map((t) => (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => ctx.navigateHubSection('tasks')}
                            className="text-right text-slate-700 dark:text-slate-300 hover:underline"
                          >
                            تكليف: {t.title}
                          </button>
                        </li>
                      ))}
                      {canSeeNotices && searchResults.qna.map((qItem) => (
                        <li key={qItem.id}>
                          <button
                            type="button"
                            onClick={() => ctx.navigateHubSection('community')}
                            className="text-right text-slate-700 dark:text-slate-300 hover:underline"
                          >
                            سؤال: {qItem.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* تطبيقات تكنولوجيا التعلم + المهارات الأساسية + أصول البحث الإجرائي + تصميم التعليم الشامل + البحث التربوي وبحوث الفعل */}
      {canSeeExams && (
        <div className="space-y-2.5">
          <LearningTechBundleBanner ctx={ctx} />
          <TeachingSkillsBundleBanner ctx={ctx} />
          <ActionResearchBundleBanner ctx={ctx} />
          <InclusiveDesignBundleBanner ctx={ctx} />
          <EduResearchActionBundleBanner ctx={ctx} />
          <EduThoughtAppsBundleBanner ctx={ctx} />
          <SubjectKnowledgeBundleBanner ctx={ctx} />
          <TeachingSubjectKnowledge1BundleBanner ctx={ctx} />
          <SocialPsychologyBundleBanner ctx={ctx} />
          <ActionResearchCurrBundleBanner ctx={ctx} />
          <AssessmentLearning1BundleBanner ctx={ctx} />
        </div>
      )}

      {/* Notification Center Drawer */}
      {notificationsOpen && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#C89B3C]" />
              <span>مركز الإشعارات ({unreadCount} غير مقروء)</span>
            </h3>
            <button
              type="button"
              onClick={() => setNotificationsOpen(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              إغلاق
            </button>
          </div>
          {userNotifications.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              لا توجد إشعارات في نطاقك حالياً.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {userNotifications.slice(0, 20).map((n) => {
                const isRead = n.readByUids.includes(ctx.currentUserUid);
                return (
                  <div key={n.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <p className={`font-bold ${isRead ? 'text-slate-600 dark:text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                        {n.title}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">{n.body}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {new Date(n.createdAt).toLocaleString('ar-EG')}
                      </p>
                    </div>
                    {!isRead && (
                      <button
                        type="button"
                        onClick={() => void handleMarkNotificationRead(n.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                      >
                        <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>تمت القراءة</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* KPI Strip (Filtered strictly by Scoped Admin Permissions) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {canSeeTracksDepts && (
          <button
            type="button"
            onClick={() => ctx.navigateHubSection('tracks_depts')}
            className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 hover:border-[#C89B3C] transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">المسارات والتخصصات</span>
              <Layers className="w-4 h-4 text-[#C89B3C]" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {ctx.tracks.filter((t) => !t.archived).length} / {visibleDepartments.length}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">مسارات · تخصصات متاحة</p>
          </button>
        )}

        {canSeeCourses && (
          <button
            type="button"
            onClick={() => ctx.navigateHubSection('shared_courses')}
            className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 hover:border-[#C89B3C] transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">المقررات المشتركة</span>
              <BookOpen className="w-4 h-4 text-[#C89B3C]" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {sharedCourses.length}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">مقررات تربوية متاحة لك</p>
          </button>
        )}

        {canSeeTasks && (
          <button
            type="button"
            onClick={() => ctx.navigateHubSection('tasks')}
            className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 hover:border-[#C89B3C] transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">التكليفات والشيتات</span>
              <ClipboardCheck className="w-4 h-4 text-[#C89B3C]" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {scopedTasks.length}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">متابعة الاستلام والاعتماد</p>
          </button>
        )}

        {canSeeExams && (
          <button
            type="button"
            onClick={() => ctx.navigateHubSection('exams')}
            className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 hover:border-[#C89B3C] transition-colors"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">الامتحانات وبنك الأسئلة</span>
              <Sparkles className="w-4 h-4 text-[#C89B3C]" />
            </div>
            <p className="mt-2 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {ctx.exams.filter((e) => !e.isPrivate || e.createdByUid === ctx.currentUserUid).length}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">رسمية وتدريبات ذاتية خاصة</p>
          </button>
        )}
      </div>

      {/* Universal Study Progress, Daily Alerts & Weekly Summary Card for Diploma Tārbawī */}
      {(() => {
        const studiedSet = new Set(getStudiedItemIdsLocal(ctx.currentUserUid || 'diploma_user'));
        const visiblePosters = diplomaPosters.filter(
          (p) => !p.departmentId || canAccessDepartment(ctx, p.departmentId)
        );
        const visibleExams = ctx.exams.filter(
          (e) =>
            (!e.isPrivate || e.createdByUid === ctx.currentUserUid) &&
            canAccessDepartment(ctx, e.departmentId)
        );
        const myAttempts = ctx.attempts.filter((a) => a.ownerUid === ctx.currentUserUid);
        const takenIds = new Set(myAttempts.map((a) => a.examId));
        const pendingExams = visibleExams
          .filter((e) => !takenIds.has(e.id))
          .map((e) => ({ id: e.id, title: e.title, subject: e.courseName }));
        const avgPct = myAttempts.length
          ? Math.round(
              myAttempts.reduce((sum, a) => sum + (a.scorePct || 0), 0) / myAttempts.length
            )
          : 0;
        const weakMistakeCourses = Array.from(
          new Set(
            ctx.mistakes
              .filter((m) => m.status === 'active_reminder')
              .map((m) => m.courseName)
              .filter(Boolean)
          )
        );

        return (
          <SmartStudyProgressAndReportCard
            mode="diploma"
            learnerName={ctx.currentUserName}
            stageOrTrackLabel={myActiveDept?.name || myActiveTrack?.name || 'الدبلومة التربوية'}
            postersCount={visiblePosters.length}
            studiedPostersCount={visiblePosters.filter((p) => studiedSet.has(p.id)).length}
            pendingPosters={visiblePosters
              .filter((p) => !studiedSet.has(p.id))
              .map((p) => ({ id: p.id, title: p.title, subject: p.subject }))}
            pendingExams={pendingExams}
            completedExamsCount={myAttempts.length}
            examAveragePct={avgPct}
            attendanceSummaryText={`النقاط المتراكمة: ${ctx.memberProfile?.points || 0} نقطة · السلسلة: ${ctx.memberProfile?.studyStreakDays || 0}`}
            weakTopics={weakMistakeCourses}
            strongTopics={sharedCourses.slice(0, 3).map((c) => c.name)}
            onJumpToPosters={() => ctx.navigateHubSection('libraries')}
            onJumpToExams={() => ctx.navigateHubSection('exams')}
            notify={ctx.notify}
          />
        );
      })()}

      {/* Competitions, Top #1 Honor Spotlight & Daily Streak Strip */}
      {canSeeCompetitions && (
        <div className="rounded-2xl border border-[#C89B3C]/40 bg-gradient-to-l from-[#0A192F] to-[#102A43] text-white p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-[#D4AF37] shrink-0" />
              <div>
                <p className="text-[11px] text-slate-300">متصدر القسم حالياً</p>
                <p className="font-bold text-white">
                  {topOneMember
                    ? `${topOneMember.displayName} · ${topOneMember.points || 0} نقطة`
                    : 'بانتظار أول متسابق'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 border-r border-white/15 pr-4">
              <Flame className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="tabular-nums">
                <p className="text-[11px] text-slate-300">نقاطك وسلسلة المواظبة</p>
                <p className="font-bold text-[#D4AF37]">
                  {ctx.memberProfile?.points || 0} نقطة · {ctx.memberProfile?.studyStreakDays || 0} يوم متتالي
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => ctx.navigateHubSection('competitions')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>ساحة المسابقات والتحديات ({activeCompsCount})</span>
          </button>
        </div>
      )}

      {/* Dynamic Admin Custom Blocks (Announcements / Interactive Polls / Events) */}
      {visibleCustomBlocks.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleCustomBlocks.map((blk) => {
            const votes = blk.votes || {};
            const totalVotes = Object.keys(votes).length;
            const myVote = votes[ctx.currentUserUid];
            return (
              <div
                key={blk.id}
                className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                      {blk.blockType === 'poll'
                        ? 'استطلاع تفاعلي'
                        : blk.blockType === 'event'
                        ? 'موعد / فعالية'
                        : 'بند إداري مخصص'}
                      {blk.pinned ? ' · مثبت' : ''}
                    </p>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{blk.title}</h4>
                  </div>
                  {blk.blockType === 'poll' && (
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                      {totalVotes} صوت
                    </span>
                  )}
                </div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                  {blk.body}
                </p>
                {blk.blockType === 'poll' && Array.isArray(blk.options) && blk.options.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {blk.options.map((opt) => {
                      const count = Object.values(votes).filter((v) => v === opt).length;
                      const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                      const chosen = myVote === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={async () => {
                            if (ctx.readOnlyDemo || !ctx.currentUserUid) return;
                            const updated = await voteInDiplomaCustomBlock({
                              block: blk,
                              uid: ctx.currentUserUid,
                              optionText: opt,
                            });
                            ctx.onPatchLocalState({
                              diplomaCustomBlocks: ctx.customBlocks.map((x) =>
                                x.id === updated.id ? updated : x
                              ),
                            });
                            ctx.notify('success', 'تم تسجيل صوتك في الاستطلاع.');
                          }}
                          className={`w-full text-right rounded-xl border p-2 transition-colors ${
                            chosen
                              ? 'border-[#C89B3C] bg-amber-50/60 dark:bg-amber-950/20'
                              : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold">
                            <span>{opt}</span>
                            <span className="font-mono text-[11px] tabular-nums">{pct}%</span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-[#C89B3C]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 2-Column Balanced Grid: Shared Courses Quick Launch + Urgent Notices & Tasks */}
      {(canSeeCourses || canSeeNotices || canSeeTasks) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canSeeCourses && (
            <div className={`${canSeeNotices || canSeeTasks ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4`}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-[#C89B3C]" />
                  <span>المقررات التربوية المشتركة</span>
                </h3>
                <button
                  type="button"
                  onClick={() => ctx.navigateHubSection('shared_courses')}
                  className="text-xs font-semibold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                >
                  عرض الكل والإدارة
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sharedCourses.slice(0, 8).map((c) => {
                  const unitsCount = ctx.units.filter((u) => u.courseId === c.id).length;
                  const lessonsCount = ctx.lessons.filter((l) => l.courseId === c.id).length;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => ctx.openCourseWorkspace(c.id)}
                      className="text-right rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-[#C89B3C] transition-colors space-y-1"
                    >
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {c.icon ? `${c.icon} ` : ''}
                        {c.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                        {c.description || 'مقرر تربوي مشترك'}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {unitsCount} وحدات · {lessonsCount} دروس
                      </p>
                    </button>
                  );
                })}
                {sharedCourses.length === 0 && (
                  <p className="col-span-2 text-xs text-slate-500 py-4 text-center">
                    لا توجد مقررات مشتركة منشورة في نطاق مسارك حالياً.
                  </p>
                )}
              </div>
            </div>
          )}

          {(canSeeNotices || canSeeTasks) && (
            <div className={`${canSeeCourses ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-6`}>
              {canSeeNotices && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Megaphone className="w-5 h-5 text-[#C89B3C]" />
                      <span>أحدث التنبيهات والمواعيد</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => ctx.navigateHubSection('community')}
                      className="text-xs font-semibold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                    >
                      المجتمع
                    </button>
                  </div>
                  {urgentNotices.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3">لا توجد تنبيهات حالية.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {urgentNotices.map((n) => (
                        <div key={n.id} className="py-2.5 space-y-1 text-xs">
                          <p className="font-bold text-slate-900 dark:text-white">{n.title}</p>
                          <p className="text-slate-600 dark:text-slate-300 line-clamp-2">{n.body}</p>
                          <p className="text-[11px] text-slate-400">
                            {n.departmentName || 'عام'} · {n.eventDate || new Date(n.createdAt).toLocaleDateString('ar-EG')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {canSeeTasks && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <FileText className="w-5 h-5 text-[#C89B3C]" />
                      <span>حالة التكليفات والشيتات</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => ctx.navigateHubSection('tasks')}
                      className="text-xs font-semibold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                    >
                      مركز التكليفات
                    </button>
                  </div>
                  {scopedTasks.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3">لا توجد تكليفات مضافة بعد.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {scopedTasks.slice(0, 4).map((t) => {
                        const mySub = ctx.taskSubmissions.find(
                          (s) => s.taskId === t.id && s.uid === ctx.currentUserUid
                        );
                        const statusKey = mySub?.status || 'not_started';
                        const meta = TASK_STATUS_META[statusKey];
                        return (
                          <div key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">{t.title}</p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {t.courseName} {t.dueDate ? `· التسليم: ${t.dueDate}` : ''}
                              </p>
                            </div>
                            <span className={`px-2 py-1 rounded text-[11px] font-semibold shrink-0 ${meta.colorClass}`}>
                              {meta.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Specializations Preview */}
      {canSeeTracksDepts && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-5 h-5 text-[#C89B3C]" />
              <span>المسارات والتخصصات المتاحة لك</span>
            </h3>
            <button
              type="button"
              onClick={() => ctx.navigateHubSection('tracks_depts')}
              className="text-xs font-semibold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
            >
              فتح دليل المسارات والتخصصات
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {visibleDepartments.slice(0, 8).map((dept) => (
              <button
                key={dept.id}
                type="button"
                onClick={() => ctx.navigateHubSection('tracks_depts')}
                className="text-right rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-[#C89B3C] transition-colors space-y-1"
              >
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {dept.icon ? `${dept.icon} ` : ''}
                  {dept.name}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  {dept.trackName || 'تخصص تربوي مستقل'}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      <PublicDiplomaLinkManagerModal
        open={publicLinkOpen}
        onClose={() => setPublicLinkOpen(false)}
        ctx={ctx}
      />
    </div>
  );
};
