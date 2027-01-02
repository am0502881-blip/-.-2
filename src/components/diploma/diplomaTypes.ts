import type {
  DiplomaActivityLog,
  DiplomaAdminPermission,
  DiplomaAttempt,
  DiplomaBankQuestion,
  DiplomaCohort,
  DiplomaCompetition,
  DiplomaContentApprovalStatus,
  DiplomaContentReport,
  DiplomaCourse,
  DiplomaCustomBlock,
  DiplomaDepartment,
  DiplomaExam,
  DiplomaInvite,
  DiplomaJoinRequest,
  DiplomaJoinRequestStatus,
  DiplomaLesson,
  DiplomaLessonPlan,
  DiplomaMember,
  DiplomaMemberRole,
  DiplomaMistake,
  DiplomaNotice,
  DiplomaNotification,
  DiplomaPersonalLibraryItem,
  DiplomaPointLog,
  DiplomaPointsConfig,
  DiplomaQnaQuestion,
  DiplomaQuestionType,
  DiplomaRewardItem,
  DiplomaRewardRedemption,
  DiplomaSource,
  DiplomaStudyGroup,
  DiplomaStudyProgress,
  DiplomaTask,
  DiplomaTaskSubmission,
  DiplomaTaskSubmissionStatus,
  DiplomaTrack,
  DiplomaUnit,
  PlatformSettings,
  SmartWhiteboard,
  VideoLesson,
  VideoWatchProgress,
} from '../../types';
import type { PosterLaunchPrefill } from '../../types/poster';

export type DiplomaHubSection =
  | 'home'
  | 'tracks_depts'
  | 'shared_courses'
  | 'course_workspace'
  | 'libraries'
  | 'videos_whiteboard'
  | 'exams'
  | 'booklet_infographic'
  | 'paper_solver'
  | 'tasks'
  | 'community'
  | 'competitions'
  | 'poster_studio'
  | 'admins_students'
  | 'director_admin'
  | 'guide';

export interface DiplomaPreselectedExamScope {
  departmentId?: string;
  courseId?: string;
  courseName?: string;
  sourceIds?: string[];
  folderSection?: string;
  openSelfExam?: boolean;
  openMistakesTab?: boolean;
  openOfficialBuilder?: boolean;
  nonce: number;
}

export interface DiplomaPatchPayload {
  diplomaTracks?: DiplomaTrack[];
  diplomaCohorts?: DiplomaCohort[];
  diplomaDepartments?: DiplomaDepartment[];
  diplomaCourses?: DiplomaCourse[];
  diplomaUnits?: DiplomaUnit[];
  diplomaLessons?: DiplomaLesson[];
  diplomaQuestionBank?: DiplomaBankQuestion[];
  diplomaSources?: DiplomaSource[];
  diplomaExams?: DiplomaExam[];
  diplomaAttempts?: DiplomaAttempt[];
  diplomaDeptAttempts?: DiplomaAttempt[];
  diplomaMistakes?: DiplomaMistake[];
  diplomaMembers?: DiplomaMember[];
  diplomaInvites?: DiplomaInvite[];
  diplomaJoinRequests?: DiplomaJoinRequest[];
  diplomaPersonalLibrary?: DiplomaPersonalLibraryItem[];
  diplomaTasks?: DiplomaTask[];
  diplomaTaskSubmissions?: DiplomaTaskSubmission[];
  diplomaNotices?: DiplomaNotice[];
  diplomaStudyProgress?: DiplomaStudyProgress | null;
  diplomaQnaQuestions?: DiplomaQnaQuestion[];
  diplomaLessonPlans?: DiplomaLessonPlan[];
  diplomaStudyGroups?: DiplomaStudyGroup[];
  diplomaContentReports?: DiplomaContentReport[];
  diplomaNotifications?: DiplomaNotification[];
  diplomaActivityLogs?: DiplomaActivityLog[];
  diplomaCompetitions?: DiplomaCompetition[];
  diplomaPointLogs?: DiplomaPointLog[];
  diplomaRewardItems?: DiplomaRewardItem[];
  diplomaRewardRedemptions?: DiplomaRewardRedemption[];
  diplomaCustomBlocks?: DiplomaCustomBlock[];
  diplomaPointsConfig?: DiplomaPointsConfig;
  videoLessons?: VideoLesson[];
  videoProgress?: VideoWatchProgress[];
  whiteboards?: SmartWhiteboard[];
  platformSettings?: PlatformSettings;
}

