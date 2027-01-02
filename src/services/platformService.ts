import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  computeInviteHash,
  db,
  getAuthHeader,
  handleFirestoreError,
  OperationType,
  OWNER_EMAIL,
} from '../lib/firebase';
import { getShareableAppOrigin, safeParseJsonResponse } from '../lib/clipboard';
import { normalizePhoneDigits } from '../lib/whatsapp';
import {
  enqueuePendingSync,
  getPendingSyncOps,
  loadAssistantActionLogs,
  loadAssistantArtifacts,
  loadAssistantConversations,
  loadAssistantFavorites,
  loadIdbSnapshot,
  recordBackupEvent,
  recordCloudOp,
  removeOfflineSnapshotRecord,
  removePendingSync,
  saveAssistantActionLog,
  saveAssistantArtifact,
  saveAssistantConversation,
  saveAssistantFavorite,
  saveIdbSnapshot,
  upsertOfflineSnapshotRecord,
} from '../lib/offlineSync';
import type { PublishedPosterDeck } from '../types/poster';
import type {
  CurriculumEntry,
  CurriculumSyncRun,
  CurriculumVersionSnapshot,
} from '../types/curriculum';
import {
  DEFAULT_AI_WORKFLOW_CONFIG,
  DEFAULT_IDENTITY_PRINT_CONFIG,
  type ClassificationPreference,
  type CurriculumNotebook,
  type GeneratedContentProduct,
  type LegacyAuditIssue,
  type LegacyAuditReport,
  type NotebookChapter,
  type NotebookCompletenessReport,
  type ProductionJob,
  type UnifiedSearchHit,
} from '../types/productionCenter';
import {
  DEFAULT_DESIGN_CATALOG_TEMPLATES,
  type DesignCatalogTemplate,
} from '../types/designCatalog';
import {
  buildTemplateWithNewVersion,
  mergeCatalogWithSeedDefaults,
  restoreTemplateFromVersion,
} from './designCatalogEngine';
import { buildEgyptianStarterPack } from '../data/egyptianCurriculumStarterPack';
import {
  DEFAULT_DIPLOMA_COHORT,
  DEFAULT_DIPLOMA_DEPARTMENTS,
  DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG,
  DEFAULT_DIPLOMA_TRACKS,
  DEFAULT_DIPLOMA_UNIVERSITIES,
  DEFAULT_EGYPTIAN_FACULTIES,
  DEFAULT_EGYPTIAN_UNIVERSITIES,
  DEFAULT_PAPER_DESIGN,
  DEFAULT_SHARED_DIPLOMA_COURSES,
  STAGES,
  SUBJECTS,
  SYSTEMS,
  type AdaptivePracticeSession,
  type Announcement,
  type AssistantTeacher,
  type AttendanceRecord,
  type AuditLog,
  type BackupSnapshotMeta,
  type BookletDistribution,
  type BookletInventoryItem,
  type ContentRevisionEntry,
  type DeletedRecordEntityType,
  type DeletedRecordEntry,
  type DiplomaActivityLog,
  type DiplomaAdminAccessMode,
  type DiplomaAdminPermission,
  type DiplomaAttempt,
  type DiplomaBankQuestion,
  type DiplomaChatMessage,
  type DiplomaCohort,
  type DiplomaComparisonItem,
  type DiplomaCompetition,
  type DiplomaCompetitionEntry,
  type DiplomaContentApprovalStatus,
  type DiplomaContentReport,
  type DiplomaCourse,
  type DiplomaCourseType,
  type DiplomaCustomBlock,
  type DiplomaDepartment,
  type DiplomaDocCategory,
  type DiplomaEligibilityConfig,
  type DiplomaExam,
  type DiplomaFocusPoint,
  type DiplomaInvite,
  type DiplomaMcqQuestion,
  type DiplomaJoinRequest,
  type DiplomaJoinRequestStatus,
  type DiplomaLesson,
  type DiplomaLessonPlan,
  type DiplomaMember,
  type DiplomaMemberRole,
  type DiplomaMistake,
  type DiplomaNotice,
  type DiplomaNoticeAck,
  type DiplomaNoticeType,
  type DiplomaNotification,
  type DiplomaNotificationKind,
  type DiplomaPersonalLibraryItem,
  type DiplomaPointLog,
  type DiplomaPointsConfig,
  type DiplomaQnaQuestion,
  type DiplomaQnaReply,
  type DiplomaQuestionType,
  type DiplomaRegistrationStatusHistoryItem,
  type DiplomaRewardItem,
  type DiplomaRewardRedemption,
  type DiplomaSource,
  type DiplomaStudyGroup,
  type DiplomaStudyPlanItem,
  type DiplomaStudyProgress,
  type DiplomaTask,
  type DiplomaTaskScopeMode,
  type DiplomaTaskSubmission,
  type DiplomaTaskSubmissionStatus,
  type DiplomaTaskType,
  type DiplomaTrack,
  type DiplomaUnit,
  type DiplomaUniversityItem,
  type EarnedBadge,
  type Evaluation,
  type Exam,
  type ExamAnswerKey,
  type ExamAttempt,
  type ExamTemplate,
  type Group,
  type GroupLeaderboardEntry,
  type HallBookingEntry,
  type HallBookingSession,
  type HallSeatCount,
  type HomeworkSubmission,
  type InteractiveActivity,
  type InviteVerificationResult,
  type JoinRequest,
  type LessonUnlockRule,
  type LibraryItem,
  type LiveQuizSessionSummary,
  type MakeupRequest,
  type MasterySummaryItem,
  type Payment,
  type PaymentTransferRequest,
  type PinnedLessonFaq,
  type PlatformExpense,
  type PlatformInvite,
  type StageType,
  type PlatformInviteType,
  type PlatformSettings,
  type PointReward,
  type PointRewardReason,
  type PreviewInvite,
  type PrivateNote,
  type QuestionBankItem,
  type RemedialAssignment,
  type RewardRedemption,
  type RewardStoreItem,
  type ScheduleSlot,
  type SecurityAlertCategory,
  type SecurityAlertEntry,
  type SecurityAlertSeverity,
  type SmartWhiteboard,
  type Student,
  type StudentAchievementState,
  type StudentPortalSnapshot,
  type StudentQuestion,
  type StudentRewardSummaryItem,
  type TeacherPermission,
  type UniversityCategory,
  type UserLink,
  type UserSessionRecord,
  type VerifiedCertificate,
  type VideoLesson,
  type VideoProvider,
  type VideoWatchProgress,
  type WhatsappDispatchLog,
  type WhatsappTemplateItem,
} from '../types';

export const DEFAULT_WHATSAPP_TEMPLATES: WhatsappTemplateItem[] = [
  {
    id: 'tpl_activation',
    key: 'activation_code',
    title: 'إرسال كود التفعيل ورابط الدخول',
    body: 'تم قبول طلبك في الدبلوم التربوي وتجهيز كود التفعيل والرابط المباشر لحسابك.',
  },
  {
    id: 'tpl_needs_info',
    key: 'needs_info',
    title: 'طلب استكمال البيانات',
    body: 'يرجى استكمال بيانات التخصص والجامعة في طلب الالتحاق بالدبلوم التربوي ليتم اعتمادك فوراً.',
  },
  {
    id: 'tpl_exam',
    key: 'exam_alert',
    title: 'تنبيه موعد امتحان رسمي',
    body: 'تنبيه هام بخصوص موعد الامتحان التربوي الرسمي على المنصة.',
  },
];

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  teacherName: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
  phones: ['01069128848', '01120296310'],
  stages: [...STAGES],
  systems: [...SYSTEMS],
  subjects: [...SUBJECTS],
  defaultMonthlyFee: 250,
  defaultExamDuration: 30,
  hideRankingFromStudents: true,
  aiStrictSourceDefault: true,
  defaultPaperDesign: DEFAULT_PAPER_DESIGN,
  customDivisions: [],
  sectionDisabledFeatures: {},
  egyptianUniversities: [...DEFAULT_EGYPTIAN_UNIVERSITIES],
  egyptianFaculties: [...DEFAULT_EGYPTIAN_FACULTIES],
  customColleges: [],
  diplomaUniversities: [...DEFAULT_DIPLOMA_UNIVERSITIES],
  diplomaEligibilityConfig: DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG,
  whatsappTemplates: [...DEFAULT_WHATSAPP_TEMPLATES],
  aiWorkflowConfig: DEFAULT_AI_WORKFLOW_CONFIG,
  identityPrintConfig: DEFAULT_IDENTITY_PRINT_CONFIG,
  updatedAt: new Date().toISOString(),
};

export const INITIAL_STRUCTURAL_GROUPS: Omit<Group, 'createdAt'>[] = [
  // رياض الأطفال (KG)
  { id: 'grp_kg1_ar', name: 'KG 1 - اللغة العربية', stage: 'رياض الأطفال (KG)', grade: 'KG 1 (المستوى الأول)', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 180, color: '#0A192F', status: 'active' },
  { id: 'grp_kg2_ar', name: 'KG 2 - اللغة العربية', stage: 'رياض الأطفال (KG)', grade: 'KG 2 (المستوى الثاني)', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 180, color: '#0A192F', status: 'active' },

  // الصفوف الأولى الابتدائية
  { id: 'grp_p1_ar', name: 'الصف الأول الابتدائي - اللغة العربية', stage: 'المرحلة الابتدائية', grade: 'الصف الأول الابتدائي', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 180, color: '#0A192F', status: 'active' },
  { id: 'grp_p2_ar', name: 'الصف الثاني الابتدائي - اللغة العربية', stage: 'المرحلة الابتدائية', grade: 'الصف الثاني الابتدائي', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 180, color: '#0A192F', status: 'active' },
  { id: 'grp_p3_ar', name: 'الصف الثالث الابتدائي - اللغة العربية', stage: 'المرحلة الابتدائية', grade: 'الصف الثالث الابتدائي', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 200, color: '#0A192F', status: 'active' },

  // الصفوف العليا الابتدائية (عربي + دراسات)
  { id: 'grp_p4_ar', name: 'الصف الرابع الابتدائي - اللغة العربية', stage: 'المرحلة الابتدائية', grade: 'الصف الرابع الابتدائي', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 200, color: '#0A192F', status: 'active' },
  { id: 'grp_p4_ar_az', name: 'الصف الرابع الابتدائي - اللغة العربية (الأزهر الشريف)', stage: 'المرحلة الابتدائية', grade: 'الصف الرابع الابتدائي', system: 'الأزهر الشريف', subject: 'اللغة العربية', monthlyFee: 200, color: '#065F46', status: 'active' },
  { id: 'grp_p4_ss', name: 'الصف الرابع الابتدائي - الدراسات الاجتماعية', stage: 'المرحلة الابتدائية', grade: 'الصف الرابع الابتدائي', system: 'التربية والتعليم', subject: 'الدراسات الاجتماعية', monthlyFee: 200, color: '#1D4ED8', status: 'active' },
  { id: 'grp_p4_ss_az', name: 'الصف الرابع الابتدائي - الدراسات الاجتماعية (الأزهر الشريف)', stage: 'المرحلة الابتدائية', grade: 'الصف الرابع الابتدائي', system: 'الأزهر الشريف', subject: 'الدراسات الاجتماعية', monthlyFee: 200, color: '#B45309', status: 'active' },

  { id: 'grp_p5_ar', name: 'الصف الخامس الابتدائي - اللغة العربية', stage: 'المرحلة الابتدائية', grade: 'الصف الخامس الابتدائي', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 200, color: '#0F766E', status: 'active' },
  { id: 'grp_p5_ar_az', name: 'الصف الخامس الابتدائي - اللغة العربية (الأزهر الشريف)', stage: 'المرحلة الابتدائية', grade: 'الصف الخامس الابتدائي', system: 'الأزهر الشريف', subject: 'اللغة العربية', monthlyFee: 200, color: '#065F46', status: 'active' },
  { id: 'grp_p5_ss', name: 'الصف الخامس الابتدائي - الدراسات الاجتماعية', stage: 'المرحلة الابتدائية', grade: 'الصف الخامس الابتدائي', system: 'التربية والتعليم', subject: 'الدراسات الاجتماعية', monthlyFee: 200, color: '#B45309', status: 'active' },
  { id: 'grp_p5_ss_az', name: 'الصف الخامس الابتدائي - الدراسات الاجتماعية (الأزهر الشريف)', stage: 'المرحلة الابتدائية', grade: 'الصف الخامس الابتدائي', system: 'الأزهر الشريف', subject: 'الدراسات الاجتماعية', monthlyFee: 200, color: '#9A3412', status: 'active' },

  { id: 'grp_p6_ar', name: 'الصف السادس الابتدائي - اللغة العربية', stage: 'المرحلة الابتدائية', grade: 'الصف السادس الابتدائي', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 220, color: '#1E3A8A', status: 'active' },
  { id: 'grp_p6_ar_az', name: 'الصف السادس الابتدائي - اللغة العربية (الأزهر الشريف)', stage: 'المرحلة الابتدائية', grade: 'الصف السادس الابتدائي', system: 'الأزهر الشريف', subject: 'اللغة العربية', monthlyFee: 220, color: '#065F46', status: 'active' },
  { id: 'grp_p6_ss', name: 'الصف السادس الابتدائي - الدراسات الاجتماعية', stage: 'المرحلة الابتدائية', grade: 'الصف السادس الابتدائي', system: 'التربية والتعليم', subject: 'الدراسات الاجتماعية', monthlyFee: 220, color: '#9A3412', status: 'active' },
  { id: 'grp_p6_ss_az', name: 'الصف السادس الابتدائي - الدراسات الاجتماعية (الأزهر الشريف)', stage: 'المرحلة الابتدائية', grade: 'الصف السادس الابتدائي', system: 'الأزهر الشريف', subject: 'الدراسات الاجتماعية', monthlyFee: 220, color: '#B45309', status: 'active' },

  // المرحلة الإعدادية (عربي أزهر + عربي تربية وتعليم + دراسات اجتماعية أزهر وتعليم)
  { id: 'grp_m1_ar_az', name: 'الصف الأول الإعدادي - عربي أزهر', stage: 'المرحلة الإعدادية', grade: 'الصف الأول الإعدادي', system: 'الأزهر الشريف', subject: 'اللغة العربية', monthlyFee: 250, color: '#065F46', status: 'active' },
  { id: 'grp_m1_ar_ed', name: 'الصف الأول الإعدادي - عربي تربية وتعليم', stage: 'المرحلة الإعدادية', grade: 'الصف الأول الإعدادي', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 250, color: '#0A192F', status: 'active' },
  { id: 'grp_m1_ss', name: 'الصف الأول الإعدادي - دراسات اجتماعية', stage: 'المرحلة الإعدادية', grade: 'الصف الأول الإعدادي', system: 'التربية والتعليم', subject: 'الدراسات الاجتماعية', monthlyFee: 250, color: '#C89B3C', status: 'active' },
  { id: 'grp_m1_ss_az', name: 'الصف الأول الإعدادي - دراسات اجتماعية (الأزهر الشريف)', stage: 'المرحلة الإعدادية', grade: 'الصف الأول الإعدادي', system: 'الأزهر الشريف', subject: 'الدراسات الاجتماعية', monthlyFee: 250, color: '#B45309', status: 'active' },

  { id: 'grp_m2_ar_az', name: 'الصف الثاني الإعدادي - عربي أزهر', stage: 'المرحلة الإعدادية', grade: 'الصف الثاني الإعدادي', system: 'الأزهر الشريف', subject: 'اللغة العربية', monthlyFee: 250, color: '#047857', status: 'active' },
  { id: 'grp_m2_ar_ed', name: 'الصف الثاني الإعدادي - عربي تربية وتعليم', stage: 'المرحلة الإعدادية', grade: 'الصف الثاني الإعدادي', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 250, color: '#1E293B', status: 'active' },
  { id: 'grp_m2_ss', name: 'الصف الثاني الإعدادي - دراسات اجتماعية', stage: 'المرحلة الإعدادية', grade: 'الصف الثاني الإعدادي', system: 'التربية والتعليم', subject: 'الدراسات الاجتماعية', monthlyFee: 250, color: '#B45309', status: 'active' },
  { id: 'grp_m2_ss_az', name: 'الصف الثاني الإعدادي - دراسات اجتماعية (الأزهر الشريف)', stage: 'المرحلة الإعدادية', grade: 'الصف الثاني الإعدادي', system: 'الأزهر الشريف', subject: 'الدراسات الاجتماعية', monthlyFee: 250, color: '#92400E', status: 'active' },

  { id: 'grp_m3_ar_az', name: 'الصف الثالث الإعدادي - عربي أزهر', stage: 'المرحلة الإعدادية', grade: 'الصف الثالث الإعدادي', system: 'الأزهر الشريف', subject: 'اللغة العربية', monthlyFee: 280, color: '#064E3B', status: 'active' },
  { id: 'grp_m3_ar_ed', name: 'الصف الثالث الإعدادي - عربي تربية وتعليم', stage: 'المرحلة الإعدادية', grade: 'الصف الثالث الإعدادي', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 280, color: '#0F172A', status: 'active' },
  { id: 'grp_m3_ss', name: 'الصف الثالث الإعدادي - دراسات اجتماعية', stage: 'المرحلة الإعدادية', grade: 'الصف الثالث الإعدادي', system: 'التربية والتعليم', subject: 'الدراسات الاجتماعية', monthlyFee: 280, color: '#92400E', status: 'active' },
  { id: 'grp_m3_ss_az', name: 'الصف الثالث الإعدادي - دراسات اجتماعية (الأزهر الشريف)', stage: 'المرحلة الإعدادية', grade: 'الصف الثالث الإعدادي', system: 'الأزهر الشريف', subject: 'الدراسات الاجتماعية', monthlyFee: 280, color: '#B45309', status: 'active' },

  // المرحلة الثانوية (التاريخ + اللغة العربية لجميع الصفوف والمسارات)
  { id: 'grp_s1_hist_gen', name: 'الصف الأول الثانوي - التاريخ (ثانوية عامة)', stage: 'المرحلة الثانوية', grade: 'الصف الأول الثانوي', system: 'الثانوية العامة', subject: 'التاريخ', monthlyFee: 300, color: '#7C2D12', status: 'active' },
  { id: 'grp_s1_hist_bac', name: 'الصف الأول الثانوي - التاريخ (بكالوريا)', stage: 'المرحلة الثانوية', grade: 'الصف الأول الثانوي', system: 'البكالوريا', subject: 'التاريخ', monthlyFee: 300, color: '#4338CA', status: 'active' },
  { id: 'grp_s1_ar_gen', name: 'الصف الأول الثانوي - اللغة العربية', stage: 'المرحلة الثانوية', grade: 'الصف الأول الثانوي', system: 'الثانوية العامة', subject: 'اللغة العربية', monthlyFee: 300, color: '#0A192F', status: 'active' },
  { id: 'grp_s2_hist_gen', name: 'الصف الثاني الثانوي - التاريخ (ثانوية عامة)', stage: 'المرحلة الثانوية', grade: 'الصف الثاني الثانوي', system: 'الثانوية العامة', subject: 'التاريخ', monthlyFee: 320, color: '#7C2D12', status: 'active' },
  { id: 'grp_s2_hist_bac', name: 'الصف الثاني الثانوي - التاريخ (بكالوريا)', stage: 'المرحلة الثانوية', grade: 'الصف الثاني الثانوي', system: 'البكالوريا', subject: 'التاريخ', monthlyFee: 320, color: '#4338CA', status: 'active' },
  { id: 'grp_s2_ar_gen', name: 'الصف الثاني الثانوي - اللغة العربية', stage: 'المرحلة الثانوية', grade: 'الصف الثاني الثانوي', system: 'الثانوية العامة', subject: 'اللغة العربية', monthlyFee: 320, color: '#0A192F', status: 'active' },
  { id: 'grp_s_hist_gen', name: 'المرحلة الثانوية - تاريخ ثانوية عامة', stage: 'المرحلة الثانوية', grade: 'الصف الثالث الثانوي', system: 'الثانوية العامة', subject: 'التاريخ', monthlyFee: 350, color: '#7C2D12', status: 'active' },
  { id: 'grp_s_hist_bac', name: 'المرحلة الثانوية - تاريخ بكالوريا', stage: 'المرحلة الثانوية', grade: 'الصف الثالث الثانوي', system: 'البكالوريا', subject: 'التاريخ', monthlyFee: 350, color: '#4338CA', status: 'active' },
  { id: 'grp_s3_ar_gen', name: 'الصف الثالث الثانوي - اللغة العربية', stage: 'المرحلة الثانوية', grade: 'الصف الثالث الثانوي', system: 'الثانوية العامة', subject: 'اللغة العربية', monthlyFee: 350, color: '#0A192F', status: 'active' },

  // الدبلومة التربوية (التربوي)
  { id: 'grp_diploma_gen', name: 'الدبلومة التربوية (التربوي) - نظام السنة الواحدة', stage: 'الدبلومة التربوية (التربوي)', grade: 'الدبلومة التربوية العامة (نظام السنة الواحدة)', system: 'الدبلومة التربوية', subject: 'التربوي', monthlyFee: 300, color: '#6D28D9', status: 'active' },
  { id: 'grp_diploma_pro', name: 'الدبلومة التربوية التخصصية / المهنية - التربوي', stage: 'الدبلومة التربوية (التربوي)', grade: 'الدبلومة التربوية التخصصية / المهنية', system: 'الدبلومة التربوية', subject: 'التربوي', monthlyFee: 300, color: '#4C1D95', status: 'active' },
  { id: 'grp_diploma_methods', name: 'دبلومة تربوية - مسار التربوي والأساليب', stage: 'الدبلومة التربوية (التربوي)', grade: 'دبلومة تربوية - مسار التربوي والأساليب', system: 'الدبلومة التربوية', subject: 'التربوي', monthlyFee: 300, color: '#5B21B6', status: 'active' },

  // تأسيس وتأهيل خاص
  { id: 'grp_found_ar', name: 'تأسيس القراءة والكتابة والنحو - اللغة العربية', stage: 'تأسيس وتأهيل خاص / أخرى', grade: 'تأسيس القراءة والكتابة والنحو', system: 'التربية والتعليم', subject: 'اللغة العربية', monthlyFee: 200, color: '#0F766E', status: 'active' },
];

export const DEFAULT_INTERACTIVE_ACTIVITIES: Omit<InteractiveActivity, 'createdAt'>[] = [
  {
    id: 'act_egypt_map_1',
    title: 'خريطة مصر الجغرافية والتاريخية التفاعلية',
    activityType: 'map_pin',
    subject: 'الدراسات الاجتماعية',
    grade: 'الصف الأول الإعدادي',
    unit: 'جغرافية مصر',
    lesson: 'المعالم الرئيسية في مصر',
    pointsReward: 30,
    mapRegion: 'egypt',
    published: true,
    items: [
      { id: 'pin_alex', label: 'ثغر مصر الأول وعاصمة البطالمة على البحر المتوسط', answer: 'الإسكندرية', hint: 'ساحل البحر المتوسط شمال غرب الدلتا', xPct: 36, yPct: 16 },
      { id: 'pin_suez', label: 'الممر الملاحي العالمي الرابط بين البحرين الأحمر والمتوسط', answer: 'قناة السويس', hint: 'شرق الدلتا بين بورسعيد والسويس', xPct: 62, yPct: 24 },
      { id: 'pin_cairo', label: 'عاصمة جمهورية مصر العربية عند ملتقى الدلتا بالوادي', answer: 'القاهرة', hint: 'رأس الدلتا', xPct: 51, yPct: 28 },
      { id: 'pin_sinai', label: 'شبه جزيرة أرض الفيروز ذات الأهمية الاستراتيجية', answer: 'سيناء', hint: 'شمال شرق مصر', xPct: 73, yPct: 28 },
      { id: 'pin_aswan', label: 'موقع السد العالي وحماية مصر من خطر الفيضان', answer: 'أسوان', hint: 'أقصى جنوب وادي النيل', xPct: 61, yPct: 83 },
    ],
  },
  {
    id: 'act_hist_timeline_1',
    title: 'ترتيب الأحداث التاريخية المصرية الحديثة',
    activityType: 'timeline_order',
    subject: 'التاريخ',
    grade: 'الصف الثالث الثانوي',
    unit: 'مصر في العصر الحديث',
    lesson: 'التحولات الوطنية الكبرى',
    pointsReward: 25,
    published: true,
    items: [
      { id: 't1', label: 'الحملة الفرنسية على مصر (1798م)', answer: '1', orderIndex: 1, hint: 'بداية الصراع الاستعماري في نهاية القرن 18' },
      { id: 't2', label: 'تولي محمد علي باشا حكم مصر (1805م)', answer: '2', orderIndex: 2, hint: 'اختيار الزعامة الشعبية في دار المحكمة' },
      { id: 't3', label: 'الثورة العرابية ومظاهرة عابدين (1881م)', answer: '3', orderIndex: 3, hint: 'الحركة الوطنية ضد التدخل الأجنبي' },
      { id: 't4', label: 'ثورة 1919 بقيادة سعد زغلول', answer: '4', orderIndex: 4, hint: 'الثورة الشعبية الشاملة بعد الحرب العالمية الأولى' },
      { id: 't5', label: 'ثورة 23 يوليو (1952م)', answer: '5', orderIndex: 5, hint: 'بداية العهد الجمهوري في مصر' },
    ],
  },
  {
    id: 'act_arabic_match_1',
    title: 'توصيل المفاهيم النحوية والبلاغية',
    activityType: 'term_match',
    subject: 'اللغة العربية',
    grade: 'الصف الأول الإعدادي',
    unit: 'القواعد النحوية',
    lesson: 'أساسيات الإعراب والأساليب',
    pointsReward: 20,
    published: true,
    items: [
      { id: 'm1', label: 'المبتدأ', answer: 'اسم مرفوع يُبدأ به الكلام في الجملة الاسمية غالباً', hint: 'ركن أساسي في الجملة الاسمية' },
      { id: 'm2', label: 'الفاعل', answer: 'اسم مرفوع يدل على من قام بالفعل أو اتصف به', hint: 'يأتي في الجملة الفعلية' },
      { id: 'm3', label: 'النعت', answer: 'تابع يذكر لبيان صفة في اسم قبله ويطابقه في الإعراب', hint: 'من التوابع' },
      { id: 'm4', label: 'المفعول لأجله', answer: 'مصدر منصوب يبين سبب حدوث الفعل', hint: 'يجيب عن سؤال: لماذا؟' },
    ],
  },
  {
    id: 'act_flashcards_1',
    title: 'بطاقات المراجعة السريعة: التاريخ والدراسات واللغة العربية',
    activityType: 'flashcards',
    subject: 'اللغة العربية',
    grade: 'عام',
    unit: 'مراجعة عامة',
    lesson: 'مفاهيم ومهارات أساسية',
    pointsReward: 15,
    published: true,
    items: [
      { id: 'f1', label: 'ما علامة رفع جمع المذكر السالم؟', answer: 'الواو (مثل: المجتهدون متفوقون)', hint: 'الرفع بالواو والنصب والجر بالياء' },
      { id: 'f2', label: 'بم تفسر أهمية موقع مصر الجغرافي؟', answer: 'تتوسط قارات العالم القديم وتطل على البحرين الأحمر والمتوسط وتضم قناة السويس.', hint: 'ربط الشرق بالغرب' },
      { id: 'f3', label: 'ما النتائج المترتبة على صلح الحديبية؟', answer: 'أمن المسلمون جانب قريش وتفرغ النبي ﷺ لنشر الدعوة عالمياً.', hint: 'السنة السادسة للهجرة' },
      { id: 'f4', label: 'ما المقصود بالتشبيه البليغ؟', answer: 'تشبيه يُحذف منه أداة التشبيه ووجه الشبه ويبقى المشبه والمشبه به فقط.', hint: 'مثل: العلم نور' },
    ],
  },
  {
    id: 'act_arab_world_map_1',
    title: 'خريطة الوطن العربي: المضايق والموارد والأنهار',
    activityType: 'map_pin',
    subject: 'الدراسات الاجتماعية',
    grade: 'الصف الثاني الإعدادي',
    unit: 'جغرافية الوطن العربي',
    lesson: 'موقع الوطن العربي وأهميته الاستراتيجية',
    pointsReward: 30,
    mapRegion: 'arab_world',
    published: true,
    items: [
      { id: 'aw_gib', label: 'مضيق جبل طارق (يربط البحر المتوسط بالمحيط الأطلنطي)', answer: 'مضيق جبل طارق', hint: 'أقصى شمال غرب المغرب العربي', xPct: 14, yPct: 26 },
      { id: 'aw_nile', label: 'نهر النيل شريان الحياة في مصر والسودان', answer: 'نهر النيل', hint: 'يمتد من الجنوب للشمال شرق أفريقيا', xPct: 50, yPct: 54 },
      { id: 'aw_bab', label: 'مضيق باب المندب تحت إشراف عربي خالص', answer: 'مضيق باب المندب', hint: 'مدخل البحر الأحمر الجنوبي', xPct: 67, yPct: 77 },
      { id: 'aw_hormuz', label: 'مضيق هرمز البوابة الاستراتيجية للخليج العربي', answer: 'مضيق هرمز', hint: 'أقصى شرق شبه الجزيرة العربية', xPct: 83, yPct: 48 },
    ],
  },
  {
    id: 'act_ancient_world_1',
    title: 'خريطة الحضارات والفتوحات الإسلامية الكبرى',
    activityType: 'map_pin',
    subject: 'التاريخ',
    grade: 'الصف الثاني الثانوي',
    unit: 'الدولة الإسلامية والفتوحات',
    lesson: 'امتداد الدولة الإسلامية في عصورها الذهبية',
    pointsReward: 30,
    mapRegion: 'ancient_world',
    published: true,
    items: [
      { id: 'anc_andalus', label: 'الأندلس (فتحها طارق بن زياد وموسى بن نصير)', answer: 'الأندلس', hint: 'شبه جزيرة أيبيريا غرباً', xPct: 18, yPct: 30 },
      { id: 'anc_sham', label: 'بلاد الشام ودمشق عاصمة الخلافة الأموية', answer: 'دمشق والشام', hint: 'شرق البحر المتوسط', xPct: 56, yPct: 40 },
      { id: 'anc_baghdad', label: 'بغداد حاضرة الخلافة العباسية وبيت الحكمة', answer: 'بغداد', hint: 'على ضفاف دجلة بالعراق', xPct: 66, yPct: 42 },
      { id: 'anc_mecca', label: 'مكة المكرمة والمدينة المنورة مهد الدعوة الإسلامية', answer: 'الحجاز', hint: 'غرب شبه الجزيرة العربية', xPct: 58, yPct: 62 },
    ],
  },
  {
    id: 'act_arabic_irab_1',
    title: 'تدريب الإعراب التفاعلي: حدد إعراب الكلمة داخل الجملة',
    activityType: 'arabic_irab',
    subject: 'اللغة العربية',
    grade: 'الصف الأول الإعدادي',
    unit: 'القواعد النحوية',
    lesson: 'تطبيقات الإعراب الشاملة',
    pointsReward: 25,
    published: true,
    items: [
      {
        id: 'irab1',
        label: 'قرأ [التلميذُ] الدرسَ صباحاً رغبةً في التفوق.',
        answer: 'فاعل مرفوع وعلامة رفعه الضمة',
        hint: 'اسأل: مَن الذي قرأ؟',
        options: [
          'فاعل مرفوع وعلامة رفعه الضمة',
          'مبتدأ مرفوع وعلامة رفعه الضمة',
          'مفعول به منصوب بالفتحة',
          'نعت مرفوع بالضمة',
        ],
      },
      {
        id: 'irab2',
        label: 'قرأ التلميذُ الدرسَ صباحاً [رغبةً] في التفوق.',
        answer: 'مفعول لأجله منصوب وعلامة نصبه الفتحة',
        hint: 'يجيب عن سؤال: لماذا قرأ التلميذ الدرس؟',
        options: [
          'مفعول لأجله منصوب وعلامة نصبه الفتحة',
          'حال منصوبة بالفتحة',
          'ظرف زمان منصوب بالفتحة',
          'تمييز منصوب بالفتحة',
        ],
      },
      {
        id: 'irab3',
        label: 'المصريون [المخلصون] يبنون وطنهم بعزيمة.',
        answer: 'نعت مرفوع وعلامة رفعه الواو لأنه جمع مذكر سالم',
        hint: 'اسم يصف "المصريون" ويطابقه في التعريف والرفع',
        options: [
          'نعت مرفوع وعلامة رفعه الواو لأنه جمع مذكر سالم',
          'خبر مرفوع وعلامة رفعه الواو',
          'فاعل مرفوع بالواو',
          'مضاف إليه مجرور بالياء',
        ],
      },
      {
        id: 'irab4',
        label: 'يُعدّ العلمُ [نورَ] العقولِ في كل عصر.',
        answer: 'مفعول به ثانٍ منصوب وعلامة نصبه الفتحة',
        hint: 'الأفعال التي تنصب مفعولين (بعد البناء للمجهول يصبح الأول نائب فاعل)',
        options: [
          'مفعول به ثانٍ منصوب وعلامة نصبه الفتحة',
          'خبر مرفوع وعلامة رفعه الضمة',
          'مضاف إليه مجرور بالكسرة',
          'نائب فاعل مرفوع بالضمة',
        ],
      },
    ],
  },
  {
    id: 'act_voice_dictation_1',
    title: 'الإملاء الصوتي الذكي: همزات القطع والوصل والتاء المربوطة',
    activityType: 'voice_dictation',
    subject: 'اللغة العربية',
    grade: 'عام',
    unit: 'الإملاء والكتابة الصحيحة',
    lesson: 'تدريب الاستماع والإملاء',
    pointsReward: 25,
    published: true,
    items: [
      { id: 'dic1', label: 'استمع للجملة واكتبها بدقة', answer: 'العلم نور يضيء طريق المستقبل', hint: '6 كلمات تبدأ بـ العلم' },
      { id: 'dic2', label: 'استمع للكلمة واكتب الهمزة الصحيحة', answer: 'الابتسامة صدقة تسر القلوب', hint: 'تبدأ بهمزة وصل وتنتهي بتاء مربوطة' },
      { id: 'dic3', label: 'استمع واكتب العبارة التاريخية', answer: 'مصر هبة النيل وحضارتها خالدة', hint: '5 كلمات' },
      { id: 'dic4', label: 'استمع واكتب الجملة النحوية', answer: 'أكرم الضيف إكراماً حسناً', hint: 'تنتهي بتنوين الفتح' },
    ],
  },
];

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateAccessCode(prefix: 'STU' | 'PAR' | 'DIV' | 'COL'): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${num}`;
}

export function normalizeArabicCompare(text: string): string {
  return String(text || '')
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function computeTextSimilarity(a: string, b: string): number {
  const na = normalizeArabicCompare(a);
  const nb = normalizeArabicCompare(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const setA = new Set(na.split(' ').filter((w) => w.length > 1));
  const setB = new Set(nb.split(' ').filter((w) => w.length > 1));
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter++;
  }
  return inter / Math.max(setA.size, setB.size);
}

export async function logAudit(
  action: string,
  summary: string,
  entityType?: string,
  entityId?: string
) {
  const user = auth.currentUser;
  const id = makeId('log');
  const entry: AuditLog = {
    id,
    actorUid: user?.uid || 'local_teacher',
    actorEmail: user?.email || '',
    action,
    entityType: entityType || '',
    entityId: entityId || '',
    summary,
    createdAt: new Date().toISOString(),
  };
  await upsertOfflineSnapshotRecord('auditLogs', entry as unknown as Record<string, unknown>);
  if (!user) return entry;
  if (!navigator.onLine) {
    enqueuePendingSync({
      collection: 'auditLogs',
      docId: id,
      action: 'set',
      payload: entry as unknown as Record<string, unknown>,
      label: `سجل: ${action}`,
    });
    return entry;
  }
  try {
    await setDoc(doc(db, 'auditLogs', id), entry);
  } catch (err) {
    console.warn('Audit log queued offline:', err);
    enqueuePendingSync({
      collection: 'auditLogs',
      docId: id,
      action: 'set',
      payload: entry as unknown as Record<string, unknown>,
      label: `سجل: ${action}`,
    });
  }
  return entry;
}

function cleanUndefinedDeep(val: unknown): unknown {
  if (val === undefined) return undefined;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val
      .map((item) => cleanUndefinedDeep(item))
      .filter((item) => item !== undefined);
  }
  if (val instanceof Date) return val;
  const proto = Object.getPrototypeOf(val);
  if (proto !== Object.prototype && proto !== null) return val;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    const cleaned = cleanUndefinedDeep(v);
    if (cleaned !== undefined) {
      out[k] = cleaned;
    }
  }
  return out;
}

function stripUndefinedFields<T extends object>(data: T): T {
  return cleanUndefinedDeep(data) as T;
}

const SQL_MIRROR_COLLECTIONS = new Set<string>([
  'settings',
  'groups',
  'students',
  'attendance',
  'payments',
  'expenses',
  'exams',
  'questionBank',
  'libraryItems',
  'curriculumEntries',
  'curriculumNotebooks',
  'generatedProducts',
  'productionJobs',
  'classificationPreferences',
  'designCatalogTemplates',
  'publishedPosterDecks',
  'scheduleSlots',
  'announcements',
  'evaluations',
  'videoLessons',
  'interactiveActivities',
  'backupSnapshots',
]);

let cachedSqlMirrorEligibility: { uid: string; allowed: boolean } | null = null;

async function canCurrentUserMirrorToSql(): Promise<boolean> {
  if (!navigator.onLine) return false;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if ((user.email || '').trim().toLowerCase() === OWNER_EMAIL.toLowerCase()) {
    return true;
  }
  if (cachedSqlMirrorEligibility && cachedSqlMirrorEligibility.uid === user.uid) {
    return cachedSqlMirrorEligibility.allowed;
  }
  try {
    const headers = await getAuthHeader();
    const resp = await fetch('/api/auth/verify-scope', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ requiredRole: 'teacher' }),
    });
    if (!resp.ok) {
      cachedSqlMirrorEligibility = { uid: user.uid, allowed: false };
      return false;
    }
    const data = (await resp.json()) as { allowed?: boolean };
    const allowed = Boolean(data.allowed);
    cachedSqlMirrorEligibility = { uid: user.uid, allowed };
    return allowed;
  } catch {
    return false;
  }
}

async function mirrorPlatformWriteToSql(
  collectionName: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!SQL_MIRROR_COLLECTIONS.has(collectionName)) return;
  if (!(await canCurrentUserMirrorToSql())) return;
  try {
    const headers = await getAuthHeader();
    await fetch('/api/sql/platform/upsert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ collectionName, docId, payload }),
    });
  } catch {
    // Silent non-blocking SQL mirror
  }
}

async function mirrorPlatformDeleteToSql(collectionName: string, docId: string): Promise<void> {
  if (!SQL_MIRROR_COLLECTIONS.has(collectionName)) return;
  if (!(await canCurrentUserMirrorToSql())) return;
  try {
    const headers = await getAuthHeader();
    await fetch('/api/sql/platform/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ collectionName, docId }),
    });
  } catch {
    // Silent non-blocking SQL mirror
  }
}

async function persistDoc(
  collectionName: string,
  docId: string,
  data: Record<string, unknown>,
  label: string
) {
  const cleanData = stripUndefinedFields(data);
  await upsertOfflineSnapshotRecord(collectionName, { ...cleanData, id: cleanData.id || docId });
  if (!navigator.onLine) {
    recordCloudOp('cache');
    enqueuePendingSync({ collection: collectionName, docId, action: 'set', payload: cleanData, label });
    await setDoc(doc(db, collectionName, docId), cleanData).catch(() => {});
    return { synced: false };
  }
  try {
    await setDoc(doc(db, collectionName, docId), cleanData);
    recordCloudOp('write');
    void mirrorPlatformWriteToSql(collectionName, docId, cleanData);
    return { synced: true };
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.WRITE, `${collectionName}/${docId}`);
    }
    enqueuePendingSync({ collection: collectionName, docId, action: 'set', payload: cleanData, label });
    return { synced: false };
  }
}

async function removeDoc(collectionName: string, docId: string, label: string) {
  await removeOfflineSnapshotRecord(collectionName, docId);
  if (!navigator.onLine) {
    recordCloudOp('cache');
    enqueuePendingSync({ collection: collectionName, docId, action: 'delete', label });
    await deleteDoc(doc(db, collectionName, docId)).catch(() => {});
    return { synced: false };
  }
  try {
    await deleteDoc(doc(db, collectionName, docId));
    recordCloudOp('write');
    void mirrorPlatformDeleteToSql(collectionName, docId);
    return { synced: true };
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${docId}`);
    }
    enqueuePendingSync({ collection: collectionName, docId, action: 'delete', label });
    return { synced: false };
  }
}

export async function flushPendingSyncQueue(): Promise<{ processed: number; failed: number }> {
  if (!navigator.onLine) return { processed: 0, failed: getPendingSyncOps().length };
  const ops = getPendingSyncOps();
  let processed = 0;
  let failed = 0;
  for (const op of ops) {
    try {
      if (op.action === 'set' && op.payload) {
        await setDoc(doc(db, op.collection, op.docId), op.payload);
      } else if (op.action === 'delete') {
        await deleteDoc(doc(db, op.collection, op.docId));
      }
      removePendingSync(op.id);
      processed++;
    } catch {
      failed++;
    }
  }
  return { processed, failed };
}

const DIPLOMA_CURRICULUM_SEED_KEY = 'mr_aboo_diploma_curriculum_seeded_v1';

function mergeCoreDiplomaDefaults(raw: Partial<PlatformSettings>): {
  merged: PlatformSettings;
  changed: boolean;
} {
  const baseStages =
    Array.isArray(raw.stages) && raw.stages.length > 0
      ? [...raw.stages]
      : [...DEFAULT_PLATFORM_SETTINGS.stages];
  const baseSystems =
    Array.isArray(raw.systems) && raw.systems.length > 0
      ? [...raw.systems]
      : [...DEFAULT_PLATFORM_SETTINGS.systems];
  const baseSubjects =
    Array.isArray(raw.subjects) && raw.subjects.length > 0
      ? [...raw.subjects]
      : [...DEFAULT_PLATFORM_SETTINGS.subjects];

  let changed = false;
  if (!baseStages.includes('الدبلومة التربوية (التربوي)')) {
    const customIdx = baseStages.indexOf('تأسيس وتأهيل خاص / أخرى');
    if (customIdx >= 0) {
      baseStages.splice(customIdx, 0, 'الدبلومة التربوية (التربوي)');
    } else {
      baseStages.push('الدبلومة التربوية (التربوي)');
    }
    changed = true;
  }
  if (!baseSystems.includes('الدبلومة التربوية')) {
    baseSystems.push('الدبلومة التربوية');
    changed = true;
  }
  if (!baseSubjects.includes('التربوي')) {
    baseSubjects.push('التربوي');
    changed = true;
  }

  return {
    merged: {
      ...DEFAULT_PLATFORM_SETTINGS,
      ...raw,
      stages: baseStages,
      systems: baseSystems,
      subjects: baseSubjects,
      diplomaUniversities:
        Array.isArray(raw.diplomaUniversities) && raw.diplomaUniversities.length > 0
          ? raw.diplomaUniversities
          : DEFAULT_DIPLOMA_UNIVERSITIES,
      diplomaEligibilityConfig:
        raw.diplomaEligibilityConfig && Array.isArray(raw.diplomaEligibilityConfig.rules)
          ? raw.diplomaEligibilityConfig
          : DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG,
      whatsappTemplates:
        Array.isArray(raw.whatsappTemplates) && raw.whatsappTemplates.length > 0
          ? raw.whatsappTemplates
          : DEFAULT_WHATSAPP_TEMPLATES,
    },
    changed,
  };
}

let publicSettingsInFlight: Promise<PlatformSettings> | null = null;
let publicSettingsCache: { data: PlatformSettings; fetchedAt: number } | null = null;

export async function fetchPublicPlatformSettings(): Promise<PlatformSettings> {
  if (publicSettingsCache && Date.now() - publicSettingsCache.fetchedAt < 5000) {
    return publicSettingsCache.data;
  }
  if (publicSettingsInFlight) {
    return publicSettingsInFlight;
  }
  publicSettingsInFlight = (async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'platform'));
      if (snap.exists()) {
        recordCloudOp('read');
        const raw = snap.data() as Partial<PlatformSettings>;
        const { merged } = mergeCoreDiplomaDefaults(raw);
        publicSettingsCache = { data: merged, fetchedAt: Date.now() };
        void saveIdbSnapshot('settings', merged);
        return merged;
      }
    } catch {
      // Offline or restricted — fall back to IndexedDB / defaults
    }

    try {
      const cached = await loadIdbSnapshot<PlatformSettings>('settings');
      if (cached?.data) {
        recordCloudOp('cache');
        const merged = mergeCoreDiplomaDefaults(cached.data).merged;
        publicSettingsCache = { data: merged, fetchedAt: Date.now() };
        return merged;
      }
    } catch {
      // ignore cache errors
    }

    return DEFAULT_PLATFORM_SETTINGS;
  })();
  try {
    return await publicSettingsInFlight;
  } finally {
    publicSettingsInFlight = null;
  }
}

const SUBJECT_GROUPS_SEED_KEY = 'mr_aboo_subject_groups_v2';

function subjectDefaultColor(subject: string): string {
  if (subject === 'اللغة العربية') return '#0A192F';
  if (subject === 'الدراسات الاجتماعية') return '#B45309';
  if (subject === 'التاريخ') return '#7C2D12';
  if (subject === 'التربوي') return '#6D28D9';
  return '#0F766E';
}

export function inferStageForGrade(grade: string, fallbackStage?: string): string {
  if (grade.includes('KG')) return 'رياض الأطفال (KG)';
  if (grade.includes('الابتدائي')) return 'المرحلة الابتدائية';
  if (grade.includes('الإعدادي')) return 'المرحلة الإعدادية';
  if (grade.includes('الثانوي')) return 'المرحلة الثانوية';
  if (grade.includes('التربوية') || grade.includes('تربوي')) return 'الدبلومة التربوية (التربوي)';
  return fallbackStage || 'تأسيس وتأهيل خاص / أخرى';
}

export function buildDeterministicGroupId(grade: string, system: string, subject: string): string {
  const key = `${normalizeArabicCompare(grade)}|${normalizeArabicCompare(system)}|${normalizeArabicCompare(subject)}`;
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `grp_auto_${(hash >>> 0).toString(36)}`;
}

export function buildStandaloneSubjectGroup(params: {
  stage?: string;
  grade: string;
  system?: string;
  subject: string;
  monthlyFee?: number;
}): Group {
  const grade = (params.grade || 'الصف الأول الإعدادي').trim().slice(0, 80);
  const subject = (params.subject || 'اللغة العربية').trim().slice(0, 80);
  const stage = (params.stage || inferStageForGrade(grade)).trim().slice(0, 80);
  const system = (
    params.system ||
    (stage === 'الدبلومة التربوية (التربوي)'
      ? 'الدبلومة التربوية'
      : stage === 'المرحلة الثانوية'
      ? 'الثانوية العامة'
      : 'التربية والتعليم')
  )
    .trim()
    .slice(0, 80);

  const id = buildDeterministicGroupId(grade, system, subject);
  const cleanName = `${grade} - ${subject}${system ? ` (${system})` : ''}`.slice(0, 160);
  return {
    id,
    name: cleanName,
    stage,
    grade,
    system,
    subject,
    monthlyFee: Math.max(0, Number(params.monthlyFee) || 250),
    color: subjectDefaultColor(subject),
    status: 'active',
    createdAt: new Date().toISOString(),
  };
}

function buildCustomSubjectSeedGroups(
  existingGroups: Group[],
  settings?: PlatformSettings
): Group[] {
  const subjectList = Array.from(
    new Set([...(settings?.subjects || []), ...(settings?.customSubjects || [])].filter(Boolean))
  );
  const coreSet = new Set<string>(['اللغة العربية', 'الدراسات الاجتماعية', 'التاريخ', 'التربوي']);
  const extraSubjects = subjectList.filter((s) => !coreSet.has(s));
  const created: Group[] = [];
  const defaultFee = Math.max(0, Number(settings?.defaultMonthlyFee) || 250);

  for (const subj of extraSubjects) {
    const hasAnyGroupForSubj = existingGroups.some(
      (g) => normalizeArabicCompare(g.subject) === normalizeArabicCompare(subj)
    );
    if (!hasAnyGroupForSubj) {
      created.push(
        buildStandaloneSubjectGroup({
          stage: 'تأسيس وتأهيل خاص / أخرى',
          grade: 'مجموعة عامة لجميع الصفوف',
          system: 'التربية والتعليم',
          subject: subj,
          monthlyFee: defaultFee,
        })
      );
    }
  }
  return created;
}

export async function ensureAllSubjectGroupsSeeded(
  existingGroups: Group[],
  settings?: PlatformSettings
): Promise<{ groups: Group[]; createdCount: number }> {
  const existingIds = new Set(existingGroups.map((g) => g.id));
  const existingSignatures = new Set(
    existingGroups.map(
      (g) =>
        `${normalizeArabicCompare(g.grade)}|${normalizeArabicCompare(g.system)}|${normalizeArabicCompare(g.subject)}`
    )
  );
  const now = new Date().toISOString();

  const missingStandard: Group[] = INITIAL_STRUCTURAL_GROUPS.filter((g) => {
    const sig = `${normalizeArabicCompare(g.grade)}|${normalizeArabicCompare(g.system)}|${normalizeArabicCompare(g.subject)}`;
    return !existingIds.has(g.id) && !existingSignatures.has(sig);
  }).map((g) => ({ ...g, createdAt: now }));

  const customSeeds = buildCustomSubjectSeedGroups(
    [...existingGroups, ...missingStandard],
    settings
  );

  const toCreate = [...missingStandard, ...customSeeds];
  if (toCreate.length === 0) {
    return { groups: existingGroups, createdCount: 0 };
  }

  let working = [...existingGroups];
  if (navigator.onLine) {
    let batch = writeBatch(db);
    let ops = 0;
    for (const g of toCreate) {
      batch.set(doc(db, 'groups', g.id), g);
      ops++;
      if (ops >= 400) {
        await batch.commit().catch(() => {});
        batch = writeBatch(db);
        ops = 0;
      }
    }
    if (ops > 0) {
      await batch.commit().catch(() => {});
    }
  }
  for (const g of toCreate) {
    await upsertOfflineSnapshotRecord('groups', g as unknown as Record<string, unknown>);
  }
  working = [...existingGroups, ...toCreate];
  return { groups: working, createdCount: toCreate.length };
}

export async function ensureDefaultGroupsAndSettings(): Promise<{
  settings: PlatformSettings;
  groups: Group[];
}> {
  const isOfflineOrUnavailable = (error: unknown) => {
    const code = (error as { code?: string } | null)?.code;
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    return code === 'unavailable' || msg.includes('offline') || msg.includes('could not reach');
  };

  let alreadySeededDiploma = false;
  let alreadySeededSubjectCatalog = false;
  try {
    alreadySeededDiploma = Boolean(localStorage.getItem(DIPLOMA_CURRICULUM_SEED_KEY));
    alreadySeededSubjectCatalog = Boolean(localStorage.getItem(SUBJECT_GROUPS_SEED_KEY));
  } catch {
    alreadySeededDiploma = false;
    alreadySeededSubjectCatalog = false;
  }

  const settingsRef = doc(db, 'settings', 'platform');
  let settings = DEFAULT_PLATFORM_SETTINGS;
  try {
    const snap = await getDoc(settingsRef);
    if (snap.exists()) {
      const raw = snap.data() as PlatformSettings;
      if (!alreadySeededDiploma) {
        const { merged, changed } = mergeCoreDiplomaDefaults(raw);
        settings = merged;
        if (changed) {
          await setDoc(
            settingsRef,
            { ...merged, updatedAt: new Date().toISOString() },
            { merge: true }
          );
        }
      } else {
        settings = { ...DEFAULT_PLATFORM_SETTINGS, ...raw };
      }
    } else {
      await setDoc(settingsRef, DEFAULT_PLATFORM_SETTINGS);
    }
  } catch (error) {
    if (!isOfflineOrUnavailable(error)) {
      handleFirestoreError(error, OperationType.GET, 'settings/platform');
    }
  }

  let groups: Group[] = [];
  try {
    const grpSnap = await getDocs(collection(db, 'groups'));
    groups = grpSnap.docs.map((d) => d.data() as Group);
    if (groups.length === 0 || !alreadySeededSubjectCatalog) {
      const seededRes = await ensureAllSubjectGroupsSeeded(groups, settings);
      groups = seededRes.groups;
    } else if (
      !alreadySeededDiploma &&
      !groups.some(
        (g) => g.subject === 'التربوي' || g.stage === 'الدبلومة التربوية (التربوي)'
      )
    ) {
      const seededRes = await ensureAllSubjectGroupsSeeded(groups, settings);
      groups = seededRes.groups;
    }
    try {
      localStorage.setItem(DIPLOMA_CURRICULUM_SEED_KEY, '1');
      localStorage.setItem(SUBJECT_GROUPS_SEED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  } catch (error) {
    if (!isOfflineOrUnavailable(error)) {
      handleFirestoreError(error, OperationType.LIST, 'groups');
    }
    const now = new Date().toISOString();
    groups = INITIAL_STRUCTURAL_GROUPS.map((g) => ({ ...g, createdAt: now }));
  }

  return { settings, groups };
}

export async function seedDefaultInteractiveActivitiesIfEmpty(): Promise<InteractiveActivity[]> {
  try {
    const snap = await getDocs(collection(db, 'interactiveActivities'));
    const existing = snap.docs.map((d) => d.data() as InteractiveActivity);
    const existingIds = new Set(existing.map((e) => e.id));
    const missing = DEFAULT_INTERACTIVE_ACTIVITIES.filter((a) => !existingIds.has(a.id));
    if (missing.length === 0) return existing;
    const now = new Date().toISOString();
    const seededMissing: InteractiveActivity[] = missing.map((a) => ({
      ...a,
      createdAt: now,
    }));
    const batch = writeBatch(db);
    for (const a of seededMissing) {
      batch.set(doc(db, 'interactiveActivities', a.id), a);
    }
    await batch.commit();
    return [...existing, ...seededMissing];
  } catch {
    return [];
  }
}

export function findMatchingGroup(
  groups: Group[],
  grade: string,
  system: string,
  subject: string
): Group | undefined {
  const active = groups.filter((g) => g.status === 'active');
  const normSubj = normalizeArabicCompare(subject);
  const normGrade = normalizeArabicCompare(grade);
  const normSystem = normalizeArabicCompare(system);

  // 1. Exact Grade + System + Subject
  let match = active.find(
    (g) =>
      normalizeArabicCompare(g.grade) === normGrade &&
      (!normSystem || normalizeArabicCompare(g.system) === normSystem) &&
      normalizeArabicCompare(g.subject) === normSubj
  );
  if (match) return match;

  // 2. Exact Grade + Subject (ignoring system if that track has a single unified group)
  match = active.find(
    (g) =>
      normalizeArabicCompare(g.grade) === normGrade &&
      normalizeArabicCompare(g.subject) === normSubj
  );
  if (match) return match;

  // 3. Secondary History fallback across grades within the same system, then any History group
  if (subject === 'التاريخ') {
    match = active.find(
      (g) =>
        normalizeArabicCompare(g.subject) === normSubj &&
        (!normSystem || normalizeArabicCompare(g.system) === normSystem)
    );
    if (match) return match;
    match = active.find((g) => normalizeArabicCompare(g.subject) === normSubj);
    if (match) return match;
  }

  // 4. Educational Diploma track fallback
  if (subject === 'التربوي') {
    match = active.find((g) => normalizeArabicCompare(g.subject) === normSubj);
    if (match) return match;
  }

  // 5. General / Cross-grade subject group fallback (e.g. custom subjects)
  return active.find(
    (g) =>
      normalizeArabicCompare(g.subject) === normSubj &&
      (g.grade.includes('عام') || g.stage.includes('تأسيس'))
  );
}

export async function findOrCreateSubjectGroups(params: {
  groups: Group[];
  stage?: string;
  grade: string;
  system: string;
  subjects: string[];
  defaultMonthlyFee?: number;
  persistMissing?: boolean;
}): Promise<{
  matchedGroups: Group[];
  createdGroups: Group[];
  allGroups: Group[];
}> {
  const workingGroups = [...params.groups];
  const matchedGroups: Group[] = [];
  const createdGroups: Group[] = [];
  const uniqueSubjects = Array.from(
    new Set(params.subjects.map((s) => s.trim()).filter(Boolean))
  );

  for (const subj of uniqueSubjects) {
    let found = findMatchingGroup(workingGroups, params.grade, params.system, subj);
    if (!found && params.persistMissing !== false) {
      const targetStage =
        subj === 'التربوي'
          ? 'الدبلومة التربوية (التربوي)'
          : subj === 'التاريخ' && !params.grade.includes('الثانوي')
          ? 'المرحلة الثانوية'
          : params.stage || inferStageForGrade(params.grade);
      const targetGrade =
        subj === 'التربوي' && !params.grade.includes('التربوية') && !params.grade.includes('تربوية')
          ? 'الدبلومة التربوية العامة (نظام السنة الواحدة)'
          : subj === 'التاريخ' && !params.grade.includes('الثانوي')
          ? 'الصف الثالث الثانوي'
          : params.grade;
      const targetSystem =
        subj === 'التربوي'
          ? 'الدبلومة التربوية'
          : subj === 'التاريخ' && (params.system === 'التربية والتعليم' || !params.system)
          ? 'الثانوية العامة'
          : params.system;

      const created = buildStandaloneSubjectGroup({
        stage: targetStage,
        grade: targetGrade,
        system: targetSystem,
        subject: subj,
        monthlyFee: params.defaultMonthlyFee || 250,
      });

      const alreadyInList = workingGroups.find((g) => g.id === created.id);
      if (alreadyInList) {
        found = alreadyInList;
      } else {
        await saveGroup(created);
        workingGroups.push(created);
        createdGroups.push(created);
        found = created;
      }
    }
    if (found && !matchedGroups.some((g) => g.id === found!.id)) {
      matchedGroups.push(found);
    }
  }

  return { matchedGroups, createdGroups, allGroups: workingGroups };
}

export async function enrollStudentInSubjectSelfService(params: {
  studentId: string;
  currentPortal: StudentPortalSnapshot;
  groups: Group[];
  subject: string;
  mode?: 'add' | 'toggle';
  defaultMonthlyFee?: number;
}): Promise<{
  subjects: string[];
  groupIds: string[];
  monthlyFee: number;
  matchedGroup?: Group;
  portal: StudentPortalSnapshot;
}> {
  const cleanSubj = params.subject.trim();
  const prevSubjects = params.currentPortal.subjects || [];
  const prevGroupIds = params.currentPortal.groupIds || [];
  const alreadyEnrolled = prevSubjects.some(
    (s) => normalizeArabicCompare(s) === normalizeArabicCompare(cleanSubj)
  );

  // Locate standalone active group for this subject & student's grade/system
  let matchedGroup = findMatchingGroup(
    params.groups,
    params.currentPortal.grade,
    params.currentPortal.system,
    cleanSubj
  );
  if (!matchedGroup) {
    matchedGroup = params.groups.find(
      (g) =>
        g.status === 'active' &&
        normalizeArabicCompare(g.subject) === normalizeArabicCompare(cleanSubj)
    );
  }

  let nextSubjects: string[];
  let nextGroupIds: string[];

  if (params.mode === 'toggle' && alreadyEnrolled) {
    if (prevSubjects.length <= 1) {
      throw new Error('يجب أن يبقى الطالب مسجلاً في مادة واحدة على الأقل.');
    }
    nextSubjects = prevSubjects.filter(
      (s) => normalizeArabicCompare(s) !== normalizeArabicCompare(cleanSubj)
    );
    if (matchedGroup && prevGroupIds.length > 1) {
      nextGroupIds = prevGroupIds.filter((gid) => gid !== matchedGroup!.id);
    } else {
      nextGroupIds = [...prevGroupIds];
    }
  } else {
    nextSubjects = Array.from(new Set([...prevSubjects, cleanSubj])).slice(0, 15);
    nextGroupIds = matchedGroup
      ? Array.from(new Set([...prevGroupIds, matchedGroup.id])).slice(0, 15)
      : [...prevGroupIds];
  }

  if (nextGroupIds.length === 0) {
    const fallbackGrp = params.groups.find((g) => g.status === 'active');
    if (fallbackGrp) nextGroupIds = [fallbackGrp.id];
  }

  const enrolledGroups = params.groups.filter((g) => nextGroupIds.includes(g.id));
  const computedFee =
    enrolledGroups.length > 0
      ? enrolledGroups.reduce((sum, g) => sum + (Number(g.monthlyFee) || 0), 0)
      : Number(params.currentPortal.monthlyFee || params.defaultMonthlyFee || 250);
  const safeMonthlyFee = Math.min(50000, Math.max(0, computedFee));
  const now = new Date().toISOString();

  const batch = writeBatch(db);
  batch.update(doc(db, 'students', params.studentId), {
    subjects: nextSubjects,
    groupIds: nextGroupIds,
    monthlyFee: safeMonthlyFee,
    updatedAt: now,
  });
  batch.update(doc(db, 'studentPortals', params.studentId), {
    subjects: nextSubjects,
    groupIds: nextGroupIds,
    monthlyFee: safeMonthlyFee,
    updatedAt: now,
  });
  await batch.commit();

  return {
    subjects: nextSubjects,
    groupIds: nextGroupIds,
    monthlyFee: safeMonthlyFee,
    matchedGroup,
    portal: {
      ...params.currentPortal,
      subjects: nextSubjects,
      groupIds: nextGroupIds,
      monthlyFee: safeMonthlyFee,
      updatedAt: now,
    },
  };
}

export function detectScheduleConflict(
  slots: ScheduleSlot[],
  candidate: Omit<ScheduleSlot, 'id' | 'createdAt'>,
  ignoreSlotId?: string
): ScheduleSlot | null {
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const cStart = toMin(candidate.startTime);
  const cEnd = toMin(candidate.endTime);
  if (cEnd <= cStart) return null;

  for (const s of slots) {
    if (ignoreSlotId && s.id === ignoreSlotId) continue;
    if (s.dayOfWeek !== candidate.dayOfWeek) continue;
    const sStart = toMin(s.startTime);
    const sEnd = toMin(s.endTime);
    if (cStart < sEnd && cEnd > sStart) return s;
  }
  return null;
}

export async function saveSettings(settings: PlatformSettings) {
  const updated = { ...settings, updatedAt: new Date().toISOString() };
  const res = await persistDoc('settings', 'platform', updated as unknown as Record<string, unknown>, 'حفظ إعدادات المنصة');
  if (navigator.onLine) {
    try {
      const grpSnap = await getDocs(collection(db, 'groups'));
      const existing = grpSnap.docs.map((d) => d.data() as Group);
      await ensureAllSubjectGroupsSeeded(existing, updated);
    } catch {
      // ignore background group seeding warnings
    }
  }
  await logAudit('تحديث الإعدادات', 'تم تحديث إعدادات المنصة وبيانات المدرس', 'settings', 'platform');
  return res;
}

export const savePlatformSettings = saveSettings;

export async function saveDiplomaCatalogSettings(params: {
  diplomaUniversities?: DiplomaUniversityItem[];
  diplomaEligibilityConfig?: DiplomaEligibilityConfig;
  whatsappTemplates?: WhatsappTemplateItem[];
  disabledChatDepartmentIds?: string[];
  archivedNoticeIds?: string[];
}): Promise<void> {
  if (isCurrentOwnerUser()) {
    const snap = await getDoc(doc(db, 'settings', 'platform')).catch(() => null);
    const current = (snap?.exists() ? snap.data() : DEFAULT_PLATFORM_SETTINGS) as PlatformSettings;
    await saveSettings({ ...current, ...params });
    return;
  }
  await assertDiplomaDirectorOrOwnerAccess('تحديث إعدادات الدبلومة التربوية');
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = stripUndefinedFields({
    ...(params.diplomaUniversities !== undefined
      ? { diplomaUniversities: params.diplomaUniversities }
      : {}),
    ...(params.diplomaEligibilityConfig !== undefined
      ? { diplomaEligibilityConfig: params.diplomaEligibilityConfig }
      : {}),
    ...(params.whatsappTemplates !== undefined
      ? { whatsappTemplates: params.whatsappTemplates }
      : {}),
    ...(params.disabledChatDepartmentIds !== undefined
      ? { disabledChatDepartmentIds: params.disabledChatDepartmentIds }
      : {}),
    ...(params.archivedNoticeIds !== undefined
      ? { archivedNoticeIds: params.archivedNoticeIds }
      : {}),
    updatedAt: now,
  });
  await updateDoc(doc(db, 'settings', 'platform'), patch);
}

export async function saveGroup(group: Group) {
  const res = await persistDoc('groups', group.id, group as unknown as Record<string, unknown>, `حفظ مجموعة: ${group.name}`);
  await logAudit('حفظ مجموعة', `تم حفظ المجموعة: ${group.name}`, 'groups', group.id);
  return res;
}

export async function deleteGroupById(groupId: string, groupName: string) {
  try {
    const snap = await getDoc(doc(db, 'groups', groupId));
    const payload = snap.exists() ? (snap.data() as Record<string, unknown>) : { id: groupId, name: groupName };
    await snapshotToRecycleBin({
      entityType: 'group',
      entityId: groupId,
      title: groupName,
      subtitle: 'مجموعة دراسية',
      sourceCollection: 'groups',
      payload,
    });
  } catch {
    // best effort recycle bin
  }
  const res = await removeDoc('groups', groupId, `حذف مجموعة: ${groupName}`);
  await logAudit('حذف مجموعة', `تم حذف المجموعة: ${groupName}`, 'groups', groupId);
  return res;
}

export function isCurrentOwnerUser(): boolean {
  const user = auth.currentUser;
  return Boolean(
    user?.emailVerified &&
      (user.email || '').trim().toLowerCase() === OWNER_EMAIL.toLowerCase()
  );
}

function assertOwnerAccess(actionLabel: string) {
  if (!isCurrentOwnerUser()) {
    throw new Error(`عذراً، إجراء "${actionLabel}" مقتصر على المالك الرئيسي للمنصة فقط.`);
  }
}

const ALL_DIPLOMA_ADMIN_PERMISSIONS: DiplomaAdminPermission[] = [
  'sources',
  'exams',
  'tasks',
  'notices',
  'qna',
  'practicum',
  'content_approval',
  'students_manage',
  'dept_reports',
  'curriculum_manage',
  'videos_whiteboard',
  'competitions_manage',
  'admins_manage',
];

function isDiplomaMemberAdminExpired(m?: Pick<DiplomaMember, 'role' | 'adminExpiresAt'> | null): boolean {
  if (!m || m.role === 'member' || !m.adminExpiresAt) return false;
  const ts = Date.parse(m.adminExpiresAt);
  return Number.isFinite(ts) && ts <= Date.now();
}

export async function isCurrentFullDiplomaDirector(): Promise<boolean> {
  if (isCurrentOwnerUser()) return true;
  const user = auth.currentUser;
  if (!user?.emailVerified || !user.uid) return false;
  try {
    const snap = await getDoc(doc(db, 'diplomaMembers', user.uid));
    if (!snap.exists()) return false;
    const m = snap.data() as DiplomaMember;
    return Boolean(
      m.active !== false &&
        m.role !== 'member' &&
        !isDiplomaMemberAdminExpired(m) &&
        m.adminAccessMode === 'full_diploma_director'
    );
  } catch {
    return false;
  }
}

async function assertDiplomaDirectorOrOwnerAccess(actionLabel: string) {
  if (await isCurrentFullDiplomaDirector()) return;
  throw new Error(
    `عذراً، إجراء "${actionLabel}" مقتصر على المالك أو مدير الدبلومة التربوية كامل الصلاحيات.`
  );
}

async function assertDiplomaAdminManagementAccess(
  actionLabel: string,
  targetAccessMode?: DiplomaAdminAccessMode
) {
  if (targetAccessMode === 'full_diploma_director') {
    await assertDiplomaDirectorOrOwnerAccess(actionLabel);
    return;
  }
  if (await isCurrentFullDiplomaDirector()) return;
  const user = auth.currentUser;
  if (user?.emailVerified && user.uid) {
    try {
      const snap = await getDoc(doc(db, 'diplomaMembers', user.uid));
      if (snap.exists()) {
        const m = snap.data() as DiplomaMember;
        const canManageAdmins =
          m.active !== false &&
          m.role !== 'member' &&
          !isDiplomaMemberAdminExpired(m) &&
          (!Array.isArray(m.adminPermissions) || m.adminPermissions.includes('admins_manage'));
        if (canManageAdmins) return;
      }
    } catch {
      // fall through
    }
  }
  throw new Error(
    `عذراً، إجراء "${actionLabel}" يتطلب صلاحية إدارة الأدمن المؤقت داخل الدبلومة التربوية.`
  );
}

export function normalizeStudentMatchName(name?: string): string {
  return normalizeArabicCompare(name || '');
}

export function normalizePhoneTailForMatch(phone?: string): string {
  const digits = normalizePhoneDigits(phone || '');
  if (!digits) return '';
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function isSameStudentRecord(a: Partial<Student>, b: Partial<Student>): boolean {
  if (a.id && b.id && a.id === b.id) return true;
  const nameA = normalizeStudentMatchName(a.fullName);
  const nameB = normalizeStudentMatchName(b.fullName);
  const stuPhoneA = normalizePhoneTailForMatch(a.studentPhone);
  const stuPhoneB = normalizePhoneTailForMatch(b.studentPhone);
  const parPhoneA = normalizePhoneTailForMatch(a.parentPhone);
  const parPhoneB = normalizePhoneTailForMatch(b.parentPhone);

  const sameStuPhone = Boolean(stuPhoneA && stuPhoneB && stuPhoneA === stuPhoneB);
  const conflictingStuPhone = Boolean(stuPhoneA && stuPhoneB && stuPhoneA !== stuPhoneB);
  const sameParPhone = Boolean(parPhoneA && parPhoneB && parPhoneA === parPhoneB);

  if (nameA && nameB && nameA === nameB) {
    if (sameStuPhone) return true;
    if (conflictingStuPhone) {
      return sameParPhone && a.grade === b.grade && a.stage === b.stage;
    }
    if (sameParPhone) return true;
    if (a.stage && b.stage && a.stage === b.stage && a.grade === b.grade) return true;
    if (nameA.split(' ').length >= 2 && (!stuPhoneA || !stuPhoneB)) return true;
  }

  if (sameStuPhone && nameA && nameB) {
    const firstA = nameA.split(' ')[0];
    const firstB = nameB.split(' ')[0];
    if (firstA && firstA === firstB) return true;
  }

  return false;
}

function scorePrimaryStudent(s: Student): number {
  let score = 0;
  if (!s.isArchived) score += 1000;
  if (s.studentCode) score += 50;
  if (s.studentPhone) score += 20;
  score += Math.min(20, (s.groupIds || []).length * 4);
  score += Math.min(20, (s.subjects || []).length * 3);
  return score;
}

export function findDuplicateStudentGroups(
  students: Student[]
): Array<{ primary: Student; duplicates: Student[]; reason: string }> {
  const visited = new Set<string>();
  const groupsOut: Array<{ primary: Student; duplicates: Student[]; reason: string }> = [];

  for (let i = 0; i < students.length; i++) {
    const seed = students[i];
    if (!seed?.id || visited.has(seed.id)) continue;
    const cluster: Student[] = [seed];
    visited.add(seed.id);

    for (let j = i + 1; j < students.length; j++) {
      const candidate = students[j];
      if (!candidate?.id || visited.has(candidate.id)) continue;
      if (cluster.some((member) => isSameStudentRecord(member, candidate))) {
        cluster.push(candidate);
        visited.add(candidate.id);
      }
    }

    if (cluster.length > 1) {
      const sorted = [...cluster].sort((a, b) => {
        const diff = scorePrimaryStudent(b) - scorePrimaryStudent(a);
        if (diff !== 0) return diff;
        return (a.createdAt || '').localeCompare(b.createdAt || '');
      });
      const [primary, ...duplicates] = sorted;
      groupsOut.push({
        primary,
        duplicates,
        reason: `تطابق الاسم/رقم الهاتف (${primary.fullName})`,
      });
    }
  }
  return groupsOut;
}

export async function findExistingStudentMatch(
  candidate: Partial<Student>,
  knownStudents?: Student[]
): Promise<Student | null> {
  const poolMap = new Map<string, Student>();
  for (const s of knownStudents || []) {
    if (s?.id) poolMap.set(s.id, s);
  }
  const idbSnap = await loadIdbSnapshot<Student[]>('students').catch(() => null);
  for (const s of idbSnap?.data || []) {
    if (s?.id && !poolMap.has(s.id)) poolMap.set(s.id, s);
  }
  if (navigator.onLine) {
    try {
      const snap = await getDocs(collection(db, 'students'));
      snap.docs.forEach((d) => {
        const stu = d.data() as Student;
        if (stu?.id) poolMap.set(stu.id, stu);
      });
    } catch {
      // Offline / rule fallback uses local IDB + knownStudents
    }
  }
  const candidates = Array.from(poolMap.values()).sort(
    (a, b) => scorePrimaryStudent(b) - scorePrimaryStudent(a)
  );
  return candidates.find((s) => s.id !== candidate.id && isSameStudentRecord(s, candidate)) || null;
}

export async function saveStudentWithInvites(student: Student, isNew: boolean) {
  const rawName = (student.fullName || '').trim();
  const safeFullName = rawName.length >= 2 ? rawName : rawName ? `${rawName} (طالب)` : 'طالب جديد';
  const rawParent = (student.parentName || '').trim();
  const safeParentName = rawParent.length >= 2 ? rawParent : 'ولي الأمر';
  const nowIso = new Date().toISOString();

  let targetIsNew = isNew;
  let mergedWithExisting = false;
  let baseStudent: Student = student;

  if (isNew) {
    const existingMatch = await findExistingStudentMatch({
      ...student,
      fullName: safeFullName,
    });
    if (existingMatch) {
      targetIsNew = false;
      mergedWithExisting = true;
      const mergedSubjects = Array.from(
        new Set([...(existingMatch.subjects || []), ...(student.subjects || [])].filter(Boolean))
      );
      const mergedGroupIds = Array.from(
        new Set([...(existingMatch.groupIds || []), ...(student.groupIds || [])].filter(Boolean))
      );
      const combinedNotes = [existingMatch.notes?.trim(), student.notes?.trim()]
        .filter((n): n is string => Boolean(n))
        .filter((n, idx, arr) => arr.indexOf(n) === idx)
        .join(' | ');

      baseStudent = {
        ...existingMatch,
        fullName: safeFullName.length >= existingMatch.fullName.length ? safeFullName : existingMatch.fullName,
        studentPhone: (student.studentPhone || '').trim() || existingMatch.studentPhone || '',
        parentName:
          safeParentName !== 'ولي الأمر'
            ? safeParentName
            : existingMatch.parentName || safeParentName,
        parentPhone: (student.parentPhone || '').trim() || existingMatch.parentPhone || '',
        stage: existingMatch.stage || student.stage,
        grade: existingMatch.grade || student.grade,
        system: existingMatch.system || student.system,
        subjects: mergedSubjects.length > 0 ? mergedSubjects : ['اللغة العربية'],
        groupIds: mergedGroupIds,
        monthlyFee: Math.max(Number(existingMatch.monthlyFee) || 0, Number(student.monthlyFee) || 0),
        notes: combinedNotes,
        isArchived: false,
        studentCode: existingMatch.studentCode || student.studentCode,
        parentCode: existingMatch.parentCode || student.parentCode,
        createdAt: existingMatch.createdAt || nowIso,
      };
    }
  } else if (!isCurrentOwnerUser()) {
    const idbSnap = await loadIdbSnapshot<Student[]>('students').catch(() => null);
    let existing = idbSnap?.data?.find((s) => s.id === student.id) || null;
    if (!existing && navigator.onLine) {
      const existingSnap = await getDoc(doc(db, 'students', student.id)).catch(() => null);
      if (existingSnap?.exists()) {
        existing = existingSnap.data() as Student;
      }
    }
    if (
      existing &&
      (existing.stage !== (student.stage || existing.stage).trim() ||
        existing.system !== (student.system || existing.system).trim())
    ) {
      throw new Error('عذراً، تغيير مسار الطالب أو نظامه التعليمي مقتصر على المالك الرئيسي فقط.');
    }
  }

  const stuCode = baseStudent.studentCode || generateAccessCode('STU');
  const parCode = baseStudent.parentCode || generateAccessCode('PAR');

  const cleanStudent: Student = stripUndefinedFields({
    ...baseStudent,
    fullName: (baseStudent.fullName || safeFullName).trim(),
    studentPhone: (baseStudent.studentPhone || '').trim(),
    parentName: (baseStudent.parentName || safeParentName).trim(),
    parentPhone: (baseStudent.parentPhone || '').trim(),
    stage: (baseStudent.stage || 'المرحلة الإعدادية').trim(),
    grade: (baseStudent.grade || 'الصف الأول الإعدادي').trim(),
    system: (baseStudent.system || 'التربية والتعليم').trim(),
    groupIds: Array.from(new Set(baseStudent.groupIds || [])),
    subjects: Array.from(
      new Set((baseStudent.subjects || []).length > 0 ? baseStudent.subjects : ['اللغة العربية'])
    ),
    monthlyFee: Number(baseStudent.monthlyFee) || 0,
    enrolledAt: baseStudent.enrolledAt || nowIso.slice(0, 10),
    isArchived: Boolean(baseStudent.isArchived),
    createdAt: baseStudent.createdAt || nowIso,
    studentCode: stuCode,
    parentCode: parCode,
    updatedAt: nowIso,
  });

  const res = await persistDoc(
    'students',
    cleanStudent.id,
    cleanStudent as unknown as Record<string, unknown>,
    `${targetIsNew ? 'إضافة' : mergedWithExisting ? 'دمج وتحديث' : 'تعديل'} الطالب: ${cleanStudent.fullName}`
  );

  if (navigator.onLine) {
    try {
      const stuPhoneOrId = (cleanStudent.studentPhone || cleanStudent.parentPhone || cleanStudent.id).trim();
      if (stuPhoneOrId.length >= 1) {
        const stuHash = await computeInviteHash(stuPhoneOrId, stuCode);
        const stuInvRef = doc(db, 'portalInvites', stuHash);
        const existingStuInv = !targetIsNew ? await getDoc(stuInvRef).catch(() => null) : null;
        if (targetIsNew || !existingStuInv?.exists()) {
          await setDoc(stuInvRef, {
            inviteHash: stuHash,
            role: 'student',
            studentId: cleanStudent.id,
            used: false,
            createdAt: new Date().toISOString(),
          });
        }
      }

      // Direct Code-Only invite hash so students can log in immediately using ONLY their STU-... code
      const codeOnlyHash = await computeInviteHash('CODE_ONLY', stuCode);
      const codeOnlyRef = doc(db, 'portalInvites', codeOnlyHash);
      const existingCodeOnlyInv = !targetIsNew ? await getDoc(codeOnlyRef).catch(() => null) : null;
      if (targetIsNew || !existingCodeOnlyInv?.exists()) {
        await setDoc(codeOnlyRef, {
          inviteHash: codeOnlyHash,
          role: 'student',
          studentId: cleanStudent.id,
          used: false,
          createdAt: new Date().toISOString(),
        });
      }

      if (cleanStudent.parentPhone && cleanStudent.parentPhone.trim().length >= 6) {
        const parHash = await computeInviteHash(cleanStudent.parentPhone, parCode);
        const parInvRef = doc(db, 'portalInvites', parHash);
        const existingParInv = !targetIsNew ? await getDoc(parInvRef).catch(() => null) : null;
        if (targetIsNew || !existingParInv?.exists()) {
          await setDoc(parInvRef, {
            inviteHash: parHash,
            role: 'parent',
            studentId: cleanStudent.id,
            parentPhone: cleanStudent.parentPhone,
            used: false,
            createdAt: new Date().toISOString(),
          });
        }
      }
    } catch (err) {
      console.warn('Portal invite update warning:', err);
    }
  }

  await syncStudentPortal(cleanStudent.id);
  await logAudit(
    targetIsNew ? 'إضافة طالب' : mergedWithExisting ? 'دمج سجل طالب قائم' : 'تعديل بيانات طالب',
    `${targetIsNew ? 'إضافة' : mergedWithExisting ? 'منع التكرار ودمج بيانات' : 'تعديل'} الطالب ${cleanStudent.fullName} (${cleanStudent.grade})`,
    'students',
    cleanStudent.id
  );
  return { ...res, student: cleanStudent, mergedWithExisting };
}

export async function ensureStudentDirectInviteLink(
  student: Student
): Promise<{ inviteHash: string; url: string; codeUrl: string; studentCode: string }> {
  const stuCode = student.studentCode || generateAccessCode('STU');
  const keyPhoneOrId = (student.studentPhone || student.parentPhone || student.id).trim();
  const inviteHash = await computeInviteHash(keyPhoneOrId, stuCode);
  const codeOnlyHash = await computeInviteHash('CODE_ONLY', stuCode);
  const origin = getShareableAppOrigin();
  const url = `${origin}/?portal=${encodeURIComponent(inviteHash)}&role=student`;
  const codeUrl = `${origin}/?code=${encodeURIComponent(stuCode)}`;

  if (navigator.onLine) {
    const invRef = doc(db, 'portalInvites', inviteHash);
    const codeInvRef = doc(db, 'portalInvites', codeOnlyHash);
    try {
      const [snap, codeSnap] = await Promise.all([
        getDocFromServer(invRef).catch(() => null),
        getDocFromServer(codeInvRef).catch(() => null),
      ]);
      if (!snap?.exists()) {
        await setDoc(invRef, {
          inviteHash,
          role: 'student',
          studentId: student.id,
          used: false,
          createdAt: new Date().toISOString(),
        });
      }
      if (!codeSnap?.exists()) {
        await setDoc(codeInvRef, {
          inviteHash: codeOnlyHash,
          role: 'student',
          studentId: student.id,
          used: false,
          createdAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `portalInvites/${inviteHash}`);
    }
  }

  return { inviteHash, url, codeUrl, studentCode: stuCode };
}

export async function claimStudentByCodeOnly(
  rawCode: string,
  targetUid: string
): Promise<{ ok: boolean; reason?: 'not_found' | 'used'; role?: 'student' | 'parent'; studentId?: string }> {
  const cleanCode = rawCode.trim().toUpperCase();
  const codeHash = await computeInviteHash('CODE_ONLY', cleanCode);
  const invRef = doc(db, 'portalInvites', codeHash);
  const invSnap = await getDoc(invRef);
  if (!invSnap.exists()) {
    return { ok: false, reason: 'not_found' };
  }
  const invite = invSnap.data() as {
    inviteHash: string;
    role: 'student' | 'parent';
    studentId: string;
    parentPhone?: string;
    used: boolean;
  };
  if (invite.used) {
    return { ok: false, reason: 'used' };
  }
  const batch = writeBatch(db);
  batch.update(invRef, {
    used: true,
    claimedByUid: targetUid,
  });
  batch.set(doc(db, 'userLinks', targetUid), {
    uid: targetUid,
    role: invite.role,
    studentId: invite.studentId,
    studentIds: [invite.studentId],
    parentPhone: invite.parentPhone || '',
    inviteHash: codeHash,
    createdAt: new Date().toISOString(),
  });
  await batch.commit();
  return { ok: true, role: invite.role, studentId: invite.studentId };
}

export async function archiveOrDeleteStudent(student: Student, mode: 'archive' | 'delete') {
  if (mode === 'archive') {
    assertOwnerAccess('أرشفة الطالب');
    const updated = { ...student, isArchived: true, updatedAt: new Date().toISOString() };
    await persistDoc('students', student.id, updated as unknown as Record<string, unknown>, `أرشفة الطالب: ${student.fullName}`);
    await logAudit('أرشفة طالب', `تم نقل الطالب ${student.fullName} إلى الأرشيف`, 'students', student.id);
    return;
  }

  assertOwnerAccess('حذف الطالب نهائياً');

  await snapshotToRecycleBin({
    entityType: 'student',
    entityId: student.id,
    title: student.fullName,
    subtitle: `${student.stage || ''} — ${student.grade || ''}`.trim(),
    sourceCollection: 'students',
    payload: student as unknown as Record<string, unknown>,
  }).catch(() => {});

  await logSecurityAlert({
    category: 'bulk_delete',
    severity: 'high',
    title: `حذف طالب نهائياً: ${student.fullName}`,
    details: `تم نقل نسخة احتياطية لسجل الطالب "${student.fullName}" إلى سلة المحذوفات السحابية قبل الحذف النهائي.`,
    targetId: student.id,
  }).catch(() => {});

  await removeOfflineSnapshotRecord('students', student.id);

  if (!navigator.onLine) {
    enqueuePendingSync({
      collection: 'students',
      docId: student.id,
      action: 'delete',
      label: `حذف طالب: ${student.fullName}`,
    });
    await logAudit('حذف طالب نهائياً (محلياً)', `تم حذف الطالب ${student.fullName} محلياً وجدولة الحذف السحابي`, 'students', student.id);
    return;
  }

  const refsToDelete = [
    doc(db, 'students', student.id),
    doc(db, 'studentPortals', student.id),
    doc(db, 'studentAchievements', student.id),
  ];

  const linkedCols = [
    'attendanceRecords',
    'evaluations',
    'payments',
    'remedialAssignments',
    'examAttempts',
    'homeworkSubmissions',
    'pointRewards',
    'portalInvites',
    'userLinks',
  ];
  for (const col of linkedCols) {
    try {
      const snap = await getDocs(query(collection(db, col), where('studentId', '==', student.id)));
      snap.docs.forEach((d) => refsToDelete.push(d.ref));
    } catch (err) {
      console.warn(`Cleanup query warning for ${col}:`, err);
    }
  }

  // Commit in chunks of 400 so we stay safely under Firestore's 500-op batch limit
  for (let i = 0; i < refsToDelete.length; i += 400) {
    const chunk = refsToDelete.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
  await logAudit('حذف طالب نهائياً', `تم حذف الطالب ${student.fullName} وجميع سجلاته المرتبطة`, 'students', student.id);
}

export async function deduplicateExistingStudents(
  students: Student[]
): Promise<{ mergedGroups: number; removedCount: number; mergedNames: string[] }> {
  assertOwnerAccess('دمج السجلات المكررة للطلاب');
  const duplicateGroups = findDuplicateStudentGroups(students);
  if (duplicateGroups.length === 0) {
    return { mergedGroups: 0, removedCount: 0, mergedNames: [] };
  }

  const now = new Date().toISOString();
  const removedIds: string[] = [];
  const mergedNames: string[] = [];
  const repointMap = new Map<string, string>();
  const mergedPrimaries: Student[] = [];

  for (const grp of duplicateGroups) {
    const { primary, duplicates } = grp;
    mergedNames.push(primary.fullName);
    const allInCluster = [primary, ...duplicates];
    const mergedSubjects = Array.from(
      new Set(allInCluster.flatMap((s) => s.subjects || []).filter(Boolean))
    );
    const mergedGroupIds = Array.from(
      new Set(allInCluster.flatMap((s) => s.groupIds || []).filter(Boolean))
    );
    const mergedNotes = allInCluster
      .map((s) => s.notes?.trim())
      .filter((n): n is string => Boolean(n))
      .filter((n, i, arr) => arr.indexOf(n) === i)
      .join(' | ');

    const bestStudentPhone = allInCluster.find((s) => s.studentPhone?.trim())?.studentPhone?.trim() || '';
    const bestParentPhone = allInCluster.find((s) => s.parentPhone?.trim())?.parentPhone?.trim() || '';
    const bestParentName =
      allInCluster.find((s) => s.parentName?.trim() && s.parentName.trim() !== 'ولي الأمر')?.parentName?.trim() ||
      primary.parentName ||
      'ولي الأمر';

    const mergedPrimary: Student = stripUndefinedFields({
      ...primary,
      studentPhone: bestStudentPhone,
      parentName: bestParentName,
      parentPhone: bestParentPhone,
      subjects: mergedSubjects.length > 0 ? mergedSubjects : primary.subjects,
      groupIds: mergedGroupIds,
      monthlyFee: Math.max(...allInCluster.map((s) => Number(s.monthlyFee) || 0)),
      notes: mergedNotes,
      followUpPlan: allInCluster.find((s) => s.followUpPlan?.trim())?.followUpPlan || primary.followUpPlan,
      isArchived: allInCluster.every((s) => s.isArchived),
      studentCode: primary.studentCode || generateAccessCode('STU'),
      parentCode: primary.parentCode || generateAccessCode('PAR'),
      updatedAt: now,
    });
    mergedPrimaries.push(mergedPrimary);

    for (const dup of duplicates) {
      removedIds.push(dup.id);
      repointMap.set(dup.id, primary.id);
    }
  }

  for (const primary of mergedPrimaries) {
    await persistDoc(
      'students',
      primary.id,
      primary as unknown as Record<string, unknown>,
      `دمج السجل الوحيد للطالب: ${primary.fullName}`
    );
  }

  const removedSet = new Set(removedIds);
  const idbStudents = await loadIdbSnapshot<Student[]>('students').catch(() => null);
  if (idbStudents?.data) {
    const cleaned = idbStudents.data
      .filter((s) => !removedSet.has(s.id))
      .map((s) => mergedPrimaries.find((m) => m.id === s.id) || s);
    await saveIdbSnapshot('students', cleaned);
  }

  for (const col of ['attendanceRecords', 'evaluations', 'payments', 'remedialAssignments', 'examAttempts', 'homeworkSubmissions']) {
    const snap = await loadIdbSnapshot<Array<Record<string, unknown>>>(col).catch(() => null);
    if (snap?.data) {
      let dirty = false;
      const next = snap.data.map((row) => {
        const sid = typeof row.studentId === 'string' ? row.studentId : '';
        const newSid = repointMap.get(sid);
        if (newSid) {
          dirty = true;
          return { ...row, studentId: newSid };
        }
        return row;
      });
      if (dirty) {
        await saveIdbSnapshot(col, next);
      }
    }
  }

  if (navigator.onLine) {
    for (const dupId of removedIds) {
      const targetPrimaryId = repointMap.get(dupId)!;
      const primaryStu = mergedPrimaries.find((m) => m.id === targetPrimaryId);
      for (const col of [
        'attendanceRecords',
        'evaluations',
        'payments',
        'remedialAssignments',
        'examAttempts',
        'homeworkSubmissions',
        'pointRewards',
        'portalInvites',
      ]) {
        try {
          const snap = await getDocs(query(collection(db, col), where('studentId', '==', dupId)));
          if (!snap.empty) {
            const batch = writeBatch(db);
            snap.docs.forEach((d) => {
              batch.update(d.ref, {
                studentId: targetPrimaryId,
                ...(primaryStu && 'studentName' in d.data() ? { studentName: primaryStu.fullName } : {}),
              });
            });
            await batch.commit();
          }
        } catch {
          // ignore best-effort repoint
        }
      }
      try {
        const ulSnap = await getDocs(query(collection(db, 'userLinks'), where('studentId', '==', dupId)));
        for (const d of ulSnap.docs) {
          const prevIds = Array.isArray(d.data().studentIds) ? (d.data().studentIds as string[]) : [];
          const nextIds = Array.from(new Set([targetPrimaryId, ...prevIds.filter((x) => x !== dupId)]));
          await updateDoc(d.ref, { studentId: targetPrimaryId, studentIds: nextIds });
        }
      } catch {
        // ignore
      }
      try {
        const b = writeBatch(db);
        b.delete(doc(db, 'students', dupId));
        b.delete(doc(db, 'studentPortals', dupId));
        b.delete(doc(db, 'studentAchievements', dupId));
        await b.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `students/${dupId}`);
      }
    }
  }

  for (const primary of mergedPrimaries) {
    await syncStudentPortal(primary.id);
  }

  await logAudit(
    'دمج السجلات المكررة',
    `تم دمج ${duplicateGroups.length} حالة تكرار وحذف ${removedIds.length} سجل مكرر لإبقاء سجل واحد لكل طالب`,
    'students',
    mergedPrimaries.map((m) => m.id).join(',')
  );

  await logSecurityAlert({
    category: 'student_merge',
    severity: 'medium',
    title: `دمج ${duplicateGroups.length} مجموعة طلاب مكررة`,
    details: `تم توحيد السجلات المكررة للطلاب (${mergedNames.slice(0, 5).join('، ')}) وإزالة ${removedIds.length} سجل مكرر.`,
    targetId: mergedPrimaries.map((m) => m.id).join(','),
  }).catch(() => {});

  return {
    mergedGroups: duplicateGroups.length,
    removedCount: removedIds.length,
    mergedNames,
  };
}

export async function changeStudentTrackAsOwner(params: {
  student: Student;
  nextStage: string;
  nextGrade: string;
  nextSystem: string;
  nextSubjects: string[];
  groups: Group[];
  defaultMonthlyFee?: number;
  diplomaDepartmentName?: string;
  reasonNote?: string;
}): Promise<{ student: Student; createdGroups: Group[]; allGroups: Group[] }> {
  assertOwnerAccess('تغيير مسار الطالب');
  const cleanSubjects = Array.from(new Set(params.nextSubjects.filter(Boolean)));
  if (cleanSubjects.length === 0) {
    throw new Error('يرجى اختيار مادة واحدة على الأقل للمسار الجديد.');
  }

  const { matchedGroups, createdGroups, allGroups } = await findOrCreateSubjectGroups({
    groups: params.groups,
    stage: params.nextStage,
    grade: params.nextGrade,
    system: params.nextSystem,
    subjects: cleanSubjects,
    defaultMonthlyFee: params.defaultMonthlyFee ?? params.student.monthlyFee ?? 250,
    persistMissing: true,
  });

  const nextGroupIds = Array.from(new Set(matchedGroups.map((g) => g.id)));
  const computedFee =
    matchedGroups.length > 0
      ? matchedGroups.reduce((sum, g) => sum + (Number(g.monthlyFee) || 0), 0)
      : Number(params.student.monthlyFee) || 250;

  const trackNoteParts = [
    params.student.notes?.trim() || '',
    params.diplomaDepartmentName ? `شعبة الدبلومة: ${params.diplomaDepartmentName}` : '',
    params.reasonNote?.trim() || '',
  ].filter(Boolean);

  const updatedStudent: Student = stripUndefinedFields({
    ...params.student,
    stage: params.nextStage.trim(),
    grade: params.nextGrade.trim(),
    system: params.nextSystem.trim(),
    subjects: cleanSubjects,
    groupIds: nextGroupIds.length > 0 ? nextGroupIds : params.student.groupIds,
    monthlyFee: computedFee,
    notes: trackNoteParts.filter((v, i, arr) => arr.indexOf(v) === i).join(' | '),
    updatedAt: new Date().toISOString(),
  });

  await saveStudentWithInvites(updatedStudent, false);
  await logAudit(
    'تغيير مسار طالب',
    `تغيير مسار الطالب ${updatedStudent.fullName} من (${params.student.stage} - ${params.student.grade}) إلى (${updatedStudent.stage} - ${updatedStudent.grade})`,
    'students',
    updatedStudent.id
  );

  return { student: updatedStudent, createdGroups, allGroups };
}

export async function addPrivateNote(studentId: string, content: string, category: string) {
  const id = makeId('note');
  const note: PrivateNote = {
    id,
    studentId,
    content: content.trim(),
    category: category || 'متابعة داخلية',
    createdAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'students', studentId, 'privateNotes', id), note);
  return note;
}

export async function getStudentPrivateNotes(studentId: string): Promise<PrivateNote[]> {
  const snap = await getDocs(
    query(collection(db, 'students', studentId, 'privateNotes'), orderBy('createdAt', 'desc'))
  );
  return snap.docs.map((d) => d.data() as PrivateNote);
}

function computeMasteryBuckets(
  attempts: ExamAttempt[],
  field: 'lesson' | 'skill'
): MasterySummaryItem[] {
  const map = new Map<string, { correct: number; total: number }>();
  for (const att of attempts) {
    for (const q of att.questionBreakdown || []) {
      const label = (field === 'lesson' ? q.lesson : q.skill)?.trim();
      if (!label || q.isCorrect === null) continue;
      const cur = map.get(label) || { correct: 0, total: 0 };
      cur.total += 1;
      if (q.isCorrect) cur.correct += 1;
      map.set(label, cur);
    }
  }
  return Array.from(map.entries())
    .map(([name, val]) => ({
      name,
      correct: val.correct,
      total: val.total,
      pct: val.total > 0 ? Math.round((val.correct / val.total) * 100) : 0,
    }))
    .sort((a, b) => a.pct - b.pct);
}

export async function syncStudentPortal(studentId: string) {
  if (!navigator.onLine) return;
  try {
    const stuSnap = await getDoc(doc(db, 'students', studentId));
    if (!stuSnap.exists()) return;
    const stu = stuSnap.data() as Student;

    const [attSnap, evalSnap, paySnap, attemptSnap] = await Promise.all([
      getDocs(query(collection(db, 'attendanceRecords'), where('studentId', '==', studentId))),
      getDocs(query(collection(db, 'evaluations'), where('studentId', '==', studentId))),
      getDocs(query(collection(db, 'payments'), where('studentId', '==', studentId))),
      getDocs(query(collection(db, 'examAttempts'), where('studentId', '==', studentId))),
    ]);

    const attendanceSummary = attSnap.docs
      .map((d) => d.data() as AttendanceRecord)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60);

    const evaluationsSummary = evalSnap.docs
      .map((d) => {
        const ev = d.data() as Evaluation;
        return {
          id: ev.id,
          studentId: ev.studentId,
          studentName: ev.studentName,
          date: ev.date,
          level: ev.level,
          participation: ev.participation,
          recitationLevel: ev.recitationLevel,
          homeworkPerformance: ev.homeworkPerformance,
          quizScore: ev.quizScore,
          strengths: ev.strengths,
          parentVisibleNote: ev.parentVisibleNote || '',
          createdAt: ev.createdAt,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 30);

    const paymentsSummary = paySnap.docs
      .map((d) => d.data() as Payment)
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));

    const totalPaid = paymentsSummary.reduce((acc, p) => acc + (Number(p.paidAmount) || 0), 0);

    const allAttempts = attemptSnap.docs.map((d) => d.data() as ExamAttempt);
    const examResultsSummary = allAttempts
      .filter((a) => a.status !== 'in_progress')
      .map((a) => ({
        examId: a.examId,
        examTitle: a.examTitle || 'امتحان إلكتروني',
        totalScore: a.totalScore ?? a.objectiveScore ?? 0,
        maxScore: a.maxScore || 0,
        submittedAt: a.submittedAt || a.startedAt,
        status: a.status,
        teacherFeedback: a.teacherFeedback || '',
      }))
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

    const lessonMastery = computeMasteryBuckets(allAttempts, 'lesson');
    const skillMastery = computeMasteryBuckets(allAttempts, 'skill');
    const latestParentNote = evaluationsSummary.find((e) => e.parentVisibleNote)?.parentVisibleNote || '';

    const portalDoc: StudentPortalSnapshot = {
      studentId: stu.id,
      fullName: stu.fullName,
      stage: stu.stage,
      grade: stu.grade,
      system: stu.system,
      subjects: stu.subjects,
      groupIds: stu.groupIds,
      monthlyFee: Number(stu.monthlyFee) || 0,
      totalPaid,
      attendanceSummary,
      evaluationsSummary,
      paymentsSummary,
      examResultsSummary,
      lessonMastery,
      skillMastery,
      followUpPlan: stu.followUpPlan || '',
      teacherFeedback: latestParentNote,
      updatedAt: new Date().toISOString(),
    };

    await setDoc(doc(db, 'studentPortals', studentId), portalDoc);
  } catch (err) {
    console.warn('syncStudentPortal warning:', err);
  }
}

export async function saveScheduleSlot(slot: ScheduleSlot) {
  const res = await persistDoc('scheduleSlots', slot.id, slot as unknown as Record<string, unknown>, `حصة ${slot.groupName}`);
  await logAudit('تحديث الجدول', `تم حفظ موعد حصة ${slot.groupName} يوم ${slot.dayOfWeek}`, 'scheduleSlots', slot.id);
  return res;
}

export async function deleteScheduleSlot(slotId: string) {
  const res = await removeDoc('scheduleSlots', slotId, 'حذف حصة من الجدول');
  await logAudit('حذف حصة', 'تم حذف حصة من الجدول الأسبوعي', 'scheduleSlots', slotId);
  return res;
}

export async function saveAttendanceBatch(records: AttendanceRecord[]) {
  const affectedStudents = new Set<string>();
  for (const r of records) {
    await persistDoc('attendanceRecords', r.id, r as unknown as Record<string, unknown>, `حضور ${r.studentName || r.studentId}`);
    affectedStudents.add(r.studentId);
  }
  for (const sid of affectedStudents) {
    await syncStudentPortal(sid);
  }
  await logAudit('تسجيل حضور', `تم تسجيل حضور ${records.length} طالب`, 'attendanceRecords', records[0]?.groupId);
}

export async function saveEvaluation(ev: Evaluation) {
  const res = await persistDoc('evaluations', ev.id, ev as unknown as Record<string, unknown>, `تقييم ${ev.studentName || ev.studentId}`);
  await syncStudentPortal(ev.studentId);
  await logAudit('إضافة تقييم', `تم تقييم الطالب ${ev.studentName || ev.studentId} (${ev.level})`, 'evaluations', ev.id);
  return res;
}

export async function savePayment(payment: Payment) {
  const res = await persistDoc('payments', payment.id, payment as unknown as Record<string, unknown>, `دفعة ${payment.studentName || payment.studentId}`);
  await syncStudentPortal(payment.studentId);
  await logAudit(
    'تسجيل دفعة مالية',
    `تم تسجيل مبلغ ${payment.paidAmount} ج.م للطالب ${payment.studentName || payment.studentId}`,
    'payments',
    payment.id
  );
  return res;
}

export async function deletePaymentById(payment: Payment) {
  const res = await removeDoc('payments', payment.id, 'حذف دفعة مالية');
  await syncStudentPortal(payment.studentId);
  await logAudit('حذف دفعة مالية', `تم حذف سجل دفع بقيمة ${payment.paidAmount} ج.م`, 'payments', payment.id);
  return res;
}

export async function saveLibraryItem(item: LibraryItem) {
  const res = await persistDoc('libraryItems', item.id, item as unknown as Record<string, unknown>, `مكتبة: ${item.title}`);
  await logAudit('حفظ مصدر تعليمي', `تم حفظ "${item.title}" في المكتبة التعليمية`, 'libraryItems', item.id);
  return res;
}

export async function deleteLibraryItemById(itemId: string, title: string) {
  try {
    const snap = await getDoc(doc(db, 'libraryItems', itemId));
    const payload = snap.exists() ? (snap.data() as Record<string, unknown>) : { id: itemId, title };
    await snapshotToRecycleBin({
      entityType: 'library_item',
      entityId: itemId,
      title,
      subtitle: 'محتوى المكتبة',
      sourceCollection: 'libraryItems',
      payload,
    });
  } catch {
    // ignore recycle snapshot warning
  }
  const res = await removeDoc('libraryItems', itemId, `حذف مصدر: ${title}`);
  await logAudit('حذف مصدر تعليمي', `تم حذف "${title}" من المكتبة`, 'libraryItems', itemId);
  return res;
}

export async function saveQuestionBankItem(item: QuestionBankItem) {
  const enriched: QuestionBankItem = {
    usageCount: 0,
    usedInExamIds: [],
    isStarred: false,
    isApproved: true,
    clarityFlag: 'clear',
    attemptCount: 0,
    correctCount: 0,
    ...item,
  };
  return persistDoc('questionBank', enriched.id, enriched as unknown as Record<string, unknown>, 'حفظ سؤال في البنك');
}

export async function deleteQuestionBankItemById(id: string) {
  return removeDoc('questionBank', id, 'حذف سؤال من البنك');
}

export async function markBankQuestionsUsed(examId: string, questionIds: string[]) {
  if (!navigator.onLine || questionIds.length === 0) return;
  const now = new Date().toISOString();
  for (const qId of questionIds) {
    try {
      const ref = doc(db, 'questionBank', qId);
      const snap = await getDoc(ref);
      if (!snap.exists()) continue;
      const item = snap.data() as QuestionBankItem;
      const usedIds = Array.from(new Set([...(item.usedInExamIds || []), examId]));
      await updateDoc(ref, {
        usageCount: (item.usageCount || 0) + 1,
        usedInExamIds: usedIds,
        lastUsedAt: now,
      });
    } catch {
      // Ignore non-bank inline questions
    }
  }
}

export async function saveExamWithSealedAnswerKey(
  exam: Exam,
  answerKeyItems: ExamAnswerKey['answers']
) {
  let sealedKey = exam.sealedKey || '';
  if (navigator.onLine) {
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/exams/seal-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ examId: exam.id, answers: answerKeyItems }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { sealedKey: string };
        sealedKey = data.sealedKey;
      }
    } catch (err) {
      console.warn('Seal key failed:', err);
    }
  }

  const studentSafeQuestions = exam.questions.map((q) => ({
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    options: q.options || [],
    points: q.points,
    difficulty: q.difficulty,
    skill: q.skill || 'الفهم والاستيعاب',
    unit: q.unit || exam.unit || '',
    lesson: q.lesson || exam.lesson || '',
  }));

  const prevVersions = exam.versions || [];
  const nextVersion = prevVersions.length + 1;

  const safeExam: Exam = {
    ...exam,
    questions: studentSafeQuestions,
    sealedKey,
    updatedAt: new Date().toISOString(),
    versions: [
      ...prevVersions.slice(-9),
      {
        versionNumber: nextVersion,
        editedAt: new Date().toISOString(),
        summary: nextVersion === 1 ? 'إنشاء أولي وحفظ بالمنصة' : `تحديث رقم ${nextVersion} (${exam.questions.length} سؤال)`,
        questionCount: exam.questions.length,
        totalMarks: exam.totalMarks,
      },
    ],
  };

  const answerKeyDoc: ExamAnswerKey = {
    examId: exam.id,
    answers: answerKeyItems,
    updatedAt: new Date().toISOString(),
  };

  await persistDoc('exams', exam.id, safeExam as unknown as Record<string, unknown>, `حفظ امتحان: ${exam.title}`);
  await persistDoc('examAnswerKeys', exam.id, answerKeyDoc as unknown as Record<string, unknown>, `نموذج إجابة: ${exam.title}`);
  await markBankQuestionsUsed(exam.id, exam.questions.map((q) => q.id));
  await logAudit('حفظ امتحان', `تم حفظ الامتحان "${exam.title}" (${exam.questions.length} سؤالاً)`, 'exams', exam.id);
  return safeExam;
}

export async function deleteExamById(examId: string, title: string) {
  try {
    const snap = await getDoc(doc(db, 'exams', examId));
    const payload = snap.exists() ? (snap.data() as Record<string, unknown>) : { id: examId, title };
    await snapshotToRecycleBin({
      entityType: 'exam',
      entityId: examId,
      title,
      subtitle: 'امتحان إلكتروني',
      sourceCollection: 'exams',
      payload,
    });
  } catch {
    // ignore recycle snapshot warning
  }
  await removeDoc('exams', examId, `حذف امتحان: ${title}`);
  await removeDoc('examAnswerKeys', examId, `حذف نموذج إجابة: ${title}`);
  await logAudit('حذف امتحان', `تم حذف الامتحان "${title}"`, 'exams', examId);
}

export async function saveExamTemplate(template: ExamTemplate) {
  const res = await persistDoc('examTemplates', template.id, template as unknown as Record<string, unknown>, `قالب امتحان: ${template.name}`);
  await logAudit('حفظ قالب امتحان', `تم حفظ قالب الامتحان "${template.name}"`, 'examTemplates', template.id);
  return res;
}

export async function deleteExamTemplateById(id: string) {
  return removeDoc('examTemplates', id, 'حذف قالب امتحان');
}

export async function updateExamAttemptGrade(
  attempt: ExamAttempt,
  essayScore: number,
  teacherFeedback?: string,
  aiEssayFeedback?: ExamAttempt['aiEssayFeedback']
) {
  const objScore = Number(attempt.objectiveScore) || 0;
  const totalScore = Number((objScore + essayScore).toFixed(2));
  const payload: Record<string, unknown> = {
    essayScore,
    totalScore,
    status: 'graded',
  };
  if (teacherFeedback !== undefined) payload.teacherFeedback = teacherFeedback;
  if (aiEssayFeedback !== undefined) payload.aiEssayFeedback = aiEssayFeedback;

  await updateDoc(doc(db, 'examAttempts', attempt.id), payload);

  // Update Question Bank quality/attempt telemetry if breakdown matches bank questions
  if (navigator.onLine && attempt.questionBreakdown && attempt.questionBreakdown.length > 0) {
    for (const item of attempt.questionBreakdown) {
      if (item.isCorrect === null) continue;
      try {
        const qbRef = doc(db, 'questionBank', item.questionId);
        const snap = await getDoc(qbRef);
        if (snap.exists()) {
          const qb = snap.data() as QuestionBankItem;
          const nextAtt = (qb.attemptCount || 0) + 1;
          const nextCorr = (qb.correctCount || 0) + (item.isCorrect ? 1 : 0);
          const passRate = nextCorr / nextAtt;
          await updateDoc(qbRef, {
            attemptCount: nextAtt,
            correctCount: nextCorr,
            clarityFlag: nextAtt >= 5 && passRate < 0.25 ? 'needs_review' : qb.clarityFlag || 'clear',
          });
        }
      } catch {
        // Non-bank question
      }
    }
  }

  await syncStudentPortal(attempt.studentId);
  await logAudit('رصد درجة امتحان', `تم رصد الدرجة النهائية ${totalScore} للطالب ${attempt.studentName}`, 'examAttempts', attempt.id);

  if (attempt.maxScore && attempt.maxScore > 0 && totalScore >= attempt.maxScore) {
    await grantExcellencePoints({
      studentId: attempt.studentId,
      studentName: attempt.studentName || 'طالب',
      points: 25,
      reason: 'full_exam_score',
      reasonLabel: `الدرجة الكاملة في امتحان "${attempt.examTitle || 'امتحان إلكتروني'}"`,
      sourceId: `exam_full_${attempt.id}`,
    }).catch((err) => console.warn('Full score reward warning:', err));
  }
}

export async function savePaperGradedAttempt(attempt: ExamAttempt) {
  const res = await persistDoc(
    'examAttempts',
    attempt.id,
    attempt as unknown as Record<string, unknown>,
    `تصحيح ورقة بالكاميرا: ${attempt.studentName || attempt.studentId}`
  );
  await syncStudentPortal(attempt.studentId);
  await logAudit(
    'رصد درجة ورقة بالكاميرا',
    `تم اعتماد درجة ${attempt.totalScore ?? 0}/${attempt.maxScore ?? 0} للطالب ${attempt.studentName || attempt.studentId}`,
    'examAttempts',
    attempt.id
  );
  return res;
}

export async function saveRemedialAssignment(assignment: RemedialAssignment) {
  const res = await persistDoc(
    'remedialAssignments',
    assignment.id,
    assignment as unknown as Record<string, unknown>,
    `تدريب علاجي: ${assignment.title}`
  );
  await logAudit(
    'إرسال تدريب علاجي',
    `تم إرسال تدريب علاجي "${assignment.title}" للطالب ${assignment.studentName || assignment.studentId}`,
    'remedialAssignments',
    assignment.id
  );
  return res;
}

export async function completeRemedialAssignment(
  assignment: RemedialAssignment,
  studentAnswers: Record<string, string>,
  postScorePct: number
) {
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'remedialAssignments', assignment.id), {
    status: 'completed',
    studentAnswers,
    postScorePct,
    completedAt: now,
  });
  await awardStudentProgress(assignment.studentId, {
    pointsDelta: postScorePct >= 70 ? 25 : 15,
    completedSessionIncrement: 1,
    badgeCandidate:
      postScorePct > assignment.preScorePct
        ? {
            id: 'bdg_closed_loop',
            title: 'بطل التحسن العلاجي',
            description: 'أتممت التدريب العلاجي ورفعت مستواك عن الاختبار السابق.',
            earnedAt: now,
            category: 'remedial',
          }
        : undefined,
  });
}

export async function saveAdaptivePracticeSession(session: AdaptivePracticeSession) {
  await setDoc(doc(db, 'practiceSessions', session.id), session);
  const now = new Date().toISOString();
  await awardStudentProgress(session.studentId, {
    pointsDelta: session.pointsEarned,
    completedSessionIncrement: 1,
    badgeCandidate:
      session.scorePct >= 85
        ? {
            id: `bdg_mastery_${normalizeArabicCompare(session.lesson || session.subject).slice(0, 18)}`,
            title: `إتقان ${session.lesson || session.subject}`,
            description: `حققت ${session.scorePct}% في تدريب ${session.lesson || session.subject}.`,
            earnedAt: now,
            category: 'mastery',
          }
        : undefined,
  });
}

export async function getOrInitStudentAchievements(studentId: string): Promise<StudentAchievementState> {
  const ref = doc(db, 'studentAchievements', studentId);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    return snap.data() as StudentAchievementState;
  }
  const initial: StudentAchievementState = {
    studentId,
    points: 0,
    weeklyGoalSessions: 5,
    weeklyCompletedSessions: 0,
    streakDays: 0,
    earnedBadges: [],
    certificates: [],
    savedLibraryIds: [],
    completedActivityIds: [],
    recentRewards: [],
    updatedAt: new Date().toISOString(),
  };
  await setDoc(ref, initial).catch(() => {});
  return initial;
}

export async function awardStudentProgress(
  studentId: string,
  opts: {
    pointsDelta?: number;
    completedSessionIncrement?: number;
    badgeCandidate?: EarnedBadge;
    toggleSavedLibraryId?: string;
    completedActivityId?: string;
    teacherRewardEntry?: StudentRewardSummaryItem;
  }
): Promise<StudentAchievementState> {
  const cur = await getOrInitStudentAchievements(studentId);
  const nextPoints = Math.max(0, (cur.points || 0) + (opts.pointsDelta || 0));
  const nextCompleted = (cur.weeklyCompletedSessions || 0) + (opts.completedSessionIncrement || 0);
  const badges = [...(cur.earnedBadges || [])];
  if (opts.badgeCandidate && !badges.some((b) => b.id === opts.badgeCandidate!.id)) {
    badges.push(opts.badgeCandidate);
  }

  let savedLib = [...(cur.savedLibraryIds || [])];
  if (opts.toggleSavedLibraryId) {
    if (savedLib.includes(opts.toggleSavedLibraryId)) {
      savedLib = savedLib.filter((id) => id !== opts.toggleSavedLibraryId);
    } else {
      savedLib.push(opts.toggleSavedLibraryId);
    }
  }

  const completedActs = [...(cur.completedActivityIds || [])];
  if (opts.completedActivityId && !completedActs.includes(opts.completedActivityId)) {
    completedActs.push(opts.completedActivityId);
  }

  // Automatic streak / consistency badge
  const now = new Date().toISOString();
  if (nextCompleted >= (cur.weeklyGoalSessions || 5) && !badges.some((b) => b.id === 'bdg_weekly_goal')) {
    badges.push({
      id: 'bdg_weekly_goal',
      title: 'إنجاز الهدف الأسبوعي',
      description: 'أكملت هدفك الأسبوعي من التدريبات والواجبات.',
      earnedAt: now,
      category: 'consistency',
    });
  }

  const certs = [...(cur.certificates || [])];
  if (nextPoints >= 100 && !certs.some((c) => c.id === 'cert_100')) {
    certs.push({
      id: 'cert_100',
      title: 'شهادة التفوق والمثابرة',
      reason: 'تجاوز حاجز 100 نقطة تميز في المنصة التعليمية',
      issuedAt: now,
    });
  }
  if (nextPoints >= 300 && !certs.some((c) => c.id === 'cert_300')) {
    certs.push({
      id: 'cert_300',
      title: 'وسام التميز الذهبي',
      reason: 'تجاوز حاجز 300 نقطة تميز والالتزام بالحضور والتفوق',
      issuedAt: now,
    });
  }

  let recentRewards = [...(cur.recentRewards || [])];
  if (opts.teacherRewardEntry) {
    recentRewards = [opts.teacherRewardEntry, ...recentRewards].slice(0, 20);
  }

  const updated: StudentAchievementState = {
    ...cur,
    points: nextPoints,
    weeklyCompletedSessions: nextCompleted,
    streakDays: opts.completedSessionIncrement ? (cur.streakDays || 0) + 1 : cur.streakDays || 0,
    earnedBadges: badges,
    certificates: certs,
    savedLibraryIds: savedLib,
    completedActivityIds: completedActs,
    recentRewards,
    updatedAt: now,
  };

  await setDoc(doc(db, 'studentAchievements', studentId), updated);
  return updated;
}

export async function grantExcellencePoints(params: {
  studentId: string;
  studentName: string;
  groupId?: string;
  groupName?: string;
  points: number;
  reason: PointRewardReason;
  reasonLabel: string;
  sourceId?: string;
  notes?: string;
}): Promise<{ reward: PointReward; duplicate: boolean }> {
  const cleanPoints = Math.max(1, Math.min(1000, Math.round(params.points)));
  if (params.sourceId) {
    const existingSnap = await getDocs(
      query(collection(db, 'pointRewards'), where('sourceId', '==', params.sourceId))
    );
    if (!existingSnap.empty) {
      return { reward: existingSnap.docs[0].data() as PointReward, duplicate: true };
    }
  }

  const now = new Date().toISOString();
  const id = makeId('pts');
  const reward: PointReward = {
    id,
    studentId: params.studentId,
    studentName: params.studentName,
    groupId: params.groupId || '',
    groupName: params.groupName || '',
    points: cleanPoints,
    reason: params.reason,
    reasonLabel: params.reasonLabel.trim(),
    ...(params.sourceId ? { sourceId: params.sourceId } : {}),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    createdAt: now,
  };

  await setDoc(doc(db, 'pointRewards', id), reward);

  let badgeCandidate: EarnedBadge | undefined;
  if (params.reason === 'full_exam_score') {
    badgeCandidate = {
      id: 'bdg_full_exam_100',
      title: 'وسام الدرجة الكاملة',
      description: 'حصل على الدرجة الكاملة (100%) في امتحان رسمي.',
      earnedAt: now,
      category: 'mastery',
    };
  } else if (params.reason === 'early_attendance') {
    badgeCandidate = {
      id: 'bdg_early_bird',
      title: 'نجم الانضباط والحضور المبكر',
      description: 'التزم بالحضور المبكر والانضباط داخل الحصة.',
      earnedAt: now,
      category: 'consistency',
    };
  }

  await awardStudentProgress(params.studentId, {
    pointsDelta: cleanPoints,
    badgeCandidate,
    teacherRewardEntry: {
      id,
      points: cleanPoints,
      reason: params.reason,
      reasonLabel: reward.reasonLabel,
      createdAt: now,
    },
  });

  await logAudit(
    'منح نقاط تميز',
    `تم منح +${cleanPoints} نقطة تميز للطالب ${params.studentName} (${reward.reasonLabel})`,
    'pointRewards',
    id
  );

  return { reward, duplicate: false };
}

export async function grantGroupExcellencePoints(params: {
  group: Group;
  studentsInGroup: Student[];
  points: number;
  reason: PointRewardReason;
  reasonLabel: string;
  notes?: string;
}): Promise<number> {
  let count = 0;
  for (const stu of params.studentsInGroup) {
    if (stu.isArchived) continue;
    await grantExcellencePoints({
      studentId: stu.id,
      studentName: stu.fullName,
      groupId: params.group.id,
      groupName: params.group.name,
      points: params.points,
      reason: params.reason,
      reasonLabel: params.reasonLabel,
      notes: params.notes,
    });
    count++;
  }
  return count;
}

export async function revokePointReward(reward: PointReward): Promise<void> {
  await deleteDoc(doc(db, 'pointRewards', reward.id));
  const cur = await getOrInitStudentAchievements(reward.studentId);
  const nextPoints = Math.max(0, (cur.points || 0) - (Number(reward.points) || 0));
  const nextRecent = (cur.recentRewards || []).filter((r) => r.id !== reward.id);
  await setDoc(doc(db, 'studentAchievements', reward.studentId), {
    ...cur,
    points: nextPoints,
    recentRewards: nextRecent,
    updatedAt: new Date().toISOString(),
  });
  await logAudit(
    'سحب نقاط تميز',
    `تم التراجع عن مكافأة (${reward.points} نقطة) للطالب ${reward.studentName}`,
    'pointRewards',
    reward.id
  );
}

export async function syncAllGroupLeaderboards(params: {
  groups: Group[];
  students: Student[];
  achievementsList: StudentAchievementState[];
  pointRewards: PointReward[];
}): Promise<GroupLeaderboardEntry[]> {
  const achMap = new Map<string, number>();
  for (const a of params.achievementsList) {
    achMap.set(a.studentId, Number(a.points) || 0);
  }

  const now = new Date().toISOString();
  const entries: GroupLeaderboardEntry[] = [];
  const batch = writeBatch(db);

  for (const g of params.groups) {
    if (g.status !== 'active') continue;
    const gStudents = params.students.filter((s) => !s.isArchived && s.groupIds.includes(g.id));
    const gIds = new Set(gStudents.map((s) => s.id));
    const totalPoints = gStudents.reduce((acc, s) => acc + (achMap.get(s.id) || 0), 0);
    const studentCount = gStudents.length;
    const averagePoints = studentCount > 0 ? Math.round(totalPoints / studentCount) : 0;

    const earlyAttendanceCount = params.pointRewards.filter(
      (r) => r.reason === 'early_attendance' && (r.groupId === g.id || gIds.has(r.studentId))
    ).length;
    const fullScoreCount = params.pointRewards.filter(
      (r) => r.reason === 'full_exam_score' && (r.groupId === g.id || gIds.has(r.studentId))
    ).length;

    const entry: GroupLeaderboardEntry = {
      groupId: g.id,
      groupName: g.name,
      stage: g.stage,
      grade: g.grade,
      subject: g.subject,
      color: g.color || '#0A192F',
      studentCount,
      totalPoints,
      averagePoints,
      earlyAttendanceCount,
      fullScoreCount,
      updatedAt: now,
    };
    entries.push(entry);
    batch.set(doc(db, 'groupLeaderboard', g.id), entry);
  }

  if (entries.length > 0 && navigator.onLine) {
    await batch.commit().catch((err) => console.warn('Leaderboard sync warning:', err));
  }
  return entries.sort((a, b) => b.averagePoints - a.averagePoints || b.totalPoints - a.totalPoints);
}

export async function saveInteractiveActivity(activity: InteractiveActivity) {
  return persistDoc(
    'interactiveActivities',
    activity.id,
    activity as unknown as Record<string, unknown>,
    `نشاط تفاعلي: ${activity.title}`
  );
}

export async function saveAnnouncement(ann: Announcement) {
  const res = await persistDoc('announcements', ann.id, ann as unknown as Record<string, unknown>, `إعلان: ${ann.title}`);
  await logAudit('نشر إعلان', `تم نشر إعلان "${ann.title}"`, 'announcements', ann.id);
  return res;
}

export async function deleteAnnouncementById(id: string) {
  let title = 'إعلان دراسي';
  try {
    const snap = await getDoc(doc(db, 'announcements', id));
    if (snap.exists()) {
      const payload = snap.data() as Record<string, unknown>;
      title = String(payload.title || title);
      await snapshotToRecycleBin({
        entityType: 'announcement',
        entityId: id,
        title,
        subtitle: String(payload.category || 'إعلان المنصة'),
        sourceCollection: 'announcements',
        payload,
      });
    }
  } catch {
    // ignore recycle snapshot warning
  }
  return removeDoc('announcements', id, `حذف إعلان: ${title}`);
}

async function syncAssistantDiplomaMemberRecord(
  assistant: {
    uid: string;
    email?: string;
    displayName: string;
    active: boolean;
  },
  allowDiploma: boolean
) {
  try {
    const memberRef = doc(db, 'diplomaMembers', assistant.uid);
    const existing = await getDoc(memberRef);
    const now = new Date().toISOString();
    if (allowDiploma && assistant.active) {
      if (existing.exists()) {
        await updateDoc(memberRef, { active: true, updatedAt: now });
      } else {
        await setDoc(memberRef, {
          uid: assistant.uid,
          displayName: assistant.displayName || 'مساعد إداري',
          email: (assistant.email || '').toLowerCase(),
          role: 'dept_admin',
          departmentId: 'dept_general',
          departmentName: 'المقررات المشتركة والتأسيس التربوي',
          adminPermissions: [],
          active: true,
          inviteId: 'center_assistant_grant',
          createdAt: now,
          updatedAt: now,
        });
      }
    } else if (existing.exists()) {
      await updateDoc(memberRef, { active: false, updatedAt: now });
    }
  } catch (err) {
    console.warn('syncAssistantDiplomaMemberRecord warning:', err);
  }
}

export async function addAssistantTeacher(assistant: AssistantTeacher) {
  const clean = stripUndefinedFields(assistant as unknown as Record<string, unknown>);
  await setDoc(doc(db, 'teachers', assistant.uid), clean);
  const perms = Array.isArray(assistant.permissions) ? assistant.permissions : [];
  if (assistant.allowDiplomaAccess || perms.includes('teacher_diploma')) {
    await syncAssistantDiplomaMemberRecord(assistant, true);
  }
  await logAudit('إضافة مساعد', `تم إضافة المساعد الإداري ${assistant.displayName}`, 'teachers', assistant.uid);
}

export async function toggleAssistantStatus(assistant: AssistantTeacher) {
  const nextActive = !assistant.active;
  await updateDoc(doc(db, 'teachers', assistant.uid), { active: nextActive });
  const perms = Array.isArray(assistant.permissions) ? assistant.permissions : [];
  if (assistant.allowDiplomaAccess || perms.includes('teacher_diploma')) {
    await syncAssistantDiplomaMemberRecord({ ...assistant, active: nextActive }, true);
  }
  await logAudit('تعديل صلاحية مساعد', `تغيير حالة ${assistant.displayName} إلى ${nextActive ? 'نشط' : 'موقوف'}`, 'teachers', assistant.uid);
}

export async function updateAssistantPermissions(assistant: AssistantTeacher, permissions: TeacherPermission[]) {
  const allowDip = permissions.includes('teacher_diploma');
  await updateDoc(doc(db, 'teachers', assistant.uid), {
    permissions,
    allowDiplomaAccess: allowDip,
  });
  await syncAssistantDiplomaMemberRecord(assistant, allowDip);
  await logAudit('تحديث صلاحيات مساعد', `تحديث صلاحيات ${assistant.displayName}`, 'teachers', assistant.uid);
  await logSecurityAlert({
    category: 'permission_change',
    severity: 'high',
    title: `تعديل صلاحيات المساعد: ${assistant.displayName}`,
    details: `الصلاحيات الجديدة (${permissions.length}): ${permissions.join('، ')}`,
    targetId: assistant.uid,
  }).catch(() => {});
}

export async function updateAssistantScope(
  assistant: AssistantTeacher,
  updates: {
    permissions?: TeacherPermission[];
    scopedStages?: string[];
    scopedDivisionIds?: string[];
    scopedSubjects?: string[];
    allowDiplomaAccess?: boolean;
  }
) {
  const payload = stripUndefinedFields({
    ...(updates.permissions !== undefined ? { permissions: updates.permissions } : {}),
    ...(updates.scopedStages !== undefined ? { scopedStages: updates.scopedStages } : {}),
    ...(updates.scopedDivisionIds !== undefined ? { scopedDivisionIds: updates.scopedDivisionIds } : {}),
    ...(updates.scopedSubjects !== undefined ? { scopedSubjects: updates.scopedSubjects } : {}),
    ...(updates.allowDiplomaAccess !== undefined ? { allowDiplomaAccess: updates.allowDiplomaAccess } : {}),
  });
  await updateDoc(doc(db, 'teachers', assistant.uid), payload);
  await logAudit('تحديث نطاق مساعد', `تحديث نطاق وصلاحيات ${assistant.displayName}`, 'teachers', assistant.uid);
  await logSecurityAlert({
    category: 'permission_change',
    severity: 'medium',
    title: `تحديث نطاق المساعد: ${assistant.displayName}`,
    details: `المراحل: ${(updates.scopedStages || []).join('، ') || 'الكل'} | الشعب: ${(updates.scopedDivisionIds || []).length || 0}`,
    targetId: assistant.uid,
  }).catch(() => {});
}

export interface ConsecutiveAbsenceAlertResult {
  triggeredCount: number;
  alerts: Array<{
    student: Student;
    groupName: string;
    dates: string[];
    scheduleSummary: string;
    announcementId: string;
  }>;
}

export function getStudentConsecutiveAbsences(
  studentId: string,
  groupId: string,
  allAttendance: AttendanceRecord[]
): AttendanceRecord[] {
  const sorted = allAttendance
    .filter((a) => a.studentId === studentId && a.groupId === groupId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const streak: AttendanceRecord[] = [];
  for (const rec of sorted) {
    if (rec.status === 'absent') {
      streak.push(rec);
    } else {
      break;
    }
  }
  return streak;
}

export async function checkAndDispatchConsecutiveAbsenceAlerts(params: {
  savedRecords: AttendanceRecord[];
  allAttendance: AttendanceRecord[];
  students: Student[];
  groups: Group[];
  schedule: ScheduleSlot[];
  existingAnnouncements: Announcement[];
}): Promise<ConsecutiveAbsenceAlertResult> {
  const { savedRecords, allAttendance, students, groups, schedule, existingAnnouncements } = params;
  const mergedMap = new Map<string, AttendanceRecord>();
  for (const r of allAttendance) mergedMap.set(r.id, r);
  for (const r of savedRecords) mergedMap.set(r.id, r);
  const merged = Array.from(mergedMap.values());

  const existingKeys = new Set(existingAnnouncements.map((a) => a.autoEventKey).filter(Boolean));
  const alerts: ConsecutiveAbsenceAlertResult['alerts'] = [];

  for (const rec of savedRecords) {
    if (rec.status !== 'absent') continue;
    const streak = getStudentConsecutiveAbsences(rec.studentId, rec.groupId, merged);
    if (streak.length < 2) continue;

    const student = students.find((s) => s.id === rec.studentId);
    if (!student) continue;

    const latestDate = streak[0].date;
    const eventKey = `abs2_${student.id}_${rec.groupId}_${latestDate}`;
    if (existingKeys.has(eventKey)) continue;

    const group = groups.find((g) => g.id === rec.groupId);
    const groupSlots = schedule
      .filter((s) => s.groupId === rec.groupId)
      .map((s) => `${s.dayOfWeek} (${s.startTime} - ${s.endTime})`)
      .join(' ، ');
    const dates = streak.slice(0, 3).map((s) => s.date);
    const scheduleSummary = groupSlots || group?.scheduleSummary || 'حسب الجدول الأسبوعي المعتمد';

    const annId = makeId('ann_abs');
    const ann: Announcement = {
      id: annId,
      title: `تنبيه غياب متكرر (${streak.length} حصص متتالية): ${student.fullName}`,
      body: `ولي أمر الطالب/ة ${student.fullName} المحترم، نود إحاطتكم بتغيب الطالب/ة عن ${streak.length} حصص متتالية في مجموعة "${
        group?.name || rec.groupId
      }" (بتواريخ: ${dates.join('، ')}). مواعيد المجموعة بالجدول: ${scheduleSummary}. يرجى المتابعة والتواصل مع الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 لضمان الانتظام الدراسي.`,
      category: 'التنبيهات',
      targetType: 'student',
      targetValue: student.id,
      pinned: true,
      publishDate: latestDate,
      autoEventKey: eventKey,
      createdAt: new Date().toISOString(),
    };

    await saveAnnouncement(ann);
    existingKeys.add(eventKey);
    alerts.push({
      student,
      groupName: group?.name || rec.groupId,
      dates,
      scheduleSummary,
      announcementId: annId,
    });
  }

  return { triggeredCount: alerts.length, alerts };
}

export async function saveExpense(expense: PlatformExpense) {
  const res = await persistDoc('expenses', expense.id, expense as unknown as Record<string, unknown>, `مصروف: ${expense.title}`);
  await logAudit('تسجيل مصروف', `تم تسجيل مصروف ${expense.title} بقيمة ${expense.amount} ج.م`, 'expenses', expense.id);
  return res;
}

export async function deleteExpenseById(id: string) {
  return removeDoc('expenses', id, 'حذف مصروف');
}

export async function saveHomeworkSubmission(sub: HomeworkSubmission) {
  await setDoc(doc(db, 'homeworkSubmissions', sub.id), sub);
}

export async function reviewHomeworkSubmission(
  sub: HomeworkSubmission,
  patch: {
    score: number;
    maxScore: number;
    teacherFeedback: string;
    aiFeedback?: string;
    aiRecognizedText?: string;
    aiStrengths?: string[];
    aiImprovements?: string[];
  }
) {
  const reviewed: HomeworkSubmission = {
    ...sub,
    ...patch,
    status: 'reviewed',
    reviewedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'homeworkSubmissions', sub.id), stripUndefinedFields(reviewed));
  if (patch.maxScore > 0 && patch.score >= patch.maxScore) {
    await grantExcellencePoints({
      studentId: sub.studentId,
      studentName: sub.studentName,
      points: 15,
      reason: 'homework_excellence',
      reasonLabel: `الدرجة الكاملة في واجب "${sub.title}"`,
      sourceId: `hw_full_${sub.id}`,
    }).catch((err) => console.warn('Homework full score reward warning:', err));
  } else {
    await awardStudentProgress(sub.studentId, {
      pointsDelta: Math.max(5, Math.round((patch.score / Math.max(1, patch.maxScore)) * 15)),
      completedSessionIncrement: 1,
    });
  }
  await logAudit('تصحيح واجب بالصورة', `تم اعتماد واجب ${sub.studentName} (${patch.score}/${patch.maxScore})`, 'homeworkSubmissions', sub.id);
}

export async function saveJoinRequest(req: JoinRequest) {
  await setDoc(doc(db, 'joinRequests', req.id), stripUndefinedFields(req));
}

export async function fetchUserJoinRequests(uid: string): Promise<JoinRequest[]> {
  if (!uid) return [];
  try {
    const snap = await getDocs(query(collection(db, 'joinRequests'), where('uid', '==', uid)));
    return snap.docs
      .map((d) => d.data() as JoinRequest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function updateJoinRequestStatus(req: JoinRequest, status: 'approved' | 'rejected') {
  await updateDoc(doc(db, 'joinRequests', req.id), { status });
  await logAudit('مراجعة طلب انضمام', `${status === 'approved' ? 'قبول' : 'رفض'} طلب انضمام ${req.studentName}`, 'joinRequests', req.id);
}

export function getStudentReferralCode(student: Pick<Student, 'id' | 'studentCode'>): string {
  const base = (student.studentCode || student.id.slice(-6) || 'STD').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return base.startsWith('REF-') ? base : `REF-${base}`;
}

export async function approveJoinRequestAutomatically(params: {
  req: JoinRequest;
  matchedGroupIds: string[];
  monthlyFee: number;
}): Promise<{
  student: Student;
  studentCode: string;
  directCodeUrl: string;
  directPortalUrl: string;
  mergedWithExisting: boolean;
  referralRewardedStudentName?: string;
}> {
  const { req, matchedGroupIds, monthlyFee } = params;
  const reqSubjects = req.subjects && req.subjects.length > 0 ? req.subjects : [req.subject];
  const nowIso = new Date().toISOString();
  const baseNotes =
    req.notes || (req.diplomaDepartmentName ? `شعبة: ${req.diplomaDepartmentName}` : 'تم القبول من طلبات الانضمام');
  const referralTag = req.referredByCode?.trim() ? ` · كود دعوة: ${req.referredByCode.trim().toUpperCase()}` : '';
  const newStu: Student = {
    id: makeId('stu'),
    fullName: req.studentName,
    studentPhone: req.studentPhone || '',
    parentName: req.parentName,
    parentPhone: req.parentPhone,
    stage: req.stage,
    grade: req.grade,
    system: req.system,
    subjects: reqSubjects,
    groupIds: matchedGroupIds,
    monthlyFee,
    enrolledAt: nowIso.slice(0, 10),
    notes: `${baseNotes}${referralTag}`.trim(),
    isArchived: false,
    createdAt: nowIso,
  };

  const saved = await saveStudentWithInvites(newStu, true);
  await updateJoinRequestStatus(req, 'approved');

  // Auto-resolve any duplicate pending joinRequests for the same student so they never create a second student record
  if (navigator.onLine) {
    try {
      const pendingSnap = await getDocs(
        query(collection(db, 'joinRequests'), where('status', '==', 'pending'))
      );
      for (const d of pendingSnap.docs) {
        if (d.id === req.id) continue;
        const other = d.data() as JoinRequest;
        const sameUid = Boolean(req.uid && other.uid && req.uid === other.uid);
        const sameStu = isSameStudentRecord(
          {
            fullName: req.studentName,
            studentPhone: req.studentPhone,
            parentPhone: req.parentPhone,
            stage: req.stage,
            grade: req.grade,
          },
          {
            fullName: other.studentName,
            studentPhone: other.studentPhone,
            parentPhone: other.parentPhone,
            stage: other.stage,
            grade: other.grade,
          }
        );
        if (sameUid || sameStu) {
          await updateDoc(d.ref, { status: 'approved' }).catch(() => {});
        }
      }
    } catch {
      // ignore duplicate request cleanup warning
    }
  }

  const linkInfo = await ensureStudentDirectInviteLink(saved.student);

  // Award +25 referral points to referring student if valid referral code provided
  let referralRewardedStudentName: string | undefined;
  const cleanRef = req.referredByCode?.trim().toUpperCase();
  if (cleanRef && navigator.onLine && !saved.mergedWithExisting) {
    try {
      const allStusSnap = await getDocs(collection(db, 'students'));
      const referrerDoc = allStusSnap.docs
        .map((d) => d.data() as Student)
        .find(
          (st) =>
            !st.isArchived &&
            st.id !== saved.student.id &&
            (getStudentReferralCode(st) === cleanRef ||
              (st.studentCode || '').trim().toUpperCase() === cleanRef)
        );
      if (referrerDoc) {
        await grantExcellencePoints({
          studentId: referrerDoc.id,
          studentName: referrerDoc.fullName,
          points: 25,
          reason: 'custom',
          reasonLabel: `مكافأة دعوة صديق: ${saved.student.fullName}`,
          sourceId: `ref_${saved.student.id}`,
        });
        referralRewardedStudentName = referrerDoc.fullName;
      }
    } catch (err) {
      console.warn('Referral reward warning:', err);
    }
  }

  // Auto-link requester's Firebase UID immediately if signed in & not yet linked,
  // while keeping the CODE_ONLY invite hash unclaimed for one-step code login on any device.
  if (req.uid && navigator.onLine) {
    try {
      const existingLinkSnap = await getDoc(doc(db, 'userLinks', req.uid)).catch(() => null);
      if (!existingLinkSnap?.exists()) {
        await setDoc(doc(db, 'userLinks', req.uid), {
          uid: req.uid,
          role: 'student',
          studentId: saved.student.id,
          studentIds: [saved.student.id],
          parentPhone: saved.student.parentPhone || '',
          inviteHash: linkInfo.inviteHash,
          createdAt: nowIso,
        });
      }
    } catch (err) {
      console.warn('Auto userLink skipped:', err);
    }
  }

  return {
    student: saved.student,
    studentCode: linkInfo.studentCode,
    directCodeUrl: linkInfo.codeUrl,
    directPortalUrl: linkInfo.url,
    mergedWithExisting: Boolean(saved.mergedWithExisting),
    referralRewardedStudentName,
  };
}

export async function rolloverStudentsAcademicYear(params: {
  students: Student[];
  groups: Group[];
}): Promise<{ promoted: number; archived: number }> {
  assertOwnerAccess('ترحيل العام الدراسي للطلاب');
  const gradeOrder = [
    'KG 1 (المستوى الأول)',
    'KG 2 (المستوى الثاني)',
    'الصف الأول الابتدائي',
    'الصف الثاني الابتدائي',
    'الصف الثالث الابتدائي',
    'الصف الرابع الابتدائي',
    'الصف الخامس الابتدائي',
    'الصف السادس الابتدائي',
    'الصف الأول الإعدادي',
    'الصف الثاني الإعدادي',
    'الصف الثالث الإعدادي',
    'الصف الأول الثانوي',
    'الصف الثاني الثانوي',
    'الصف الثالث الثانوي',
  ];
  const stageForGrade = (g: string) =>
    g.includes('KG')
      ? 'رياض الأطفال (KG)'
      : g.includes('الابتدائي')
      ? 'المرحلة الابتدائية'
      : g.includes('الإعدادي')
      ? 'المرحلة الإعدادية'
      : 'المرحلة الثانوية';

  let promoted = 0;
  let archived = 0;
  const batch = writeBatch(db);
  const now = new Date().toISOString();

  for (const s of params.students) {
    if (s.isArchived) continue;
    const idx = gradeOrder.indexOf(s.grade);
    if (idx === -1) continue;
    if (idx === gradeOrder.length - 1) {
      batch.update(doc(db, 'students', s.id), { isArchived: true, updatedAt: now });
      archived++;
    } else {
      const nextGrade = gradeOrder[idx + 1];
      const nextStage = stageForGrade(nextGrade);
      const nextGroupIds = s.subjects
        .map((subj) => findMatchingGroup(params.groups, nextGrade, s.system, subj)?.id)
        .filter((id): id is string => Boolean(id));
      batch.update(doc(db, 'students', s.id), {
        grade: nextGrade,
        stage: nextStage,
        groupIds: nextGroupIds.length > 0 ? nextGroupIds : s.groupIds,
        updatedAt: now,
      });
      promoted++;
    }
  }

  if (promoted + archived > 0) {
    await batch.commit();
    await logAudit('ترحيل العام الدراسي', `تم ترحيل ${promoted} طالب للصف التالي وأرشفة ${archived} خريجين`, 'students', 'rollover');
  }
  return { promoted, archived };
}

export type BackupScope = 'all' | 'students' | 'library' | 'exams' | 'results' | 'payments' | 'diploma';

export interface BackupInspectionSummary {
  valid: boolean;
  platform: string;
  version: string;
  scope: string;
  exportedAt: string;
  totalRecords: number;
  collectionCounts: Array<{ name: string; count: number }>;
  error?: string;
}

export function inspectBackupJson(rawJson: string): BackupInspectionSummary {
  try {
    const parsed = JSON.parse(rawJson) as {
      platform?: string;
      version?: string;
      scope?: string;
      exportedAt?: string;
      collections?: Record<string, unknown>;
    };
    if (
      !parsed ||
      parsed.platform !== 'MR. Ahmed Aboo Educational Platform' ||
      !parsed.collections ||
      typeof parsed.collections !== 'object'
    ) {
      return {
        valid: false,
        platform: String(parsed?.platform || ''),
        version: String(parsed?.version || ''),
        scope: String(parsed?.scope || ''),
        exportedAt: String(parsed?.exportedAt || ''),
        totalRecords: 0,
        collectionCounts: [],
        error: 'ملف النسخة الاحتياطية غير صالح أو لا يطابق توقيع المنصة.',
      };
    }

    const collectionCounts: Array<{ name: string; count: number }> = [];
    let totalRecords = 0;
    for (const [key, val] of Object.entries(parsed.collections)) {
      if (!Array.isArray(val)) {
        return {
          valid: false,
          platform: parsed.platform,
          version: String(parsed.version || '1.0'),
          scope: String(parsed.scope || 'all'),
          exportedAt: String(parsed.exportedAt || ''),
          totalRecords: 0,
          collectionCounts: [],
          error: `بنية المجموعة "${key}" تالفة وليست مصفوفة صالحة.`,
        };
      }
      collectionCounts.push({ name: key, count: val.length });
      totalRecords += val.length;
    }

    return {
      valid: true,
      platform: parsed.platform,
      version: String(parsed.version || '2.0.0'),
      scope: String(parsed.scope || 'all'),
      exportedAt: String(parsed.exportedAt || new Date().toISOString()),
      totalRecords,
      collectionCounts,
    };
  } catch {
    return {
      valid: false,
      platform: '',
      version: '',
      scope: '',
      exportedAt: '',
      totalRecords: 0,
      collectionCounts: [],
      error: 'تعذر تحليل ملف JSON — الملف غير مكتمل أو تالف.',
    };
  }
}

export async function exportFullBackupJson(scope: BackupScope = 'all'): Promise<string> {
  const collectionsByScope: Record<BackupScope, string[]> = {
    all: [
      'settings',
      'groups',
      'students',
      'scheduleSlots',
      'attendanceRecords',
      'evaluations',
      'payments',
      'expenses',
      'libraryItems',
      'questionBank',
      'exams',
      'examTemplates',
      'examAnswerKeys',
      'examAttempts',
      'remedialAssignments',
      'homeworkSubmissions',
      'joinRequests',
      'interactiveActivities',
      'announcements',
      'auditLogs',
      'rewardStoreItems',
      'booklets',
      'bookletDistributions',
      'studentQuestions',
      'makeupRequests',
      'diplomaTracks',
      'diplomaCohorts',
      'diplomaDepartments',
      'diplomaCourses',
      'diplomaUnits',
      'diplomaLessons',
      'diplomaSources',
      'diplomaQuestionBank',
      'diplomaExams',
      'diplomaAttempts',
      'diplomaMistakes',
      'diplomaMembers',
      'diplomaInvites',
      'diplomaJoinRequests',
      'diplomaChats',
      'diplomaTasks',
      'diplomaNotices',
      'diplomaQna',
      'diplomaLessonPlans',
      'diplomaStudyGroups',
      'diplomaContentReports',
      'diplomaNotifications',
      'diplomaActivityLogs',
    ],
    students: ['groups', 'students', 'attendanceRecords', 'evaluations'],
    library: ['libraryItems', 'interactiveActivities'],
    exams: ['questionBank', 'exams', 'examTemplates', 'examAnswerKeys'],
    results: ['examAttempts', 'remedialAssignments', 'homeworkSubmissions'],
    payments: ['payments', 'expenses', 'booklets', 'bookletDistributions'],
    diploma: [
      'diplomaTracks',
      'diplomaCohorts',
      'diplomaDepartments',
      'diplomaCourses',
      'diplomaUnits',
      'diplomaLessons',
      'diplomaSources',
      'diplomaQuestionBank',
      'diplomaExams',
      'diplomaAttempts',
      'diplomaMistakes',
      'diplomaMembers',
      'diplomaInvites',
      'diplomaJoinRequests',
      'diplomaChats',
      'diplomaTasks',
      'diplomaNotices',
      'diplomaQna',
      'diplomaLessonPlans',
      'diplomaStudyGroups',
      'diplomaContentReports',
      'diplomaNotifications',
      'diplomaActivityLogs',
    ],
  };

  const collections = collectionsByScope[scope] || collectionsByScope.all;
  const payload: Record<string, unknown[]> = {};
  let totalCount = 0;

  for (const col of collections) {
    let rows: unknown[] = [];
    if (navigator.onLine) {
      try {
        const snap = await getDocs(collection(db, col));
        rows = snap.docs.map((d) => ({ _docId: d.id, ...d.data() }));
      } catch {
        const idbSnap = await loadIdbSnapshot<unknown>(col);
        if (idbSnap?.data) {
          rows = Array.isArray(idbSnap.data)
            ? idbSnap.data
            : [{ _docId: 'platform', ...(idbSnap.data as Record<string, unknown>) }];
        }
      }
    } else {
      const idbSnap = await loadIdbSnapshot<unknown>(col);
      if (idbSnap?.data) {
        rows = Array.isArray(idbSnap.data)
          ? idbSnap.data
          : [{ _docId: 'platform', ...(idbSnap.data as Record<string, unknown>) }];
      }
    }
    payload[col] = rows;
    totalCount += rows.length;
  }

  if (scope === 'all') {
    const [convs, logs, files, favs] = await Promise.all([
      loadAssistantConversations(),
      loadAssistantActionLogs(),
      loadAssistantArtifacts(),
      loadAssistantFavorites(),
    ]);
    payload.assistantConversations = convs;
    payload.assistantActionLogs = logs;
    payload.assistantFiles = files;
    payload.assistantFavorites = favs;
    totalCount += convs.length + logs.length + files.length + favs.length;
  }

  await recordBackupEvent({
    id: makeId('bkp'),
    scope,
    action: 'export',
    recordCount: totalCount,
    createdAt: new Date().toISOString(),
    note: navigator.onLine ? 'نسخة احتياطية كاملة (سحابي + محلي)' : 'نسخة احتياطية محلية (دون إنترنت)',
  });

  return JSON.stringify(
    {
      platform: 'MR. Ahmed Aboo Educational Platform',
      version: '2.1.0',
      scope,
      exportedAt: new Date().toISOString(),
      collections: payload,
    },
    null,
    2
  );
}

export async function restoreFullBackupJson(rawJson: string): Promise<{ restoredCount: number }> {
  const inspection = inspectBackupJson(rawJson);
  if (!inspection.valid) {
    throw new Error(inspection.error || 'ملف النسخة الاحتياطية غير صالح أو لا يخص هذه المنصة.');
  }

  const parsed = JSON.parse(rawJson) as {
    platform?: string;
    collections: Record<string, Array<Record<string, unknown>>>;
  };

  let restoredCount = 0;
  const allowedCollections = new Set([
    'settings',
    'groups',
    'students',
    'scheduleSlots',
    'attendanceRecords',
    'evaluations',
    'payments',
    'expenses',
    'libraryItems',
    'questionBank',
    'exams',
    'examTemplates',
    'examAnswerKeys',
    'examAttempts',
    'remedialAssignments',
    'homeworkSubmissions',
    'joinRequests',
    'interactiveActivities',
    'announcements',
    'auditLogs',
    'booklets',
    'bookletDistributions',
    'studentQuestions',
    'makeupRequests',
    'diplomaTracks',
    'diplomaCohorts',
    'diplomaDepartments',
    'diplomaCourses',
    'diplomaUnits',
    'diplomaLessons',
    'diplomaSources',
    'diplomaQuestionBank',
    'diplomaExams',
    'diplomaAttempts',
    'diplomaMistakes',
    'diplomaMembers',
    'diplomaInvites',
    'diplomaJoinRequests',
    'diplomaChats',
    'diplomaTasks',
    'diplomaNotices',
    'diplomaQna',
    'diplomaLessonPlans',
    'diplomaStudyGroups',
    'diplomaContentReports',
    'diplomaNotifications',
    'diplomaActivityLogs',
  ]);

  let batch = writeBatch(db);
  let opsInBatch = 0;

  for (const [colName, docsList] of Object.entries(parsed.collections)) {
    if (!Array.isArray(docsList)) continue;

    if (colName === 'assistantConversations') {
      for (const item of docsList) {
        if (item.id) {
          await saveAssistantConversation(item as never);
          restoredCount++;
        }
      }
      continue;
    }
    if (colName === 'assistantActionLogs') {
      for (const item of docsList) {
        if (item.id) {
          await saveAssistantActionLog(item as never);
          restoredCount++;
        }
      }
      continue;
    }
    if (colName === 'assistantFiles') {
      for (const item of docsList) {
        if (item.id) {
          await saveAssistantArtifact(item as never);
          restoredCount++;
        }
      }
      continue;
    }
    if (colName === 'assistantFavorites') {
      for (const item of docsList) {
        if (item.id) {
          await saveAssistantFavorite(item as never);
          restoredCount++;
        }
      }
      continue;
    }

    if (!allowedCollections.has(colName)) continue;

    const cleanRecords: Array<Record<string, unknown>> = [];
    for (const item of docsList) {
      const docId = String(item._docId || item.id || makeId(colName.slice(0, 3)));
      const { _docId: _, ...data } = item;
      cleanRecords.push(data);
      if (navigator.onLine) {
        batch.set(doc(db, colName, docId), data);
        opsInBatch++;
        if (opsInBatch >= 400) {
          await batch.commit().catch(() => {});
          batch = writeBatch(db);
          opsInBatch = 0;
        }
      } else {
        enqueuePendingSync({
          collection: colName,
          docId,
          action: 'set',
          payload: data,
          label: `استعادة ${colName}`,
        });
      }
      restoredCount++;
    }

    if (colName === 'settings') {
      const platformDoc = cleanRecords.find(
        (r) => typeof r.teacherName === 'string'
      );
      if (platformDoc) await saveIdbSnapshot('settings', platformDoc);
    } else {
      await saveIdbSnapshot(colName, cleanRecords);
    }
  }

  if (navigator.onLine && opsInBatch > 0) {
    await batch.commit().catch(() => {});
  }

  await recordBackupEvent({
    id: makeId('bkp'),
    scope: inspection.scope,
    action: 'restore',
    recordCount: restoredCount,
    createdAt: new Date().toISOString(),
    note: navigator.onLine ? 'استعادة موثقة مع المزامنة' : 'استعادة محلية في IndexedDB (مجدولة للمزامنة)',
  });

  await logAudit('استعادة نسخة احتياطية', `تم استعادة ${restoredCount} سجل من نسخة احتياطية`, 'backup', 'restore');
  return { restoredCount };
}

// ---------- Rewards Store & Redemptions ----------
export async function saveRewardStoreItem(item: RewardStoreItem) {
  const res = await persistDoc('rewardStoreItems', item.id, item as unknown as Record<string, unknown>, `مكافأة متجر: ${item.title}`);
  await logAudit('تحديث متجر المكافآت', `تم حفظ جائزة "${item.title}" (${item.pointsCost} نقطة)`, 'rewardStoreItems', item.id);
  return res;
}

export async function deleteRewardStoreItem(itemId: string, title: string) {
  const res = await removeDoc('rewardStoreItems', itemId, `حذف مكافأة: ${title}`);
  await logAudit('حذف مكافأة متجر', `تم حذف "${title}" من متجر النقاط`, 'rewardStoreItems', itemId);
  return res;
}

export async function requestRewardRedemption(params: {
  item: RewardStoreItem;
  studentId: string;
  studentName: string;
  studentUid: string;
}): Promise<RewardRedemption> {
  const { item, studentId, studentName, studentUid } = params;
  if (!item.active || item.stock < 1) {
    throw new Error('هذه المكافأة غير متاحة حالياً في المخزون.');
  }
  const cur = await getOrInitStudentAchievements(studentId);
  if ((cur.points || 0) < item.pointsCost) {
    throw new Error(`رصيد نقاطك (${cur.points || 0}) غير كافٍ لاستبدال "${item.title}" (${item.pointsCost} نقطة).`);
  }

  const now = new Date().toISOString();
  const redemption: RewardRedemption = {
    id: makeId('rdm'),
    itemId: item.id,
    itemTitle: item.title,
    pointsCost: item.pointsCost,
    studentId,
    studentName,
    studentUid,
    status: 'pending',
    createdAt: now,
  };

  await setDoc(doc(db, 'rewardRedemptions', redemption.id), redemption);
  await setDoc(doc(db, 'studentAchievements', studentId), {
    ...cur,
    points: Math.max(0, (cur.points || 0) - item.pointsCost),
    updatedAt: now,
  });
  await updateDoc(doc(db, 'rewardStoreItems', item.id), {
    stock: Math.max(0, item.stock - 1),
  }).catch(() => {});

  return redemption;
}

export async function resolveRewardRedemption(
  redemption: RewardRedemption,
  status: 'approved' | 'rejected',
  teacherNote?: string
) {
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'rewardRedemptions', redemption.id), {
    status,
    resolvedAt: now,
    ...(teacherNote?.trim() ? { teacherNote: teacherNote.trim() } : {}),
  });

  if (status === 'rejected') {
    // Refund points and restore stock
    const cur = await getOrInitStudentAchievements(redemption.studentId);
    await setDoc(doc(db, 'studentAchievements', redemption.studentId), {
      ...cur,
      points: (cur.points || 0) + redemption.pointsCost,
      updatedAt: now,
    });
    const itemSnap = await getDoc(doc(db, 'rewardStoreItems', redemption.itemId)).catch(() => null);
    if (itemSnap?.exists()) {
      const data = itemSnap.data() as RewardStoreItem;
      await updateDoc(doc(db, 'rewardStoreItems', redemption.itemId), {
        stock: (Number(data.stock) || 0) + 1,
      }).catch(() => {});
    }
  }

  await logAudit(
    'مراجعة استبدال مكافأة',
    `${status === 'approved' ? 'اعتماد' : 'رفض ورد نقاط'} طلب "${redemption.itemTitle}" للطالب ${redemption.studentName}`,
    'rewardRedemptions',
    redemption.id
  );
}

// ---------- Makeup Sessions ----------
export async function saveMakeupRequest(req: MakeupRequest) {
  await setDoc(doc(db, 'makeupRequests', req.id), req);
}

export async function updateMakeupRequestStatus(
  req: MakeupRequest,
  status: 'approved' | 'rejected' | 'attended'
) {
  await updateDoc(doc(db, 'makeupRequests', req.id), { status });
  if (status === 'attended') {
    const today = new Date().toISOString().slice(0, 10);
    const att: AttendanceRecord = {
      id: `att_mkp_${req.id}`,
      date: today,
      groupId: req.targetGroupId,
      studentId: req.studentId,
      studentName: req.studentName,
      status: 'present',
      notes: `حصة تعويضية عن غياب ${req.missedDate}`,
      createdAt: new Date().toISOString(),
    };
    await persistDoc('attendanceRecords', att.id, att as unknown as Record<string, unknown>, `تعويض ${req.studentName}`);
    await syncStudentPortal(req.studentId);
  }
  await logAudit(
    'إدارة حصة تعويضية',
    `تحديث طلب الحصة التعويضية للطالب ${req.studentName} إلى (${status})`,
    'makeupRequests',
    req.id
  );
}

// ---------- Booklets & Handouts Inventory ----------
export async function saveBookletItem(item: BookletInventoryItem) {
  const res = await persistDoc('booklets', item.id, item as unknown as Record<string, unknown>, `مذكرة: ${item.title}`);
  await logAudit('تحديث مخزون المذكرات', `حفظ "${item.title}" (الكمية: ${item.totalStock})`, 'booklets', item.id);
  return res;
}

export async function deleteBookletItem(id: string, title: string) {
  const res = await removeDoc('booklets', id, `حذف مذكرة: ${title}`);
  await logAudit('حذف مذكرة', `حذف "${title}" من المخزون`, 'booklets', id);
  return res;
}

export async function saveBookletDistribution(dist: BookletDistribution) {
  return persistDoc(
    'bookletDistributions',
    dist.id,
    dist as unknown as Record<string, unknown>,
    `تسليم ${dist.bookletTitle} - ${dist.studentName}`
  );
}

// ---------- Ask the Teacher Q&A Inbox ----------
export async function saveStudentQuestion(q: StudentQuestion) {
  await setDoc(doc(db, 'studentQuestions', q.id), q);
}

export async function answerStudentQuestion(q: StudentQuestion, teacherAnswer: string) {
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'studentQuestions', q.id), {
    teacherAnswer: teacherAnswer.trim(),
    status: 'answered',
    answeredAt: now,
  });
  await logAudit('الرد على استفسار طالب', `تمت الإجابة على سؤال الطالب ${q.studentName}`, 'studentQuestions', q.id);
}

export async function markStudentQuestionConverted(qId: string) {
  await updateDoc(doc(db, 'studentQuestions', qId), { convertedToBank: true }).catch(() => {});
}

// ---------- Pinned Lesson FAQs (Student Q&A Classmate Sharing) ----------
export async function savePinnedLessonFaqsToSettings(faqs: PinnedLessonFaq[]) {
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'settings', 'platform'), {
    pinnedLessonFaqs: faqs,
    updatedAt: now,
  });
}

// ---------- Hall Sessions & Seat Reservations (QR Tickets) ----------
export async function saveHallSessionsToSettings(sessions: HallBookingSession[]) {
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'settings', 'platform'), {
    hallSessions: sessions,
    updatedAt: now,
  });
  await logAudit('تحديث قاعات الحجز', `تحديث قائمة القاعات (${sessions.length} قاعة)`, 'settings', 'platform');
}

export async function reserveHallSeat(params: {
  session: HallBookingSession;
  student: { id: string; fullName: string; grade: string };
  studentUid: string;
}): Promise<HallBookingEntry> {
  const { session, student, studentUid } = params;
  const bookingId = `${session.id}__${student.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  const bookingRef = doc(db, 'hallBookings', bookingId);
  const countRef = doc(db, 'hallSeatCounts', session.id);
  const now = new Date().toISOString();

  const created = await runTransaction(db, async (tx) => {
    const existingBookingSnap = await tx.get(bookingRef);
    if (existingBookingSnap.exists()) {
      const existingData = existingBookingSnap.data() as HallBookingEntry;
      if (existingData.status !== 'cancelled') {
        return existingData;
      }
    }

    const countSnap = await tx.get(countRef);
    const currentCount = countSnap.exists()
      ? Number((countSnap.data() as HallSeatCount).bookedCount) || 0
      : 0;
    if (currentCount >= session.maxSeats) {
      throw new Error('اكتمل عدد المقاعد المتاحة في هذه القاعة.');
    }

    const nextCount = currentCount + 1;
    const ticketSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
    const ticketCode = `HALL-${session.id.slice(-4).toUpperCase()}-${nextCount}-${ticketSuffix}`;
    const entry: HallBookingEntry = {
      id: bookingId,
      sessionId: session.id,
      sessionTitle: session.title,
      hallName: session.hallName,
      sessionDate: session.sessionDate,
      startTime: session.startTime,
      studentId: student.id,
      studentName: student.fullName,
      studentUid,
      grade: student.grade,
      seatNumber: nextCount,
      ticketCode,
      status: 'reserved',
      createdAt: now,
    };

    tx.set(countRef, {
      sessionId: session.id,
      bookedCount: nextCount,
      updatedAt: now,
    } satisfies HallSeatCount);
    tx.set(bookingRef, stripUndefinedFields(entry));
    return entry;
  });

  return created;
}

export async function checkInHallBooking(
  booking: HallBookingEntry,
  studentGroupId?: string
): Promise<void> {
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'hallBookings', booking.id), {
    status: 'checked_in',
    checkedInAt: now,
  });
  if (studentGroupId) {
    const attId = `hall_att_${booking.sessionId}_${booking.studentId}`;
    await setDoc(doc(db, 'attendanceRecords', attId), {
      id: attId,
      studentId: booking.studentId,
      studentName: booking.studentName,
      groupId: studentGroupId,
      date: booking.sessionDate,
      lessonTitle: `حجز قاعة: ${booking.sessionTitle}`,
      status: 'present',
      earlyArrival: true,
      notes: `دخول عبر تذكرة QR رقم ${booking.ticketCode} (مقعد #${booking.seatNumber})`,
      createdAt: now,
    });
  }
  await logAudit('تسجيل دخول قاعة بالـ QR', `تحضير ${booking.studentName} — مقعد #${booking.seatNumber}`, 'hallBookings', booking.id);
}

export async function cancelHallBooking(booking: HallBookingEntry): Promise<void> {
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'hallBookings', booking.id), { status: 'cancelled' });
  const countRef = doc(db, 'hallSeatCounts', booking.sessionId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(countRef);
    if (!snap.exists()) return;
    const prev = Number((snap.data() as HallSeatCount).bookedCount) || 0;
    tx.set(countRef, {
      sessionId: booking.sessionId,
      bookedCount: Math.max(0, prev - 1),
      updatedAt: now,
    });
  }).catch(() => {});
}

// ---------- Live Quiz Sessions & Winners ----------
export async function saveLiveQuizSessionAndAwardWinners(params: {
  session: LiveQuizSessionSummary;
  students: Student[];
}): Promise<number> {
  const { session, students } = params;
  await persistDoc('liveQuizSessions', session.id, session as unknown as Record<string, unknown>, `تحدي الحصة: ${session.title}`);
  const prizePoints = [30, 20, 10];
  let awarded = 0;
  for (let i = 0; i < Math.min(3, session.winners.length); i++) {
    const w = session.winners[i];
    const stu = students.find((s) => s.id === w.studentId);
    if (!stu) continue;
    await grantExcellencePoints({
      studentId: stu.id,
      studentName: stu.fullName,
      groupId: w.groupId || stu.groupIds[0] || '',
      points: prizePoints[i],
      reason: 'participation',
      reasonLabel: `المركز #${i + 1} في تحدي الحصة المباشر "${session.title}"`,
      sourceId: `live_${session.id}_rank_${i + 1}`,
    }).catch(() => {});
    awarded++;
  }
  await logAudit('تحدي الحصة المباشر', `حفظ نتائج مسابقة "${session.title}" ومنح جوائز لأول ${awarded} طلاب`, 'liveQuizSessions', session.id);
  return awarded;
}

// ---------- Teacher Guest Showcase Preview Invites (Privacy-Safe) ----------
function generatePreviewToken(): string {
  const bytes = new Uint8Array(14);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `prev_${hex}`;
}

export async function createOrRotatePreviewInvite(
  settings: PlatformSettings,
  rotate = false
): Promise<{ invite: PreviewInvite; url: string; settings: PlatformSettings }> {
  const existingToken = settings.previewInviteToken;
  const token =
    !rotate && existingToken && existingToken.length >= 16 && /^[a-zA-Z0-9_-]+$/.test(existingToken)
      ? existingToken
      : generatePreviewToken();
  const now = new Date().toISOString();

  const safeTeacherName =
    String(settings.teacherName || DEFAULT_PLATFORM_SETTINGS.teacherName)
      .trim()
      .slice(0, 120) || DEFAULT_PLATFORM_SETTINGS.teacherName;
  const safeHeroTagline = String(settings.heroTagline || '').trim().slice(0, 500);
  const safeTeacherBio = String(settings.teacherBio || '').trim().slice(0, 2000);
  const safeStages = (
    settings.stages && settings.stages.length > 0 ? settings.stages : DEFAULT_PLATFORM_SETTINGS.stages
  )
    .map((s) => String(s).trim())
    .filter(Boolean)
    .slice(0, 20);
  const safeSubjects = (
    settings.subjects && settings.subjects.length > 0 ? settings.subjects : DEFAULT_PLATFORM_SETTINGS.subjects
  )
    .map((s) => String(s).trim())
    .filter(Boolean)
    .slice(0, 30);
  const safeSystems = (
    settings.systems && settings.systems.length > 0 ? settings.systems : DEFAULT_PLATFORM_SETTINGS.systems
  )
    .map((s) => String(s).trim())
    .filter(Boolean)
    .slice(0, 20);

  const invite: PreviewInvite = stripUndefinedFields({
    token,
    active: true,
    label: 'رابط الدعوة للاطلاع والتجربة',
    teacherName: safeTeacherName,
    heroTagline: safeHeroTagline,
    teacherBio: safeTeacherBio,
    stages: safeStages,
    subjects: safeSubjects,
    systems: safeSystems,
    createdAt: now,
    updatedAt: now,
  });

  try {
    if (rotate && existingToken && existingToken !== token) {
      await updateDoc(doc(db, 'previewInvites', existingToken), {
        active: false,
        updatedAt: now,
      }).catch(() => {});
    }
    await setDoc(doc(db, 'previewInvites', token), invite);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `previewInvites/${token}`);
  }

  const nextSettings: PlatformSettings = {
    ...settings,
    previewInviteToken: token,
    previewInviteActive: true,
    updatedAt: now,
  };
  await persistDoc(
    'settings',
    'platform',
    nextSettings as unknown as Record<string, unknown>,
    'حفظ رابط الدعوة للاطلاع'
  );
  void logAudit(
    'رابط الدعوة للاطلاع',
    rotate ? 'تم تجديد رابط الدعوة للاطلاع' : 'تم تفعيل رابط الدعوة للاطلاع',
    'previewInvites',
    token
  ).catch(() => {});

  const origin = getShareableAppOrigin();
  return {
    invite,
    url: `${origin}/?preview=${encodeURIComponent(token)}`,
    settings: nextSettings,
  };
}

export async function setPreviewInviteActive(
  token: string,
  active: boolean,
  settings: PlatformSettings
): Promise<PlatformSettings> {
  const now = new Date().toISOString();
  const safeTeacherName =
    String(settings.teacherName || DEFAULT_PLATFORM_SETTINGS.teacherName)
      .trim()
      .slice(0, 120) || DEFAULT_PLATFORM_SETTINGS.teacherName;
  try {
    const ref = doc(db, 'previewInvites', token);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, { active, updatedAt: now });
    } else {
      const invite: PreviewInvite = stripUndefinedFields({
        token,
        active,
        label: 'رابط الدعوة للاطلاع والتجربة',
        teacherName: safeTeacherName,
        heroTagline: String(settings.heroTagline || '').trim().slice(0, 500),
        teacherBio: String(settings.teacherBio || '').trim().slice(0, 2000),
        stages: (settings.stages && settings.stages.length > 0 ? settings.stages : DEFAULT_PLATFORM_SETTINGS.stages).slice(0, 20),
        subjects: (settings.subjects && settings.subjects.length > 0 ? settings.subjects : DEFAULT_PLATFORM_SETTINGS.subjects).slice(0, 30),
        systems: (settings.systems && settings.systems.length > 0 ? settings.systems : DEFAULT_PLATFORM_SETTINGS.systems).slice(0, 20),
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(ref, invite);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `previewInvites/${token}`);
  }
  const nextSettings: PlatformSettings = {
    ...settings,
    previewInviteToken: token,
    previewInviteActive: active,
    updatedAt: now,
  };
  await persistDoc(
    'settings',
    'platform',
    nextSettings as unknown as Record<string, unknown>,
    'تحديث حالة رابط الاطلاع'
  );
  void logAudit(
    'حالة رابط الاطلاع',
    `${active ? 'تفعيل' : 'إيقاف'} رابط الدعوة للاطلاع`,
    'previewInvites',
    token
  ).catch(() => {});
  return nextSettings;
}

export async function deletePreviewInvite(
  token: string,
  settings: PlatformSettings
): Promise<PlatformSettings> {
  const cleanToken = String(token || '').trim();
  const now = new Date().toISOString();
  if (cleanToken) {
    try {
      await deleteDoc(doc(db, 'previewInvites', cleanToken));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `previewInvites/${cleanToken}`);
    }
  }
  const nextSettings: PlatformSettings = {
    ...settings,
    previewInviteToken: '',
    previewInviteActive: false,
    updatedAt: now,
  };
  await persistDoc(
    'settings',
    'platform',
    nextSettings as unknown as Record<string, unknown>,
    'حذف رابط الدعوة للاطلاع'
  );
  if (cleanToken) {
    void logAudit(
      'حذف رابط الاطلاع',
      'حذف رابط الدعوة للاطلاع نهائياً',
      'previewInvites',
      cleanToken
    ).catch(() => {});
  }
  return nextSettings;
}

export async function fetchPublicPreviewInvite(token: string): Promise<PreviewInvite | null> {
  const cleanToken = String(token || '').trim();
  if (!cleanToken || cleanToken.length < 16 || !/^[a-zA-Z0-9_-]+$/.test(cleanToken)) {
    return null;
  }
  const ref = doc(db, 'previewInvites', cleanToken);
  try {
    const serverSnap = await getDocFromServer(ref);
    if (!serverSnap.exists()) return null;
    const data = serverSnap.data() as PreviewInvite;
    if (!data.active) return null;
    return data;
  } catch {
    try {
      const cachedSnap = await getDoc(ref);
      if (!cachedSnap.exists()) return null;
      const data = cachedSnap.data() as PreviewInvite;
      if (!data.active) return null;
      return data;
    } catch {
      return null;
    }
  }
}

// ---------- Persistent Firestore-Backed Unique Invite Links (/platformInvites) ----------

export function generateUniquePlatformInviteId(prefix = 'inv'): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${hex}`;
}

export function buildPlatformInviteUrl(inviteId: string): string {
  const origin = getShareableAppOrigin();
  return `${origin}/?invite=${encodeURIComponent(inviteId)}`;
}

export interface CreateUniqueInviteInput {
  settings: PlatformSettings;
  inviteType: PlatformInviteType;
  label?: string;
  recipientName?: string;
  expiresInHours?: number | null;
  maxUses?: number;
  preselectedStage?: string;
  preselectedGrade?: string;
  preselectedSubject?: string;
  diplomaInviteCode?: string;
}

export async function createUniqueInviteLink(
  input: CreateUniqueInviteInput
): Promise<{ invite: PlatformInvite; url: string }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('لا يمكن توليد رابط دعوة فريد بدون اتصال بالإنترنت — يتطلب حفظه في Firestore أولاً.');
  }
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('يرجى تسجيل الدخول بحساب الأستاذ لتوليد روابط دعوة موثقة.');
  }

  const nowDate = new Date();
  const now = nowDate.toISOString();
  const inviteId = generateUniquePlatformInviteId('inv');

  const defaultLabels: Record<PlatformInviteType, string> = {
    showcase: 'دعوة خاصة للاطلاع وتجربة المنصة',
    student_register: 'دعوة تسجيل طالب جديد مباشرة',
    diploma_join: 'دعوة انضمام لركن الدبلومة التربوية',
  };

  let resolvedDiplomaCode = input.diplomaInviteCode?.trim().toUpperCase();
  if (input.inviteType === 'diploma_join' && !resolvedDiplomaCode) {
    const dipInvite = await createDiplomaInvite({
      displayName: (input.recipientName || input.label || 'زميل الدبلومة التربوية').trim(),
      notes: 'تم التوليد تلقائياً مع رابط دعوة فريد',
    });
    resolvedDiplomaCode = dipInvite.inviteId;
  }

  const expiresHours = Number(input.expiresInHours || 0);
  const expiresAt =
    expiresHours > 0
      ? new Date(nowDate.getTime() + expiresHours * 3600 * 1000).toISOString()
      : undefined;

  const maxUses = Math.max(0, Math.min(10000, Math.floor(Number(input.maxUses) || 0)));

  const safeTeacherName =
    String(input.settings.teacherName || DEFAULT_PLATFORM_SETTINGS.teacherName)
      .trim()
      .slice(0, 120) || DEFAULT_PLATFORM_SETTINGS.teacherName;
  const safeHeroTagline = String(input.settings.heroTagline || '').trim().slice(0, 500);
  const safeTeacherBio = String(input.settings.teacherBio || '').trim().slice(0, 2000);
  const safeStages = (
    input.settings.stages && input.settings.stages.length > 0
      ? input.settings.stages
      : DEFAULT_PLATFORM_SETTINGS.stages
  )
    .map((s) => String(s).trim())
    .filter(Boolean)
    .slice(0, 20);
  const safeSubjects = (
    input.settings.subjects && input.settings.subjects.length > 0
      ? input.settings.subjects
      : DEFAULT_PLATFORM_SETTINGS.subjects
  )
    .map((s) => String(s).trim())
    .filter(Boolean)
    .slice(0, 30);
  const safeSystems = (
    input.settings.systems && input.settings.systems.length > 0
      ? input.settings.systems
      : DEFAULT_PLATFORM_SETTINGS.systems
  )
    .map((s) => String(s).trim())
    .filter(Boolean)
    .slice(0, 20);

  const invite: PlatformInvite = stripUndefinedFields({
    inviteId,
    inviteType: input.inviteType,
    active: true,
    label: (input.label?.trim() || defaultLabels[input.inviteType]).slice(0, 160),
    recipientName: input.recipientName?.trim()
      ? input.recipientName.trim().slice(0, 120)
      : undefined,
    maxUses,
    usedCount: 0,
    expiresAt,
    teacherName: safeTeacherName,
    heroTagline: safeHeroTagline || undefined,
    teacherBio: safeTeacherBio || undefined,
    stages: safeStages,
    subjects: safeSubjects,
    systems: safeSystems,
    preselectedStage: input.preselectedStage?.trim()
      ? input.preselectedStage.trim().slice(0, 80)
      : undefined,
    preselectedGrade: input.preselectedGrade?.trim()
      ? input.preselectedGrade.trim().slice(0, 80)
      : undefined,
    preselectedSubject: input.preselectedSubject?.trim()
      ? input.preselectedSubject.trim().slice(0, 80)
      : undefined,
    diplomaInviteCode: resolvedDiplomaCode ? resolvedDiplomaCode.slice(0, 128) : undefined,
    createdByUid: currentUser.uid.slice(0, 128),
    createdAt: now,
    updatedAt: now,
  });

  const ref = doc(db, 'platformInvites', inviteId);
  try {
    await setDoc(ref, invite);
    const verifiedSnap = await getDocFromServer(ref);
    if (!verifiedSnap.exists()) {
      throw new Error('لم يتم تأكيد حفظ رابط الدعوة في الخادم السحابي.');
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `platformInvites/${inviteId}`);
  }

  await upsertOfflineSnapshotRecord(
    'platformInvites',
    invite as unknown as Record<string, unknown>
  ).catch(() => {});
  void logAudit(
    'توليد رابط دعوة فريد',
    `إنشاء رابط (${invite.label})${invite.recipientName ? ` لـ ${invite.recipientName}` : ''}`,
    'platformInvites',
    inviteId
  ).catch(() => {});

  return {
    invite,
    url: buildPlatformInviteUrl(inviteId),
  };
}

export async function verifyFirestoreInviteOnOpen(
  rawToken: string,
  options?: { dryRun?: boolean }
): Promise<InviteVerificationResult> {
  const cleanToken = String(rawToken || '').trim();
  if (!cleanToken || cleanToken.length < 16 || cleanToken.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(cleanToken)) {
    return {
      valid: false,
      status: 'invalid_format',
      message: 'صيغة رابط الدعوة غير صالحة أو منقوصة.',
    };
  }

  const inviteRef = doc(db, 'platformInvites', cleanToken);
  try {
    let snap = null;
    try {
      snap = await getDocFromServer(inviteRef);
    } catch (serverErr) {
      const code = (serverErr as { code?: string } | null)?.code;
      const msg = serverErr instanceof Error ? serverErr.message.toLowerCase() : '';
      if (code === 'unavailable' || msg.includes('offline') || msg.includes('could not reach')) {
        snap = await getDoc(inviteRef).catch(() => null);
        if (!snap) {
          return {
            valid: false,
            status: 'offline_error',
            message: 'تعذر التحقق من صلاحية رابط الدعوة لعدم وجود اتصال بالإنترنت.',
          };
        }
      } else {
        throw serverErr;
      }
    }

    if (snap && snap.exists()) {
      const invite = snap.data() as PlatformInvite;
      if (!invite.active) {
        return {
          valid: false,
          status: 'disabled',
          message: 'تم إيقاف رابط الدعوة هذا من الأستاذ. يُرجى التواصل مع الأستاذ لطلب رابط بديل.',
          invite,
        };
      }
      if (invite.expiresAt) {
        const expMs = new Date(invite.expiresAt).getTime();
        if (!Number.isNaN(expMs) && expMs <= Date.now()) {
          return {
            valid: false,
            status: 'expired',
            message: 'انتهت صلاحية رابط الدعوة هذا. يُرجى طلب رابط جديد من الأستاذ.',
            invite,
          };
        }
      }
      if (invite.maxUses > 0 && invite.usedCount >= invite.maxUses) {
        return {
          valid: false,
          status: 'exhausted',
          message: 'تم استخدام رابط الدعوة للحد الأقصى المسموح به من المرات.',
          invite,
        };
      }

      const now = new Date().toISOString();
      let finalInvite = invite;
      if (!options?.dryRun) {
        const nextCount = (Number(invite.usedCount) || 0) + 1;
        const currUser = auth.currentUser;
        const prevLogs = Array.isArray(invite.usageLogs) ? invite.usageLogs : [];
        const nextLogs = [
          ...prevLogs,
          {
            uid: currUser?.uid || 'guest_visitor',
            displayName: currUser?.displayName || currUser?.email || 'زائر بالرابط',
            email: currUser?.email || '',
            claimedAt: now,
          },
        ].slice(-40);
        try {
          await updateDoc(inviteRef, {
            usedCount: nextCount,
            lastOpenedAt: now,
            usageLogs: nextLogs,
          });
          finalInvite = { ...invite, usedCount: nextCount, lastOpenedAt: now, usageLogs: nextLogs };
        } catch {
          // Concurrent open or offline fallback should not block verified user entry
        }
      }

      return {
        valid: true,
        status: 'valid',
        message: 'تم التحقق من صلاحية رابط الدعوة عبر Firestore بنجاح.',
        invite: finalInvite,
      };
    }
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code === 'permission-denied') {
      return {
        valid: false,
        status: 'disabled',
        message: 'تم تقييد أو إيقاف رابط الدعوة هذا.',
      };
    }
  }

  // Fallback check on legacy /previewInvites/{token} so all existing links continue working seamlessly
  const legacy = await fetchPublicPreviewInvite(cleanToken);
  if (legacy && legacy.active) {
    return {
      valid: true,
      status: 'valid',
      message: 'تم التحقق من رابط المعاينة بنجاح.',
      legacyPreview: legacy,
    };
  }

  return {
    valid: false,
    status: 'not_found',
    message: 'رابط الدعوة غير موجود أو تم حذفه من المنصة.',
  };
}

export async function listPlatformInvites(): Promise<PlatformInvite[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'platformInvites'), orderBy('createdAt', 'desc'))
    );
    const list = snap.docs.map((d) => d.data() as PlatformInvite);
    await saveIdbSnapshot('platformInvites', list).catch(() => {});
    return list;
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'unavailable') {
      const cached = await loadIdbSnapshot<PlatformInvite[]>('platformInvites');
      return cached?.data || [];
    }
    handleFirestoreError(error, OperationType.LIST, 'platformInvites');
  }
}

export async function togglePlatformInviteActive(
  inviteOrId: PlatformInvite | string,
  active: boolean
): Promise<PlatformInvite | null> {
  const inviteId = typeof inviteOrId === 'string' ? inviteOrId : inviteOrId.inviteId;
  const now = new Date().toISOString();
  const ref = doc(db, 'platformInvites', inviteId);
  let updatedRecord: PlatformInvite | null = null;
  try {
    const serverSnap = await getDocFromServer(ref).catch(() => getDoc(ref));
    if (!serverSnap.exists()) {
      throw new Error('رابط الدعوة غير موجود في قاعدة البيانات أو تم حذفه مسبقاً.');
    }
    const objFallback = typeof inviteOrId === 'object' ? inviteOrId : undefined;
    const current = serverSnap.data() as Partial<PlatformInvite>;
    const normalizedPayload: PlatformInvite = stripUndefinedFields({
      ...(objFallback || {}),
      ...current,
      inviteId,
      inviteType: current.inviteType || objFallback?.inviteType || 'showcase',
      active,
      label: String(current.label || objFallback?.label || 'رابط دعوة').slice(0, 160),
      maxUses: typeof current.maxUses === 'number' ? current.maxUses : 0,
      usedCount: typeof current.usedCount === 'number' ? current.usedCount : 0,
      teacherName: String(
        current.teacherName || DEFAULT_PLATFORM_SETTINGS.teacherName
      ).slice(0, 120),
      stages: Array.isArray(current.stages)
        ? current.stages
        : Array.isArray(objFallback?.stages)
        ? objFallback.stages
        : DEFAULT_PLATFORM_SETTINGS.stages,
      subjects: Array.isArray(current.subjects)
        ? current.subjects
        : Array.isArray(objFallback?.subjects)
        ? objFallback.subjects
        : DEFAULT_PLATFORM_SETTINGS.subjects,
      systems: Array.isArray(current.systems)
        ? current.systems
        : Array.isArray(objFallback?.systems)
        ? objFallback.systems
        : DEFAULT_PLATFORM_SETTINGS.systems,
      createdAt: current.createdAt || now,
      updatedAt: now,
    });
    await setDoc(ref, normalizedPayload);
    updatedRecord = normalizedPayload;
  } catch (error) {
    if (error instanceof Error && error.message.includes('غير موجود في قاعدة البيانات')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `platformInvites/${inviteId}`);
  }
  if (updatedRecord) {
    await upsertOfflineSnapshotRecord(
      'platformInvites',
      updatedRecord as unknown as Record<string, unknown>
    ).catch(() => {});
  }
  void logAudit(
    'حالة رابط دعوة',
    `${active ? 'تفعيل' : 'إيقاف'} رابط الدعوة`,
    'platformInvites',
    inviteId
  ).catch(() => {});
  return updatedRecord;
}

export async function deletePlatformInvite(inviteId: string): Promise<void> {
  const cleanId = String(inviteId || '').trim();
  if (!cleanId) return;
  try {
    await deleteDoc(doc(db, 'platformInvites', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `platformInvites/${cleanId}`);
  }
  await removeOfflineSnapshotRecord('platformInvites', cleanId).catch(() => {});
  void logAudit('حذف رابط دعوة', 'حذف رابط دعوة من Firestore', 'platformInvites', cleanId).catch(
    () => {}
  );
}

// ============================================================================
// Teacher Private Educational Diploma Hub (الدبلومة التربوية وتطوير المعلم)
// ============================================================================

export function computeDiplomaQuestionHash(prompt: string): string {
  const normalized = String(prompt || '')
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0621-\u064Aa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `dm_${(hash >>> 0).toString(16)}_${normalized.length}`;
}

export async function saveDiplomaDepartment(dept: DiplomaDepartment) {
  const now = new Date().toISOString();
  const cleanCourses = Array.from(
    new Set(
      (dept.courses || [])
        .map((c) => String(c || '').trim().slice(0, 140))
        .filter(Boolean)
    )
  ).slice(0, 50);
  const clean: DiplomaDepartment = stripUndefinedFields({
    ...dept,
    name: (dept.name || 'قسم تربوي').trim().slice(0, 140),
    description: dept.description?.trim() ? dept.description.trim().slice(0, 500) : undefined,
    courses: cleanCourses,
    color: dept.color?.trim() ? dept.color.trim().slice(0, 32) : '#C89B3C',
    icon: dept.icon?.trim() ? dept.icon.trim().slice(0, 16) : undefined,
    trackId: dept.trackId?.trim() ? dept.trackId.trim().slice(0, 128) : undefined,
    trackName: dept.trackName?.trim() ? dept.trackName.trim().slice(0, 160) : undefined,
    cohortIds: Array.isArray(dept.cohortIds) ? dept.cohortIds.slice(0, 40) : undefined,
    adminUids: Array.isArray(dept.adminUids) ? dept.adminUids.slice(0, 40) : undefined,
    isShared: dept.isShared ? true : undefined,
    archived: dept.archived ? true : undefined,
    active: dept.active !== false,
    sortOrder: Math.min(1000, Math.max(0, Number(dept.sortOrder) || 0)),
    createdAt: dept.createdAt || now,
    updatedAt: now,
  });
  return persistDoc(
    'diplomaDepartments',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `حفظ قسم الدبلومة: ${clean.name}`
  );
}

export async function deleteDiplomaDepartmentById(deptId: string, name: string) {
  return removeDoc('diplomaDepartments', deptId, `حذف قسم الدبلومة: ${name}`);
}

export async function seedDefaultDiplomaDepartments(
  existing: DiplomaDepartment[]
): Promise<DiplomaDepartment[]> {
  const now = new Date().toISOString();
  const existingIds = new Set(existing.map((d) => d.id));
  const existingNames = new Set(existing.map((d) => d.name.trim()));
  const created: DiplomaDepartment[] = [];

  for (const preset of DEFAULT_DIPLOMA_DEPARTMENTS) {
    if (existingIds.has(preset.id) || existingNames.has(preset.name.trim())) continue;
    const item: DiplomaDepartment = {
      ...preset,
      createdAt: now,
      updatedAt: now,
    };
    await saveDiplomaDepartment(item);
    created.push(item);
  }

  return [...existing, ...created].sort((a, b) => a.sortOrder - b.sortOrder);
}

// ---------- Dynamic Tracks, Cohorts, Shared/Specialization Courses ----------
export async function saveDiplomaTrack(track: DiplomaTrack) {
  const now = new Date().toISOString();
  const clean: DiplomaTrack = stripUndefinedFields({
    ...track,
    id: track.id || makeId('dtrk'),
    name: (track.name || 'مسار تربوي').trim().slice(0, 160),
    code: track.code?.trim() ? track.code.trim().slice(0, 60) : (track.id || 'track').slice(0, 60),
    description: track.description?.trim() ? track.description.trim().slice(0, 600) : undefined,
    icon: track.icon?.trim() ? track.icon.trim().slice(0, 16) : undefined,
    color: track.color?.trim() ? track.color.trim().slice(0, 32) : '#0F766E',
    sortOrder: Math.min(1000, Math.max(0, Number(track.sortOrder) || 0)),
    active: track.active !== false,
    archived: Boolean(track.archived),
    createdAt: track.createdAt || now,
    updatedAt: now,
  });
  return persistDoc('diplomaTracks', clean.id, clean as unknown as Record<string, unknown>, `حفظ مسار: ${clean.name}`);
}

export async function deleteDiplomaTrackById(trackId: string, name: string) {
  return removeDoc('diplomaTracks', trackId, `حذف مسار: ${name}`);
}

export async function saveDiplomaCohort(cohort: DiplomaCohort) {
  const now = new Date().toISOString();
  const clean: DiplomaCohort = stripUndefinedFields({
    ...cohort,
    id: cohort.id || makeId('dcoh'),
    name: (cohort.name || 'دفعة دراسية').trim().slice(0, 160),
    academicYear: cohort.academicYear?.trim() ? cohort.academicYear.trim().slice(0, 60) : '2026 / 2027',
    description: cohort.description?.trim() ? cohort.description.trim().slice(0, 600) : undefined,
    trackIds: Array.isArray(cohort.trackIds) ? Array.from(new Set(cohort.trackIds)).slice(0, 40) : [],
    active: cohort.active !== false,
    archived: Boolean(cohort.archived),
    sortOrder: Math.min(1000, Math.max(0, Number(cohort.sortOrder) || 0)),
    createdAt: cohort.createdAt || now,
    updatedAt: now,
  });
  return persistDoc('diplomaCohorts', clean.id, clean as unknown as Record<string, unknown>, `حفظ دفعة: ${clean.name}`);
}

export async function deleteDiplomaCohortById(cohortId: string, name: string) {
  return removeDoc('diplomaCohorts', cohortId, `حذف دفعة: ${name}`);
}

export async function saveDiplomaCourse(course: DiplomaCourse) {
  const now = new Date().toISOString();
  const clean: DiplomaCourse = stripUndefinedFields({
    ...course,
    id: course.id || makeId('dcrs'),
    name: (course.name || 'مقرر تربوي').trim().slice(0, 160),
    description: course.description?.trim() ? course.description.trim().slice(0, 1000) : undefined,
    icon: course.icon?.trim() ? course.icon.trim().slice(0, 16) : undefined,
    accentColor: course.accentColor?.trim() ? course.accentColor.trim().slice(0, 32) : undefined,
    imageUrl: course.imageUrl?.trim() ? course.imageUrl.trim().slice(0, 1000) : undefined,
    courseType: (course.courseType || 'shared_core') as DiplomaCourseType,
    isShared: Boolean(course.isShared),
    trackIds: Array.isArray(course.trackIds) ? Array.from(new Set(course.trackIds)).slice(0, 30) : [],
    departmentIds: Array.isArray(course.departmentIds)
      ? Array.from(new Set(course.departmentIds)).slice(0, 50)
      : [],
    cohortIds: Array.isArray(course.cohortIds) ? Array.from(new Set(course.cohortIds)).slice(0, 40) : [],
    adminUid: course.adminUid?.trim() ? course.adminUid.trim().slice(0, 128) : undefined,
    adminName: course.adminName?.trim() ? course.adminName.trim().slice(0, 150) : undefined,
    sortOrder: Math.min(1000, Math.max(0, Number(course.sortOrder) || 0)),
    published: course.published !== false,
    archived: Boolean(course.archived),
    librarySections: Array.isArray(course.librarySections)
      ? Array.from(
          new Set(
            course.librarySections
              .map((s) => String(s || '').trim().slice(0, 120))
              .filter(Boolean)
          )
        ).slice(0, 40)
      : undefined,
    createdByUid: course.createdByUid || auth.currentUser?.uid || undefined,
    createdAt: course.createdAt || now,
    updatedAt: now,
  });
  return persistDoc('diplomaCourses', clean.id, clean as unknown as Record<string, unknown>, `حفظ مقرر: ${clean.name}`);
}

export async function deleteDiplomaCourseById(courseId: string, name: string) {
  return removeDoc('diplomaCourses', courseId, `حذف مقرر: ${name}`);
}

export async function reorderDiplomaCoursesBatch(courses: DiplomaCourse[]): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  courses.forEach((c, idx) => {
    const ref = doc(db, 'diplomaCourses', c.id);
    batch.update(ref, { sortOrder: idx + 1, updatedAt: now });
  });
  await batch.commit();
}

export async function seedDiplomaCurriculumIfNeeded(): Promise<{
  seededNow: boolean;
  tracks: DiplomaTrack[];
  cohorts: DiplomaCohort[];
  departments: DiplomaDepartment[];
  courses: DiplomaCourse[];
}> {
  const now = new Date().toISOString();
  const markerRef = doc(db, 'settings', 'diplomaSeed_v2');
  let markerExists = false;
  try {
    const markerSnap = await getDoc(markerRef);
    markerExists = markerSnap.exists();
  } catch {
    markerExists = false;
  }

  const [trSnap, cohSnap, deptSnap, crsSnap] = await Promise.all([
    getDocs(collection(db, 'diplomaTracks')).catch(() => null),
    getDocs(collection(db, 'diplomaCohorts')).catch(() => null),
    getDocs(collection(db, 'diplomaDepartments')).catch(() => null),
    getDocs(collection(db, 'diplomaCourses')).catch(() => null),
  ]);

  let tracks = trSnap ? trSnap.docs.map((d) => d.data() as DiplomaTrack) : [];
  let cohorts = cohSnap ? cohSnap.docs.map((d) => d.data() as DiplomaCohort) : [];
  let departments = deptSnap ? deptSnap.docs.map((d) => d.data() as DiplomaDepartment) : [];
  let courses = crsSnap ? crsSnap.docs.map((d) => d.data() as DiplomaCourse) : [];

  if (markerExists) {
    return {
      seededNow: false,
      tracks: tracks.sort((a, b) => a.sortOrder - b.sortOrder),
      cohorts: cohorts.sort((a, b) => a.sortOrder - b.sortOrder),
      departments: departments.sort((a, b) => a.sortOrder - b.sortOrder),
      courses: courses.sort((a, b) => a.sortOrder - b.sortOrder),
    };
  }

  const batch = writeBatch(db);
  const existingTrackIds = new Set(tracks.map((t) => t.id));
  for (const t of DEFAULT_DIPLOMA_TRACKS) {
    if (!existingTrackIds.has(t.id)) {
      const full: DiplomaTrack = { ...t, createdAt: now, updatedAt: now };
      batch.set(doc(db, 'diplomaTracks', full.id), stripUndefinedFields(full));
      tracks.push(full);
    }
  }

  if (!cohorts.some((c) => c.id === DEFAULT_DIPLOMA_COHORT.id)) {
    const fullCohort: DiplomaCohort = { ...DEFAULT_DIPLOMA_COHORT, createdAt: now, updatedAt: now };
    batch.set(doc(db, 'diplomaCohorts', fullCohort.id), stripUndefinedFields(fullCohort));
    cohorts.push(fullCohort);
  }

  const existingDeptIds = new Set(departments.map((d) => d.id));
  for (const d of DEFAULT_DIPLOMA_DEPARTMENTS) {
    if (!existingDeptIds.has(d.id)) {
      const fullDept: DiplomaDepartment = { ...d, createdAt: now, updatedAt: now };
      batch.set(doc(db, 'diplomaDepartments', fullDept.id), stripUndefinedFields(fullDept));
      departments.push(fullDept);
    }
  }

  const existingCourseIds = new Set(courses.map((c) => c.id));
  for (const c of DEFAULT_SHARED_DIPLOMA_COURSES) {
    if (!existingCourseIds.has(c.id)) {
      const fullCourse: DiplomaCourse = { ...c, createdAt: now, updatedAt: now };
      batch.set(doc(db, 'diplomaCourses', fullCourse.id), stripUndefinedFields(fullCourse));
      courses.push(fullCourse);
    }
  }

  batch.set(markerRef, {
    seededAt: now,
    version: 'v2',
    tracksCount: tracks.length,
    departmentsCount: departments.length,
    sharedCoursesCount: courses.filter((c) => c.isShared).length,
  });

  await batch.commit();
  return {
    seededNow: true,
    tracks: tracks.sort((a, b) => a.sortOrder - b.sortOrder),
    cohorts: cohorts.sort((a, b) => a.sortOrder - b.sortOrder),
    departments: departments.sort((a, b) => a.sortOrder - b.sortOrder),
    courses: courses.sort((a, b) => a.sortOrder - b.sortOrder),
  };
}

// ---------- Hierarchical Units & Lessons CRUD + Reorder/Duplicate/Move/Approve ----------
export async function saveDiplomaUnit(unit: DiplomaUnit): Promise<DiplomaUnit> {
  const now = new Date().toISOString();
  const clean: DiplomaUnit = stripUndefinedFields({
    ...unit,
    id: unit.id || makeId('dunt'),
    courseId: unit.courseId.trim().slice(0, 128),
    title: (unit.title || 'وحدة دراسية').trim().slice(0, 220),
    description: unit.description?.trim() ? unit.description.trim().slice(0, 1000) : undefined,
    sortOrder: Math.min(1000, Math.max(0, Number(unit.sortOrder) || 0)),
    approvalStatus: (unit.approvalStatus || 'approved') as DiplomaContentApprovalStatus,
    createdByUid: unit.createdByUid || auth.currentUser?.uid || undefined,
    createdByName: unit.createdByName || auth.currentUser?.displayName || undefined,
    approvedByUid: unit.approvedByUid,
    approvedByName: unit.approvedByName,
    createdAt: unit.createdAt || now,
    updatedAt: now,
  });
  await persistDoc('diplomaUnits', clean.id, clean as unknown as Record<string, unknown>, `حفظ وحدة: ${clean.title}`);
  return clean;
}

export async function deleteDiplomaUnitById(unitId: string, title: string) {
  return removeDoc('diplomaUnits', unitId, `حذف وحدة: ${title}`);
}

export async function reorderDiplomaUnitsBatch(units: DiplomaUnit[]): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  units.forEach((u, idx) => {
    batch.update(doc(db, 'diplomaUnits', u.id), { sortOrder: idx + 1, updatedAt: now });
  });
  await batch.commit();
}

export async function saveDiplomaLesson(lesson: DiplomaLesson): Promise<DiplomaLesson> {
  const now = new Date().toISOString();
  const clean: DiplomaLesson = stripUndefinedFields({
    ...lesson,
    id: lesson.id || makeId('dlsn'),
    courseId: lesson.courseId.trim().slice(0, 128),
    unitId: lesson.unitId.trim().slice(0, 128),
    title: (lesson.title || 'درس تعليمي').trim().slice(0, 220),
    sortOrder: Math.min(1000, Math.max(0, Number(lesson.sortOrder) || 0)),
    approvalStatus: (lesson.approvalStatus || 'approved') as DiplomaContentApprovalStatus,
    explanation: (lesson.explanation || '').slice(0, 120000),
    summary: lesson.summary?.trim() ? lesson.summary.trim().slice(0, 8000) : undefined,
    activitiesText: lesson.activitiesText?.trim() ? lesson.activitiesText.trim().slice(0, 8000) : undefined,
    exercisesText: lesson.exercisesText?.trim() ? lesson.exercisesText.trim().slice(0, 8000) : undefined,
    videoLinks: (lesson.videoLinks || []).map((v) => String(v).trim()).filter(Boolean).slice(0, 20),
    attachments: (lesson.attachments || []).slice(0, 30),
    linkedTaskIds: (lesson.linkedTaskIds || []).slice(0, 30),
    linkedExamIds: (lesson.linkedExamIds || []).slice(0, 30),
    createdByUid: lesson.createdByUid || auth.currentUser?.uid || undefined,
    createdByName: lesson.createdByName || auth.currentUser?.displayName || undefined,
    approvedByUid: lesson.approvedByUid,
    approvedByName: lesson.approvedByName,
    createdAt: lesson.createdAt || now,
    updatedAt: now,
  });
  await persistDoc('diplomaLessons', clean.id, clean as unknown as Record<string, unknown>, `حفظ درس: ${clean.title}`);
  return clean;
}

export async function deleteDiplomaLessonById(lessonId: string, title: string) {
  return removeDoc('diplomaLessons', lessonId, `حذف درس: ${title}`);
}

export async function reorderDiplomaLessonsBatch(lessons: DiplomaLesson[]): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  lessons.forEach((l, idx) => {
    batch.update(doc(db, 'diplomaLessons', l.id), { sortOrder: idx + 1, updatedAt: now });
  });
  await batch.commit();
}

export async function duplicateDiplomaLesson(
  lesson: DiplomaLesson,
  nextSortOrder: number
): Promise<DiplomaLesson> {
  const now = new Date().toISOString();
  const copy: DiplomaLesson = {
    ...lesson,
    id: makeId('dlsn'),
    title: `${lesson.title} (نسخة)`,
    sortOrder: nextSortOrder,
    createdAt: now,
    updatedAt: now,
  };
  return saveDiplomaLesson(copy);
}

export async function duplicateDiplomaUnit(
  unit: DiplomaUnit,
  lessonsInUnit: DiplomaLesson[],
  nextSortOrder: number
): Promise<{ unit: DiplomaUnit; lessons: DiplomaLesson[] }> {
  const now = new Date().toISOString();
  const newUnit = await saveDiplomaUnit({
    ...unit,
    id: makeId('dunt'),
    title: `${unit.title} (نسخة)`,
    sortOrder: nextSortOrder,
    createdAt: now,
    updatedAt: now,
  });
  const newLessons: DiplomaLesson[] = [];
  for (let i = 0; i < lessonsInUnit.length; i++) {
    const l = lessonsInUnit[i];
    const cloned = await saveDiplomaLesson({
      ...l,
      id: makeId('dlsn'),
      unitId: newUnit.id,
      sortOrder: i + 1,
      createdAt: now,
      updatedAt: now,
    });
    newLessons.push(cloned);
  }
  return { unit: newUnit, lessons: newLessons };
}

export async function moveDiplomaLessonToUnit(
  lesson: DiplomaLesson,
  targetUnitId: string,
  nextSortOrder: number
): Promise<DiplomaLesson> {
  return saveDiplomaLesson({
    ...lesson,
    unitId: targetUnitId,
    sortOrder: nextSortOrder,
    updatedAt: new Date().toISOString(),
  });
}

export async function transitionDiplomaApprovalStatus(params: {
  collectionName: 'diplomaUnits' | 'diplomaLessons' | 'diplomaSources' | 'diplomaQuestionBank';
  docId: string;
  approvalStatus: DiplomaContentApprovalStatus;
  approverUid: string;
  approverName: string;
}): Promise<void> {
  const now = new Date().toISOString();
  const updatePayload: Record<string, unknown> = {
    approvalStatus: params.approvalStatus,
    updatedAt: now,
  };
  if (params.approvalStatus === 'approved') {
    updatePayload.approvedByUid = params.approverUid;
    updatePayload.approvedByName = params.approverName;
  }
  await updateDoc(doc(db, params.collectionName, params.docId), updatePayload);
}

// ---------- Question Bank (7 Types) ----------
export async function saveDiplomaBankQuestion(q: DiplomaBankQuestion): Promise<DiplomaBankQuestion> {
  const now = new Date().toISOString();
  const clean: DiplomaBankQuestion = stripUndefinedFields({
    ...q,
    id: q.id || makeId('dbkq'),
    courseName: (q.courseName || 'عام').trim().slice(0, 140),
    questionType: (q.questionType || 'mcq') as DiplomaQuestionType,
    prompt: (q.prompt || '').trim().slice(0, 3000),
    options: Array.isArray(q.options) ? q.options.slice(0, 8) : undefined,
    correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : undefined,
    correctAnswer: q.correctAnswer?.trim() ? q.correctAnswer.trim().slice(0, 2000) : undefined,
    acceptedAnswers: Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers.slice(0, 20) : undefined,
    matchingPairs: Array.isArray(q.matchingPairs) ? q.matchingPairs.slice(0, 10) : undefined,
    orderingItems: Array.isArray(q.orderingItems) ? q.orderingItems.slice(0, 12) : undefined,
    rubric: q.rubric?.trim() ? q.rubric.trim().slice(0, 2000) : undefined,
    explanation: q.explanation?.trim() ? q.explanation.trim().slice(0, 3000) : undefined,
    focusTip: q.focusTip?.trim() ? q.focusTip.trim().slice(0, 1500) : undefined,
    difficulty: q.difficulty === 'easy' || q.difficulty === 'hard' ? q.difficulty : 'medium',
    marks: Math.min(100, Math.max(1, Number(q.marks) || 1)),
    approvalStatus: (q.approvalStatus || 'approved') as DiplomaContentApprovalStatus,
    createdByUid: q.createdByUid || auth.currentUser?.uid || '',
    createdByName: q.createdByName || auth.currentUser?.displayName || undefined,
    createdAt: q.createdAt || now,
    updatedAt: now,
  });
  await persistDoc('diplomaQuestionBank', clean.id, clean as unknown as Record<string, unknown>, `حفظ سؤال بنك الدبلومة`);
  return clean;
}

export async function deleteDiplomaBankQuestionById(questionId: string) {
  return removeDoc('diplomaQuestionBank', questionId, 'حذف سؤال من بنك الدبلومة');
}

export async function saveDiplomaSource(source: DiplomaSource) {
  const now = new Date().toISOString();
  const uid = source.createdByUid || auth.currentUser?.uid || '';
  const uName = source.createdByName || auth.currentUser?.displayName || 'عضو الدبلومة';
  const prevHistory = Array.isArray(source.revisionHistory) ? source.revisionHistory : [];
  const nextVersion = Math.max(1, Number(source.versionNumber) || prevHistory.length || 0) + (source.createdAt ? 1 : 0);
  const compactSnapshot = stripUndefinedFields({
    id: source.id,
    title: source.title,
    bookName: source.bookName,
    courseName: source.courseName,
    departmentId: source.departmentId,
    docCategory: source.docCategory,
    extractedText: (source.extractedText || '').slice(0, 18000),
    focusPoints: (source.focusPoints || []).slice(0, 30),
    approvalStatus: source.approvalStatus,
    approvedForExams: source.approvedForExams,
  });
  const revisionEntry: ContentRevisionEntry = {
    versionNumber: source.createdAt ? nextVersion : 1,
    editedAt: now,
    editorUid: auth.currentUser?.uid || uid || 'system',
    editorName: auth.currentUser?.displayName || uName,
    summary: source.createdAt ? `تحديث المرجع (الإصدار ${nextVersion})` : 'رفع وحفظ أولي للمرجع',
    snapshotJson: JSON.stringify(compactSnapshot),
  };
  const nextHistory = [...prevHistory.slice(-9), revisionEntry];

  const clean: DiplomaSource = stripUndefinedFields({
    ...source,
    title: (source.title || source.bookName || 'مرجع تربوي').trim().slice(0, 220),
    trackId: source.trackId?.trim() ? source.trackId.trim().slice(0, 128) : undefined,
    departmentId: source.departmentId?.trim() ? source.departmentId.trim().slice(0, 128) : undefined,
    departmentName: source.departmentName?.trim()
      ? source.departmentName.trim().slice(0, 140)
      : undefined,
    courseId: source.courseId?.trim() ? source.courseId.trim().slice(0, 128) : undefined,
    courseName: (source.courseName || 'أصول التربية').trim().slice(0, 140),
    unitId: source.unitId?.trim() ? source.unitId.trim().slice(0, 128) : undefined,
    lessonId: source.lessonId?.trim() ? source.lessonId.trim().slice(0, 128) : undefined,
    bookName: (source.bookName || source.title || 'كتاب الدبلومة').trim().slice(0, 200),
    folderSection: source.folderSection?.trim() ? source.folderSection.trim().slice(0, 160) : undefined,
    docCategory: (source.docCategory || 'book') as DiplomaDocCategory,
    resourceLink: source.resourceLink?.trim() ? source.resourceLink.trim().slice(0, 1000) : undefined,
    fileDataUrl:
      source.fileDataUrl && source.fileDataUrl.length <= 640000 ? source.fileDataUrl : undefined,
    fileName: source.fileName?.trim() ? source.fileName.trim().slice(0, 220) : undefined,
    fileMime: source.fileMime?.trim() ? source.fileMime.trim().slice(0, 100) : undefined,
    extractedText: (source.extractedText || '').slice(0, 240000),
    focusPoints: (source.focusPoints || []).slice(0, 100),
    preDiplomaEssentials: (source.preDiplomaEssentials || []).slice(0, 60),
    comparisons: (source.comparisons || []).slice(0, 40),
    citations: (source.citations || []).slice(0, 20),
    approvalStatus: source.approvalStatus || 'approved',
    approvedForExams:
      typeof source.approvedForExams === 'boolean'
        ? source.approvedForExams
        : (source.approvalStatus || 'approved') === 'approved',
    approvedByUid: source.approvedByUid,
    approvedByName: source.approvedByName,
    examApprovedByUid: source.examApprovedByUid,
    examApprovedByName: source.examApprovedByName,
    reviewedByUid: source.reviewedByUid,
    reviewedByName: source.reviewedByName,
    rejectionReason: source.rejectionReason?.trim()
      ? source.rejectionReason.trim().slice(0, 600)
      : undefined,
    versionNumber: source.createdAt ? nextVersion : 1,
    revisionHistory: nextHistory,
    createdByUid: uid || undefined,
    createdByName: uName.trim().slice(0, 150),
    createdAt: source.createdAt || now,
    updatedAt: now,
  });
  return persistDoc(
    'diplomaSources',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `حفظ مرجع الدبلومة: ${clean.title}`
  );
}

export async function reviewDiplomaStudentSource(params: {
  source: DiplomaSource;
  action: 'approve_read_only' | 'approve_for_exams' | 'toggle_exam_eligibility' | 'request_revision' | 'reject';
  rejectionReason?: string;
  reviewerUid: string;
  reviewerName: string;
}): Promise<DiplomaSource> {
  const now = new Date().toISOString();
  const s = params.source;
  let next: DiplomaSource;

  if (params.action === 'approve_read_only') {
    next = {
      ...s,
      approvalStatus: 'approved',
      approvedForExams: false,
      approvedByUid: params.reviewerUid,
      approvedByName: params.reviewerName,
      reviewedByUid: params.reviewerUid,
      reviewedByName: params.reviewerName,
      rejectionReason: undefined,
      revisionRequestedNote: undefined,
      updatedAt: now,
    };
  } else if (params.action === 'approve_for_exams') {
    next = {
      ...s,
      approvalStatus: 'approved',
      approvedForExams: true,
      approvedByUid: params.reviewerUid,
      approvedByName: params.reviewerName,
      examApprovedByUid: params.reviewerUid,
      examApprovedByName: params.reviewerName,
      reviewedByUid: params.reviewerUid,
      reviewedByName: params.reviewerName,
      rejectionReason: undefined,
      revisionRequestedNote: undefined,
      updatedAt: now,
    };
  } else if (params.action === 'toggle_exam_eligibility') {
    const nextExamAllowed = !(s.approvedForExams === true);
    next = {
      ...s,
      approvalStatus: 'approved',
      approvedForExams: nextExamAllowed,
      examApprovedByUid: nextExamAllowed ? params.reviewerUid : undefined,
      examApprovedByName: nextExamAllowed ? params.reviewerName : undefined,
      reviewedByUid: params.reviewerUid,
      reviewedByName: params.reviewerName,
      updatedAt: now,
    };
  } else if (params.action === 'request_revision') {
    next = {
      ...s,
      approvalStatus: 'needs_revision',
      approvedForExams: false,
      revisionRequestedNote: (params.rejectionReason || 'يرجى تعديل الملف وإعادة رفعه حسب ملاحظات الأدمن.').trim().slice(0, 600),
      rejectionReason: undefined,
      reviewedByUid: params.reviewerUid,
      reviewedByName: params.reviewerName,
      updatedAt: now,
    };
  } else {
    next = {
      ...s,
      approvalStatus: 'rejected',
      approvedForExams: false,
      rejectionReason: (params.rejectionReason || 'يرجى مراجعة المحتوى وإعادة الرفع').trim().slice(0, 600),
      reviewedByUid: params.reviewerUid,
      reviewedByName: params.reviewerName,
      updatedAt: now,
    };
  }

  const clean = stripUndefinedFields(next as unknown as Record<string, unknown>);
  await persistDoc(
    'diplomaSources',
    next.id,
    clean,
    `مراجعة مصدر الطالب: ${next.title} (${params.action})`
  );
  return next;
}

export async function deleteDiplomaSourceById(sourceId: string, title: string) {
  try {
    const snap = await getDoc(doc(db, 'diplomaSources', sourceId));
    const payload = snap.exists() ? (snap.data() as Record<string, unknown>) : { id: sourceId, title };
    await snapshotToRecycleBin({
      entityType: 'diploma_source',
      entityId: sourceId,
      title,
      subtitle: 'مرجع كليات / دبلومة',
      sourceCollection: 'diplomaSources',
      payload,
    });
  } catch {
    // ignore recycle bin warning
  }
  return removeDoc('diplomaSources', sourceId, `حذف مرجع الدبلومة: ${title}`);
}

export async function saveDiplomaExam(exam: DiplomaExam) {
  const now = new Date().toISOString();
  const uid = exam.createdByUid || auth.currentUser?.uid || '';
  const uName = exam.createdByName || auth.currentUser?.displayName || 'عضو الدبلومة';
  const clean: DiplomaExam = stripUndefinedFields({
    ...exam,
    title: (exam.title || 'امتحان الدبلومة التربوية').trim().slice(0, 220),
    trackId: exam.trackId?.trim() ? exam.trackId.trim().slice(0, 128) : undefined,
    departmentId: exam.departmentId?.trim() ? exam.departmentId.trim().slice(0, 128) : undefined,
    departmentName: exam.departmentName?.trim()
      ? exam.departmentName.trim().slice(0, 140)
      : undefined,
    courseId: exam.courseId?.trim() ? exam.courseId.trim().slice(0, 128) : undefined,
    courseName: (exam.courseName || 'أصول التربية').trim().slice(0, 140),
    unitId: exam.unitId?.trim() ? exam.unitId.trim().slice(0, 128) : undefined,
    lessonId: exam.lessonId?.trim() ? exam.lessonId.trim().slice(0, 128) : undefined,
    durationMinutes: Math.min(300, Math.max(1, Number(exam.durationMinutes) || 15)),
    questions: (exam.questions || []).slice(0, 120),
    richQuestions: Array.isArray(exam.richQuestions) ? exam.richQuestions.slice(0, 120) : undefined,
    questionTypes: Array.isArray(exam.questionTypes) ? exam.questionTypes.slice(0, 10) : undefined,
    sourceIds: (exam.sourceIds || []).slice(0, 30),
    includesMistakesCount: Math.max(0, Number(exam.includesMistakesCount) || 0),
    mode: exam.mode || 'standard',
    examOrigin: exam.examOrigin || 'official',
    examKind: exam.examKind || (exam.examOrigin === 'student_self' ? 'practice' : 'official'),
    totalMarks: typeof exam.totalMarks === 'number' ? Math.max(1, exam.totalMarks) : undefined,
    passingScorePct: typeof exam.passingScorePct === 'number' ? Math.min(100, Math.max(0, exam.passingScorePct)) : undefined,
    answerRevealPolicy: exam.answerRevealPolicy || 'immediate',
    isPrivate: Boolean(exam.isPrivate || exam.examOrigin === 'student_self'),
    allowedCohortIds: Array.isArray(exam.allowedCohortIds) ? exam.allowedCohortIds.slice(0, 40) : undefined,
    publishedToDept: exam.examOrigin === 'student_self' ? false : Boolean(exam.publishedToDept),
    startAt: exam.startAt?.trim() ? exam.startAt.trim().slice(0, 40) : undefined,
    openAt: exam.openAt?.trim() ? exam.openAt.trim().slice(0, 40) : undefined,
    closeAt: exam.closeAt?.trim() ? exam.closeAt.trim().slice(0, 40) : undefined,
    maxAttempts:
      typeof exam.maxAttempts === 'number' && exam.maxAttempts > 0
        ? Math.min(100, Math.round(exam.maxAttempts))
        : undefined,
    allowPause: typeof exam.allowPause === 'boolean' ? exam.allowPause : undefined,
    shuffleQuestions: typeof exam.shuffleQuestions === 'boolean' ? exam.shuffleQuestions : undefined,
    shuffleOptions: typeof exam.shuffleOptions === 'boolean' ? exam.shuffleOptions : undefined,
    randomSubsetCount:
      typeof exam.randomSubsetCount === 'number' && exam.randomSubsetCount > 0
        ? Math.min(120, Math.round(exam.randomSubsetCount))
        : undefined,
    sourceFolderFilter: exam.sourceFolderFilter?.trim() ? exam.sourceFolderFilter.trim().slice(0, 160) : undefined,
    isPastPaper: exam.isPastPaper ? true : undefined,
    examYear: exam.examYear?.trim() ? exam.examYear.trim().slice(0, 20) : undefined,
    examTerm: exam.examTerm?.trim() ? exam.examTerm.trim().slice(0, 40) : undefined,
    questionStyle: exam.questionStyle || undefined,
    instructions: exam.instructions?.trim() ? exam.instructions.trim().slice(0, 1500) : undefined,
    createdByRole: exam.createdByRole,
    createdByUid: uid || undefined,
    createdByName: uName.trim().slice(0, 150),
    createdAt: exam.createdAt || now,
    updatedAt: now,
  });
  return persistDoc(
    'diplomaExams',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `حفظ امتحان الدبلومة: ${clean.title}`
  );
}

export async function deleteDiplomaExamById(examId: string, title: string) {
  return removeDoc('diplomaExams', examId, `حذف امتحان الدبلومة: ${title}`);
}

export async function saveDiplomaMistake(mistake: DiplomaMistake) {
  const now = new Date().toISOString();
  const uid = mistake.ownerUid || auth.currentUser?.uid || '';
  const uName = mistake.ownerName || auth.currentUser?.displayName || 'عضو الدبلومة';
  const clean: DiplomaMistake = stripUndefinedFields({
    ...mistake,
    questionHash: mistake.questionHash || computeDiplomaQuestionHash(mistake.prompt),
    departmentId: mistake.departmentId?.trim()
      ? mistake.departmentId.trim().slice(0, 128)
      : undefined,
    departmentName: mistake.departmentName?.trim()
      ? mistake.departmentName.trim().slice(0, 140)
      : undefined,
    courseName: (mistake.courseName || 'أصول التربية').trim().slice(0, 140),
    prompt: (mistake.prompt || '').trim().slice(0, 2000),
    options: (mistake.options || []).slice(0, 4),
    correctIndex: Math.min(3, Math.max(0, Number(mistake.correctIndex) || 0)),
    correctAnswer: (mistake.correctAnswer || mistake.options?.[mistake.correctIndex] || 'غير محدد').slice(0, 1000),
    lastChosenAnswer: (mistake.lastChosenAnswer || 'لم يتم التظليل').slice(0, 1000),
    explanation: (mistake.explanation || '').slice(0, 3000),
    focusTip: (mistake.focusTip || '').slice(0, 1500),
    wrongCount: Math.max(1, Number(mistake.wrongCount) || 1),
    consecutiveCorrect: Math.max(0, Number(mistake.consecutiveCorrect) || 0),
    status: mistake.status || 'active_reminder',
    ownerUid: uid || undefined,
    ownerName: uName.trim().slice(0, 150),
    lastWrongAt: mistake.lastWrongAt || now,
    createdAt: mistake.createdAt || now,
    updatedAt: now,
  });
  return persistDoc(
    'diplomaMistakes',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `تحديث تنبيه خطأ الدبلومة`
  );
}

export async function deleteDiplomaMistakeById(mistakeId: string) {
  return removeDoc('diplomaMistakes', mistakeId, 'إزالة خطأ من بنك التذكير');
}

export async function recordDiplomaAttemptAndSyncMistakes(params: {
  exam: DiplomaExam;
  answers: Record<string, number>;
  flaggedIds: string[];
  durationUsedSeconds: number;
  existingMistakes: DiplomaMistake[];
  ownerUid?: string;
  ownerName?: string;
}): Promise<{
  attempt: DiplomaAttempt;
  updatedMistakes: DiplomaMistake[];
  newMistakesAdded: number;
  graduatedCount: number;
}> {
  const now = new Date().toISOString();
  const uid = params.ownerUid || auth.currentUser?.uid || '';
  const uName = params.ownerName || auth.currentUser?.displayName || 'عضو الدبلومة';
  const optionLabels = ['أ', 'ب', 'ج', 'د'];
  const breakdown = params.exam.questions.map((q) => {
    const chosenIdx = typeof params.answers[q.id] === 'number' ? params.answers[q.id] : null;
    const isCorrect = chosenIdx === q.correctIndex;
    const chosenAnswer =
      chosenIdx !== null && q.options[chosenIdx]
        ? `${optionLabels[chosenIdx] || ''}) ${q.options[chosenIdx]}`
        : 'لم يتم التظليل';
    const correctAnswer = `${optionLabels[q.correctIndex] || ''}) ${q.options[q.correctIndex] || q.correctAnswer}`;
    return {
      questionId: q.id,
      prompt: q.prompt,
      chosenIndex: chosenIdx,
      correctIndex: q.correctIndex,
      chosenAnswer,
      correctAnswer,
      isCorrect,
      explanation: q.explanation,
      focusTip: q.focusTip,
    };
  });

  const correctCount = breakdown.filter((b) => b.isCorrect).length;
  const totalQuestions = Math.max(1, params.exam.questions.length);
  const wrongCount = totalQuestions - correctCount;
  const scorePct = Math.round((correctCount / totalQuestions) * 100);
  const wrongQuestionIds = breakdown.filter((b) => !b.isCorrect).map((b) => b.questionId);
  const safeDuration = Math.max(0, Math.round(params.durationUsedSeconds));
  const averageSecondsPerQuestion = Math.round((safeDuration / totalQuestions) * 10) / 10;

  const attempt: DiplomaAttempt = stripUndefinedFields({
    id: makeId('datt'),
    examId: params.exam.id,
    examTitle: params.exam.title,
    departmentId: params.exam.departmentId,
    departmentName: params.exam.departmentName,
    courseName: params.exam.courseName,
    totalQuestions,
    correctCount,
    wrongCount,
    scorePct,
    durationUsedSeconds: safeDuration,
    averageSecondsPerQuestion,
    answers: params.answers,
    flaggedIds: params.flaggedIds.slice(0, 120),
    wrongQuestionIds,
    breakdown,
    ownerUid: uid || undefined,
    ownerName: uName.trim().slice(0, 150),
    createdAt: now,
  });

  await persistDoc(
    'diplomaAttempts',
    attempt.id,
    attempt as unknown as Record<string, unknown>,
    `تسليم امتحان بابل شيت: ${attempt.examTitle}`
  );
  if (uid) {
    void awardDiplomaPoints(uid, 10 + Math.round(scorePct / 10)).catch(() => {});
  }

  // Sync persistent mistake reminders scoped to this user's own mistakes list
  const mistakeMap = new Map<string, DiplomaMistake>();
  for (const m of params.existingMistakes) {
    mistakeMap.set(m.questionHash, m);
    mistakeMap.set(m.id, m);
  }

  let newMistakesAdded = 0;
  let graduatedCount = 0;
  const touchedMistakes: DiplomaMistake[] = [];

  for (let i = 0; i < params.exam.questions.length; i++) {
    const q = params.exam.questions[i];
    const b = breakdown[i];
    const qHash = computeDiplomaQuestionHash(q.prompt);
    const existing =
      (q.fromMistakeId ? mistakeMap.get(q.fromMistakeId) : undefined) || mistakeMap.get(qHash);

    if (!b.isCorrect) {
      if (existing) {
        const updated: DiplomaMistake = {
          ...existing,
          departmentId: existing.departmentId || params.exam.departmentId,
          departmentName: existing.departmentName || params.exam.departmentName,
          lastChosenAnswer: b.chosenAnswer,
          wrongCount: existing.wrongCount + 1,
          consecutiveCorrect: 0,
          status: 'active_reminder',
          ownerUid: existing.ownerUid || uid || undefined,
          ownerName: existing.ownerName || uName.trim().slice(0, 150),
          lastWrongAt: now,
          lastReviewedAt: now,
          updatedAt: now,
        };
        await saveDiplomaMistake(updated);
        touchedMistakes.push(updated);
      } else {
        const created: DiplomaMistake = {
          id: makeId('dmis'),
          questionHash: qHash,
          departmentId: params.exam.departmentId,
          departmentName: params.exam.departmentName,
          courseName: q.courseName || params.exam.courseName,
          bookName: q.bookName || params.exam.bookName || '',
          lessonName: q.lessonName || params.exam.lessonName || '',
          prompt: q.prompt,
          options: q.options.slice(0, 4),
          correctIndex: q.correctIndex,
          correctAnswer: q.options[q.correctIndex] || q.correctAnswer,
          lastChosenAnswer: b.chosenAnswer,
          explanation: q.explanation || '',
          focusTip: q.focusTip || `تذكر: ${q.options[q.correctIndex] || q.correctAnswer}`,
          wrongCount: 1,
          consecutiveCorrect: 0,
          status: 'active_reminder',
          pinned: true,
          ownerUid: uid || undefined,
          ownerName: uName.trim().slice(0, 150),
          lastWrongAt: now,
          lastReviewedAt: now,
          createdAt: now,
          updatedAt: now,
        };
        await saveDiplomaMistake(created);
        touchedMistakes.push(created);
        newMistakesAdded += 1;
      }
    } else if (existing && existing.status === 'active_reminder') {
      const nextConsecutive = existing.consecutiveCorrect + 1;
      const graduated = nextConsecutive >= 2;
      const updated: DiplomaMistake = {
        ...existing,
        consecutiveCorrect: nextConsecutive,
        status: graduated ? 'mastered' : 'active_reminder',
        lastReviewedAt: now,
        updatedAt: now,
      };
      if (graduated) graduatedCount += 1;
      await saveDiplomaMistake(updated);
      touchedMistakes.push(updated);
    }
  }

  return {
    attempt,
    updatedMistakes: touchedMistakes,
    newMistakesAdded,
    graduatedCount,
  };
}

export async function awardDiplomaPoints(
  uid: string,
  deltaPoints: number,
  meta?: {
    reason?: string;
    sourceType?: DiplomaPointLog['sourceType'];
    actorUid?: string;
    actorName?: string;
    updateStreak?: boolean;
  }
): Promise<{ nextPoints: number; newStreakDays?: number; streakBonusAwarded?: number }> {
  if (!uid || !navigator.onLine || deltaPoints === 0) {
    return { nextPoints: 0 };
  }
  try {
    const ref = doc(db, 'diplomaMembers', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { nextPoints: 0 };
    const data = snap.data() as DiplomaMember;
    const now = new Date();
    const nowIso = now.toISOString();
    const todayKey = nowIso.slice(0, 10);
    const yesterdayDate = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);

    let streakBonusAwarded = 0;
    let nextStreak = Number(data.studyStreakDays) || 0;
    let nextLastStreakDate = data.lastStreakDate;

    if (meta?.updateStreak !== false && data.lastStreakDate !== todayKey) {
      if (data.lastStreakDate === yesterdayDate) {
        nextStreak += 1;
      } else {
        nextStreak = 1;
      }
      nextLastStreakDate = todayKey;
      streakBonusAwarded = nextStreak >= 7 ? 10 : 5;
    }

    const totalDelta = Math.round(deltaPoints) + streakBonusAwarded;
    const nextPoints = Math.min(1000000, Math.max(0, (Number(data.points) || 0) + totalDelta));
    await updateDoc(ref, {
      points: nextPoints,
      studyStreakDays: nextStreak,
      ...(nextLastStreakDate ? { lastStreakDate: nextLastStreakDate } : {}),
      lastActiveAt: nowIso,
      updatedAt: nowIso,
    });

    if (meta?.reason) {
      const logId = makeId('dptl');
      const logItem: DiplomaPointLog = stripUndefinedFields({
        id: logId,
        targetUid: uid,
        targetName: data.displayName || 'طالب الدبلومة',
        departmentId: data.departmentId,
        deltaPoints: totalDelta,
        reason: meta.reason.trim().slice(0, 300),
        sourceType: meta.sourceType || 'exam',
        actorUid: meta.actorUid || uid,
        actorName: (meta.actorName || data.displayName || 'النظام').trim().slice(0, 150),
        createdAt: nowIso,
      });
      await setDoc(doc(db, 'diplomaPointLogs', logId), logItem).catch(() => {});
    }

    return { nextPoints, newStreakDays: nextStreak, streakBonusAwarded };
  } catch {
    return { nextPoints: 0 };
  }
}

export async function updateDiplomaMemberPermissions(
  member: DiplomaMember,
  adminPermissions: DiplomaAdminPermission[],
  scopeUpdates?: {
    role?: DiplomaMemberRole;
    trackId?: string;
    trackName?: string;
    departmentId?: string;
    departmentName?: string;
    cohortId?: string;
    cohortName?: string;
    assignedTrackIds?: string[];
    assignedDepartmentIds?: string[];
    assignedCourseIds?: string[];
  }
): Promise<DiplomaMember> {
  const updated: DiplomaMember = stripUndefinedFields({
    ...member,
    ...(scopeUpdates || {}),
    adminPermissions: Array.from(new Set(adminPermissions)).slice(0, 20),
    updatedAt: new Date().toISOString(),
  });
  await setDoc(doc(db, 'diplomaMembers', member.uid), updated);
  return updated;
}

export async function fetchDepartmentDiplomaAttempts(departmentId?: string): Promise<DiplomaAttempt[]> {
  try {
    const q = departmentId
      ? query(collection(db, 'diplomaAttempts'), where('departmentId', '==', departmentId))
      : collection(db, 'diplomaAttempts');
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as DiplomaAttempt)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function createDiplomaInvite(params: {
  displayName: string;
  notes?: string;
  assignedEmail?: string;
  phone?: string;
  memberRole?: DiplomaMemberRole;
  adminAccessMode?: DiplomaAdminAccessMode;
  adminExpiresAt?: string;
  trackId?: string;
  trackName?: string;
  departmentId?: string;
  departmentName?: string;
  cohortId?: string;
  cohortName?: string;
  universityName?: string;
  facultyName?: string;
  academicDepartment?: string;
  academicQualification?: string;
  selectedTeachingSubjects?: string[];
  sourceJoinRequestId?: string;
  assignedTrackIds?: string[];
  assignedDepartmentIds?: string[];
  assignedCourseIds?: string[];
  inviteMode?: 'single' | 'multi';
  maxUses?: number;
  expiresAt?: string;
  adminPermissions?: DiplomaAdminPermission[];
}): Promise<DiplomaInvite> {
  const num = Math.floor(100000 + Math.random() * 900000);
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  const inviteId = `DIP-${num}-${suffix}`;
  const cleanName = params.displayName.trim().slice(0, 150);
  const inviteMode = params.inviteMode === 'multi' ? 'multi' : 'single';
  const maxUses = inviteMode === 'multi' ? Math.min(5000, Math.max(0, Number(params.maxUses) || 50)) : 1;
  const resolvedRole: DiplomaMemberRole =
    params.memberRole === 'dept_admin' ||
    params.memberRole === 'track_admin' ||
    params.memberRole === 'course_admin'
      ? params.memberRole
      : params.adminAccessMode === 'full_diploma_director'
      ? 'track_admin'
      : 'member';
  const isAdminRole = resolvedRole !== 'member';
  const resolvedAccessMode: DiplomaAdminAccessMode | undefined = isAdminRole
    ? params.adminAccessMode === 'full_diploma_director'
      ? 'full_diploma_director'
      : 'scoped'
    : undefined;
  const resolvedPerms = isAdminRole
    ? resolvedAccessMode === 'full_diploma_director'
      ? [...ALL_DIPLOMA_ADMIN_PERMISSIONS]
      : params.adminPermissions && params.adminPermissions.length > 0
      ? Array.from(new Set(params.adminPermissions)).slice(0, 20)
      : undefined
    : undefined;
  const invite: DiplomaInvite = stripUndefinedFields({
    inviteId,
    displayName: cleanName,
    assignedEmail: params.assignedEmail?.trim() ? params.assignedEmail.trim().slice(0, 200) : undefined,
    phone: params.phone?.trim() ? params.phone.trim().slice(0, 30) : undefined,
    memberRole: resolvedRole,
    adminAccessMode: resolvedAccessMode,
    adminExpiresAt:
      isAdminRole && params.adminExpiresAt?.trim() ? params.adminExpiresAt.trim().slice(0, 40) : undefined,
    trackId: params.trackId?.trim() ? params.trackId.trim().slice(0, 128) : undefined,
    trackName: params.trackName?.trim() ? params.trackName.trim().slice(0, 160) : undefined,
    departmentId: params.departmentId?.trim() ? params.departmentId.trim().slice(0, 128) : undefined,
    departmentName: params.departmentName?.trim() ? params.departmentName.trim().slice(0, 140) : undefined,
    cohortId: params.cohortId?.trim() ? params.cohortId.trim().slice(0, 128) : undefined,
    cohortName: params.cohortName?.trim() ? params.cohortName.trim().slice(0, 160) : undefined,
    universityName: params.universityName?.trim() ? params.universityName.trim().slice(0, 160) : undefined,
    facultyName: params.facultyName?.trim() ? params.facultyName.trim().slice(0, 160) : undefined,
    academicDepartment: params.academicDepartment?.trim() ? params.academicDepartment.trim().slice(0, 160) : undefined,
    academicQualification: params.academicQualification?.trim() ? params.academicQualification.trim().slice(0, 120) : undefined,
    selectedTeachingSubjects: Array.isArray(params.selectedTeachingSubjects) && params.selectedTeachingSubjects.length > 0
      ? params.selectedTeachingSubjects.slice(0, 20)
      : undefined,
    sourceJoinRequestId: params.sourceJoinRequestId?.trim() ? params.sourceJoinRequestId.trim().slice(0, 128) : undefined,
    assignedTrackIds: Array.isArray(params.assignedTrackIds) ? params.assignedTrackIds.slice(0, 20) : undefined,
    assignedDepartmentIds: Array.isArray(params.assignedDepartmentIds) ? params.assignedDepartmentIds.slice(0, 30) : undefined,
    assignedCourseIds: Array.isArray(params.assignedCourseIds) ? params.assignedCourseIds.slice(0, 40) : undefined,
    inviteMode,
    maxUses,
    usedCount: 0,
    expiresAt: params.expiresAt?.trim() ? params.expiresAt.trim().slice(0, 40) : undefined,
    adminPermissions: resolvedPerms,
    notes: params.notes?.trim() ? params.notes.trim().slice(0, 500) : undefined,
    active: true,
    used: false,
    createdAt: new Date().toISOString(),
  });
  await setDoc(doc(db, 'diplomaInvites', inviteId), invite);
  return invite;
}

export async function toggleDiplomaInviteActive(
  invite: DiplomaInvite,
  active?: boolean
): Promise<DiplomaInvite> {
  const nextActive = typeof active === 'boolean' ? active : !invite.active;
  try {
    await updateDoc(doc(db, 'diplomaInvites', invite.inviteId), { active: nextActive });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `diplomaInvites/${invite.inviteId}`);
  }
  const updated: DiplomaInvite = { ...invite, active: nextActive };
  await upsertOfflineSnapshotRecord(
    'diplomaInvites',
    updated as unknown as Record<string, unknown>
  ).catch(() => {});
  return updated;
}

export async function deleteDiplomaInviteById(inviteId: string) {
  try {
    await deleteDoc(doc(db, 'diplomaInvites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `diplomaInvites/${inviteId}`);
  }
  await removeOfflineSnapshotRecord('diplomaInvites', inviteId).catch(() => {});
}

export async function toggleDiplomaMemberActive(member: DiplomaMember): Promise<DiplomaMember> {
  const updated: DiplomaMember = {
    ...member,
    active: !member.active,
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'diplomaMembers', member.uid), stripUndefinedFields(updated));
  return updated;
}

export async function removeDiplomaMemberById(uid: string) {
  await assertDiplomaDirectorOrOwnerAccess('حذف طالب أو عضو من الدبلومة التربوية');
  let memberTitle = uid;
  try {
    const snap = await getDoc(doc(db, 'diplomaMembers', uid));
    if (snap.exists()) {
      const mData = snap.data() as DiplomaMember;
      if ((mData.email || '').trim().toLowerCase() === OWNER_EMAIL.toLowerCase() && !isCurrentOwnerUser()) {
        throw new Error('لا يمكن حذف حساب المالك الرئيسي للمنصة.');
      }
      memberTitle = mData.displayName || uid;
      await snapshotToRecycleBin({
        entityType: 'diploma_member',
        entityId: uid,
        title: memberTitle,
        subtitle: mData.departmentName || mData.role || 'عضو دبلومة',
        sourceCollection: 'diplomaMembers',
        payload: snap.data() as Record<string, unknown>,
      });
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('المالك الرئيسي')) throw err;
  }
  try {
    await deleteDoc(doc(db, 'diplomaMembers', uid));
    await logSecurityAlert({
      category: 'role_change',
      severity: 'high',
      title: `حذف عضو من ركن الكليات: ${memberTitle}`,
      details: `تم نقل نسخة من سجل العضو إلى سلة المحذوفات السحابية وإزالة العضوية.`,
      targetId: uid,
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `diplomaMembers/${uid}`);
  }
}

export async function updateDiplomaMemberTrackAndRoleAsOwner(params: {
  member: DiplomaMember;
  trackId?: string;
  trackName?: string;
  departmentId?: string;
  departmentName?: string;
  cohortId?: string;
  cohortName?: string;
  assignedTrackIds?: string[];
  assignedDepartmentIds?: string[];
  assignedCourseIds?: string[];
  adminPermissions?: DiplomaAdminPermission[];
  adminAccessMode?: DiplomaAdminAccessMode;
  adminExpiresAt?: string | null;
  role: DiplomaMemberRole;
}): Promise<DiplomaMember> {
  const targetMode: DiplomaAdminAccessMode | undefined =
    params.adminAccessMode === 'full_diploma_director' ||
    params.member.adminAccessMode === 'full_diploma_director'
      ? 'full_diploma_director'
      : 'scoped';
  await assertDiplomaAdminManagementAccess(
    'تغيير مسار أو رتبة عضو الدبلومة التربوية',
    targetMode
  );
  if (
    (params.member.email || '').trim().toLowerCase() === OWNER_EMAIL.toLowerCase() &&
    !isCurrentOwnerUser()
  ) {
    throw new Error('لا يمكن تعديل صلاحيات المالك الرئيسي للمنصة.');
  }
  const now = new Date().toISOString();
  const isFullDirector = params.adminAccessMode === 'full_diploma_director' && params.role !== 'member';
  const nextRole: DiplomaMemberRole =
    params.role === 'dept_admin' ||
    params.role === 'track_admin' ||
    params.role === 'course_admin'
      ? params.role
      : isFullDirector
      ? 'track_admin'
      : 'member';
  const nextAccessMode: DiplomaAdminAccessMode | undefined =
    nextRole === 'member'
      ? undefined
      : isFullDirector
      ? 'full_diploma_director'
      : 'scoped';
  const resolvedPerms: DiplomaAdminPermission[] | undefined =
    nextRole === 'member'
      ? undefined
      : isFullDirector
      ? [...ALL_DIPLOMA_ADMIN_PERMISSIONS]
      : params.adminPermissions !== undefined
      ? Array.from(new Set(params.adminPermissions)).slice(0, 20)
      : params.member.adminPermissions && params.member.adminPermissions.length > 0
      ? params.member.adminPermissions
      : ['sources', 'exams', 'tasks', 'notices', 'qna'];
  const nextAdminExpiresAt: string | undefined =
    nextRole === 'member'
      ? undefined
      : params.adminExpiresAt === null
      ? undefined
      : params.adminExpiresAt !== undefined
      ? params.adminExpiresAt.trim()
        ? params.adminExpiresAt.trim().slice(0, 40)
        : undefined
      : params.member.adminExpiresAt;
  const updated: DiplomaMember = stripUndefinedFields({
    ...params.member,
    role: nextRole,
    adminAccessMode: nextAccessMode,
    adminExpiresAt: nextAdminExpiresAt,
    trackId: params.trackId?.trim() || undefined,
    trackName: params.trackName?.trim() || undefined,
    departmentId: params.departmentId?.trim() || undefined,
    departmentName: params.departmentName?.trim() || undefined,
    cohortId: params.cohortId?.trim() || undefined,
    cohortName: params.cohortName?.trim() || undefined,
    assignedTrackIds:
      nextRole === 'member'
        ? undefined
        : isFullDirector
        ? undefined
        : params.assignedTrackIds
        ? Array.from(new Set(params.assignedTrackIds)).slice(0, 20)
        : params.member.assignedTrackIds,
    assignedDepartmentIds:
      nextRole === 'member'
        ? undefined
        : isFullDirector
        ? undefined
        : params.assignedDepartmentIds
        ? Array.from(new Set(params.assignedDepartmentIds)).slice(0, 30)
        : params.member.assignedDepartmentIds,
    assignedCourseIds:
      nextRole === 'course_admin' && !isFullDirector
        ? params.assignedCourseIds
          ? Array.from(new Set(params.assignedCourseIds)).slice(0, 50)
          : params.member.assignedCourseIds
        : undefined,
    adminPermissions: resolvedPerms,
    updatedAt: now,
  });
  try {
    await setDoc(doc(db, 'diplomaMembers', updated.uid), updated);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `diplomaMembers/${updated.uid}`);
  }
  await logAudit(
    nextRole === 'member' ? 'تحديث مسار عضو الدبلومة' : 'تعيين/تحديث أدمن بالدبلومة',
    `تحديث "${updated.displayName}" إلى رتبة ${nextRole}${isFullDirector ? ' (مدير دبلوم كامل)' : ''}`,
    'diplomaMembers',
    updated.uid
  ).catch(() => {});
  await logSecurityAlert({
    category: 'role_change',
    severity: 'high',
    title: `تحديث رتبة عضو: ${updated.displayName}`,
    details: `الرتبة: ${nextRole}${isFullDirector ? ' (مدير دبلوم كامل الصلاحيات)' : ''} | القسم: ${updated.departmentName || 'الكل'}`,
    targetId: updated.uid,
  }).catch(() => {});
  return updated;
}

export interface StudentAccountIdentityLookup {
  uid?: string;
  email?: string;
  source?: 'userLinks' | 'portalInvites' | 'joinRequests' | 'diplomaMembers';
  existingTeacher?: AssistantTeacher | null;
  existingDiplomaMember?: DiplomaMember | null;
}

export async function lookupStudentAccountIdentity(
  student: Student,
  joinRequests: JoinRequest[] = [],
  existingDiplomaMembers: DiplomaMember[] = [],
  existingAssistants: AssistantTeacher[] = []
): Promise<StudentAccountIdentityLookup> {
  let foundUid: string | undefined;
  let foundEmail: string | undefined;
  let source: StudentAccountIdentityLookup['source'];

  try {
    const linkSnap = await getDocs(
      query(collection(db, 'userLinks'), where('studentId', '==', student.id))
    );
    if (!linkSnap.empty) {
      const link = linkSnap.docs[0].data() as UserLink;
      if (link.uid) {
        foundUid = link.uid;
        source = 'userLinks';
      }
    }
  } catch {
    // ignore offline/query issue
  }

  if (!foundUid) {
    try {
      const invSnap = await getDocs(
        query(collection(db, 'portalInvites'), where('studentId', '==', student.id))
      );
      for (const d of invSnap.docs) {
        const inv = d.data() as { claimedByUid?: string };
        if (inv.claimedByUid) {
          foundUid = inv.claimedByUid;
          source = 'portalInvites';
          break;
        }
      }
    } catch {
      // ignore
    }
  }

  if (!foundUid) {
    const normStuPhone = (student.studentPhone || student.parentPhone || '').replace(/\D+/g, '').slice(-10);
    const normStuName = normalizeArabicCompare(student.fullName);
    const matchedReq = joinRequests.find((r) => {
      if (!r.uid) return false;
      const rPhone = (r.studentPhone || r.parentPhone || '').replace(/\D+/g, '').slice(-10);
      if (normStuPhone && rPhone && normStuPhone === rPhone) return true;
      return Boolean(normStuName && normalizeArabicCompare(r.studentName) === normStuName);
    });
    if (matchedReq?.uid) {
      foundUid = matchedReq.uid;
      source = 'joinRequests';
    }
  }

  let matchedDip: DiplomaMember | null = null;
  if (foundUid) {
    matchedDip = existingDiplomaMembers.find((m) => m.uid === foundUid) || null;
  } else {
    const normStuPhone = (student.studentPhone || student.parentPhone || '').replace(/\D+/g, '').slice(-10);
    const normStuName = normalizeArabicCompare(student.fullName);
    matchedDip =
      existingDiplomaMembers.find((m) => {
        const mPhone = (m.phone || '').replace(/\D+/g, '').slice(-10);
        if (normStuPhone && mPhone && normStuPhone === mPhone) return true;
        return Boolean(normStuName && normalizeArabicCompare(m.displayName) === normStuName);
      }) || null;
    if (matchedDip) {
      foundUid = matchedDip.uid;
      foundEmail = matchedDip.email;
      source = 'diplomaMembers';
    }
  }

  let matchedTeacher: AssistantTeacher | null = null;
  if (foundUid) {
    matchedTeacher = existingAssistants.find((a) => a.uid === foundUid) || null;
    if (!matchedTeacher) {
      try {
        const tSnap = await getDoc(doc(db, 'teachers', foundUid));
        if (tSnap.exists()) {
          matchedTeacher = tSnap.data() as AssistantTeacher;
        }
      } catch {
        // ignore
      }
    }
    if (!matchedDip) {
      try {
        const dSnap = await getDoc(doc(db, 'diplomaMembers', foundUid));
        if (dSnap.exists()) {
          matchedDip = dSnap.data() as DiplomaMember;
        }
      } catch {
        // ignore
      }
    }
    foundEmail = foundEmail || matchedTeacher?.email || matchedDip?.email;
  }

  return {
    uid: foundUid,
    email: foundEmail,
    source,
    existingTeacher: matchedTeacher,
    existingDiplomaMember: matchedDip,
  };
}

export async function promoteUserToAdminAsOwner(params: {
  uid: string;
  displayName: string;
  email?: string;
  phone?: string;
  promoteDiploma?: {
    role: DiplomaMemberRole;
    adminAccessMode?: DiplomaAdminAccessMode;
    adminExpiresAt?: string | null;
    trackId?: string;
    trackName?: string;
    departmentId?: string;
    departmentName?: string;
    cohortId?: string;
    cohortName?: string;
    assignedTrackIds?: string[];
    assignedDepartmentIds?: string[];
    adminPermissions: DiplomaAdminPermission[];
    existingMember?: DiplomaMember | null;
  };
  promoteCenter?: {
    active: boolean;
    permissions: TeacherPermission[];
    scopedStages?: string[];
    scopedDivisionIds?: string[];
    allowDiplomaAccess?: boolean;
    existingTeacher?: AssistantTeacher | null;
  };
}): Promise<{
  diplomaMember?: DiplomaMember;
  assistantTeacher?: AssistantTeacher;
}> {
  if (params.promoteCenter) {
    assertOwnerAccess('تعيين طالب أو عضو لرتبة أدمن في السنتر');
  } else {
    await assertDiplomaAdminManagementAccess(
      'تعيين طالب أو عضو لرتبة أدمن في الدبلومة',
      params.promoteDiploma?.adminAccessMode ||
        params.promoteDiploma?.existingMember?.adminAccessMode
    );
  }
  const cleanUid = params.uid.trim();
  if (!cleanUid) {
    throw new Error('معرّف حساب المستخدم (UID) مطلوب لتفعيل رتبة الأدمن مباشرة.');
  }
  const now = new Date().toISOString();
  const cleanName = (params.displayName || 'أدمن').trim().slice(0, 150);
  const cleanEmail = (params.email || '').trim().toLowerCase().slice(0, 200);
  const cleanPhone = params.phone?.trim() ? params.phone.trim().slice(0, 30) : undefined;

  let savedDip: DiplomaMember | undefined;
  let savedTeacher: AssistantTeacher | undefined;

  if (params.promoteDiploma) {
    const existing = params.promoteDiploma.existingMember;
    const isFullDirector =
      params.promoteDiploma.adminAccessMode === 'full_diploma_director' &&
      params.promoteDiploma.role !== 'member';
    const nextRole: DiplomaMemberRole =
      params.promoteDiploma.role === 'track_admin' ||
      params.promoteDiploma.role === 'dept_admin' ||
      params.promoteDiploma.role === 'course_admin'
        ? params.promoteDiploma.role
        : isFullDirector
        ? 'track_admin'
        : 'member';
    const nextAccessMode: DiplomaAdminAccessMode | undefined =
      nextRole === 'member'
        ? undefined
        : isFullDirector
        ? 'full_diploma_director'
        : 'scoped';
    const nextPerms =
      nextRole === 'member'
        ? undefined
        : isFullDirector
        ? [...ALL_DIPLOMA_ADMIN_PERMISSIONS]
        : Array.from(new Set(params.promoteDiploma.adminPermissions)).slice(0, 20);
    const nextExpiresAt =
      nextRole === 'member'
        ? undefined
        : params.promoteDiploma.adminExpiresAt === null
        ? undefined
        : params.promoteDiploma.adminExpiresAt !== undefined
        ? params.promoteDiploma.adminExpiresAt.trim()
          ? params.promoteDiploma.adminExpiresAt.trim().slice(0, 40)
          : undefined
        : existing?.adminExpiresAt;
    savedDip = stripUndefinedFields<DiplomaMember>({
      ...(existing || {}),
      uid: cleanUid,
      displayName: cleanName,
      email: cleanEmail || existing?.email || undefined,
      phone: cleanPhone || existing?.phone || undefined,
      role: nextRole,
      adminAccessMode: nextAccessMode,
      adminExpiresAt: nextExpiresAt,
      trackId: params.promoteDiploma.trackId?.trim() || existing?.trackId || undefined,
      trackName: params.promoteDiploma.trackName?.trim() || existing?.trackName || undefined,
      departmentId: params.promoteDiploma.departmentId?.trim() || existing?.departmentId || undefined,
      departmentName: params.promoteDiploma.departmentName?.trim() || existing?.departmentName || undefined,
      cohortId: params.promoteDiploma.cohortId?.trim() || existing?.cohortId || undefined,
      cohortName: params.promoteDiploma.cohortName?.trim() || existing?.cohortName || undefined,
      assignedTrackIds: isFullDirector
        ? undefined
        : params.promoteDiploma.assignedTrackIds?.length
        ? Array.from(new Set(params.promoteDiploma.assignedTrackIds)).slice(0, 20)
        : existing?.assignedTrackIds,
      assignedDepartmentIds: isFullDirector
        ? undefined
        : params.promoteDiploma.assignedDepartmentIds?.length
        ? Array.from(new Set(params.promoteDiploma.assignedDepartmentIds)).slice(0, 30)
        : existing?.assignedDepartmentIds,
      adminPermissions: nextPerms,
      points: existing?.points ?? 10,
      active: true,
      inviteId: existing?.inviteId || 'owner_direct_grant',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'diplomaMembers', cleanUid), savedDip);
  }

  if (params.promoteCenter) {
    const existingT = params.promoteCenter.existingTeacher;
    const nextCenterPerms = Array.from(new Set(params.promoteCenter.permissions)).slice(0, 20);
    const allowDip =
      Boolean(params.promoteCenter.allowDiplomaAccess) || nextCenterPerms.includes('teacher_diploma');
    savedTeacher = stripUndefinedFields<AssistantTeacher>({
      uid: cleanUid,
      email: cleanEmail || existingT?.email || '',
      displayName: cleanName,
      role: 'assistant',
      active: params.promoteCenter.active,
      permissions: nextCenterPerms,
      scopedStages:
        params.promoteCenter.scopedStages && params.promoteCenter.scopedStages.length > 0
          ? params.promoteCenter.scopedStages.slice(0, 20)
          : undefined,
      scopedDivisionIds:
        params.promoteCenter.scopedDivisionIds && params.promoteCenter.scopedDivisionIds.length > 0
          ? params.promoteCenter.scopedDivisionIds.slice(0, 30)
          : undefined,
      allowDiplomaAccess: allowDip,
      createdAt: existingT?.createdAt || now,
    });
    await setDoc(doc(db, 'teachers', cleanUid), savedTeacher);
  }

  await logAudit(
    'تعيين/ترقية أدمن من صفحته',
    `ترقية "${cleanName}"${savedDip ? ` [دبلومة: ${savedDip.role}]` : ''}${savedTeacher ? ` [مساعد سنتر: ${savedTeacher.active ? 'نشط' : 'موقوف'}]` : ''}`,
    savedTeacher ? 'teachers' : 'diplomaMembers',
    cleanUid
  ).catch(() => {});

  await logSecurityAlert({
    category: 'role_change',
    severity: 'high',
    title: `ترقية/تعيين أدمن: ${cleanName}`,
    details: `${savedDip ? `دبلومة: ${savedDip.role}` : ''}${savedTeacher ? ` | مساعد سنتر (${(savedTeacher.permissions || []).length} صلاحية)` : ''}`.trim(),
    targetId: cleanUid,
  }).catch(() => {});

  return { diplomaMember: savedDip, assistantTeacher: savedTeacher };
}

export async function claimDiplomaInvite(params: {
  rawCode: string;
  userUid: string;
  userDisplayName?: string;
  userEmail?: string;
}): Promise<{ member: DiplomaMember; invite: DiplomaInvite }> {
  const inviteId = params.rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{4,128}$/.test(inviteId)) {
    throw new Error('صيغة كود دعوة الدبلومة غير صحيحة.');
  }
  const invRef = doc(db, 'diplomaInvites', inviteId);
  const invSnap = await getDoc(invRef);
  if (!invSnap.exists()) {
    throw new Error('كود دعوة الدبلومة غير موجود أو تم حذفه.');
  }
  const invite = invSnap.data() as DiplomaInvite;
  if (!invite.active) {
    throw new Error('تم إيقاف هذه الدعوة من إدارة الدبلومة.');
  }
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now()) {
    throw new Error('انتهت صلاحية رابط الدعوة. يرجى طلب رابط جديد.');
  }
  const isMulti = invite.inviteMode === 'multi';
  const prevUsedCount = Number(invite.usedCount) || 0;
  const maxUses = Number(invite.maxUses) || 0;
  if (!isMulti && invite.used) {
    if (invite.claimedByUid === params.userUid) {
      const existingSnap = await getDoc(doc(db, 'diplomaMembers', params.userUid));
      if (existingSnap.exists()) {
        const existingMember = existingSnap.data() as DiplomaMember;
        if (!existingMember.active) {
          throw new Error('تم إيقاف عضويتك مؤقتاً من إدارة الدبلومة.');
        }
        return { member: existingMember, invite };
      }
    }
    throw new Error('هذه الدعوة مستخدمة مسبقاً لحساب آخر.');
  }
  if (isMulti && maxUses > 0 && prevUsedCount >= maxUses) {
    throw new Error('اكتمل الحد الأقصى لاستخدام رابط الجماعة هذا.');
  }

  const now = new Date().toISOString();
  const baseName = isMulti
    ? (params.userDisplayName || invite.displayName || 'طالب الدبلومة')
    : (invite.displayName || params.userDisplayName || 'زميل الدبلومة');
  const memberName = baseName.trim().slice(0, 150);
  const resolvedRole: DiplomaMemberRole =
    invite.memberRole === 'dept_admin' ||
    invite.memberRole === 'track_admin' ||
    invite.memberRole === 'course_admin'
      ? invite.memberRole
      : invite.adminAccessMode === 'full_diploma_director'
      ? 'track_admin'
      : 'member';
  const isAdminRole = resolvedRole !== 'member';
  const resolvedAccessMode: DiplomaAdminAccessMode | undefined = isAdminRole
    ? invite.adminAccessMode === 'full_diploma_director'
      ? 'full_diploma_director'
      : 'scoped'
    : undefined;
  const resolvedEmail = (params.userEmail || invite.assignedEmail || '').trim().slice(0, 200) || undefined;
  const resolvedPhone = invite.phone?.trim() ? invite.phone.trim().slice(0, 30) : undefined;
  const member: DiplomaMember = stripUndefinedFields({
    uid: params.userUid,
    displayName: memberName,
    email: resolvedEmail,
    phone: resolvedPhone,
    role: resolvedRole,
    adminAccessMode: resolvedAccessMode,
    adminExpiresAt: isAdminRole && invite.adminExpiresAt ? invite.adminExpiresAt : undefined,
    trackId: invite.trackId || undefined,
    trackName: invite.trackName || undefined,
    departmentId: invite.departmentId || undefined,
    departmentName: invite.departmentName || undefined,
    cohortId: invite.cohortId || undefined,
    cohortName: invite.cohortName || undefined,
    universityName: invite.universityName || undefined,
    facultyName: invite.facultyName || undefined,
    academicDepartment: invite.academicDepartment || undefined,
    academicQualification: invite.academicQualification || undefined,
    selectedTeachingSubjects: invite.selectedTeachingSubjects,
    assignedTrackIds: invite.assignedTrackIds,
    assignedDepartmentIds: invite.assignedDepartmentIds,
    assignedCourseIds: invite.assignedCourseIds,
    adminPermissions:
      resolvedAccessMode === 'full_diploma_director'
        ? [...ALL_DIPLOMA_ADMIN_PERMISSIONS]
        : isAdminRole && invite.adminPermissions && invite.adminPermissions.length > 0
        ? invite.adminPermissions
        : undefined,
    points: 10,
    lastActiveAt: now,
    active: true,
    inviteId,
    notes: invite.notes || undefined,
    createdAt: now,
    updatedAt: now,
  });

  const batch = writeBatch(db);
  batch.set(doc(db, 'diplomaMembers', params.userUid), member);
  if (isMulti) {
    const nextCount = prevUsedCount + 1;
    const isNowExhausted = maxUses > 0 && nextCount >= maxUses;
    batch.update(invRef, {
      usedCount: nextCount,
      used: isNowExhausted,
      claimedByUid: params.userUid,
      claimedByName: (params.userDisplayName || memberName).trim().slice(0, 150),
    });
  } else {
    batch.update(invRef, {
      used: true,
      usedCount: 1,
      claimedByUid: params.userUid,
      claimedByName: (params.userDisplayName || memberName).trim().slice(0, 150),
    });
  }
  await batch.commit();

  if (invite.sourceJoinRequestId) {
    try {
      const reqRef = doc(db, 'diplomaJoinRequests', invite.sourceJoinRequestId);
      const reqSnap = await getDoc(reqRef);
      if (reqSnap.exists()) {
        const reqData = reqSnap.data() as DiplomaJoinRequest;
        const prevHist = Array.isArray(reqData.statusHistory) ? reqData.statusHistory : [];
        await updateDoc(reqRef, {
          uid: params.userUid,
          status: 'activated',
          activatedAt: now,
          updatedAt: now,
          statusHistory: [
            ...prevHist,
            {
              status: 'activated',
              changedAt: now,
              changedByUid: params.userUid,
              changedByName: memberName,
              note: `تم تفعيل العضوية باستخدام الكود ${inviteId}`,
            },
          ],
        }).catch(() => {});
      }
    } catch {
      // Request audit update is best-effort for member claiming
    }
  }

  return {
    member,
    invite: {
      ...invite,
      usedCount: isMulti ? prevUsedCount + 1 : 1,
      used: isMulti ? maxUses > 0 && prevUsedCount + 1 >= maxUses : true,
      claimedByUid: params.userUid,
      claimedByName: params.userDisplayName || memberName,
    },
  };
}

// ---------- Diploma Join Requests (7-Status Lifecycle, Guest + Auth Support) ----------
const GUEST_DIPLOMA_REQS_KEY = 'mr_aboo_guest_diploma_requests_v1';

export function loadGuestDiplomaJoinRequests(): DiplomaJoinRequest[] {
  try {
    const raw = localStorage.getItem(GUEST_DIPLOMA_REQS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiplomaJoinRequest[]) : [];
  } catch {
    return [];
  }
}

function saveGuestDiplomaJoinRequestLocal(req: DiplomaJoinRequest) {
  try {
    const existing = loadGuestDiplomaJoinRequests().filter((r) => r.id !== req.id);
    localStorage.setItem(GUEST_DIPLOMA_REQS_KEY, JSON.stringify([req, ...existing].slice(0, 10)));
  } catch {
    // ignore storage edge cases
  }
}

export async function submitDiplomaJoinRequest(
  req: Omit<DiplomaJoinRequest, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<DiplomaJoinRequest> {
  const now = new Date().toISOString();
  const uid = req.uid || auth.currentUser?.uid || '';
  const cleanName = (req.fullName || 'متقدم للدبلومة').trim().slice(0, 150);
  const cleanPhone = normalizePhoneDigits(req.phone || '').slice(0, 30) || (req.phone || '').trim().slice(0, 30);
  const cleanWa = normalizePhoneDigits(req.whatsappPhone || cleanPhone).slice(0, 30) || cleanPhone;
  const cleanTeachingSubjects = Array.isArray(req.selectedTeachingSubjects)
    ? req.selectedTeachingSubjects.slice(0, 20)
    : [];

  // Deduplication check for guest submissions in same browser
  if (!uid) {
    const recentLocal = loadGuestDiplomaJoinRequests().find(
      (r) =>
        r.status !== 'rejected' &&
        (r.whatsappPhone === cleanWa || r.phone === cleanPhone) &&
        normalizeArabicCompare(r.fullName) === normalizeArabicCompare(cleanName) &&
        r.trackId === req.trackId
    );
    if (recentLocal && Date.now() - new Date(recentLocal.createdAt).getTime() < 5 * 60 * 1000) {
      throw new Error('تم إرسال هذا الطلب بالفعل منذ لحظات! يمكنك متابعة حالة الطلب أو استلام كود التفعيل على واتساب.');
    }
  }

  // Enforce single non-rejected request per signed-in user UID
  if (uid && navigator.onLine) {
    try {
      const existingSnap = await getDocs(
        query(collection(db, 'diplomaJoinRequests'), where('uid', '==', uid))
      );
      const activeExisting = existingSnap.docs
        .map((d) => d.data() as DiplomaJoinRequest)
        .filter((r) => r.status === 'needs_info')
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      if (activeExisting) {
        const prevHist = Array.isArray(activeExisting.statusHistory) ? activeExisting.statusHistory : [];
        const updatedSingle: DiplomaJoinRequest = stripUndefinedFields({
          ...activeExisting,
          applicantType: req.applicantType || activeExisting.applicantType || 'student',
          academicTitle: req.academicTitle?.trim()
            ? req.academicTitle.trim().slice(0, 120)
            : activeExisting.academicTitle,
          requestedRole: req.requestedRole || activeExisting.requestedRole,
          specialtyBio: req.specialtyBio?.trim()
            ? req.specialtyBio.trim().slice(0, 600)
            : activeExisting.specialtyBio,
          fullName: cleanName,
          email: req.email?.trim() ? req.email.trim().slice(0, 200) : activeExisting.email,
          phone: cleanPhone || activeExisting.phone,
          whatsappPhone: cleanWa || activeExisting.whatsappPhone,
          trackId: req.trackId.trim().slice(0, 128),
          trackName: req.trackName.trim().slice(0, 160),
          departmentId: req.departmentId.trim().slice(0, 128),
          departmentName: req.departmentName.trim().slice(0, 160),
          cohortId: req.cohortId?.trim() ? req.cohortId.trim().slice(0, 128) : activeExisting.cohortId,
          cohortName: req.cohortName?.trim() ? req.cohortName.trim().slice(0, 160) : activeExisting.cohortName,
          universityCategory: req.universityCategory || activeExisting.universityCategory,
          universityName: req.universityName?.trim()
            ? req.universityName.trim().slice(0, 120)
            : activeExisting.universityName,
          facultyName: req.facultyName?.trim()
            ? req.facultyName.trim().slice(0, 120)
            : activeExisting.facultyName,
          diplomaGrantingCollege: req.diplomaGrantingCollege?.trim()
            ? req.diplomaGrantingCollege.trim().slice(0, 160)
            : activeExisting.diplomaGrantingCollege || 'كلية التربية — جامعة دمنهور (بنين وبنات)',
          academicDepartment: req.academicDepartment?.trim()
            ? req.academicDepartment.trim().slice(0, 140)
            : activeExisting.academicDepartment,
          unknownDepartmentFlag: req.unknownDepartmentFlag ?? activeExisting.unknownDepartmentFlag,
          academicQualification: req.academicQualification?.trim()
            ? req.academicQualification.trim().slice(0, 120)
            : activeExisting.academicQualification,
          selectedTeachingSubjects:
            cleanTeachingSubjects.length > 0 ? cleanTeachingSubjects : activeExisting.selectedTeachingSubjects,
          requestedCourseIds:
            Array.isArray(req.requestedCourseIds) && req.requestedCourseIds.length > 0
              ? req.requestedCourseIds.slice(0, 40)
              : activeExisting.requestedCourseIds,
          notes: req.notes?.trim() ? req.notes.trim().slice(0, 1000) : activeExisting.notes,
          status: 'under_review',
          statusHistory: [
            ...prevHist,
            {
              status: 'under_review',
              changedAt: now,
              changedByUid: uid,
              changedByName: cleanName,
              note: 'تحديث بيانات طلب الالتحاق وإعادة الإرسال للمراجعة',
            },
          ],
          updatedAt: now,
        });
        await setDoc(doc(db, 'diplomaJoinRequests', updatedSingle.id), updatedSingle);
        return updatedSingle;
      }
    } catch {
      // fall through to new request write
    }
  }

  const id = makeId('dreq');
  const initialHistory: DiplomaRegistrationStatusHistoryItem[] = [
    stripUndefinedFields({
      status: 'new',
      changedAt: now,
      ...(uid ? { changedByUid: uid } : {}),
      changedByName: cleanName,
      note: req.unknownDepartmentFlag
        ? 'طلب جديد — اختيار «قسم غير موجود» بانتظار المراجعة اليدوية'
        : 'تم استلام طلب الالتحاق بالدبلوم التربوي',
    }),
  ];
  const clean: DiplomaJoinRequest = stripUndefinedFields({
    ...req,
    id,
    ...(uid ? { uid } : {}),
    applicantType: req.applicantType === 'faculty_admin' ? 'faculty_admin' : 'student',
    academicTitle: req.academicTitle?.trim() ? req.academicTitle.trim().slice(0, 120) : undefined,
    requestedRole: req.requestedRole,
    specialtyBio: req.specialtyBio?.trim() ? req.specialtyBio.trim().slice(0, 600) : undefined,
    fullName: cleanName,
    email: req.email?.trim() ? req.email.trim().slice(0, 200) : undefined,
    phone: cleanPhone,
    whatsappPhone: cleanWa,
    diplomaFlag: req.diplomaFlag !== false,
    trackId: req.trackId.trim().slice(0, 128),
    trackName: req.trackName.trim().slice(0, 160),
    departmentId: req.departmentId.trim().slice(0, 128),
    departmentName: req.departmentName.trim().slice(0, 160),
    cohortId: req.cohortId?.trim() ? req.cohortId.trim().slice(0, 128) : undefined,
    cohortName: req.cohortName?.trim() ? req.cohortName.trim().slice(0, 160) : undefined,
    universityCategory: req.universityCategory,
    universityName: req.universityName?.trim() ? req.universityName.trim().slice(0, 120) : undefined,
    facultyName: req.facultyName?.trim() ? req.facultyName.trim().slice(0, 120) : undefined,
    diplomaGrantingCollege: req.diplomaGrantingCollege?.trim()
      ? req.diplomaGrantingCollege.trim().slice(0, 160)
      : 'كلية التربية — جامعة دمنهور (بنين وبنات)',
    academicDepartment: req.academicDepartment?.trim() ? req.academicDepartment.trim().slice(0, 140) : undefined,
    unknownDepartmentFlag: Boolean(req.unknownDepartmentFlag),
    academicQualification: req.academicQualification?.trim() ? req.academicQualification.trim().slice(0, 120) : undefined,
    selectedTeachingSubjects: cleanTeachingSubjects,
    requestedCourseIds: Array.isArray(req.requestedCourseIds) ? req.requestedCourseIds.slice(0, 40) : [],
    notes: req.notes?.trim() ? req.notes.trim().slice(0, 1000) : undefined,
    status: 'new',
    statusHistory: initialHistory,
    createdAt: now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaJoinRequests', clean.id), clean);
  if (!uid) {
    saveGuestDiplomaJoinRequestLocal(clean);
  }
  return clean;
}

export async function fetchOwnDiplomaJoinRequests(uid: string): Promise<DiplomaJoinRequest[]> {
  if (!uid) return [];
  try {
    const snap = await getDocs(query(collection(db, 'diplomaJoinRequests'), where('uid', '==', uid)));
    return snap.docs
      .map((d) => d.data() as DiplomaJoinRequest)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function updateOwnNeedsInfoDiplomaJoinRequest(
  request: DiplomaJoinRequest,
  updates: Partial<
    Pick<
      DiplomaJoinRequest,
      'fullName' | 'phone' | 'whatsappPhone' | 'trackId' | 'trackName' | 'departmentId' | 'departmentName' | 'cohortId' | 'cohortName' | 'universityCategory' | 'universityName' | 'facultyName' | 'diplomaGrantingCollege' | 'academicDepartment' | 'unknownDepartmentFlag' | 'academicQualification' | 'academicTitle' | 'requestedRole' | 'specialtyBio' | 'selectedTeachingSubjects' | 'requestedCourseIds' | 'notes'
    >
  >
): Promise<DiplomaJoinRequest> {
  const now = new Date().toISOString();
  const prevHist = Array.isArray(request.statusHistory) ? request.statusHistory : [];
  const updated: DiplomaJoinRequest = stripUndefinedFields({
    ...request,
    ...updates,
    status: 'under_review',
    statusHistory: [
      ...prevHist,
      {
        status: 'under_review',
        changedAt: now,
        changedByUid: request.uid,
        changedByName: updates.fullName || request.fullName,
        note: 'أعاد المتقدم استكمال البيانات المطلوبة',
      },
    ],
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaJoinRequests', updated.id), updated);
  return updated;
}

export async function revokeAndReissueDiplomaRequestCode(params: {
  request: DiplomaJoinRequest;
  reviewerUid: string;
  reviewerName: string;
  expiresInDays?: number;
  note?: string;
}): Promise<{ request: DiplomaJoinRequest; newInvite: DiplomaInvite }> {
  const now = new Date().toISOString();
  if (params.request.issuedInviteCode) {
    try {
      await updateDoc(doc(db, 'diplomaInvites', params.request.issuedInviteCode), {
        active: false,
        revokedAt: now,
        revokedByUid: params.reviewerUid,
      });
    } catch {
      // Prior code may already be deleted or revoked
    }
  }
  const expiresAt =
    params.expiresInDays && params.expiresInDays > 0
      ? new Date(Date.now() + params.expiresInDays * 86400_000).toISOString()
      : undefined;

  const newInvite = await createDiplomaInvite({
    displayName: params.request.fullName,
    assignedEmail: params.request.email,
    phone: params.request.whatsappPhone || params.request.phone,
    memberRole: 'member',
    trackId: params.request.trackId,
    trackName: params.request.trackName,
    departmentId: params.request.departmentId,
    departmentName: params.request.departmentName,
    cohortId: params.request.cohortId,
    cohortName: params.request.cohortName,
    universityName: params.request.universityName,
    facultyName: params.request.facultyName,
    academicDepartment: params.request.academicDepartment,
    academicQualification: params.request.academicQualification,
    selectedTeachingSubjects: params.request.selectedTeachingSubjects,
    sourceJoinRequestId: params.request.id,
    assignedCourseIds: params.request.requestedCourseIds,
    inviteMode: 'single',
    expiresAt,
    notes: params.note || `إعادة إصدار كود تفعيل لـ ${params.request.fullName}`,
  });

  const prevHist = Array.isArray(params.request.statusHistory) ? params.request.statusHistory : [];
  const updatedReq: DiplomaJoinRequest = stripUndefinedFields({
    ...params.request,
    status: 'code_issued',
    issuedInviteCode: newInvite.inviteId,
    activationExpiresAt: expiresAt,
    revokedAt: params.request.issuedInviteCode ? now : params.request.revokedAt,
    reviewedByUid: params.reviewerUid,
    reviewedByName: params.reviewerName,
    statusHistory: [
      ...prevHist,
      {
        status: 'code_issued',
        changedAt: now,
        changedByUid: params.reviewerUid,
        changedByName: params.reviewerName,
        note: params.request.issuedInviteCode
          ? `إلغاء الكود السابق (${params.request.issuedInviteCode}) وإصدار كود جديد (${newInvite.inviteId})`
          : `إصدار كود تفعيل فريد (${newInvite.inviteId})`,
      },
    ],
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaJoinRequests', updatedReq.id), updatedReq);
  return { request: updatedReq, newInvite };
}

export async function transitionDiplomaJoinRequest(params: {
  request: DiplomaJoinRequest;
  nextStatus: DiplomaJoinRequestStatus;
  reviewerUid: string;
  reviewerName: string;
  adminNotes?: string;
  expiresInDays?: number;
  approvedMemberRole?: DiplomaMemberRole;
  approvedAccessMode?: DiplomaAdminAccessMode;
  approvedPermissions?: DiplomaAdminPermission[];
  approvedTrackIds?: string[];
  approvedDepartmentIds?: string[];
}): Promise<{ request: DiplomaJoinRequest; generatedInvite?: DiplomaInvite; memberActivated?: DiplomaMember }> {
  const now = new Date().toISOString();
  let issuedInviteCode = params.request.issuedInviteCode;
  let generatedInvite: DiplomaInvite | undefined;
  let memberActivated: DiplomaMember | undefined;
  let finalStatus: DiplomaJoinRequestStatus = params.nextStatus;
  const expiresAt =
    params.expiresInDays && params.expiresInDays > 0
      ? new Date(Date.now() + params.expiresInDays * 86400_000).toISOString()
      : params.request.activationExpiresAt;

  const effectiveRole: DiplomaMemberRole = params.approvedMemberRole || 'member';
  const effectiveAccessMode: DiplomaAdminAccessMode | undefined =
    effectiveRole !== 'member' ? params.approvedAccessMode || 'scoped' : undefined;
  const effectivePerms: DiplomaAdminPermission[] | undefined =
    effectiveRole !== 'member'
      ? effectiveAccessMode === 'full_diploma_director'
        ? [...ALL_DIPLOMA_ADMIN_PERMISSIONS]
        : params.approvedPermissions || ['sources', 'exams', 'tasks', 'notices']
      : undefined;

  if (params.nextStatus === 'approved' || params.nextStatus === 'code_issued') {
    if (!issuedInviteCode) {
      generatedInvite = await createDiplomaInvite({
        displayName: params.request.fullName,
        assignedEmail: params.request.email,
        phone: params.request.whatsappPhone || params.request.phone,
        memberRole: effectiveRole,
        adminAccessMode: effectiveAccessMode,
        adminPermissions: effectivePerms,
        trackId: params.request.trackId,
        trackName: params.request.trackName,
        departmentId: params.request.departmentId,
        departmentName: params.request.departmentName,
        assignedTrackIds: params.approvedTrackIds?.length
          ? params.approvedTrackIds
          : effectiveRole !== 'member' && params.request.trackId
          ? [params.request.trackId]
          : undefined,
        assignedDepartmentIds: params.approvedDepartmentIds?.length
          ? params.approvedDepartmentIds
          : effectiveRole === 'dept_admin' && params.request.departmentId
          ? [params.request.departmentId]
          : undefined,
        cohortId: params.request.cohortId,
        cohortName: params.request.cohortName,
        universityName: params.request.universityName,
        facultyName: params.request.facultyName,
        academicDepartment: params.request.academicDepartment,
        academicQualification: params.request.academicQualification,
        selectedTeachingSubjects: params.request.selectedTeachingSubjects,
        sourceJoinRequestId: params.request.id,
        assignedCourseIds: params.request.requestedCourseIds,
        inviteMode: 'single',
        expiresAt,
        notes:
          params.request.applicantType === 'faculty_admin'
            ? `اعتماد دكتور / معيد / أدمن: ${params.request.academicTitle || ''} — ${params.request.fullName}`
            : `قبول طلب التحاق (${params.request.fullName})`,
      });
      issuedInviteCode = generatedInvite.inviteId;
    }
    if (params.nextStatus === 'approved' && !params.request.uid) {
      finalStatus = 'code_issued';
    }

    if (params.request.uid) {
      memberActivated = stripUndefinedFields<DiplomaMember>({
        uid: params.request.uid,
        displayName: params.request.fullName,
        email: params.request.email,
        phone: (params.request.whatsappPhone || params.request.phone)?.trim()?.slice(0, 30) || undefined,
        role: effectiveRole,
        ...(effectiveAccessMode ? { adminAccessMode: effectiveAccessMode } : {}),
        ...(effectivePerms ? { adminPermissions: effectivePerms } : {}),
        ...(params.approvedTrackIds?.length
          ? { assignedTrackIds: params.approvedTrackIds }
          : effectiveRole !== 'member' && params.request.trackId
          ? { assignedTrackIds: [params.request.trackId] }
          : {}),
        ...(params.approvedDepartmentIds?.length
          ? { assignedDepartmentIds: params.approvedDepartmentIds }
          : effectiveRole === 'dept_admin' && params.request.departmentId
          ? { assignedDepartmentIds: [params.request.departmentId] }
          : {}),
        trackId: params.request.trackId,
        trackName: params.request.trackName,
        departmentId: params.request.departmentId,
        departmentName: params.request.departmentName,
        cohortId: params.request.cohortId,
        cohortName: params.request.cohortName,
        universityName: params.request.universityName,
        facultyName: params.request.facultyName,
        academicDepartment: params.request.academicDepartment,
        academicQualification: params.request.academicQualification,
        selectedTeachingSubjects: params.request.selectedTeachingSubjects,
        assignedCourseIds: params.request.requestedCourseIds,
        points: 10,
        lastActiveAt: now,
        active: true,
        inviteId: issuedInviteCode,
        notes: params.request.academicTitle ? `الصفة: ${params.request.academicTitle}` : undefined,
        createdAt: now,
        updatedAt: now,
      });
      await setDoc(doc(db, 'diplomaMembers', params.request.uid), memberActivated);
      finalStatus = 'activated';
      if (generatedInvite) {
        await updateDoc(doc(db, 'diplomaInvites', generatedInvite.inviteId), {
          used: true,
          usedCount: 1,
          claimedByUid: params.request.uid,
          claimedByName: params.request.fullName,
        }).catch(() => {});
      }
      await sendScopedDiplomaNotification({
        recipientUid: params.request.uid,
        departmentId: params.request.departmentId,
        trackId: params.request.trackId,
        kind: 'join_request',
        title: 'تم قبول طلب انضمامك للدبلومة التربوية',
        body: `تم تفعيل عضويتك في ${params.request.departmentName} وإصدار الكود الخاص بك: ${issuedInviteCode}`,
        linkTab: 'home',
      }).catch(() => {});
    }
  } else if (params.nextStatus === 'rejected' && issuedInviteCode) {
    try {
      await updateDoc(doc(db, 'diplomaInvites', issuedInviteCode), {
        active: false,
        revokedAt: now,
        revokedByUid: params.reviewerUid,
      });
    } catch {
      // ignore if invite missing
    }
  } else if (params.request.uid && (params.nextStatus === 'needs_info' || params.nextStatus === 'rejected')) {
    await sendScopedDiplomaNotification({
      recipientUid: params.request.uid,
      kind: 'join_request',
      title:
        params.nextStatus === 'needs_info'
          ? 'طلبك يحتاج استكمال بيانات'
          : 'تحديث بخصوص طلب الانضمام للدبلومة',
      body: params.adminNotes || 'يرجى مراجعة حالة الطلب من شاشة التسجيل.',
    }).catch(() => {});
  }

  const prevHist = Array.isArray(params.request.statusHistory) ? params.request.statusHistory : [];
  const updatedReq: DiplomaJoinRequest = stripUndefinedFields({
    ...params.request,
    status: finalStatus,
    adminNotes: params.adminNotes?.trim() ? params.adminNotes.trim().slice(0, 1000) : params.request.adminNotes,
    reviewedByUid: params.reviewerUid,
    reviewedByName: params.reviewerName,
    issuedInviteCode,
    activationExpiresAt: expiresAt,
    activatedAt: finalStatus === 'activated' ? now : params.request.activatedAt,
    statusHistory: [
      ...prevHist,
      {
        status: finalStatus,
        changedAt: now,
        changedByUid: params.reviewerUid,
        changedByName: params.reviewerName,
        note: params.adminNotes?.trim() || (issuedInviteCode ? `كود التفعيل: ${issuedInviteCode}` : undefined),
      },
    ],
    updatedAt: now,
  });

  await setDoc(doc(db, 'diplomaJoinRequests', updatedReq.id), updatedReq);
  return { request: updatedReq, generatedInvite, memberActivated };
}

export async function sendDiplomaChatMessage(params: {
  senderUid: string;
  senderName: string;
  senderRole: 'owner' | 'dept_admin' | 'track_admin' | 'course_admin' | 'member';
  departmentId?: string;
  departmentName?: string;
  text: string;
  courseName?: string;
  attachmentType?: 'source' | 'exam';
  attachmentId?: string;
  attachmentTitle?: string;
  disabledChatDepartmentIds?: string[];
}): Promise<DiplomaChatMessage> {
  const deptKey = params.departmentId?.trim() || 'dept_general';
  if (
    params.senderRole !== 'owner' &&
    Array.isArray(params.disabledChatDepartmentIds) &&
    params.disabledChatDepartmentIds.includes(deptKey)
  ) {
    throw new Error('تم تعطيل المحادثة لهذا القسم مؤقتاً بواسطة المالك.');
  }
  const now = new Date().toISOString();
  const id = makeId('dmsg');
  const msg: DiplomaChatMessage = stripUndefinedFields({
    id,
    departmentId: params.departmentId?.trim() ? params.departmentId.trim().slice(0, 128) : undefined,
    departmentName: params.departmentName?.trim() ? params.departmentName.trim().slice(0, 140) : undefined,
    senderUid: params.senderUid,
    senderName: (params.senderName || 'عضو الدبلومة').trim().slice(0, 150),
    senderRole: params.senderRole,
    text: params.text.trim().slice(0, 4000),
    courseName: params.courseName?.trim() ? params.courseName.trim().slice(0, 140) : undefined,
    attachmentType: params.attachmentType,
    attachmentId: params.attachmentId,
    attachmentTitle: params.attachmentTitle?.trim() ? params.attachmentTitle.trim().slice(0, 220) : undefined,
    createdAt: now,
  });
  await setDoc(doc(db, 'diplomaChats', id), msg);
  return msg;
}

export async function deleteDiplomaChatMessage(messageId: string) {
  await deleteDoc(doc(db, 'diplomaChats', messageId));
}

export async function saveDiplomaTask(task: DiplomaTask): Promise<DiplomaTask> {
  const now = new Date().toISOString();
  const prevHistory = Array.isArray(task.revisionHistory) ? task.revisionHistory : [];
  const nextVersion = Math.max(1, Number(task.versionNumber) || prevHistory.length || 0) + (task.createdAt ? 1 : 0);
  const compactSnap = stripUndefinedFields({
    id: task.id,
    title: task.title,
    description: (task.description || '').slice(0, 4000),
    taskType: task.taskType,
    courseName: task.courseName,
    dueDate: task.dueDate,
    maxScore: task.maxScore,
    publishStatus: task.publishStatus,
  });
  const revEntry: ContentRevisionEntry = {
    versionNumber: task.createdAt ? nextVersion : 1,
    editedAt: now,
    editorUid: auth.currentUser?.uid || task.createdByUid || 'system',
    editorName: auth.currentUser?.displayName || task.createdByName || 'الأدمن',
    summary: task.createdAt ? `تحديث التكليف (الإصدار ${nextVersion})` : 'إنشاء أولي للتكليف',
    snapshotJson: JSON.stringify(compactSnap),
  };
  const clean: DiplomaTask = stripUndefinedFields({
    ...task,
    id: task.id || makeId('dtsk'),
    departmentId: task.departmentId.trim().slice(0, 128),
    departmentName: task.departmentName?.trim() ? task.departmentName.trim().slice(0, 140) : undefined,
    scopeMode: (task.scopeMode || 'specialization') as DiplomaTaskScopeMode,
    targetTrackIds: Array.isArray(task.targetTrackIds) ? task.targetTrackIds.slice(0, 20) : undefined,
    targetDepartmentIds: Array.isArray(task.targetDepartmentIds) ? task.targetDepartmentIds.slice(0, 40) : undefined,
    courseId: task.courseId?.trim() ? task.courseId.trim().slice(0, 128) : undefined,
    courseName: (task.courseName || 'عام').trim().slice(0, 140),
    unitId: task.unitId?.trim() ? task.unitId.trim().slice(0, 128) : undefined,
    lessonId: task.lessonId?.trim() ? task.lessonId.trim().slice(0, 128) : undefined,
    title: task.title.trim().slice(0, 220),
    description: task.description?.trim() ? task.description.trim().slice(0, 4000) : undefined,
    taskType: (task.taskType || 'assignment') as DiplomaTaskType,
    dueDate: task.dueDate?.trim() ? task.dueDate.trim().slice(0, 40) : undefined,
    maxScore: typeof task.maxScore === 'number' ? Math.min(1000, Math.max(1, task.maxScore)) : undefined,
    allowLate: typeof task.allowLate === 'boolean' ? task.allowLate : true,
    allowResubmit: typeof task.allowResubmit === 'boolean' ? task.allowResubmit : true,
    workMode: task.workMode || 'individual',
    submissionMode: task.submissionMode || 'any',
    publishStatus: task.publishStatus || 'published',
    attachmentUrl: task.attachmentUrl?.trim() ? task.attachmentUrl.trim().slice(0, 1000) : undefined,
    attachmentDataUrl:
      task.attachmentDataUrl && task.attachmentDataUrl.length <= 640000
        ? task.attachmentDataUrl
        : undefined,
    attachmentFileName: task.attachmentFileName?.trim()
      ? task.attachmentFileName.trim().slice(0, 220)
      : undefined,
    attachmentFileMime: task.attachmentFileMime?.trim()
      ? task.attachmentFileMime.trim().slice(0, 120)
      : undefined,
    linkedSourceIds: Array.isArray(task.linkedSourceIds)
      ? Array.from(
          new Set(
            task.linkedSourceIds
              .map((s) => String(s || '').trim().slice(0, 128))
              .filter(Boolean)
          )
        ).slice(0, 20)
      : undefined,
    linkedSourceTitles: Array.isArray(task.linkedSourceTitles)
      ? task.linkedSourceTitles
          .map((s) => String(s || '').trim().slice(0, 180))
          .filter(Boolean)
          .slice(0, 20)
      : undefined,
    versionNumber: task.createdAt ? nextVersion : 1,
    revisionHistory: [...prevHistory.slice(-9), revEntry],
    createdByUid: task.createdByUid || auth.currentUser?.uid || '',
    createdByName: (task.createdByName || auth.currentUser?.displayName || 'الأدمن').trim().slice(0, 150),
    createdAt: task.createdAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaTasks', clean.id), clean);
  return clean;
}

export async function deleteDiplomaTaskById(taskId: string) {
  try {
    const snap = await getDoc(doc(db, 'diplomaTasks', taskId));
    if (snap.exists()) {
      const t = snap.data() as DiplomaTask;
      await snapshotToRecycleBin({
        entityType: 'diploma_task',
        entityId: taskId,
        title: t.title || taskId,
        subtitle: t.courseName || 'تكليف جامعي',
        sourceCollection: 'diplomaTasks',
        payload: snap.data() as Record<string, unknown>,
      });
    }
  } catch {
    // ignore
  }
  await deleteDoc(doc(db, 'diplomaTasks', taskId));
}

// Student submission ONLY sets student-level states (not_started | in_progress | submitted | late)
// NEVER automatically sets 'received' on upload; receipt requires explicit admin confirmation!
export async function saveDiplomaTaskSubmission(sub: DiplomaTaskSubmission): Promise<DiplomaTaskSubmission> {
  const now = new Date().toISOString();
  const allowedStudentStatuses: DiplomaTaskSubmissionStatus[] = [
    'not_started',
    'in_progress',
    'submitted',
    'late',
  ];
  const safeStatus: DiplomaTaskSubmissionStatus = allowedStudentStatuses.includes(sub.status)
    ? sub.status
    : 'submitted';
  const clean: DiplomaTaskSubmission = stripUndefinedFields({
    uid: sub.uid,
    taskId: sub.taskId,
    departmentId: sub.departmentId,
    displayName: (sub.displayName || 'طالب الدبلومة').trim().slice(0, 150),
    status: safeStatus,
    note: sub.note?.trim() ? sub.note.trim().slice(0, 2000) : undefined,
    link: sub.link?.trim() ? sub.link.trim().slice(0, 1000) : undefined,
    resubmittedCount: typeof sub.resubmittedCount === 'number' ? sub.resubmittedCount : undefined,
    attachmentDataUrl:
      sub.attachmentDataUrl && sub.attachmentDataUrl.length <= 640000
        ? sub.attachmentDataUrl
        : undefined,
    attachmentFileName: sub.attachmentFileName?.trim()
      ? sub.attachmentFileName.trim().slice(0, 220)
      : undefined,
    submittedAt: sub.submittedAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaTasks', clean.taskId, 'submissions', clean.uid), clean);
  if ((clean.status === 'submitted' || clean.status === 'late') && clean.uid) {
    void awardDiplomaPoints(clean.uid, 15).catch(() => {});
  }
  return clean;
}

export async function confirmDiplomaTaskReceipt(params: {
  submission: DiplomaTaskSubmission;
  adminUid: string;
  adminName: string;
}): Promise<DiplomaTaskSubmission> {
  const now = new Date().toISOString();
  const updated: DiplomaTaskSubmission = stripUndefinedFields({
    ...params.submission,
    status: 'received',
    receivedByUid: params.adminUid,
    receivedByName: params.adminName,
    receivedAt: now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaTasks', updated.taskId, 'submissions', updated.uid), updated);
  await sendScopedDiplomaNotification({
    recipientUid: updated.uid,
    departmentId: updated.departmentId,
    kind: 'task_receipt',
    title: 'تم تأكيد استلام تسليمك',
    body: `أكد ${params.adminName} استلام تسليمك رسمياً.`,
    linkTab: 'tasks',
    linkEntityId: updated.taskId,
  }).catch(() => {});
  return updated;
}

export async function requestDiplomaTaskRevision(params: {
  submission: DiplomaTaskSubmission;
  adminUid: string;
  adminName: string;
  revisionNotes: string;
}): Promise<DiplomaTaskSubmission> {
  const now = new Date().toISOString();
  const updated: DiplomaTaskSubmission = stripUndefinedFields({
    ...params.submission,
    status: 'needs_revision',
    revisionNotes: params.revisionNotes.trim().slice(0, 2000),
    reviewedByUid: params.adminUid,
    reviewedByName: params.adminName,
    reviewedAt: now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaTasks', updated.taskId, 'submissions', updated.uid), updated);
  await sendScopedDiplomaNotification({
    recipientUid: updated.uid,
    departmentId: updated.departmentId,
    kind: 'task_revision',
    title: 'مطلوب تعديل على التكليف',
    body: params.revisionNotes.trim().slice(0, 260),
    linkTab: 'tasks',
    linkEntityId: updated.taskId,
  }).catch(() => {});
  return updated;
}

export async function approveDiplomaTaskSubmission(params: {
  submission: DiplomaTaskSubmission;
  adminUid: string;
  adminName: string;
  score?: number;
  maxScore?: number;
  adminFeedback?: string;
}): Promise<DiplomaTaskSubmission> {
  const now = new Date().toISOString();
  const updated: DiplomaTaskSubmission = stripUndefinedFields({
    ...params.submission,
    status: 'approved_completed',
    score: typeof params.score === 'number' ? Math.min(1000, Math.max(0, params.score)) : params.submission.score,
    maxScore:
      typeof params.maxScore === 'number'
        ? Math.min(1000, Math.max(1, params.maxScore))
        : params.submission.maxScore,
    adminFeedback: params.adminFeedback?.trim() ? params.adminFeedback.trim().slice(0, 2000) : params.submission.adminFeedback,
    receivedByUid: params.submission.receivedByUid || params.adminUid,
    receivedByName: params.submission.receivedByName || params.adminName,
    receivedAt: params.submission.receivedAt || now,
    reviewedByUid: params.adminUid,
    reviewedByName: params.adminName,
    reviewedAt: now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaTasks', updated.taskId, 'submissions', updated.uid), updated);
  await sendScopedDiplomaNotification({
    recipientUid: updated.uid,
    departmentId: updated.departmentId,
    kind: 'task_approved',
    title: 'تم اعتماد التكليف بنجاح',
    body:
      typeof updated.score === 'number'
        ? `الدرجة المعتمدة: ${updated.score}${updated.maxScore ? ` / ${updated.maxScore}` : ''}`
        : 'تم اعتماد وإتمام التكليف.',
    linkTab: 'tasks',
    linkEntityId: updated.taskId,
  }).catch(() => {});
  return updated;
}

export async function fetchTaskSubmissionsForTask(taskId: string): Promise<DiplomaTaskSubmission[]> {
  const snap = await getDocs(collection(db, 'diplomaTasks', taskId, 'submissions'));
  return snap.docs
    .map((d) => d.data() as DiplomaTaskSubmission)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveDiplomaNotice(notice: DiplomaNotice): Promise<DiplomaNotice> {
  const now = new Date().toISOString();
  const clean: DiplomaNotice = stripUndefinedFields({
    ...notice,
    id: notice.id || makeId('dntc'),
    departmentId: notice.departmentId.trim().slice(0, 128),
    departmentName: notice.departmentName?.trim() ? notice.departmentName.trim().slice(0, 140) : undefined,
    courseName: notice.courseName?.trim() ? notice.courseName.trim().slice(0, 140) : undefined,
    title: notice.title.trim().slice(0, 220),
    body: notice.body.trim().slice(0, 4000),
    noticeType: (notice.noticeType || 'general') as DiplomaNoticeType,
    eventDate: notice.eventDate?.trim() ? notice.eventDate.trim().slice(0, 40) : undefined,
    eventTime: notice.eventTime?.trim() ? notice.eventTime.trim().slice(0, 40) : undefined,
    endTime: notice.endTime?.trim() ? notice.endTime.trim().slice(0, 40) : undefined,
    dayOfWeek: notice.dayOfWeek?.trim() ? notice.dayOfWeek.trim().slice(0, 30) : undefined,
    instructorName: notice.instructorName?.trim() ? notice.instructorName.trim().slice(0, 150) : undefined,
    location: notice.location?.trim() ? notice.location.trim().slice(0, 200) : undefined,
    pinned: Boolean(notice.pinned),
    createdByUid: notice.createdByUid || auth.currentUser?.uid || '',
    createdByName: (notice.createdByName || auth.currentUser?.displayName || 'الأدمن').trim().slice(0, 150),
    createdByRole: notice.createdByRole || 'dept_admin',
    createdAt: notice.createdAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaNotices', clean.id), clean);
  return clean;
}

export async function deleteDiplomaNoticeById(noticeId: string) {
  await deleteDoc(doc(db, 'diplomaNotices', noticeId));
}

export async function acknowledgeDiplomaNotice(
  notice: DiplomaNotice,
  uid: string,
  displayName: string
): Promise<DiplomaNoticeAck> {
  const ack: DiplomaNoticeAck = {
    uid,
    noticeId: notice.id,
    departmentId: notice.departmentId,
    displayName: (displayName || 'طالب الدبلومة').trim().slice(0, 150),
    ackedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, 'diplomaNotices', notice.id, 'acks', uid), ack);
  return ack;
}

export async function fetchDiplomaNoticeAcks(noticeId: string): Promise<DiplomaNoticeAck[]> {
  try {
    const snap = await getDocs(collection(db, 'diplomaNotices', noticeId, 'acks'));
    return snap.docs
      .map((d) => d.data() as DiplomaNoticeAck)
      .sort((a, b) => b.ackedAt.localeCompare(a.ackedAt));
  } catch {
    return [];
  }
}

export async function fetchDiplomaStudyProgress(uid: string): Promise<DiplomaStudyProgress | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'diplomaStudyProgress', uid));
    return snap.exists() ? (snap.data() as DiplomaStudyProgress) : null;
  } catch {
    return null;
  }
}

export async function saveDiplomaStudyProgress(progress: DiplomaStudyProgress): Promise<DiplomaStudyProgress> {
  const clean: DiplomaStudyProgress = stripUndefinedFields({
    ...progress,
    completedSourceIds: Array.from(new Set(progress.completedSourceIds || [])).slice(0, 500),
    needsReviewSourceIds: Array.from(new Set(progress.needsReviewSourceIds || [])).slice(0, 500),
    sourceBookmarks: progress.sourceBookmarks || {},
    studyPlanItems: (progress.studyPlanItems || []).slice(0, 120),
    updatedAt: new Date().toISOString(),
  });
  await setDoc(doc(db, 'diplomaStudyProgress', clean.uid), clean);
  return clean;
}

export async function fetchDiplomaQnaQuestions(departmentId?: string): Promise<DiplomaQnaQuestion[]> {
  try {
    const q = departmentId
      ? query(collection(db, 'diplomaQna'), where('departmentId', '==', departmentId))
      : collection(db, 'diplomaQna');
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as DiplomaQnaQuestion)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function saveDiplomaQnaQuestion(q: DiplomaQnaQuestion): Promise<DiplomaQnaQuestion> {
  const now = new Date().toISOString();
  const clean: DiplomaQnaQuestion = stripUndefinedFields({
    ...q,
    id: q.id || makeId('dqna'),
    title: q.title.trim().slice(0, 220),
    body: q.body.trim().slice(0, 4000),
    courseName: (q.courseName || 'عام').trim().slice(0, 140),
    authorName: (q.authorName || 'عضو الدبلومة').trim().slice(0, 150),
    repliesCount: Math.max(0, Number(q.repliesCount) || 0),
    createdAt: q.createdAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaQna', clean.id), clean);
  return clean;
}

export async function deleteDiplomaQnaQuestion(questionId: string) {
  await deleteDoc(doc(db, 'diplomaQna', questionId));
}

export async function fetchDiplomaQnaReplies(questionId: string): Promise<DiplomaQnaReply[]> {
  try {
    const snap = await getDocs(collection(db, 'diplomaQna', questionId, 'replies'));
    return snap.docs
      .map((d) => d.data() as DiplomaQnaReply)
      .sort((a, b) => Number(b.isBest) - Number(a.isBest) || a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function saveDiplomaQnaReply(
  reply: DiplomaQnaReply,
  question: DiplomaQnaQuestion
): Promise<DiplomaQnaReply> {
  const now = new Date().toISOString();
  const clean: DiplomaQnaReply = stripUndefinedFields({
    ...reply,
    id: reply.id || makeId('dqrep'),
    questionId: question.id,
    departmentId: question.departmentId,
    authorName: (reply.authorName || 'عضو الدبلومة').trim().slice(0, 150),
    body: reply.body.trim().slice(0, 4000),
    isBest: Boolean(reply.isBest),
    createdAt: reply.createdAt || now,
  });
  const batch = writeBatch(db);
  batch.set(doc(db, 'diplomaQna', question.id, 'replies', clean.id), clean);
  batch.update(doc(db, 'diplomaQna', question.id), {
    repliesCount: (Number(question.repliesCount) || 0) + 1,
    updatedAt: now,
  });
  await batch.commit();
  if (clean.authorUid) {
    void awardDiplomaPoints(clean.authorUid, 5).catch(() => {});
  }
  return clean;
}

export async function markBestDiplomaQnaReply(
  question: DiplomaQnaQuestion,
  reply: DiplomaQnaReply
): Promise<void> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  batch.update(doc(db, 'diplomaQna', question.id, 'replies', reply.id), { isBest: true });
  batch.update(doc(db, 'diplomaQna', question.id), {
    status: 'answered',
    bestReplyId: reply.id,
    updatedAt: now,
  });
  await batch.commit();
}

export async function fetchDiplomaLessonPlans(
  uid: string,
  departmentId?: string,
  isOwner?: boolean
): Promise<DiplomaLessonPlan[]> {
  try {
    if (isOwner) {
      const snap = await getDocs(collection(db, 'diplomaLessonPlans'));
      return snap.docs
        .map((d) => d.data() as DiplomaLessonPlan)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    const ownSnap = await getDocs(
      query(collection(db, 'diplomaLessonPlans'), where('ownerUid', '==', uid))
    );
    const results = ownSnap.docs.map((d) => d.data() as DiplomaLessonPlan);
    if (departmentId) {
      try {
        const sharedSnap = await getDocs(
          query(
            collection(db, 'diplomaLessonPlans'),
            where('departmentId', '==', departmentId),
            where('sharedWithDept', '==', true)
          )
        );
        const ids = new Set(results.map((r) => r.id));
        sharedSnap.docs.forEach((d) => {
          const item = d.data() as DiplomaLessonPlan;
          if (!ids.has(item.id)) results.push(item);
        });
      } catch {
        // ignore if composite query unavailable
      }
    }
    return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function saveDiplomaLessonPlan(plan: DiplomaLessonPlan): Promise<DiplomaLessonPlan> {
  const now = new Date().toISOString();
  const clean: DiplomaLessonPlan = stripUndefinedFields({
    ...plan,
    id: plan.id || makeId('dpln'),
    subject: plan.subject.trim().slice(0, 140),
    gradeLevel: plan.gradeLevel.trim().slice(0, 140),
    lessonTitle: plan.lessonTitle.trim().slice(0, 220),
    durationMinutes: Math.min(300, Math.max(5, Number(plan.durationMinutes) || 45)),
    cognitiveObjectives: (plan.cognitiveObjectives || []).slice(0, 30),
    skillObjectives: (plan.skillObjectives || []).slice(0, 30),
    affectiveObjectives: (plan.affectiveObjectives || []).slice(0, 30),
    teachingStrategies: (plan.teachingStrategies || []).slice(0, 30),
    teachingAids: (plan.teachingAids || []).slice(0, 30),
    createdAt: plan.createdAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaLessonPlans', clean.id), clean);
  return clean;
}

export async function deleteDiplomaLessonPlan(planId: string) {
  await deleteDoc(doc(db, 'diplomaLessonPlans', planId));
}

export async function logDiplomaActivity(entry: Omit<DiplomaActivityLog, 'id' | 'createdAt'>): Promise<void> {
  if (!navigator.onLine) return;
  try {
    const id = makeId('dlog');
    const clean: DiplomaActivityLog = stripUndefinedFields({
      ...entry,
      id,
      actorName: (entry.actorName || 'عضو الدبلومة').trim().slice(0, 150),
      action: entry.action.trim().slice(0, 120),
      targetType: entry.targetType.trim().slice(0, 60),
      targetId: entry.targetId?.trim() ? entry.targetId.trim().slice(0, 128) : undefined,
      targetTitle: entry.targetTitle.trim().slice(0, 240),
      beforeSummary: entry.beforeSummary?.trim() ? entry.beforeSummary.trim().slice(0, 500) : undefined,
      afterSummary: entry.afterSummary?.trim() ? entry.afterSummary.trim().slice(0, 500) : undefined,
      createdAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'diplomaActivityLogs', id), clean);
  } catch {
    // non-blocking telemetry
  }
}

export async function fetchDiplomaActivityLogs(departmentId?: string): Promise<DiplomaActivityLog[]> {
  try {
    const q = departmentId
      ? query(collection(db, 'diplomaActivityLogs'), where('departmentId', '==', departmentId))
      : collection(db, 'diplomaActivityLogs');
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as DiplomaActivityLog)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 150);
  } catch {
    return [];
  }
}

// ---------- Personal Student Library (Strict Per-UID) ----------
export async function fetchPersonalLibraryItems(uid: string): Promise<DiplomaPersonalLibraryItem[]> {
  if (!uid) return [];
  try {
    const snap = await getDocs(query(collection(db, 'diplomaPersonalLibrary'), where('ownerUid', '==', uid)));
    return snap.docs
      .map((d) => d.data() as DiplomaPersonalLibraryItem)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function savePersonalLibraryItem(
  item: DiplomaPersonalLibraryItem
): Promise<DiplomaPersonalLibraryItem> {
  const now = new Date().toISOString();
  const clean: DiplomaPersonalLibraryItem = stripUndefinedFields({
    ...item,
    id: item.id || makeId('dplib'),
    ownerUid: item.ownerUid || auth.currentUser?.uid || '',
    title: (item.title || 'عنصر مكتبة شخصية').trim().slice(0, 220),
    noteText: item.noteText?.trim() ? item.noteText.trim().slice(0, 8000) : undefined,
    resourceUrl: item.resourceUrl?.trim() ? item.resourceUrl.trim().slice(0, 1000) : undefined,
    isFavorite: Boolean(item.isFavorite),
    createdAt: item.createdAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaPersonalLibrary', clean.id), clean);
  return clean;
}

export async function deletePersonalLibraryItemById(itemId: string): Promise<void> {
  await deleteDoc(doc(db, 'diplomaPersonalLibrary', itemId));
}

// ---------- Study Groups, Content Reports, Notifications ----------
export async function saveDiplomaStudyGroup(group: DiplomaStudyGroup): Promise<DiplomaStudyGroup> {
  const now = new Date().toISOString();
  const clean: DiplomaStudyGroup = stripUndefinedFields({
    ...group,
    id: group.id || makeId('dsgp'),
    name: (group.name || 'مجموعة مذاكرة').trim().slice(0, 160),
    description: group.description?.trim() ? group.description.trim().slice(0, 1000) : undefined,
    memberUids: Array.from(new Set(group.memberUids || [group.creatorUid])).slice(0, 100),
    memberNames: Array.from(new Set(group.memberNames || [group.creatorName])).slice(0, 100),
    maxMembers: Math.min(100, Math.max(2, Number(group.maxMembers) || 25)),
    active: group.active !== false,
    createdAt: group.createdAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaStudyGroups', clean.id), clean);
  return clean;
}

export async function joinDiplomaStudyGroup(
  group: DiplomaStudyGroup,
  uid: string,
  displayName: string
): Promise<DiplomaStudyGroup> {
  if (group.memberUids.includes(uid)) return group;
  if (group.memberUids.length >= group.maxMembers) {
    throw new Error('اكتمل الحد الأقصى لأعضاء هذه المجموعة.');
  }
  return saveDiplomaStudyGroup({
    ...group,
    memberUids: [...group.memberUids, uid],
    memberNames: [...group.memberNames, displayName],
    updatedAt: new Date().toISOString(),
  });
}

export async function leaveDiplomaStudyGroup(
  group: DiplomaStudyGroup,
  uid: string
): Promise<DiplomaStudyGroup> {
  const idx = group.memberUids.indexOf(uid);
  if (idx === -1) return group;
  const nextUids = group.memberUids.filter((u) => u !== uid);
  const nextNames = group.memberNames.filter((_, i) => i !== idx);
  return saveDiplomaStudyGroup({
    ...group,
    memberUids: nextUids,
    memberNames: nextNames,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteDiplomaStudyGroupById(groupId: string): Promise<void> {
  await deleteDoc(doc(db, 'diplomaStudyGroups', groupId));
}

export async function submitDiplomaContentReport(
  report: Omit<DiplomaContentReport, 'id' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<DiplomaContentReport> {
  const now = new Date().toISOString();
  const clean: DiplomaContentReport = stripUndefinedFields({
    ...report,
    id: makeId('drep'),
    reason: report.reason.trim().slice(0, 300),
    details: report.details?.trim() ? report.details.trim().slice(0, 2000) : undefined,
    status: 'open',
    createdAt: now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaContentReports', clean.id), clean);
  return clean;
}

export async function resolveDiplomaContentReport(params: {
  report: DiplomaContentReport;
  status: 'resolved' | 'dismissed';
  resolverUid: string;
  resolverName: string;
  resolutionNote?: string;
}): Promise<DiplomaContentReport> {
  const now = new Date().toISOString();
  const updated: DiplomaContentReport = stripUndefinedFields({
    ...params.report,
    status: params.status,
    resolutionNote: params.resolutionNote?.trim() ? params.resolutionNote.trim().slice(0, 1000) : undefined,
    resolvedByUid: params.resolverUid,
    resolvedByName: params.resolverName,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaContentReports', updated.id), updated);
  return updated;
}

export async function sendScopedDiplomaNotification(params: {
  recipientUid?: string;
  departmentId?: string;
  courseId?: string;
  trackId?: string;
  kind: DiplomaNotificationKind;
  title: string;
  body: string;
  linkTab?: string;
  linkEntityId?: string;
}): Promise<DiplomaNotification> {
  const now = new Date().toISOString();
  const clean: DiplomaNotification = stripUndefinedFields({
    id: makeId('dntf'),
    recipientUid: params.recipientUid,
    departmentId: params.departmentId,
    courseId: params.courseId,
    trackId: params.trackId,
    kind: params.kind,
    title: params.title.trim().slice(0, 220),
    body: params.body.trim().slice(0, 1000),
    readByUids: [],
    linkTab: params.linkTab,
    linkEntityId: params.linkEntityId,
    createdAt: now,
  });
  await setDoc(doc(db, 'diplomaNotifications', clean.id), clean);
  return clean;
}

export async function markDiplomaNotificationRead(
  notification: DiplomaNotification,
  uid: string
): Promise<DiplomaNotification> {
  if (notification.readByUids.includes(uid)) return notification;
  const nextRead = Array.from(new Set([...notification.readByUids, uid]));
  await updateDoc(doc(db, 'diplomaNotifications', notification.id), {
    readByUids: nextRead,
  });
  return { ...notification, readByUids: nextRead };
}

// ---------- Student Self-Exam & Assisted Essay Evaluation + 7-Type Grader ----------
export async function generateStudentSelfExamWithAi(payload: {
  courseId?: string;
  courseName: string;
  departmentId?: string;
  departmentName?: string;
  isSharedCourse?: boolean;
  questionCount: number;
  questionTypes: DiplomaQuestionType[];
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  approvedMaterialsText: string;
  preferExistingQuestions?: boolean;
}): Promise<{
  questions: DiplomaExam['questions'];
  richQuestions: DiplomaBankQuestion[];
  examOrigin: 'student_self';
  isPrivate: true;
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/student-self-exam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse<{
    error?: string;
    questions?: DiplomaExam['questions'];
    richQuestions?: DiplomaBankQuestion[];
    examOrigin?: 'student_self';
    isPrivate?: boolean;
  }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر توليد الامتحان التدريبي الخاص.');
  }
  return {
    questions: data.questions || [],
    richQuestions: data.richQuestions || [],
    examOrigin: 'student_self',
    isPrivate: true,
  };
}

export async function evaluateDiplomaEssayWithAi(payload: {
  prompt: string;
  studentAnswer: string;
  modelAnswer?: string;
  rubric?: string;
  maxMarks?: number;
  courseName?: string;
}): Promise<{
  suggestedScore: number;
  maxMarks: number;
  feedback: string;
  isAdvisory: true;
  advisoryNote: string;
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/evaluate-essay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse<{
    error?: string;
    suggestedScore?: number;
    maxMarks?: number;
    feedback?: string;
    isAdvisory?: true;
    advisoryNote?: string;
  }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر تقييم الإجابة استرشادياً.');
  }
  return {
    suggestedScore: Number(data.suggestedScore) || 0,
    maxMarks: Number(data.maxMarks) || 5,
    feedback: data.feedback || '',
    isAdvisory: true,
    advisoryNote:
      data.advisoryNote ||
      'تقييم استرشادي آلي للمساعدة فقط — الدرجة النهائية تُعتمد من مسؤول المقرر أو المراجعة اليدوية',
  };
}

export async function recordRichDiplomaAttempt(params: {
  exam: DiplomaExam;
  questionsOverride?: DiplomaExam['questions'];
  answers: Record<string, number>;
  subjectiveAnswers: Record<string, string>;
  matchingAnswers: Record<string, Record<string, string>>;
  orderingAnswers: Record<string, string[]>;
  essayEvaluations?: DiplomaAttempt['essayEvaluations'];
  flaggedIds: string[];
  durationUsedSeconds: number;
  tabSwitchCount?: number;
  pointsConfig?: DiplomaPointsConfig | null;
  existingMistakes: DiplomaMistake[];
  ownerUid?: string;
  ownerName?: string;
  onImmediateAttempt?: (attempt: DiplomaAttempt) => void;
}): Promise<{ attempt: DiplomaAttempt; newMistakesAdded: number; masteredCount: number; updatedMistakes: DiplomaMistake[] }> {
  const now = new Date().toISOString();
  const uid = params.ownerUid || auth.currentUser?.uid || '';
  const uName = params.ownerName || auth.currentUser?.displayName || 'عضو الدبلومة';
  const activeQuestions =
    params.questionsOverride && params.questionsOverride.length > 0
      ? params.questionsOverride
      : params.exam.questions;
  const normalizeStr = (s: string) =>
    String(s || '')
      .trim()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ')
      .toLowerCase();

  let earnedTotal = 0;
  let maxTotal = 0;

  const breakdown = activeQuestions.map((q) => {
    const qType: DiplomaQuestionType = q.questionType || 'mcq';
    const marks = Math.max(1, Number(q.marks) || 1);
    maxTotal += marks;

    if (qType === 'mcq' || qType === 'true_false') {
      const chosenIdx = typeof params.answers[q.id] === 'number' ? params.answers[q.id] : null;
      const isCorrect = chosenIdx === q.correctIndex;
      const earned = isCorrect ? marks : 0;
      earnedTotal += earned;
      return {
        questionId: q.id,
        prompt: q.prompt,
        chosenIndex: chosenIdx,
        correctIndex: q.correctIndex,
        chosenAnswer: chosenIdx !== null && q.options[chosenIdx] ? q.options[chosenIdx] : 'لم يُجب',
        correctAnswer: q.options[q.correctIndex] || q.correctAnswer,
        isCorrect,
        explanation: q.explanation,
        focusTip: q.focusTip,
        questionType: qType,
        earnedMarks: earned,
        maxMarks: marks,
      };
    }

    if (qType === 'fill_blank') {
      const ans = params.subjectiveAnswers[q.id] || '';
      const accepted = [q.correctAnswer, ...(q.acceptedAnswers || [])].filter(Boolean);
      const isCorrect = ans.trim().length > 0 && accepted.some((a) => normalizeStr(a) === normalizeStr(ans));
      const earned = isCorrect ? marks : 0;
      earnedTotal += earned;
      return {
        questionId: q.id,
        prompt: q.prompt,
        chosenIndex: null,
        correctIndex: -1,
        chosenAnswer: ans || 'لم يُجب',
        correctAnswer: q.correctAnswer,
        isCorrect,
        explanation: q.explanation,
        focusTip: q.focusTip,
        questionType: qType,
        earnedMarks: earned,
        maxMarks: marks,
      };
    }

    if (qType === 'matching' && Array.isArray(q.matchingPairs) && q.matchingPairs.length > 0) {
      const map = params.matchingAnswers[q.id] || {};
      const matched = q.matchingPairs.filter((p) => normalizeStr(map[p.left] || '') === normalizeStr(p.right)).length;
      const isCorrect = matched === q.matchingPairs.length;
      const earned = Math.round((matched / q.matchingPairs.length) * marks * 10) / 10;
      earnedTotal += earned;
      return {
        questionId: q.id,
        prompt: q.prompt,
        chosenIndex: null,
        correctIndex: -1,
        chosenAnswer: `${matched} / ${q.matchingPairs.length} مطابقة صحيحة`,
        correctAnswer: q.matchingPairs.map((p) => `${p.left} ⇄ ${p.right}`).join(' | '),
        isCorrect,
        explanation: q.explanation,
        focusTip: q.focusTip,
        questionType: qType,
        earnedMarks: earned,
        maxMarks: marks,
      };
    }

    if (qType === 'ordering' && Array.isArray(q.orderingItems) && q.orderingItems.length > 0) {
      const stuOrder = params.orderingAnswers[q.id] || [];
      const isCorrect =
        stuOrder.length === q.orderingItems.length &&
        q.orderingItems.every((item, idx) => normalizeStr(stuOrder[idx] || '') === normalizeStr(item));
      const earned = isCorrect ? marks : 0;
      earnedTotal += earned;
      return {
        questionId: q.id,
        prompt: q.prompt,
        chosenIndex: null,
        correctIndex: -1,
        chosenAnswer: stuOrder.join(' ← ') || 'لم يُرتب',
        correctAnswer: q.orderingItems.join(' ← '),
        isCorrect,
        explanation: q.explanation,
        focusTip: q.focusTip,
        questionType: qType,
        earnedMarks: earned,
        maxMarks: marks,
      };
    }

    // short_answer / essay
    const subjAns = params.subjectiveAnswers[q.id] || '';
    const evalItem = params.essayEvaluations?.[q.id];
    const earned = evalItem ? Math.min(marks, Math.max(0, evalItem.suggestedScore)) : 0;
    earnedTotal += earned;
    return {
      questionId: q.id,
      prompt: q.prompt,
      chosenIndex: null,
      correctIndex: -1,
      chosenAnswer: subjAns || 'لم يُجب',
      correctAnswer: q.correctAnswer,
      isCorrect: evalItem ? earned >= marks * 0.6 : false,
      explanation: q.explanation,
      focusTip: q.focusTip,
      questionType: qType,
      advisoryNote: evalItem?.advisoryNote || 'تحتاج هذه الإجابة المقالية لمراجعة مسؤول المقرر للاعتماد النهائي',
      earnedMarks: earned,
      maxMarks: marks,
    };
  });

  const correctCount = breakdown.filter((b) => b.isCorrect).length;
  const totalQuestions = Math.max(1, activeQuestions.length);
  const wrongCount = totalQuestions - correctCount;
  const scorePct = maxTotal > 0 ? Math.round((earnedTotal / maxTotal) * 100) : 0;
  const passingPct = params.exam.passingScorePct ?? 50;
  const safeDurSec = Math.max(0, Math.round(params.durationUsedSeconds));
  const avgSecPerQ = Math.round((safeDurSec / totalQuestions) * 10) / 10;
  const maxAllowedSec = (params.exam.durationMinutes || 15) * 60;
  const cfg = params.pointsConfig;
  const isOfficial = (params.exam.examOrigin || 'official') === 'official';
  const isFastHighAccuracy = scorePct >= 90 && safeDurSec > 0 && safeDurSec <= maxAllowedSec * 0.65;
  const speedBonusPoints = isFastHighAccuracy
    ? Math.max(0, cfg?.excellenceBonus90 ?? 15)
    : scorePct >= 90
    ? Math.round((cfg?.excellenceBonus90 ?? 15) * 0.6)
    : 0;

  const attempt: DiplomaAttempt = stripUndefinedFields({
    id: makeId('datt'),
    examId: params.exam.id,
    examTitle: params.exam.title,
    departmentId: params.exam.departmentId,
    departmentName: params.exam.departmentName,
    courseId: params.exam.courseId,
    courseName: params.exam.courseName,
    examOrigin: params.exam.examOrigin || 'official',
    totalQuestions,
    correctCount,
    wrongCount,
    scorePct,
    passed: scorePct >= passingPct,
    durationUsedSeconds: safeDurSec,
    averageSecondsPerQuestion: avgSecPerQ,
    answers: params.answers,
    subjectiveAnswers: params.subjectiveAnswers,
    matchingAnswers: params.matchingAnswers,
    orderingAnswers: params.orderingAnswers,
    essayEvaluations: params.essayEvaluations,
    flaggedIds: params.flaggedIds.slice(0, 120),
    tabSwitchCount:
      typeof params.tabSwitchCount === 'number' ? Math.min(500, Math.max(0, params.tabSwitchCount)) : undefined,
    speedBonusPoints: speedBonusPoints > 0 ? speedBonusPoints : undefined,
    wrongQuestionIds: breakdown.filter((b) => !b.isCorrect).map((b) => b.questionId),
    breakdown,
    ownerUid: uid || undefined,
    ownerName: uName.trim().slice(0, 150),
    createdAt: now,
  });

  // Deliver graded result synchronously so exam submission feels instantaneous
  params.onImmediateAttempt?.(attempt);

  await persistDoc('diplomaAttempts', attempt.id, attempt as unknown as Record<string, unknown>, `تسليم امتحان: ${attempt.examTitle}`);
  if (uid) {
    const basePts = isOfficial
      ? scorePct >= passingPct
        ? cfg?.officialExamPass ?? 25
        : Math.max(5, Math.round(scorePct / 10))
      : cfg?.selfExamDone ?? 12;
    const totalAward = basePts + speedBonusPoints;
    void awardDiplomaPoints(uid, totalAward, {
      reason: `${isOfficial ? 'امتحان رسمي' : 'تدريب ذاتي'}: ${attempt.examTitle} (${scorePct}%)`,
      sourceType: 'exam',
      actorUid: uid,
      actorName: uName,
      updateStreak: true,
    }).catch(() => {});
  }

  let newMistakesAdded = 0;
  let masteredCount = 0;
  const mistakesByHash = new Map<string, DiplomaMistake>();
  for (const m of params.existingMistakes) {
    mistakesByHash.set(m.questionHash, m);
  }
  const changedMistakes = new Map<string, DiplomaMistake>();

  for (let i = 0; i < activeQuestions.length; i++) {
    const q = activeQuestions[i];
    const b = breakdown[i];
    const qType = q.questionType || 'mcq';
    if (qType === 'essay' || qType === 'short_answer') continue;
    const qHash = computeDiplomaQuestionHash(q.prompt);
    const existing = mistakesByHash.get(qHash);

    if (!b.isCorrect) {
      if (!existing) {
        const created: DiplomaMistake = {
          id: makeId('dmis'),
          questionHash: qHash,
          departmentId: params.exam.departmentId,
          departmentName: params.exam.departmentName,
          courseName: q.courseName || params.exam.courseName,
          prompt: q.prompt,
          options: q.options && q.options.length > 0 ? q.options.slice(0, 4) : [b.correctAnswer],
          correctIndex: Math.max(0, q.correctIndex || 0),
          correctAnswer: b.correctAnswer,
          lastChosenAnswer: b.chosenAnswer,
          explanation: q.explanation || '',
          focusTip: q.focusTip || '',
          wrongCount: 1,
          consecutiveCorrect: 0,
          status: 'active_reminder',
          pinned: true,
          ownerUid: uid || undefined,
          ownerName: uName.trim().slice(0, 150),
          lastWrongAt: now,
          createdAt: now,
          updatedAt: now,
        };
        await saveDiplomaMistake(created);
        mistakesByHash.set(qHash, created);
        changedMistakes.set(created.id, created);
        newMistakesAdded += 1;
      } else {
        const updated: DiplomaMistake = {
          ...existing,
          options:
            q.options && q.options.length >= 2 ? q.options.slice(0, 4) : existing.options,
          correctIndex: Math.max(0, q.correctIndex ?? existing.correctIndex ?? 0),
          correctAnswer: b.correctAnswer || existing.correctAnswer,
          lastChosenAnswer: b.chosenAnswer,
          wrongCount: (existing.wrongCount || 1) + 1,
          consecutiveCorrect: 0,
          status: 'active_reminder',
          pinned: true,
          lastWrongAt: now,
          updatedAt: now,
        };
        await saveDiplomaMistake(updated);
        mistakesByHash.set(qHash, updated);
        changedMistakes.set(updated.id, updated);
      }
    } else if (existing && existing.status === 'active_reminder') {
      const nextConsec = (existing.consecutiveCorrect || 0) + 1;
      const isNowMastered = nextConsec >= 2;
      const updated: DiplomaMistake = {
        ...existing,
        consecutiveCorrect: nextConsec,
        status: isNowMastered ? 'mastered' : 'active_reminder',
        pinned: !isNowMastered,
        updatedAt: now,
      };
      await saveDiplomaMistake(updated);
      mistakesByHash.set(qHash, updated);
      changedMistakes.set(updated.id, updated);
      if (isNowMastered) masteredCount += 1;
    }
  }

  const updatedMistakes = [
    ...Array.from(changedMistakes.values()),
    ...params.existingMistakes.filter((m) => !changedMistakes.has(m.id)),
  ];

  return { attempt, newMistakesAdded, masteredCount, updatedMistakes };
}

export async function fetchDiplomaFocusPoints(payload: {
  mode: 'lesson_focus' | 'pre_diploma_essentials' | 'book_lookup';
  departmentName?: string;
  courseName: string;
  bookName: string;
  lessonName?: string;
  sourceText?: string;
  customQuestion?: string;
}): Promise<{
  summary: string;
  focusPoints: DiplomaFocusPoint[];
  preDiplomaEssentials: string[];
  comparisons: DiplomaComparisonItem[];
  citations: Array<{ title: string; uri: string }>;
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/focus-points', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse<{
    error?: string;
    summary?: string;
    focusPoints?: DiplomaFocusPoint[];
    preDiplomaEssentials?: string[];
    comparisons?: DiplomaComparisonItem[];
    citations?: Array<{ title: string; uri: string }>;
  }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر استخراج نقط التركيز.');
  }
  return {
    summary: data.summary || '',
    focusPoints: data.focusPoints || [],
    preDiplomaEssentials: data.preDiplomaEssentials || [],
    comparisons: data.comparisons || [],
    citations: data.citations || [],
  };
}

export async function extractDiplomaSourceTextFromFile(file: File): Promise<{
  extractedText: string;
  extractionMethod?: string;
  warning?: string;
  fileName?: string;
  fileMime?: string;
}> {
  if (file.size > 50 * 1024 * 1024) {
    throw new Error('حجم الملف يتجاوز الحد المسموح (50 ميجابايت). يرجى ضغط الملف والمحاولة مرة أخرى.');
  }
  const formData = new FormData();
  formData.append('file', file);
  const headers = await getAuthHeader();
  const resp = await fetch('/api/library/extract', {
    method: 'POST',
    headers,
    body: formData,
  });
  const rawBody = await resp.text();
  let data: {
    extractedText?: string;
    extractionMethod?: string;
    warning?: string;
    error?: string;
    fileName?: string;
    fileMime?: string;
  } = {};
  try {
    data = JSON.parse(rawBody) as typeof data;
  } catch {
    data = {
      error: !resp.ok
        ? `تعذر قراءة استجابة الخادم للملف (HTTP ${resp.status}).`
        : undefined,
    };
  }
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر قراءة الملف واستخراج النص.');
  }
  return {
    extractedText: (data.extractedText || '').trim(),
    extractionMethod: data.extractionMethod,
    warning: data.warning,
    fileName: data.fileName || file.name,
    fileMime: data.fileMime || file.type,
  };
}

export async function extractDiplomaSourceTextFromDataUrl(
  dataUrl: string,
  fileName: string,
  fileMime?: string
): Promise<string> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const resolvedMime = (fileMime || blob.type || '').toLowerCase();
  const extFromMime = resolvedMime.includes('pdf')
    ? '.pdf'
    : resolvedMime.includes('wordprocessingml')
    ? '.docx'
    : resolvedMime.includes('presentationml')
    ? '.pptx'
    : resolvedMime.includes('png')
    ? '.png'
    : resolvedMime.includes('webp')
    ? '.webp'
    : resolvedMime.startsWith('image/')
    ? '.jpg'
    : resolvedMime.includes('csv')
    ? '.csv'
    : resolvedMime.includes('rtf')
    ? '.rtf'
    : resolvedMime.includes('html')
    ? '.html'
    : resolvedMime.startsWith('text/')
    ? '.txt'
    : '';
  const safeName =
    fileName.includes('.') ? fileName : `${fileName || 'source'}${extFromMime || '.pdf'}`;
  const file = new File([blob], safeName, { type: fileMime || blob.type || 'application/pdf' });
  const extracted = await extractDiplomaSourceTextFromFile(file);
  return extracted.extractedText;
}

export async function generateDiplomaMcqExam(payload: {
  title: string;
  departmentName?: string;
  courseName: string;
  bookName?: string;
  lessonName?: string;
  sourceText?: string;
  questionCount: number;
  mode: 'standard' | 'mistakes_drill' | 'pre_diploma';
  questionStyle?: 'mcq4' | 'true_false' | 'mixed';
  exactMcqCount?: number;
  exactTrueFalseCount?: number;
  avoidPrompts?: string[];
  dueMistakes: DiplomaMistake[];
}): Promise<{
  questions: DiplomaExam['questions'];
  includesMistakesCount: number;
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/generate-mcq-exam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse<{
    error?: string;
    questions?: DiplomaExam['questions'];
    includesMistakesCount?: number;
  }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر توليد امتحان البابل شيت.');
  }
  return {
    questions: data.questions || [],
    includesMistakesCount: data.includesMistakesCount || 0,
  };
}

export async function parseDiplomaExamTextWithAi(payload: {
  rawText: string;
  courseName: string;
  departmentName?: string;
}): Promise<DiplomaExam['questions']> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/parse-exam-text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse<{ error?: string; questions?: DiplomaExam['questions'] }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر تحويل نص الأسئلة.');
  }
  return data.questions || [];
}

export async function generateDiplomaLessonPrepWithAi(payload: {
  subject: string;
  gradeLevel: string;
  lessonTitle: string;
  durationMinutes: number;
  departmentName?: string;
}): Promise<{
  cognitiveObjectives: string[];
  skillObjectives: string[];
  affectiveObjectives: string[];
  warmUp: string;
  teachingStrategies: string[];
  teachingAids: string[];
  mainContentSteps: string;
  evaluationQuestions: string;
  homework: string;
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/lesson-prep', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse<{
    error?: string;
    cognitiveObjectives: string[];
    skillObjectives: string[];
    affectiveObjectives: string[];
    warmUp: string;
    teachingStrategies: string[];
    teachingAids: string[];
    mainContentSteps: string;
    evaluationQuestions: string;
    homework: string;
  }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر توليد تحضير الدرس.');
  }
  return data;
}

export interface DiplomaTheoristCard {
  theoristName: string;
  theoryName: string;
  category: string;
  corePrinciples: string[];
  classroomApplications: string[];
  examTraps: string[];
  keyTerms: string[];
}

export async function lookupDiplomaTheoristWithAi(payload: {
  queryText: string;
  departmentName?: string;
}): Promise<DiplomaTheoristCard> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/theorists', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse<DiplomaTheoristCard & { error?: string }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر جلب بطاقة العالم التربوي.');
  }
  return data;
}

export async function generateDiplomaStudyPlanWithAi(payload: {
  examDateTarget: string;
  dailyMinutesTarget: number;
  departmentName?: string;
  courses: string[];
  unfinishedSources: string[];
  weakCourses: string[];
}): Promise<DiplomaStudyPlanItem[]> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/study-plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse<{ error?: string; studyPlanItems?: DiplomaStudyPlanItem[] }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر توليد جدول المذاكرة.');
  }
  return data.studyPlanItems || [];
}

export async function reinforceDiplomaMistakeWithAi(mistake: DiplomaMistake): Promise<string> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/reinforce-mistake', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({
      prompt: mistake.prompt,
      correctAnswer: mistake.correctAnswer,
      chosenAnswer: mistake.lastChosenAnswer,
      courseName: mistake.courseName,
      bookName: mistake.bookName,
      lessonName: mistake.lessonName,
      explanation: mistake.explanation,
    }),
  });
  const data = await safeParseJsonResponse<{ error?: string; reinforcementNote?: string }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر توليد ملاحظة التثبيت.');
  }
  return data.reinforcementNote || '';
}

export async function rephraseDiplomaExamWithAi(params: {
  examTitle: string;
  courseName?: string;
  questions: DiplomaMcqQuestion[];
}): Promise<DiplomaMcqQuestion[]> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/rephrase-exam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({
      examTitle: params.examTitle,
      courseName: params.courseName,
      questions: params.questions.map((q) => ({
        id: q.id,
        questionType: q.questionType || 'mcq',
        prompt: q.prompt,
        options: q.options,
        correctIndex: q.correctIndex,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        focusTip: q.focusTip,
        marks: q.marks || 1,
      })),
    }),
  });
  const data = await safeParseJsonResponse<{ error?: string; questions?: DiplomaMcqQuestion[] }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر إعادة صياغة أسئلة الامتحان.');
  }
  if (!Array.isArray(data.questions) || data.questions.length === 0) {
    throw new Error('لم ترجع أسئلة معادة الصياغة، حاول مرة أخرى.');
  }
  return data.questions;
}

export interface ExtractedPaperQuestion {
  id: string;
  label: string;
  questionType: 'mcq' | 'true_false' | 'fill_blank' | 'short_answer' | 'essay' | 'matching' | 'ordering';
  prompt: string;
  options: string[];
  pageNumber?: number;
  needsReview?: boolean;
  reviewNote?: string;
}

export interface SolvedPaperQuestion {
  id: string;
  label: string;
  questionType: 'mcq' | 'true_false' | 'fill_blank' | 'short_answer' | 'essay' | 'matching' | 'ordering';
  prompt: string;
  options: string[];
  answer: string;
  correctIndex: number;
  sourceType: 'bank' | 'notes' | 'outside_notes';
  sourceTitle: string;
  matchedBankId: string;
  evidenceQuote: string;
  explanation: string;
  confidence: 'high' | 'medium' | 'low';
}

export async function extractExamPaperFromImages(params: {
  scope: 'diploma' | 'general';
  stage?: string;
  grade?: string;
  subject?: string;
  courseName?: string;
  images: Array<{ base64: string; mimeType: string }>;
}): Promise<{ detectedTitle: string; questions: ExtractedPaperQuestion[]; pagesCount: number }> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/paper-solver/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(params),
  });
  const data = await safeParseJsonResponse<{
    error?: string;
    detectedTitle?: string;
    questions?: ExtractedPaperQuestion[];
    pagesCount?: number;
  }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر قراءة الأسئلة من صور ورقة الامتحان.');
  }
  return {
    detectedTitle: data.detectedTitle || '',
    questions: Array.isArray(data.questions) ? data.questions : [],
    pagesCount: Number(data.pagesCount || params.images.length),
  };
}

export async function solveExamPaperWithNotes(params: {
  scope: 'diploma' | 'general';
  subjectLabel: string;
  missingPolicy: 'warn_only' | 'solve_with_badge';
  essayStyle: 'concise_points' | 'full_model';
  questions: Array<{
    id: string;
    label: string;
    questionType: string;
    prompt: string;
    options: string[];
    bankCandidates: Array<{
      id: string;
      prompt: string;
      correctAnswer: string;
      explanation: string;
      sourceLabel: string;
      score: number;
    }>;
    noteExcerpts: Array<{
      sourceTitle: string;
      snippet: string;
    }>;
  }>;
}): Promise<{
  results: SolvedPaperQuestion[];
  summary: { total: number; fromBank: number; fromNotes: number; outsideNotes: number };
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/paper-solver/solve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(params),
  });
  const data = await safeParseJsonResponse<{
    error?: string;
    results?: SolvedPaperQuestion[];
    summary?: { total: number; fromBank: number; fromNotes: number; outsideNotes: number };
  }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر حل ورقة الامتحان من المذكرة.');
  }
  const results = Array.isArray(data.results) ? data.results : [];
  return {
    results,
    summary: data.summary || {
      total: results.length,
      fromBank: results.filter((r) => r.sourceType === 'bank').length,
      fromNotes: results.filter((r) => r.sourceType === 'notes').length,
      outsideNotes: results.filter((r) => r.sourceType === 'outside_notes').length,
    },
  };
}

export async function exportDiplomaStudyDocx(payload: {
  kind: 'source' | 'exam';
  title: string;
  departmentName?: string;
  courseName?: string;
  bookName?: string;
  lessonName?: string;
  summary?: string;
  focusPoints?: DiplomaFocusPoint[];
  comparisons?: DiplomaComparisonItem[];
  preDiplomaEssentials?: string[];
  includeAnswers?: boolean;
  questions?: DiplomaExam['questions'];
}): Promise<Blob> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/diploma/export-study-docx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    let msg = 'تعذر تصدير ملف Word.';
    try {
      const errData = (await resp.json()) as { error?: string };
      if (errData.error) msg = errData.error;
    } catch {
      // ignore non-json
    }
    throw new Error(msg);
  }
  return resp.blob();
}

export async function ingestCurriculumWithAi(payload: {
  rawText?: string;
  instruction?: string;
  fileName?: string;
  availableSubjects?: string[];
  currentClassification?: {
    stage?: string;
    grade?: string;
    system?: string;
    subject?: string;
    contentType?: string;
    folder?: string;
  };
  previousLessons?: Array<{
    id?: string;
    title?: string;
    unit?: string;
    lesson?: string;
    lessonOrder?: number;
    summary?: string;
    keyConcepts?: string[];
    extractedText?: string;
  }>;
  chatHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<import('../types').CurriculumIngestionResult> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/ai/ingest-curriculum', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
  const data = await safeParseJsonResponse<import('../types').CurriculumIngestionResult & { error?: string }>(resp);
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر تصنيف المحتوى بالذكاء الاصطناعي.');
  }
  return data;
}

export async function saveMultipleLibraryItems(items: LibraryItem[]): Promise<LibraryItem[]> {
  const saved: LibraryItem[] = [];
  for (const item of items) {
    await persistDoc('libraryItems', item.id, item as unknown as Record<string, unknown>, `مكتبة ذكية: ${item.title}`);
    saved.push(item);
  }
  if (saved.length > 0) {
    await logAudit(
      'استيراد منهجي ذكي',
      `تم حفظ ${saved.length} ذرة تعليمية (${saved[0].subject} - ${saved[0].grade}) عبر المساعد الذكي`,
      'libraryItems',
      saved[0].id
    );
  }
  return saved;
}

export type SourceFileCategory = 'frontend' | 'services' | 'backend' | 'firebase' | 'config' | 'assets';

export interface ProjectSourceFileMeta {
  path: string;
  name: string;
  directory: string;
  ext: string;
  sizeBytes: number;
  isBinary: boolean;
  category: SourceFileCategory;
}

export interface ProjectSourceTreeResponse {
  projectName: string;
  generatedAt: string;
  totalFiles: number;
  totalBytes: number;
  countsByCategory: Record<SourceFileCategory, number>;
  files: ProjectSourceFileMeta[];
}

export interface ProjectSourceFileResponse {
  path: string;
  isBinary: boolean;
  sizeBytes: number;
  lineCount: number;
  content: string;
  previewDataUrl?: string;
}

export async function fetchProjectSourceTree(): Promise<ProjectSourceTreeResponse> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/project-source/tree', { headers });
  const data = (await resp.json()) as ProjectSourceTreeResponse & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر تحميل شجرة ملفات المنصة.');
  }
  return data;
}

export async function fetchProjectSourceFile(filePath: string): Promise<ProjectSourceFileResponse> {
  const headers = await getAuthHeader();
  const resp = await fetch(`/api/project-source/file?path=${encodeURIComponent(filePath)}`, { headers });
  const data = (await resp.json()) as ProjectSourceFileResponse & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'تعذر قراءة الملف المطلوب.');
  }
  return data;
}

export async function downloadProjectSourceZip(
  scope: 'all' | 'frontend' | 'backend' | 'code_only' | 'selected' = 'all',
  selectedPaths?: string[]
): Promise<{ blob: Blob; fileName: string }> {
  const headers = await getAuthHeader();
  const usePost = scope === 'selected' && Array.isArray(selectedPaths) && selectedPaths.length > 0;
  const resp = await fetch(
    usePost
      ? '/api/project-source/download-zip'
      : `/api/project-source/download-zip?scope=${encodeURIComponent(scope)}`,
    usePost
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ scope, paths: selectedPaths }),
        }
      : { headers }
  );
  if (!resp.ok) {
    let msg = 'تعذر إنشاء وتنزيل حزمة ZIP.';
    try {
      const errData = (await resp.json()) as { error?: string };
      if (errData.error) msg = errData.error;
    } catch {
      // ignore non-json error
    }
    throw new Error(msg);
  }
  const blob = await resp.blob();
  const disposition = resp.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/i);
  const dateTag = new Date().toISOString().slice(0, 10);
  const fileName = match?.[1] || `mr-ahmed-aboo-platform-${scope}-${dateTag}.zip`;
  return { blob, fileName };
}

// ---------- Diploma Competitions, Point Logs, Reward Store, Custom Blocks & Configurable Points ----------
export const DEFAULT_DIPLOMA_POINTS_CONFIG: DiplomaPointsConfig = {
  id: 'points_settings',
  officialExamPass: 25,
  excellenceBonus90: 15,
  selfExamDone: 12,
  taskSubmitted: 15,
  taskApproved: 20,
  qnaQuestion: 5,
  qnaReply: 5,
  qnaBestReply: 20,
  competitionWin: 35,
  dailyStreakBonus: 5,
  updatedAt: new Date(0).toISOString(),
};

export async function fetchDiplomaPointsConfig(): Promise<DiplomaPointsConfig> {
  try {
    const snap = await getDoc(doc(db, 'diplomaConfig', 'points_settings'));
    if (snap.exists()) {
      return { ...DEFAULT_DIPLOMA_POINTS_CONFIG, ...(snap.data() as Partial<DiplomaPointsConfig>), id: 'points_settings' };
    }
  } catch {
    // ignore offline/missing
  }
  return { ...DEFAULT_DIPLOMA_POINTS_CONFIG, updatedAt: new Date().toISOString() };
}

export async function saveDiplomaPointsConfig(config: DiplomaPointsConfig): Promise<DiplomaPointsConfig> {
  const now = new Date().toISOString();
  const clean: DiplomaPointsConfig = stripUndefinedFields({
    id: 'points_settings',
    officialExamPass: Math.min(1000, Math.max(0, Number(config.officialExamPass) || 0)),
    excellenceBonus90: Math.min(1000, Math.max(0, Number(config.excellenceBonus90) || 0)),
    selfExamDone: Math.min(1000, Math.max(0, Number(config.selfExamDone) || 0)),
    taskSubmitted: Math.min(1000, Math.max(0, Number(config.taskSubmitted) || 0)),
    taskApproved: Math.min(1000, Math.max(0, Number(config.taskApproved) || 0)),
    qnaQuestion: Math.min(1000, Math.max(0, Number(config.qnaQuestion) || 0)),
    qnaReply: Math.min(1000, Math.max(0, Number(config.qnaReply) || 0)),
    qnaBestReply: Math.min(1000, Math.max(0, Number(config.qnaBestReply) || 0)),
    competitionWin: Math.min(1000, Math.max(0, Number(config.competitionWin) || 0)),
    dailyStreakBonus: Math.min(1000, Math.max(0, Number(config.dailyStreakBonus) || 0)),
    updatedAt: now,
    updatedByUid: config.updatedByUid || auth.currentUser?.uid || undefined,
  });
  await setDoc(doc(db, 'diplomaConfig', 'points_settings'), clean);
  return clean;
}

export async function adminAdjustDiplomaMemberPoints(params: {
  member: DiplomaMember;
  deltaPoints: number;
  reason: string;
  actorUid: string;
  actorName: string;
}): Promise<{ member: DiplomaMember; log: DiplomaPointLog }> {
  const now = new Date().toISOString();
  const clampedDelta = Math.max(-5000, Math.min(5000, Math.round(params.deltaPoints)));
  const nextPoints = Math.min(1000000, Math.max(0, (Number(params.member.points) || 0) + clampedDelta));
  const updatedMember: DiplomaMember = stripUndefinedFields({
    ...params.member,
    points: nextPoints,
    updatedAt: now,
  });
  const log: DiplomaPointLog = stripUndefinedFields({
    id: makeId('dptl'),
    targetUid: params.member.uid,
    targetName: params.member.displayName,
    departmentId: params.member.departmentId,
    deltaPoints: clampedDelta,
    reason: params.reason.trim().slice(0, 300),
    sourceType: 'admin_manual',
    actorUid: params.actorUid,
    actorName: params.actorName.trim().slice(0, 150),
    createdAt: now,
  });
  const batch = writeBatch(db);
  batch.set(doc(db, 'diplomaMembers', params.member.uid), updatedMember);
  batch.set(doc(db, 'diplomaPointLogs', log.id), log);
  await batch.commit();

  if (clampedDelta > 0) {
    await sendScopedDiplomaNotification({
      recipientUid: params.member.uid,
      departmentId: params.member.departmentId,
      kind: 'points_awarded',
      title: `حصلت على +${clampedDelta} نقطة تميز!`,
      body: `${log.reason} (بواسطة ${params.actorName})`,
      linkTab: 'competitions',
    }).catch(() => {});
  }
  return { member: updatedMember, log };
}

export async function saveDiplomaCompetition(comp: DiplomaCompetition): Promise<DiplomaCompetition> {
  const now = new Date().toISOString();
  const clean: DiplomaCompetition = stripUndefinedFields({
    ...comp,
    id: comp.id || makeId('dcmp'),
    title: comp.title.trim().slice(0, 220),
    description: comp.description?.trim() ? comp.description.trim().slice(0, 1000) : undefined,
    courseName: (comp.courseName || 'التربوي').trim().slice(0, 140),
    challengerName: (comp.challengerName || 'عضو الدبلومة').trim().slice(0, 150),
    opponentName: comp.opponentName?.trim() ? comp.opponentName.trim().slice(0, 150) : undefined,
    questions: (comp.questions || []).slice(0, 60),
    sourceIds: Array.isArray(comp.sourceIds) ? comp.sourceIds.slice(0, 20) : undefined,
    durationSeconds: Math.min(7200, Math.max(30, Number(comp.durationSeconds) || 180)),
    rewardPoints: Math.min(5000, Math.max(0, Number(comp.rewardPoints) || 0)),
    entries: (comp.entries || []).slice(0, 500),
    createdAt: comp.createdAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaCompetitions', clean.id), clean);
  return clean;
}

export async function deleteDiplomaCompetitionById(id: string): Promise<void> {
  await deleteDoc(doc(db, 'diplomaCompetitions', id));
}

export async function submitDiplomaCompetitionEntry(params: {
  competition: DiplomaCompetition;
  entry: DiplomaCompetitionEntry;
}): Promise<DiplomaCompetition> {
  const now = new Date().toISOString();
  const filteredEntries = (params.competition.entries || []).filter((e) => e.uid !== params.entry.uid);
  const nextEntries = [...filteredEntries, params.entry].sort(
    (a, b) => b.scorePct - a.scorePct || a.durationSeconds - b.durationSeconds
  );

  const isDuelCompleted =
    params.competition.competitionType === 'duel_1v1' && nextEntries.length >= 2;
  const topWinner = nextEntries[0];
  const nextStatus: DiplomaCompetition['status'] = isDuelCompleted
    ? 'completed'
    : params.competition.status === 'open'
    ? 'active'
    : params.competition.status;

  const updated: DiplomaCompetition = stripUndefinedFields({
    ...params.competition,
    entries: nextEntries,
    status: nextStatus,
    ...(isDuelCompleted && topWinner
      ? { winnerUid: topWinner.uid, winnerName: topWinner.displayName }
      : {}),
    updatedAt: now,
  });

  await setDoc(doc(db, 'diplomaCompetitions', updated.id), updated);

  if (isDuelCompleted && topWinner && updated.rewardPoints > 0) {
    void awardDiplomaPoints(topWinner.uid, updated.rewardPoints, {
      reason: `الفوز في تحدي 1 ضد 1: ${updated.title}`,
      sourceType: 'competition',
      actorUid: topWinner.uid,
      actorName: topWinner.displayName,
    }).catch(() => {});
  }

  return updated;
}

export async function saveDiplomaRewardItem(item: DiplomaRewardItem): Promise<DiplomaRewardItem> {
  const now = new Date().toISOString();
  const clean: DiplomaRewardItem = stripUndefinedFields({
    ...item,
    id: item.id || makeId('drwd'),
    title: item.title.trim().slice(0, 160),
    description: item.description?.trim() ? item.description.trim().slice(0, 500) : undefined,
    pointsCost: Math.min(50000, Math.max(1, Number(item.pointsCost) || 50)),
    stock: Math.min(100000, Math.max(0, Number(item.stock) || 0)),
    createdAt: item.createdAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaRewardItems', clean.id), clean);
  return clean;
}

export async function deleteDiplomaRewardItemById(id: string): Promise<void> {
  await deleteDoc(doc(db, 'diplomaRewardItems', id));
}

export async function redeemDiplomaRewardItem(params: {
  item: DiplomaRewardItem;
  member: DiplomaMember;
}): Promise<{ redemption: DiplomaRewardRedemption; updatedItem: DiplomaRewardItem; updatedMember: DiplomaMember }> {
  if (params.item.stock < 1) {
    throw new Error('نفد المخزون المتاح لهذه المكافأة.');
  }
  const currentPts = Number(params.member.points) || 0;
  if (currentPts < params.item.pointsCost) {
    throw new Error(`نقاطك الحالية (${currentPts}) غير كافية. المطلوب ${params.item.pointsCost} نقطة.`);
  }
  const now = new Date().toISOString();
  const updatedMember: DiplomaMember = stripUndefinedFields({
    ...params.member,
    points: currentPts - params.item.pointsCost,
    updatedAt: now,
  });
  const updatedItem: DiplomaRewardItem = stripUndefinedFields({
    ...params.item,
    stock: Math.max(0, params.item.stock - 1),
    updatedAt: now,
  });
  const redemption: DiplomaRewardRedemption = stripUndefinedFields({
    id: makeId('dred'),
    itemId: params.item.id,
    itemTitle: params.item.title,
    pointsCost: params.item.pointsCost,
    uid: params.member.uid,
    displayName: params.member.displayName,
    departmentId: params.member.departmentId,
    status: 'pending',
    createdAt: now,
  });
  const log: DiplomaPointLog = stripUndefinedFields({
    id: makeId('dptl'),
    targetUid: params.member.uid,
    targetName: params.member.displayName,
    departmentId: params.member.departmentId,
    deltaPoints: -params.item.pointsCost,
    reason: `استبدال مكافأة: ${params.item.title}`,
    sourceType: 'reward_redeem',
    actorUid: params.member.uid,
    actorName: params.member.displayName,
    createdAt: now,
  });

  const batch = writeBatch(db);
  batch.set(doc(db, 'diplomaMembers', params.member.uid), updatedMember);
  batch.update(doc(db, 'diplomaRewardItems', params.item.id), {
    stock: updatedItem.stock,
    updatedAt: now,
  });
  batch.set(doc(db, 'diplomaRewardRedemptions', redemption.id), redemption);
  batch.set(doc(db, 'diplomaPointLogs', log.id), log);
  await batch.commit();

  return { redemption, updatedItem, updatedMember };
}

export async function updateDiplomaRewardRedemptionStatus(params: {
  redemption: DiplomaRewardRedemption;
  status: 'delivered' | 'rejected';
  adminNote?: string;
}): Promise<DiplomaRewardRedemption> {
  const now = new Date().toISOString();
  const updated: DiplomaRewardRedemption = stripUndefinedFields({
    ...params.redemption,
    status: params.status,
    adminNote: params.adminNote?.trim() ? params.adminNote.trim().slice(0, 400) : undefined,
    resolvedAt: now,
  });
  await setDoc(doc(db, 'diplomaRewardRedemptions', updated.id), updated);
  return updated;
}

export async function saveDiplomaCustomBlock(block: DiplomaCustomBlock): Promise<DiplomaCustomBlock> {
  const now = new Date().toISOString();
  const clean: DiplomaCustomBlock = stripUndefinedFields({
    ...block,
    id: block.id || makeId('dblk'),
    title: block.title.trim().slice(0, 220),
    body: block.body.trim().slice(0, 2000),
    options: Array.isArray(block.options) ? block.options.filter(Boolean).slice(0, 12) : undefined,
    votes: block.votes || undefined,
    createdAt: block.createdAt || now,
    updatedAt: now,
  });
  await setDoc(doc(db, 'diplomaCustomBlocks', clean.id), clean);
  return clean;
}

export async function voteInDiplomaCustomBlock(params: {
  block: DiplomaCustomBlock;
  uid: string;
  optionText: string;
}): Promise<DiplomaCustomBlock> {
  const now = new Date().toISOString();
  const nextVotes = { ...(params.block.votes || {}), [params.uid]: params.optionText };
  const updated: DiplomaCustomBlock = stripUndefinedFields({
    ...params.block,
    votes: nextVotes,
    updatedAt: now,
  });
  await updateDoc(doc(db, 'diplomaCustomBlocks', updated.id), {
    votes: nextVotes,
    updatedAt: now,
  });
  return updated;
}

export async function deleteDiplomaCustomBlockById(id: string): Promise<void> {
  await deleteDoc(doc(db, 'diplomaCustomBlocks', id));
}

// ---------- QR Verified Certificates ----------
export function makeCertificateCode(prefix = 'CERT'): string {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  return `${prefix}_${ts}_${rand}`;
}

export async function saveVerifiedCertificate(cert: VerifiedCertificate): Promise<VerifiedCertificate> {
  const now = new Date().toISOString();
  const clean: VerifiedCertificate = stripUndefinedFields({
    certCode: cert.certCode.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    studentName: cert.studentName.trim().slice(0, 160),
    category: cert.category,
    title: cert.title.trim().slice(0, 200),
    departmentOrGrade: cert.departmentOrGrade.trim().slice(0, 180),
    scoreSummary: cert.scoreSummary?.trim() ? cert.scoreSummary.trim().slice(0, 120) : undefined,
    issuedDate: cert.issuedDate.slice(0, 40),
    issuedBy: cert.issuedBy.trim().slice(0, 150) || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
    createdAt: cert.createdAt || now,
  });
  await setDoc(doc(db, 'verifiedCertificates', clean.certCode), clean);
  return clean;
}

export async function fetchVerifiedCertificate(certCode: string): Promise<VerifiedCertificate | null> {
  const cleanCode = certCode.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!cleanCode) return null;
  const candidates = Array.from(
    new Set([
      cleanCode,
      cleanCode.startsWith('CERT_') ? cleanCode.slice(5) : `CERT_${cleanCode}`,
    ].filter(Boolean))
  );
  for (const candidate of candidates) {
    try {
      const snap = await getDoc(doc(db, 'verifiedCertificates', candidate));
      if (snap.exists()) {
        return snap.data() as VerifiedCertificate;
      }
    } catch {
      // continue to next candidate
    }
  }
  return null;
}

// ---------- Cross-Section Content Cloning ----------
export async function cloneLibraryItemToTarget(params: {
  source: LibraryItem;
  targetStage: string;
  targetGrade: string;
  targetSubject: string;
}): Promise<LibraryItem> {
  const now = new Date().toISOString();
  const cloned: LibraryItem = stripUndefinedFields({
    ...params.source,
    id: makeId('lib'),
    title: `${params.source.title} (منسوخ)`,
    stage: params.targetStage,
    grade: params.targetGrade,
    subject: params.targetSubject || params.source.subject,
    createdAt: now,
    updatedAt: now,
  });
  await saveLibraryItem(cloned);
  return cloned;
}

export async function cloneExamToTarget(params: {
  source: Exam;
  targetStage: string;
  targetGrade: string;
  targetSubject: string;
  targetGroupIds?: string[];
}): Promise<Exam> {
  const now = new Date().toISOString();
  const newExamId = makeId('exm');
  let answerKeyItems: ExamAnswerKey['answers'] = [];
  if (navigator.onLine) {
    try {
      const keySnap = await getDoc(doc(db, 'examAnswerKeys', params.source.id));
      if (keySnap.exists()) {
        const rawKey = keySnap.data() as ExamAnswerKey;
        answerKeyItems = Array.isArray(rawKey.answers) ? rawKey.answers : [];
      }
    } catch {
      // ignore if unreadable
    }
  }
  const clonedExam: Exam = stripUndefinedFields({
    ...params.source,
    id: newExamId,
    title: `${params.source.title} (نسخة للقسم)`,
    stage: params.targetStage,
    grade: params.targetGrade,
    subject: params.targetSubject || params.source.subject,
    targetGroupIds: params.targetGroupIds ?? [],
    targetStudentIds: [],
    published: false,
    sealedKey: undefined,
    versions: undefined,
    createdAt: now,
    updatedAt: now,
  });
  await saveExamWithSealedAnswerKey(clonedExam, answerKeyItems);
  return clonedExam;
}

// ---------- Academic Year Grade Promotion & Batch Archiving ----------
export async function promoteStudentsGradeBatch(params: {
  students: Student[];
  targetStage: string;
  targetGrade: string;
  archiveInstead?: boolean;
  groups?: Group[];
}): Promise<number> {
  assertOwnerAccess('ترحيل أو أرشفة دفعة طلاب');
  const now = new Date().toISOString();
  let updatedCount = 0;
  for (const stu of params.students) {
    const nextGroupIds = params.archiveInstead
      ? stu.groupIds
      : (params.groups || [])
          .filter(
            (g) =>
              g.status === 'active' &&
              g.grade === params.targetGrade &&
              stu.subjects.includes(g.subject) &&
              g.system === stu.system
          )
          .map((g) => g.id);
    const updated: Student = stripUndefinedFields({
      ...stu,
      stage: params.archiveInstead ? stu.stage : params.targetStage,
      grade: params.archiveInstead ? stu.grade : params.targetGrade,
      groupIds: params.archiveInstead ? stu.groupIds : nextGroupIds.length > 0 ? nextGroupIds : stu.groupIds,
      isArchived: params.archiveInstead ? true : stu.isArchived,
      updatedAt: now,
    });
    await saveStudentWithInvites(updated, false);
    updatedCount += 1;
  }
  await logAudit(
    params.archiveInstead ? 'أرشفة دفعة طلاب' : 'ترحيل صف دراسي جماعي',
    `${params.archiveInstead ? 'أرشفة' : `ترحيل إلى ${params.targetGrade}`} لعدد ${updatedCount} طالب`,
    'students',
    params.targetGrade
  );
  return updatedCount;
}

// ============================================================================
// Video Lessons, Smart Whiteboard Live Studio, Payment Transfers & Unlock Rules
// ============================================================================

export function parseVideoUrl(rawUrl: string): {
  provider: VideoProvider;
  embedUrl: string;
  videoId?: string;
} {
  const url = String(rawUrl || '').trim();
  if (!url) return { provider: 'mp4', embedUrl: '' };

  // YouTube (watch?v=, youtu.be/, shorts/, embed/)
  const ytMatch =
    url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{6,20})/) ||
    url.match(/[?&]v=([a-zA-Z0-9_-]{6,20})/);
  if (ytMatch?.[1]) {
    return {
      provider: 'youtube',
      videoId: ytMatch[1],
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?rel=0&modestbranding=1&playsinline=1`,
    };
  }

  // Google Drive
  const driveMatch =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (driveMatch?.[1]) {
    return {
      provider: 'drive',
      videoId: driveMatch[1],
      embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
    };
  }

  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d{5,15})/);
  if (vimeoMatch?.[1]) {
    return {
      provider: 'vimeo',
      videoId: vimeoMatch[1],
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}?title=0&byline=0&portrait=0`,
    };
  }

  return {
    provider: 'mp4',
    embedUrl: url,
  };
}

export async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 1024,
  maxHeight = 1024,
  quality = 0.72
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('تنسيق الصورة غير مدعوم.'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxWidth || h > maxHeight) {
          const ratio = Math.min(maxWidth / w, maxHeight / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('تعذر تهيئة ضغط الصورة.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 360000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.55);
        }
        if (dataUrl.length > 460000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.4);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function saveVideoLesson(lesson: VideoLesson) {
  const clean = stripUndefinedFields({
    ...lesson,
    updatedAt: new Date().toISOString(),
  });
  const res = await persistDoc(
    'videoLessons',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `حصة فيديو: ${clean.title}`
  );
  await logAudit('حفظ حصة فيديو', `تم حفظ حصة "${clean.title}" (${clean.subject})`, 'videoLessons', clean.id);
  return res;
}

export async function deleteVideoLessonById(lessonId: string, title: string) {
  const res = await removeDoc('videoLessons', lessonId, `حذف حصة فيديو: ${title}`);
  await logAudit('حذف حصة فيديو', `تم حذف الحصة "${title}"`, 'videoLessons', lessonId);
  return res;
}

export async function fetchVideoLessons(): Promise<VideoLesson[]> {
  if (!navigator.onLine) {
    const snap = await loadIdbSnapshot<VideoLesson[]>('videoLessons');
    return snap?.data || [];
  }
  try {
    const snap = await getDocs(collection(db, 'videoLessons'));
    const list = snap.docs
      .map((d) => d.data() as VideoLesson)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    void saveIdbSnapshot('videoLessons', list);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'videoLessons');
    return [];
  }
}

export async function saveVideoWatchProgress(progress: VideoWatchProgress) {
  const clean = stripUndefinedFields(progress);
  await upsertOfflineSnapshotRecord('videoProgress', clean as unknown as Record<string, unknown>);
  if (!navigator.onLine) {
    enqueuePendingSync({
      collection: 'videoProgress',
      docId: clean.id,
      action: 'set',
      payload: clean as unknown as Record<string, unknown>,
      label: `تقدم مشاهدة: ${clean.percentWatched}%`,
    });
    return;
  }
  try {
    await setDoc(doc(db, 'videoProgress', clean.id), clean, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videoProgress/${clean.id}`);
  }
}

export async function fetchVideoProgressForStudent(studentId: string): Promise<VideoWatchProgress[]> {
  if (!studentId) return [];
  if (!navigator.onLine) {
    const cached = await loadIdbSnapshot<VideoWatchProgress[]>('videoProgress');
    return (cached?.data || []).filter((p) => p.studentId === studentId);
  }
  try {
    const snap = await getDocs(query(collection(db, 'videoProgress'), where('studentId', '==', studentId)));
    return snap.docs.map((d) => d.data() as VideoWatchProgress);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'videoProgress');
    return [];
  }
}

export async function fetchAllVideoProgress(): Promise<VideoWatchProgress[]> {
  if (!navigator.onLine) {
    const cached = await loadIdbSnapshot<VideoWatchProgress[]>('videoProgress');
    return cached?.data || [];
  }
  try {
    const snap = await getDocs(collection(db, 'videoProgress'));
    return snap.docs.map((d) => d.data() as VideoWatchProgress);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'videoProgress');
    return [];
  }
}

export async function saveSmartWhiteboard(board: SmartWhiteboard) {
  const clean = stripUndefinedFields({
    ...board,
    pages: board.pages.slice(0, 30),
    updatedAt: new Date().toISOString(),
  });
  const serializedSize = JSON.stringify(clean).length;
  if (serializedSize > 850000) {
    throw new Error('حجم بيانات السبورة كبير جداً — يرجى تقليل الصور المرفقة أو تقسيم الصفحات.');
  }
  return persistDoc(
    'smartWhiteboards',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `سبورة ذكية: ${clean.title}`
  );
}

export async function deleteSmartWhiteboardById(boardId: string, title: string) {
  const res = await removeDoc('smartWhiteboards', boardId, `حذف سبورة: ${title}`);
  await logAudit('حذف سبورة ذكية', `تم حذف السبورة "${title}"`, 'smartWhiteboards', boardId);
  return res;
}

export async function fetchSmartWhiteboards(): Promise<SmartWhiteboard[]> {
  if (!navigator.onLine) {
    const cached = await loadIdbSnapshot<SmartWhiteboard[]>('smartWhiteboards');
    return cached?.data || [];
  }
  try {
    const snap = await getDocs(collection(db, 'smartWhiteboards'));
    const list = snap.docs
      .map((d) => d.data() as SmartWhiteboard)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    void saveIdbSnapshot('smartWhiteboards', list);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'smartWhiteboards');
    return [];
  }
}

export function subscribeSmartWhiteboard(
  boardId: string,
  onData: (board: SmartWhiteboard | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'smartWhiteboards', boardId),
    (snap) => {
      onData(snap.exists() ? (snap.data() as SmartWhiteboard) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `smartWhiteboards/${boardId}`);
    }
  );
}

export function subscribeLiveWhiteboards(
  onData: (boards: SmartWhiteboard[]) => void
): () => void {
  const q = query(collection(db, 'smartWhiteboards'), where('sharedWithStudents', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as SmartWhiteboard)
        .sort((a, b) => Number(b.isLive) - Number(a.isLive) || b.updatedAt.localeCompare(a.updatedAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'smartWhiteboards');
    }
  );
}

export async function submitPaymentTransferRequest(req: PaymentTransferRequest) {
  const clean = stripUndefinedFields(req);
  await upsertOfflineSnapshotRecord('paymentTransferRequests', clean as unknown as Record<string, unknown>);
  if (!navigator.onLine) {
    enqueuePendingSync({
      collection: 'paymentTransferRequests',
      docId: clean.id,
      action: 'set',
      payload: clean as unknown as Record<string, unknown>,
      label: `إيصال تحويل: ${clean.amount} ج.م`,
    });
    return { synced: false };
  }
  try {
    await setDoc(doc(db, 'paymentTransferRequests', clean.id), clean);
    return { synced: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `paymentTransferRequests/${clean.id}`);
    throw error;
  }
}

export async function fetchPaymentTransferRequestsForStudent(
  studentId: string
): Promise<PaymentTransferRequest[]> {
  if (!studentId) return [];
  if (!navigator.onLine) {
    const cached = await loadIdbSnapshot<PaymentTransferRequest[]>('paymentTransferRequests');
    return (cached?.data || []).filter((r) => r.studentId === studentId);
  }
  try {
    const snap = await getDocs(
      query(collection(db, 'paymentTransferRequests'), where('studentId', '==', studentId))
    );
    return snap.docs
      .map((d) => d.data() as PaymentTransferRequest)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'paymentTransferRequests');
    return [];
  }
}

export async function approvePaymentTransferRequest(params: {
  request: PaymentTransferRequest;
  studentMonthlyFee: number;
  reviewerUid: string;
  reviewerName: string;
}): Promise<Payment> {
  const cleanRef = (params.request.transactionRef || '').trim();
  if (cleanRef && navigator.onLine) {
    try {
      const dupSnap = await getDocs(
        query(collection(db, 'paymentTransferRequests'), where('transactionRef', '==', cleanRef))
      );
      const duplicate = dupSnap.docs
        .map((d) => d.data() as PaymentTransferRequest)
        .find((r) => r.id !== params.request.id && r.status === 'approved');
      if (duplicate) {
        throw new Error(
          `رقم العملية المرجعي (${cleanRef}) معتمد مسبقاً لإيصال الطالب (${duplicate.studentName}) — يرجى المراجعة منعاً للتكرار.`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('معتمد مسبقاً')) {
        throw err;
      }
    }
  }

  const now = new Date().toISOString();
  const paymentId = makeId('pay');
  const reqAmt = Math.max(params.request.amount, Number(params.studentMonthlyFee) || params.request.amount);
  const paidAmt = params.request.amount;
  const remAmt = Math.max(0, reqAmt - paidAmt);
  const methodLabel =
    params.request.method === 'vodafone_cash'
      ? 'فودافون كاش'
      : params.request.method === 'instapay'
      ? 'إنستاباي InstaPay'
      : params.request.method === 'fawry'
      ? 'فوري'
      : 'تحويل بنكي';

  const payment: Payment = {
    id: paymentId,
    studentId: params.request.studentId,
    studentName: params.request.studentName,
    monthKey: params.request.monthKey,
    requiredAmount: reqAmt,
    paidAmount: paidAmt,
    remainingAmount: remAmt,
    status: remAmt === 0 ? 'paid' : 'partial',
    paymentDate: now.slice(0, 10),
    method: methodLabel,
    receiptCode: params.request.receiptCode,
    transferRequestId: params.request.id,
    notes: params.request.transactionRef
      ? `مرجع التحويل: ${params.request.transactionRef}`
      : 'اعتماد تحويل إلكتروني من البوابة',
    createdAt: now,
  };

  await savePayment(payment);

  const updatedReq: PaymentTransferRequest = stripUndefinedFields({
    ...params.request,
    status: 'approved',
    reviewedByUid: params.reviewerUid,
    reviewedByName: params.reviewerName,
    createdPaymentId: paymentId,
    updatedAt: now,
  });

  await persistDoc(
    'paymentTransferRequests',
    updatedReq.id,
    updatedReq as unknown as Record<string, unknown>,
    `اعتماد تحويل ${updatedReq.studentName}`
  );
  await logAudit(
    'اعتماد تحويل مالي إلكتروني',
    `تم اعتماد إيصال ${updatedReq.receiptCode} بمبلغ ${paidAmt} ج.م للطالب ${updatedReq.studentName}`,
    'paymentTransferRequests',
    updatedReq.id
  );
  return payment;
}

export async function rejectPaymentTransferRequest(params: {
  request: PaymentTransferRequest;
  reason: string;
  reviewerUid: string;
  reviewerName: string;
}) {
  const now = new Date().toISOString();
  const updatedReq: PaymentTransferRequest = stripUndefinedFields({
    ...params.request,
    status: 'rejected',
    rejectionReason: params.reason.trim() || 'بيانات التحويل غير مطابقة — يرجى مراجعة الإيصال.',
    reviewedByUid: params.reviewerUid,
    reviewedByName: params.reviewerName,
    updatedAt: now,
  });
  await persistDoc(
    'paymentTransferRequests',
    updatedReq.id,
    updatedReq as unknown as Record<string, unknown>,
    `رفض تحويل ${updatedReq.studentName}`
  );
  await logAudit(
    'رفض طلب تحويل مالي',
    `تم رفض إيصال ${updatedReq.receiptCode} للطالب ${updatedReq.studentName}: ${updatedReq.rejectionReason}`,
    'paymentTransferRequests',
    updatedReq.id
  );
  return updatedReq;
}

export interface UnlockEvaluationReason {
  label: string;
  actionType: 'video' | 'exam' | 'payment';
  targetId?: string;
  progressPct?: number;
  requiredPct?: number;
}

export function evaluateLessonUnlockStatus(params: {
  rule?: LessonUnlockRule;
  requirePaidSubscription?: boolean;
  videoProgressList: VideoWatchProgress[];
  examAttempts: Array<{ examId: string; totalScore?: number; maxScore?: number; scorePct?: number; status?: string }>;
  paymentsSummary?: Array<{ monthKey: string; status: string }>;
  monthlyFee?: number;
  totalPaid?: number;
}): {
  locked: boolean;
  reasons: UnlockEvaluationReason[];
} {
  const rule = params.rule;
  const reasons: UnlockEvaluationReason[] = [];

  if (params.requirePaidSubscription || rule?.requirePaidStatus) {
    const currentMonth = new Date().toISOString().slice(0, 7);
    const hasPaidCurrentMonth = (params.paymentsSummary || []).some(
      (p) => p.monthKey === currentMonth && p.status === 'paid'
    );
    const hasZeroFee = (params.monthlyFee || 0) <= 0;
    const isCovered = hasPaidCurrentMonth || hasZeroFee || (params.totalPaid || 0) >= (params.monthlyFee || 0);
    if (!isCovered) {
      reasons.push({
        label: `يلزم تأكيد سداد اشتراك الشهر الحالي (${currentMonth}) لفتح هذا المحتوى`,
        actionType: 'payment',
      });
    }
  }

  if (rule?.requireVideoId) {
    const reqPct = Math.max(10, Math.min(100, Number(rule.minVideoPercent ?? 70)));
    const prog = params.videoProgressList.find((p) => p.videoId === rule.requireVideoId);
    const actualPct = prog ? Math.round(prog.percentWatched) : 0;
    if (!prog?.completed && actualPct < reqPct) {
      reasons.push({
        label: `يجب مشاهدة حصة «${rule.requireVideoTitle || 'الشرح المطلوب'}» بنسبة ${reqPct}% على الأقل (مشاهدتك الحالية: ${actualPct}%)`,
        actionType: 'video',
        targetId: rule.requireVideoId,
        progressPct: actualPct,
        requiredPct: reqPct,
      });
    }
  }

  if (rule?.requireExamId) {
    const reqScore = Math.max(10, Math.min(100, Number(rule.minExamPercent ?? 60)));
    const matchingAttempts = params.examAttempts.filter((a) => a.examId === rule.requireExamId);
    const bestPct = matchingAttempts.reduce((max, a) => {
      const pct =
        typeof a.scorePct === 'number'
          ? a.scorePct
          : a.maxScore && a.maxScore > 0 && typeof a.totalScore === 'number'
          ? Math.round((a.totalScore / a.maxScore) * 100)
          : 0;
      return Math.max(max, pct);
    }, 0);
    if (matchingAttempts.length === 0 || bestPct < reqScore) {
      reasons.push({
        label: `يجب اجتياز اختبار «${rule.requireExamTitle || 'الاختبار التمهيدي'}» بدرجة ${reqScore}% فأكثر (أعلى درجة لك: ${bestPct}%)`,
        actionType: 'exam',
        targetId: rule.requireExamId,
        progressPct: bestPct,
        requiredPct: reqScore,
      });
    }
  }

  return {
    locked: reasons.length > 0,
    reasons,
  };
}

// =====================================================================
// Strategic Platform Security, Cloud Recycle Bin, Sessions & Auto-Backup
// =====================================================================

const SESSION_ID_KEY = 'mr_aboo_device_session_id_v1';
const SESSION_CREATED_AT_KEY = 'mr_aboo_device_session_ts_v1';
const AUTO_BACKUP_GUARD_KEY = 'mr_aboo_last_auto_backup_check_v1';

export function getOrCreateClientSessionId(): { sessionId: string; createdAtMs: number } {
  try {
    let sid = localStorage.getItem(SESSION_ID_KEY);
    let ts = Number(localStorage.getItem(SESSION_CREATED_AT_KEY) || 0);
    if (!sid || !/^[a-zA-Z0-9_-]{8,128}$/.test(sid)) {
      sid = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      ts = Date.now();
      localStorage.setItem(SESSION_ID_KEY, sid);
      localStorage.setItem(SESSION_CREATED_AT_KEY, String(ts));
    }
    if (!ts || Number.isNaN(ts)) {
      ts = Date.now();
      localStorage.setItem(SESSION_CREATED_AT_KEY, String(ts));
    }
    return { sessionId: sid, createdAtMs: ts };
  } catch {
    return { sessionId: `sess_${Date.now().toString(36)}`, createdAtMs: Date.now() };
  }
}

export function getClientDeviceInfo(): {
  deviceLabel: string;
  browserName: string;
  platformName: string;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platformName = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac/i.test(ua)
    ? 'macOS'
    : 'Linux/Web';
  const browserName = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
    ? 'Chrome'
    : /Firefox\//i.test(ua)
    ? 'Firefox'
    : /Safari\//i.test(ua)
    ? 'Safari'
    : 'Browser';
  const isMobile = /Mobile|Android|iPhone/i.test(ua);
  const deviceLabel = `${isMobile ? 'جهاز محمول' : 'حاسوب'} (${platformName} • ${browserName})`;
  return { deviceLabel, browserName, platformName };
}

export async function logSecurityAlert(params: {
  category: SecurityAlertCategory;
  severity: SecurityAlertSeverity;
  title: string;
  details: string;
  targetId?: string;
}): Promise<SecurityAlertEntry | null> {
  const user = auth.currentUser;
  if (!user || !navigator.onLine) return null;
  const now = new Date().toISOString();
  const entry: SecurityAlertEntry = stripUndefinedFields({
    id: makeId('sec'),
    category: params.category,
    severity: params.severity,
    title: params.title.trim().slice(0, 220),
    details: params.details.trim().slice(0, 1500),
    actorUid: user.uid,
    actorName: (user.displayName || user.email || 'مسؤول المنصة').trim().slice(0, 150),
    targetId: params.targetId?.trim() ? params.targetId.trim().slice(0, 250) : undefined,
    acknowledged: false,
    createdAt: now,
  });
  try {
    await setDoc(doc(db, 'securityAlerts', entry.id), entry);
    recordCloudOp('write');
    return entry;
  } catch {
    return null;
  }
}

export async function loadSecurityAlertsAsOwner(): Promise<SecurityAlertEntry[]> {
  assertOwnerAccess('عرض التنبيهات الأمنية');
  if (!navigator.onLine) return [];
  const snap = await getDocs(collection(db, 'securityAlerts'));
  recordCloudOp('read');
  return snap.docs
    .map((d) => d.data() as SecurityAlertEntry)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function acknowledgeSecurityAlert(alertId: string): Promise<void> {
  assertOwnerAccess('مراجعة تنبيه أمني');
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'securityAlerts', alertId), {
    acknowledged: true,
    acknowledgedAt: now,
    acknowledgedByUid: auth.currentUser?.uid || 'owner',
  });
  recordCloudOp('write');
}

type FirestoreAllowedDeletedType =
  | 'student'
  | 'group'
  | 'exam'
  | 'libraryItem'
  | 'diplomaMember'
  | 'diplomaSource'
  | 'diplomaTask';

function mapToFirestoreDeletedType(entityType: DeletedRecordEntityType): FirestoreAllowedDeletedType {
  switch (entityType) {
    case 'student':
      return 'student';
    case 'group':
      return 'group';
    case 'exam':
      return 'exam';
    case 'diploma_member':
      return 'diplomaMember';
    case 'diploma_source':
      return 'diplomaSource';
    case 'diploma_task':
      return 'diplomaTask';
    case 'library_item':
    case 'libraryItem':
    case 'curriculum_entry':
    case 'curriculum_notebook':
    case 'generated_product':
    case 'poster_deck':
    case 'announcement':
    default:
      return 'libraryItem';
  }
}

export async function snapshotToRecycleBin(params: {
  entityType: DeletedRecordEntityType;
  entityId: string;
  title: string;
  subtitle?: string;
  sourceCollection: string;
  payload: Record<string, unknown>;
  isCascadeBundle?: boolean;
  linkedRecordsCount?: number;
}): Promise<DeletedRecordEntry | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();
  const cleanedPayload = stripUndefinedFields({ ...params.payload });
  if (typeof cleanedPayload.fileDataUrl === 'string' && cleanedPayload.fileDataUrl.length > 350000) {
    cleanedPayload.fileDataUrl = '';
  }
  let rawJson = JSON.stringify(cleanedPayload);
  if (rawJson.length > 700000 && Array.isArray(cleanedPayload.linkedSnapshots)) {
    cleanedPayload.linkedSnapshots = (cleanedPayload.linkedSnapshots as Array<unknown>).slice(0, 60);
    rawJson = JSON.stringify(cleanedPayload);
  }
  if (rawJson.length > 740000) {
    return null;
  }

  const entryId = makeId('del');
  const cleanTitle = (params.title || params.entityId).trim().slice(0, 220);
  const deletedByName = (user.displayName || user.email || 'مسؤول المنصة').trim().slice(0, 150);

  // Strictly match firestore.rules isValidDeletedRecord allowed keys & types
  const firestoreDoc = {
    id: entryId,
    entityType: mapToFirestoreDeletedType(params.entityType),
    entityId: params.entityId.slice(0, 128),
    title: cleanTitle,
    deletedByUid: user.uid,
    deletedByName,
    deletedAt: now,
    payload: stripUndefinedFields({
      entityTypeOriginal: params.entityType,
      sourceCollection: params.sourceCollection,
      subtitle: params.subtitle?.trim() ? params.subtitle.trim().slice(0, 220) : '',
      expiresAt,
      payloadJson: rawJson,
      isCascadeBundle: Boolean(params.isCascadeBundle),
      linkedRecordsCount: Number(params.linkedRecordsCount) || 0,
    }),
  };

  const entry: DeletedRecordEntry = stripUndefinedFields({
    id: entryId,
    entityType: params.entityType,
    entityId: params.entityId,
    title: cleanTitle,
    subtitle: params.subtitle?.trim() ? params.subtitle.trim().slice(0, 220) : undefined,
    sourceCollection: params.sourceCollection,
    payloadJson: rawJson,
    deletedByUid: user.uid,
    deletedByName,
    deletedAt: now,
    expiresAt,
    isCascadeBundle: Boolean(params.isCascadeBundle),
    linkedRecordsCount: Number(params.linkedRecordsCount) || 0,
  });

  try {
    await persistDoc('deletedRecords', entryId, firestoreDoc, `سلة المحذوفات: ${entry.title}`);
    return entry;
  } catch {
    return null;
  }
}

function normalizeDeletedRecordDoc(raw: Record<string, unknown>): DeletedRecordEntry {
  const inner = (raw.payload && typeof raw.payload === 'object'
    ? (raw.payload as Record<string, unknown>)
    : null);
  const origType = (inner?.entityTypeOriginal || raw.entityType || 'library_item') as DeletedRecordEntityType;
  const sourceCol = String(
    inner?.sourceCollection ||
      raw.sourceCollection ||
      (origType === 'student'
        ? 'students'
        : origType === 'group'
        ? 'groups'
        : origType === 'exam'
        ? 'exams'
        : 'libraryItems')
  );
  const payloadJson =
    typeof raw.payloadJson === 'string'
      ? raw.payloadJson
      : typeof inner?.payloadJson === 'string'
      ? inner.payloadJson
      : JSON.stringify(inner || {});

  return {
    id: String(raw.id || ''),
    entityType: origType,
    entityId: String(raw.entityId || ''),
    title: String(raw.title || raw.entityId || ''),
    subtitle: typeof inner?.subtitle === 'string' && inner.subtitle ? inner.subtitle : (raw.subtitle as string | undefined),
    sourceCollection: sourceCol,
    payloadJson,
    deletedByUid: String(raw.deletedByUid || ''),
    deletedByName: String(raw.deletedByName || 'مسؤول المنصة'),
    deletedAt: String(raw.deletedAt || ''),
    expiresAt: typeof inner?.expiresAt === 'string' ? inner.expiresAt : (raw.expiresAt as string | undefined),
    restoredAt: typeof raw.restoredAt === 'string' ? raw.restoredAt : undefined,
    isCascadeBundle: Boolean(inner?.isCascadeBundle),
    linkedRecordsCount: Number(inner?.linkedRecordsCount) || 0,
  };
}

export async function loadDeletedRecordsAsOwner(): Promise<DeletedRecordEntry[]> {
  assertOwnerAccess('استعراض سلة المحذوفات السحابية');
  if (!navigator.onLine) {
    const cached = await loadIdbSnapshot<DeletedRecordEntry[]>('deletedRecords');
    return Array.isArray(cached?.data)
      ? cached.data.map((r) => normalizeDeletedRecordDoc(r as unknown as Record<string, unknown>))
      : [];
  }
  const snap = await getDocs(collection(db, 'deletedRecords'));
  recordCloudOp('read');
  const list = snap.docs
    .map((d) => normalizeDeletedRecordDoc(d.data() as Record<string, unknown>))
    .sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || ''));
  void saveIdbSnapshot('deletedRecords', list);
  return list;
}

export async function restoreDeletedRecordAsOwner(
  record: DeletedRecordEntry
): Promise<{ collection: string; id: string; restoredLinkedCount: number }> {
  assertOwnerAccess('استعادة سجل من سلة المحذوفات');
  const parsed = JSON.parse(record.payloadJson) as Record<string, unknown>;
  const now = new Date().toISOString();
  let restoredLinkedCount = 0;

  if (parsed && typeof parsed === 'object' && parsed.__cascadeBundle === true && parsed.primary) {
    const primaryData: Record<string, unknown> = stripUndefinedFields({
      ...(parsed.primary as Record<string, unknown>),
      updatedAt: now,
    });
    const docId = String(primaryData['id'] || primaryData['uid'] || record.entityId);
    await persistDoc(
      record.sourceCollection,
      docId,
      primaryData,
      `استعادة من المحذوفات: ${record.title}`
    );
    const linkedList = Array.isArray(parsed.linkedSnapshots)
      ? (parsed.linkedSnapshots as Array<{ collection: string; id: string; data: Record<string, unknown> }>)
      : [];
    for (const linked of linkedList) {
      if (!linked?.collection || !linked?.id || !linked?.data) continue;
      try {
        await persistDoc(
          linked.collection,
          linked.id,
          stripUndefinedFields(linked.data),
          `استعادة سجل مرتبط (${linked.collection})`
        );
        restoredLinkedCount += 1;
      } catch {
        // best effort for optional child records
      }
    }
    await removeDoc('deletedRecords', record.id, `إزالة من سلة المحذوفات: ${record.title}`);
    await logAudit(
      'استعادة حزمة من سلة المحذوفات',
      `تمت استعادة "${record.title}" مع ${restoredLinkedCount} سجل مرتبط`,
      record.sourceCollection,
      docId
    );
    return { collection: record.sourceCollection, id: docId, restoredLinkedCount };
  }

  const docId = String(parsed.id || parsed.uid || record.entityId);
  const restoredPayload = stripUndefinedFields({
    ...parsed,
    updatedAt: now,
  });
  await persistDoc(
    record.sourceCollection,
    docId,
    restoredPayload,
    `استعادة من المحذوفات: ${record.title}`
  );
  await removeDoc('deletedRecords', record.id, `إزالة من سلة المحذوفات: ${record.title}`);
  await logAudit(
    'استعادة من سلة المحذوفات',
    `تمت استعادة "${record.title}" إلى مجموعة ${record.sourceCollection}`,
    record.sourceCollection,
    docId
  );
  await logSecurityAlert({
    category: 'role_change',
    severity: 'medium',
    title: `استعادة سجل محذوف: ${record.title}`,
    details: `أعيد السجل إلى (${record.sourceCollection}) بواسطة المالك.`,
    targetId: docId,
  }).catch(() => {});
  return { collection: record.sourceCollection, id: docId, restoredLinkedCount: 0 };
}

export async function permanentlyDeleteTrashRecordAsOwner(recordId: string, title: string): Promise<void> {
  assertOwnerAccess('مسح نهائي من سلة المحذوفات');
  await removeDoc('deletedRecords', recordId, `مسح نهائي: ${title}`);
}

export async function permanentlyDeleteTrashRecordsBatchAsOwner(
  records: Array<{ id: string; title: string }>
): Promise<number> {
  assertOwnerAccess('مسح جماعي نهائي من سلة المحذوفات');
  let count = 0;
  for (const r of records) {
    await removeDoc('deletedRecords', r.id, `مسح نهائي: ${r.title}`);
    count += 1;
  }
  await logAudit(
    'تفريغ سجل المحذوفات',
    `تم المسح النهائي لعدد ${count} سجل من سلة المحذوفات السحابية`,
    'deletedRecords'
  ).catch(() => {});
  return count;
}

export type RootPurgeEntityType =
  | 'student'
  | 'group'
  | 'exam'
  | 'library_item'
  | 'curriculum_entry'
  | 'curriculum_notebook'
  | 'generated_product'
  | 'announcement'
  | 'diploma_member';

export interface RootDependencyPreview {
  entityType: RootPurgeEntityType;
  entityId: string;
  sourceCollection: string;
  breakdown: Array<{ collection: string; label: string; count: number }>;
  totalLinkedDocs: number;
  unlinksNeeded: number;
}

const COLLECTION_ARABIC_LABELS: Record<string, string> = {
  studentPortals: 'بوابة الطالب السحابية',
  studentAchievements: 'إنجازات وشهادات الطالب',
  attendanceRecords: 'سجلات الحضور والغياب',
  evaluations: 'سجلات التقييمات',
  payments: 'المدفوعات والإيصالات المالية',
  paymentTransferRequests: 'طلبات التحويل الإلكتروني',
  remedialAssignments: 'الخطط والواجبات العلاجية',
  examAttempts: 'محاولات ودرجات الامتحانات',
  homeworkSubmissions: 'تسليمات الواجبات المصورة',
  pointRewards: 'نقاط التميز والمكافآت',
  portalInvites: 'دعوات وأكواد الدخول',
  userLinks: 'ربط الحسابات الشخصية',
  scheduleSlots: 'حصص الجدول الأسبوعي',
  groupLeaderboards: 'ترتيب الصدارة للمجموعة',
  examAnswerKeys: 'نماذج الإجابة السرية',
  diplomaAttempts: 'محاولات اختبارات الدبلومة',
  diplomaJoinRequests: 'طلبات الالتحاق بالدبلومة',
};

function getPrimaryCollectionForRootType(entityType: RootPurgeEntityType): string {
  switch (entityType) {
    case 'student':
      return 'students';
    case 'group':
      return 'groups';
    case 'exam':
      return 'exams';
    case 'library_item':
      return 'libraryItems';
    case 'curriculum_entry':
      return 'curriculumEntries';
    case 'curriculum_notebook':
      return 'curriculumNotebooks';
    case 'generated_product':
      return 'generatedProducts';
    case 'announcement':
      return 'announcements';
    case 'diploma_member':
      return 'diplomaMembers';
  }
}

async function collectRootLinkedDocs(
  entityType: RootPurgeEntityType,
  entityId: string
): Promise<{
  sourceCollection: string;
  primaryData: Record<string, unknown> | null;
  linkedDocs: Array<{ collection: string; id: string; ref: ReturnType<typeof doc>; data: Record<string, unknown> }>;
  studentGroupUnlinks: Array<{ studentId: string; nextGroupIds: string[] }>;
}> {
  const sourceCollection = getPrimaryCollectionForRootType(entityType);
  let primaryData: Record<string, unknown> | null = null;
  const linkedDocs: Array<{ collection: string; id: string; ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
  const studentGroupUnlinks: Array<{ studentId: string; nextGroupIds: string[] }> = [];

  if (!navigator.onLine) {
    return { sourceCollection, primaryData, linkedDocs, studentGroupUnlinks };
  }

  try {
    const primarySnap = await getDoc(doc(db, sourceCollection, entityId));
    if (primarySnap.exists()) {
      primaryData = primarySnap.data() as Record<string, unknown>;
    }
  } catch {
    // ignore missing doc
  }

  const queryAndPush = async (col: string, field: string, value: string) => {
    try {
      const snap = await getDocs(query(collection(db, col), where(field, '==', value)));
      snap.docs.forEach((d) => {
        linkedDocs.push({
          collection: col,
          id: d.id,
          ref: d.ref,
          data: d.data() as Record<string, unknown>,
        });
      });
    } catch {
      // ignore unavailable collection or rule mismatch
    }
  };

  const tryDirectDoc = async (col: string, id: string) => {
    try {
      const ref = doc(db, col, id);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        linkedDocs.push({
          collection: col,
          id: snap.id,
          ref,
          data: snap.data() as Record<string, unknown>,
        });
      }
    } catch {
      // ignore
    }
  };

  if (entityType === 'student') {
    await Promise.all([
      tryDirectDoc('studentPortals', entityId),
      tryDirectDoc('studentAchievements', entityId),
      queryAndPush('attendanceRecords', 'studentId', entityId),
      queryAndPush('evaluations', 'studentId', entityId),
      queryAndPush('payments', 'studentId', entityId),
      queryAndPush('paymentTransferRequests', 'studentId', entityId),
      queryAndPush('remedialAssignments', 'studentId', entityId),
      queryAndPush('examAttempts', 'studentId', entityId),
      queryAndPush('homeworkSubmissions', 'studentId', entityId),
      queryAndPush('pointRewards', 'studentId', entityId),
      queryAndPush('portalInvites', 'studentId', entityId),
      queryAndPush('userLinks', 'studentId', entityId),
    ]);
  } else if (entityType === 'group') {
    await Promise.all([
      tryDirectDoc('groupLeaderboards', entityId),
      queryAndPush('scheduleSlots', 'groupId', entityId),
      queryAndPush('attendanceRecords', 'groupId', entityId),
      queryAndPush('pointRewards', 'groupId', entityId),
    ]);
    try {
      const stuSnap = await getDocs(collection(db, 'students'));
      stuSnap.docs.forEach((d) => {
        const stu = d.data() as Student;
        if (Array.isArray(stu.groupIds) && stu.groupIds.includes(entityId)) {
          studentGroupUnlinks.push({
            studentId: stu.id,
            nextGroupIds: stu.groupIds.filter((gid) => gid !== entityId),
          });
        }
      });
    } catch {
      // ignore
    }
  } else if (entityType === 'exam') {
    await Promise.all([
      tryDirectDoc('examAnswerKeys', entityId),
      queryAndPush('examAttempts', 'examId', entityId),
      queryAndPush('remedialAssignments', 'sourceExamId', entityId),
    ]);
  } else if (entityType === 'diploma_member') {
    await Promise.all([
      queryAndPush('diplomaAttempts', 'memberUid', entityId),
      queryAndPush('diplomaJoinRequests', 'uid', entityId),
    ]);
  }

  return { sourceCollection, primaryData, linkedDocs, studentGroupUnlinks };
}

export async function previewRootDependenciesAsOwner(
  entityType: RootPurgeEntityType,
  entityId: string
): Promise<RootDependencyPreview> {
  assertOwnerAccess('فحص الارتباطات الجذرية قبل الحذف');
  const { sourceCollection, linkedDocs, studentGroupUnlinks } = await collectRootLinkedDocs(
    entityType,
    entityId
  );
  const countsMap = new Map<string, number>();
  for (const item of linkedDocs) {
    countsMap.set(item.collection, (countsMap.get(item.collection) || 0) + 1);
  }
  const breakdown = Array.from(countsMap.entries()).map(([col, count]) => ({
    collection: col,
    label: COLLECTION_ARABIC_LABELS[col] || col,
    count,
  }));
  return {
    entityType,
    entityId,
    sourceCollection,
    breakdown,
    totalLinkedDocs: linkedDocs.length,
    unlinksNeeded: studentGroupUnlinks.length,
  };
}

export async function purgeEntityFromRootsAsOwner(params: {
  entityType: RootPurgeEntityType;
  entityId: string;
  title: string;
  subtitle?: string;
  keepUnifiedBackup: boolean;
}): Promise<{ deletedCount: number; unlinkedStudentsCount: number; backedUpToTrash: boolean }> {
  assertOwnerAccess('الحذف والإزالة من الجذور');
  const { sourceCollection, primaryData, linkedDocs, studentGroupUnlinks } =
    await collectRootLinkedDocs(params.entityType, params.entityId);

  let backedUpToTrash = false;
  if (params.keepUnifiedBackup) {
    const bundlePayload: Record<string, unknown> = {
      __cascadeBundle: true,
      primary: primaryData || { id: params.entityId, title: params.title },
      linkedSnapshots: linkedDocs.slice(0, 120).map((d) => ({
        collection: d.collection,
        id: d.id,
        data: d.data,
      })),
    };
    const saved = await snapshotToRecycleBin({
      entityType: params.entityType,
      entityId: params.entityId,
      title: params.title,
      subtitle: params.subtitle,
      sourceCollection,
      payload: bundlePayload,
      isCascadeBundle: linkedDocs.length > 0,
      linkedRecordsCount: linkedDocs.length,
    });
    backedUpToTrash = Boolean(saved);
  }

  // Delete primary + all linked child documents in safe chunks
  const allRefs = [doc(db, sourceCollection, params.entityId), ...linkedDocs.map((d) => d.ref)];
  if (navigator.onLine) {
    for (let i = 0; i < allRefs.length; i += 400) {
      const chunk = allRefs.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((r) => batch.delete(r));
      await batch.commit();
      recordCloudOp('write');
    }
    for (const unlink of studentGroupUnlinks) {
      try {
        await updateDoc(doc(db, 'students', unlink.studentId), {
          groupIds: unlink.nextGroupIds,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // ignore individual unlink warning
      }
    }
  } else {
    enqueuePendingSync({
      collection: sourceCollection,
      docId: params.entityId,
      action: 'delete',
      label: `إزالة جذرية: ${params.title}`,
    });
  }

  await removeOfflineSnapshotRecord(sourceCollection, params.entityId);
  await logAudit(
    'حذف وإزالة من الجذور',
    `تمت إزالة "${params.title}" (${sourceCollection}) مع ${linkedDocs.length} سجل مرتبط${backedUpToTrash ? ' مع نسخة في السلة الموحدة' : ' نهائياً دون نسخة'}`,
    sourceCollection,
    params.entityId
  ).catch(() => {});
  await logSecurityAlert({
    category: 'bulk_delete',
    severity: params.keepUnifiedBackup ? 'medium' : 'high',
    title: `حذف جذري: ${params.title}`,
    details: `أزيل السجل (${sourceCollection}) و${linkedDocs.length} سجل تابع بواسطة المالك.`,
    targetId: params.entityId,
  }).catch(() => {});

  return {
    deletedCount: 1 + linkedDocs.length,
    unlinkedStudentsCount: studentGroupUnlinks.length,
    backedUpToTrash,
  };
}

export async function registerCurrentDeviceSession(params: {
  uid: string;
  email?: string;
  displayName?: string;
  roleLabel: string;
}): Promise<{ sessionId: string; createdAtMs: number; revoked: boolean }> {
  const { sessionId, createdAtMs } = getOrCreateClientSessionId();
  if (!navigator.onLine) {
    return { sessionId, createdAtMs, revoked: false };
  }
  const now = new Date().toISOString();
  const info = getClientDeviceInfo();
  try {
    const existingSnap = await getDoc(doc(db, 'userSessions', sessionId));
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as UserSessionRecord;
      if (existingData.revokedAt) {
        return { sessionId, createdAtMs, revoked: true };
      }
      await updateDoc(doc(db, 'userSessions', sessionId), {
        displayName: (params.displayName || params.email || 'مستخدم المنصة').trim().slice(0, 150),
        roleLabel: params.roleLabel.trim().slice(0, 100),
        deviceLabel: info.deviceLabel,
        browserName: info.browserName,
        platformName: info.platformName,
        lastActiveAt: now,
      });
      recordCloudOp('write');
      return { sessionId, createdAtMs, revoked: false };
    }

    const sessionDoc: UserSessionRecord = stripUndefinedFields({
      sessionId,
      uid: params.uid,
      email: params.email?.trim() ? params.email.trim().toLowerCase().slice(0, 200) : undefined,
      displayName: (params.displayName || params.email || 'مستخدم المنصة').trim().slice(0, 150),
      roleLabel: params.roleLabel.trim().slice(0, 100),
      deviceLabel: info.deviceLabel,
      browserName: info.browserName,
      platformName: info.platformName,
      createdAt: new Date(createdAtMs).toISOString(),
      lastActiveAt: now,
    });
    await setDoc(doc(db, 'userSessions', sessionId), sessionDoc);
    recordCloudOp('write');
    return { sessionId, createdAtMs, revoked: false };
  } catch {
    return { sessionId, createdAtMs, revoked: false };
  }
}

export async function checkCurrentSessionRevoked(
  settings?: PlatformSettings | null,
  currentSessionId?: string
): Promise<boolean> {
  const { sessionId, createdAtMs } = getOrCreateClientSessionId();
  const sid = currentSessionId || sessionId;
  if (settings?.sessionRevokedBefore && createdAtMs < settings.sessionRevokedBefore) {
    return true;
  }
  if (!navigator.onLine) return false;
  try {
    const snap = await getDoc(doc(db, 'userSessions', sid));
    if (snap.exists() && (snap.data() as UserSessionRecord).revokedAt) {
      return true;
    }
  } catch {
    // ignore transient offline checks
  }
  return false;
}

export async function loadActiveSessionsAsOwner(): Promise<UserSessionRecord[]> {
  assertOwnerAccess('استعراض الأجهزة والجلسات النشطة');
  if (!navigator.onLine) return [];
  const snap = await getDocs(collection(db, 'userSessions'));
  recordCloudOp('read');
  return snap.docs
    .map((d) => d.data() as UserSessionRecord)
    .sort((a, b) => (b.lastActiveAt || '').localeCompare(a.lastActiveAt || ''));
}

export async function revokeDeviceSessionAsOwner(sessionId: string): Promise<void> {
  assertOwnerAccess('إنهاء جلسة جهاز محدد');
  const now = new Date().toISOString();
  await updateDoc(doc(db, 'userSessions', sessionId), {
    revokedAt: now,
    revokedByUid: auth.currentUser?.uid || 'owner',
  });
  recordCloudOp('write');
  await logSecurityAlert({
    category: 'session_revoked',
    severity: 'high',
    title: 'إنهاء جلسة جهاز عن بُعد',
    details: `تم إلغاء صلاحية الجلسة (${sessionId}) من لوحة الأمان.`,
    targetId: sessionId,
  }).catch(() => {});
}

export async function revokeAllOtherSessionsAsOwner(
  settings: PlatformSettings,
  currentSessionId: string
): Promise<number> {
  assertOwnerAccess('تسجيل الخروج من جميع الأجهزة الأخرى');
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  // Advance local session creation timestamp past the cutoff so this Owner browser stays logged in
  try {
    localStorage.setItem(SESSION_CREATED_AT_KEY, String(nowMs + 2000));
  } catch {
    // ignore storage edge case
  }
  await savePlatformSettings({
    ...settings,
    sessionRevokedBefore: nowMs,
    updatedAt: now,
  });

  const sessions = await loadActiveSessionsAsOwner();
  let revokedCount = 0;
  for (const s of sessions) {
    if (s.sessionId === currentSessionId || s.revokedAt) continue;
    await updateDoc(doc(db, 'userSessions', s.sessionId), {
      revokedAt: now,
      revokedByUid: auth.currentUser?.uid || 'owner',
    }).catch(() => {});
    revokedCount++;
  }

  await logSecurityAlert({
    category: 'session_revoked',
    severity: 'critical',
    title: 'تفعيل خروج إجباري لجميع الأجهزة الأخرى',
    details: `تم إنهاء ${revokedCount} جلسة مسجلة وإبطال جميع الجلسات الأقدم من ${now}.`,
  }).catch(() => {});
  return revokedCount;
}

export function computeQuickChecksum(raw: string): string {
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `FNV-${(hash >>> 0).toString(16).toUpperCase().padStart(8, '0')}-${raw.length}`;
}

export function verifyBackupIntegrity(rawJson: string): {
  valid: boolean;
  checksum: string;
  recordCount: number;
  collections: number;
  warnings: string[];
  error?: string;
} {
  const checksum = computeQuickChecksum(rawJson);
  const inspected = inspectBackupJson(rawJson);
  if (!inspected.valid) {
    return {
      valid: false,
      checksum,
      recordCount: 0,
      collections: 0,
      warnings: [],
      error: inspected.error || 'فشل التحقق من بنية ملف النسخة الاحتياطية.',
    };
  }
  const warnings: string[] = [];
  if (inspected.totalRecords === 0) {
    warnings.push('النسخة الاحتياطية صالحة هيكلياً لكنها لا تحتوي على سجلات.');
  }
  const requiredCols = ['settings', 'groups', 'students'];
  for (const req of requiredCols) {
    if (!inspected.collectionCounts.some((c) => c.name === req)) {
      warnings.push(`المجموعة الأساسية "${req}" غير مدرجة في نطاق هذه النسخة.`);
    }
  }
  return {
    valid: true,
    checksum,
    recordCount: inspected.totalRecords,
    collections: inspected.collectionCounts.length,
    warnings,
  };
}

export async function loadBackupSnapshotsAsOwner(): Promise<BackupSnapshotMeta[]> {
  assertOwnerAccess('استعراض سجل النسخ الاحتياطي');
  if (!navigator.onLine) return [];
  const snap = await getDocs(collection(db, 'backupSnapshots'));
  recordCloudOp('read');
  return snap.docs
    .map((d) => d.data() as BackupSnapshotMeta)
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
}

export async function createAndVerifyBackupSnapshot(params: {
  trigger: 'auto' | 'manual';
  scope?: BackupScope;
}): Promise<{ rawJson: string; meta: BackupSnapshotMeta }> {
  assertOwnerAccess('إنشاء وفحص نسخة احتياطية');
  const scope = params.scope || 'all';
  const rawJson = await exportFullBackupJson(scope);
  const check = verifyBackupIntegrity(rawJson);
  const sizeBytes = new Blob([rawJson]).size;
  const now = new Date().toISOString();
  const meta: BackupSnapshotMeta = stripUndefinedFields({
    id: makeId('bkpsnap'),
    scope,
    trigger: params.trigger,
    recordCount: check.recordCount,
    sizeBytes,
    checksum: check.checksum,
    integrityStatus: check.valid ? 'verified' : 'failed',
    errorNote: check.error,
    createdByUid: auth.currentUser?.uid || 'owner',
    createdAt: now,
  });

  if (navigator.onLine) {
    await setDoc(doc(db, 'backupSnapshots', meta.id), meta).catch(() => {});
    recordCloudOp('write');
    try {
      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      const sqlCols: Record<string, Array<Record<string, unknown>>> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (SQL_MIRROR_COLLECTIONS.has(k) && Array.isArray(v)) {
          sqlCols[k] = v.filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object'));
        }
      }
      if (Object.keys(sqlCols).length > 0) {
        const headers = await getAuthHeader();
        void fetch('/api/sql/platform/sync-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            collections: sqlCols,
            saveSnapshot: true,
            snapshotLabel: `نسخة ${params.trigger === 'auto' ? 'تلقائية' : 'يدوية'} (${scope})`,
          }),
        }).catch(() => {});
      }
    } catch {
      // Non-blocking SQL backup mirror
    }
  }

  if (!check.valid) {
    await logSecurityAlert({
      category: 'backup_failed',
      severity: 'critical',
      title: 'فشل فحص سلامة النسخة الاحتياطية!',
      details: check.error || 'تعذر التحقق من سلامة لقطة النسخ الاحتياطي.',
      targetId: meta.id,
    }).catch(() => {});
  }

  return { rawJson, meta };
}

export async function syncAllCollectionsToSqlDatabase(): Promise<{
  totalUpserted: number;
  snapshotId: number | null;
}> {
  assertOwnerAccess('مزامنة بيانات المنصة مع قاعدة PostgreSQL');
  const rawJson = await exportFullBackupJson('all');
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  const sqlCols: Record<string, Array<Record<string, unknown>>> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (SQL_MIRROR_COLLECTIONS.has(k) && Array.isArray(v)) {
      sqlCols[k] = v.filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object'));
    }
  }
  const headers = await getAuthHeader();
  const resp = await fetch('/api/sql/platform/sync-batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({
      collections: sqlCols,
      saveSnapshot: true,
      snapshotLabel: 'مزامنة شاملة يدوية إلى PostgreSQL',
    }),
  });
  const data = await safeParseJsonResponse<{
    ok?: boolean;
    totalUpserted?: number;
    snapshotId?: number | null;
    error?: string;
  }>(resp);
  if (!resp.ok) throw new Error(data.error || 'تعذر مزامنة البيانات مع قاعدة SQL.');
  return {
    totalUpserted: data.totalUpserted || 0,
    snapshotId: data.snapshotId ?? null,
  };
}

export async function runAutoBackupIfDue(
  settings: PlatformSettings,
  isOnline: boolean
): Promise<BackupSnapshotMeta | null> {
  if (!isCurrentOwnerUser() || !isOnline) return null;
  if (settings.autoBackupEnabled === false) return null;
  const nowMs = Date.now();
  const lastAtMs = settings.lastAutoBackupAt ? new Date(settings.lastAutoBackupAt).getTime() : 0;
  if (lastAtMs && nowMs - lastAtMs < 24 * 60 * 60 * 1000) {
    return null;
  }
  try {
    const lastTabCheck = Number(localStorage.getItem(AUTO_BACKUP_GUARD_KEY) || 0);
    if (lastTabCheck && nowMs - lastTabCheck < 60 * 60 * 1000) {
      return null;
    }
    localStorage.setItem(AUTO_BACKUP_GUARD_KEY, String(nowMs));
  } catch {
    // ignore storage edge case
  }

  try {
    const { meta } = await createAndVerifyBackupSnapshot({ trigger: 'auto', scope: 'all' });
    await savePlatformSettings({
      ...settings,
      lastAutoBackupAt: meta.createdAt,
      updatedAt: meta.createdAt,
    });
    return meta;
  } catch {
    return null;
  }
}

export async function fetchWhatsappStatus(): Promise<{
  configured: boolean;
  mode: 'cloud_api' | 'wa_me_fallback';
}> {
  try {
    const authHeader = await getAuthHeader();
    const res = await fetch('/api/whatsapp/status', { headers: authHeader });
    if (!res.ok) return { configured: false, mode: 'wa_me_fallback' };
    return (await res.json()) as { configured: boolean; mode: 'cloud_api' | 'wa_me_fallback' };
  } catch {
    return { configured: false, mode: 'wa_me_fallback' };
  }
}

export async function dispatchWhatsappMessage(params: {
  toPhone: string;
  recipientName?: string;
  relatedRequestId?: string;
  text: string;
  mode?: 'auto' | 'opened_link';
}): Promise<{
  ok: boolean;
  mode: 'cloud_api' | 'wa_me_fallback';
  log: WhatsappDispatchLog;
  message?: string;
}> {
  const now = new Date().toISOString();
  const user = auth.currentUser;
  const cleanPhone = normalizePhoneDigits(params.toPhone) || params.toPhone.trim();
  const logId = makeId('walog');

  let mode: 'cloud_api' | 'wa_me_fallback' = 'wa_me_fallback';
  let status: WhatsappDispatchLog['status'] = params.mode === 'opened_link' ? 'opened_link' : 'failed';
  let providerMessageId: string | undefined;
  let errorMessage: string | undefined;
  let ok = params.mode === 'opened_link';

  if (params.mode !== 'opened_link') {
    try {
      const authHeader = await getAuthHeader();
      const resp = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers: { ...authHeader, 'Content-Type': 'application/json' },
        body: JSON.stringify({ toPhone: cleanPhone, text: params.text }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        configured?: boolean;
        mode?: 'cloud_api' | 'wa_me_fallback';
        providerMessageId?: string;
        error?: string;
        message?: string;
      };
      mode = json.mode === 'cloud_api' ? 'cloud_api' : 'wa_me_fallback';
      if (resp.ok && json.ok) {
        ok = true;
        status = 'sent';
        providerMessageId = json.providerMessageId;
      } else {
        ok = false;
        status = mode === 'wa_me_fallback' ? 'opened_link' : 'failed';
        errorMessage = json.error || json.message;
      }
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : 'تعذر الاتصال بخادم الإرسال.';
    }
  }

  const logEntry: WhatsappDispatchLog = stripUndefinedFields({
    id: logId,
    recipientPhone: cleanPhone.slice(0, 30),
    recipientName: params.recipientName?.trim().slice(0, 150),
    relatedRequestId: params.relatedRequestId?.trim().slice(0, 128),
    deliveryMode: mode,
    status,
    messagePreview: params.text.trim().slice(0, 500),
    providerMessageId,
    errorMessage: errorMessage?.slice(0, 300),
    sentByUid: user?.uid || 'unknown',
    sentByName: user?.displayName || user?.email || 'الإدارة',
    createdAt: now,
  });

  if (user && navigator.onLine) {
    await setDoc(doc(db, 'whatsappDispatchLogs', logEntry.id), logEntry).catch(() => {});
  }
  return { ok, mode, log: logEntry, message: errorMessage };
}

export async function fetchWhatsappDispatchLogs(limitCount = 40): Promise<WhatsappDispatchLog[]> {
  if (!navigator.onLine) return [];
  try {
    const snap = await getDocs(collection(db, 'whatsappDispatchLogs'));
    return snap.docs
      .map((d) => d.data() as WhatsappDispatchLog)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, limitCount);
  } catch {
    return [];
  }
}

export async function savePublishedPosterDeck(deck: PublishedPosterDeck): Promise<PublishedPosterDeck> {
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const cleanDeck = JSON.parse(
    JSON.stringify({
      ...deck,
      id: deck.id || makeId('poster'),
      pageCount: deck.blueprint?.pages?.length || deck.pageCount || 1,
      createdByUid: deck.createdByUid || user?.uid || undefined,
      createdByName: deck.createdByName || user?.displayName || deck.blueprint?.teacherName || undefined,
      createdAt: deck.createdAt || now,
      updatedAt: now,
    })
  ) as PublishedPosterDeck;
  await setDoc(doc(db, 'publishedPosters', cleanDeck.id), cleanDeck);
  await logAudit(
    'نشر بوستر مصوّر',
    `تم نشر "${cleanDeck.title}" (${cleanDeck.pageCount} صفحة) للطلاب/الدبلومة`,
    'publishedPosters',
    cleanDeck.id
  ).catch(() => {});
  return cleanDeck;
}

export async function fetchPublishedPosterDecks(
  scope: 'all' | 'students' | 'diploma' = 'all'
): Promise<PublishedPosterDeck[]> {
  if (!navigator.onLine) return [];
  try {
    const colRef = collection(db, 'publishedPosters');
    const qRef =
      scope === 'students'
        ? query(colRef, where('sharedWithStudents', '==', true))
        : scope === 'diploma'
        ? query(colRef, where('sharedWithDiploma', '==', true))
        : colRef;
    const snap = await getDocs(qRef);
    return snap.docs
      .map((d) => d.data() as PublishedPosterDeck)
      .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
  } catch {
    return [];
  }
}

export async function deletePublishedPosterDeck(posterId: string, title: string): Promise<void> {
  await removeDoc('publishedPosters', posterId, `حذف بوستر: ${title}`);
  await logAudit('حذف بوستر مصوّر', `تم حذف "${title}" من البوسترات المنشورة`, 'publishedPosters', posterId).catch(() => {});
}

export type ServerAuthRole =
  | 'owner'
  | 'teacher'
  | 'diploma_member'
  | 'student'
  | 'parent'
  | 'unlinked';

export interface ServerAuthSession {
  authenticated: boolean;
  serverTimeMs: number;
  uid: string;
  email: string;
  emailVerified: boolean;
  isOwner: boolean;
  role: ServerAuthRole;
  active: boolean;
  teacherPermissions: TeacherPermission[];
  allowDiplomaAccess: boolean;
  scopedStages: string[];
  scopedDivisionIds: string[];
  scopedSubjects: string[];
  linkedStudentId: string | null;
  linkedStudentIds: string[];
  diplomaRole: string | null;
  diplomaAdminPermissions: DiplomaAdminPermission[];
  departmentId?: string;
  assignedDepartmentIds: string[];
  assignedCourseIds: string[];
}

export async function verifyServerAuthSession(): Promise<
  | { ok: true; session: ServerAuthSession }
  | { ok: false; networkError: boolean; status?: number }
> {
  try {
    let authHeader = await getAuthHeader();
    if (!authHeader.Authorization) {
      return { ok: false, networkError: false, status: 401 };
    }
    let resp = await fetch('/api/auth/session', {
      method: 'GET',
      headers: { ...authHeader },
      cache: 'no-store',
    });
    if (resp.status === 401 && auth.currentUser) {
      try {
        const freshToken = await auth.currentUser.getIdToken(true);
        if (freshToken) {
          authHeader = { Authorization: `Bearer ${freshToken}` };
          resp = await fetch('/api/auth/session', {
            method: 'GET',
            headers: { ...authHeader },
            cache: 'no-store',
          });
        }
      } catch {
        // keep original 401 response
      }
    }
    if (!resp.ok) {
      return {
        ok: false,
        networkError: resp.status >= 500,
        status: resp.status,
      };
    }
    const session = (await resp.json()) as ServerAuthSession;
    return { ok: true, session };
  } catch {
    return { ok: false, networkError: true };
  }
}

// ============================================================
// مركز المناهج الدراسية الذكي (Curriculum Hub)
// ============================================================

export async function saveCurriculumEntry(entry: CurriculumEntry): Promise<CurriculumEntry> {
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const clean: CurriculumEntry = stripUndefinedFields({
    ...entry,
    id: entry.id || makeId('cur'),
    objectives: Array.isArray(entry.objectives) ? entry.objectives : [],
    keyConcepts: Array.isArray(entry.keyConcepts) ? entry.keyConcepts : [],
    sources: Array.isArray(entry.sources) ? entry.sources.slice(0, 30) : [],
    versions: Array.isArray(entry.versions) ? entry.versions.slice(-30) : [],
    activeVersionNumber: Number(entry.activeVersionNumber) || 1,
    createdByUid: entry.createdByUid || user?.uid,
    createdAt: entry.createdAt || now,
    updatedAt: now,
  });
  await persistDoc(
    'curriculumEntries',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `منهج: ${clean.lesson} (${clean.grade})`
  );
  await logAudit(
    'حفظ درس بالمنهج',
    `تم حفظ "${clean.lesson}" (${clean.academicYear} — ${clean.educationSystem} — ${clean.grade})`,
    'curriculumEntries',
    clean.id
  ).catch(() => {});
  return clean;
}

export async function saveMultipleCurriculumEntries(
  entries: CurriculumEntry[]
): Promise<CurriculumEntry[]> {
  const saved: CurriculumEntry[] = [];
  for (const entry of entries) {
    const res = await saveCurriculumEntry(entry);
    saved.push(res);
  }
  return saved;
}

export async function approveCurriculumEntry(
  entry: CurriculumEntry,
  reviewNotes?: string
): Promise<CurriculumEntry> {
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const draft = entry.pendingDraft;

  const snapshotBefore: CurriculumVersionSnapshot = {
    versionNumber: entry.activeVersionNumber || 1,
    academicYear: entry.academicYear,
    educationSystem: entry.educationSystem,
    branch: entry.branch,
    stage: entry.stage,
    grade: entry.grade,
    term: entry.term,
    subject: entry.subject,
    unit: entry.unit,
    lesson: entry.lesson,
    summary: entry.summary || '',
    objectives: entry.objectives || [],
    keyConcepts: entry.keyConcepts || [],
    extractedText: entry.extractedText || '',
    sourcesCount: (entry.sources || []).length,
    diffSummary: entry.diffReport?.summary,
    createdAt: entry.updatedAt || now,
    createdByUid: user?.uid,
    createdByName: user?.displayName || user?.email || 'المعلم',
    isApprovedSnapshot: entry.approvedForOutputs,
  };

  const hasExistingContent = Boolean((entry.extractedText || entry.summary || '').trim());
  const nextVersionNumber =
    draft && hasExistingContent ? (entry.activeVersionNumber || 1) + 1 : entry.activeVersionNumber || 1;
  const nextVersions =
    draft && hasExistingContent
      ? [...(entry.versions || []), snapshotBefore].slice(-30)
      : [...(entry.versions || [])];

  const approvedSummary = draft ? draft.summary : entry.summary;
  const approvedObjectives = draft ? draft.objectives : entry.objectives;
  const approvedConcepts = draft ? draft.keyConcepts : entry.keyConcepts;
  const approvedText = draft ? draft.extractedText : entry.extractedText;
  const approvedSources = draft ? draft.sources : entry.sources;

  const approvedSnapshot: CurriculumVersionSnapshot = {
    versionNumber: nextVersionNumber,
    academicYear: entry.academicYear,
    educationSystem: entry.educationSystem,
    branch: entry.branch,
    stage: entry.stage,
    grade: entry.grade,
    term: entry.term,
    subject: entry.subject,
    unit: entry.unit,
    lesson: entry.lesson,
    summary: approvedSummary || '',
    objectives: approvedObjectives || [],
    keyConcepts: approvedConcepts || [],
    extractedText: approvedText || '',
    sourcesCount: (approvedSources || []).length,
    diffSummary: draft ? 'تم اعتماد التحديث المكتشف وتفعيله للمخرجات' : 'اعتماد المنهج للمخرجات',
    createdAt: now,
    createdByUid: user?.uid,
    createdByName: user?.displayName || user?.email || 'المعلم',
    isApprovedSnapshot: true,
  };

  const mergedVersions = [
    ...nextVersions.filter((v) => v.versionNumber !== nextVersionNumber),
    approvedSnapshot,
  ].slice(-30);

  const updated: CurriculumEntry = stripUndefinedFields({
    ...entry,
    summary: approvedSummary,
    objectives: approvedObjectives,
    keyConcepts: approvedConcepts,
    extractedText: approvedText,
    sources: approvedSources,
    pendingDraft: undefined,
    diffReport: undefined,
    status: 'معتمد',
    approvalStatus: 'approved',
    approvedForOutputs: true,
    activeVersionNumber: nextVersionNumber,
    versions: mergedVersions,
    reviewNotes: reviewNotes ?? entry.reviewNotes,
    missingReason: undefined,
    approvedAt: now,
    approvedByUid: user?.uid,
    approvedByName: user?.displayName || user?.email || 'المعلم',
    updatedAt: now,
  });

  await persistDoc(
    'curriculumEntries',
    updated.id,
    updated as unknown as Record<string, unknown>,
    `اعتماد منهج: ${updated.lesson}`
  );
  await syncCurriculumEntryToLibrary(updated).catch(() => {});
  await logAudit(
    'اعتماد منهج دراسي',
    `تم اعتماد "${updated.lesson}" (${updated.academicYear} — ${updated.educationSystem}) إصدار v${nextVersionNumber}`,
    'curriculumEntries',
    updated.id
  ).catch(() => {});
  return updated;
}

export async function restoreCurriculumVersion(
  entry: CurriculumEntry,
  versionNumber: number
): Promise<CurriculumEntry> {
  const target = (entry.versions || []).find((v) => v.versionNumber === versionNumber);
  if (!target) {
    throw new Error(`الإصدار رقم ${versionNumber} غير موجود في سجل هذا الدرس.`);
  }
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const nextVer = (entry.activeVersionNumber || 1) + 1;

  const restoredSnapshot: CurriculumVersionSnapshot = {
    ...target,
    versionNumber: nextVer,
    diffSummary: `استعادة من الإصدار v${versionNumber}`,
    createdAt: now,
    createdByUid: user?.uid,
    createdByName: user?.displayName || user?.email || 'المعلم',
    isApprovedSnapshot: true,
  };

  const updated: CurriculumEntry = stripUndefinedFields({
    ...entry,
    unit: target.unit,
    lesson: target.lesson,
    summary: target.summary,
    objectives: target.objectives,
    keyConcepts: target.keyConcepts,
    extractedText: target.extractedText,
    pendingDraft: undefined,
    diffReport: undefined,
    status: 'معتمد',
    approvalStatus: 'approved',
    approvedForOutputs: true,
    activeVersionNumber: nextVer,
    versions: [...(entry.versions || []), restoredSnapshot].slice(-30),
    approvedAt: now,
    approvedByUid: user?.uid,
    approvedByName: user?.displayName || user?.email || 'المعلم',
    updatedAt: now,
  });

  await persistDoc(
    'curriculumEntries',
    updated.id,
    updated as unknown as Record<string, unknown>,
    `استعادة إصدار منهج: ${updated.lesson}`
  );
  await logAudit(
    'استعادة إصدار منهج',
    `تمت استعادة الإصدار v${versionNumber} للدرس "${updated.lesson}" كإصدار v${nextVer}`,
    'curriculumEntries',
    updated.id
  ).catch(() => {});
  return updated;
}

export async function deleteCurriculumEntryById(entryId: string, title: string): Promise<void> {
  try {
    const snap = await getDoc(doc(db, 'curriculumEntries', entryId));
    const payload = snap.exists() ? (snap.data() as Record<string, unknown>) : { id: entryId, lesson: title };
    await snapshotToRecycleBin({
      entityType: 'curriculum_entry',
      entityId: entryId,
      title,
      subtitle: `${String(payload.grade || '')} — ${String(payload.subject || 'منهج')}`.trim(),
      sourceCollection: 'curriculumEntries',
      payload,
    });
  } catch {
    // ignore recycle snapshot warning
  }
  await removeDoc('curriculumEntries', entryId, `حذف درس منهج: ${title}`);
  await logAudit('حذف درس من مركز المناهج', `تم حذف "${title}"`, 'curriculumEntries', entryId).catch(
    () => {}
  );
}

export async function saveCurriculumSyncRun(run: CurriculumSyncRun): Promise<CurriculumSyncRun> {
  const user = auth.currentUser;
  const clean: CurriculumSyncRun = stripUndefinedFields({
    ...run,
    id: run.id || makeId('syncrun'),
    createdByUid: run.createdByUid || user?.uid,
    createdAt: run.createdAt || new Date().toISOString(),
  });
  await persistDoc(
    'curriculumSyncRuns',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `سجل تحديث مناهج: ${clean.educationSystem}`
  );
  return clean;
}

// ============================================================
// الكتالوج الذكي للتصميم والإنفوجرافيك (Design Catalog)
// ============================================================

export async function ensureDesignCatalogSeeded(
  existing: DesignCatalogTemplate[]
): Promise<DesignCatalogTemplate[]> {
  const merged = mergeCatalogWithSeedDefaults(existing);
  const existingIds = new Set(existing.map((t) => t.id));
  const missingSeeds = merged.filter((t) => !existingIds.has(t.id));
  if (missingSeeds.length > 0 && auth.currentUser && navigator.onLine) {
    for (const seed of missingSeeds) {
      await setDoc(doc(db, 'designCatalog', seed.id), stripUndefinedFields(seed)).catch(() => {});
    }
  }
  await saveIdbSnapshot(
    'designCatalog',
    merged as unknown as Record<string, unknown>[]
  ).catch(() => {});
  return merged;
}

export async function saveDesignCatalogTemplate(
  tpl: DesignCatalogTemplate,
  existingCatalog: DesignCatalogTemplate[],
  options?: { changeSummary?: string; isNew?: boolean }
): Promise<DesignCatalogTemplate[]> {
  const user = auth.currentUser;
  const now = new Date().toISOString();

  const existingItem = existingCatalog.find((t) => t.id === tpl.id);
  const prepared: DesignCatalogTemplate =
    existingItem && !options?.isNew
      ? buildTemplateWithNewVersion(existingItem, tpl, {
          summary: options?.changeSummary || 'تحديث إعدادات القالب',
          createdByUid: user?.uid,
        })
      : stripUndefinedFields({
          ...tpl,
          id: tpl.id || makeId('cat'),
          createdByUid: tpl.createdByUid || user?.uid,
          createdAt: tpl.createdAt || now,
          updatedAt: now,
          versionNumber: tpl.versionNumber || 1,
          versionHistory:
            tpl.versionHistory && tpl.versionHistory.length > 0
              ? tpl.versionHistory
              : [
                  {
                    versionNumber: 1,
                    name: tpl.name,
                    outputType: tpl.outputType,
                    engineTarget: tpl.engineTarget,
                    posterMode: tpl.posterMode,
                    themeId: tpl.themeId,
                    paperDesign: tpl.paperDesign,
                    promptInstructions: tpl.promptInstructions,
                    visualRules: tpl.visualRules,
                    summary: 'إنشاء القالب لأول مرة',
                    createdAt: now,
                    createdByUid: user?.uid,
                  },
                ],
        });

  const nextCatalog: DesignCatalogTemplate[] = [];
  for (const item of existingCatalog) {
    if (item.id === prepared.id) continue;
    if (prepared.isDefaultForType && item.outputType === prepared.outputType && item.isDefaultForType) {
      const demoted: DesignCatalogTemplate = { ...item, isDefaultForType: false, updatedAt: now };
      await persistDoc(
        'designCatalog',
        demoted.id,
        demoted as unknown as Record<string, unknown>,
        `تحديث افتراضي الكتالوج: ${demoted.name}`
      );
      nextCatalog.push(demoted);
    } else {
      nextCatalog.push(item);
    }
  }

  await persistDoc(
    'designCatalog',
    prepared.id,
    prepared as unknown as Record<string, unknown>,
    `حفظ قالب تصميم: ${prepared.name}`
  );
  nextCatalog.unshift(prepared);

  await logAudit(
    'حفظ قالب في كتالوج التصميم',
    `تم حفظ القالب "${prepared.name}" (${prepared.outputType}) إصدار v${prepared.versionNumber}`,
    'designCatalog',
    prepared.id
  ).catch(() => {});

  return nextCatalog;
}

export async function duplicateDesignCatalogTemplate(
  source: DesignCatalogTemplate,
  existingCatalog: DesignCatalogTemplate[]
): Promise<DesignCatalogTemplate[]> {
  const now = new Date().toISOString();
  const copy: DesignCatalogTemplate = stripUndefinedFields({
    ...source,
    id: makeId('cat'),
    name: `${source.name} (نسخة مخصصة)`,
    isDefaultForType: false,
    isSystemPreset: false,
    versionNumber: 1,
    versionHistory: [
      {
        versionNumber: 1,
        name: `${source.name} (نسخة مخصصة)`,
        outputType: source.outputType,
        engineTarget: source.engineTarget,
        posterMode: source.posterMode,
        themeId: source.themeId,
        paperDesign: source.paperDesign,
        promptInstructions: source.promptInstructions,
        visualRules: source.visualRules,
        summary: `نسخة مكررة من "${source.name}"`,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  });
  return saveDesignCatalogTemplate(copy, existingCatalog, { isNew: true });
}

export async function restoreDesignCatalogTemplateVersion(
  tpl: DesignCatalogTemplate,
  versionNumber: number,
  existingCatalog: DesignCatalogTemplate[]
): Promise<DesignCatalogTemplate[]> {
  const restored = restoreTemplateFromVersion(tpl, versionNumber, auth.currentUser?.uid);
  await persistDoc(
    'designCatalog',
    restored.id,
    restored as unknown as Record<string, unknown>,
    `استعادة إصدار قالب: ${restored.name}`
  );
  return existingCatalog.map((item) => (item.id === restored.id ? restored : item));
}

export async function deleteDesignCatalogTemplateById(
  templateId: string,
  name: string
): Promise<void> {
  assertOwnerAccess('حذف قالب من كتالوج التصميم');
  await removeDoc('designCatalog', templateId, `حذف قالب: ${name}`);
  await logAudit('حذف قالب تصميم', `تم حذف القالب "${name}" من الكتالوج`, 'designCatalog', templateId).catch(
    () => {}
  );
}

export const DESIGN_CATALOG_SEED_COUNT = DEFAULT_DESIGN_CATALOG_TEMPLATES.length;

// ============================================================
// مزامنة المنهج مع المكتبة + التعبئة الافتتاحية المضمونة مرة واحدة
// ============================================================

const STARTER_LIBS_LOCAL_FLAG = 'mr_aboo_starter_libs_v1';
const STARTER_LIBS_SENTINEL_ID = 'starter_libraries_seeded_v1';

function sanitizeSyncId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export async function syncCurriculumEntryToLibrary(
  entry: CurriculumEntry
): Promise<LibraryItem> {
  const safeId = sanitizeSyncId(`lib_sync_${entry.id}`);
  const conceptsLine =
    entry.keyConcepts && entry.keyConcepts.length > 0
      ? `أهم المفاهيم: ${entry.keyConcepts.join(' · ')}`
      : '';
  const desc = [entry.summary, conceptsLine].filter(Boolean).join('\n').slice(0, 1200);
  const fullBody = [
    entry.summary ? `ملخص الدرس:\n${entry.summary}` : '',
    entry.objectives && entry.objectives.length > 0
      ? `الأهداف التعليمية:\n${entry.objectives.map((o, i) => `${i + 1}. ${o}`).join('\n')}`
      : '',
    entry.extractedText || '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 240000);

  const synced: LibraryItem = stripUndefinedFields({
    id: safeId,
    title: `${entry.lesson} — ${entry.subject}`,
    stage: (entry.stage || 'المرحلة الإعدادية') as StageType,
    grade: entry.grade,
    system: entry.educationSystem || 'التعليم العام',
    subject: entry.subject,
    unit: entry.unit,
    lesson: entry.lesson,
    contentType: 'ملخص',
    folder: `مناهج ${entry.educationSystem || 'التعليم العام'}`,
    description: desc,
    extractedText: fullBody || entry.summary || entry.lesson,
    sharedWithStudents: true,
    targetGroupIds: [],
    academicYear: entry.academicYear,
    curriculumId: entry.id,
    curriculumVersionId: entry.activeVersionNumber || 1,
    curriculumSourceIds: (entry.sources || []).map((s) => s.id),
    createdAt: entry.createdAt || new Date().toISOString(),
  });

  await persistDoc(
    'libraryItems',
    synced.id,
    synced as unknown as Record<string, unknown>,
    `مزامنة درس بالمكتبة: ${synced.title}`
  );
  return synced;
}

export async function populateStarterLibrariesExplicitly(params: {
  existingCurriculum: CurriculumEntry[];
  existingLibrary: LibraryItem[];
  teacherName?: string;
}): Promise<{
  curriculumEntries: CurriculumEntry[];
  libraryItems: LibraryItem[];
  addedCount: number;
}> {
  const pack = buildEgyptianStarterPack(params.teacherName || 'MR. Ahmed Aboo');
  const existingCurIds = new Set(params.existingCurriculum.map((c) => c.id));
  const existingLibIds = new Set(params.existingLibrary.map((l) => l.id));

  const missingCur = pack.curriculumEntries.filter((c) => !existingCurIds.has(c.id));
  const missingLib = pack.libraryItems.filter((l) => !existingLibIds.has(l.id));

  if (auth.currentUser && navigator.onLine) {
    await Promise.all([
      ...missingCur.map((c) =>
        persistDoc(
          'curriculumEntries',
          c.id,
          stripUndefinedFields(c) as unknown as Record<string, unknown>,
          `تهيئة منهج: ${c.lesson}`
        ).catch(() => {})
      ),
      ...missingLib.map((l) =>
        persistDoc(
          'libraryItems',
          l.id,
          stripUndefinedFields(l) as unknown as Record<string, unknown>,
          `تهيئة مكتبة: ${l.title}`
        ).catch(() => {})
      ),
    ]);
  }

  const nextCur = [...missingCur, ...params.existingCurriculum];
  const nextLib = [...missingLib, ...params.existingLibrary];

  await Promise.all([
    saveIdbSnapshot('curriculumEntries', nextCur as unknown as Record<string, unknown>[]).catch(() => {}),
    saveIdbSnapshot('libraryItems', nextLib as unknown as Record<string, unknown>[]).catch(() => {}),
  ]);

  try {
    localStorage.setItem(STARTER_LIBS_LOCAL_FLAG, 'done');
  } catch {
    // ignore storage errors
  }

  return {
    curriculumEntries: nextCur,
    libraryItems: nextLib,
    addedCount: missingCur.length + missingLib.length,
  };
}

export function isStarterPlaceholderId(id: string): boolean {
  return (
    id.startsWith('starter_cur_') ||
    id.startsWith('starter_lib_') ||
    id.startsWith('cur_starter_') ||
    id.startsWith('lib_sync_starter_cur_') ||
    id.startsWith('lib_sync_cur_starter_')
  );
}

export async function purgeStarterPlaceholderRecords(params: {
  existingCurriculum: CurriculumEntry[];
  existingLibrary: LibraryItem[];
}): Promise<{
  curriculumEntries: CurriculumEntry[];
  libraryItems: LibraryItem[];
  removedCount: number;
}> {
  const curToRemove = params.existingCurriculum.filter((c) => isStarterPlaceholderId(c.id));
  const libToRemove = params.existingLibrary.filter((l) => isStarterPlaceholderId(l.id));

  if (auth.currentUser && navigator.onLine) {
    await Promise.all([
      ...curToRemove.map((c) => removeDoc('curriculumEntries', c.id, `تنظيف منهج تجريبي قديم: ${c.lesson}`).catch(() => {})),
      ...libToRemove.map((l) => removeDoc('libraryItems', l.id, `تنظيف مصدر تجريبي قديم: ${l.title}`).catch(() => {})),
    ]);
  }

  const nextCur = params.existingCurriculum.filter((c) => !isStarterPlaceholderId(c.id));
  const nextLib = params.existingLibrary.filter((l) => !isStarterPlaceholderId(l.id));

  await Promise.all([
    saveIdbSnapshot('curriculumEntries', nextCur as unknown as Record<string, unknown>[]).catch(() => {}),
    saveIdbSnapshot('libraryItems', nextLib as unknown as Record<string, unknown>[]).catch(() => {}),
  ]);

  try {
    localStorage.setItem(STARTER_LIBS_LOCAL_FLAG, 'purged');
  } catch {
    // ignore storage errors
  }

  return {
    curriculumEntries: nextCur,
    libraryItems: nextLib,
    removedCount: curToRemove.length + libToRemove.length,
  };
}

export async function seedStarterLibrariesIfEmptyOnce(params: {
  existingCurriculum: CurriculumEntry[];
  existingLibrary: LibraryItem[];
  teacherName?: string;
  isOwner: boolean;
}): Promise<{
  seeded: boolean;
  curriculumEntries: CurriculumEntry[];
  libraryItems: LibraryItem[];
}> {
  // Disabled silent seeding of static mock placeholder curriculum items:
  // real official curricula are fetched directly via Google Search Grounding or uploaded by the teacher.
  return {
    seeded: false,
    curriculumEntries: params.existingCurriculum,
    libraryItems: params.existingLibrary,
  };
}

// ============================================================
// مركز صناعة المحتوى والمكتبة الذكية (Production Center & Living Notebooks)
// ============================================================

export function normalizeArabicSearchText(raw?: string): string {
  return String(raw || '')
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

export function buildCurriculumKey(params: {
  academicYear: string;
  educationSystem: string;
  stage: string;
  grade: string;
  term: string;
  subject: string;
  branch?: string;
}): string {
  return [
    params.academicYear,
    params.educationSystem,
    params.stage,
    params.grade,
    params.term,
    params.subject,
    params.branch || 'عام',
  ]
    .map((p) => normalizeArabicSearchText(p).replace(/\s+/g, '_'))
    .join('__');
}

export function computeNotebookCompleteness(params: {
  notebook: CurriculumNotebook | null;
  track?: {
    academicYear?: string;
    educationSystem?: string;
    stage?: string;
    grade?: string;
    subject?: string;
  };
  curriculumEntries: CurriculumEntry[];
  libraryItems: LibraryItem[];
}): { pct: number; report: NotebookCompletenessReport } {
  const { notebook, track, curriculumEntries, libraryItems } = params;
  const stage = notebook?.stage || track?.stage || '';
  const grade = notebook?.grade || track?.grade || '';
  const subject = notebook?.subject || track?.subject || '';
  const educationSystem = notebook?.educationSystem || track?.educationSystem || '';
  const academicYear = notebook?.academicYear || track?.academicYear || '';

  const matchingEntries = curriculumEntries.filter(
    (e) =>
      (!stage || normalizeArabicSearchText(e.stage) === normalizeArabicSearchText(stage)) &&
      (!grade || normalizeArabicSearchText(e.grade) === normalizeArabicSearchText(grade)) &&
      (!subject || normalizeArabicSearchText(e.subject) === normalizeArabicSearchText(subject)) &&
      (!educationSystem ||
        normalizeArabicSearchText(e.educationSystem) ===
          normalizeArabicSearchText(educationSystem)) &&
      (!academicYear || e.academicYear === academicYear)
  );

  const approvedEntries = matchingEntries.filter(
    (e) => e.approvedForOutputs || e.approvalStatus === 'approved'
  );
  const targetPool = approvedEntries.length > 0 ? approvedEntries : matchingEntries;

  const coveredIds = new Set(
    (notebook?.chapters || []).map((c) => c.curriculumEntryId).filter(Boolean)
  );
  const coveredNormLessons = new Set(
    (notebook?.chapters || []).map(
      (c) => `${normalizeArabicSearchText(c.unit)}::${normalizeArabicSearchText(c.lesson)}`
    )
  );

  const missingLessons: NotebookCompletenessReport['missingLessons'] = [];
  const conflictWarnings: string[] = [];

  for (const entry of targetPool) {
    const key = `${normalizeArabicSearchText(entry.unit)}::${normalizeArabicSearchText(entry.lesson)}`;
    const existingChapter = (notebook?.chapters || []).find(
      (c) =>
        c.curriculumEntryId === entry.id ||
        `${normalizeArabicSearchText(c.unit)}::${normalizeArabicSearchText(c.lesson)}` === key
    );
    if (!existingChapter) {
      missingLessons.push({
        id: entry.id,
        unit: entry.unit,
        lesson: entry.lesson,
        reason: 'الدرس غير مدرج بعد في المذكرة الرئيسية.',
      });
    } else if ((entry.activeVersionNumber || 1) > (existingChapter.sourceVersionNumber || 1)) {
      conflictWarnings.push(
        `الدرس "${entry.lesson}" تم تحديثه إلى إصدار v${entry.activeVersionNumber} بينما المذكرة تستخدم v${existingChapter.sourceVersionNumber}.`
      );
    }
  }

  const relatedLibrary = libraryItems.filter(
    (item) =>
      (!grade || normalizeArabicSearchText(item.grade) === normalizeArabicSearchText(grade)) &&
      (!subject || normalizeArabicSearchText(item.subject) === normalizeArabicSearchText(subject))
  );
  const unprocessedLibraryItems = relatedLibrary
    .filter((item) => {
      if (!item.lesson) return true;
      const key = `${normalizeArabicSearchText(item.unit || '')}::${normalizeArabicSearchText(item.lesson)}`;
      return !coveredNormLessons.has(key) && !coveredIds.has(item.curriculumId || '');
    })
    .slice(0, 25)
    .map((item) => ({
      id: item.id,
      title: item.title,
      unit: item.unit,
      lesson: item.lesson,
    }));

  const seenNames = new Map<string, number>();
  const duplicateWarnings: string[] = [];
  for (const ch of notebook?.chapters || []) {
    const sig = `${normalizeArabicSearchText(ch.unit)}::${normalizeArabicSearchText(ch.lesson)}`;
    seenNames.set(sig, (seenNames.get(sig) || 0) + 1);
  }
  seenNames.forEach((cnt, sig) => {
    if (cnt > 1) {
      duplicateWarnings.push(`تكرار محتمل في فصول المذكرة: ${sig.replace('::', ' / ')} (${cnt} مرات)`);
    }
  });

  const totalApproved = targetPool.length;
  const coveredCount = Math.max(0, totalApproved - missingLessons.length);
  const rawPct = totalApproved === 0 ? 0 : Math.round((coveredCount / totalApproved) * 100);
  const verifiedComplete =
    totalApproved > 0 &&
    missingLessons.length === 0 &&
    conflictWarnings.length === 0 &&
    duplicateWarnings.length === 0;
  const safePct = verifiedComplete ? 100 : Math.min(99, rawPct);

  return {
    pct: safePct,
    report: {
      totalApprovedLessons: totalApproved,
      coveredLessons: coveredCount,
      missingLessons,
      unprocessedLibraryItems,
      duplicateWarnings,
      conflictWarnings,
      checkedAt: new Date().toISOString(),
      verifiedComplete,
    },
  };
}

export async function saveCurriculumNotebook(
  notebook: CurriculumNotebook,
  options?: { summaryNote?: string }
): Promise<CurriculumNotebook> {
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const nextVer = (notebook.activeVersionNumber || 1) + (notebook.versions?.length ? 1 : 0);
  const prevVersions = notebook.versions || [];
  const shouldPushSnapshot =
    prevVersions.length === 0 ||
    options?.summaryNote ||
    (notebook.chapters || []).length !== prevVersions[0]?.chaptersCount;

  const versions = shouldPushSnapshot
    ? [
        {
          versionNumber: prevVersions.length === 0 ? 1 : nextVer,
          chaptersCount: (notebook.chapters || []).length,
          completenessPct: notebook.completenessPct || 0,
          summaryNote: options?.summaryNote || `تحديث المذكرة (${(notebook.chapters || []).length} فصلاً)`,
          chaptersSnapshot: (notebook.chapters || []).slice(0, 60),
          createdAt: now,
          createdByUid: user?.uid,
        },
        ...prevVersions,
      ].slice(0, 15)
    : prevVersions;

  const clean = stripUndefinedFields<CurriculumNotebook>({
    ...notebook,
    id: notebook.id || makeId('notebook'),
    activeVersionNumber: versions[0]?.versionNumber || notebook.activeVersionNumber || 1,
    versions,
    createdByUid: notebook.createdByUid || user?.uid,
    createdAt: notebook.createdAt || now,
    updatedAt: now,
  });

  await persistDoc(
    'curriculumNotebooks',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `حفظ المذكرة الرئيسية: ${clean.title}`
  );
  return clean;
}

export async function approveCurriculumNotebook(
  notebook: CurriculumNotebook
): Promise<CurriculumNotebook> {
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const approved: CurriculumNotebook = stripUndefinedFields({
    ...notebook,
    status: 'approved',
    approvedAt: now,
    approvedByUid: user?.uid,
    updatedAt: now,
  });
  await persistDoc(
    'curriculumNotebooks',
    approved.id,
    approved as unknown as Record<string, unknown>,
    `اعتماد المذكرة الرئيسية: ${approved.title}`
  );
  return approved;
}

export async function deleteCurriculumNotebookById(
  notebookId: string,
  title: string
): Promise<void> {
  try {
    const snap = await getDoc(doc(db, 'curriculumNotebooks', notebookId));
    const payload = snap.exists() ? (snap.data() as Record<string, unknown>) : { id: notebookId, title };
    await snapshotToRecycleBin({
      entityType: 'curriculum_notebook',
      entityId: notebookId,
      title,
      subtitle: 'مذكرة رئيسية موحدة',
      sourceCollection: 'curriculumNotebooks',
      payload,
    });
  } catch {
    // ignore recycle snapshot warning
  }
  await removeDoc('curriculumNotebooks', notebookId, `حذف مذكرة رئيسية: ${title}`);
}

export async function saveGeneratedProduct(
  product: GeneratedContentProduct,
  options?: { summaryNote?: string }
): Promise<GeneratedContentProduct> {
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const prevVersions = product.versions || [];
  const nextVer =
    prevVersions.length === 0 ? 1 : Math.max(product.activeVersionNumber || 1, prevVersions[0]?.versionNumber || 1) + (options?.summaryNote ? 1 : 0);

  const versions =
    prevVersions.length === 0 || options?.summaryNote
      ? [
          {
            versionNumber: nextVer,
            title: product.title,
            markdownBody: (product.markdownBody || '').slice(0, 40000),
            summaryNote: options?.summaryNote || 'حفظ نسخة المخرج التعليمي',
            createdAt: now,
            createdByUid: user?.uid,
          },
          ...prevVersions,
        ].slice(0, 12)
      : prevVersions;

  const clean = stripUndefinedFields<GeneratedContentProduct>({
    ...product,
    id: product.id || makeId('prod'),
    activeVersionNumber: nextVer,
    versions,
    createdByUid: product.createdByUid || user?.uid,
    createdAt: product.createdAt || now,
    updatedAt: now,
  });

  await persistDoc(
    'generatedProducts',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `حفظ مخرج تعليمي: ${clean.title}`
  );
  return clean;
}

export async function approveGeneratedProduct(
  product: GeneratedContentProduct,
  shareWithStudents = false
): Promise<GeneratedContentProduct> {
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const updated: GeneratedContentProduct = stripUndefinedFields({
    ...product,
    status: 'approved',
    needsUpdate: false,
    sharedWithStudents: shareWithStudents,
    approvedAt: now,
    approvedByUid: user?.uid,
    updatedAt: now,
  });
  await persistDoc(
    'generatedProducts',
    updated.id,
    updated as unknown as Record<string, unknown>,
    `اعتماد مخرج تعليمي: ${updated.title}`
  );
  return updated;
}

export async function deleteGeneratedProductById(
  productId: string,
  title: string
): Promise<void> {
  try {
    const snap = await getDoc(doc(db, 'generatedProducts', productId));
    const payload = snap.exists() ? (snap.data() as Record<string, unknown>) : { id: productId, title };
    await snapshotToRecycleBin({
      entityType: 'generated_product',
      entityId: productId,
      title,
      subtitle: 'مخرج إنتاج تعليمي',
      sourceCollection: 'generatedProducts',
      payload,
    });
  } catch {
    // ignore recycle snapshot warning
  }
  await removeDoc('generatedProducts', productId, `حذف مخرج تعليمي: ${title}`);
}

export async function flagDependentOutputsOnLessonUpdate(params: {
  updatedEntry: CurriculumEntry;
  notebooks: CurriculumNotebook[];
  products: GeneratedContentProduct[];
}): Promise<{
  flaggedNotebooks: CurriculumNotebook[];
  flaggedProducts: GeneratedContentProduct[];
}> {
  const now = new Date().toISOString();
  const flaggedNotebooks: CurriculumNotebook[] = [];
  const flaggedProducts: GeneratedContentProduct[] = [];

  for (const nb of params.notebooks) {
    const matchesCurriculum =
      normalizeArabicSearchText(nb.stage) === normalizeArabicSearchText(params.updatedEntry.stage) &&
      normalizeArabicSearchText(nb.grade) === normalizeArabicSearchText(params.updatedEntry.grade) &&
      normalizeArabicSearchText(nb.subject) === normalizeArabicSearchText(params.updatedEntry.subject);
    if (!matchesCurriculum) continue;
    const nextNb: CurriculumNotebook = stripUndefinedFields({
      ...nb,
      status: 'needs_update',
      updatedAt: now,
    });
    await persistDoc(
      'curriculumNotebooks',
      nextNb.id,
      nextNb as unknown as Record<string, unknown>,
      `تنبيه تحديث مذكرة رئيسية: ${nextNb.title}`
    ).catch(() => {});
    flaggedNotebooks.push(nextNb);
  }

  for (const prod of params.products) {
    if (!prod.sourceLessonIds.includes(params.updatedEntry.id)) continue;
    const nextProd: GeneratedContentProduct = stripUndefinedFields({
      ...prod,
      needsUpdate: true,
      impactReason: `تم تعديل المصدر الأساسي للدرس "${params.updatedEntry.lesson}" (الإصدار v${params.updatedEntry.activeVersionNumber}). يوصى بمراجعة هذا المخرج أو إعادة توليده.`,
      impactDetectedAt: now,
      updatedAt: now,
    });
    await persistDoc(
      'generatedProducts',
      nextProd.id,
      nextProd as unknown as Record<string, unknown>,
      `رصد تأثير تحديث درس على مخرج: ${nextProd.title}`
    ).catch(() => {});
    flaggedProducts.push(nextProd);
  }

  return { flaggedNotebooks, flaggedProducts };
}

export async function saveProductionJob(job: ProductionJob): Promise<ProductionJob> {
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const clean = stripUndefinedFields<ProductionJob>({
    ...job,
    id: job.id || makeId('job'),
    createdByUid: job.createdByUid || user?.uid,
    createdAt: job.createdAt || now,
    updatedAt: now,
  });
  await persistDoc(
    'productionJobs',
    clean.id,
    clean as unknown as Record<string, unknown>,
    `تحديث مهمة إنتاج: ${clean.title}`
  );
  return clean;
}

export async function deleteProductionJobById(jobId: string, title: string): Promise<void> {
  await removeDoc('productionJobs', jobId, `حذف مهمة إنتاج: ${title}`);
}

export async function saveClassificationPreference(params: {
  keywordSignature: string;
  stage: string;
  grade: string;
  system: string;
  subject: string;
  unit?: string;
  lesson?: string;
  contentType?: string;
  existingPrefs: ClassificationPreference[];
}): Promise<ClassificationPreference> {
  const user = auth.currentUser;
  const now = new Date().toISOString();
  const normSig = normalizeArabicSearchText(params.keywordSignature).slice(0, 140);
  const existing = params.existingPrefs.find(
    (p) => normalizeArabicSearchText(p.keywordSignature) === normSig
  );
  const record: ClassificationPreference = stripUndefinedFields({
    id: existing?.id || makeId('pref'),
    keywordSignature: params.keywordSignature.trim().slice(0, 180),
    stage: params.stage,
    grade: params.grade,
    system: params.system,
    subject: params.subject,
    unit: params.unit,
    lesson: params.lesson,
    contentType: params.contentType,
    usageCount: (existing?.usageCount || 0) + 1,
    createdByUid: existing?.createdByUid || user?.uid,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });
  await persistDoc(
    'classificationPreferences',
    record.id,
    record as unknown as Record<string, unknown>,
    `حفظ تفضيل تصنيف تلقائي: ${record.subject}`
  );
  return record;
}

export async function applyIncrementalCurriculumMerge(params: {
  incoming: {
    academicYear: string;
    educationSystem: string;
    branch?: string;
    stage: string;
    grade: string;
    term: string;
    subject: string;
    unit: string;
    unitOrder?: number;
    lesson: string;
    lessonOrder?: number;
    summary: string;
    objectives: string[];
    keyConcepts: string[];
    extractedText: string;
    topic?: string;
    contentType: string;
    sourceTitle: string;
    fileName?: string;
    fileMime?: string;
    confidenceScore?: number;
    classificationSource?: 'ai' | 'manual' | 'preference';
  };
  overwriteExistingApproved: boolean;
  existingCurriculum: CurriculumEntry[];
  existingLibrary: LibraryItem[];
  notebooks: CurriculumNotebook[];
  products: GeneratedContentProduct[];
}): Promise<{
  entry: CurriculumEntry;
  libraryItem: LibraryItem;
  mergeAction: 'created_new' | 'merged_append' | 'queued_pending_overwrite' | 'overwritten';
  flaggedNotebooks: CurriculumNotebook[];
  flaggedProducts: GeneratedContentProduct[];
}> {
  const { incoming, existingCurriculum, overwriteExistingApproved } = params;
  const user = auth.currentUser;
  const now = new Date().toISOString();

  const match = existingCurriculum.find(
    (e) =>
      normalizeArabicSearchText(e.academicYear) === normalizeArabicSearchText(incoming.academicYear) &&
      normalizeArabicSearchText(e.educationSystem) ===
        normalizeArabicSearchText(incoming.educationSystem) &&
      normalizeArabicSearchText(e.stage) === normalizeArabicSearchText(incoming.stage) &&
      normalizeArabicSearchText(e.grade) === normalizeArabicSearchText(incoming.grade) &&
      normalizeArabicSearchText(e.subject) === normalizeArabicSearchText(incoming.subject) &&
      normalizeArabicSearchText(e.unit) === normalizeArabicSearchText(incoming.unit) &&
      normalizeArabicSearchText(e.lesson) === normalizeArabicSearchText(incoming.lesson)
  );

  let savedEntry: CurriculumEntry;
  let mergeAction: 'created_new' | 'merged_append' | 'queued_pending_overwrite' | 'overwritten';

  const newSourceItem = {
    id: makeId('src'),
    title: incoming.sourceTitle || incoming.lesson,
    url: '',
    domain: 'manual_or_paste',
    tier: 'manual_upload' as const,
    fileType: 'text' as const,
    reliabilityScore: incoming.confidenceScore || 92,
    fetchedAt: now,
    status: 'extracted' as const,
    excerpt: (incoming.extractedText || incoming.summary || '').slice(0, 350),
  };

  if (!match) {
    const newEntry: CurriculumEntry = {
      id: makeId('cur'),
      academicYear: incoming.academicYear,
      educationSystem: incoming.educationSystem,
      branch: incoming.branch || 'عام',
      stage: incoming.stage,
      grade: incoming.grade,
      term: incoming.term,
      subject: incoming.subject,
      unit: incoming.unit,
      unitOrder: incoming.unitOrder || 1,
      lesson: incoming.lesson,
      lessonOrder: incoming.lessonOrder || 1,
      summary: incoming.summary,
      objectives: incoming.objectives,
      keyConcepts: incoming.keyConcepts,
      extractedText: incoming.extractedText,
      sources: [newSourceItem],
      status: 'معتمد',
      approvalStatus: 'approved',
      approvedForOutputs: true,
      activeVersionNumber: 1,
      versions: [
        {
          versionNumber: 1,
          academicYear: incoming.academicYear,
          educationSystem: incoming.educationSystem,
          branch: incoming.branch || 'عام',
          stage: incoming.stage,
          grade: incoming.grade,
          term: incoming.term,
          subject: incoming.subject,
          unit: incoming.unit,
          lesson: incoming.lesson,
          summary: incoming.summary,
          objectives: incoming.objectives,
          keyConcepts: incoming.keyConcepts,
          extractedText: incoming.extractedText,
          sourcesCount: 1,
          diffSummary: 'إضافة درس جديد عبر الدمج التراكمي للمنهج',
          createdAt: now,
          createdByUid: user?.uid,
          createdByName: user?.displayName || 'المعلم',
          isApprovedSnapshot: true,
        },
      ],
      approvedAt: now,
      approvedByUid: user?.uid,
      createdByUid: user?.uid,
      createdAt: now,
      updatedAt: now,
    };
    savedEntry = await saveCurriculumEntry(newEntry);
    mergeAction = 'created_new';
  } else if (match.approvedForOutputs && !overwriteExistingApproved) {
    // Preserve approved content, attach as pendingDraft for teacher review & append source reference
    const pendingEntry: CurriculumEntry = {
      ...match,
      status: 'توجد اختلافات مع النسخة السابقة',
      pendingDraft: {
        summary: incoming.summary || match.summary,
        objectives: Array.from(new Set([...(match.objectives || []), ...incoming.objectives])),
        keyConcepts: Array.from(new Set([...(match.keyConcepts || []), ...incoming.keyConcepts])),
        extractedText: [match.extractedText, incoming.extractedText].filter(Boolean).join('\n\n---\n\n'),
        sources: [...(match.sources || []), newSourceItem].slice(0, 25),
        detectedAt: now,
        searchNotes: `محتوى جديد مضاف للدرس المعتمد (${incoming.sourceTitle}) بانتظار تأكيد الدمج من المعلم.`,
      },
      updatedAt: now,
    };
    savedEntry = await saveCurriculumEntry(pendingEntry);
    mergeAction = 'queued_pending_overwrite';
  } else {
    const mergedText = overwriteExistingApproved
      ? incoming.extractedText
      : [match.extractedText, incoming.extractedText].filter(Boolean).join('\n\n---\n\n');
    const nextVerNum = (match.activeVersionNumber || 1) + 1;
    const prevSnapshot: CurriculumVersionSnapshot = {
      versionNumber: match.activeVersionNumber || 1,
      academicYear: match.academicYear,
      educationSystem: match.educationSystem,
      branch: match.branch,
      stage: match.stage,
      grade: match.grade,
      term: match.term,
      subject: match.subject,
      unit: match.unit,
      lesson: match.lesson,
      summary: match.summary,
      objectives: match.objectives || [],
      keyConcepts: match.keyConcepts || [],
      extractedText: match.extractedText || '',
      sourcesCount: (match.sources || []).length,
      diffSummary: `نسخة محفوظة قبل الدمج التراكمي v${nextVerNum}`,
      createdAt: match.updatedAt || now,
      isApprovedSnapshot: Boolean(match.approvedForOutputs),
    };

    const mergedEntry: CurriculumEntry = {
      ...match,
      summary: incoming.summary || match.summary,
      objectives: Array.from(new Set([...(match.objectives || []), ...incoming.objectives])),
      keyConcepts: Array.from(new Set([...(match.keyConcepts || []), ...incoming.keyConcepts])),
      extractedText: mergedText,
      sources: [...(match.sources || []), newSourceItem].slice(0, 25),
      activeVersionNumber: nextVerNum,
      versions: [prevSnapshot, ...(match.versions || [])].slice(0, 15),
      updatedAt: now,
    };
    savedEntry = await saveCurriculumEntry(mergedEntry);
    mergeAction = overwriteExistingApproved ? 'overwritten' : 'merged_append';
  }

  const libItem = stripUndefinedFields<LibraryItem>({
    id: makeId('lib'),
    title: incoming.sourceTitle || `${incoming.unit} — ${incoming.lesson}`,
    stage: incoming.stage,
    grade: incoming.grade,
    system: incoming.educationSystem,
    subject: incoming.subject,
    unit: incoming.unit,
    lesson: incoming.lesson,
    topic: incoming.topic,
    contentType: incoming.contentType || 'شرح',
    description: (incoming.summary || '').slice(0, 800),
    extractedText: incoming.extractedText,
    fileName: incoming.fileName,
    fileMime: incoming.fileMime,
    sharedWithStudents: false,
    academicYear: incoming.academicYear,
    curriculumId: savedEntry.id,
    curriculumVersionId: savedEntry.activeVersionNumber,
    curriculumSourceIds: (savedEntry.sources || []).map((s) => s.id),
    confidenceScore: incoming.confidenceScore,
    classificationSource: incoming.classificationSource || 'ai',
    updatedAt: now,
    createdAt: now,
  });

  await persistDoc(
    'libraryItems',
    libItem.id,
    libItem as unknown as Record<string, unknown>,
    `إضافة مصدر ذكي للمكتبة: ${libItem.title}`
  );

  const { flaggedNotebooks, flaggedProducts } = await flagDependentOutputsOnLessonUpdate({
    updatedEntry: savedEntry,
    notebooks: params.notebooks,
    products: params.products,
  });

  return {
    entry: savedEntry,
    libraryItem: libItem,
    mergeAction,
    flaggedNotebooks,
    flaggedProducts,
  };
}

export function searchUnifiedLibrary(params: {
  queryText: string;
  libraryItems: LibraryItem[];
  curriculumEntries: CurriculumEntry[];
  curriculumNotebooks: CurriculumNotebook[];
  generatedProducts: GeneratedContentProduct[];
  questionBank: QuestionBankItem[];
  exams: Exam[];
  publishedPosterDecks: PublishedPosterDeck[];
}): UnifiedSearchHit[] {
  const q = normalizeArabicSearchText(params.queryText);
  if (!q) return [];
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const scoreField = (text?: string, weight = 10): number => {
    const norm = normalizeArabicSearchText(text);
    if (!norm) return 0;
    let s = norm.includes(q) ? weight * 3 : 0;
    for (const tok of tokens) {
      if (norm.includes(tok)) s += weight;
    }
    return s;
  };

  const hits: UnifiedSearchHit[] = [];

  for (const item of params.libraryItems) {
    const s =
      scoreField(item.title, 15) +
      scoreField(item.unit, 10) +
      scoreField(item.lesson, 12) +
      scoreField(item.subject, 8) +
      scoreField(item.extractedText, 4);
    if (s > 0) {
      hits.push({
        id: item.id,
        sourceType: 'library',
        sourceTypeLabel: 'ملف / مصدر مكتبة',
        title: item.title,
        subtitle: `${item.subject} · ${item.grade} · ${item.unit || 'بدون وحدة'}`,
        snippet: (item.description || item.extractedText || '').slice(0, 160),
        stage: item.stage,
        grade: item.grade,
        subject: item.subject,
        unit: item.unit,
        lesson: item.lesson,
        matchedScore: s,
      });
    }
  }

  for (const c of params.curriculumEntries) {
    const s =
      scoreField(c.lesson, 15) +
      scoreField(c.unit, 12) +
      scoreField(c.subject, 8) +
      scoreField(c.summary, 6) +
      scoreField((c.keyConcepts || []).join(' '), 8) +
      scoreField(c.extractedText, 4);
    if (s > 0) {
      hits.push({
        id: c.id,
        sourceType: 'curriculum',
        sourceTypeLabel: 'درس منهج رسمي',
        title: `${c.unit} — ${c.lesson}`,
        subtitle: `${c.subject} · ${c.grade} · ${c.academicYear}`,
        snippet: (c.summary || c.extractedText || '').slice(0, 160),
        stage: c.stage,
        grade: c.grade,
        subject: c.subject,
        unit: c.unit,
        lesson: c.lesson,
        matchedScore: s,
      });
    }
  }

  for (const nb of params.curriculumNotebooks) {
    const chaptersText = (nb.chapters || []).map((ch) => `${ch.title} ${ch.markdownContent}`).join(' ');
    const s = scoreField(nb.title, 15) + scoreField(nb.subject, 8) + scoreField(chaptersText, 4);
    if (s > 0) {
      hits.push({
        id: nb.id,
        sourceType: 'notebook',
        sourceTypeLabel: 'مذكرة رئيسية مستمرة',
        title: nb.title,
        subtitle: `${nb.subject} · ${nb.grade} · تغطية ${nb.completenessPct}%`,
        snippet: `تضم ${(nb.chapters || []).length} فصلاً — إصدار v${nb.activeVersionNumber}`,
        stage: nb.stage,
        grade: nb.grade,
        subject: nb.subject,
        matchedScore: s,
      });
    }
  }

  for (const p of params.generatedProducts) {
    const s =
      scoreField(p.title, 15) +
      scoreField(p.subject, 8) +
      scoreField(p.unit, 10) +
      scoreField(p.lesson, 10) +
      scoreField(p.markdownBody, 4);
    if (s > 0) {
      hits.push({
        id: p.id,
        sourceType: 'product',
        sourceTypeLabel: 'مخرج إنتاج تعليمي',
        title: p.title,
        subtitle: `${p.subject} · ${p.grade} · ${p.status === 'approved' ? 'معتمد' : 'مسودة'}`,
        snippet: (p.markdownBody || '').slice(0, 160),
        stage: p.stage,
        grade: p.grade,
        subject: p.subject,
        unit: p.unit,
        lesson: p.lesson,
        matchedScore: s,
      });
    }
  }

  for (const qItem of params.questionBank) {
    const s =
      scoreField(qItem.prompt, 14) +
      scoreField(qItem.correctAnswer, 8) +
      scoreField(qItem.lesson, 10) +
      scoreField(qItem.subject, 8);
    if (s > 0) {
      hits.push({
        id: qItem.id,
        sourceType: 'question',
        sourceTypeLabel: 'سؤال في البنك',
        title: qItem.prompt.slice(0, 100),
        subtitle: `${qItem.subject} · ${qItem.grade} · ${qItem.type}`,
        snippet: `الإجابة: ${qItem.correctAnswer}`,
        grade: qItem.grade,
        subject: qItem.subject,
        unit: qItem.unit,
        lesson: qItem.lesson,
        matchedScore: s,
      });
    }
  }

  for (const ex of params.exams) {
    const s = scoreField(ex.title, 15) + scoreField(ex.subject, 8) + scoreField(ex.lesson, 10);
    if (s > 0) {
      hits.push({
        id: ex.id,
        sourceType: 'exam',
        sourceTypeLabel: 'امتحان',
        title: ex.title,
        subtitle: `${ex.subject} · ${ex.grade} · ${ex.questions.length} سؤال`,
        snippet: ex.instructions || 'امتحان جاهز للتطبيق والطباعة',
        stage: ex.stage,
        grade: ex.grade,
        subject: ex.subject,
        unit: ex.unit,
        lesson: ex.lesson,
        matchedScore: s,
      });
    }
  }

  for (const deck of params.publishedPosterDecks) {
    const s = scoreField(deck.title, 15) + scoreField(deck.subject, 8) + scoreField(deck.lesson, 10);
    if (s > 0) {
      hits.push({
        id: deck.id,
        sourceType: 'poster',
        sourceTypeLabel: 'بوستر إنفوجرافيك',
        title: deck.title,
        subtitle: `${deck.subject} · ${deck.grade} · ${deck.pageCount} صفحة`,
        snippet: `${deck.unit || ''} ${deck.lesson || ''}`.trim() || 'حزمة صفحات إنفوجرافيك مصوّرة',
        stage: deck.stage,
        grade: deck.grade,
        subject: deck.subject,
        unit: deck.unit,
        lesson: deck.lesson,
        matchedScore: s,
      });
    }
  }

  return hits.sort((a, b) => b.matchedScore - a.matchedScore).slice(0, 60);
}

export function runClientLegacyLibraryAudit(params: {
  libraryItems: LibraryItem[];
  curriculumEntries: CurriculumEntry[];
  exams: Exam[];
  curriculumNotebooks: CurriculumNotebook[];
  generatedProducts: GeneratedContentProduct[];
  publishedPosterDecks: PublishedPosterDeck[];
}): LegacyAuditReport {
  const issues: LegacyAuditIssue[] = [];

  for (const item of params.libraryItems) {
    if (!item.unit?.trim() || !item.lesson?.trim() || !item.grade?.trim() || !item.subject?.trim()) {
      issues.push({
        id: `aud_uncat_${item.id}`,
        category: 'uncategorized_library_item',
        severity: 'high',
        entityType: 'libraryItem',
        entityId: item.id,
        title: item.title,
        detail: `ينقص هذا الملف بيانات تصنيف (${!item.unit ? 'الوحدة، ' : ''}${!item.lesson ? 'الدرس' : ''}).`,
        suggestedActionLabel: 'تحليل وتصنيف بالذكاء',
        metadata: {
          stage: item.stage,
          grade: item.grade,
          subject: item.subject,
          unit: item.unit,
          lesson: item.lesson,
        },
      });
    } else if (!item.curriculumId) {
      issues.push({
        id: `aud_unlink_${item.id}`,
        category: 'unlinked_curriculum',
        severity: 'medium',
        entityType: 'libraryItem',
        entityId: item.id,
        title: item.title,
        detail: 'المصدر مصنّف ظاهرياً لكنه غير مربوط بمدخل منهج موحد في المكتبة المركزية.',
        suggestedActionLabel: 'ربط ودمج بالمنهج',
        metadata: {
          stage: item.stage,
          grade: item.grade,
          subject: item.subject,
          unit: item.unit,
          lesson: item.lesson,
        },
      });
    }

    const hasSummary = params.generatedProducts.some(
      (p) =>
        (p.productType === 'lesson_summary' ||
          p.productType === 'unit_summary' ||
          p.productType === 'comprehensive_summary') &&
        (p.sourceLibraryItemIds?.includes(item.id) ||
          (p.lesson && normalizeArabicSearchText(p.lesson) === normalizeArabicSearchText(item.lesson)))
    );
    if ((item.extractedText || '').length >= 250 && !hasSummary) {
      issues.push({
        id: `aud_nosum_${item.id}`,
        category: 'unsummarized_source',
        severity: 'low',
        entityType: 'libraryItem',
        entityId: item.id,
        title: item.title,
        detail: 'محتوى نصي غني بدون ملخص تعليمي معتمد مرتبط به بعد.',
        suggestedActionLabel: 'توليد ملخص فوري',
        metadata: {
          stage: item.stage,
          grade: item.grade,
          subject: item.subject,
          unit: item.unit,
          lesson: item.lesson,
        },
      });
    }

    const hasPoster = params.publishedPosterDecks.some(
      (d) =>
        normalizeArabicSearchText(d.subject) === normalizeArabicSearchText(item.subject) &&
        normalizeArabicSearchText(d.grade) === normalizeArabicSearchText(item.grade) &&
        item.lesson &&
        normalizeArabicSearchText(d.lesson || '') === normalizeArabicSearchText(item.lesson)
    );
    if ((item.extractedText || '').length >= 600 && !hasPoster) {
      issues.push({
        id: `aud_info_${item.id}`,
        category: 'infographic_candidate',
        severity: 'low',
        entityType: 'libraryItem',
        entityId: item.id,
        title: item.title,
        detail: 'ملف مرشح لتحويله إلى بوستر إنفوجرافيك متعدد الصفحات بالهوية المعتمدة.',
        suggestedActionLabel: 'فتح في استوديو الإنفوجرافيك',
        metadata: {
          stage: item.stage,
          grade: item.grade,
          subject: item.subject,
          unit: item.unit,
          lesson: item.lesson,
        },
      });
    }
  }

  // Detect duplicates across library items
  const titleMap = new Map<string, LibraryItem[]>();
  for (const item of params.libraryItems) {
    const key = `${normalizeArabicSearchText(item.title)}::${normalizeArabicSearchText(item.grade)}::${normalizeArabicSearchText(item.subject)}`;
    titleMap.set(key, [...(titleMap.get(key) || []), item]);
  }
  titleMap.forEach((group) => {
    if (group.length > 1) {
      issues.push({
        id: `aud_dup_${group[0].id}`,
        category: 'duplicate_content',
        severity: 'medium',
        entityType: 'libraryItem',
        entityId: group[0].id,
        title: group[0].title,
        detail: `توجد ${group.length} نسخ متطابقة أو متداخلة في العنوان لنفس الصف والمادة.`,
        suggestedActionLabel: 'مراجعة ودمج النسخ',
        metadata: { grade: group[0].grade, subject: group[0].subject },
      });
    }
  });

  for (const cur of params.curriculumEntries) {
    if ((cur.extractedText || '').trim().length < 120) {
      issues.push({
        id: `aud_short_${cur.id}`,
        category: 'empty_or_short_lesson',
        severity: 'high',
        entityType: 'curriculumEntry',
        entityId: cur.id,
        title: `${cur.unit} — ${cur.lesson}`,
        detail: 'مدخل درس يفتقر إلى النص الشارح الكافي لتوليد مذكرات أو أسئلة موثقة.',
        suggestedActionLabel: 'استكمال محتوى الدرس',
        metadata: {
          stage: cur.stage,
          grade: cur.grade,
          subject: cur.subject,
          unit: cur.unit,
          lesson: cur.lesson,
        },
      });
    }
  }

  for (const ex of params.exams) {
    const missingAns = (ex.questions || []).filter((q) => !q.correctAnswer?.trim()).length;
    if (missingAns > 0) {
      issues.push({
        id: `aud_exkey_${ex.id}`,
        category: 'exam_missing_answer_key',
        severity: 'medium',
        entityType: 'exam',
        entityId: ex.id,
        title: ex.title,
        detail: `يحتوي الامتحان على ${missingAns} سؤال بدون إجابة نموذجية مكتملة.`,
        suggestedActionLabel: 'استكمال نموذج الإجابة',
        metadata: { grade: ex.grade, subject: ex.subject },
      });
    }
  }

  for (const nb of params.curriculumNotebooks) {
    if (nb.status === 'needs_update' || nb.completenessPct < 100) {
      issues.push({
        id: `aud_nb_${nb.id}`,
        category: 'stale_notebook',
        severity: nb.status === 'needs_update' ? 'high' : 'medium',
        entityType: 'curriculumNotebook',
        entityId: nb.id,
        title: nb.title,
        detail:
          nb.status === 'needs_update'
            ? 'المذكرة الرئيسية تحتاج تحديثاً بعد تعديل دروس مصدرية.'
            : `تغطية المذكرة الحالية ${nb.completenessPct}% فقط — توجد دروس معتمدة غير مدمجة.`,
        suggestedActionLabel: 'تحديث المذكرة المستمرة',
        metadata: { stage: nb.stage, grade: nb.grade, subject: nb.subject, curriculumKey: nb.curriculumKey },
      });
    }
  }

  return {
    scannedAt: new Date().toISOString(),
    summary: {
      totalScanned:
        params.libraryItems.length +
        params.curriculumEntries.length +
        params.exams.length +
        params.curriculumNotebooks.length,
      issuesCount: issues.length,
      uncategorizedCount: issues.filter((i) => i.category === 'uncategorized_library_item').length,
      unlinkedCount: issues.filter((i) => i.category === 'unlinked_curriculum').length,
      incompleteCount: issues.filter((i) => i.category === 'empty_or_short_lesson').length,
      duplicateCount: issues.filter((i) => i.category === 'duplicate_content').length,
      unsummarizedCount: issues.filter((i) => i.category === 'unsummarized_source').length,
      missingKeysCount: issues.filter((i) => i.category === 'exam_missing_answer_key').length,
      infographicCandidatesCount: issues.filter((i) => i.category === 'infographic_candidate').length,
      staleNotebooksCount: issues.filter((i) => i.category === 'stale_notebook').length,
    },
    issues,
  };
}



