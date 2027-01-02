import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  Camera,
  ClipboardList,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Layers,
  Library,
  MessageCircle,
  PenTool,
  Radio,
  ShieldCheck,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  DEFAULT_DIPLOMA_COHORT,
  DEFAULT_DIPLOMA_DEPARTMENTS,
  DEFAULT_DIPLOMA_TRACKS,
  DEFAULT_SHARED_DIPLOMA_COURSES,
  isDiplomaFeatureEnabled,
  type DiplomaActivityLog,
  type DiplomaAdminPermission,
  type DiplomaAttempt,
  type DiplomaBankQuestion,
  type DiplomaCohort,
  type DiplomaCompetition,
  type DiplomaContentReport,
  type DiplomaCourse,
  type DiplomaCustomBlock,
  type DiplomaDepartment,
  type DiplomaExam,
  type DiplomaInvite,
  type DiplomaJoinRequest,
  type DiplomaLesson,
  type DiplomaLessonPlan,
  type DiplomaMember,
  type DiplomaMemberRole,
  type DiplomaMistake,
  type DiplomaNotice,
  type DiplomaNotification,
  type DiplomaPersonalLibraryItem,
  type DiplomaPointLog,
  type DiplomaPointsConfig,
  type DiplomaQnaQuestion,
  type DiplomaRewardItem,
  type DiplomaRewardRedemption,
  type DiplomaSource,
  type DiplomaStudyGroup,
  type DiplomaStudyProgress,
  type DiplomaTask,
  type DiplomaTaskSubmission,
  type DiplomaTrack,
  type DiplomaUnit,
  type PlatformFeatureKey,
  type PlatformSettings,
  type SmartWhiteboard,
  type VideoLesson,
  type VideoWatchProgress,
} from '../types';
import { canAccessDepartment, hasDiplomaPerm, isDiplomaAdminExpired, isDiplomaAdminUser, type DiplomaHubSection, type DiplomaPatchPayload, type DiplomaPreselectedExamScope, type DiplomaSharedContext } from './diploma/diplomaTypes';
import { DiplomaHomeDashboard } from './diploma/DiplomaHomeDashboard';
import { DiplomaTracksAndDeptsView } from './diploma/DiplomaTracksAndDeptsView';
import { DiplomaSharedCoursesView } from './diploma/DiplomaSharedCoursesView';
import { DiplomaCourseWorkspaceView } from './diploma/DiplomaCourseWorkspaceView';
import { DiplomaLibrariesView } from './diploma/DiplomaLibrariesView';
import { DiplomaExamsEngineView } from './diploma/DiplomaExamsEngineView';
import { LearningTechBookletAndInfographicView } from './diploma/LearningTechBookletAndInfographicView';
import { DiplomaTasksCenterView } from './diploma/DiplomaTasksCenterView';
import { DiplomaCommunityView } from './diploma/DiplomaCommunityView';
import { DiplomaCompetitionsView } from './diploma/DiplomaCompetitionsView';
import { DiplomaDirectorAdminView } from './diploma/DiplomaDirectorAdminView';
import { ProtectedVideoPlayer, VideoStudioView } from './VideoStudioView';
import { LiveWhiteboardViewer, SmartWhiteboardView } from './SmartWhiteboardView';
import { PlatformUserGuideView } from './PlatformUserGuideView';
import { PosterStudioView } from './PosterStudioView';
import { ExamPaperSolverView } from './ExamPaperSolverView';
import type { PosterLaunchPrefill } from '../types/poster';
import { DEFAULT_PLATFORM_SETTINGS } from '../services/platformService';
import {
  buildLearningTechDiplomaBundle,
  LEARNING_TECH_APPS_QUESTIONS,
  LEARNING_TECH_COURSE_ID,
  LEARNING_TECH_COURSE_NAME,
  LEARNING_TECH_EXAM_COUNT,
} from '../data/learningTechAppsQuestions';
import {
  buildTeachingSkillsDiplomaBundle,
  TEACHING_SKILLS_COURSE_ID,
  TEACHING_SKILLS_COURSE_NAME,
  TEACHING_SKILLS_EXAM_COUNT,
  TEACHING_SKILLS_QUESTIONS,
} from '../data/teachingSkillsQuestions';
import {
  ACTION_RESEARCH_COURSE_ID,
  ACTION_RESEARCH_COURSE_NAME,
  ACTION_RESEARCH_EXAM_COUNT,
  ACTION_RESEARCH_QUESTIONS,
  buildActionResearchDiplomaBundle,
} from '../data/actionResearchQuestions';
import {
  buildInclusiveDesignDiplomaBundle,
  INCLUSIVE_DESIGN_COURSE_ID,
  INCLUSIVE_DESIGN_COURSE_NAME,
  INCLUSIVE_DESIGN_EXAM_COUNT,
  INCLUSIVE_DESIGN_QUESTIONS,
} from '../data/inclusiveDesignQuestions';
import {
  buildEduResearchActionDiplomaBundle,
  EDU_RESEARCH_ACTION_COURSE_ID,
  EDU_RESEARCH_ACTION_COURSE_NAME,
  EDU_RESEARCH_ACTION_EXAM_COUNT,
  EDU_RESEARCH_ACTION_QUESTIONS,
} from '../data/eduResearchActionQuestions';
import {
  buildEduThoughtAppsDiplomaBundle,
  EDU_THOUGHT_APPS_COURSE_ID,
  EDU_THOUGHT_APPS_COURSE_NAME,
  EDU_THOUGHT_APPS_EXAM_COUNT,
  EDU_THOUGHT_APPS_QUESTIONS,
} from '../data/eduThoughtAppsQuestions';
import {
  buildSubjectKnowledgeDiplomaBundle,
  SUBJECT_KNOWLEDGE_COURSE_ID,
  SUBJECT_KNOWLEDGE_COURSE_NAME,
  SUBJECT_KNOWLEDGE_EXAM_COUNT,
  SUBJECT_KNOWLEDGE_QUESTIONS,
} from '../data/subjectKnowledgeQuestions';
import {
  buildTeachingSubjectKnowledge1DiplomaBundle,
  TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
  TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME,
  TEACHING_SUBJECT_KNOWLEDGE_1_EXAM_COUNT,
  TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS,
} from '../data/teachingSubjectKnowledge1Questions';
import {
  buildSocialPsychologyDiplomaBundle,
  SOCIAL_PSYCHOLOGY_COURSE_ID,
  SOCIAL_PSYCHOLOGY_COURSE_NAME,
  SOCIAL_PSYCHOLOGY_EXAM_COUNT,
  SOCIAL_PSYCHOLOGY_QUESTIONS,
} from '../data/socialPsychologyQuestions';
import {
  buildActionResearchCurrDiplomaBundle,
  ACTION_RESEARCH_CURR_COURSE_ID,
  ACTION_RESEARCH_CURR_COURSE_NAME,
  ACTION_RESEARCH_CURR_EXAM_COUNT,
  ACTION_RESEARCH_CURR_QUESTIONS,
} from '../data/actionResearchCurrQuestions';
import {
  buildAssessmentLearning1DiplomaBundle,
  ASSESSMENT_LEARNING_1_COURSE_ID,
  ASSESSMENT_LEARNING_1_COURSE_NAME,
  ASSESSMENT_LEARNING_1_EXAM_COUNT,
  ASSESSMENT_LEARNING_1_QUESTIONS,
} from '../data/assessmentLearning1Questions';

