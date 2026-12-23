export type UserRole = 'teacher' | 'student' | 'parent' | 'diploma_member' | 'unlinked';

export type StageType =
  | 'رياض الأطفال (KG)'
  | 'المرحلة الابتدائية'
  | 'المرحلة الإعدادية'
  | 'المرحلة الثانوية'
  | 'الدبلومة التربوية (التربوي)'
  | 'تأسيس وتأهيل خاص / أخرى';
export type SystemType =
  | 'الأزهر الشريف'
  | 'التربية والتعليم'
  | 'التعليم العام'
  | 'التعليم الأزهري'
  | 'الثانوية العامة'
  | 'البكالوريا'
  | 'نظام البكالوريا المصرية'
  | 'البكالوريا الأزهرية'
  | 'الدبلومة التربوية';
export type SubjectType = 'اللغة العربية' | 'الدراسات الاجتماعية' | 'التاريخ' | 'التربوي';

export const STAGES: StageType[] = [
  'رياض الأطفال (KG)',
  'المرحلة الابتدائية',
  'المرحلة الإعدادية',
  'المرحلة الثانوية',
  'الدبلومة التربوية (التربوي)',
  'تأسيس وتأهيل خاص / أخرى',
];

export const GRADES_BY_STAGE: Record<StageType, string[]> = {
  'رياض الأطفال (KG)': ['KG 1 (المستوى الأول)', 'KG 2 (المستوى الثاني)'],
  'المرحلة الابتدائية': [
    'الصف الأول الابتدائي',
    'الصف الثاني الابتدائي',
    'الصف الثالث الابتدائي',
    'الصف الرابع الابتدائي',
    'الصف الخامس الابتدائي',
    'الصف السادس الابتدائي',
  ],
  'المرحلة الإعدادية': ['الصف الأول الإعدادي', 'الصف الثاني الإعدادي', 'الصف الثالث الإعدادي'],
  'المرحلة الثانوية': ['الصف الأول الثانوي', 'الصف الثاني الثانوي', 'الصف الثالث الثانوي'],
  'الدبلومة التربوية (التربوي)': [
    'الدبلومة التربوية العامة (نظام السنة الواحدة)',
    'الدبلومة التربوية التخصصية / المهنية',
    'دبلومة تربوية - مسار التربوي والأساليب',
  ],
  'تأسيس وتأهيل خاص / أخرى': [
    'تأسيس القراءة والكتابة والنحو',
    'مراجعة وتأهيل عام',
    'مرحلة أو صف مخصص (يُذكر في الملاحظات)',
  ],
};

export const ALL_GRADES: string[] = STAGES.flatMap((st) => GRADES_BY_STAGE[st]);

export const SYSTEMS: SystemType[] = [
  'التعليم العام',
  'التعليم الأزهري',
  'نظام البكالوريا المصرية',
  'البكالوريا الأزهرية',
  'التربية والتعليم',
  'الأزهر الشريف',
  'الثانوية العامة',
  'البكالوريا',
  'الدبلومة التربوية',
];

export const SUBJECTS: SubjectType[] = [
  'اللغة العربية',
  'الدراسات الاجتماعية',
  'التاريخ',
  'التربوي',
];

export const DAYS_OF_WEEK = [
  'السبت',
  'الأحد',
  'الإثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
] as const;

export const LIBRARY_CONTENT_TYPES = [
  'شرح',
  'واجب',
  'أسئلة',
  'مراجعة',
  'كتاب',
  'ملخص',
  'بنك أسئلة',
  'أنشطة تعليمية',
] as const;

export const QUESTION_TYPES = [
  'اختر الإجابة الصحيحة',
  'صح وخطأ',
  'أكمل',
  'بم تفسر؟',
  'ما النتائج المترتبة على؟',
  'قارن',
  'ما المقصود؟',
  'اذكر',
  'علل',
  'أسئلة الخرائط والصور',
  'أسئلة مقالية',
  'التوصيل',
  'الترتيب',
  'أسئلة شفهية',
  'أنشطة وتطبيقات',
] as const;

export const EXAM_CATEGORIES = [
  'امتحان تدريبي',
  'امتحان شهري',
  'امتحان شامل',
  'امتحان على وحدة',
  'امتحان على درس',
  'مراجعة نهائية',
  'واجب منزلي',
  'تدريب علاجي',
] as const;

export const COGNITIVE_SKILLS = [
  'الفهم والاستيعاب',
  'الاستنتاج والتحليل',
  'التذكر والحفظ',
  'التطبيق النحوي واللغوي',
  'التفسير والسببية',
  'التسلسل التاريخي والربط',
  'الخرائط والمهارات الجغرافية',
] as const;

export interface Group {
  id: string;
  name: string;
  stage: StageType | string;
  grade: string;
  system: SystemType | string;
  subject: SubjectType | string;
  monthlyFee: number;
  scheduleSummary?: string;
  color?: string;
  status: 'active' | 'paused';
  createdAt: string;
}

export type AcademicAffiliationType =
  | 'al_azhar_university'
  | 'public_university'
  | 'national_university'
  | 'private_university'
  | 'higher_institute'
  | 'azhar_pre_university'
  | 'general_education'
  | 'external_independent';

export const ACADEMIC_AFFILIATION_OPTIONS: Array<{
  value: AcademicAffiliationType;
  label: string;
  needsInstitution: boolean;
}> = [
  { value: 'general_education', label: 'التعليم العام (ابتدائي / إعدادي / ثانوي)', needsInstitution: false },
  { value: 'azhar_pre_university', label: 'التعليم الأزهري قبل الجامعي', needsInstitution: false },
  { value: 'al_azhar_university', label: 'جامعة الأزهر (كليات القاهرة والأقاليم)', needsInstitution: true },
  { value: 'public_university', label: 'الجامعات الحكومية المصرية', needsInstitution: true },
  { value: 'national_university', label: 'الجامعات الأهلية المصرية', needsInstitution: true },
  { value: 'private_university', label: 'الجامعات الخاصة المصرية', needsInstitution: true },
  { value: 'higher_institute', label: 'معهد عالٍ / أكاديمية متخصصة', needsInstitution: true },
  { value: 'external_independent', label: 'دراسة حرة / تأهيل تربوي من خارج الجامعة', needsInstitution: false },
];

