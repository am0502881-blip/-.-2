import type {
  DiplomaBankQuestion,
  DiplomaCourse,
  DiplomaExam,
  DiplomaMcqQuestion,
} from '../types';
import {
  ETA_QUESTIONS_PART_1,
  type EduThoughtAppsSeedQuestion,
  type EduThoughtAppsTopicKey,
} from './eduThoughtAppsPart1';
import { ETA_QUESTIONS_PART_2 } from './eduThoughtAppsPart2';
import { ETA_QUESTIONS_PART_3 } from './eduThoughtAppsPart3';

export type { EduThoughtAppsSeedQuestion, EduThoughtAppsTopicKey };

export const EDU_THOUGHT_APPS_COURSE_ID = 'course_edu_thought_apps';
export const EDU_THOUGHT_APPS_COURSE_NAME = 'تطبيقات الفكر التربوي';

export const EDU_THOUGHT_APPS_QUESTIONS: EduThoughtAppsSeedQuestion[] = [
  ...ETA_QUESTIONS_PART_1,
  ...ETA_QUESTIONS_PART_2,
  ...ETA_QUESTIONS_PART_3,
];

export const EDU_THOUGHT_APPS_EXAM_COUNT = 7;

export interface EduThoughtAppsBundleParams {
  createdByUid: string;
  createdByName: string;
  isOwner: boolean;
  departmentId?: string;
  departmentName?: string;
  allDepartmentIds?: string[];
  trackId?: string;
  publishOfficially?: boolean;
}

export interface EduThoughtAppsDiplomaBundle {
  course: DiplomaCourse;
  bankQuestions: DiplomaBankQuestion[];
  exams: DiplomaExam[];
}

function toMcqQuestion(q: EduThoughtAppsSeedQuestion): DiplomaMcqQuestion {
  return {
    id: q.id,
    questionType: 'true_false',
    prompt: q.prompt,
    options: [...q.options],
    correctIndex: q.correctIndex,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    focusTip: q.focusTip,
    marks: 1,
  };
}