interface TeacherDiplomaHubViewProps {
  tracks?: DiplomaTrack[];
  cohorts?: DiplomaCohort[];
  departments?: DiplomaDepartment[];
  courses?: DiplomaCourse[];
  units?: DiplomaUnit[];
  lessons?: DiplomaLesson[];
  questionBank?: DiplomaBankQuestion[];
  sources: DiplomaSource[];
  exams: DiplomaExam[];
  attempts: DiplomaAttempt[];
  departmentAttempts?: DiplomaAttempt[];
  mistakes: DiplomaMistake[];
  members?: DiplomaMember[];
  invites?: DiplomaInvite[];
  joinRequests?: DiplomaJoinRequest[];
  personalLibrary?: DiplomaPersonalLibraryItem[];
  tasks?: DiplomaTask[];
  taskSubmissions?: DiplomaTaskSubmission[];
  notices?: DiplomaNotice[];
  studyProgress?: DiplomaStudyProgress | null;
  qnaQuestions?: DiplomaQnaQuestion[];
  lessonPlans?: DiplomaLessonPlan[];
  studyGroups?: DiplomaStudyGroup[];
  contentReports?: DiplomaContentReport[];
  notifications?: DiplomaNotification[];
  activityLogs?: DiplomaActivityLog[];
  competitions?: DiplomaCompetition[];
  pointLogs?: DiplomaPointLog[];
  rewardItems?: DiplomaRewardItem[];
  rewardRedemptions?: DiplomaRewardRedemption[];
  customBlocks?: DiplomaCustomBlock[];
  pointsConfig?: DiplomaPointsConfig | null;
  platformSettings?: PlatformSettings | null;
  videoLessons?: VideoLesson[];
  videoProgress?: VideoWatchProgress[];
  whiteboards?: SmartWhiteboard[];
  isOwner?: boolean;
  memberRole?: 'owner' | DiplomaMemberRole;
  adminPermissions?: DiplomaAdminPermission[];
  memberProfile?: DiplomaMember | null;
  assignedTrackIds?: string[];
  assignedDepartmentIds?: string[];
  assignedCourseIds?: string[];
  assignedDepartmentId?: string;
  assignedDepartmentName?: string;
  currentUserUid?: string;
  currentUserName?: string;
  subAction?: string;
  subActionNonce?: number;
  readOnlyDemo?: boolean;
  initialPreviewMemberId?: string;
  onClearInitialPreview?: () => void;
  onPatchLocalState: (patch: DiplomaPatchPayload) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const TeacherDiplomaHubView: React.FC<TeacherDiplomaHubViewProps> = ({
  tracks,
  cohorts,
  departments,
  courses,
  units = [],
  lessons = [],
  questionBank = [],
  sources,
  exams,
  attempts,
  departmentAttempts = [],
  mistakes,
  members = [],
  invites = [],
  joinRequests = [],
  personalLibrary = [],
  tasks = [],
  taskSubmissions = [],
  notices = [],
  studyProgress = null,
  qnaQuestions = [],
  lessonPlans = [],
  studyGroups = [],
  contentReports = [],
  notifications = [],
  activityLogs = [],
  competitions = [],
  pointLogs = [],
  rewardItems = [],
  rewardRedemptions = [],
  customBlocks = [],
  pointsConfig = null,
  platformSettings = null,
  videoLessons = [],
  videoProgress = [],
  whiteboards = [],
  isOwner = false,
  memberRole = 'member',
  adminPermissions = [],
  memberProfile = null,
  assignedTrackIds,
  assignedDepartmentIds,
  assignedCourseIds,
  assignedDepartmentId,
  assignedDepartmentName,
  currentUserUid = '',
  currentUserName = 'عضو الدبلومة',
  subAction,
  subActionNonce,
  readOnlyDemo = false,
  initialPreviewMemberId,
  onClearInitialPreview,
  onPatchLocalState,
  onRefresh,
  notify,
}) => {
  const [section, setSection] = useState<DiplomaHubSection>('home');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [preselectedExamScope, setPreselectedExamScope] =
    useState<DiplomaPreselectedExamScope | null>(null);
  const [mediaSubMode, setMediaSubMode] = useState<'videos' | 'whiteboard'>('videos');
  const [activeWatchVideo, setActiveWatchVideo] = useState<VideoLesson | null>(null);
  const [activeViewBoard, setActiveViewBoard] = useState<SmartWhiteboard | null>(null);
  const [posterPrefill, setPosterPrefill] = useState<PosterLaunchPrefill | null>(null);
  const [activeBookletCourseId, setActiveBookletCourseId] = useState<string>(LEARNING_TECH_COURSE_ID);
  const [previewAdminMemberId, setPreviewAdminMemberId] = useState<string>(
    () => initialPreviewMemberId || ''
  );

  useEffect(() => {
    if (isOwner && initialPreviewMemberId) {
      setPreviewAdminMemberId(initialPreviewMemberId);
      onClearInitialPreview?.();
    }
  }, [initialPreviewMemberId, isOwner, onClearInitialPreview]);

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'mistakes') {
      setPreselectedExamScope({
        openSelfExam: true,
        openMistakesTab: true,
        nonce: Date.now(),
      });
      setSection('exams');
      return;
    }
    const mapped: Record<string, DiplomaHubSection> = {
      home: 'home',
      overview: 'home',
      tracks_depts: 'tracks_depts',
      shared_courses: 'shared_courses',
      course_workspace: 'course_workspace',
      libraries: 'libraries',
      sources: 'libraries',
      videos_whiteboard: 'videos_whiteboard',
      poster_studio: 'poster_studio',
      exams: 'exams',
      bubble_exam: 'exams',
      booklet_infographic: 'booklet_infographic',
      booklet: 'booklet_infographic',
      infographic: 'booklet_infographic',
      paper_solver: 'paper_solver',
      tasks: 'tasks',
      community: 'community',
      competitions: 'competitions',
      director_admin: 'director_admin',
      guide: 'guide',
    };
    const next = mapped[subAction];
    if (next) {
      setSection(next);
    }
  }, [subAction, subActionNonce]);

  const effectiveTracks = useMemo<DiplomaTrack[]>(
    () =>
      tracks && tracks.length > 0
        ? tracks
        : DEFAULT_DIPLOMA_TRACKS.map((t) => ({
            ...t,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          })),
    [tracks]
  );
  const effectiveCohorts = useMemo<DiplomaCohort[]>(
    () =>
      cohorts && cohorts.length > 0
        ? cohorts
        : [
            {
              ...DEFAULT_DIPLOMA_COHORT,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
    [cohorts]
  );
  const effectiveDepartments = useMemo<DiplomaDepartment[]>(
    () =>
      departments && departments.length > 0
        ? departments
        : DEFAULT_DIPLOMA_DEPARTMENTS.map((d) => ({
            ...d,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          })),
    [departments]
  );
  const rawCoursesList = courses || [];
  const baseEffectiveCourses = useMemo<DiplomaCourse[]>(
    () =>
      courses && courses.length > 0
        ? courses
        : DEFAULT_SHARED_DIPLOMA_COURSES.map((c) => ({
            ...c,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          })),
    [courses]
  );

  // Track real cloud persistence (Firestore props only — never inflated by bundled fallback)
  const ltaPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === LEARNING_TECH_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_lta_v2_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_lta_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: LEARNING_TECH_EXAM_COUNT,
      totalQuestions: LEARNING_TECH_APPS_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  // Built-in fallback bundle so تطبيقات تكنولوجيا التعلم (801Q · 26 exams) is always visible & solvable
  const ltaPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildLearningTechDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so المهارات الأساسية في التدريس (100Q T/F · 3 exams) is always visible & solvable
  const btsPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === TEACHING_SKILLS_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_bts_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_bts_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: TEACHING_SKILLS_EXAM_COUNT,
      totalQuestions: TEACHING_SKILLS_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const btsPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildTeachingSkillsDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so أصول البحث الإجرائي والبحوث التشاركية (259Q T/F · 6 exams) is always visible & solvable
  const arPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === ACTION_RESEARCH_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_ar_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_ar_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: ACTION_RESEARCH_EXAM_COUNT,
      totalQuestions: ACTION_RESEARCH_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const arPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildActionResearchDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so تصميم التعليم الشامل (239Q T/F & MCQ · 8 exams) is always visible & solvable
  const iidPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === INCLUSIVE_DESIGN_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_iid_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_iid_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: INCLUSIVE_DESIGN_EXAM_COUNT,
      totalQuestions: INCLUSIVE_DESIGN_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const iidPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildInclusiveDesignDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so البحث التربوي وبحوث الفعل (90Q T/F & MCQ · 4 exams + 26 model essays) is always visible & solvable
  const eraPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === EDU_RESEARCH_ACTION_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_era_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_era_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: EDU_RESEARCH_ACTION_EXAM_COUNT,
      totalQuestions: EDU_RESEARCH_ACTION_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const eraPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildEduResearchActionDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so تطبيقات الفكر التربوي (32 photos, 7 exams) is always visible & solvable
  const etaPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === EDU_THOUGHT_APPS_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_eta_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_eta_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: EDU_THOUGHT_APPS_EXAM_COUNT,
      totalQuestions: EDU_THOUGHT_APPS_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const etaPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildEduThoughtAppsDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so معارف المادة ومهاراتها (16 photos, 8 exams) is always visible & solvable
  const sksPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === SUBJECT_KNOWLEDGE_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_sks_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_sks_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: SUBJECT_KNOWLEDGE_EXAM_COUNT,
      totalQuestions: SUBJECT_KNOWLEDGE_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const sksPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildSubjectKnowledgeDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so تدريس معارف ومهارات المادة (1) (21 photos, 7 exams) is always visible & solvable
  const tsk1PersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_tsk1_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_tsk1_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: TEACHING_SUBJECT_KNOWLEDGE_1_EXAM_COUNT,
      totalQuestions: TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const tsk1PreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildTeachingSubjectKnowledge1DiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so علم النفس الاجتماعي (26 photos, 9 exams) is always visible & solvable
  const socPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === SOCIAL_PSYCHOLOGY_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_soc_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_soc_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: SOCIAL_PSYCHOLOGY_EXAM_COUNT,
      totalQuestions: SOCIAL_PSYCHOLOGY_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const socPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildSocialPsychologyDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so البحث الإجرائي (قسم المناهج) (13 photos, 6 exams) is always visible & solvable
  const arcPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === ACTION_RESEARCH_CURR_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_arc_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_arc_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: ACTION_RESEARCH_CURR_EXAM_COUNT,
      totalQuestions: ACTION_RESEARCH_CURR_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const arcPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildActionResearchCurrDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  // Built-in fallback bundle so تقويم التعليم والتعلم 1 (16 photos, 9 exams) is always visible & solvable
  const al1PersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === ASSESSMENT_LEARNING_1_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_al1_v1_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_al1_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: ASSESSMENT_LEARNING_1_EXAM_COUNT,
      totalQuestions: ASSESSMENT_LEARNING_1_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  const al1PreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildAssessmentLearning1DiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  const effectiveCourses = useMemo<DiplomaCourse[]>(() => {
    const out = [...baseEffectiveCourses];
    if (!out.some((c) => c.id === LEARNING_TECH_COURSE_ID)) {
      out.push(ltaPreviewBundle.course);
    }
    if (!out.some((c) => c.id === TEACHING_SKILLS_COURSE_ID)) {
      out.push(btsPreviewBundle.course);
    }
    if (!out.some((c) => c.id === ACTION_RESEARCH_COURSE_ID)) {
      out.push(arPreviewBundle.course);
    }
    if (!out.some((c) => c.id === INCLUSIVE_DESIGN_COURSE_ID)) {
      out.push(iidPreviewBundle.course);
    }
    if (!out.some((c) => c.id === EDU_RESEARCH_ACTION_COURSE_ID)) {
      out.push(eraPreviewBundle.course);
    }
    if (!out.some((c) => c.id === EDU_THOUGHT_APPS_COURSE_ID)) {
      out.push(etaPreviewBundle.course);
    }
    if (!out.some((c) => c.id === SUBJECT_KNOWLEDGE_COURSE_ID)) {
      out.push(sksPreviewBundle.course);
    }
    if (!out.some((c) => c.id === TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID)) {
      out.push(tsk1PreviewBundle.course);
    }
    if (!out.some((c) => c.id === SOCIAL_PSYCHOLOGY_COURSE_ID)) {
      out.push(socPreviewBundle.course);
    }
    if (!out.some((c) => c.id === ACTION_RESEARCH_CURR_COURSE_ID)) {
      out.push(arcPreviewBundle.course);
    }
    if (!out.some((c) => c.id === ASSESSMENT_LEARNING_1_COURSE_ID)) {
      out.push(al1PreviewBundle.course);
    }
    return out;
  }, [
    baseEffectiveCourses,
    ltaPreviewBundle.course,
    btsPreviewBundle.course,
    arPreviewBundle.course,
    iidPreviewBundle.course,
    eraPreviewBundle.course,
    etaPreviewBundle.course,
    sksPreviewBundle.course,
    tsk1PreviewBundle.course,
    socPreviewBundle.course,
    arcPreviewBundle.course,
    al1PreviewBundle.course,
  ]);

  const effectiveQuestionBank = useMemo<DiplomaBankQuestion[]>(() => {
    const existingIds = new Set(questionBank.map((q) => q.id));
    const missing = [
      ...ltaPreviewBundle.bankQuestions,
      ...btsPreviewBundle.bankQuestions,
      ...arPreviewBundle.bankQuestions,
      ...iidPreviewBundle.bankQuestions,
      ...eraPreviewBundle.bankQuestions,
      ...etaPreviewBundle.bankQuestions,
      ...sksPreviewBundle.bankQuestions,
      ...tsk1PreviewBundle.bankQuestions,
      ...socPreviewBundle.bankQuestions,
      ...arcPreviewBundle.bankQuestions,
      ...al1PreviewBundle.bankQuestions,
    ].filter((q) => !existingIds.has(q.id));
    return missing.length > 0 ? [...questionBank, ...missing] : questionBank;
  }, [
    questionBank,
    ltaPreviewBundle.bankQuestions,
    btsPreviewBundle.bankQuestions,
    arPreviewBundle.bankQuestions,
    iidPreviewBundle.bankQuestions,
    eraPreviewBundle.bankQuestions,
    etaPreviewBundle.bankQuestions,
    sksPreviewBundle.bankQuestions,
    tsk1PreviewBundle.bankQuestions,
    socPreviewBundle.bankQuestions,
    arcPreviewBundle.bankQuestions,
    al1PreviewBundle.bankQuestions,
  ]);

  const effectiveExams = useMemo<DiplomaExam[]>(() => {
    const existingIds = new Set(exams.map((e) => e.id));
    const missing = [
      ...ltaPreviewBundle.exams,
      ...btsPreviewBundle.exams,
      ...arPreviewBundle.exams,
      ...iidPreviewBundle.exams,
      ...eraPreviewBundle.exams,
      ...etaPreviewBundle.exams,
      ...sksPreviewBundle.exams,
      ...tsk1PreviewBundle.exams,
      ...socPreviewBundle.exams,
      ...arcPreviewBundle.exams,
      ...al1PreviewBundle.exams,
    ].filter((e) => !existingIds.has(e.id));
    return missing.length > 0 ? [...exams, ...missing] : exams;
  }, [
    exams,
    ltaPreviewBundle.exams,
    btsPreviewBundle.exams,
    arPreviewBundle.exams,
    iidPreviewBundle.exams,
    eraPreviewBundle.exams,
    etaPreviewBundle.exams,
    sksPreviewBundle.exams,
    tsk1PreviewBundle.exams,
    socPreviewBundle.exams,
    arcPreviewBundle.exams,
    al1PreviewBundle.exams,
  ]);

  const previewAdminMember = useMemo(
    () =>
      isOwner && previewAdminMemberId
        ? members.find((m) => m.uid === previewAdminMemberId) || null
        : null,
    [isOwner, previewAdminMemberId, members]
  );

  const effectiveIsOwner = isOwner && !previewAdminMember;
  const effectiveProfile = previewAdminMember || memberProfile;
  const effectiveProfileExpired = Boolean(
    effectiveProfile && effectiveProfile.role !== 'member' && isDiplomaAdminExpired(effectiveProfile)
  );
  const effectiveIsFullDirector = Boolean(
    effectiveProfile &&
      effectiveProfile.role !== 'member' &&
      effectiveProfile.adminAccessMode === 'full_diploma_director' &&
      effectiveProfile.active !== false &&
      !effectiveProfileExpired
  );
  const hasFullDiplomaControl = effectiveIsOwner || effectiveIsFullDirector;
  const effectiveMemberRole: 'owner' | DiplomaMemberRole = effectiveIsOwner
    ? 'owner'
    : effectiveProfileExpired
    ? 'member'
    : previewAdminMember
    ? previewAdminMember.role
    : memberRole;
  const effectiveAdminPerms: DiplomaAdminPermission[] =
    hasFullDiplomaControl || effectiveProfileExpired
      ? []
      : previewAdminMember
      ? previewAdminMember.adminPermissions || []
      : effectiveProfile?.adminPermissions || adminPermissions;

  const mergedAssignedTracks = useMemo(() => {
    if (hasFullDiplomaControl) return [];
    const arr = previewAdminMember
      ? [
          ...(previewAdminMember.assignedTrackIds || []),
          ...(previewAdminMember.trackId ? [previewAdminMember.trackId] : []),
        ]
      : [
          ...(assignedTrackIds || []),
          ...(effectiveProfile?.assignedTrackIds || []),
          ...(effectiveProfile?.trackId ? [effectiveProfile.trackId] : []),
        ];
    return Array.from(new Set(arr.filter(Boolean)));
  }, [hasFullDiplomaControl, previewAdminMember, assignedTrackIds, effectiveProfile]);

  const mergedAssignedDepts = useMemo(() => {
    if (hasFullDiplomaControl) return [];
    const arr = previewAdminMember
      ? [
          ...(previewAdminMember.assignedDepartmentIds || []),
          ...(previewAdminMember.departmentId ? [previewAdminMember.departmentId] : []),
        ]
      : [
          ...(assignedDepartmentIds || []),
          ...(effectiveProfile?.assignedDepartmentIds || []),
          ...(assignedDepartmentId ? [assignedDepartmentId] : []),
          ...(effectiveProfile?.departmentId ? [effectiveProfile.departmentId] : []),
        ];
    return Array.from(new Set(arr.filter(Boolean)));
  }, [hasFullDiplomaControl, previewAdminMember, assignedDepartmentIds, assignedDepartmentId, effectiveProfile]);

  const mergedAssignedCourses = useMemo(() => {
    if (hasFullDiplomaControl) return [];
    const arr = previewAdminMember
      ? [...(previewAdminMember.assignedCourseIds || [])]
      : [...(assignedCourseIds || []), ...(effectiveProfile?.assignedCourseIds || [])];
    return Array.from(new Set(arr.filter(Boolean)));
  }, [hasFullDiplomaControl, previewAdminMember, assignedCourseIds, effectiveProfile]);

  const openCourseWorkspace = (courseId: string) => {
    setSelectedCourseId(courseId);
    setSection('course_workspace');
  };

  const launchScopedExam = (scope: Omit<DiplomaPreselectedExamScope, 'nonce'>) => {
    setPreselectedExamScope({ ...scope, nonce: Date.now() });
    setSection('exams');
  };

  const openInPosterStudio = (prefill: PosterLaunchPrefill) => {
    setPosterPrefill(prefill);
    setSection('poster_studio');
  };

  const ctx: DiplomaSharedContext = {
    tracks: effectiveTracks,
    cohorts: effectiveCohorts,
    departments: effectiveDepartments,
    courses: effectiveCourses,
    units,
    lessons,
    questionBank: effectiveQuestionBank,
    sources,
    exams: effectiveExams,
    attempts,
    departmentAttempts,
    mistakes,
    members,
    invites,
    joinRequests,
    personalLibrary,
    tasks,
    taskSubmissions,
    notices,
    studyProgress,
    qnaQuestions,
    lessonPlans,
    studyGroups,
    contentReports,
    notifications,
    activityLogs,
    competitions,
    pointLogs,
    rewardItems,
    rewardRedemptions,
    customBlocks,
    pointsConfig,
    platformSettings,
    videoLessons,
    videoProgress,
    whiteboards,
    preselectedExamScope,
    isOwner: hasFullDiplomaControl,
    isRealOwner: effectiveIsOwner,
    isFullDiplomaDirector: effectiveIsFullDirector,
    memberRole: effectiveMemberRole,
    adminPermissions: effectiveAdminPerms,
    currentUserUid,
    currentUserName: previewAdminMember ? previewAdminMember.displayName : currentUserName,
    memberProfile: effectiveProfile,
    assignedTrackIds: mergedAssignedTracks,
    assignedDepartmentIds: mergedAssignedDepts,
    assignedCourseIds: mergedAssignedCourses,
    readOnlyDemo,
    onPatchLocalState,
    onRefresh,
    notify,
    ltaPersistedStatus,
    btsPersistedStatus,
    arPersistedStatus,
    iidPersistedStatus,
    eraPersistedStatus,
    etaPersistedStatus,
    sksPersistedStatus,
    tsk1PersistedStatus,
    socPersistedStatus,
    arcPersistedStatus,
    al1PersistedStatus,
    rawDiplomaCourses: rawCoursesList,
    rawDiplomaQuestionBank: questionBank,
    rawDiplomaExams: exams,
    onOpenLearningTechExams: () => {
      setPreselectedExamScope({
        courseId: LEARNING_TECH_COURSE_ID,
        courseName: LEARNING_TECH_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenTeachingSkillsExams: () => {
      setPreselectedExamScope({
        courseId: TEACHING_SKILLS_COURSE_ID,
        courseName: TEACHING_SKILLS_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenActionResearchExams: () => {
      setPreselectedExamScope({
        courseId: ACTION_RESEARCH_COURSE_ID,
        courseName: ACTION_RESEARCH_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenInclusiveDesignExams: () => {
      setPreselectedExamScope({
        courseId: INCLUSIVE_DESIGN_COURSE_ID,
        courseName: INCLUSIVE_DESIGN_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenEduResearchActionExams: () => {
      setPreselectedExamScope({
        courseId: EDU_RESEARCH_ACTION_COURSE_ID,
        courseName: EDU_RESEARCH_ACTION_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenEduThoughtAppsExams: () => {
      setPreselectedExamScope({
        courseId: EDU_THOUGHT_APPS_COURSE_ID,
        courseName: EDU_THOUGHT_APPS_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenSubjectKnowledgeExams: () => {
      setPreselectedExamScope({
        courseId: SUBJECT_KNOWLEDGE_COURSE_ID,
        courseName: SUBJECT_KNOWLEDGE_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenTeachingSubjectKnowledge1Exams: () => {
      setPreselectedExamScope({
        courseId: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
        courseName: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenSocialPsychologyExams: () => {
      setPreselectedExamScope({
        courseId: SOCIAL_PSYCHOLOGY_COURSE_ID,
        courseName: SOCIAL_PSYCHOLOGY_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenActionResearchCurrExams: () => {
      setPreselectedExamScope({
        courseId: ACTION_RESEARCH_CURR_COURSE_ID,
        courseName: ACTION_RESEARCH_CURR_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenAssessmentLearning1Exams: () => {
      setPreselectedExamScope({
        courseId: ASSESSMENT_LEARNING_1_COURSE_ID,
        courseName: ASSESSMENT_LEARNING_1_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    onOpenBookletCourse: (courseId: string) => {
      setActiveBookletCourseId(courseId);
      setSection('booklet_infographic');
    },
    openCourseWorkspace,
    navigateHubSection: setSection,
    launchScopedExam,
    openInPosterStudio,
  };

  const activeDeptId = hasFullDiplomaControl
    ? undefined
    : previewAdminMember
    ? previewAdminMember.departmentId || previewAdminMember.assignedDepartmentIds?.[0]
    : assignedDepartmentId || effectiveProfile?.departmentId;
  const activeDeptLabel = hasFullDiplomaControl
    ? undefined
    : previewAdminMember
    ? previewAdminMember.departmentName
    : assignedDepartmentName || effectiveProfile?.departmentName;
  const isDiplomaTabEnabled = (feature?: PlatformFeatureKey): boolean =>
    feature ? isDiplomaFeatureEnabled(platformSettings, activeDeptId, feature) : true;

  const isSectionRolePermitted = (id: DiplomaHubSection): boolean => {
    if (hasFullDiplomaControl) return true;
    if (id === 'home' || id === 'guide') return true;
    // Students keep learning access across non-admin sections
    if (!isDiplomaAdminUser(ctx)) {
      return id !== 'director_admin';
    }
    // Scoped Admins ONLY see tabs corresponding to their explicitly granted permissions
    switch (id) {
      case 'tracks_depts':
        return (
          hasDiplomaPerm(ctx, 'curriculum_manage') ||
          hasDiplomaPerm(ctx, 'students_manage') ||
          hasDiplomaPerm(ctx, 'dept_reports') ||
          ctx.memberRole === 'track_admin' ||
          ctx.memberRole === 'dept_admin'
        );
      case 'shared_courses':
      case 'course_workspace':
        return (
          hasDiplomaPerm(ctx, 'curriculum_manage') ||
          hasDiplomaPerm(ctx, 'videos_whiteboard') ||
          hasDiplomaPerm(ctx, 'sources') ||
          hasDiplomaPerm(ctx, 'exams') ||
          hasDiplomaPerm(ctx, 'tasks') ||
          hasDiplomaPerm(ctx, 'content_approval') ||
          hasDiplomaPerm(ctx, 'practicum') ||
          hasDiplomaPerm(ctx, 'qna')
        );
      case 'libraries':
        return hasDiplomaPerm(ctx, 'sources') || hasDiplomaPerm(ctx, 'content_approval');
      case 'videos_whiteboard':
        return (
          hasDiplomaPerm(ctx, 'videos_whiteboard') ||
          hasDiplomaPerm(ctx, 'sources') ||
          hasDiplomaPerm(ctx, 'exams') ||
          hasDiplomaPerm(ctx, 'practicum')
        );
      case 'poster_studio':
        return (
          hasDiplomaPerm(ctx, 'sources') ||
          hasDiplomaPerm(ctx, 'exams') ||
          hasDiplomaPerm(ctx, 'content_approval') ||
          hasDiplomaPerm(ctx, 'videos_whiteboard')
        );
      case 'exams':
        return hasDiplomaPerm(ctx, 'exams');
      case 'booklet_infographic':
        return hasDiplomaPerm(ctx, 'exams') || hasDiplomaPerm(ctx, 'sources');
      case 'paper_solver':
        return hasDiplomaPerm(ctx, 'exams') || hasDiplomaPerm(ctx, 'sources');
      case 'tasks':
        return hasDiplomaPerm(ctx, 'tasks');
      case 'competitions':
        return (
          hasDiplomaPerm(ctx, 'competitions_manage') ||
          hasDiplomaPerm(ctx, 'students_manage') ||
          hasDiplomaPerm(ctx, 'exams') ||
          hasDiplomaPerm(ctx, 'dept_reports')
        );
      case 'community':
        return (
          hasDiplomaPerm(ctx, 'notices') ||
          hasDiplomaPerm(ctx, 'qna') ||
          hasDiplomaPerm(ctx, 'practicum') ||
          hasDiplomaPerm(ctx, 'content_approval') ||
          hasDiplomaPerm(ctx, 'students_manage')
        );
      case 'admins_students':
        return hasDiplomaPerm(ctx, 'admins_manage') || hasDiplomaPerm(ctx, 'students_manage');
      case 'director_admin':
        return (
          hasDiplomaPerm(ctx, 'students_manage') ||
          hasDiplomaPerm(ctx, 'dept_reports') ||
          hasDiplomaPerm(ctx, 'admins_manage')
        );
      default:
        return false;
    }
  };

  const showAdminsStudentsTab = isSectionRolePermitted('admins_students');
  const showDirectorTab = isSectionRolePermitted('director_admin');

  const rawNavItems: Array<{
    id: DiplomaHubSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    feature?: PlatformFeatureKey;
  }> = [
    { id: 'home', label: 'الرئيسية', icon: Home },
    { id: 'libraries', label: 'المكتبة: المواد والأقسام', icon: Library, feature: 'library' },
    { id: 'exams', label: 'الامتحانات', icon: FileSpreadsheet, feature: 'exams' },
    { id: 'booklet_infographic', label: 'المذكرة والإنفوجرافيك', icon: BookOpenCheck, feature: 'exams' },
    { id: 'paper_solver', label: 'حل ورقة من المذكرة', icon: Camera, feature: 'exams' },
    { id: 'tasks', label: 'الشيتات والتكليفات', icon: ClipboardList, feature: 'tasks' },
    ...(showAdminsStudentsTab
      ? [{ id: 'admins_students' as DiplomaHubSection, label: 'الطلاب والأدمن', icon: Users }]
      : []),
    { id: 'shared_courses', label: 'المقررات والدروس', icon: BookOpen },
    { id: 'course_workspace', label: 'استوديو المقرر', icon: GraduationCap },
    { id: 'videos_whiteboard', label: 'الفيديو والسبورة', icon: Video, feature: 'video_lessons' },
    { id: 'poster_studio', label: 'استوديو البوسترات', icon: ImageIcon, feature: 'poster_studio' },
    { id: 'tracks_depts', label: 'المسارات والتخصصات', icon: Layers },
    { id: 'competitions', label: 'المسابقات والأوائل', icon: Trophy, feature: 'competitions' },
    { id: 'community', label: 'المجتمع والعملية', icon: MessageCircle, feature: 'community' },
    ...(showDirectorTab
      ? [{ id: 'director_admin' as DiplomaHubSection, label: 'الإدارة والتقارير', icon: ShieldCheck }]
      : []),
    { id: 'guide', label: 'الدليل', icon: HelpCircle },
  ];

  const navItems = rawNavItems.filter((item) => {
    if (!isSectionRolePermitted(item.id)) return false;
    if (item.id === 'videos_whiteboard') {
      return isDiplomaTabEnabled('video_lessons') || isDiplomaTabEnabled('whiteboard');
    }
    return isDiplomaTabEnabled(item.feature);
  });

  useEffect(() => {
    if (!navItems.some((item) => item.id === section)) {
      setSection('home');
    }
  }, [section, platformSettings, activeDeptId, hasFullDiplomaControl, effectiveMemberRole, effectiveAdminPerms.join(',')]);

  return (
    <div dir="rtl" className="space-y-5">
      {/* Top Academic Header & Navigation */}
      <div className="rounded-2xl border border-[#C89B3C]/40 bg-[#0A192F] text-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#C89B3C]/50 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-display font-bold truncate text-white">
                الدبلومة التربوية – المجتمع التعليمي والإداري
              </h1>
              <p className="text-[11px] text-slate-300 truncate">
                {effectiveIsFullDirector
                  ? `مدير الدبلومة التربوية (صلاحيات كاملة داخل التربوي فقط) · ${ctx.currentUserName}`
                  : activeDeptLabel
                  ? `${activeDeptLabel} · ${ctx.currentUserName}`
                  : effectiveIsOwner
                  ? 'لوحة الإدارة العليا للمسارات والتخصصات والمقررات والطلاب'
                  : `مرحباً ${ctx.currentUserName}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isOwner && members.some((m) => m.role !== 'member') && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-2.5 py-1 text-[11px]">
                <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                <select
                  value={previewAdminMemberId}
                  onChange={(e) => setPreviewAdminMemberId(e.target.value)}
                  className="bg-transparent text-white font-bold focus:outline-none"
                  title="معاينة المنصة كما يراها أي أدمن"
                >
                  <option value="" className="text-slate-900">
                    معاينة كأدمن (اختياري)
                  </option>
                  {members
                    .filter((m) => m.role !== 'member')
                    .map((adm) => (
                      <option key={adm.uid} value={adm.uid} className="text-slate-900">
                        {adm.displayName} (
                        {adm.adminAccessMode === 'full_diploma_director'
                          ? 'مدير دبلوم كامل'
                          : adm.departmentName || adm.trackName || adm.role}
                        )
                      </option>
                    ))}
                </select>
              </div>
            )}
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 px-3.5 py-1.5 text-xs font-bold text-[#D4AF37] whitespace-nowrap shrink-0"
            >
              تحديث البيانات
            </button>
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#C89B3C] text-[#0A192F]'
                    : 'bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Owner Live Admin Scope Preview Banner */}
      {previewAdminMember && (
        <div className="rounded-2xl border border-amber-400 bg-amber-50 dark:bg-amber-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <Eye className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>وضع معاينة الأدمن المقيّد:</strong> تشاهد الآن ما يظهر فقط لـ{' '}
              <strong>{previewAdminMember.displayName}</strong> ({previewAdminMember.departmentName || previewAdminMember.trackName || 'نطاق مقيّد'}) — دون إظهار أي أقسام غير مصرحة له.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPreviewAdminMemberId('')}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0A192F] text-white px-3 py-1.5 font-bold shrink-0"
          >
            <X className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>إنهاء المعاينة والعودة للمالك</span>
          </button>
        </div>
      )}

      {/* Active Hub Section */}
      {section === 'home' && <DiplomaHomeDashboard ctx={ctx} />}
      {section === 'tracks_depts' && <DiplomaTracksAndDeptsView ctx={ctx} />}
      {section === 'shared_courses' && <DiplomaSharedCoursesView ctx={ctx} />}
      {section === 'course_workspace' && (
        <DiplomaCourseWorkspaceView
          ctx={ctx}
          selectedCourseId={selectedCourseId}
          onSelectCourse={setSelectedCourseId}
        />
      )}
      {section === 'libraries' && <DiplomaLibrariesView ctx={ctx} />}
      {section === 'videos_whiteboard' && (() => {
        const canEditMedia =
          hasFullDiplomaControl ||
          hasDiplomaPerm(ctx, 'videos_whiteboard') ||
          hasDiplomaPerm(ctx, 'sources') ||
          hasDiplomaPerm(ctx, 'exams');
        const effectiveSettings = platformSettings || DEFAULT_PLATFORM_SETTINGS;
        const scopedVideos = videoLessons.filter(
          (v) =>
            (!v.departmentId || canAccessDepartment(ctx, v.departmentId)) &&
            (canEditMedia || v.published)
        );
        const scopedBoards = whiteboards.filter(
          (b) =>
            (!b.departmentId || canAccessDepartment(ctx, b.departmentId)) &&
            (canEditMedia || b.sharedWithStudents)
        );
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3">
              <div className="flex items-center gap-2">
                {isDiplomaTabEnabled('video_lessons') && (
                  <button
                    type="button"
                    onClick={() => setMediaSubMode('videos')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      mediaSubMode === 'videos'
                        ? 'bg-[#0A192F] text-[#D4AF37]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                    <span>الحصص المسجلة ({scopedVideos.length})</span>
                  </button>
                )}
                {isDiplomaTabEnabled('whiteboard') && (
                  <button
                    type="button"
                    onClick={() => setMediaSubMode('whiteboard')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      mediaSubMode === 'whiteboard'
                        ? 'bg-[#0A192F] text-[#D4AF37]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <PenTool className="w-4 h-4" />
                    <span>السبورة الذكية والبث المباشر ({scopedBoards.length})</span>
                  </button>
                )}
              </div>
              {activeDeptId && (
                <span className="text-[11px] font-bold text-[#C89B3C]">
                  نطاق القسم: {assignedDepartmentName || activeDeptId}
                </span>
              )}
            </div>

            {mediaSubMode === 'videos' && isDiplomaTabEnabled('video_lessons') && (
              canEditMedia ? (
                <VideoStudioView
                  videoLessons={scopedVideos}
                  videoProgress={videoProgress}
                  whiteboards={scopedBoards}
                  libraryItems={[]}
                  exams={[]}
                  groups={[]}
                  students={[]}
                  settings={effectiveSettings}
                  userUid={currentUserUid}
                  readOnlyDemo={readOnlyDemo}
                  lockedDepartmentId={activeDeptId}
                  onRefresh={onRefresh}
                  onOpenWhiteboard={(wbId) => {
                    const target = scopedBoards.find((w) => w.id === wbId) || null;
                    setActiveViewBoard(target);
                    setMediaSubMode('whiteboard');
                  }}
                  notify={notify}
                />
              ) : (
                <div className="space-y-4">
                  {activeWatchVideo && (
                    <ProtectedVideoPlayer
                      lesson={activeWatchVideo}
                      studentId={currentUserUid}
                      studentUid={currentUserUid}
                      viewerName={currentUserName}
                      viewerCode={memberProfile?.departmentName || 'دبلومة تربوية'}
                      existingProgress={
                        videoProgress.find(
                          (p) => p.videoId === activeWatchVideo.id && p.uid === currentUserUid
                        ) || null
                      }
                      linkedWhiteboard={
                        scopedBoards.find((b) => b.id === activeWatchVideo.whiteboardId) || null
                      }
                      readOnlyDemo={readOnlyDemo}
                      onProgressUpdated={(nextProg) => {
                        onPatchLocalState({
                          videoProgress: [
                            nextProg,
                            ...videoProgress.filter((p) => p.id !== nextProg.id),
                          ],
                        });
                      }}
                      onOpenWhiteboard={(wbId) => {
                        const found = scopedBoards.find((b) => b.id === wbId) || null;
                        if (found) {
                          setActiveViewBoard(found);
                          setMediaSubMode('whiteboard');
                        }
                      }}
                      onClose={() => setActiveWatchVideo(null)}
                    />
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {scopedVideos.map((v) => {
                      const prog = videoProgress.find(
                        (p) => p.videoId === v.id && (p.uid === currentUserUid || p.studentId === currentUserUid)
                      );
                      return (
                        <div key={v.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-2.5 text-xs">
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-bold text-[#C89B3C]">{v.subject}</span>
                            <span>{v.durationMinutes || 15} د</span>
                          </div>
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white">{v.title}</h4>
                          {v.description && <p className="text-slate-500 line-clamp-2">{v.description}</p>}
                          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${prog?.percentWatched || 0}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[11px] font-bold tabular-nums text-slate-500">
                              مشاهدة: {prog?.percentWatched || 0}%
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveWatchVideo(v)}
                              className="rounded-xl bg-[#0A192F] text-[#D4AF37] px-3.5 py-1.5 font-bold"
                            >
                              تشغيل الحصة
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {scopedVideos.length === 0 && (
                      <div className="md:col-span-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-400">
                        لا توجد حصص فيديو منشورة لهذا القسم حالياً.
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {mediaSubMode === 'whiteboard' && isDiplomaTabEnabled('whiteboard') && (
              canEditMedia ? (
                <SmartWhiteboardView
                  whiteboards={scopedBoards}
                  settings={effectiveSettings}
                  userUid={currentUserUid}
                  userName={currentUserName}
                  initialBoardId={activeViewBoard?.id || null}
                  lockedDepartmentId={activeDeptId}
                  readOnlyDemo={readOnlyDemo}
                  onRefresh={onRefresh}
                  notify={notify}
                />
              ) : (
                <div className="space-y-4">
                  {activeViewBoard && (
                    <LiveWhiteboardViewer
                      boardId={activeViewBoard.id}
                      initialBoard={activeViewBoard}
                      onClose={() => setActiveViewBoard(null)}
                    />
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {scopedBoards.map((wb) => (
                      <div key={wb.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#C89B3C]">{wb.subject}</span>
                          {wb.isLive && (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-600 text-white px-2 py-0.5 text-[10px] font-bold">
                              <Radio className="w-3 h-3" />
                              <span>بث مباشر</span>
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">{wb.title}</h4>
                        <p className="text-[11px] text-slate-500">
                          {wb.pages.length} شريحة · المعلم: {wb.createdByName || 'الأستاذ'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveViewBoard(wb)}
                          className="w-full rounded-xl bg-[#0A192F] text-[#D4AF37] py-2 font-bold"
                        >
                          {wb.isLive ? 'انضمام للبث المباشر للسبورة' : 'عرض شرائح السبورة'}
                        </button>
                      </div>
                    ))}
                    {scopedBoards.length === 0 && (
                      <div className="md:col-span-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-400">
                        لا توجد سبورات ذكية منشورة لهذا القسم حالياً.
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        );
      })()}
      {section === 'poster_studio' && (
        <PosterStudioView
          libraryItems={[]}
          exams={[]}
          diplomaSources={ctx.sources}
          diplomaExams={ctx.exams}
          diplomaDepartments={effectiveDepartments}
          diplomaCourses={effectiveCourses}
          lockedDepartmentId={activeDeptId}
          defaultAudience="diploma"
          settings={platformSettings || DEFAULT_PLATFORM_SETTINGS}
          prefill={posterPrefill}
          onClearPrefill={() => setPosterPrefill(null)}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}
      {section === 'exams' && <DiplomaExamsEngineView ctx={ctx} />}
      {section === 'booklet_infographic' && (
        <LearningTechBookletAndInfographicView
          ctx={ctx}
          selectedCourseId={activeBookletCourseId}
          onSelectCourseId={setActiveBookletCourseId}
        />
      )}
      {section === 'paper_solver' && (
        <ExamPaperSolverView
          mode="diploma"
          diplomaCourses={effectiveCourses}
          diplomaSources={ctx.sources}
          diplomaQuestionBank={effectiveQuestionBank}
          currentUserUid={ctx.currentUserUid}
          currentUserName={ctx.currentUserName}
          canSaveToBank={hasFullDiplomaControl || hasDiplomaPerm(ctx, 'exams') || !isDiplomaAdminUser(ctx)}
          onDiplomaBankQuestionsAdded={(items) => {
            onPatchLocalState({
              diplomaQuestionBank: [...items, ...questionBank],
            });
          }}
          onDiplomaExamCreated={(newExam) => {
            onPatchLocalState({
              diplomaExams: [newExam, ...exams],
            });
            setPreselectedExamScope({
              courseId: newExam.courseId,
              courseName: newExam.courseName,
              openSelfExam: true,
              nonce: Date.now(),
            });
            setSection('exams');
          }}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}
      {section === 'tasks' && <DiplomaTasksCenterView ctx={ctx} />}
      {section === 'competitions' && <DiplomaCompetitionsView ctx={ctx} />}
      {section === 'community' && <DiplomaCommunityView ctx={ctx} />}
      {section === 'admins_students' && showAdminsStudentsTab && (
        <DiplomaDirectorAdminView
          ctx={ctx}
          initialSubTab="rbac_admins"
          onPreviewAdmin={(uid) => {
            setPreviewAdminMemberId(uid);
            setSection('home');
          }}
        />
      )}
      {section === 'director_admin' && showDirectorTab && (
        <DiplomaDirectorAdminView
          ctx={ctx}
          initialSubTab="join_requests"
          onPreviewAdmin={(uid) => {
            setPreviewAdminMemberId(uid);
            setSection('home');
          }}
        />
      )}
      {section === 'guide' && (
        <PlatformUserGuideView
          mode="diploma"
          isOwner={hasFullDiplomaControl}
          userName={ctx.currentUserName}
          memberRole={ctx.memberRole}
          diplomaPermissions={ctx.adminPermissions}
          assignedTrackNames={effectiveTracks
            .filter((t) => mergedAssignedTracks.includes(t.id))
            .map((t) => t.name)}
          assignedDepartmentNames={effectiveDepartments
            .filter((d) => mergedAssignedDepts.includes(d.id))
            .map((d) => d.name)}
          onNavigateDiploma={(targetSec) => setSection(targetSec)}
        />
      )}
    </div>
  );
};
