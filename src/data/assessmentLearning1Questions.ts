import type {
  DiplomaBankQuestion,
  DiplomaCourse,
  DiplomaExam,
  DiplomaMcqQuestion,
} from '../types';
import {
  AL1_TF_ALL,
  type AssessmentLearning1SeedQuestion,
  type AssessmentLearning1TopicKey,
} from './assessmentLearning1Tf';
import { AL1_MCQ_PART_1 } from './assessmentLearning1McqPart1';
import { AL1_MCQ_PART_2 } from './assessmentLearning1McqPart2';

export type { AssessmentLearning1SeedQuestion, AssessmentLearning1TopicKey };

export const ASSESSMENT_LEARNING_1_COURSE_ID = 'course_assessment_learning_1';
export const ASSESSMENT_LEARNING_1_COURSE_NAME = 'تقويم التعليم والتعلم 1 (تقويم أداء المتعلمين)';

export const AL1_MCQ_ALL: AssessmentLearning1SeedQuestion[] = [
  ...AL1_MCQ_PART_1,
  ...AL1_MCQ_PART_2,
];

export const ASSESSMENT_LEARNING_1_QUESTIONS: AssessmentLearning1SeedQuestion[] = [
  ...AL1_TF_ALL,
  ...AL1_MCQ_ALL,
];

export const ASSESSMENT_LEARNING_1_EXAM_COUNT = 9;

export interface AssessmentLearning1BundleParams {
  createdByUid: string;
  createdByName: string;
  isOwner: boolean;
  departmentId?: string;
  departmentName?: string;
  allDepartmentIds?: string[];
  trackId?: string;
  publishOfficially?: boolean;
}

export interface AssessmentLearning1DiplomaBundle {
  course: DiplomaCourse;
  bankQuestions: DiplomaBankQuestion[];
  exams: DiplomaExam[];
}

function toMcqQuestion(q: AssessmentLearning1SeedQuestion): DiplomaMcqQuestion {
  return {
    id: q.id,
    questionType: q.type === 'true_false' ? 'true_false' : 'mcq',
    prompt: q.prompt,
    options: [...q.options],
    correctIndex: q.correctIndex,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    focusTip: q.focusTip,
    marks: 1,
  };
}

