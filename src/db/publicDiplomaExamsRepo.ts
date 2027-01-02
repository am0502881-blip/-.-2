import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { platformRecords } from './schema.ts';
import { getOrCreateUser } from './users.ts';
import type { DiplomaCourse, DiplomaExam, DiplomaMcqQuestion } from '../types.ts';
import {
  buildLearningTechDiplomaBundle,
  LEARNING_TECH_COURSE_ID,
} from '../data/learningTechAppsQuestions.ts';
import {
  buildTeachingSkillsDiplomaBundle,
  TEACHING_SKILLS_COURSE_ID,
} from '../data/teachingSkillsQuestions.ts';
import {
  buildActionResearchDiplomaBundle,
  ACTION_RESEARCH_COURSE_ID,
} from '../data/actionResearchQuestions.ts';
import {
  buildInclusiveDesignDiplomaBundle,
  INCLUSIVE_DESIGN_COURSE_ID,
} from '../data/inclusiveDesignQuestions.ts';
import {
  buildEduResearchActionDiplomaBundle,
  EDU_RESEARCH_ACTION_COURSE_ID,
} from '../data/eduResearchActionQuestions.ts';
import {
  buildEduThoughtAppsDiplomaBundle,
  EDU_THOUGHT_APPS_COURSE_ID,
} from '../data/eduThoughtAppsQuestions.ts';
import {
  buildSubjectKnowledgeDiplomaBundle,
  SUBJECT_KNOWLEDGE_COURSE_ID,
} from '../data/subjectKnowledgeQuestions.ts';
import {
  buildTeachingSubjectKnowledge1DiplomaBundle,
  TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
} from '../data/teachingSubjectKnowledge1Questions.ts';
import {
  buildSocialPsychologyDiplomaBundle,
  SOCIAL_PSYCHOLOGY_COURSE_ID,
} from '../data/socialPsychologyQuestions.ts';
import {
  buildActionResearchCurrDiplomaBundle,
  ACTION_RESEARCH_CURR_COURSE_ID,
} from '../data/actionResearchCurrQuestions.ts';
import {
  buildAssessmentLearning1DiplomaBundle,
  ASSESSMENT_LEARNING_1_COURSE_ID,
} from '../data/assessmentLearning1Questions.ts';

const COL_STUDENTS = 'public_diploma_students';
const COL_ATTEMPTS = 'public_diploma_attempts';
const COL_CUSTOM_EXAMS = 'public_diploma_custom_exams';

const PORTAL_SYSTEM_UID = 'public_diploma_portal_system';
const PORTAL_SYSTEM_EMAIL = 'portal@internal.local';
const PORTAL_SYSTEM_NAME = 'Public Diploma Exams Portal';

export interface PublicTrackOption {
  id: string;
  name: string;
  shortName: string;
}

export interface PublicDepartmentOption {
  id: string;
  name: string;
}

export const PUBLIC_DIPLOMA_TRACKS: PublicTrackOption[] = [
  { id: 'track_first', name: 'المسار الأول — عام / تأسيس', shortName: 'المسار الأول' },
  {
    id: 'track_primary',
    name: 'المسار الثاني — المرحلة الابتدائية',
    shortName: 'المسار الثاني (ابتدائي)',
  },
  {
    id: 'track_prep_sec',
    name: 'المسار الثالث — المرحلة الإعدادية والثانوية',
    shortName: 'المسار الثالث (إعدادي وثانوي)',
  },
];

export const PUBLIC_DIPLOMA_DEPARTMENTS: PublicDepartmentOption[] = [
  { id: 'arabic', name: 'لغة عربية' },
  { id: 'social', name: 'دراسات اجتماعية' },
  { id: 'science', name: 'علوم' },
  { id: 'math', name: 'رياضيات' },
  { id: 'english', name: 'لغة إنجليزية' },
  { id: 'general', name: 'تربوي عام / تخصص آخر' },
];

export interface PublicBestExamSummary {
  examId: string;
  examTitle: string;
  courseId: string;
  courseName: string;
  bestScorePct: number;
  bestCorrectCount: number;
  totalQuestions: number;
  bestLevelLabel: string;
  attemptsCount: number;
  lastAttemptAt: string;
  lastScorePct: number;
}

export interface PublicStudentRecord {
  phoneKey: string;
  phone: string;
  fullName: string;
  trackId: string;
  trackName: string;
  departmentId: string;
  departmentName: string;
  bestByExamId: Record<string, PublicBestExamSummary>;
  uniqueExamsSolved: number;
  totalAttemptsCount: number;
  totalPoints: number;
  averagePct: number;
  levelLabel: string;
  createdAt: string;
  updatedAt: string;
  lastAttemptAt: string | null;
}

export interface PublicAttemptRecord {
  id: string;
  phoneKey: string;
  studentName: string;
  trackId: string;
  trackName: string;
  departmentId: string;
  departmentName: string;
  examId: string;
  examTitle: string;
  courseId: string;
  courseName: string;
  correctCount: number;
  wrongCount: number;
  totalQuestions: number;
  scorePct: number;
  levelLabel: string;
  durationUsedSeconds: number;
  submittedAt: string;
}

export interface PublicQuestionClientView {
  id: string;
  prompt: string;
  options: string[];
  questionType: string;
  marks: number;
  courseName?: string;
  lessonName?: string;
}

export interface PublicExamSummary {
  id: string;
  title: string;
  courseId: string;
  courseName: string;
  questionCount: number;
  durationMinutes: number;
  passingScorePct: number;
  questionStyle: string;
  isBuiltIn: boolean;
  isPastPaper: boolean;
  examYear?: string;
  examTerm?: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  instructions?: string;
  sortOrder: number;
}

export interface PublicLeaderboardEntry {
  rank: number;
  displayName: string;
  trackId: string;
  trackName: string;
  departmentId: string;
  departmentName: string;
  uniqueExamsSolved: number;
  totalAttemptsCount: number;
  totalPoints: number;
  averagePct: number;
  levelLabel: string;
  isMe: boolean;
}