export function buildEduThoughtAppsDiplomaBundle(
  params: EduThoughtAppsBundleParams
): EduThoughtAppsDiplomaBundle {
  const now = new Date().toISOString();
  const isPrivate = !params.publishOfficially;
  const deptIds =
    Array.isArray(params.allDepartmentIds) && params.allDepartmentIds.length > 0
      ? params.allDepartmentIds
      : params.departmentId
      ? [params.departmentId]
      : [];

  const totalCount = EDU_THOUGHT_APPS_QUESTIONS.length;

  const course: DiplomaCourse = {
    id: EDU_THOUGHT_APPS_COURSE_ID,
    name: EDU_THOUGHT_APPS_COURSE_NAME,
    description: `دليل الطالب في مادة (تطبيقات الفكر التربوي) — طلاب الدبلوم العام في التربية (مسار 2 / 431) — مكتبة بايونيرز (د. أحمد ماهر حسن) — ${totalCount} سؤال صواب وخطأ مرتّب بالكامل (ص 1 ← ص 21) + 11 صفحة ملخص نظري مصممة في 7 لوحات إنفوجرافيك كمبيوتر (32 صورة).`,
    icon: '🏛️',
    accentColor: '#7C2D12',
    courseType: 'shared_core',
    isShared: true,
    trackIds: params.isOwner ? [] : params.trackId ? [params.trackId] : [],
    departmentIds: deptIds,
    cohortIds: [],
    librarySections: [
      'مفهوم النظام ومدخل تحليل النظم',
      'التربية المقارنة ومنهج بيريداي',
      'عناصر علم التاريخ والمنهج التاريخي والنقد',
      'طرق دراسة الفكر ومراحل المعرفة',
      'إعداد المعلم (التكاملي والتتابعي)',
      'الضبط الاجتماعي والتواصل والقيم',
      'الفلسفات التربوية (المثالية، الطبيعية، البرجماتية)',
    ],
    sortOrder: 57,
    published: true,
    createdByUid: params.createdByUid,
    createdAt: now,
    updatedAt: now,
  };

  const bankQuestions: DiplomaBankQuestion[] = EDU_THOUGHT_APPS_QUESTIONS.map((q) => ({
    id: `dbkq_${q.id}`,
    trackId: params.trackId,
    departmentId: params.departmentId,
    courseId: EDU_THOUGHT_APPS_COURSE_ID,
    courseName: EDU_THOUGHT_APPS_COURSE_NAME,
    questionType: 'true_false',
    prompt: q.prompt,
    options: [...q.options],
    correctIndex: q.correctIndex,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    focusTip: q.focusTip,
    difficulty: 'medium',
    marks: 1,
    approvalStatus: params.isOwner || params.publishOfficially ? 'approved' : 'pending_review',
    createdByUid: params.createdByUid,
    createdByName: params.createdByName,
    createdAt: now,
    updatedAt: now,
  }));

  const makeExam = (
    id: string,
    title: string,
    subset: EduThoughtAppsSeedQuestion[],
    durationMinutes: number,
    shuffle: boolean
  ): DiplomaExam => {
    const mapped = subset.map(toMcqQuestion);
    return {
      id,
      title,
      trackId: params.trackId,
      departmentId: params.departmentId,
      departmentName: params.departmentName,
      courseId: EDU_THOUGHT_APPS_COURSE_ID,
      courseName: EDU_THOUGHT_APPS_COURSE_NAME,
      bookName: 'تطبيقات الفكر التربوي — مكتبة بايونيرز (الغلاف + ص 1–31)',
      durationMinutes,
      questions: mapped,
      questionTypes: ['true_false'],
      questionStyle: 'true_false',
      shuffleQuestions: shuffle,
      shuffleOptions: false,
      includesMistakesCount: 0,
      mode: 'standard',
      examOrigin: isPrivate ? 'student_self' : 'official',
      examKind: isPrivate ? 'practice' : 'official',
      totalMarks: mapped.length,
      passingScorePct: 60,
      answerRevealPolicy: 'immediate',
      isPrivate,
      publishedToDept: !isPrivate,
      maxAttempts: 99,
      createdByRole: params.isOwner ? 'owner' : params.publishOfficially ? 'dept_admin' : 'member',
      createdByUid: params.createdByUid,
      createdByName: params.createdByName,
      createdAt: now,
      updatedAt: now,
    };
  };

  const p1to4 = EDU_THOUGHT_APPS_QUESTIONS.filter((q) => q.page >= 1 && q.page <= 4);
  const p5to8 = EDU_THOUGHT_APPS_QUESTIONS.filter((q) => q.page >= 5 && q.page <= 8);
  const p9to12 = EDU_THOUGHT_APPS_QUESTIONS.filter((q) => q.page >= 9 && q.page <= 12);
  const p13to16 = EDU_THOUGHT_APPS_QUESTIONS.filter((q) => q.page >= 13 && q.page <= 16);
  const p17to21 = EDU_THOUGHT_APPS_QUESTIONS.filter((q) => q.page >= 17 && q.page <= 21);

  const mockStep = Math.max(1, Math.floor(EDU_THOUGHT_APPS_QUESTIONS.length / 40));
  const mockSubset = EDU_THOUGHT_APPS_QUESTIONS.filter((_, i) => i % mockStep === 0).slice(0, 40);

  const exams: DiplomaExam[] = [
    makeExam(
      'dexm_eta_v1_full_ordered_all',
      `الامتحان الشامل المرتّب — تطبيقات الفكر التربوي (${totalCount} سؤال صواب/خطأ · ص 1 ← ص 21)`,
      EDU_THOUGHT_APPS_QUESTIONS,
      120,
      false
    ),
    makeExam(
      'dexm_eta_v1_p1_p4',
      `الجزء الأول — النظم والتربية المقارنة (ص 1 ← ص 4 · ${p1to4.length} سؤال)`,
      p1to4,
      45,
      false
    ),
    makeExam(
      'dexm_eta_v1_p5_p8',
      `الجزء الثاني — بيريداي والتاريخ ومراحل المعرفة (ص 5 ← ص 8 · ${p5to8.length} سؤال)`,
      p5to8,
      50,
      false
    ),
    makeExam(
      'dexm_eta_v1_p9_p12',
      `الجزء الثالث — النقد التاريخي وإعداد المعلم (ص 9 ← ص 12 · ${p9to12.length} سؤال)`,
      p9to12,
      55,
      false
    ),
    makeExam(
      'dexm_eta_v1_p13_p16',
      `الجزء الرابع — الضبط الاجتماعي والمثالية (ص 13 ← ص 16 · ${p13to16.length} سؤال)`,
      p13to16,
      50,
      false
    ),
    makeExam(
      'dexm_eta_v1_p17_p21',
      `الجزء الخامس — الطبيعية والبرجماتية (ص 17 ← ص 21 · ${p17to21.length} سؤال)`,
      p17to21,
      50,
      false
    ),
    makeExam(
      'dexm_eta_v1_comprehensive_mock',
      'نموذج محاكاة سريع — تطبيقات الفكر التربوي (40 سؤال شامل)',
      mockSubset,
      25,
      true
    ),
  ];

  return { course, bankQuestions, exams };
}