export interface Student {
  id: string;
  fullName: string;
  studentPhone?: string;
  parentName: string;
  parentPhone: string;
  stage: string;
  grade: string;
  system: string;
  subjects: string[];
  groupIds: string[];
  monthlyFee?: number;
  enrolledAt: string;
  academicAffiliationType?: AcademicAffiliationType;
  universityName?: string;
  facultyName?: string;
  azharCampus?: string;
  notes?: string;
  followUpPlan?: string;
  studentCode?: string;
  parentCode?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface PrivateNote {
  id: string;
  studentId: string;
  content: string;
  category: string;
  createdAt: string;
}

export interface ScheduleSlot {
  id: string;
  dayOfWeek: (typeof DAYS_OF_WEEK)[number];
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  groupId: string;
  groupName: string;
  subject: string;
  grade: string;
  color?: string;
  notes?: string;
  createdAt: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface AttendanceRecord {
  id: string;
  studentId: string;
  studentName?: string;
  groupId: string;
  date: string; // YYYY-MM-DD
  lessonTitle?: string;
  status: AttendanceStatus;
  lateMinutes?: number;
  earlyArrival?: boolean;
  bonusPoints?: number;
  recitation?: string;
  homework?: string;
  performance?: number; // 1-10
  notes?: string;
  createdAt: string;
}

export interface Evaluation {
  id: string;
  studentId: string;
  studentName?: string;
  date: string;
  level: string;
  participation: number;
  recitationLevel: number;
  homeworkPerformance: number;
  quizScore: number;
  strengths: string;
  needsFollowUp: string;
  parentVisibleNote?: string;
  createdAt: string;
}

export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface Payment {
  id: string;
  studentId: string;
  studentName?: string;
  monthKey: string; // YYYY-MM
  requiredAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: PaymentStatus;
  paymentDate: string;
  method: string;
  receiptCode?: string;
  transferRequestId?: string;
  notes?: string;
  createdAt: string;
}

export type TransferPaymentMethod = 'vodafone_cash' | 'instapay' | 'fawry' | 'bank';

export interface PaymentTransferRequest {
  id: string;
  studentId: string;
  studentName: string;
  studentUid: string;
  parentPhone?: string;
  grade?: string;
  monthKey: string;
  amount: number;
  method: TransferPaymentMethod;
  senderPhoneLast4?: string;
  transactionRef?: string;
  targetWalletPhone?: string;
  receiptImageDataUrl?: string;
  receiptCode: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  createdPaymentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LessonUnlockRule {
  requireVideoId?: string;
  requireVideoTitle?: string;
  minVideoPercent?: number;
  requireExamId?: string;
  requireExamTitle?: string;
  minExamPercent?: number;
  requirePaidStatus?: boolean;
}

export type VideoProvider = 'youtube' | 'drive' | 'vimeo' | 'mp4';

export interface VideoLesson {
  id: string;
  title: string;
  description?: string;
  videoUrl: string;
  provider: VideoProvider;
  durationMinutes?: number;
  stage: string;
  grade: string;
  system: string;
  subject: string;
  unit?: string;
  lesson?: string;
  departmentId?: string;
  courseId?: string;
  groupIds?: string[];
  whiteboardId?: string;
  attachmentLibraryIds?: string[];
  audioNoteUrl?: string;
  unlockRule?: LessonUnlockRule;
  requirePaidSubscription?: boolean;
  watermarkEnabled: boolean;
  minWatchPercentToComplete: number;
  allowRewatch?: boolean;
  maxRewatches?: number;
  published: boolean;
  viewCount?: number;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VideoWatchProgress {
  id: string;
  videoId: string;
  studentId: string;
  uid?: string;
  viewerName?: string;
  watchedSeconds: number;
  lastPositionSec?: number;
  watchCount?: number;
  durationSeconds: number;
  percentWatched: number;
  completed: boolean;
  lastWatchedAt: string;
  updatedAt: string;
}

export type WhiteboardTool =
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'line'
  | 'arrow'
  | 'rect'
  | 'circle'
  | 'text';

export type WhiteboardTheme = 'white' | 'navy_chalk' | 'green_chalk' | 'grid' | 'lined';

export interface WhiteboardStroke {
  id: string;
  tool: WhiteboardTool;
  color: string;
  width: number;
  opacity?: number;
  points?: number[]; // normalized 0..1 coordinates [x1, y1, x2, y2...]
  text?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  fontSize?: number;
}

export interface WhiteboardPage {
  id: string;
  title: string;
  backgroundImageDataUrl?: string;
  strokes: WhiteboardStroke[];
  audioNoteUrl?: string;
}

export interface SmartWhiteboard {
  id: string;
  title: string;
  description?: string;
  subject: string;
  stage?: string;
  grade?: string;
  system?: string;
  departmentId?: string;
  courseId?: string;
  boardTheme: WhiteboardTheme;
  pages: WhiteboardPage[];
  currentPageIndex: number;
  isLive: boolean;
  laserPoint?: { x: number; y: number; active: boolean } | null;
  sharedWithStudents: boolean;
  groupIds?: string[];
  groupId?: string;
  lectureSessionLabel?: string;
  archived?: boolean;
  createdByUid?: string;
  createdByName?: string;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryItem {
  id: string;
  title: string;
  stage: string;
  grade: string;
  system: string;
  subject: string;
  unit?: string;
  lesson?: string;
  topic?: string;
  contentType: string;
  folder?: string;
  description?: string;
  extractedText: string;
  fileName?: string;
  fileMime?: string;
  sharedWithStudents?: boolean;
  targetGroupIds?: string[];
  academicYear?: string;
  curriculumId?: string;
  curriculumVersionId?: number;
  curriculumSourceIds?: string[];
  designTemplateId?: string;
  confidenceScore?: number;
  classificationSource?: 'ai' | 'manual' | 'preference';
  updatedAt?: string;
  createdAt: string;
}

export interface QuestionItem {
  id: string;
  type: string;
  prompt: string;
  options: string[];
  correctAnswer?: string;
  explanation?: string;
  points: number;
  difficulty: 'easy' | 'medium' | 'hard';
  skill?: string;
  unit?: string;
  lesson?: string;
  imageDataUrl?: string;
  imageCaption?: string;
}

export interface QuestionBankItem extends QuestionItem {
  correctAnswer: string;
  grade: string;
  subject: string;
  unit?: string;
  lesson?: string;
  skill?: string;
  sourceTitle?: string;
  usageCount?: number;
  usedInExamIds?: string[];
  lastUsedAt?: string;
  isStarred?: boolean;
  isApproved?: boolean;
  qualityRating?: number; // 1-5
  clarityFlag?: 'clear' | 'needs_review' | 'ambiguous';
  attemptCount?: number;
  correctCount?: number;
  academicYear?: string;
  curriculumId?: string;
  curriculumVersionId?: number;
  curriculumSourceIds?: string[];
  createdAt: string;
}

export interface PaperDesignConfig {
  templateStyle:
    | 'classic'
    | 'compact'
    | 'bubble_sheet'
    | 'luxury_navy_gold'
    | 'final_revision'
    | 'oral_exam';
  fontSize: number; // 11..18 px
  questionSpacing: number; // 8..24 px
  marginMm: number; // 8..22 mm
  logoFirstPageOnly: boolean;
  showStudentBox: boolean;
  twoColumns: boolean;
  showBubbleGrid: boolean;
  customHeaderNote?: string;
}

export const DEFAULT_PAPER_DESIGN: PaperDesignConfig = {
  templateStyle: 'classic',
  fontSize: 13,
  questionSpacing: 14,
  marginMm: 14,
  logoFirstPageOnly: true,
  showStudentBox: true,
  twoColumns: false,
  showBubbleGrid: false,
  customHeaderNote: '',
};

export interface LessonWeightConfig {
  lesson: string;
  unit?: string;
  weightPct: number;
  libraryIds?: string[];
}

export interface ExamBlueprint {
  lessonWeights?: LessonWeightConfig[];
  difficultyMix?: { easy: number; medium: number; hard: number };
  targetSkills?: string[];
  sourceLibraryIds?: string[];
}

export interface ExamVersionEntry {
  versionNumber: number;
  editedAt: string;
  summary: string;
  questionCount: number;
  totalMarks: number;
}

export interface Exam {
  id: string;
  title: string;
  examCategory?: string;
  examPurpose?: 'exam' | 'homework' | 'remedial' | 'practice';
  stage?: string;
  grade: string;
  system?: string;
  subject: string;
  unit?: string;
  lesson?: string;
  totalMarks: number;
  durationMinutes: number;
  questionCount?: number;
  questions: QuestionItem[]; // student-safe (no correctAnswer)
  targetGroupIds?: string[];
  targetStudentIds?: string[];
  startAt?: string;
  endAt?: string;
  maxAttempts?: number;
  showResultsAfterSubmit?: boolean;
  showAnswersToStudents?: boolean;
  published: boolean;
  sealedKey?: string;
  instructions?: string;
  variantLabel?: string;
  blueprint?: ExamBlueprint;
  paperDesign?: PaperDesignConfig;
  versions?: ExamVersionEntry[];
  shuffleQuestions?: boolean;
  antiCheat?: boolean;
  unlockRule?: LessonUnlockRule;
  linkedVideoId?: string;
  linkedWhiteboardId?: string;
  versionNumber?: number;
  revisionHistory?: ContentRevisionEntry[];
  academicYear?: string;
  curriculumId?: string;
  curriculumVersionId?: number;
  curriculumSourceIds?: string[];
  designTemplateId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ExamTemplate {
  id: string;
  name: string;
  examCategory: string;
  stage: string;
  grade: string;
  system: string;
  subject: string;
  questionCount: number;
  totalMarks: number;
  durationMinutes: number;
  questionTypes: string[];
  difficultyMix: { easy: number; medium: number; hard: number };
  targetSkills: string[];
  instructions: string;
  paperDesign: PaperDesignConfig;
  createdAt: string;
}

export interface ExamAnswerKey {
  examId: string;
  answers: Array<{
    id: string;
    type: string;
    correctAnswer: string;
    explanation?: string;
    points: number;
    skill?: string;
    lesson?: string;
    unit?: string;
    prompt?: string;
    difficulty?: 'easy' | 'medium' | 'hard';
  }>;
  updatedAt: string;
}

export interface QuestionBreakdownItem {
  questionId: string;
  prompt?: string;
  type?: string;
  skill?: string;
  lesson?: string;
  unit?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  isObjective: boolean;
  isCorrect: boolean | null;
  earnedPoints: number;
  maxPoints: number;
  studentAnswer?: string;
  correctAnswer?: string;
  explanation?: string;
}

export interface AiEssaySuggestion {
  suggestedScore: number;
  maxPoints: number;
  feedback: string;
}

export interface ExamAttempt {
  id: string;
  examId: string;
  examTitle?: string;
  studentId: string;
  studentName?: string;
  studentUid: string;
  attemptNumber: number;
  status: 'in_progress' | 'submitted' | 'graded';
  answers?: Record<string, string>;
  objectiveScore?: number;
  essayScore?: number;
  totalScore?: number;
  maxScore?: number;
  gradingReceipt?: string;
  questionBreakdown?: QuestionBreakdownItem[];
  aiEssayFeedback?: Record<string, AiEssaySuggestion>;
  teacherFeedback?: string;
  tabSwitchCount?: number;
  startedAt: string;
  serverStartedMs?: number;
  submittedAt?: string;
}

export interface RemedialAssignment {
  id: string;
  title: string;
  studentId: string;
  studentName?: string;
  grade: string;
  subject: string;
  sourceExamId?: string;
  sourceExamTitle?: string;
  weakLessons: string[];
  weakSkills: string[];
  questions: Array<QuestionItem & { correctAnswer: string; explanation?: string }>;
  preScorePct: number;
  postScorePct?: number;
  status: 'assigned' | 'completed';
  studentAnswers?: Record<string, string>;
  createdAt: string;
  completedAt?: string;
  curriculumId?: string;
  curriculumVersionId?: number;
  curriculumSourceIds?: string[];
  designTemplateId?: string;
}

export interface AdaptivePracticeSession {
  id: string;
  studentId: string;
  studentUid: string;
  subject: string;
  grade: string;
  lesson?: string;
  unit?: string;
  skill?: string;
  difficultyReached: 'easy' | 'medium' | 'hard';
  totalQuestions: number;
  correctCount: number;
  scorePct: number;
  answeredQuestionIds: string[];
  pointsEarned: number;
  mode: 'remedial' | 'adaptive' | 'daily_quick' | 'curriculum';
  createdAt: string;
}

export interface EarnedBadge {
  id: string;
  title: string;
  description: string;
  earnedAt: string;
  category: 'mastery' | 'consistency' | 'remedial' | 'activity';
}

export interface StudentCertificate {
  id: string;
  title: string;
  reason: string;
  issuedAt: string;
  subject?: string;
}

export interface StudentRewardSummaryItem {
  id: string;
  points: number;
  reason: PointRewardReason;
  reasonLabel: string;
  createdAt: string;
}

export interface StudentAchievementState {
  studentId: string;
  points: number;
  weeklyGoalSessions: number;
  weeklyCompletedSessions: number;
  streakDays: number;
  earnedBadges: EarnedBadge[];
  certificates: StudentCertificate[];
  savedLibraryIds: string[];
  completedActivityIds: string[];
  recentRewards?: StudentRewardSummaryItem[];
  updatedAt: string;
}

export type PointRewardReason =
  | 'early_attendance'
  | 'full_exam_score'
  | 'homework_excellence'
  | 'participation'
  | 'custom';

export interface PointReward {
  id: string;
  studentId: string;
  studentName: string;
  groupId?: string;
  groupName?: string;
  points: number;
  reason: PointRewardReason;
  reasonLabel: string;
  sourceId?: string;
  notes?: string;
  createdAt: string;
}

export interface GroupLeaderboardEntry {
  groupId: string;
  groupName: string;
  stage: string;
  grade: string;
  subject: string;
  color?: string;
  studentCount: number;
  totalPoints: number;
  averagePoints: number;
  earlyAttendanceCount: number;
  fullScoreCount: number;
  updatedAt: string;
}

export type InteractiveActivityType =
  | 'map_pin'
  | 'timeline_order'
  | 'term_match'
  | 'flashcards'
  | 'quick_challenge'
  | 'arabic_irab'
  | 'voice_dictation';

export interface InteractiveActivity {
  id: string;
  title: string;
  activityType: InteractiveActivityType;
  subject: string;
  grade: string;
  unit?: string;
  lesson?: string;
  pointsReward: number;
  mapRegion?: 'egypt' | 'arab_world' | 'ancient_world' | 'world';
  items: Array<{
    id: string;
    label: string;
    answer: string;
    hint?: string;
    xPct?: number;
    yPct?: number;
    orderIndex?: number;
    options?: string[];
  }>;
  published: boolean;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: string;
  targetType: 'all' | 'group' | 'grade' | 'student' | 'parents';
  targetValue?: string;
  pinned: boolean;
  publishDate?: string;
  expiryDate?: string;
  autoEventKey?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  summary: string;
  createdAt: string;
}

export interface MasterySummaryItem {
  name: string;
  correct: number;
  total: number;
  pct: number;
}

export interface StudentPortalSnapshot {
  studentId: string;
  fullName: string;
  stage: string;
  grade: string;
  system: string;
  subjects: string[];
  groupIds: string[];
  monthlyFee: number;
  totalPaid: number;
  attendanceSummary: AttendanceRecord[];
  evaluationsSummary: Array<Omit<Evaluation, 'needsFollowUp'> & { needsFollowUp?: string }>;
  paymentsSummary: Payment[];
  examResultsSummary?: Array<{
    examId: string;
    examTitle: string;
    totalScore: number;
    maxScore: number;
    submittedAt: string;
    status: string;
    teacherFeedback?: string;
  }>;
  lessonMastery?: MasterySummaryItem[];
  skillMastery?: MasterySummaryItem[];
  followUpPlan?: string;
  teacherFeedback?: string;
  updatedAt: string;
}

export interface CustomBandItem {
  id: string;
  label: string;
  value?: string;
  note?: string;
  status?: 'open' | 'done';
  grade?: string;
  subject?: string;
  createdAt: string;
}

export interface CustomPlatformBand {
  id: string;
  title: string;
  targetArea: 'general' | 'students' | 'exams' | 'library';
  description?: string;
  items: CustomBandItem[];
  createdAt: string;
}

export interface PlatformSettings {
  teacherName: string;
  phones: string[];
  stages: string[];
  systems: string[];
  subjects: string[];
  defaultMonthlyFee: number;
  defaultExamDuration: number;
  hideRankingFromStudents: boolean;
  aiStrictSourceDefault: boolean;
  defaultPaperDesign?: PaperDesignConfig;
  teacherBio?: string;
  heroTagline?: string;
  reduceMotion?: boolean;
  customSubjects?: string[];
  customLibraryFolders?: string[];
  customExamCategories?: string[];
  customBands?: CustomPlatformBand[];
  customDivisions?: PlatformDivision[];
  sectionDisabledFeatures?: Record<string, PlatformFeatureKey[]>;
  egyptianUniversities?: string[];
  egyptianFaculties?: string[];
  customColleges?: PlatformCollege[];
  diplomaUniversities?: DiplomaUniversityItem[];
  diplomaEligibilityConfig?: DiplomaEligibilityConfig;
  whatsappTemplates?: WhatsappTemplateItem[];
  previewInviteToken?: string;
  previewInviteActive?: boolean;
  vodafoneCashNumber?: string;
  instaPayHandle?: string;
  fawryCode?: string;
  notificationsEnabled?: boolean;
  disabledChatDepartmentIds?: string[];
  archivedNoticeIds?: string[];
  sessionRevokedBefore?: number;
  autoBackupEnabled?: boolean;
  lastAutoBackupAt?: string;
  academicYears?: string[];
  customEducationSystems?: string[];
  curriculumSchedule?: {
    enabled: boolean;
    intervalDays: 7 | 14 | 30 | 90;
    lastAutoRunAt?: string;
    nextPlannedRunAt?: string;
    defaultAcademicYear: string;
    autoFlagDiffsOnly: boolean;
  };
  aiWorkflowConfig?: {
    autoClassifyOnInput: boolean;
    autoMergeCurriculum: boolean;
    autoFlagMasterNotebookOnChange: boolean;
    autoSuggestInfographics: boolean;
    autoSuggestExams: boolean;
    requireTeacherApprovalBeforePublish: boolean;
    certaintyThresholdPct: number;
  };
  identityPrintConfig?: {
    brandTitle: string;
    phones: string[];
    showCoverLogo: boolean;
    showCoverTeacherPhoto: boolean;
    showCoverSignature: boolean;
    showCoverStamp: boolean;
    showInnerHeader: boolean;
    showInnerFooter: boolean;
    showInnerLogo: boolean;
    showInnerStamp: boolean;
    watermarkText?: string;
    customTagline?: string;
  };
  promoCoupons?: PromoCoupon[];
  subscriptionPackages?: SubscriptionPackage[];
  hallSessions?: HallBookingSession[];
  pinnedLessonFaqs?: PinnedLessonFaq[];
  updatedAt: string;
}

export interface PromoCoupon {
  id: string;
  code: string;
  discountPercent: number;
  title?: string;
  active: boolean;
  expiresAt?: string;
  maxUses?: number;
  usedCount?: number;
  createdAt: string;
}

export interface SubscriptionPackage {
  id: string;
  title: string;
  description?: string;
  price: number;
  originalPrice?: number;
  durationMonths: number;
  monthsCount?: number;
  features?: string[];
  includesBooklet?: boolean;
  grade?: string;
  subject?: string;
  active: boolean;
  createdAt: string;
}

export interface HallBookingSession {
  id: string;
  title: string;
  hallName: string;
  sessionDate: string; // YYYY-MM-DD
  startTime: string;   // HH:mm
  endTime?: string;
  grade: string;
  subject: string;
  maxSeats: number;
  notes?: string;
  active: boolean;
  createdAt: string;
}

export interface HallBookingEntry {
  id: string;
  sessionId: string;
  sessionTitle: string;
  hallName: string;
  sessionDate: string;
  startTime?: string;
  studentId: string;
  studentName: string;
  studentUid: string;
  grade: string;
  seatNumber: number;
  ticketCode: string;
  status: 'reserved' | 'checked_in' | 'cancelled';
  checkedInAt?: string;
  createdAt: string;
}

export interface HallSeatCount {
  sessionId: string;
  bookedCount: number;
  updatedAt: string;
}

export interface PinnedLessonFaq {
  id: string;
  sourceQuestionId?: string;
  lessonTitle: string;
  subject: string;
  grade: string;
  questionText: string;
  answerText: string;
  studentName?: string;
  pinnedAt: string;
}

export interface UserLink {
  uid: string;
  role: 'student' | 'parent';
  studentId: string;
  studentIds?: string[];
  parentPhone?: string;
  inviteHash: string;
  createdAt: string;
}

export type TeacherPermission =
  | 'students'
  | 'attendance'
  | 'payments'
  | 'exams'
  | 'library'
  | 'announcements'
  | 'settings'
  | 'teacher_diploma';

export interface AssistantTeacher {
  uid: string;
  email: string;
  displayName: string;
  role: 'owner' | 'assistant';
  active: boolean;
  permissions?: TeacherPermission[] | string[];
  scopedStages?: string[];
  scopedDivisionIds?: string[];
  scopedSubjects?: string[];
  allowDiplomaAccess?: boolean;
  createdAt: string;
}

export interface HomeworkSubmission {
  id: string;
  studentId: string;
  studentName: string;
  studentUid: string;
  grade: string;
  subject: string;
  title: string;
  notes?: string;
  imageDataUrl?: string;
  textAnswer?: string;
  status: 'submitted' | 'reviewed';
  score?: number;
  maxScore?: number;
  teacherFeedback?: string;
  aiFeedback?: string;
  aiRecognizedText?: string;
  aiStrengths?: string[];
  aiImprovements?: string[];
  createdAt: string;
  reviewedAt?: string;
}

export interface PlatformExpense {
  id: string;
  title: string;
  category: 'إيجار وقاعات' | 'طباعة ومذكرات' | 'رواتب مساعدين' | 'أدوات وتقنية' | 'أخرى';
  amount: number;
  date: string;
  monthKey: string;
  notes?: string;
  createdAt: string;
}

export interface JoinRequest {
  id: string;
  uid: string;
  studentName: string;
  studentPhone?: string;
  parentName: string;
  parentPhone: string;
  stage: string;
  grade: string;
  system: string;
  subject: string;
  subjects?: string[];
  preferredGroupId?: string;
  diplomaDepartmentId?: string;
  diplomaDepartmentName?: string;
  academicAffiliationType?: AcademicAffiliationType;
  universityName?: string;
  facultyName?: string;
  azharCampus?: string;
  referredByCode?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface GoogleSearchCitation {
  title: string;
  uri: string;
}

export interface AiAuditIssue {
  targetId: string;
  targetLabel: string;
  severity: 'high' | 'medium' | 'low';
  category?: string;
  issueDescription: string;
  suggestedFix: string;
  evidence?: string;
  source?: string;
  confidence?: string;
  verifiedAt?: string;
  patchedPrompt?: string;
  patchedCorrectAnswer?: string;
  patchedExplanation?: string;
  patchedOptions?: string[];
  patchedText?: string;
}

export interface AiAuditResult {
  overallStatus: 'clean' | 'has_issues';
  scoreOutOf10: number;
  summary: string;
  issues: AiAuditIssue[];
  citations?: GoogleSearchCitation[];
  searchedAtArabic?: string;
  appliedDirective?: string;
}

export interface AnalyzeBuildResult {
  detected: {
    title: string;
    stage: string;
    grade: string;
    system: string;
    subject: string;
    unit: string;
    lesson: string;
    confidenceReason: string;
  };
  lessonPrep: {
    summary: string;
    objectives: string[];
    keyConcepts: string[];
    homeworkPrompt: string;
  };
  questions: Array<QuestionItem & { correctAnswer: string; explanation: string }>;
  interactiveActivityDraft?: {
    title: string;
    activityType: 'flashcards' | 'term_match' | 'timeline_order';
    items: Array<{ id: string; label: string; answer: string; hint?: string; orderIndex?: number }>;
  };
}

export interface SmartRevisionPlanResult {
  examTitle: string;
  diagnosis: string;
  revisionSteps: Array<{
    stepNumber: number;
    focusTopic: string;
    explanation: string;
    practiceTip: string;
  }>;
  masteryAdvice: string;
  questions: Array<QuestionItem & { correctAnswer: string; explanation: string }>;
}

export interface ArabicLabResult {
  vocalizedText: string;
  irabWords: Array<{ word: string; irab: string }>;
  estekhrag: Array<{ category: string; extracted: string; explanation: string }>;
  questions: Array<QuestionItem & { correctAnswer: string; explanation: string }>;
}

export type RewardStoreCategory = 'certificate' | 'booklet' | 'discount' | 'privilege' | 'gift';

export interface RewardStoreItem {
  id: string;
  title: string;
  description: string;
  pointsCost: number;
  category: RewardStoreCategory;
  stock: number;
  active: boolean;
  createdAt: string;
}

export interface RewardRedemption {
  id: string;
  itemId: string;
  itemTitle: string;
  pointsCost: number;
  studentId: string;
  studentName: string;
  studentUid: string;
  status: 'pending' | 'approved' | 'rejected';
  teacherNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface MakeupRequest {
  id: string;
  studentId: string;
  studentName: string;
  studentUid: string;
  grade: string;
  subject: string;
  missedDate: string;
  targetGroupId: string;
  targetGroupName: string;
  targetSlotSummary?: string;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected' | 'attended';
  createdAt: string;
}

export interface BookletInventoryItem {
  id: string;
  title: string;
  grade: string;
  subject: string;
  unitPrice: number;
  totalStock: number;
  createdAt: string;
}

export interface BookletDistribution {
  id: string;
  bookletId: string;
  bookletTitle: string;
  studentId: string;
  studentName: string;
  groupId?: string;
  price: number;
  delivered: boolean;
  paid: boolean;
  deliveredAt?: string;
  notes?: string;
  createdAt: string;
}

export interface StudentQuestion {
  id: string;
  studentId: string;
  studentName: string;
  studentUid: string;
  grade: string;
  subject: string;
  lesson?: string;
  questionText: string;
  imageDataUrl?: string;
  status: 'open' | 'answered';
  teacherAnswer?: string;
  answeredAt?: string;
  convertedToBank?: boolean;
  createdAt: string;
}

export interface LiveQuizSessionSummary {
  id: string;
  pin: string;
  title: string;
  subject: string;
  grade: string;
  questionCount: number;
  participantCount: number;
  winners: Array<{
    studentId: string;
    studentName: string;
    groupId?: string;
    score: number;
    rank: number;
  }>;
  createdAt: string;
}

// ---------- Smart Platform Assistant (Offline-First Execution Agent) ----------

export type AssistantApprovalTier = 'direct' | 'approval' | 'special';

export type AssistantIntentType =
  | 'add_student'
  | 'update_student'
  | 'delete_student'
  | 'search_students'
  | 'batch_attendance_eval'
  | 'homework_action'
  | 'finance_action'
  | 'library_search'
  | 'create_exam_or_note'
  | 'generate_report'
  | 'operations_summary'
  | 'conflict_scan'
  | 'backup_action'
  | 'platform_command'
  | 'clarification'
  | 'help';

export interface AssistantAmbiguityOption {
  id: string;
  label: string;
  sublabel?: string;
  value: string;
  payload?: Record<string, unknown>;
}

export interface AssistantAmbiguityPrompt {
  field: 'student' | 'group' | 'grade' | 'subject' | 'unit' | 'count' | 'date' | 'confirm_target';
  originalToken?: string;
  question: string;
  options: AssistantAmbiguityOption[];
  allowAddStudentName?: string;
}

export interface AssistantStudentDraftPayload {
  fullName: string;
  studentPhone: string;
  parentName: string;
  parentPhone: string;
  stage: string;
  grade: string;
  system: string;
  subjects: string[];
  matchedGroupIds: string[];
  missingGroupSubjects: string[];
  monthlyFee: number;
  notes?: string;
  duplicateMatches: Array<{ id: string; fullName: string; grade: string; parentName: string }>;
}

export interface AssistantStudentUpdatePayload {
  studentId: string;
  studentName: string;
  changes: {
    studentPhone?: string;
    parentName?: string;
    parentPhone?: string;
    addSubject?: string;
    moveToGroupId?: string;
    moveToGroupName?: string;
    notes?: string;
  };
  beforeSnapshot: Partial<Student>;
}

export interface AssistantBatchAttendanceRow {
  rowId: string;
  rawName: string;
  matchedStudentId?: string;
  matchedStudentName?: string;
  ambiguousCandidates?: Array<{ id: string; fullName: string; grade: string }>;
  unmatched?: boolean;
  groupId: string;
  groupName: string;
  date: string;
  lessonTitle?: string;
  status?: AttendanceStatus;
  lateMinutes?: number;
  recitation?: string;
  recitationExplicit: boolean;
  homework?: string;
  homeworkExplicit: boolean;
  performance?: number;
  notes?: string;
  conflictWarning?: string;
}

export interface AssistantBatchPaymentRow {
  rowId: string;
  rawName: string;
  matchedStudentId?: string;
  matchedStudentName?: string;
  ambiguousCandidates?: Array<{ id: string; fullName: string; grade: string }>;
  unmatched?: boolean;
  amount: number;
  requiredAmount: number;
  monthKey: string;
  paymentDate: string;
  method: string;
  notes?: string;
  duplicateWarning?: string;
  isFullSettlementExplicit: boolean;
}

export interface AssistantExamDraftPayload {
  kind: 'exam' | 'revision' | 'summary' | 'worksheet' | 'answer_key';
  title: string;
  stage: string;
  grade: string;
  system: string;
  subject: string;
  unit: string;
  lesson: string;
  questionCount: number;
  variantsCount: 1 | 2;
  includeAnswerKey: boolean;
  questions: Array<QuestionItem & { correctAnswer: string; explanation: string }>;
  bodyMarkdown?: string;
  sourceLibraryIds: string[];
  missingTopicsNotice?: string;
  reviewNotes: string[];
}

export interface AssistantActionPlan {
  planId: string;
  intent: AssistantIntentType;
  tier: AssistantApprovalTier;
  title: string;
  summary: string;
  status: 'pending' | 'executing' | 'completed' | 'cancelled' | 'failed';
  errorText?: string;
  warnings: string[];
  unrecognizedNames?: string[];
  studentDraft?: AssistantStudentDraftPayload;
  studentUpdate?: AssistantStudentUpdatePayload;
  deleteTargetStudent?: { id: string; fullName: string; grade: string; mode: 'archive' | 'delete' };
  attendanceRows?: AssistantBatchAttendanceRow[];
  paymentRows?: AssistantBatchPaymentRow[];
  examDraft?: AssistantExamDraftPayload;
  financialCorrection?: {
    paymentId: string;
    studentId: string;
    studentName: string;
    oldAmount: number;
    newAmount: number;
    reason: string;
  };
  platformCommand?: AssistantPlatformCommandPayload;
  navigationHint?: { section: string; subAction?: string; label: string };
}

export type AssistantPlatformCommandPayload =
  | {
      kind: 'import_question_bank';
      grade: string;
      subject: string;
      unit?: string;
      lesson?: string;
      sourceTitle?: string;
      questions: Array<QuestionItem & { correctAnswer: string; explanation?: string }>;
    }
  | {
      kind: 'save_exam_direct';
      title: string;
      examCategory?: string;
      examPurpose?: 'exam' | 'homework' | 'remedial' | 'practice';
      stage: string;
      grade: string;
      system: string;
      subject: string;
      unit?: string;
      lesson?: string;
      durationMinutes: number;
      published: boolean;
      alsoAddToBank: boolean;
      instructions?: string;
      questions: Array<QuestionItem & { correctAnswer: string; explanation?: string }>;
    }
  | {
      kind: 'save_library_direct';
      title: string;
      stage: string;
      grade: string;
      system: string;
      subject: string;
      unit?: string;
      lesson?: string;
      contentType: string;
      folder: string;
      extractedText: string;
      sharedWithStudents: boolean;
    }
  | {
      kind: 'add_custom_band_or_setting';
      settingAction:
        | 'add_subject'
        | 'add_library_folder'
        | 'add_exam_category'
        | 'add_stage'
        | 'add_system'
        | 'create_band'
        | 'add_band_item';
      label: string;
      value?: string;
      targetArea?: 'general' | 'students' | 'exams' | 'library';
      bandId?: string;
      bandTitle?: string;
      description?: string;
    }
  | {
      kind: 'approve_join_request';
      mode: 'approve' | 'reject';
      requests: Array<{
        requestId: string;
        studentName: string;
        parentName: string;
        parentPhone: string;
        stage: string;
        grade: string;
        system: string;
        subject: string;
        matchedGroupId?: string;
        matchedGroupName?: string;
        monthlyFee: number;
        notes?: string;
      }>;
    }
  | {
      kind: 'create_group';
      name: string;
      stage: string;
      grade: string;
      system: string;
      subject: string;
      monthlyFee: number;
      scheduleSummary?: string;
    }
  | {
      kind: 'publish_announcement';
      title: string;
      body: string;
      category: string;
      targetType: 'all' | 'group' | 'grade' | 'student' | 'parents';
      targetValue?: string;
      pinned: boolean;
    }
  | {
      kind: 'add_schedule_slot';
      dayOfWeek: (typeof DAYS_OF_WEEK)[number];
      startTime: string;
      endTime: string;
      groupId: string;
      groupName: string;
      subject: string;
      grade: string;
      notes?: string;
    };

export interface AssistantGeneratedArtifact {
  id: string;
  kind: 'exam' | 'answer_key' | 'summary' | 'revision' | 'worksheet' | 'report';
  title: string;
  grade?: string;
  subject?: string;
  unit?: string;
  createdAt: string;
  status: 'draft' | 'saved';
  sourceLibraryIds?: string[];
  examId?: string;
  libraryItemId?: string;
  reportMeta?: {
    reportType: string;
    periodLabel: string;
    scopeLabel: string;
    recordCount: number;
    generatedAt: string;
    totals: Array<{ label: string; value: string }>;
    columns: string[];
    rows: string[][];
  };
  examData?: AssistantExamDraftPayload;
  summaryMarkdown?: string;
}

export interface AssistantMultiTurnDraft {
  intent: 'create_exam_or_note' | 'batch_attendance_eval' | 'add_student' | 'finance_action';
  kind?: 'exam' | 'revision' | 'summary' | 'worksheet' | 'answer_key';
  grade?: string;
  subject?: string;
  unit?: string;
  lesson?: string;
  questionCount?: number;
  variantsCount?: 1 | 2;
  includeAnswerKey?: boolean;
  groupId?: string;
  date?: string;
  studentName?: string;
  parentName?: string;
  studentPhone?: string;
  parentPhone?: string;
  subjects?: string[];
  system?: string;
  pendingRawText?: string;
}

export interface AssistantSuggestedAction {
  label: string;
  prompt?: string;
  navSection?: string;
  navSubAction?: string;
  copyText?: string;
}

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  engineSource: 'local_rules' | 'local_analytics' | 'gemini_ai';
  errorNotice?: string;
  plan?: AssistantActionPlan;
  ambiguities?: AssistantAmbiguityPrompt[];
  artifactId?: string;
  artifactPreview?: AssistantGeneratedArtifact;
  actionLogId?: string;
  suggestedActions?: AssistantSuggestedAction[];
  tablePreview?: {
    title: string;
    columns: string[];
    rows: string[][];
  };
}

export interface AssistantConversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: AssistantChatMessage[];
  activeDraft?: AssistantMultiTurnDraft | null;
}

export interface AssistantActionLogEntry {
  id: string;
  actionType: string;
  intent: AssistantIntentType;
  title: string;
  summary: string;
  entityType: string;
  entityId?: string;
  entityLabel?: string;
  beforeSnapshot?: unknown;
  afterSnapshot?: unknown;
  approvalRequired: boolean;
  approvedByTeacher: boolean;
  status: 'completed' | 'failed' | 'undone' | 'cancelled';
  failureReason?: string;
  undoable: boolean;
  undoneAt?: string;
  createdAt: string;
}

export interface AssistantFavoriteCommand {
  id: string;
  label: string;
  command: string;
  category: string;
  createdAt: string;
}

export interface AssistantConflictItem {
  id: string;
  severity: 'high' | 'medium' | 'low';
  category:
    | 'duplicate_student'
    | 'duplicate_payment'
    | 'attendance_conflict'
    | 'missing_group_data'
    | 'grade_subject_mismatch'
    | 'orphan_record';
  title: string;
  description: string;
  relatedIds: string[];
}

export interface BackupHistoryRecord {
  id: string;
  scope: string;
  action: 'export' | 'restore';
  recordCount: number;
  createdAt: string;
  note?: string;
}

export type DashboardPriority = 'normal' | 'important' | 'urgent';

export interface DashboardTask {
  id: string;
  title: string;
  description?: string;
  priority: DashboardPriority;
  dueDate?: string;
  status: 'open' | 'completed';
  sourceAlertKey?: string;
  targetSection?: string;
  subAction?: string;
  createdAt: string;
  completedAt?: string;
}

export interface DashboardAlertState {
  dedupKey: string;
  snoozedUntil?: string;
  dismissed?: boolean;
  priorityOverride?: DashboardPriority;
}

export interface DashboardWorkspaceTab {
  id: string;
  title: string;
  kind: 'exam' | 'library' | 'student' | 'attendance' | 'report' | 'note';
  targetSection: string;
  subAction?: string;
  entityId?: string;
  updatedAt: string;
}

export type DashboardShortcutCategory = 'session' | 'content' | 'students' | 'reports' | 'assistant';

export interface DashboardCustomShortcut {
  id: string;
  label: string;
  desc: string;
  category: DashboardShortcutCategory;
  kind: 'section' | 'assistant_command';
  targetSection?: string;
  subAction?: string;
  assistantCommand?: string;
  iconKey: string;
  colorHex: string;
  hidden?: boolean;
  order: number;
}

export type DashboardChartMode = 'auto' | 'bar' | 'line' | 'donut' | 'area' | 'comparison' | 'kpi_cards';
export type DashboardDisplayMode = 'full' | 'compact' | 'focus';
export type DashboardDensity = 'compact' | 'standard' | 'spacious';

export interface DashboardLayoutPreset {
  id: string;
  name: string;
  displayMode: DashboardDisplayMode;
  density: DashboardDensity;
  regionOrder: string[];
  hiddenRegions: string[];
  analyticsChartMode: DashboardChartMode;
  animationsEnabled: boolean;
}

export interface NotificationHistoryEntry {
  id: string;
  dedupKey: string;
  title: string;
  detail: string;
  priority: DashboardPriority;
  category: string;
  targetSection: string;
  subAction?: string;
  count: number;
  read: boolean;
  convertedToTaskId?: string;
  createdAt: string;
}

export interface SystemErrorLogEntry {
  id: string;
  source: string;
  message: string;
  createdAt: string;
}

export interface PreviewInvite {
  token: string;
  active: boolean;
  label?: string;
  teacherName: string;
  heroTagline?: string;
  teacherBio?: string;
  stages: string[];
  subjects: string[];
  systems: string[];
  createdAt: string;
  updatedAt: string;
}

export type PlatformInviteType = 'showcase' | 'student_register' | 'diploma_join';

export interface PlatformInvite {
  inviteId: string;
  inviteType: PlatformInviteType;
  active: boolean;
  label: string;
  recipientName?: string;
  maxUses: number; // 0 = unlimited
  usedCount: number;
  expiresAt?: string;
  lastOpenedAt?: string;
  teacherName: string;
  heroTagline?: string;
  teacherBio?: string;
  stages: string[];
  subjects: string[];
  systems: string[];
  preselectedStage?: string;
  preselectedGrade?: string;
  preselectedSubject?: string;
  diplomaInviteCode?: string;
  usageLogs?: Array<{
    uid: string;
    displayName: string;
    email?: string;
    claimedAt: string;
  }>;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InviteVerificationResult {
  valid: boolean;
  status:
    | 'valid'
    | 'invalid_format'
    | 'not_found'
    | 'disabled'
    | 'expired'
    | 'exhausted'
    | 'offline_error';
  message: string;
  invite?: PlatformInvite;
  legacyPreview?: PreviewInvite;
}

export const DIPLOMA_COURSES = [
  'أصول التربية',
  'علم النفس التربوي',
  'المناهج وطرق التدريس',
  'التقويم والقياس التربوي',
  'تكنولوجيا التعليم',
  'الإدارة المدرسية والإشراف التربوي',
  'التربية المقارنة ونظم التعليم',
  'الصحة النفسية والإرشاد التربوي',
  'تاريخ التربية والتعليم',
  'أساسيات ما قبل دخول الدبلومة',
] as const;

export interface DiplomaTrack {
  id: string;
  name: string;
  code: string;
  description?: string;
  icon?: string;
  color?: string;
  sortOrder: number;
  active: boolean;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaCohort {
  id: string;
  name: string;
  academicYear: string;
  description?: string;
  trackIds: string[];
  active: boolean;
  archived?: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaDepartment {
  id: string;
  name: string;
  description?: string;
  courses: string[];
  color?: string;
  icon?: string;
  trackId?: string;
  trackName?: string;
  cohortIds?: string[];
  adminUids?: string[];
  isShared?: boolean;
  archived?: boolean;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_DIPLOMA_TRACKS: Array<
  Omit<DiplomaTrack, 'createdAt' | 'updatedAt'>
> = [
  {
    id: 'track_primary',
    name: 'المسار الثاني — مسار المرحلة الابتدائية',
    code: 'primary',
    description: 'مسار إعداد معلمي المرحلة الابتدائية والتخصصات الأساسية وطرق تدريسها',
    icon: '🏫',
    color: '#0F766E',
    sortOrder: 1,
    active: true,
    archived: false,
  },
  {
    id: 'track_prep_sec',
    name: 'المسار الثالث — مسار المرحلة الإعدادية والثانوية',
    code: 'prep_sec',
    description: 'مسار إعداد معلمي المرحلتين الإعدادية والثانوية وتخصصاتهم الدقيقة',
    icon: '🎓',
    color: '#1D4ED8',
    sortOrder: 2,
    active: true,
    archived: false,
  },
];

export const DEFAULT_DIPLOMA_COHORT: Omit<DiplomaCohort, 'createdAt' | 'updatedAt'> = {
  id: 'cohort_current',
  name: 'دفعة الدبلومة العامة الحالية',
  academicYear: '2026 / 2027',
  description: 'الدفعة الدراسية الافتراضية القابلة للتعديل وإضافة دفعات جديدة',
  trackIds: ['track_primary', 'track_prep_sec'],
  active: true,
  archived: false,
  sortOrder: 1,
};

export const DEFAULT_DIPLOMA_DEPARTMENTS: Array<
  Omit<DiplomaDepartment, 'createdAt' | 'updatedAt'>
> = [
  {
    id: 'dept_general',
    name: 'المقررات التربوية المشتركة',
    description: 'المواد التربوية الأساسية المشتركة لجميع المسارات والتخصصات',
    courses: [
      'علم النفس التربوي',
      'علم النفس الاجتماعي',
      'علم النفس السيكولوجي',
      'أصول التربية',
      'المناهج وطرق التدريس',
      'طرق التدريس العامة',
      'تكنولوجيا التعليم',
      'القياس والتقويم',
      'الصحة النفسية',
      'الإدارة الصفية',
      'التعليم والتعلم',
    ],
    color: '#C89B3C',
    icon: '📚',
    isShared: true,
    active: true,
    sortOrder: 0,
  },
  {
    id: 'dept_primary_arabic_social',
    name: 'اللغة العربية والدراسات الاجتماعية (ابتدائي)',
    description: 'تخصص اللغة العربية والدراسات الاجتماعية بمسار المرحلة الابتدائية',
    courses: [
      'طرق تدريس اللغة العربية للمرحلة الابتدائية',
      'طرق تدريس الدراسات الاجتماعية الابتدائية',
      'القرائية وتنمية المهارات اللغوية المبكرة',
      'تقويم مهارات اللغة العربية والدراسات',
    ],
    color: '#B45309',
    icon: '📖',
    trackId: 'track_primary',
    trackName: 'المسار الثاني — مسار المرحلة الابتدائية',
    active: true,
    sortOrder: 1,
  },
  {
    id: 'dept_primary_science',
    name: 'العلوم (ابتدائي)',
    description: 'تخصص العلوم والاكتشاف العلمي بمسار المرحلة الابتدائية',
    courses: [
      'طرق تدريس العلوم للمرحلة الابتدائية',
      'الأنشطة العلمية والتجارب المبسطة',
      'تنمية التفكير العلمي والبيئي',
      'تقويم المفاهيم العلمية الأساسية',
    ],
    color: '#0F766E',
    icon: '🔬',
    trackId: 'track_primary',
    trackName: 'المسار الثاني — مسار المرحلة الابتدائية',
    active: true,
    sortOrder: 2,
  },
  {
    id: 'dept_primary_math',
    name: 'الرياضيات (ابتدائي)',
    description: 'تخصص الرياضيات وبناء الحس العددي بمسار المرحلة الابتدائية',
    courses: [
      'طرق تدريس الرياضيات للمرحلة الابتدائية',
      'تنمية الحس العددي والهندسي',
      'استراتيجيات حل المسائل الكلامية',
      'التقويم التشخيصي في الرياضيات',
    ],
    color: '#4338CA',
    icon: '📐',
    trackId: 'track_primary',
    trackName: 'المسار الثاني — مسار المرحلة الابتدائية',
    active: true,
    sortOrder: 3,
  },
  {
    id: 'dept_primary_english',
    name: 'اللغة الإنجليزية (ابتدائي)',
    description: 'تخصص اللغة الإنجليزية والصوتيات التأسيسية بمسار المرحلة الابتدائية',
    courses: [
      'طرق تدريس اللغة الإنجليزية للمرحلة الابتدائية',
      'الصوتيات وبناء المفردات للأطفال',
      'تدريس مهارات الاستماع والتحدث المبكرة',
      'تقييم نواتج تعلم اللغة الإنجليزية',
    ],
    color: '#1D4ED8',
    icon: '🌐',
    trackId: 'track_primary',
    trackName: 'المسار الثاني — مسار المرحلة الابتدائية',
    active: true,
    sortOrder: 4,
  },
  {
    id: 'dept_prepsec_arabic_social',
    name: 'اللغة العربية والدراسات الاجتماعية (إعدادي وثانوي)',
    description: 'تخصص اللغة العربية والدراسات الاجتماعية بمسار المرحلة الإعدادية والثانوية',
    courses: [
      'طرق تدريس اللغة العربية للمرحلتين الإعدادية والثانوية',
      'طرق تدريس التاريخ والجغرافيا والدراسات',
      'النحو والبلاغة والنصوص التعليمية',
      'بناء اختبارات الفهم القرائي والتحليل التاريخي',
    ],
    color: '#9A3412',
    icon: '🖋️',
    trackId: 'track_prep_sec',
    trackName: 'المسار الثالث — مسار المرحلة الإعدادية والثانوية',
    active: true,
    sortOrder: 5,
  },
  {
    id: 'dept_prepsec_science',
    name: 'العلوم (إعدادي وثانوي)',
    description: 'تخصص العلوم والفيزياء والكيمياء والأحياء بمسار الإعدادية والثانوية',
    courses: [
      'طرق تدريس العلوم للمرحلتين الإعدادية والثانوية',
      'الاستقصاء العلمي وإدارة المختبرات',
      'تدريس المفاهيم العلمية المجردة',
      'القياس والتقويم في العلوم والتجارب',
    ],
    color: '#0D9488',
    icon: '⚗️',
    trackId: 'track_prep_sec',
    trackName: 'المسار الثالث — مسار المرحلة الإعدادية والثانوية',
    active: true,
    sortOrder: 6,
  },
  {
    id: 'dept_prepsec_math',
    name: 'الرياضيات (إعدادي وثانوي)',
    description: 'تخصص الرياضيات والجبر والهندسة والتفاضل بمسار الإعدادية والثانوية',
    courses: [
      'طرق تدريس الرياضيات للمرحلتين الإعدادية والثانوية',
      'البرهان الرياضي والتفكير المنطقي',
      'تدريس الجبر والهندسة والاحتمالات',
      'تقويم مهارات حل المشكلات الرياضية العليا',
    ],
    color: '#3730A3',
    icon: '📊',
    trackId: 'track_prep_sec',
    trackName: 'المسار الثالث — مسار المرحلة الإعدادية والثانوية',
    active: true,
    sortOrder: 7,
  },
  {
    id: 'dept_prepsec_english',
    name: 'اللغة الإنجليزية (إعدادي وثانوي)',
    description: 'تخصص اللغة الإنجليزية TEFL/TESOL بمسار المرحلة الإعدادية والثانوية',
    courses: [
      'طرق تدريس اللغة الإنجليزية (TEFL) للإعدادي والثانوي',
      'تدريس القراءة التحليلية والكتابة الأكاديمية',
      'استراتيجيات القواعد والترجمة التواصلية',
      'تصميم اختبارات الكفاءة اللغوية',
    ],
    color: '#1E40AF',
    icon: '📘',
    trackId: 'track_prep_sec',
    trackName: 'المسار الثالث — مسار المرحلة الإعدادية والثانوية',
    active: true,
    sortOrder: 8,
  },
];

export type DiplomaCourseType =
  | 'shared_core'
  | 'theoretical'
  | 'practical'
  | 'methodology'
  | 'specialization_core';

export type DiplomaContentApprovalStatus =
  | 'draft'
  | 'pending_review'
  | 'approved'
  | 'needs_revision'
  | 'rejected'
  | 'archived';

export interface DiplomaCourse {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  accentColor?: string;
  imageUrl?: string;
  courseType: DiplomaCourseType;
  isShared: boolean;
  trackIds: string[];
  departmentIds: string[];
  cohortIds: string[];
  adminUid?: string;
  adminName?: string;
  sortOrder: number;
  published: boolean;
  archived?: boolean;
  librarySections?: string[];
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_SHARED_DIPLOMA_COURSES: Array<
  Omit<DiplomaCourse, 'createdAt' | 'updatedAt'>
> = [
  {
    id: 'course_ed_psych',
    name: 'علم النفس التربوي',
    description: 'نظريات التعلم، الدافعية، الفروق الفردية، وتطبيقاتها داخل حجرة الدراسة.',
    icon: '🧠',
    courseType: 'shared_core',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 1,
    published: true,
    archived: false,
  },
  {
    id: 'course_social_psych',
    name: 'علم النفس الاجتماعي',
    description: 'التفاعل الصفي، ديناميكية الجماعة المدرسية، والقيادة التربوية.',
    icon: '🤝',
    courseType: 'shared_core',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 2,
    published: true,
    archived: false,
  },
  {
    id: 'course_general_psych',
    name: 'علم النفس السيكولوجي',
    description: 'الأسس السيكولوجية للسلوك الإنساني والعمليات العقلية والانتباه والذاكرة.',
    icon: '💡',
    courseType: 'shared_core',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 3,
    published: true,
    archived: false,
  },
  {
    id: 'course_foundations_ed',
    name: 'أصول التربية',
    description: 'الأسس الفلسفية والاجتماعية والتاريخية والثقافية للعملية التربوية.',
    icon: '🏛️',
    courseType: 'shared_core',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 4,
    published: true,
    archived: false,
  },
  {
    id: 'course_curriculum_methods',
    name: 'المناهج وطرق التدريس',
    description: 'مفهوم المنهج الحديث، عناصره، تنظيماته، ومعايير تطويره وتقويمه.',
    icon: '📚',
    courseType: 'shared_core',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 5,
    published: true,
    archived: false,
  },
  {
    id: 'course_general_teaching',
    name: 'طرق التدريس العامة',
    description: 'استراتيجيات التدريس الحديثة، التخطيط اليومي والفصلي، ومهارات العرض.',
    icon: '🎯',
    courseType: 'methodology',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 6,
    published: true,
    archived: false,
  },
  {
    id: 'course_ed_tech',
    name: 'تكنولوجيا التعليم',
    description: 'توظيف الوسائط المتعددة والمنصات الرقمية وتصميم المواد التعليمية.',
    icon: '💻',
    courseType: 'practical',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 7,
    published: true,
    archived: false,
  },
  {
    id: 'course_measurement_eval',
    name: 'القياس والتقويم',
    description: 'بناء الاختبارات التحصيلية، جدول المواصفات، ومعاملات الصدق والثبات.',
    icon: '📏',
    courseType: 'shared_core',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 8,
    published: true,
    archived: false,
  },
  {
    id: 'course_mental_health',
    name: 'الصحة النفسية',
    description: 'التوافق النفسي والمدرسي، الإرشاد التربوي، ومواجهة الضغوط والمشكلات السلوكية.',
    icon: '🌱',
    courseType: 'shared_core',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 9,
    published: true,
    archived: false,
  },
  {
    id: 'course_classroom_mgmt',
    name: 'الإدارة الصفية',
    description: 'تهيئة البيئة الصفية، حفظ النظام، وإدارة وقت الحصة بفاعلية.',
    icon: '🗂️',
    courseType: 'practical',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 10,
    published: true,
    archived: false,
  },
  {
    id: 'course_teaching_learning',
    name: 'التعليم والتعلم',
    description: 'التكامل بين عمليات التدريس وأنماط التعلم النشط والتعلم الذاتي.',
    icon: '🔄',
    courseType: 'shared_core',
    isShared: true,
    trackIds: ['track_primary', 'track_prep_sec'],
    departmentIds: [],
    cohortIds: [],
    sortOrder: 11,
    published: true,
    archived: false,
  },
];

export interface DiplomaUnit {
  id: string;
  courseId: string;
  title: string;
  description?: string;
  sortOrder: number;
  approvalStatus: DiplomaContentApprovalStatus;
  createdByUid?: string;
  createdByName?: string;
  approvedByUid?: string;
  approvedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaLessonAttachment {
  id: string;
  title: string;
  kind: 'pdf' | 'word' | 'image' | 'presentation' | 'link';
  url?: string;
  fileDataUrl?: string;
  fileName?: string;
  fileMime?: string;
}

export interface DiplomaLesson {
  id: string;
  courseId: string;
  unitId: string;
  title: string;
  sortOrder: number;
  approvalStatus: DiplomaContentApprovalStatus;
  explanation: string;
  summary?: string;
  activitiesText?: string;
  exercisesText?: string;
  videoLinks: string[];
  attachments: DiplomaLessonAttachment[];
  linkedTaskIds: string[];
  linkedExamIds: string[];
  createdByUid?: string;
  createdByName?: string;
  approvedByUid?: string;
  approvedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaFocusPoint {
  id: string;
  title: string;
  detail: string;
  examTrap?: string;
  importance: 'critical' | 'high' | 'medium';
  pinned?: boolean;
}

export interface DiplomaComparisonItem {
  conceptA: string;
  conceptB: string;
  difference: string;
}

export type DiplomaDocCategory =
  | 'pdf_memo'
  | 'revision'
  | 'lecture_notes'
  | 'book'
  | 'summary'
  | 'presentation'
  | 'drill'
  | 'past_paper'
  | 'question_bank_file';

export interface DiplomaSource {
  id: string;
  title: string;
  trackId?: string;
  departmentId?: string;
  departmentName?: string;
  courseId?: string;
  courseName: string;
  unitId?: string;
  lessonId?: string;
  bookName: string;
  folderSection?: string;
  lessonName?: string;
  docCategory?: DiplomaDocCategory;
  resourceLink?: string;
  fileDataUrl?: string;
  fileMime?: string;
  extractedText: string;
  fileName?: string;
  summary?: string;
  focusPoints: DiplomaFocusPoint[];
  preDiplomaEssentials?: string[];
  comparisons?: DiplomaComparisonItem[];
  citations?: Array<{ title: string; uri: string }>;
  approvalStatus?: DiplomaContentApprovalStatus;
  approvedForExams?: boolean;
  approvedByUid?: string;
  approvedByName?: string;
  examApprovedByUid?: string;
  examApprovedByName?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  rejectionReason?: string;
  revisionRequestedNote?: string;
  createdByUid?: string;
  createdByName?: string;
  versionNumber?: number;
  revisionHistory?: ContentRevisionEntry[];
  createdAt: string;
  updatedAt: string;
}

export type DiplomaQuestionType =
  | 'mcq'
  | 'true_false'
  | 'fill_blank'
  | 'short_answer'
  | 'essay'
  | 'matching'
  | 'ordering';

export interface DiplomaBankQuestion {
  id: string;
  trackId?: string;
  departmentId?: string;
  courseId?: string;
  courseName: string;
  unitId?: string;
  lessonId?: string;
  questionType: DiplomaQuestionType;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  correctAnswer?: string;
  acceptedAnswers?: string[];
  matchingPairs?: Array<{ left: string; right: string }>;
  orderingItems?: string[];
  rubric?: string;
  explanation?: string;
  focusTip?: string;
  difficulty: 'easy' | 'medium' | 'hard';
  marks: number;
  approvalStatus: DiplomaContentApprovalStatus;
  createdByUid: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaMcqQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string] | string[];
  correctIndex: number; // 0 = أ, 1 = ب, 2 = ج, 3 = د
  correctAnswer: string;
  explanation: string;
  focusTip: string;
  courseName?: string;
  bookName?: string;
  lessonName?: string;
  fromMistakeId?: string;
  questionType?: DiplomaQuestionType;
  acceptedAnswers?: string[];
  matchingPairs?: Array<{ left: string; right: string }>;
  orderingItems?: string[];
  rubric?: string;
  marks?: number;
}

export type DiplomaAnswerRevealPolicy = 'immediate' | 'after_close' | 'never';

export interface DiplomaExam {
  id: string;
  title: string;
  trackId?: string;
  departmentId?: string;
  departmentName?: string;
  courseId?: string;
  courseName: string;
  unitId?: string;
  lessonId?: string;
  bookName?: string;
  lessonName?: string;
  durationMinutes: number;
  questions: DiplomaMcqQuestion[];
  richQuestions?: DiplomaBankQuestion[];
  questionTypes?: DiplomaQuestionType[];
  sourceIds?: string[];
  includesMistakesCount: number;
  mode: 'standard' | 'mistakes_drill' | 'pre_diploma';
  examOrigin?: 'official' | 'student_self';
  examKind?: 'practice' | 'official';
  totalMarks?: number;
  passingScorePct?: number;
  answerRevealPolicy?: DiplomaAnswerRevealPolicy;
  isPrivate?: boolean;
  allowedCohortIds?: string[];
  publishedToDept?: boolean;
  startAt?: string;
  openAt?: string;
  closeAt?: string;
  maxAttempts?: number;
  allowPause?: boolean;
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  randomSubsetCount?: number;
  sourceFolderFilter?: string;
  isPastPaper?: boolean;
  examYear?: string;
  examTerm?: string;
  questionStyle?: 'mcq4' | 'true_false' | 'mixed';
  instructions?: string;
  createdByRole?: 'owner' | 'dept_admin' | 'track_admin' | 'course_admin' | 'member';
  createdByUid?: string;
  createdByName?: string;
  unlockRule?: LessonUnlockRule;
  linkedVideoId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaAttemptBreakdownItem {
  questionId: string;
  prompt: string;
  chosenIndex: number | null;
  correctIndex: number;
  chosenAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  explanation: string;
  focusTip: string;
  questionType?: DiplomaQuestionType;
  advisoryNote?: string;
  earnedMarks?: number;
  maxMarks?: number;
}

export interface DiplomaAttempt {
  id: string;
  examId: string;
  examTitle: string;
  departmentId?: string;
  departmentName?: string;
  courseId?: string;
  courseName: string;
  examOrigin?: 'official' | 'student_self';
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  scorePct: number;
  passed?: boolean;
  durationUsedSeconds: number;
  averageSecondsPerQuestion?: number;
  answers: Record<string, number>;
  subjectiveAnswers?: Record<string, string>;
  matchingAnswers?: Record<string, Record<string, string>>;
  orderingAnswers?: Record<string, string[]>;
  essayEvaluations?: Record<
    string,
    {
      suggestedScore: number;
      maxMarks: number;
      feedback: string;
      advisoryNote: string;
      approvedByAdmin?: boolean;
    }
  >;
  flaggedIds?: string[];
  tabSwitchCount?: number;
  speedBonusPoints?: number;
  wrongQuestionIds: string[];
  breakdown: DiplomaAttemptBreakdownItem[];
  ownerUid?: string;
  ownerName?: string;
  createdAt: string;
}

export interface DiplomaMistake {
  id: string;
  questionHash: string;
  departmentId?: string;
  departmentName?: string;
  courseName: string;
  bookName?: string;
  lessonName?: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  correctAnswer: string;
  lastChosenAnswer: string;
  explanation: string;
  focusTip: string;
  aiReinforcementNote?: string;
  wrongCount: number;
  consecutiveCorrect: number;
  status: 'active_reminder' | 'mastered';
  pinned?: boolean;
  ownerUid?: string;
  ownerName?: string;
  lastWrongAt: string;
  lastReviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type DiplomaMemberRole = 'member' | 'dept_admin' | 'track_admin' | 'course_admin';

export type DiplomaAdminAccessMode = 'scoped' | 'full_diploma_director';

export type DiplomaAdminPermission =
  | 'sources'
  | 'exams'
  | 'tasks'
  | 'notices'
  | 'qna'
  | 'practicum'
  | 'content_approval'
  | 'students_manage'
  | 'dept_reports'
  | 'curriculum_manage'
  | 'videos_whiteboard'
  | 'competitions_manage'
  | 'admins_manage';

export interface DiplomaMember {
  uid: string;
  displayName: string;
  email?: string;
  phone?: string;
  role: DiplomaMemberRole;
  adminAccessMode?: DiplomaAdminAccessMode;
  adminExpiresAt?: string;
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
  points?: number;
  studyStreakDays?: number;
  lastStreakDate?: string;
  earnedBadges?: string[];
  lastActiveAt?: string;
  universityName?: string;
  facultyName?: string;
  academicDepartment?: string;
  academicQualification?: string;
  selectedTeachingSubjects?: string[];
  active: boolean;
  inviteId: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaInvite {
  inviteId: string;
  displayName: string;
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
  usedCount?: number;
  expiresAt?: string;
  adminPermissions?: DiplomaAdminPermission[];
  notes?: string;
  active: boolean;
  used: boolean;
  claimedByUid?: string;
  claimedByName?: string;
  revokedAt?: string;
  revokedByUid?: string;
  createdAt: string;
}

export type DiplomaJoinRequestStatus =
  | 'new'
  | 'under_review'
  | 'needs_info'
  | 'approved'
  | 'code_issued'
  | 'activated'
  | 'rejected';

export interface DiplomaRegistrationStatusHistoryItem {
  status: DiplomaJoinRequestStatus;
  changedAt: string;
  changedByUid?: string;
  changedByName?: string;
  note?: string;
}

export interface DiplomaJoinRequest {
  id: string;
  uid?: string;
  applicantType?: 'student' | 'faculty_admin';
  academicTitle?: string;
  requestedRole?: DiplomaMemberRole;
  specialtyBio?: string;
  fullName: string;
  email?: string;
  phone: string;
  whatsappPhone?: string;
  diplomaFlag: boolean;
  trackId: string;
  trackName: string;
  departmentId: string;
  departmentName: string;
  cohortId?: string;
  cohortName?: string;
  universityCategory?: UniversityCategory;
  universityName?: string;
  facultyName?: string;
  diplomaGrantingCollege?: string;
  academicDepartment?: string;
  unknownDepartmentFlag?: boolean;
  academicQualification?: string;
  selectedTeachingSubjects?: string[];
  requestedCourseIds: string[];
  notes?: string;
  status: DiplomaJoinRequestStatus;
  statusHistory?: DiplomaRegistrationStatusHistoryItem[];
  adminNotes?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  issuedInviteCode?: string;
  activationExpiresAt?: string;
  revokedAt?: string;
  activatedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaPersonalLibraryItem {
  id: string;
  ownerUid: string;
  itemType: 'file_bookmark' | 'note' | 'self_exam_ref' | 'task_ref' | 'learning_log';
  title: string;
  courseId?: string;
  courseName?: string;
  sourceId?: string;
  lessonId?: string;
  examId?: string;
  taskId?: string;
  noteText?: string;
  resourceUrl?: string;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaChatMessage {
  id: string;
  departmentId?: string;
  departmentName?: string;
  senderUid: string;
  senderName: string;
  senderRole: 'owner' | 'dept_admin' | 'track_admin' | 'course_admin' | 'member';
  text: string;
  courseName?: string;
  attachmentType?: 'source' | 'exam';
  attachmentId?: string;
  attachmentTitle?: string;
  createdAt: string;
}

export type DiplomaTaskType = 'assignment' | 'sheet' | 'project' | 'reading';
export type DiplomaTaskScopeMode = 'shared' | 'specialization' | 'multi_dept';
export type DiplomaTaskSubmissionStatus =
  | 'not_started'
  | 'in_progress'
  | 'submitted'
  | 'received'
  | 'needs_revision'
  | 'approved_completed'
  | 'late'
  | 'reviewed';

export interface DiplomaTask {
  id: string;
  departmentId: string;
  departmentName?: string;
  scopeMode?: DiplomaTaskScopeMode;
  targetTrackIds?: string[];
  targetDepartmentIds?: string[];
  courseId?: string;
  courseName: string;
  unitId?: string;
  lessonId?: string;
  title: string;
  description?: string;
  taskType: DiplomaTaskType;
  dueDate?: string;
  maxScore?: number;
  allowLate?: boolean;
  allowResubmit?: boolean;
  workMode?: 'individual' | 'group';
  submissionMode?: 'file' | 'link' | 'text' | 'any';
  publishStatus?: 'draft' | 'published' | 'archived';
  attachmentUrl?: string;
  attachmentDataUrl?: string;
  attachmentFileName?: string;
  attachmentFileMime?: string;
  linkedSourceIds?: string[];
  linkedSourceTitles?: string[];
  createdByUid: string;
  createdByName?: string;
  versionNumber?: number;
  revisionHistory?: ContentRevisionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaTaskSubmission {
  uid: string;
  taskId: string;
  departmentId: string;
  displayName: string;
  status: DiplomaTaskSubmissionStatus;
  note?: string;
  link?: string;
  score?: number;
  maxScore?: number;
  adminFeedback?: string;
  revisionNotes?: string;
  receivedByUid?: string;
  receivedByName?: string;
  receivedAt?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  resubmittedCount?: number;
  attachmentDataUrl?: string;
  attachmentFileName?: string;
  submittedAt: string;
  updatedAt: string;
}

export type DiplomaNoticeType = 'urgent_alert' | 'exam_schedule' | 'lecture' | 'section' | 'general';

export interface DiplomaNotice {
  id: string;
  departmentId: string;
  departmentName?: string;
  courseName?: string;
  title: string;
  body: string;
  noticeType: DiplomaNoticeType;
  eventDate?: string;
  eventTime?: string;
  endTime?: string;
  dayOfWeek?: string;
  instructorName?: string;
  location?: string;
  pinned: boolean;
  createdByUid: string;
  createdByName?: string;
  createdByRole: 'owner' | 'dept_admin' | 'track_admin' | 'course_admin';
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaNoticeAck {
  uid: string;
  noticeId: string;
  departmentId: string;
  displayName: string;
  ackedAt: string;
}

export interface DiplomaStudyPlanItem {
  id: string;
  dayLabel: string;
  courseName: string;
  topic: string;
  minutes: number;
  done: boolean;
}

export interface DiplomaStudyProgress {
  uid: string;
  departmentId?: string;
  completedSourceIds: string[];
  needsReviewSourceIds: string[];
  sourceBookmarks: Record<string, string>;
  examDateTarget?: string;
  dailyMinutesTarget?: number;
  studyPlanItems?: DiplomaStudyPlanItem[];
  updatedAt: string;
}

export interface DiplomaQnaQuestion {
  id: string;
  departmentId: string;
  departmentName?: string;
  courseName: string;
  title: string;
  body: string;
  authorUid: string;
  authorName: string;
  authorRole: 'owner' | 'dept_admin' | 'track_admin' | 'course_admin' | 'member';
  status: 'open' | 'answered';
  bestReplyId?: string;
  repliesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaQnaReply {
  id: string;
  questionId: string;
  departmentId: string;
  authorUid: string;
  authorName: string;
  authorRole: 'owner' | 'dept_admin' | 'track_admin' | 'course_admin' | 'member';
  body: string;
  isBest: boolean;
  createdAt: string;
}

export interface DiplomaLessonPlan {
  id: string;
  ownerUid: string;
  ownerName?: string;
  departmentId?: string;
  departmentName?: string;
  courseName?: string;
  subject: string;
  gradeLevel: string;
  lessonTitle: string;
  durationMinutes: number;
  cognitiveObjectives: string[];
  skillObjectives: string[];
  affectiveObjectives: string[];
  warmUp: string;
  teachingStrategies: string[];
  teachingAids: string[];
  mainContentSteps: string;
  evaluationQuestions: string;
  homework: string;
  sharedWithDept?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaStudyGroup {
  id: string;
  name: string;
  description?: string;
  trackId?: string;
  departmentId?: string;
  courseId?: string;
  courseName?: string;
  creatorUid: string;
  creatorName: string;
  memberUids: string[];
  memberNames: string[];
  maxMembers: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaContentReport {
  id: string;
  targetType: 'chat' | 'qna' | 'reply' | 'study_group' | 'source';
  targetId: string;
  departmentId?: string;
  courseId?: string;
  reason: string;
  details?: string;
  reporterUid: string;
  reporterName: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  resolvedByUid?: string;
  resolvedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export type DiplomaNotificationKind =
  | 'join_request'
  | 'task_new'
  | 'task_receipt'
  | 'task_revision'
  | 'task_approved'
  | 'exam_published'
  | 'notice_urgent'
  | 'qna_reply'
  | 'content_approval'
  | 'competition_alert'
  | 'points_awarded'
  | 'general';

export interface DiplomaNotification {
  id: string;
  recipientUid?: string;
  departmentId?: string;
  courseId?: string;
  trackId?: string;
  kind: DiplomaNotificationKind;
  title: string;
  body: string;
  readByUids: string[];
  linkTab?: string;
  linkEntityId?: string;
  createdAt: string;
}

export interface DiplomaActivityLog {
  id: string;
  departmentId?: string;
  departmentName?: string;
  actorUid: string;
  actorName: string;
  actorRole: 'owner' | 'dept_admin' | 'track_admin' | 'course_admin' | 'member';
  action: string;
  targetType: string;
  targetId?: string;
  targetTitle: string;
  beforeSummary?: string;
  afterSummary?: string;
  createdAt: string;
}

export interface CurriculumIngestionChoiceCandidate {
  label: string;
  stage: string;
  grade: string;
  system: string;
  subject: string;
  unit?: string;
  lesson?: string;
}

export interface CurriculumIngestionClassification {
  stage: string;
  grade: string;
  system: string;
  subject: string;
  contentType: string;
  folder: string;
  recommendedPosterMode?: 'infographic_split' | 'final_revision' | 'exam_sheet' | 'lesson_cards' | 'cover';
  summaryKindLabel?: string;
  reasoning: string;
  confidence?: 'high' | 'medium' | 'low';
  needsClarification?: boolean;
  clarificationQuestion?: string;
  candidateChoices?: CurriculumIngestionChoiceCandidate[];
}

export interface CurriculumIngestionLessonDraft {
  id: string;
  title: string;
  unit: string;
  lesson: string;
  lessonOrder: number;
  summary: string;
  keyConcepts: string[];
  extractedText: string;
  suggestedQuestionPrompts?: string[];
  selected?: boolean;
}

export interface CurriculumIngestionResult {
  assistantReply: string;
  classification: CurriculumIngestionClassification;
  lessons: CurriculumIngestionLessonDraft[];
  followUpSuggestions: string[];
}

export type DiplomaCompetitionType = 'live_arena' | 'duel_1v1' | 'weekly_challenge';

export interface DiplomaCompetitionEntry {
  uid: string;
  displayName: string;
  departmentId?: string;
  departmentName?: string;
  scorePct: number;
  correctCount: number;
  totalQuestions: number;
  durationSeconds: number;
  completedAt: string;
}

export interface DiplomaCompetition {
  id: string;
  title: string;
  description?: string;
  competitionType: DiplomaCompetitionType;
  trackId?: string;
  departmentId?: string;
  departmentName?: string;
  courseId?: string;
  courseName: string;
  sourceIds?: string[];
  challengerUid: string;
  challengerName: string;
  opponentUid?: string;
  opponentName?: string;
  questions: DiplomaMcqQuestion[];
  durationSeconds: number;
  startsAt?: string;
  endsAt?: string;
  status: 'open' | 'active' | 'completed';
  entries: DiplomaCompetitionEntry[];
  winnerUid?: string;
  winnerName?: string;
  rewardPoints: number;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaPointLog {
  id: string;
  targetUid: string;
  targetName: string;
  departmentId?: string;
  deltaPoints: number;
  reason: string;
  sourceType: 'admin_manual' | 'exam' | 'competition' | 'streak' | 'reward_redeem' | 'qna' | 'task';
  actorUid: string;
  actorName: string;
  createdAt: string;
}

export interface DiplomaRewardItem {
  id: string;
  title: string;
  description?: string;
  pointsCost: number;
  departmentId?: string;
  category: 'certificate' | 'booklet' | 'privilege' | 'gift';
  stock: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaRewardRedemption {
  id: string;
  itemId: string;
  itemTitle: string;
  pointsCost: number;
  uid: string;
  displayName: string;
  departmentId?: string;
  status: 'pending' | 'delivered' | 'rejected';
  adminNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface DiplomaCustomBlock {
  id: string;
  title: string;
  body: string;
  blockType: 'announcement' | 'poll' | 'event' | 'custom_card';
  scopeMode: 'all' | 'track' | 'department';
  trackId?: string;
  departmentId?: string;
  options?: string[];
  votes?: Record<string, string>;
  ctaLabel?: string;
  ctaTab?: string;
  pinned?: boolean;
  active: boolean;
  createdByUid: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface DiplomaPointsConfig {
  id: string;
  officialExamPass: number;
  excellenceBonus90: number;
  selfExamDone: number;
  taskSubmitted: number;
  taskApproved: number;
  qnaQuestion: number;
  qnaReply: number;
  qnaBestReply: number;
  competitionWin: number;
  dailyStreakBonus: number;
  updatedAt: string;
  updatedByUid?: string;
}

export type PlatformFeatureKey =
  | 'library'
  | 'poster_studio'
  | 'video_lessons'
  | 'whiteboard'
  | 'exams'
  | 'tasks'
  | 'attendance'
  | 'payments'
  | 'competitions'
  | 'rewards'
  | 'announcements'
  | 'community'
  | 'ai_tools'
  | 'reports';

export interface PlatformFeatureMeta {
  key: PlatformFeatureKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const PLATFORM_FEATURE_CATALOG: PlatformFeatureMeta[] = [
  { key: 'library', label: 'المكتبة التعليمية والمصادر', shortLabel: 'المكتبة', description: 'الكتب والمذكرات والملفات المصنفة حسب المادة والدرس' },
  { key: 'poster_studio', label: 'استوديو البوسترات والانفوجرافيك المصوّر', shortLabel: 'البوسترات المصوّرة', description: 'تحويل الملخصات والامتحانات لبوسترات مصوّرة ونشرها للطلاب والدبلومة للعرض والتنزيل' },
  { key: 'video_lessons', label: 'استوديو حصص الفيديو المحمية', shortLabel: 'حصص الفيديو', description: 'شروحات الفيديو بالعلامة المائية وتتبع نسبة المشاهدة والمسار المشروط' },
  { key: 'whiteboard', label: 'السبورة الذكية التفاعلية والبث المباشر', shortLabel: 'السبورة الذكية', description: 'السبورة متعددة الصفحات والرسم المباشر وحفظ ملفات الشرح للطلاب' },
  { key: 'exams', label: 'الامتحانات وبنك الأسئلة', shortLabel: 'الامتحانات', description: 'إنشاء الامتحانات، البابل شيت، وبنك الأسئلة المصنف' },
  { key: 'tasks', label: 'الواجبات والتكليفات', shortLabel: 'التكليفات', description: 'التكليفات والواجبات المصورة ومتابعة التسليمات' },
  { key: 'attendance', label: 'الحضور والغياب والجدول', shortLabel: 'الحضور والجدول', description: 'تسجيل الحضور والغياب الأسبوعي وطلبات التعويض' },
  { key: 'payments', label: 'المدفوعات والمصاريف', shortLabel: 'المدفوعات', description: 'سجلات السداد الشهرية وتوزيع المذكرات والتحويلات الإلكترونية' },
  { key: 'competitions', label: 'المسابقات ولوحة الأوائل', shortLabel: 'المسابقات', description: 'المسابقات المباشرة والبطولات وترتيب أوائل القسم' },
  { key: 'rewards', label: 'النقاط ومتجر المكافآت والشهادات', shortLabel: 'المكافآت', description: 'نقاط التميز، متجر الاستبدال، وإصدار الشهادات' },
  { key: 'announcements', label: 'الإعلانات وإشعارات الواتساب', shortLabel: 'الإعلانات والواتساب', description: 'التنبيهات الفورية وقوالب رسائل الواتساب المباشرة' },
  { key: 'community', label: 'المناقشات ومجموعات المذاكرة', shortLabel: 'المجتمع والشات', description: 'بنك الأسئلة المتبادل والمناقشات ومجموعات المذاكرة' },
  { key: 'ai_tools', label: 'توليد الأسئلة والذكاء الاصطناعي', shortLabel: 'الذكاء الاصطناعي', description: 'توليد الامتحانات والملخصات وتحليل الأخطاء من الملفات' },
  { key: 'reports', label: 'التقارير والتحليلات الشاملة', shortLabel: 'التقارير', description: 'إحصاءات النجاح والحضور وتصدير كشوف المتابعة' },
];

export interface PlatformDivision {
  id: string;
  name: string;
  description?: string;
  templateMode: 'center' | 'academy';
  stageFilter?: string;
  gradeFilter?: string;
  subjectFilter?: string;
  color: string;
  icon: string;
  joinCode: string;
  showOnExternalHome?: boolean;
  active: boolean;
  archived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CollegeCategory = 'azhar' | 'egyptian_gov' | 'private_national' | 'diploma';

export interface PlatformCollege {
  id: string;
  name: string;
  universityName: string;
  category: CollegeCategory;
  campusBranch?: string;
  description?: string;
  linkedTrackId?: string;
  linkedDepartmentId?: string;
  subjects?: string[];
  color: string;
  icon: string;
  joinCode: string;
  showOnExternalHome: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VerifiedCertificate {
  certCode: string;
  studentName: string;
  category: 'center' | 'diploma';
  title: string;
  departmentOrGrade: string;
  scoreSummary?: string;
  issuedDate: string;
  issuedBy: string;
  createdAt: string;
}

export const AL_AZHAR_CAMPUSES: string[] = [
  'جامعة الأزهر — فرع القاهرة (مدينة نصر والدراسة)',
  'جامعة الأزهر — فرع الوجه البحري (طنطا والمنصورة والزقازيق وتفهنا الأشراف)',
  'جامعة الأزهر — فرع الصعيد (أسيوط وسوهاج وقنا وأسوان)',
  'جامعة الأزهر — كليات البنات الإسلامية (القاهرة والأقاليم)',
];

export const DEFAULT_DAMANHOUR_DIPLOMA_COLLEGES: string[] = [
  'كلية التربية — جامعة دمنهور (بنين وبنات)',
  'كلية التربية جامعة الأزهر — دمنهور / تفهنا (بنين)',
  'كلية الدراسات الإنسانية / التربية — دمنهور (بنات)',
];

export const DEFAULT_DIPLOMA_ACADEMIC_TITLES: string[] = [
  'أستاذ دكتور بالكلية',
  'أستاذ مساعد بالكلية',
  'مدرس / دكتور جامعي',
  'مدرس مساعد بالكلية',
  'معيد بالكلية',
  'مشرف / أدمن إداري للدبلومة التربوية',
];

export const AL_AZHAR_FACULTIES: string[] = [
  'كلية التربية بنين (جامعة الأزهر)',
  'كلية التربية بنات (جامعة الأزهر)',
  'كلية الدراسات الإنسانية بنات (جامعة الأزهر)',
  'كلية الدراسات الإسلامية والعربية بنين (جامعة الأزهر)',
  'كلية الدراسات الإسلامية والعربية بنات (جامعة الأزهر)',
  'كلية اللغة العربية (جامعة الأزهر)',
  'كلية أصول الدين (جامعة الأزهر)',
  'كلية أصول الدين والدعوة (جامعة الأزهر)',
  'كلية الشريعة والقانون بنين (جامعة الأزهر)',
  'كلية الشريعة والقانون بنات (جامعة الأزهر)',
  'كلية الدعوة الإسلامية (جامعة الأزهر)',
  'كلية القرآن الكريم للقراءات وعلومها (جامعة الأزهر)',
  'كلية اللغات والترجمة بنين (جامعة الأزهر)',
  'كلية البنات الأزهرية (جامعة الأزهر)',
  'كلية البنات الإسلامية (جامعة الأزهر)',
  'كلية الإعلام بنين وبنات (جامعة الأزهر)',
  'كلية التجارة بنين (جامعة الأزهر)',
  'كلية التجارة بنات (جامعة الأزهر)',
  'كلية العلوم بنين (جامعة الأزهر)',
  'كلية العلوم بنات (جامعة الأزهر)',
  'كلية الهندسة بنين (جامعة الأزهر)',
  'كلية الهندسة بنات (جامعة الأزهر)',
  'كلية الهندسة الزراعية بنين (جامعة الأزهر)',
  'كلية الزراعة بنين وبنات (جامعة الأزهر)',
  'كلية الحاسبات والذكاء الاصطناعي (جامعة الأزهر)',
  'كلية الطب البشري بنين وبنات (جامعة الأزهر)',
  'كلية طب الأسنان بنين وبنات (جامعة الأزهر)',
  'كلية الصيدلة بنين وبنات (جامعة الأزهر)',
  'كلية التمريض بنات (جامعة الأزهر)',
  'كلية الاقتصاد المنزلي (جامعة الأزهر)',
  'كلية العلوم الإسلامية للوافدين (جامعة الأزهر)',
  'كلية العلوم الصحية والتطبيقية / التحاليل (جامعة الأزهر)',
  'معهد التمريض / إعداد الدعاة (جامعة الأزهر)',
];

export const GENERAL_EGYPTIAN_FACULTIES: string[] = [
  'كلية التربية',
  'كلية التربية (التعليم الأساسي / الابتدائي)',
  'كلية التربية النوعية',
  'كلية التربية للطفولة المبكرة',
  'كلية التربية الرياضية (علوم الرياضة)',
  'كلية الدراسات العليا للتربية',
  'كلية علوم ذوي الإعاقة والتأهيل',
  'كلية الآداب',
  'كلية دار العلوم',
  'كلية الألسن',
  'كلية اللغات والترجمة',
  'كلية الحقوق',
  'كلية التجارة',
  'كلية إدارة الأعمال ونظم المعلومات',
  'كلية الاقتصاد والعلوم السياسية',
  'كلية العلوم',
  'كلية الخدمة الاجتماعية',
  'كلية الإعلام',
  'كلية الآثار',
  'كلية السياحة والفنادق',
  'كلية الفنون الجميلة',
  'كلية الفنون التطبيقية',
  'كلية التربية الموسيقية / الفنية',
  'كلية الاقتصاد المنزلي',
  'كلية الحاسبات والمعلومات',
  'كلية الذكاء الاصطناعي',
  'كلية الهندسة',
  'كلية التخطيط الإقليمي والعمراني',
  'كلية هندسة البترول والتعدين',
  'كلية التكنولوجيا والتعليم الصناعي',
  'الكلية التكنولوجية / الجامعة التكنولوجية',
  'كلية الزراعة',
  'كلية الطب البيطري',
  'كلية الثروة السمكية والمصايد',
  'كلية الطب البشري',
  'كلية طب الأسنان',
  'كلية الصيدلة',
  'كلية العلاج الطبيعي',
  'كلية التمريض',
  'كلية تكنولوجيا العلوم الصحية التطبيقية',
  'المعهد العالي للخدمة الاجتماعية',
  'المعهد العالي للحاسب الآلي ونظم المعلومات',
  'المعهد العالي للدراسات التعاونية / الإدارية / النوعية',
  'معهد عالٍ للهندسة والتكنولوجيا',
  'أكاديمية السادات / الأكاديمية العربية / معهد عالٍ خاص',
  'دراسة حرة / تأهيل عام (خارج الكليات والجامعات)',
];

export const DEFAULT_EGYPTIAN_FACULTIES: string[] = [
  ...GENERAL_EGYPTIAN_FACULTIES,
  ...AL_AZHAR_FACULTIES,
];

export const DEFAULT_EGYPTIAN_UNIVERSITIES: string[] = [
  'جامعة الأزهر (القاهرة والأقاليم — بنين وبنات)',
  'جامعة القاهرة',
  'جامعة عين شمس',
  'جامعة الإسكندرية',
  'جامعة حلوان',
  'جامعة المنصورة',
  'جامعة الزقازيق',
  'جامعة طنطا',
  'جامعة أسيوط',
  'جامعة المنيا',
  'جامعة بنها',
  'جامعة المنوفية',
  'جامعة الفيوم',
  'جامعة بني سويف',
  'جامعة قناة السويس',
  'جامعة سوهاج',
  'جامعة جنوب الوادي',
  'جامعة كفر الشيخ',
  'جامعة دمياط',
  'جامعة بورسعيد',
  'جامعة السويس',
  'جامعة أسوان',
  'جامعة دمنهور',
  'جامعة مدينة السادات',
  'جامعة الوادي الجديد',
  'جامعة الأقصر',
  'جامعة العريش',
  'جامعة مطروح',
  'جامعة الجلالة الأهلية',
  'جامعة العلمين الدولية الأهلية',
  'جامعة الملك سلمان الدولية',
  'جامعة المنصورة الجديدة الأهلية',
  'الجامعة المصرية للتعلم الإلكتروني الأهلية',
  'جامعة النيل الأهلية',
  'جامعة 6 أكتوبر',
  'جامعة مصر للعلوم والتكنولوجيا',
  'الجامعات التكنولوجية المصرية',
  'معهد عالٍ / أكاديمية خاصة / دراسة مهنية',
  'خارج الجامعة / دراسة حرة / بدون انتساب جامعي',
];

export function isFeatureEnabledForSection(
  settings: Pick<PlatformSettings, 'sectionDisabledFeatures'> | null | undefined,
  sectionKey: string,
  feature: PlatformFeatureKey
): boolean {
  if (!settings?.sectionDisabledFeatures) return true;
  const disabledList = settings.sectionDisabledFeatures[sectionKey];
  if (!Array.isArray(disabledList) || disabledList.length === 0) return true;
  return !disabledList.includes(feature);
}

export function isDiplomaFeatureEnabled(
  settings: Pick<PlatformSettings, 'sectionDisabledFeatures'> | null | undefined,
  departmentId: string | undefined,
  feature: PlatformFeatureKey
): boolean {
  if (!isFeatureEnabledForSection(settings, 'diploma_global', feature)) return false;
  if (departmentId && !isFeatureEnabledForSection(settings, `diploma_dept:${departmentId}`, feature)) {
    return false;
  }
  return true;
}

export function getEnabledFeaturesCount(
  settings: Pick<PlatformSettings, 'sectionDisabledFeatures'> | null | undefined,
  sectionKey: string
): number {
  return PLATFORM_FEATURE_CATALOG.filter((f) =>
    isFeatureEnabledForSection(settings, sectionKey, f.key)
  ).length;
}

// ---------- Enterprise Governance: Content Versioning, Cloud Recycle Bin, Sessions, Security Alerts & Auto-Backup ----------

export interface ContentRevisionEntry {
  versionNumber: number;
  editedAt: string;
  editorUid: string;
  editorName: string;
  summary: string;
  snapshotJson: string;
}

export type DeletedRecordEntityType =
  | 'student'
  | 'group'
  | 'exam'
  | 'library_item'
  | 'libraryItem'
  | 'curriculum_entry'
  | 'curriculum_notebook'
  | 'generated_product'
  | 'poster_deck'
  | 'announcement'
  | 'diploma_member'
  | 'diploma_source'
  | 'diploma_task';

export interface DeletedRecordEntry {
  id: string;
  entityType: DeletedRecordEntityType;
  entityId: string;
  title: string;
  subtitle?: string;
  sourceCollection: string;
  payloadJson: string;
  deletedByUid: string;
  deletedByName: string;
  deletedAt: string;
  expiresAt?: string;
  restoredAt?: string;
  isCascadeBundle?: boolean;
  linkedRecordsCount?: number;
}

export interface UserSessionRecord {
  sessionId: string;
  uid: string;
  displayName: string;
  email?: string;
  roleLabel: string;
  deviceLabel: string;
  browserName: string;
  platformName: string;
  createdAt: string;
  lastActiveAt: string;
  revokedAt?: string;
  revokedByUid?: string;
}

export type SecurityAlertCategory =
  | 'role_change'
  | 'permission_change'
  | 'bulk_delete'
  | 'student_merge'
  | 'session_revoked'
  | 'backup_failed';

export type SecurityAlertSeverity = 'critical' | 'high' | 'medium' | 'info';

export interface SecurityAlertEntry {
  id: string;
  severity: SecurityAlertSeverity;
  category: SecurityAlertCategory;
  title: string;
  details: string;
  actorUid: string;
  actorName: string;
  targetId?: string;
  acknowledged: boolean;
  acknowledgedAt?: string;
  acknowledgedByUid?: string;
  createdAt: string;
}

export interface BackupSnapshotMeta {
  id: string;
  scope: string;
  trigger: 'auto' | 'manual';
  recordCount: number;
  sizeBytes: number;
  checksum: string;
  integrityStatus: 'verified' | 'failed';
  errorNote?: string;
  createdByUid: string;
  createdAt: string;
  warnings?: string[];
}

// ---------- Educational Diploma Graduate Registration Catalog, Eligibility Rules & WhatsApp Dispatch ----------

export type UniversityCategory = 'azhar' | 'public' | 'national' | 'private';

export const UNIVERSITY_CATEGORY_LABELS: Record<UniversityCategory, string> = {
  azhar: 'جامعة الأزهر',
  public: 'الجامعات الحكومية المصرية',
  national: 'الجامعات الأهلية المصرية',
  private: 'الجامعات الخاصة والمعاهد',
};

export interface DiplomaFacultyEntry {
  name: string;
  departments: string[];
}

export interface DiplomaUniversityItem {
  id: string;
  name: string;
  category: UniversityCategory;
  faculties: DiplomaFacultyEntry[];
  active: boolean;
}

export interface DiplomaEligibilityRule {
  id: string;
  title: string;
  trackId: string;
  facultyKeywords: string[];
  departmentKeywords: string[];
  qualificationKeywords?: string[];
  allowedSubjects: string[];
  minSubjects: number;
  maxSubjects: number;
  allowMultiple: boolean;
  active: boolean;
  notes?: string;
}

export interface DiplomaEligibilityConfig {
  teachingSubjectsCatalog: string[];
  academicQualifications: string[];
  trackPrimarySubjects: string[];
  trackPrimaryMinSubjects: number;
  trackPrimaryMaxSubjects: number;
  rules: DiplomaEligibilityRule[];
  updatedAt: string;
}

export interface WhatsappTemplateItem {
  id: string;
  key: 'activation_code' | 'needs_info' | 'exam_alert' | 'custom';
  title: string;
  body: string;
}

export interface WhatsappDispatchLog {
  id: string;
  recipientPhone: string;
  recipientName?: string;
  relatedRequestId?: string;
  deliveryMode: 'cloud_api' | 'wa_me_fallback';
  status: 'sent' | 'opened_link' | 'failed';
  messagePreview: string;
  providerMessageId?: string;
  errorMessage?: string;
  sentByUid: string;
  sentByName?: string;
  createdAt: string;
}

export const DEFAULT_DIPLOMA_TEACHING_SUBJECTS: string[] = [
  'اللغة العربية',
  'الدراسات الاجتماعية',
  'التاريخ',
  'الجغرافيا',
  'الاجتماع',
  'علم النفس',
  'الفلسفة والمنطق',
  'اللغة الإنجليزية',
  'اللغة الفرنسية',
  'الرياضيات',
  'العلوم',
  'الفيزياء',
  'الكيمياء',
  'الأحياء',
  'التربية الدينية والشرعية',
  'تكنولوجيا المعلومات والحاسب الآلي',
];

export const DEFAULT_DIPLOMA_QUALIFICATIONS: string[] = [
  'دبلوم عام في التربية',
  'ليسانس تربوي',
  'بكالوريوس تربوي',
  'ليسانس',
  'بكالوريوس',
  'دبلوم مهني / خاص في التربية',
  'تمهيدي ماجستير / دراسات عليا',
  'مؤهل عالٍ آخر',
];

export const DEFAULT_FACULTY_DEPARTMENTS_BY_KEYWORD: Array<{
  facultyMatch: string;
  departments: string[];
}> = [
  {
    facultyMatch: 'اللغة العربية',
    departments: ['اللغة العربية وآدابها', 'الشعبة العامة للغة العربية', 'التاريخ والحضارة'],
  },
  {
    facultyMatch: 'الدراسات الإسلامية',
    departments: ['الدراسات الإسلامية والعربية', 'أصول الدين', 'الشريعة الإسلامية', 'اللغة العربية'],
  },
  {
    facultyMatch: 'الآداب',
    departments: [
      'اللغة العربية وآدابها',
      'التاريخ',
      'الجغرافيا ونظم المعلومات الجغرافية',
      'علم الاجتماع',
      'علم النفس',
      'الفلسفة',
      'اللغة الإنجليزية وآدابها',
      'اللغة الفرنسية وآدابها',
      'الدراسات الإسلامية',
    ],
  },
  {
    facultyMatch: 'دار العلوم',
    departments: ['اللغة العربية والعلوم الإسلامية', 'النحو والصرف والعروض', 'الأدب والدراسات النقدية'],
  },
  {
    facultyMatch: 'الألسن',
    departments: ['اللغة الإنجليزية', 'اللغة الفرنسية', 'اللغة العربية لغير الناطقين', 'اللغات الأوروبية والشرقية'],
  },
  {
    facultyMatch: 'التربية النوعية',
    departments: ['تكنولوجيا التعليم', 'الإعلام التربوي', 'التربية الفنية', 'التربية الموسيقية', 'الاقتصاد المنزلي'],
  },
  {
    facultyMatch: 'العلوم',
    departments: ['الرياضيات', 'الفيزياء', 'الكيمياء', 'النبات والميكروبيولوجي', 'علم الحيوان / الأحياء', 'الجيولوجيا'],
  },
  {
    facultyMatch: 'التجارة',
    departments: ['المحاسبة والمراجعة', 'إدارة الأعمال', 'الاقتصاد', 'نظم معلومات الأعمال', 'الإحصاء والتأمين'],
  },
  {
    facultyMatch: 'الحقوق',
    departments: ['الشريعة والقانون العام والخاص', 'القانون المدني والتجاري', 'القانون الجنائي والدولي'],
  },
  {
    facultyMatch: 'الشريعة',
    departments: ['الشريعة الإسلامية', 'الشريعة والقانون', 'الفقه وأصوله'],
  },
  {
    facultyMatch: 'أصول الدين',
    departments: ['العقيدة والفلسفة', 'التفسير وعلوم القرآن', 'الحديث وعلومه', 'الدعوة والثقافة الإسلامية'],
  },
  {
    facultyMatch: 'الدراسات الإنسانية',
    departments: ['اللغة العربية', 'التاريخ', 'الجغرافيا', 'علم الاجتماع', 'علم النفس', 'الفلسفة', 'التربية', 'اللغة الإنجليزية'],
  },
  {
    facultyMatch: 'الحاسبات',
    departments: ['علوم الحاسب', 'نظم المعلومات', 'تكنولوجيا المعلومات', 'الذكاء الاصطناعي', 'هندسة البرمجيات'],
  },
  {
    facultyMatch: 'الذكاء الاصطناعي',
    departments: ['الذكاء الاصطناعي وعلوم البيانات', 'الروبوتات والآلات الذكية', 'الأمن السيبراني'],
  },
  {
    facultyMatch: 'الهندسة',
    departments: ['الهندسة المدنية', 'الهندسة المعمارية', 'الهندسة الكهربائية', 'الهندسة الميكانيكية', 'هندسة الحاسبات والاتصالات'],
  },
  {
    facultyMatch: 'الزراعة',
    departments: ['الإنتاج النباتي والحيواني', 'علوم الأغذية', 'الاقتصاد الزراعي', 'الهندسة الزراعية'],
  },
  {
    facultyMatch: 'الإعلام',
    departments: ['الصحافة والنشر', 'الإذاعة والتلفزيون', 'العلاقات العامة والإعلان', 'الإعلام الرقمي'],
  },
  {
    facultyMatch: 'الآثار',
    departments: ['الآثار المصرية القديمة', 'الآثار الإسلامية', 'ترميم الآثار', 'الإرشاد السياحي'],
  },
  {
    facultyMatch: 'الخدمة الاجتماعية',
    departments: ['الخدمة الاجتماعية', 'الاجتماع وعلم النفس التطبيقي'],
  },
  {
    facultyMatch: 'التربية الرياضية',
    departments: ['مناهج وطرق تدريس التربية الرياضية', 'التدريب الرياضي', 'الإدارة الرياضية'],
  },
  {
    facultyMatch: 'التربية',
    departments: [
      'التعليم الابتدائي / معلم فصل',
      'اللغة العربية',
      'الدراسات الاجتماعية',
      'التاريخ',
      'الجغرافيا',
      'اللغة الإنجليزية',
      'الرياضيات',
      'العلوم (فيزياء / كيمياء / أحياء)',
      'علم النفس التربوي',
      'تكنولوجيا التعليم',
    ],
  },
];

export const DEFAULT_DIPLOMA_UNIVERSITIES: DiplomaUniversityItem[] = [
  {
    id: 'uni_azhar',
    name: 'جامعة الأزهر (القاهرة والأقاليم — بنين وبنات)',
    category: 'azhar',
    active: true,
    faculties: [
      { name: 'كلية التربية بنين (جامعة الأزهر)', departments: ['اللغة العربية', 'الدراسات الإسلامية', 'التاريخ', 'الجغرافيا', 'الرياضيات', 'العلوم', 'معلم فصل'] },
      { name: 'كلية التربية بنات (جامعة الأزهر)', departments: ['اللغة العربية', 'الدراسات الإسلامية', 'التاريخ', 'الجغرافيا', 'الرياضيات', 'العلوم', 'الطفولة المبكرة'] },
      { name: 'كلية الدراسات الإنسانية بنات (جامعة الأزهر)', departments: ['اللغة العربية', 'التاريخ', 'الجغرافيا', 'علم الاجتماع', 'علم النفس', 'الفلسفة', 'اللغة الإنجليزية'] },
      { name: 'كلية الدراسات الإسلامية والعربية بنين (جامعة الأزهر)', departments: ['الدراسات الإسلامية والعربية', 'الشريعة', 'أصول الدين', 'اللغة العربية'] },
      { name: 'كلية الدراسات الإسلامية والعربية بنات (جامعة الأزهر)', departments: ['الدراسات الإسلامية والعربية', 'الشريعة', 'أصول الدين', 'اللغة العربية'] },
      { name: 'كلية اللغة العربية (جامعة الأزهر)', departments: ['اللغة العربية وآدابها', 'التاريخ والحضارة', 'الصحافة والإعلام'] },
      { name: 'كلية أصول الدين والدعوة (جامعة الأزهر)', departments: ['العقيدة والفلسفة', 'التفسير وعلوم القرآن', 'الحديث وعلومه', 'الدعوة والثقافة الإسلامية'] },
      { name: 'كلية الشريعة والقانون بنين (جامعة الأزهر)', departments: ['الشريعة الإسلامية', 'الشريعة والقانون'] },
      { name: 'كلية الشريعة والقانون بنات (جامعة الأزهر)', departments: ['الشريعة الإسلامية', 'الشريعة والقانون'] },
      { name: 'كلية القرآن الكريم للقراءات وعلومها (جامعة الأزهر)', departments: ['القراءات وعلوم القرآن', 'التفسير وعلوم القرآن'] },
      { name: 'كلية اللغات والترجمة بنين (جامعة الأزهر)', departments: ['اللغة الإنجليزية والترجمة', 'اللغة الفرنسية', 'الدراسات الإسلامية بلغات أجنبية'] },
      { name: 'كلية الإعلام بنين وبنات (جامعة الأزهر)', departments: ['الصحافة والنشر', 'الإذاعة والتلفزيون', 'العلاقات العامة'] },
      { name: 'كلية العلوم بنين (جامعة الأزهر)', departments: ['الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء / علم الحيوان والنبات'] },
      { name: 'كلية العلوم بنات (جامعة الأزهر)', departments: ['الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء'] },
      { name: 'كلية التجارة بنين (جامعة الأزهر)', departments: ['المحاسبة', 'إدارة الأعمال', 'الاقتصاد', 'الإحصاء'] },
      { name: 'كلية التجارة بنات (جامعة الأزهر)', departments: ['المحاسبة', 'إدارة الأعمال', 'الاقتصاد'] },
      { name: 'كلية الهندسة بنين (جامعة الأزهر)', departments: ['الهندسة المدنية', 'المعمارية', 'الكهربائية', 'الميكانيكية'] },
      { name: 'كلية الهندسة بنات (جامعة الأزهر)', departments: ['الهندسة المعمارية', 'الكهربائية', 'النظم والحاسبات'] },
      { name: 'كلية الحاسبات والذكاء الاصطناعي (جامعة الأزهر)', departments: ['علوم الحاسب', 'الذكاء الاصطناعي', 'نظم المعلومات'] },
      { name: 'كلية الزراعة بنين وبنات (جامعة الأزهر)', departments: ['الإنتاج النباتي', 'علوم الأغذية', 'الاقتصاد الزراعي'] },
      { name: 'كلية الطب البشري بنين وبنات (جامعة الأزهر)', departments: ['الطب والجراحة'] },
      { name: 'كلية الصيدلة بنين وبنات (جامعة الأزهر)', departments: ['العلوم الصيدلانية'] },
      { name: 'كلية التمريض بنات (جامعة الأزهر)', departments: ['علوم التمريض'] },
      { name: 'كلية الاقتصاد المنزلي (جامعة الأزهر)', departments: ['التغذية وعلوم الأطعمة', 'إدارة المنزل والملابس', 'التربوي'] },
    ],
  },
  ...['جامعة دمنهور', 'جامعة القاهرة', 'جامعة عين شمس', 'جامعة الإسكندرية', 'جامعة حلوان', 'جامعة المنصورة', 'جامعة الزقازيق', 'جامعة طنطا', 'جامعة أسيوط', 'جامعة المنيا', 'جامعة بنها', 'جامعة المنوفية', 'جامعة الفيوم', 'جامعة بني سويف', 'جامعة قناة السويس', 'جامعة سوهاج', 'جامعة جنوب الوادي', 'جامعة كفر الشيخ', 'جامعة دمياط', 'جامعة بورسعيد', 'جامعة السويس', 'جامعة أسوان', 'جامعة مدينة السادات', 'جامعة الوادي الجديد', 'جامعة الأقصر', 'جامعة العريش', 'جامعة مطروح'].map((name, idx) => ({
    id: `uni_pub_${idx + 1}`,
    name,
    category: 'public' as UniversityCategory,
    active: true,
    faculties: [
      { name: 'كلية التربية', departments: ['اللغة العربية', 'الدراسات الاجتماعية', 'التاريخ', 'الجغرافيا', 'اللغة الإنجليزية', 'الرياضيات', 'العلوم', 'معلم فصل'] },
      { name: 'كلية التربية النوعية', departments: ['تكنولوجيا التعليم', 'الإعلام التربوي', 'التربية الفنية', 'التربية الموسيقية', 'الاقتصاد المنزلي'] },
      { name: 'كلية التربية للطفولة المبكرة', departments: ['رياض الأطفال', 'الطفولة المبكرة'] },
      { name: 'كلية الآداب', departments: ['اللغة العربية وآدابها', 'التاريخ', 'الجغرافيا', 'علم الاجتماع', 'علم النفس', 'الفلسفة', 'اللغة الإنجليزية', 'اللغة الفرنسية', 'الإعلام'] },
      { name: 'كلية دار العلوم', departments: ['اللغة العربية والعلوم الإسلامية', 'النحو والصرف', 'الأدب والنقد'] },
      { name: 'كلية الألسن', departments: ['اللغة الإنجليزية', 'اللغة الفرنسية', 'اللغة الألمانية', 'اللغة العربية لغير الناطقين'] },
      { name: 'كلية العلوم', departments: ['الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء / النبات والحيوان', 'الجيولوجيا'] },
      { name: 'كلية الخدمة الاجتماعية', departments: ['الخدمة الاجتماعية', 'تنمية المجتمع'] },
      { name: 'كلية التجارة', departments: ['المحاسبة', 'إدارة الأعمال', 'الاقتصاد', 'نظم المعلومات'] },
      { name: 'كلية الحقوق', departments: ['القانون العام', 'القانون الخاص', 'الشريعة والقانون'] },
      { name: 'كلية الحاسبات والمعلومات', departments: ['علوم الحاسب', 'نظم المعلومات', 'تكنولوجيا المعلومات', 'الذكاء الاصطناعي'] },
      { name: 'كلية الهندسة', departments: ['الهندسة المدنية', 'المعمارية', 'الكهربائية', 'الميكانيكية'] },
      { name: 'كلية الزراعة', departments: ['الإنتاج النباتي والحيواني', 'علوم الأغذية', 'الاقتصاد الزراعي'] },
      { name: 'كلية التربية الرياضية', departments: ['التدريس والتدريب الرياضي', 'الإدارة الرياضية'] },
      { name: 'كلية الإعلام', departments: ['الصحافة', 'الإذاعة والتلفزيون', 'العلاقات العامة'] },
      { name: 'كلية الآثار', departments: ['الآثار المصرية', 'الآثار الإسلامية', 'الترميم'] },
      { name: 'كلية السياحة والفنادق', departments: ['الإرشاد السياحي', 'الدراسات السياحية والفندقية'] },
      { name: 'كلية الاقتصاد والعلوم السياسية', departments: ['الاقتصاد', 'العلوم السياسية', 'الإحصاء'] },
      { name: 'كلية الفنون الجميلة / التطبيقية', departments: ['الفنون والتصميم', 'العمارة والديكور'] },
      { name: 'كلية الطب البشري / الأسنان / الصيدلة / التمريض / البيطري', departments: ['العلوم الطبية والصحية والبيطرية'] },
    ],
  })),
  ...['جامعة الجلالة الأهلية', 'جامعة العلمين الدولية الأهلية', 'جامعة الملك سلمان الدولية', 'جامعة المنصورة الجديدة الأهلية', 'الجامعة المصرية للتعلم الإلكتروني الأهلية', 'جامعة النيل الأهلية', 'جامعة بنها / الزقازيق / الإسكندرية / المنوفية / دمنهور الأهلية'].map((name, idx) => ({
    id: `uni_nat_${idx + 1}`,
    name,
    category: 'national' as UniversityCategory,
    active: true,
    faculties: [
      { name: 'كلية العلوم الإنسانية والتربوية', departments: ['اللغة الإنجليزية', 'علم النفس', 'العلوم الإنسانية'] },
      { name: 'كلية الحاسبات والذكاء الاصطناعي', departments: ['علوم الحاسب', 'تكنولوجيا المعلومات', 'الذكاء الاصطناعي'] },
      { name: 'كلية العلوم الأساسية والتطبيقية', departments: ['الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء'] },
      { name: 'كلية إدارة الأعمال والتجارة الدولية', departments: ['المحاسبة', 'إدارة الأعمال', 'التسويق'] },
      { name: 'كلية الهندسة والعلوم الطبية', departments: ['الهندسة', 'الصيدلة / العلوم الصحية'] },
    ],
  })),
  ...['جامعة 6 أكتوبر', 'جامعة مصر للعلوم والتكنولوجيا', 'جامعة مصر الدولية', 'الجامعات التكنولوجية المصرية', 'معهد عالٍ حكومي أو خاص / أكاديمية'].map((name, idx) => ({
    id: `uni_priv_${idx + 1}`,
    name,
    category: 'private' as UniversityCategory,
    active: true,
    faculties: [
      { name: 'كلية اللغات والترجمة', departments: ['اللغة الإنجليزية', 'اللغة الفرنسية', 'اللغة العربية'] },
      { name: 'كلية التربية والعلوم الإنسانية', departments: ['الدراسات التربوية', 'الخدمة الاجتماعية', 'علم النفس'] },
      { name: 'كلية نظم المعلومات والحاسب', departments: ['نظم المعلومات الإدارية', 'علوم الحاسب'] },
      { name: 'كلية الإعلام وفنون الاتصال', departments: ['الصحافة', 'الإذاعة والتلفزيون'] },
      { name: 'كلية الاقتصاد والإدارة / التجارة', departments: ['المحاسبة', 'إدارة الأعمال', 'الاقتصاد'] },
      { name: 'كلية الهندسة / التكنولوجيا', departments: ['الهندسة', 'التكنولوجيا التطبيقية'] },
      { name: 'المعهد العالي للخدمة الاجتماعية / الدراسات النوعية', departments: ['الخدمة الاجتماعية', 'الحاسب ونظم المعلومات', 'السياحة واللغات'] },
    ],
  })),
];

export const DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG: DiplomaEligibilityConfig = {
  teachingSubjectsCatalog: [...DEFAULT_DIPLOMA_TEACHING_SUBJECTS],
  academicQualifications: [...DEFAULT_DIPLOMA_QUALIFICATIONS],
  trackPrimarySubjects: ['اللغة العربية', 'الدراسات الاجتماعية', 'الرياضيات', 'العلوم', 'اللغة الإنجليزية'],
  trackPrimaryMinSubjects: 2,
  trackPrimaryMaxSubjects: 4,
  updatedAt: '2026-01-01T00:00:00.000Z',
  rules: [
    {
      id: 'rule_arabic_prep_sec',
      title: 'خريجو اللغة العربية ودار العلوم والألسن (عربي)',
      trackId: 'track_prep_sec',
      facultyKeywords: ['اللغة العربية', 'دار العلوم', 'الآداب', 'التربية', 'الدراسات الإسلامية'],
      departmentKeywords: ['اللغة العربية', 'النحو', 'الأدب', 'الدراسات الإسلامية'],
      allowedSubjects: ['اللغة العربية', 'التربية الدينية والشرعية'],
      minSubjects: 1,
      maxSubjects: 2,
      allowMultiple: true,
      active: true,
      notes: 'تؤهل لتدريس اللغة العربية (والمواد الدينية لخريجي الأزهر والدراسات الإسلامية)',
    },
    {
      id: 'rule_history_prep_sec',
      title: 'خريجو التاريخ والحضارة',
      trackId: 'track_prep_sec',
      facultyKeywords: [],
      departmentKeywords: ['التاريخ', 'الحضارة'],
      allowedSubjects: ['التاريخ', 'الدراسات الاجتماعية'],
      minSubjects: 1,
      maxSubjects: 2,
      allowMultiple: true,
      active: true,
      notes: 'تؤهل لتدريس التاريخ والدراسات الاجتماعية',
    },
    {
      id: 'rule_geography_prep_sec',
      title: 'خريجو الجغرافيا ونظم المعلومات الجغرافية',
      trackId: 'track_prep_sec',
      facultyKeywords: [],
      departmentKeywords: ['الجغرافيا'],
      allowedSubjects: ['الجغرافيا', 'الدراسات الاجتماعية'],
      minSubjects: 1,
      maxSubjects: 2,
      allowMultiple: true,
      active: true,
      notes: 'تؤهل لتدريس الجغرافيا والدراسات الاجتماعية',
    },
    {
      id: 'rule_social_studies_prep_sec',
      title: 'خريجو الدراسات الاجتماعية',
      trackId: 'track_prep_sec',
      facultyKeywords: [],
      departmentKeywords: ['الدراسات الاجتماعية'],
      allowedSubjects: ['الدراسات الاجتماعية', 'التاريخ', 'الجغرافيا'],
      minSubjects: 1,
      maxSubjects: 2,
      allowMultiple: true,
      active: true,
    },
    {
      id: 'rule_sociology_prep_sec',
      title: 'خريجو علم الاجتماع والخدمة الاجتماعية',
      trackId: 'track_prep_sec',
      facultyKeywords: ['الخدمة الاجتماعية', 'الآداب', 'الدراسات الإنسانية'],
      departmentKeywords: ['اجتماع', 'الخدمة الاجتماعية'],
      allowedSubjects: ['الاجتماع', 'الفلسفة والمنطق'],
      minSubjects: 1,
      maxSubjects: 2,
      allowMultiple: true,
      active: true,
      notes: 'قسم الاجتماع يؤهل لمادة الاجتماع (والمواد الفلسفية بالثانوي)',
    },
    {
      id: 'rule_psychology_prep_sec',
      title: 'خريجو علم النفس',
      trackId: 'track_prep_sec',
      facultyKeywords: [],
      departmentKeywords: ['علم النفس'],
      allowedSubjects: ['علم النفس', 'الفلسفة والمنطق'],
      minSubjects: 1,
      maxSubjects: 2,
      allowMultiple: true,
      active: true,
    },
    {
      id: 'rule_philosophy_prep_sec',
      title: 'خريجو الفلسفة والعقيدة',
      trackId: 'track_prep_sec',
      facultyKeywords: [],
      departmentKeywords: ['فلسفة', 'العقيدة'],
      allowedSubjects: ['الفلسفة والمنطق', 'الاجتماع'],
      minSubjects: 1,
      maxSubjects: 2,
      allowMultiple: true,
      active: true,
    },
    {
      id: 'rule_english_prep_sec',
      title: 'خريجو اللغة الإنجليزية واللغات والترجمة',
      trackId: 'track_prep_sec',
      facultyKeywords: [],
      departmentKeywords: ['الإنجليزية', 'إنجليزي', 'انجليزي'],
      allowedSubjects: ['اللغة الإنجليزية'],
      minSubjects: 1,
      maxSubjects: 1,
      allowMultiple: false,
      active: true,
    },
    {
      id: 'rule_french_prep_sec',
      title: 'خريجو اللغة الفرنسية',
      trackId: 'track_prep_sec',
      facultyKeywords: [],
      departmentKeywords: ['الفرنسية', 'فرنسي'],
      allowedSubjects: ['اللغة الفرنسية'],
      minSubjects: 1,
      maxSubjects: 1,
      allowMultiple: false,
      active: true,
    },
    {
      id: 'rule_math_prep_sec',
      title: 'خريجو الرياضيات والهندسة',
      trackId: 'track_prep_sec',
      facultyKeywords: [],
      departmentKeywords: ['رياضيات', 'الهندسة'],
      allowedSubjects: ['الرياضيات'],
      minSubjects: 1,
      maxSubjects: 1,
      allowMultiple: false,
      active: true,
    },
    {
      id: 'rule_science_prep_sec',
      title: 'خريجو العلوم (الفيزياء / الكيمياء / الأحياء)',
      trackId: 'track_prep_sec',
      facultyKeywords: ['العلوم', 'التربية'],
      departmentKeywords: ['العلوم', 'الفيزياء', 'الكيمياء', 'الأحياء', 'الحيوان', 'النبات', 'الجيولوجيا'],
      allowedSubjects: ['العلوم', 'الفيزياء', 'الكيمياء', 'الأحياء'],
      minSubjects: 1,
      maxSubjects: 2,
      allowMultiple: true,
      active: true,
    },
    {
      id: 'rule_cs_prep_sec',
      title: 'خريجو الحاسبات وتكنولوجيا التعليم',
      trackId: 'track_prep_sec',
      facultyKeywords: ['حاسبات', 'تكنولوجيا'],
      departmentKeywords: ['حاسب', 'معلومات', 'تكنولوجيا التعليم'],
      allowedSubjects: ['تكنولوجيا المعلومات والحاسب الآلي'],
      minSubjects: 1,
      maxSubjects: 1,
      allowMultiple: false,
      active: true,
    },
  ],
};

export interface EvaluatedEligibilityResult {
  allowedSubjects: string[];
  minSubjects: number;
  maxSubjects: number;
  allowMultiple: boolean;
  requiresAdminReview: boolean;
  matchedRuleTitle?: string;
  explanation: string;
}

export function evaluateDiplomaEligibility(params: {
  config?: DiplomaEligibilityConfig | null;
  trackId: string;
  facultyName: string;
  academicDepartment: string;
  unknownDepartmentFlag?: boolean;
  academicQualification?: string;
}): EvaluatedEligibilityResult {
  const cfg = params.config || DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG;
  if (params.unknownDepartmentFlag) {
    return {
      allowedSubjects: [],
      minSubjects: 0,
      maxSubjects: 0,
      allowMultiple: false,
      requiresAdminReview: true,
      explanation:
        'اخترت «قسم غير موجود» — سيتم إرسال طلبك للمراجعة اليدوية من إدارة الدبلومة لتحديد المسار والتخصصات المؤهلة لك بدقة.',
    };
  }

  // Track 2 (Primary): general elementary teacher preparation
  if (params.trackId === 'track_primary') {
    const subs =
      cfg.trackPrimarySubjects && cfg.trackPrimarySubjects.length > 0
        ? cfg.trackPrimarySubjects
        : DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG.trackPrimarySubjects;
    const minS = Math.max(1, Number(cfg.trackPrimaryMinSubjects) || 2);
    const maxS = Math.max(minS, Number(cfg.trackPrimaryMaxSubjects) || 4);
    return {
      allowedSubjects: subs,
      minSubjects: minS,
      maxSubjects: Math.min(maxS, subs.length),
      allowMultiple: true,
      requiresAdminReview: false,
      matchedRuleTitle: 'قواعد المسار الثاني (التعليم الابتدائي)',
      explanation: `في المسار الثاني (الابتدائي) اختر من ${minS} إلى ${Math.min(maxS, subs.length)} مواد أساسية وفق إعداد معلم المرحلة الابتدائية.`,
    };
  }

  // Dynamic rule matching for Track 3 or custom admin tracks
  const facLower = (params.facultyName || '').trim().toLowerCase();
  const deptLower = (params.academicDepartment || '').trim().toLowerCase();
  const qualLower = (params.academicQualification || '').trim().toLowerCase();

  const activeRules = (cfg.rules || []).filter((r) => r.active && r.trackId === params.trackId);
  const matched = activeRules.filter((rule) => {
    const deptOk =
      rule.departmentKeywords.length === 0 ||
      rule.departmentKeywords.some((kw) => deptLower.includes(kw.toLowerCase()));
    if (!deptOk) return false;
    const facOk =
      rule.facultyKeywords.length === 0 ||
      rule.facultyKeywords.some((kw) => facLower.includes(kw.toLowerCase()));
    if (!facOk) return false;
    const qualOk =
      !rule.qualificationKeywords ||
      rule.qualificationKeywords.length === 0 ||
      rule.qualificationKeywords.some((kw) => qualLower.includes(kw.toLowerCase()));
    return qualOk;
  });

  if (matched.length > 0) {
    const mergedSubjects = Array.from(new Set(matched.flatMap((r) => r.allowedSubjects)));
    const minS = Math.max(1, Math.min(...matched.map((r) => Number(r.minSubjects) || 1)));
    const maxS = Math.max(minS, Math.max(...matched.map((r) => Number(r.maxSubjects) || 1)));
    const allowMultiple = matched.some((r) => r.allowMultiple) || maxS > 1;
    return {
      allowedSubjects: mergedSubjects,
      minSubjects: minS,
      maxSubjects: Math.min(maxS, mergedSubjects.length),
      allowMultiple,
      requiresAdminReview: false,
      matchedRuleTitle: matched.map((m) => m.title).join(' + '),
      explanation:
        matched[0].notes ||
        `التخصصات المعروضة مطابقة لقاعدة الأهلية لقسم (${params.academicDepartment}) في هذا المسار.`,
    };
  }

  return {
    allowedSubjects: [],
    minSubjects: 0,
    maxSubjects: 0,
    allowMultiple: false,
    requiresAdminReview: true,
    explanation: `لا توجد قاعدة أهلية مطابقة تلقائياً لقسم (${params.academicDepartment || 'غير محدد'}) في هذا المسار — يمكنك إرسال الطلب مباشرة ليراجعه الأدمن ويحدد المواد المؤهلة لك يدوياً.`,
  };
}