export interface DiplomaSharedContext {
  tracks: DiplomaTrack[];
  cohorts: DiplomaCohort[];
  departments: DiplomaDepartment[];
  courses: DiplomaCourse[];
  units: DiplomaUnit[];
  lessons: DiplomaLesson[];
  questionBank: DiplomaBankQuestion[];
  sources: DiplomaSource[];
  exams: DiplomaExam[];
  attempts: DiplomaAttempt[];
  departmentAttempts: DiplomaAttempt[];
  mistakes: DiplomaMistake[];
  members: DiplomaMember[];
  invites: DiplomaInvite[];
  joinRequests: DiplomaJoinRequest[];
  personalLibrary: DiplomaPersonalLibraryItem[];
  tasks: DiplomaTask[];
  taskSubmissions: DiplomaTaskSubmission[];
  notices: DiplomaNotice[];
  studyProgress: DiplomaStudyProgress | null;
  qnaQuestions: DiplomaQnaQuestion[];
  lessonPlans: DiplomaLessonPlan[];
  studyGroups: DiplomaStudyGroup[];
  contentReports: DiplomaContentReport[];
  notifications: DiplomaNotification[];
  activityLogs: DiplomaActivityLog[];
  competitions: DiplomaCompetition[];
  pointLogs: DiplomaPointLog[];
  rewardItems: DiplomaRewardItem[];
  rewardRedemptions: DiplomaRewardRedemption[];
  customBlocks: DiplomaCustomBlock[];
  pointsConfig?: DiplomaPointsConfig | null;
  platformSettings?: PlatformSettings | null;
  videoLessons?: VideoLesson[];
  videoProgress?: VideoWatchProgress[];
  whiteboards?: SmartWhiteboard[];
  preselectedExamScope?: DiplomaPreselectedExamScope | null;
  isOwner: boolean;
  isRealOwner?: boolean;
  isFullDiplomaDirector?: boolean;
  memberRole: 'owner' | DiplomaMemberRole;
  adminPermissions: DiplomaAdminPermission[];
  currentUserUid: string;
  currentUserName: string;
  memberProfile?: DiplomaMember | null;
  assignedTrackIds: string[];
  assignedDepartmentIds: string[];
  assignedCourseIds: string[];
  readOnlyDemo: boolean;
  onPatchLocalState: (patch: DiplomaPatchPayload) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  ltaPersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  btsPersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  arPersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  iidPersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  eraPersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  etaPersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  sksPersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  tsk1PersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  socPersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  arcPersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  al1PersistedStatus?: {
    courseSaved: boolean;
    examsCount: number;
    questionsCount: number;
    totalExams: number;
    totalQuestions: number;
  };
  rawDiplomaCourses?: DiplomaCourse[];
  rawDiplomaQuestionBank?: DiplomaBankQuestion[];
  rawDiplomaExams?: DiplomaExam[];
  onOpenLearningTechExams?: () => void;
  onOpenTeachingSkillsExams?: () => void;
  onOpenActionResearchExams?: () => void;
  onOpenInclusiveDesignExams?: () => void;
  onOpenEduResearchActionExams?: () => void;
  onOpenEduThoughtAppsExams?: () => void;
  onOpenSubjectKnowledgeExams?: () => void;
  onOpenTeachingSubjectKnowledge1Exams?: () => void;
  onOpenSocialPsychologyExams?: () => void;
  onOpenActionResearchCurrExams?: () => void;
  onOpenAssessmentLearning1Exams?: () => void;
  onOpenBookletCourse?: (courseId: string) => void;
  openCourseWorkspace: (courseId: string) => void;
  navigateHubSection: (section: DiplomaHubSection) => void;
  launchScopedExam: (scope: Omit<DiplomaPreselectedExamScope, 'nonce'>) => void;
  openInPosterStudio?: (prefill: PosterLaunchPrefill) => void;
}

export const DIPLOMA_PERMISSION_LABELS: Record<DiplomaAdminPermission, string> = {
  sources: 'إدارة المكتبات والمصادر والملفات',
  exams: 'إعداد ونشر الامتحانات وبنك الأسئلة',
  tasks: 'إدارة التكليفات وتأكيد الاستلام والتصحيح',
  notices: 'نشر التنبيهات والمواعيد والإنذارات',
  qna: 'إدارة الأسئلة والأجوبة ومجموعات المذاكرة',
  practicum: 'إدارة التربية العملية وخطط التحضير',
  content_approval: 'مراجعة واعتماد الوحدات والدروس والمصادر',
  students_manage: 'إدارة الطلاب وطلبات الالتحاق والدعوات',
  dept_reports: 'عرض وتصدير تقارير القسم والمسار',
  curriculum_manage: 'إدارة المسارات والتخصصات والدفعات والمقررات',
  videos_whiteboard: 'إدارة الحصص المسجلة والسبورة الذكية',
  competitions_manage: 'إدارة المسابقات والجوائز وتعديل النقاط',
  admins_manage: 'تعيين وإدارة الأدمن المؤقت وأكواد الصلاحيات (داخل التربوي فقط)',
};