export function buildAssessmentLearning1DiplomaBundle(
  params: AssessmentLearning1BundleParams
): AssessmentLearning1DiplomaBundle {
  const now = new Date().toISOString();
  const isPrivate = !params.publishOfficially;
  const deptIds =
    Array.isArray(params.allDepartmentIds) && params.allDepartmentIds.length > 0
      ? params.allDepartmentIds
      : params.departmentId
      ? [params.departmentId]
      : [];

  const totalCount = ASSESSMENT_LEARNING_1_QUESTIONS.length;
  const tfCount = AL1_TF_ALL.length;
  const mcqCount = AL1_MCQ_ALL.length;

  const course: DiplomaCourse = {
    id: ASSESSMENT_LEARNING_1_COURSE_ID,
    name: ASSESSMENT_LEARNING_1_COURSE_NAME,
    description: `دليل الطالب في مادة تقويم التعليم والتعلم 1 — تقويم أداء المتعلمين (مسار 2 / 431) — مكتبة بايونيرز — ${totalCount} سؤال موضوعي (${tfCount} صواب وخطأ + ${mcqCount} اختيار من متعدد) + 24 سؤالاً مقالياً نموذجياً + لوحات إنفوجرافيك كمبيوتر (16 صورة مكتملة).`,
    icon: '📊',
    accentColor: '#1D4ED8',
    courseType: 'shared_core',
    isShared: true,
    trackIds: params.isOwner ? [] : params.trackId ? [params.trackId] : [],
    departmentIds: deptIds,
    cohortIds: [],
    librarySections: [
      'صواب وخطأ — الجزء 1 (ص 1: س 1–44)',
      'صواب وخطأ — الجزء 2 (ص 2: س 45–92)',
      'صواب وخطأ — الجزء 3 (ص 3–4: س 93–150)',
      'اختيار من متعدد — الجزء 1 (ص 4–6: س 1–44)',
      'اختيار من متعدد — الجزء 2 (ص 7–9: س 45–91)',
      'اختيار من متعدد — الجزء 3 (ص 10–13: س 92–150)',
      'الأسئلة المقالية الـ 24 ومفاتيح إجاباتها (ص 13–15)',
    ],
    sortOrder: 66,
    published: true,
    createdByUid: params.createdByUid,
    createdAt: now,
    updatedAt: now,
  };

  const bankQuestions: DiplomaBankQuestion[] = ASSESSMENT_LEARNING_1_QUESTIONS.map((q) => ({
    id: `dbkq_${q.id}`,
    trackId: params.trackId,
    departmentId: params.departmentId,
    courseId: ASSESSMENT_LEARNING_1_COURSE_ID,
    courseName: ASSESSMENT_LEARNING_1_COURSE_NAME,
    questionType: q.type === 'true_false' ? 'true_false' : 'mcq',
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
    subset: AssessmentLearning1SeedQuestion[],
    durationMinutes: number,
    shuffle: boolean,
    style: 'mixed' | 'mcq4' | 'true_false' = 'mixed'
  ): DiplomaExam => {
    const mapped = subset.map(toMcqQuestion);
    const types = Array.from(
      new Set(subset.map((q) => (q.type === 'true_false' ? 'true_false' : 'mcq')))
    ) as ('true_false' | 'mcq')[];
    return {
      id,
      title,
      trackId: params.trackId,
      departmentId: params.departmentId,
      departmentName: params.departmentName,
      courseId: ASSESSMENT_LEARNING_1_COURSE_ID,
      courseName: ASSESSMENT_LEARNING_1_COURSE_NAME,
      bookName: 'تقويم التعليم والتعلم 1 (تقويم أداء المتعلمين) — الغلاف + ص 1–15',
      durationMinutes,
      questions: mapped,
      questionTypes: types.length > 0 ? types : ['mcq'],
      questionStyle: style,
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

  const tf1 = AL1_TF_ALL.filter((q) => q.topic === 'tf_part_1_p1');
  const tf2 = AL1_TF_ALL.filter((q) => q.topic === 'tf_part_2_p2');
  const tf3 = AL1_TF_ALL.filter((q) => q.topic === 'tf_part_3_p3_p4');
  const mcq1 = AL1_MCQ_ALL.filter((q) => q.topic === 'mcq_part_1_p4_p6');
  const mcq2 = AL1_MCQ_ALL.filter((q) => q.topic === 'mcq_part_2_p7_p9');
  const mcq3 = AL1_MCQ_ALL.filter((q) => q.topic === 'mcq_part_3_p10_p13');
  const mockStep = Math.max(1, Math.floor(ASSESSMENT_LEARNING_1_QUESTIONS.length / 50));
  const mockSubset = ASSESSMENT_LEARNING_1_QUESTIONS.filter((_, i) => i % mockStep === 0).slice(0, 50);

  const exams: DiplomaExam[] = [
    makeExam(
      'dexm_al1_v1_full_ordered_all',
      `تقويم التعليم والتعلم 1 — المذكرة كاملة بالترتيب (${totalCount} سؤالاً)`,
      ASSESSMENT_LEARNING_1_QUESTIONS,
      150,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_al1_v1_tf_all',
      `كل أسئلة الصواب والخطأ — تقويم أداء المتعلمين (${tfCount} سؤالاً)`,
      AL1_TF_ALL,
      75,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_al1_v1_tf_part_1',
      `صواب وخطأ — الجزء 1 (ص 1: س 1 ← 44 · ${tf1.length} سؤالاً)`,
      tf1,
      25,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_al1_v1_tf_part_2',
      `صواب وخطأ — الجزء 2 (ص 2: س 45 ← 92 · ${tf2.length} سؤالاً)`,
      tf2,
      25,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_al1_v1_tf_part_3',
      `صواب وخطأ — الجزء 3 (ص 3–4: س 93 ← 150 · ${tf3.length} سؤالاً)`,
      tf3,
      30,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_al1_v1_mcq_part_1',
      `اختيار من متعدد — الجزء 1 (ص 4–6: س 1 ← 44 · ${mcq1.length} سؤالاً)`,
      mcq1,
      35,
      false,
      'mcq4'
    ),
    makeExam(
      'dexm_al1_v1_mcq_part_2',
      `اختيار من متعدد — الجزء 2 (ص 7–9: س 45 ← 91 · ${mcq2.length} سؤالاً)`,
      mcq2,
      35,
      false,
      'mcq4'
    ),
    makeExam(
      'dexm_al1_v1_mcq_part_3',
      `اختيار من متعدد — الجزء 3 (ص 10–13: س 92 ← 150 · ${mcq3.length} سؤالاً)`,
      mcq3,
      45,
      false,
      'mcq4'
    ),
    makeExam(
      'dexm_al1_v1_comprehensive_mock',
      `امتحان محاكاة شامل ومخلوط — تقويم التعليم والتعلم 1 (${mockSubset.length} سؤالاً)`,
      mockSubset,
      45,
      true,
      'mixed'
    ),
  ];

  return { course, bankQuestions, exams };
}