export interface PublicGradedAnswerInput {
  questionId: string;
  chosenIndex?: number | null;
  textAnswer?: string;
}

export interface PublicGradedBreakdownItem {
  questionId: string;
  prompt: string;
  questionType: string;
  options: string[];
  chosenIndex: number | null;
  chosenAnswer: string;
  correctIndex: number;
  correctAnswer: string;
  isCorrect: boolean;
  explanation: string;
  focusTip: string;
}

export function normalizeArabicDigits(raw: string): string {
  return String(raw || '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizePhone(raw: string): string | null {
  const digits = normalizeArabicDigits(raw).replace(/\D+/g, '');
  if (digits.length < 10 || digits.length > 15) return null;
  // Normalize Egyptian +20 / 0020 prefixes to local 01... when applicable for consistent matching
  if (digits.startsWith('0020') && digits.length === 14) {
    return `0${digits.slice(4)}`;
  }
  if (digits.startsWith('20') && digits.length === 12 && digits[2] === '1') {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function maskPhoneForDisplay(phone: string): string {
  const digits = String(phone || '').replace(/\D+/g, '');
  if (digits.length < 6) return '****';
  return `${digits.slice(0, 3)}****${digits.slice(-2)}`;
}

export function computeLevelLabel(scorePct: number): string {
  if (scorePct >= 90) return 'ممتاز';
  if (scorePct >= 80) return 'جيد جداً';
  if (scorePct >= 70) return 'جيد';
  if (scorePct >= 60) return 'مقبول';
  return 'يحتاج مراجعة';
}

function normalizeArabicCompareText(text: string): string {
  return normalizeArabicDigits(String(text || ''))
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeShortText(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function resolveTrackMeta(trackId?: string, trackName?: string): { id: string; name: string } {
  const cleanId = sanitizeShortText(trackId, 60);
  const found = PUBLIC_DIPLOMA_TRACKS.find((t) => t.id === cleanId);
  if (found) return { id: found.id, name: found.name };
  const cleanName = sanitizeShortText(trackName, 120);
  if (cleanName) return { id: cleanId || 'track_other', name: cleanName };
  return { id: 'track_primary', name: PUBLIC_DIPLOMA_TRACKS[1].name };
}

function resolveDeptMeta(deptId?: string, deptName?: string): { id: string; name: string } {
  const cleanId = sanitizeShortText(deptId, 60);
  const found = PUBLIC_DIPLOMA_DEPARTMENTS.find((d) => d.id === cleanId);
  if (found) return { id: found.id, name: found.name };
  const cleanName = sanitizeShortText(deptName, 120);
  if (cleanName) return { id: cleanId || 'general', name: cleanName };
  return { id: 'general', name: 'تربوي عام / تخصص آخر' };
}

function isBuiltInCourseId(courseId: string): boolean {
  return (
    courseId === LEARNING_TECH_COURSE_ID ||
    courseId === TEACHING_SKILLS_COURSE_ID ||
    courseId === ACTION_RESEARCH_COURSE_ID ||
    courseId === INCLUSIVE_DESIGN_COURSE_ID ||
    courseId === EDU_RESEARCH_ACTION_COURSE_ID ||
    courseId === EDU_THOUGHT_APPS_COURSE_ID ||
    courseId === SUBJECT_KNOWLEDGE_COURSE_ID ||
    courseId === TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID ||
    courseId === SOCIAL_PSYCHOLOGY_COURSE_ID ||
    courseId === ACTION_RESEARCH_CURR_COURSE_ID ||
    courseId === ASSESSMENT_LEARNING_1_COURSE_ID
  );
}

interface BuiltInCache {
  courses: DiplomaCourse[];
  exams: DiplomaExam[];
  examById: Map<string, DiplomaExam>;
  builtInExamIds: Set<string>;
}

let cachedBuiltIns: BuiltInCache | null = null;

function getBuiltInDiplomaCache(): BuiltInCache {
  if (cachedBuiltIns) return cachedBuiltIns;

  const ltBundle = buildLearningTechDiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const tsBundle = buildTeachingSkillsDiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const arBundle = buildActionResearchDiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const iidBundle = buildInclusiveDesignDiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const eraBundle = buildEduResearchActionDiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const etaBundle = buildEduThoughtAppsDiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const sksBundle = buildSubjectKnowledgeDiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const tsk1Bundle = buildTeachingSubjectKnowledge1DiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const socBundle = buildSocialPsychologyDiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const arcBundle = buildActionResearchCurrDiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });
  const al1Bundle = buildAssessmentLearning1DiplomaBundle({
    createdByUid: 'official_portal',
    createdByName: 'Mr. Ahmed Aboo',
    isOwner: true,
    publishOfficially: true,
  });

  const courses: DiplomaCourse[] = [
    ltBundle.course,
    tsBundle.course,
    arBundle.course,
    iidBundle.course,
    eraBundle.course,
    etaBundle.course,
    sksBundle.course,
    tsk1Bundle.course,
    socBundle.course,
    arcBundle.course,
    al1Bundle.course,
  ];
  const exams: DiplomaExam[] = [
    ...al1Bundle.exams,
    ...arcBundle.exams,
    ...socBundle.exams,
    ...tsk1Bundle.exams,
    ...sksBundle.exams,
    ...etaBundle.exams,
    ...eraBundle.exams,
    ...iidBundle.exams,
    ...arBundle.exams,
    ...tsBundle.exams,
    ...ltBundle.exams,
  ];
  const examById = new Map<string, DiplomaExam>();
  const builtInExamIds = new Set<string>();
  for (const ex of exams) {
    examById.set(ex.id, ex);
    builtInExamIds.add(ex.id);
  }

  cachedBuiltIns = { courses, exams, examById, builtInExamIds };
  return cachedBuiltIns;
}

let cachedPortalUserId: number | null = null;
async function ensurePortalSystemUserId(): Promise<number> {
  if (cachedPortalUserId !== null) return cachedPortalUserId;
  const user = await getOrCreateUser(PORTAL_SYSTEM_UID, PORTAL_SYSTEM_EMAIL, PORTAL_SYSTEM_NAME);
  cachedPortalUserId = user.id;
  return user.id;
}

async function listCustomExamsFromDb(): Promise<DiplomaExam[]> {
  const rows = await db
    .select({ payload: platformRecords.payload, docId: platformRecords.docId })
    .from(platformRecords)
    .where(eq(platformRecords.collectionName, COL_CUSTOM_EXAMS))
    .orderBy(desc(platformRecords.updatedAt))
    .limit(200);

  const out: DiplomaExam[] = [];
  for (const row of rows) {
    const raw = row.payload as unknown as DiplomaExam | null;
    if (!raw || typeof raw !== 'object' || !raw.id || !Array.isArray(raw.questions)) continue;
    if (raw.questions.length === 0) continue;
    out.push(raw);
  }
  return out;
}

async function getAllExamsMap(): Promise<{
  courses: Array<{ id: string; name: string; examCount: number; isBuiltIn: boolean; sortOrder: number }>;
  exams: DiplomaExam[];
  examById: Map<string, DiplomaExam>;
  builtInExamIds: Set<string>;
}> {
  const builtIn = getBuiltInDiplomaCache();
  const customExams = await listCustomExamsFromDb();

  const examById = new Map<string, DiplomaExam>(builtIn.examById);
  const allExams: DiplomaExam[] = [...builtIn.exams];

  for (const ex of customExams) {
    if (builtIn.builtInExamIds.has(ex.id)) continue;
    if (!examById.has(ex.id)) {
      examById.set(ex.id, ex);
      allExams.push(ex);
    }
  }

  const courseMap = new Map<
    string,
    { id: string; name: string; examCount: number; isBuiltIn: boolean; sortOrder: number }
  >();

  builtIn.courses.forEach((c, idx) => {
    courseMap.set(c.id, {
      id: c.id,
      name: c.name,
      examCount: 0,
      isBuiltIn: true,
      sortOrder: idx + 1,
    });
  });

  for (const ex of allExams) {
    const cid = ex.courseId || `custom_${ex.courseName || 'general'}`;
    const existing = courseMap.get(cid);
    if (existing) {
      existing.examCount += 1;
    } else {
      courseMap.set(cid, {
        id: cid,
        name: ex.courseName || 'امتحانات إضافية من المعلم',
        examCount: 1,
        isBuiltIn: false,
        sortOrder: 50 + courseMap.size,
      });
    }
  }

  const courses = Array.from(courseMap.values())
    .filter((c) => c.examCount > 0)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return { courses, exams: allExams, examById, builtInExamIds: builtIn.builtInExamIds };
}

function toPublicExamSummary(
  ex: DiplomaExam,
  isBuiltIn: boolean,
  sortOrder: number
): PublicExamSummary {
  const cid = ex.courseId || `custom_${ex.courseName || 'general'}`;
  return {
    id: ex.id,
    title: ex.title,
    courseId: cid,
    courseName: ex.courseName || 'مقرر تربوي',
    questionCount: Array.isArray(ex.questions) ? ex.questions.length : 0,
    durationMinutes: Math.max(5, Math.min(360, Number(ex.durationMinutes) || 30)),
    passingScorePct: Math.max(30, Math.min(100, Number(ex.passingScorePct) || 60)),
    questionStyle: ex.questionStyle || 'mixed',
    isBuiltIn,
    isPastPaper: Boolean(ex.isPastPaper),
    examYear: ex.examYear,
    examTerm: ex.examTerm,
    shuffleQuestions: ex.shuffleQuestions !== false,
    shuffleOptions: ex.shuffleOptions !== false,
    instructions: ex.instructions ? sanitizeShortText(ex.instructions, 600) : undefined,
    sortOrder,
  };
}

function stripQuestionForPublic(q: DiplomaMcqQuestion): PublicQuestionClientView {
  return {
    id: String(q.id),
    prompt: String(q.prompt || ''),
    options: Array.isArray(q.options) ? q.options.map((o) => String(o)) : [],
    questionType: q.questionType || (Array.isArray(q.options) && q.options.length === 2 ? 'true_false' : 'mcq'),
    marks: Number(q.marks) > 0 ? Number(q.marks) : 1,
    courseName: q.courseName,
    lessonName: q.lessonName,
  };
}

function recomputeStudentAggregates(student: PublicStudentRecord): PublicStudentRecord {
  const bestEntries = Object.values(student.bestByExamId || {});
  const uniqueExamsSolved = bestEntries.length;
  const totalPoints = bestEntries.reduce((acc, item) => acc + (Number(item.bestCorrectCount) || 0), 0);
  const averagePct =
    uniqueExamsSolved > 0
      ? Math.round(
          bestEntries.reduce((acc, item) => acc + (Number(item.bestScorePct) || 0), 0) /
            uniqueExamsSolved
        )
      : 0;
  return {
    ...student,
    uniqueExamsSolved,
    totalPoints,
    averagePct,
    levelLabel: uniqueExamsSolved > 0 ? computeLevelLabel(averagePct) : 'لم يبدأ بعد',
  };
}

function compareRankedStudents(a: PublicStudentRecord, b: PublicStudentRecord): number {
  if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
  if (b.averagePct !== a.averagePct) return b.averagePct - a.averagePct;
  if (b.uniqueExamsSolved !== a.uniqueExamsSolved) return b.uniqueExamsSolved - a.uniqueExamsSolved;
  return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
}

async function listAllStudentsFromDb(): Promise<PublicStudentRecord[]> {
  const rows = await db
    .select({ payload: platformRecords.payload })
    .from(platformRecords)
    .where(eq(platformRecords.collectionName, COL_STUDENTS))
    .limit(5000);

  const list: PublicStudentRecord[] = [];
  for (const row of rows) {
    const raw = row.payload as unknown as PublicStudentRecord | null;
    if (!raw || typeof raw !== 'object' || !raw.phoneKey) continue;
    list.push(recomputeStudentAggregates(raw));
  }
  return list;
}

async function listStudentAttemptsFromDb(phoneKey: string, limit = 80): Promise<PublicAttemptRecord[]> {
  const rows = await db
    .select({ payload: platformRecords.payload })
    .from(platformRecords)
    .where(and(eq(platformRecords.collectionName, COL_ATTEMPTS), eq(platformRecords.subject, phoneKey)))
    .orderBy(desc(platformRecords.createdAt))
    .limit(limit);

  const list: PublicAttemptRecord[] = [];
  for (const row of rows) {
    const raw = row.payload as unknown as PublicAttemptRecord | null;
    if (!raw || typeof raw !== 'object' || !raw.id) continue;
    list.push(raw);
  }
  return list;
}

function buildRankedList(
  allStudents: PublicStudentRecord[],
  filter: { trackId?: string; departmentId?: string; currentPhoneKey?: string | null }
): {
  ranked: PublicLeaderboardEntry[];
  totalParticipants: number;
  myRank: number | null;
  topLeader: PublicLeaderboardEntry | null;
} {
  const active = allStudents.filter((s) => s.uniqueExamsSolved > 0 || s.totalAttemptsCount > 0);
  const filtered = active.filter((s) => {
    if (filter.trackId && filter.trackId !== 'all' && s.trackId !== filter.trackId) return false;
    if (
      filter.departmentId &&
      filter.departmentId !== 'all' &&
      s.departmentId !== filter.departmentId
    ) {
      return false;
    }
    return true;
  });

  filtered.sort(compareRankedStudents);

  const ranked: PublicLeaderboardEntry[] = filtered.map((s, idx) => ({
    rank: idx + 1,
    displayName: s.fullName,
    trackId: s.trackId,
    trackName: s.trackName,
    departmentId: s.departmentId,
    departmentName: s.departmentName,
    uniqueExamsSolved: s.uniqueExamsSolved,
    totalAttemptsCount: s.totalAttemptsCount,
    totalPoints: s.totalPoints,
    averagePct: s.averagePct,
    levelLabel: s.levelLabel,
    isMe: Boolean(filter.currentPhoneKey && s.phoneKey === filter.currentPhoneKey),
  }));

  const myEntry = ranked.find((r) => r.isMe) || null;
  return {
    ranked,
    totalParticipants: ranked.length,
    myRank: myEntry ? myEntry.rank : null,
    topLeader: ranked[0] || null,
  };
}

function buildStudentDashboardPayload(
  student: PublicStudentRecord,
  allStudents: PublicStudentRecord[],
  attempts: PublicAttemptRecord[]
) {
  const overall = buildRankedList(allStudents, { currentPhoneKey: student.phoneKey });
  const trackBoard = buildRankedList(allStudents, {
    trackId: student.trackId,
    currentPhoneKey: student.phoneKey,
  });
  const cohortBoard = buildRankedList(allStudents, {
    trackId: student.trackId,
    departmentId: student.departmentId,
    currentPhoneKey: student.phoneKey,
  });

  const safeAttempts = attempts.map((a) => ({
    id: a.id,
    examId: a.examId,
    examTitle: a.examTitle,
    courseId: a.courseId,
    courseName: a.courseName,
    correctCount: a.correctCount,
    wrongCount: a.wrongCount,
    totalQuestions: a.totalQuestions,
    scorePct: a.scorePct,
    levelLabel: a.levelLabel,
    durationUsedSeconds: a.durationUsedSeconds,
    submittedAt: a.submittedAt,
  }));

  const bestExams = Object.values(student.bestByExamId || {}).sort((a, b) =>
    b.lastAttemptAt.localeCompare(a.lastAttemptAt)
  );

  return {
    profile: {
      fullName: student.fullName,
      maskedPhone: maskPhoneForDisplay(student.phone),
      trackId: student.trackId,
      trackName: student.trackName,
      departmentId: student.departmentId,
      departmentName: student.departmentName,
      uniqueExamsSolved: student.uniqueExamsSolved,
      totalAttemptsCount: student.totalAttemptsCount,
      totalPoints: student.totalPoints,
      averagePct: student.averagePct,
      levelLabel: student.levelLabel,
      createdAt: student.createdAt,
      lastAttemptAt: student.lastAttemptAt,
    },
    rankings: {
      overallRank: overall.myRank,
      totalOverallParticipants: overall.totalParticipants,
      trackRank: trackBoard.myRank,
      totalTrackParticipants: trackBoard.totalParticipants,
      cohortRank: cohortBoard.myRank,
      totalCohortParticipants: cohortBoard.totalParticipants,
      topOverallLeader: overall.topLeader,
      topCohortLeader: cohortBoard.topLeader,
    },
    bestExams,
    attempts: safeAttempts,
    leaderboardPreview: overall.ranked.slice(0, 15),
  };
}

export async function listPublicDiplomaCatalog() {
  const [{ courses, exams, builtInExamIds }, allStudents] = await Promise.all([
    getAllExamsMap(),
    listAllStudentsFromDb(),
  ]);

  const summaries = exams.map((ex, idx) =>
    toPublicExamSummary(ex, builtInExamIds.has(ex.id), idx + 1)
  );
  const overall = buildRankedList(allStudents, {});
  const totalAttemptsAll = allStudents.reduce((acc, s) => acc + (s.totalAttemptsCount || 0), 0);

  return {
    tracks: PUBLIC_DIPLOMA_TRACKS,
    departments: PUBLIC_DIPLOMA_DEPARTMENTS,
    courses,
    exams: summaries,
    stats: {
      totalExams: summaries.length,
      totalQuestions: summaries.reduce((acc, ex) => acc + ex.questionCount, 0),
      totalStudents: overall.totalParticipants,
      totalAttempts: totalAttemptsAll,
      topLeader: overall.topLeader,
    },
  };
}

export async function getPublicDiplomaExamById(examId: string) {
  const cleanId = sanitizeShortText(examId, 140);
  if (!cleanId) return null;
  const { examById, builtInExamIds } = await getAllExamsMap();
  const exam = examById.get(cleanId);
  if (!exam) return null;

  return {
    exam: toPublicExamSummary(exam, builtInExamIds.has(exam.id), 1),
    questions: (exam.questions || []).map(stripQuestionForPublic),
  };
}

export async function lookupOrUpsertPublicStudent(params: {
  phone: string;
  fullName?: string;
  trackId?: string;
  trackName?: string;
  departmentId?: string;
  departmentName?: string;
  mode?: 'lookup' | 'upsert';
}) {
  const phoneKey = normalizePhone(params.phone);
  if (!phoneKey) {
    return { ok: false as const, status: 400, error: 'يرجى إدخال رقم هاتف صحيح مكون من 10 إلى 15 رقماً.' };
  }

  const docId = `phone_${phoneKey}`;
  const existingRows = await db
    .select({ payload: platformRecords.payload })
    .from(platformRecords)
    .where(and(eq(platformRecords.collectionName, COL_STUDENTS), eq(platformRecords.docId, docId)))
    .limit(1);

  const existing = existingRows[0]?.payload as unknown as PublicStudentRecord | undefined;
  const mode = params.mode === 'lookup' ? 'lookup' : 'upsert';

  if (mode === 'lookup' && !existing) {
    return {
      ok: true as const,
      found: false as const,
      message: 'رقم الهاتف جديد على بوابة الامتحانات. اكتب اسمك واختر مسارك وتخصصك للدخول.',
    };
  }

  const now = new Date().toISOString();
  let student: PublicStudentRecord;

  if (existing && mode === 'lookup') {
    student = recomputeStudentAggregates(existing);
  } else {
    const cleanName = sanitizeShortText(params.fullName, 100);
    if (!existing && cleanName.length < 2) {
      return {
        ok: false as const,
        status: 400,
        error: 'يرجى إدخال الاسم بالكامل (حرفان على الأقل) للتسجيل لأول مرة.',
      };
    }
    const track = params.trackId || params.trackName
      ? resolveTrackMeta(params.trackId, params.trackName)
      : existing
      ? { id: existing.trackId, name: existing.trackName }
      : resolveTrackMeta();
    const dept = params.departmentId || params.departmentName
      ? resolveDeptMeta(params.departmentId, params.departmentName)
      : existing
      ? { id: existing.departmentId, name: existing.departmentName }
      : resolveDeptMeta();

    student = recomputeStudentAggregates({
      phoneKey,
      phone: phoneKey,
      fullName: cleanName.length >= 2 ? cleanName : existing!.fullName,
      trackId: track.id,
      trackName: track.name,
      departmentId: dept.id,
      departmentName: dept.name,
      bestByExamId: existing?.bestByExamId || {},
      uniqueExamsSolved: existing?.uniqueExamsSolved || 0,
      totalAttemptsCount: existing?.totalAttemptsCount || 0,
      totalPoints: existing?.totalPoints || 0,
      averagePct: existing?.averagePct || 0,
      levelLabel: existing?.levelLabel || 'لم يبدأ بعد',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      lastAttemptAt: existing?.lastAttemptAt || null,
    });

    const systemUserId = await ensurePortalSystemUserId();
    await db
      .insert(platformRecords)
      .values({
        userId: systemUserId,
        collectionName: COL_STUDENTS,
        docId,
        title: student.fullName.slice(0, 180),
        stage: student.trackId,
        grade: student.departmentId,
        subject: phoneKey,
        payload: student as unknown as Record<string, unknown>,
      })
      .onConflictDoUpdate({
        target: [platformRecords.collectionName, platformRecords.docId],
        set: {
          title: student.fullName.slice(0, 180),
          stage: student.trackId,
          grade: student.departmentId,
          subject: phoneKey,
          payload: student as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        },
      });
  }

  const [allStudents, attempts] = await Promise.all([
    listAllStudentsFromDb(),
    listStudentAttemptsFromDb(phoneKey, 80),
  ]);

  // Ensure the newly created student appears in comparisons accurately
  const hasSelf = allStudents.some((s) => s.phoneKey === student.phoneKey);
  const mergedStudents = hasSelf ? allStudents : [...allStudents, student];

  return {
    ok: true as const,
    found: true as const,
    isReturning: Boolean(existing),
    ...buildStudentDashboardPayload(student, mergedStudents, attempts),
  };
}

function gradeQuestionServer(
  q: DiplomaMcqQuestion,
  answer?: PublicGradedAnswerInput
): {
  isCorrect: boolean;
  chosenIndex: number | null;
  chosenAnswer: string;
} {
  const options = Array.isArray(q.options) ? q.options : [];
  if (options.length > 0) {
    const rawIdx = answer?.chosenIndex;
    const chosenIndex =
      typeof rawIdx === 'number' && Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < options.length
        ? rawIdx
        : null;
    const isCorrect = chosenIndex !== null && chosenIndex === Number(q.correctIndex);
    return {
      isCorrect,
      chosenIndex,
      chosenAnswer: chosenIndex !== null ? String(options[chosenIndex]) : 'لم تتم الإجابة',
    };
  }

  // Fill-in-the-blank / Short-answer grading (normalized Arabic comparison)
  const rawText = sanitizeShortText(answer?.textAnswer, 1200);
  if (!rawText) {
    return { isCorrect: false, chosenIndex: null, chosenAnswer: 'لم تتم الإجابة' };
  }
  const userNorm = normalizeArabicCompareText(rawText);
  const candidates = [
    String(q.correctAnswer || ''),
    ...(Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers.map(String) : []),
  ]
    .map((c) => normalizeArabicCompareText(c))
    .filter(Boolean);

  let isCorrect = false;
  for (const cand of candidates) {
    if (!cand) continue;
    if (userNorm === cand) {
      isCorrect = true;
      break;
    }
    if (cand.length >= 3 && (userNorm.includes(cand) || (userNorm.length >= 4 && cand.includes(userNorm)))) {
      isCorrect = true;
      break;
    }
    const candTokens = cand.split(' ').filter((w) => w.length >= 3);
    if (candTokens.length >= 3) {
      const userSet = new Set(userNorm.split(' '));
      const matched = candTokens.filter((tok) => userSet.has(tok)).length;
      if (matched / candTokens.length >= 0.5) {
        isCorrect = true;
        break;
      }
    }
  }

  return { isCorrect, chosenIndex: null, chosenAnswer: rawText };
}

export async function submitPublicDiplomaAttempt(params: {
  phone: string;
  fullName?: string;
  trackId?: string;
  trackName?: string;
  departmentId?: string;
  departmentName?: string;
  examId: string;
  answers: PublicGradedAnswerInput[];
  durationUsedSeconds?: number;
}) {
  const phoneKey = normalizePhone(params.phone);
  if (!phoneKey) {
    return { ok: false as const, status: 400, error: 'يرجى إدخال رقم هاتف صحيح أولاً قبل تسليم الامتحان.' };
  }

  const cleanExamId = sanitizeShortText(params.examId, 140);
  const { examById } = await getAllExamsMap();
  const exam = examById.get(cleanExamId);
  if (!exam || !Array.isArray(exam.questions) || exam.questions.length === 0) {
    return { ok: false as const, status: 404, error: 'لم يتم العثور على الامتحان المطلوب.' };
  }

  const answerMap = new Map<string, PublicGradedAnswerInput>();
  if (Array.isArray(params.answers)) {
    for (const item of params.answers.slice(0, 1500)) {
      if (!item || typeof item !== 'object' || !item.questionId) continue;
      answerMap.set(String(item.questionId), item);
    }
  }

  let correctCount = 0;
  let wrongCount = 0;
  const breakdown: PublicGradedBreakdownItem[] = [];

  for (const q of exam.questions) {
    const userAns = answerMap.get(String(q.id));
    const graded = gradeQuestionServer(q, userAns);
    if (graded.isCorrect) correctCount += 1;
    else wrongCount += 1;

    const options = Array.isArray(q.options) ? q.options.map(String) : [];
    const correctIndex = Number.isInteger(Number(q.correctIndex)) ? Number(q.correctIndex) : 0;
    const correctAnswer =
      String(q.correctAnswer || '') || (options[correctIndex] ? String(options[correctIndex]) : '');

    breakdown.push({
      questionId: String(q.id),
      prompt: String(q.prompt || ''),
      questionType: q.questionType || (options.length === 2 ? 'true_false' : options.length > 0 ? 'mcq' : 'short_answer'),
      options,
      chosenIndex: graded.chosenIndex,
      chosenAnswer: graded.chosenAnswer,
      correctIndex,
      correctAnswer,
      isCorrect: graded.isCorrect,
      explanation: String(q.explanation || `الإجابة الصحيحة: ${correctAnswer}`),
      focusTip: String(q.focusTip || ''),
    });
  }

  const totalQuestions = exam.questions.length;
  const scorePct = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const levelLabel = computeLevelLabel(scorePct);
  const now = new Date().toISOString();
  const durationUsedSeconds = Math.max(0, Math.min(86400, Math.round(Number(params.durationUsedSeconds) || 0)));
  const courseId = exam.courseId || `custom_${exam.courseName || 'general'}`;
  const courseName = exam.courseName || 'مقرر تربوي';

  const docId = `phone_${phoneKey}`;
  const existingRows = await db
    .select({ payload: platformRecords.payload })
    .from(platformRecords)
    .where(and(eq(platformRecords.collectionName, COL_STUDENTS), eq(platformRecords.docId, docId)))
    .limit(1);

  const existing = existingRows[0]?.payload as unknown as PublicStudentRecord | undefined;
  const cleanName = sanitizeShortText(params.fullName, 100) || existing?.fullName || '';
  if (cleanName.length < 2) {
    return { ok: false as const, status: 400, error: 'يرجى تسجيل الاسم ورقم الهاتف قبل تسليم الامتحان.' };
  }

  const track = params.trackId || params.trackName
    ? resolveTrackMeta(params.trackId, params.trackName)
    : existing
    ? { id: existing.trackId, name: existing.trackName }
    : resolveTrackMeta();
  const dept = params.departmentId || params.departmentName
    ? resolveDeptMeta(params.departmentId, params.departmentName)
    : existing
    ? { id: existing.departmentId, name: existing.departmentName }
    : resolveDeptMeta();

  const prevBest = existing?.bestByExamId?.[exam.id] || null;
  const isRetake = Boolean(prevBest);
  const improvedByPct = prevBest ? scorePct - prevBest.bestScorePct : null;

  const updatedBestByExamId: Record<string, PublicBestExamSummary> = {
    ...(existing?.bestByExamId || {}),
  };

  if (!prevBest || scorePct > prevBest.bestScorePct || (scorePct === prevBest.bestScorePct && correctCount > prevBest.bestCorrectCount)) {
    updatedBestByExamId[exam.id] = {
      examId: exam.id,
      examTitle: exam.title,
      courseId,
      courseName,
      bestScorePct: scorePct,
      bestCorrectCount: correctCount,
      totalQuestions,
      bestLevelLabel: levelLabel,
      attemptsCount: (prevBest?.attemptsCount || 0) + 1,
      lastAttemptAt: now,
      lastScorePct: scorePct,
    };
  } else {
    updatedBestByExamId[exam.id] = {
      ...prevBest,
      attemptsCount: (prevBest.attemptsCount || 0) + 1,
      lastAttemptAt: now,
      lastScorePct: scorePct,
    };
  }

  const updatedStudent = recomputeStudentAggregates({
    phoneKey,
    phone: phoneKey,
    fullName: cleanName,
    trackId: track.id,
    trackName: track.name,
    departmentId: dept.id,
    departmentName: dept.name,
    bestByExamId: updatedBestByExamId,
    uniqueExamsSolved: 0,
    totalAttemptsCount: (existing?.totalAttemptsCount || 0) + 1,
    totalPoints: 0,
    averagePct: 0,
    levelLabel: 'لم يبدأ بعد',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    lastAttemptAt: now,
  });

  const attemptId = `pda_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const attemptRecord: PublicAttemptRecord = {
    id: attemptId,
    phoneKey,
    studentName: updatedStudent.fullName,
    trackId: updatedStudent.trackId,
    trackName: updatedStudent.trackName,
    departmentId: updatedStudent.departmentId,
    departmentName: updatedStudent.departmentName,
    examId: exam.id,
    examTitle: exam.title,
    courseId,
    courseName,
    correctCount,
    wrongCount,
    totalQuestions,
    scorePct,
    levelLabel,
    durationUsedSeconds,
    submittedAt: now,
  };

  const systemUserId = await ensurePortalSystemUserId();

  await db
    .insert(platformRecords)
    .values({
      userId: systemUserId,
      collectionName: COL_STUDENTS,
      docId,
      title: updatedStudent.fullName.slice(0, 180),
      stage: updatedStudent.trackId,
      grade: updatedStudent.departmentId,
      subject: phoneKey,
      payload: updatedStudent as unknown as Record<string, unknown>,
    })
    .onConflictDoUpdate({
      target: [platformRecords.collectionName, platformRecords.docId],
      set: {
        title: updatedStudent.fullName.slice(0, 180),
        stage: updatedStudent.trackId,
        grade: updatedStudent.departmentId,
        subject: phoneKey,
        payload: updatedStudent as unknown as Record<string, unknown>,
        updatedAt: new Date(),
      },
    });

  await db.insert(platformRecords).values({
    userId: systemUserId,
    collectionName: COL_ATTEMPTS,
    docId: attemptId,
    title: exam.title.slice(0, 180),
    stage: updatedStudent.trackId,
    grade: updatedStudent.departmentId,
    subject: phoneKey,
    payload: attemptRecord as unknown as Record<string, unknown>,
  });

  const [allStudents, attempts] = await Promise.all([
    listAllStudentsFromDb(),
    listStudentAttemptsFromDb(phoneKey, 80),
  ]);

  return {
    ok: true as const,
    attempt: {
      id: attemptId,
      examId: exam.id,
      examTitle: exam.title,
      courseName,
      correctCount,
      wrongCount,
      totalQuestions,
      scorePct,
      passingScorePct: Number(exam.passingScorePct) || 60,
      passed: scorePct >= (Number(exam.passingScorePct) || 60),
      levelLabel,
      durationUsedSeconds,
      submittedAt: now,
      isRetake,
      previousBestScorePct: prevBest ? prevBest.bestScorePct : null,
      previousBestLevelLabel: prevBest ? prevBest.bestLevelLabel : null,
      improvedByPct,
    },
    breakdown,
    dashboard: buildStudentDashboardPayload(updatedStudent, allStudents, attempts),
  };
}

export async function getPublicDiplomaLeaderboard(params: {
  trackId?: string;
  departmentId?: string;
  phone?: string;
}) {
  const allStudents = await listAllStudentsFromDb();
  const phoneKey = params.phone ? normalizePhone(params.phone) : null;
  const trackId = params.trackId && params.trackId !== 'all' ? sanitizeShortText(params.trackId, 60) : undefined;
  const departmentId =
    params.departmentId && params.departmentId !== 'all'
      ? sanitizeShortText(params.departmentId, 60)
      : undefined;

  const result = buildRankedList(allStudents, {
    trackId,
    departmentId,
    currentPhoneKey: phoneKey,
  });

  return {
    ok: true as const,
    totalParticipants: result.totalParticipants,
    myRank: result.myRank,
    topLeader: result.topLeader,
    leaderboard: result.ranked.slice(0, 100),
    tracks: PUBLIC_DIPLOMA_TRACKS,
    departments: PUBLIC_DIPLOMA_DEPARTMENTS,
  };
}

export async function getAdminPublicDiplomaOverview() {
  const [allStudents, customExams, recentAttemptRows] = await Promise.all([
    listAllStudentsFromDb(),
    listCustomExamsFromDb(),
    db
      .select({ payload: platformRecords.payload })
      .from(platformRecords)
      .where(eq(platformRecords.collectionName, COL_ATTEMPTS))
      .orderBy(desc(platformRecords.createdAt))
      .limit(300),
  ]);

  const sortedStudents = [...allStudents].sort((a, b) => {
    const hasA = a.uniqueExamsSolved > 0 ? 1 : 0;
    const hasB = b.uniqueExamsSolved > 0 ? 1 : 0;
    if (hasB !== hasA) return hasB - hasA;
    return compareRankedStudents(a, b);
  });

  let rankCounter = 0;
  const students = sortedStudents.map((s) => {
    const rank = s.uniqueExamsSolved > 0 ? ++rankCounter : null;
    return {
      rank,
      fullName: s.fullName,
      phone: s.phone,
      trackId: s.trackId,
      trackName: s.trackName,
      departmentId: s.departmentId,
      departmentName: s.departmentName,
      uniqueExamsSolved: s.uniqueExamsSolved,
      totalAttemptsCount: s.totalAttemptsCount,
      totalPoints: s.totalPoints,
      averagePct: s.averagePct,
      levelLabel: s.levelLabel,
      createdAt: s.createdAt,
      lastAttemptAt: s.lastAttemptAt,
    };
  });

  const recentAttempts = recentAttemptRows
    .map((r) => r.payload as unknown as PublicAttemptRecord)
    .filter((a) => a && a.id);

  const builtIn = getBuiltInDiplomaCache();

  return {
    ok: true as const,
    stats: {
      totalRegisteredStudents: students.length,
      totalActiveParticipants: students.filter((s) => s.uniqueExamsSolved > 0).length,
      totalAttempts: students.reduce((acc, s) => acc + s.totalAttemptsCount, 0),
      builtInExamsCount: builtIn.exams.length,
      syncedCustomExamsCount: customExams.length,
    },
    students,
    recentAttempts: recentAttempts.slice(0, 100),
    syncedCustomExams: customExams.map((ex) => ({
      id: ex.id,
      title: ex.title,
      courseName: ex.courseName,
      questionCount: Array.isArray(ex.questions) ? ex.questions.length : 0,
      durationMinutes: ex.durationMinutes,
      updatedAt: ex.updatedAt,
    })),
  };
}

export async function syncAdminPublicDiplomaExams(rawExams: unknown[]) {
  if (!Array.isArray(rawExams)) {
    return { ok: false as const, status: 400, error: 'قائمة الامتحانات غير صالحة.' };
  }

  const builtIn = getBuiltInDiplomaCache();
  const systemUserId = await ensurePortalSystemUserId();
  let syncedCount = 0;
  let skippedBuiltIn = 0;
  const maxBatch = Math.min(rawExams.length, 100);

  for (let i = 0; i < maxBatch; i += 1) {
    const raw = rawExams[i] as Partial<DiplomaExam> | null;
    if (!raw || typeof raw !== 'object' || !raw.id || !raw.title) continue;
    const examId = sanitizeShortText(raw.id, 140);
    if (!examId) continue;

    // Never override built-in canonical exams
    if (builtIn.builtInExamIds.has(examId)) {
      skippedBuiltIn += 1;
      continue;
    }

    // Never publish private student self-generated exams
    if (raw.isPrivate || raw.examOrigin === 'student_self') continue;

    const rawQuestions = Array.isArray(raw.questions) ? raw.questions.slice(0, 350) : [];
    const cleanQuestions: DiplomaMcqQuestion[] = [];
    for (const q of rawQuestions) {
      if (!q || typeof q !== 'object' || !q.prompt) continue;
      const options = Array.isArray(q.options) ? q.options.map((o) => sanitizeShortText(o, 500)) : [];
      const correctIndex = Number.isInteger(Number(q.correctIndex)) ? Number(q.correctIndex) : 0;
      const correctAnswer =
        sanitizeShortText(q.correctAnswer, 1000) ||
        (options[correctIndex] ? options[correctIndex] : '');
      cleanQuestions.push({
        id: sanitizeShortText(q.id, 120) || `q_${cleanQuestions.length + 1}`,
        prompt: sanitizeShortText(q.prompt, 1500),
        options,
        correctIndex,
        correctAnswer,
        explanation: sanitizeShortText(q.explanation, 1500),
        focusTip: sanitizeShortText(q.focusTip, 500),
        questionType: q.questionType,
        acceptedAnswers: Array.isArray(q.acceptedAnswers)
          ? q.acceptedAnswers.slice(0, 10).map((a) => sanitizeShortText(a, 300))
          : undefined,
        marks: Number(q.marks) > 0 ? Number(q.marks) : 1,
        courseName: sanitizeShortText(q.courseName, 160),
        lessonName: sanitizeShortText(q.lessonName, 160),
      });
    }

    if (cleanQuestions.length === 0) continue;

    const courseId =
      sanitizeShortText(raw.courseId, 120) ||
      (isBuiltInCourseId(String(raw.courseId || '')) ? String(raw.courseId) : 'course_custom_teacher');

    const storedExam: DiplomaExam = {
      id: examId,
      title: sanitizeShortText(raw.title, 220),
      courseId,
      courseName: sanitizeShortText(raw.courseName, 160) || 'امتحانات إضافية من المعلم',
      durationMinutes: Math.max(5, Math.min(360, Number(raw.durationMinutes) || 30)),
      questions: cleanQuestions,
      includesMistakesCount: 0,
      mode: 'standard',
      examOrigin: 'official',
      examKind: 'official',
      passingScorePct: Math.max(30, Math.min(100, Number(raw.passingScorePct) || 60)),
      publishedToDept: true,
      shuffleQuestions: raw.shuffleQuestions !== false,
      shuffleOptions: raw.shuffleOptions !== false,
      isPastPaper: Boolean(raw.isPastPaper),
      examYear: raw.examYear ? sanitizeShortText(raw.examYear, 40) : undefined,
      examTerm: raw.examTerm ? sanitizeShortText(raw.examTerm, 40) : undefined,
      questionStyle: raw.questionStyle || 'mixed',
      instructions: raw.instructions ? sanitizeShortText(raw.instructions, 600) : undefined,
      createdAt: sanitizeShortText(raw.createdAt, 60) || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await db
      .insert(platformRecords)
      .values({
        userId: systemUserId,
        collectionName: COL_CUSTOM_EXAMS,
        docId: examId,
        title: storedExam.title.slice(0, 180),
        stage: storedExam.courseId || 'custom',
        subject: storedExam.courseName.slice(0, 120),
        payload: storedExam as unknown as Record<string, unknown>,
      })
      .onConflictDoUpdate({
        target: [platformRecords.collectionName, platformRecords.docId],
        set: {
          title: storedExam.title.slice(0, 180),
          stage: storedExam.courseId || 'custom',
          subject: storedExam.courseName.slice(0, 120),
          payload: storedExam as unknown as Record<string, unknown>,
          updatedAt: new Date(),
        },
      });
    syncedCount += 1;
  }

  return { ok: true as const, syncedCount, skippedBuiltIn };
}

export async function deleteAdminPublicDiplomaExam(examId: string) {
  const cleanId = sanitizeShortText(examId, 140);
  if (!cleanId) return { ok: false as const, status: 400, error: 'معرف الامتحان غير صالح.' };
  await db
    .delete(platformRecords)
    .where(and(eq(platformRecords.collectionName, COL_CUSTOM_EXAMS), eq(platformRecords.docId, cleanId)));
  return { ok: true as const };
}