export const TASK_STATUS_META: Record<
  DiplomaTaskSubmissionStatus,
  { label: string; colorClass: string }
> = {
  not_started: {
    label: 'لم يبدأ',
    colorClass: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/70',
  },
  in_progress: {
    label: 'قيد التنفيذ',
    colorClass: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40',
  },
  submitted: {
    label: 'تم التسليم — بانتظار تأكيد الاستلام',
    colorClass: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40',
  },
  received: {
    label: 'تم تأكيد الاستلام',
    colorClass: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40',
  },
  needs_revision: {
    label: 'يحتاج تعديل',
    colorClass: 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/40',
  },
  approved_completed: {
    label: 'معتمد ومكتمل',
    colorClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40',
  },
  late: {
    label: 'متأخر — بانتظار التأكيد',
    colorClass: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40',
  },
  reviewed: {
    label: 'معتمد ومكتمل',
    colorClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40',
  },
};

export const JOIN_STATUS_META: Record<
  DiplomaJoinRequestStatus,
  { label: string; colorClass: string }
> = {
  new: {
    label: 'جديد',
    colorClass: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40',
  },
  under_review: {
    label: 'قيد المراجعة',
    colorClass: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40',
  },
  needs_info: {
    label: 'يحتاج استكمال بيانات',
    colorClass: 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/40',
  },
  approved: {
    label: 'مقبول',
    colorClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40',
  },
  code_issued: {
    label: 'تم إصدار كود التفعيل',
    colorClass: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40',
  },
  activated: {
    label: 'مفعّل — انضم بنجاح',
    colorClass: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40',
  },
  rejected: {
    label: 'مرفوض',
    colorClass: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40',
  },
};

export const QUESTION_TYPE_LABELS: Record<DiplomaQuestionType, string> = {
  mcq: 'اختيار من متعدد',
  true_false: 'صح أو خطأ',
  fill_blank: 'أكمل الفراغ',
  short_answer: 'إجابة قصيرة',
  essay: 'سؤال مقالي',
  matching: 'التوصيل',
  ordering: 'الترتيب',
};

export const APPROVAL_STATUS_LABELS: Record<DiplomaContentApprovalStatus, string> = {
  draft: 'مسودة',
  pending_review: 'بانتظار المراجعة',
  approved: 'معتمد ومنشور',
  needs_revision: 'يحتاج تعديل وإعادة رفع',
  rejected: 'مرفوض',
  archived: 'مؤرشف',
};

export function isSourceExamEligible(source: Pick<DiplomaSource, 'approvalStatus' | 'approvedForExams'>): boolean {
  const status = source.approvalStatus || 'approved';
  if (status !== 'approved') return false;
  return source.approvedForExams !== false;
}

export function normalizeArabicDiplomaText(value?: string): string {
  return String(value || '')
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/^(?:مقرر|ماده)\s+/, '')
    .trim();
}

export function doesDiplomaSourceMatchCourse(
  item: { courseId?: string; courseName?: string },
  course?: { id: string; name: string } | null
): boolean {
  if (!course) return true;
  if (item.courseId && course.id && item.courseId === course.id) return true;
  const itemNorm = normalizeArabicDiplomaText(item.courseName);
  const courseNorm = normalizeArabicDiplomaText(course.name);
  if (!itemNorm || !courseNorm) return false;
  if (itemNorm === courseNorm) return true;
  // Also allow matching "اصول البحث الاجرائي" <-> "البحث الاجرائي" / "مقرر البحث الاجرائي"
  const stripOrigin = (s: string) => s.replace(/^اصول\s+/, '').trim();
  const itemStem = stripOrigin(itemNorm);
  const courseStem = stripOrigin(courseNorm);
  if (itemStem && courseStem && itemStem === courseStem) return true;
  if (itemStem.length >= 8 && courseStem.length >= 8) {
    if (itemStem.includes(courseStem) || courseStem.includes(itemStem)) return true;
  }
  return false;
}

export function doesDiplomaCourseMatchDepartment(
  course: Pick<DiplomaCourse, 'id' | 'name' | 'departmentIds'>,
  deptId?: string,
  departments?: Array<Pick<DiplomaDepartment, 'id' | 'courses'>>
): boolean {
  if (!deptId) return true;
  if (Array.isArray(course.departmentIds) && course.departmentIds.includes(deptId)) {
    return true;
  }
  const dept = departments?.find((d) => d.id === deptId);
  if (dept && Array.isArray(dept.courses) && dept.courses.length > 0) {
    const courseNorm = normalizeArabicDiplomaText(course.name);
    if (courseNorm) {
      return dept.courses.some(
        (name) => normalizeArabicDiplomaText(name) === courseNorm
      );
    }
  }
  return false;
}

export function isDiplomaAdminExpired(
  member?: Pick<DiplomaMember, 'role' | 'adminExpiresAt'> | null
): boolean {
  if (!member || member.role === 'member') return false;
  if (!member.adminExpiresAt) return false;
  const ts = Date.parse(member.adminExpiresAt);
  return Number.isFinite(ts) && ts <= Date.now();
}

export function hasDiplomaPerm(
  ctx: Pick<DiplomaSharedContext, 'isOwner' | 'isRealOwner' | 'memberRole' | 'adminPermissions' | 'memberProfile'>,
  perm: DiplomaAdminPermission
): boolean {
  if (!ctx.isRealOwner && isDiplomaAdminExpired(ctx.memberProfile)) return false;
  if (ctx.isOwner || ctx.memberRole === 'owner') return true;
  if (ctx.memberRole === 'member') return false;
  return ctx.adminPermissions.includes(perm);
}

export function isDiplomaAdminUser(
  ctx: Pick<DiplomaSharedContext, 'isOwner' | 'isRealOwner' | 'memberRole' | 'memberProfile'>
): boolean {
  if (!ctx.isRealOwner && isDiplomaAdminExpired(ctx.memberProfile)) return false;
  return ctx.isOwner || ctx.memberRole !== 'member';
}

export function canAccessTrack(ctx: DiplomaSharedContext, trackId?: string): boolean {
  if (!trackId) return true;
  if (ctx.isOwner || ctx.memberRole === 'owner') return true;
  if (ctx.assignedTrackIds.length > 0) return ctx.assignedTrackIds.includes(trackId);
  if (ctx.memberProfile?.trackId) return ctx.memberProfile.trackId === trackId;
  return true;
}

export function canAccessDepartment(ctx: DiplomaSharedContext, deptId?: string): boolean {
  if (!deptId || deptId === 'dept_general' || deptId === 'all') return true;
  if (ctx.isOwner || ctx.memberRole === 'owner') return true;
  if (ctx.memberRole === 'track_admin') {
    const dept = ctx.departments.find((d) => d.id === deptId);
    return dept?.trackId ? canAccessTrack(ctx, dept.trackId) : true;
  }
  if (ctx.assignedDepartmentIds.length > 0 && ctx.assignedDepartmentIds.includes(deptId)) return true;
  if (ctx.memberProfile?.departmentId === deptId) return true;
  return false;
}

export function canAccessScopedTask(ctx: DiplomaSharedContext, t: DiplomaTask): boolean {
  if (ctx.isOwner || ctx.memberRole === 'owner') return true;
  if (t.publishStatus === 'archived' || t.publishStatus === 'draft') {
    if (!isDiplomaAdminUser(ctx) || !hasDiplomaPerm(ctx, 'tasks')) return false;
  }
  if (t.scopeMode === 'shared') {
    if (Array.isArray(t.targetTrackIds) && t.targetTrackIds.length > 0) {
      return t.targetTrackIds.some((tid) => canAccessTrack(ctx, tid));
    }
    return true;
  }
  if (t.scopeMode === 'multi_dept' && Array.isArray(t.targetDepartmentIds) && t.targetDepartmentIds.length > 0) {
    return t.targetDepartmentIds.some((dId) => canAccessDepartment(ctx, dId));
  }
  return !t.departmentId || canAccessDepartment(ctx, t.departmentId);
}

export function canAccessCourse(ctx: DiplomaSharedContext, course: DiplomaCourse): boolean {
  if (ctx.isOwner || ctx.memberRole === 'owner') return true;
  if (!course.published || course.archived) {
    if (ctx.memberRole === 'course_admin' && ctx.assignedCourseIds.includes(course.id)) return true;
    return false;
  }
  if (ctx.assignedCourseIds.includes(course.id) || course.adminUid === ctx.currentUserUid) return true;
  const studentTrack = ctx.memberProfile?.trackId;
  const studentDept = ctx.memberProfile?.departmentId;
  const studentCohort = ctx.memberProfile?.cohortId;
  if (course.isShared) {
    const trackOk =
      course.trackIds.length === 0 || !studentTrack || course.trackIds.includes(studentTrack);
    const deptOk =
      course.departmentIds.length === 0 ||
      !studentDept ||
      course.departmentIds.includes(studentDept);
    const cohortOk =
      course.cohortIds.length === 0 || !studentCohort || course.cohortIds.includes(studentCohort);
    return trackOk && deptOk && cohortOk;
  }
  if (course.departmentIds.length > 0 && studentDept) {
    return course.departmentIds.includes(studentDept) || ctx.assignedDepartmentIds.some((d) => course.departmentIds.includes(d));
  }
  return course.trackIds.length === 0 || !studentTrack || course.trackIds.includes(studentTrack);
}

export function exportCsvWithBom(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const esc = (val: string | number) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvBody = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
