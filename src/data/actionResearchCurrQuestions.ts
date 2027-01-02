import type {
  DiplomaBankQuestion,
  DiplomaCourse,
  DiplomaExam,
  DiplomaMcqQuestion,
} from '../types';
import {
  ARC_TF_ALL,
  type ActionResearchCurrSeedQuestion,
  type ActionResearchCurrTopicKey,
} from './actionResearchCurrTf';
import { ARC_MCQ_ALL } from './actionResearchCurrMcq';

export type { ActionResearchCurrSeedQuestion, ActionResearchCurrTopicKey };

export const ACTION_RESEARCH_CURR_COURSE_ID = 'course_action_research_curriculum';
export const ACTION_RESEARCH_CURR_COURSE_NAME = 'البحث الإجرائي (قسم المناهج وطرق التدريس)';

export const ACTION_RESEARCH_CURR_QUESTIONS: ActionResearchCurrSeedQuestion[] = [
  ...ARC_TF_ALL,
  ...ARC_MCQ_ALL,
];

export const ACTION_RESEARCH_CURR_EXAM_COUNT = 6;

export interface ActionResearchCurrBundleParams {
  createdByUid: string;
  createdByName: string;
  isOwner: boolean;
  departmentId?: string;
  departmentName?: string;
  allDepartmentIds?: string[];
  trackId?: string;
  publishOfficially?: boolean;
}

export interface ActionResearchCurrDiplomaBundle {
  course: DiplomaCourse;
  bankQuestions: DiplomaBankQuestion[];
  exams: DiplomaExam[];
}

function toMcqQuestion(q: ActionResearchCurrSeedQuestion): DiplomaMcqQuestion {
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

export function buildActionResearchCurrDiplomaBundle(
  params: ActionResearchCurrBundleParams
): ActionResearchCurrDiplomaBundle {
  const now = new Date().toISOString();
  const isPrivate = !params.publishOfficially;
  const deptIds =
    Array.isArray(params.allDepartmentIds) && params.allDepartmentIds.length > 0
      ? params.allDepartmentIds
      : params.departmentId
      ? [params.departmentId]
      : [];

  const totalCount = ACTION_RESEARCH_CURR_QUESTIONS.length;
  const tfCount = ARC_TF_ALL.length;
  const mcqCount = ARC_MCQ_ALL.length;

  const course: DiplomaCourse = {
    id: ACTION_RESEARCH_CURR_COURSE_ID,
    name: ACTION_RESEARCH_CURR_COURSE_NAME,
    description: `مذكرة قسم المناهج وطرق التدريس (مسار 2 / 431) — مكتبة بايونيرز — ${totalCount} سؤال موضوعي (${tfCount} صواب وخطأ + ${mcqCount} اختيار من متعدد) + 5 أسئلة مقالية نموذجية + لوحات إنفوجرافيك كمبيوتر (13 صورة).`,
    icon: '🔍',
    accentColor: '#0F766E',
    courseType: 'shared_core',
    isShared: true,
    trackIds: params.isOwner ? [] : params.trackId ? [params.trackId] : [],
    departmentIds: deptIds,
    cohortIds: [],
    librarySections: [
      'صواب وخطأ — الجزء 1 (ص 2–4: س 1–36)',
      'صواب وخطأ — الجزء 2 (ص 5–8: س 37–73)',
      'اختيار من متعدد (ص 9–11: س 1–20)',
      'الأسئلة المقالية الخمسة النموذجية (ص 11–13)',
    ],
    sortOrder: 65,
    published: true,
    createdByUid: params.createdByUid,
    createdAt: now,
    updatedAt: now,
  };

  const bankQuestions: DiplomaBankQuestion[] = ACTION_RESEARCH_CURR_QUESTIONS.map((q) => ({
    id: `dbkq_${q.id}`,
    trackId: params.trackId,
    departmentId: params.departmentId,
    courseId: ACTION_RESEARCH_CURR_COURSE_ID,
    courseName: ACTION_RESEARCH_CURR_COURSE_NAME,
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
    subset: ActionResearchCurrSeedQuestion[],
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
      courseId: ACTION_RESEARCH_CURR_COURSE_ID,
      courseName: ACTION_RESEARCH_CURR_COURSE_NAME,
      bookName: 'البحث الإجرائي (قسم المناهج وطرق التدريس) — الغلاف + ص 2–13',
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

  const tfPart1 = ARC_TF_ALL.slice(0, 36); // Q1–36
  const tfPart2 = ARC_TF_ALL.slice(36); // Q37–73

  const exams: DiplomaExam[] = [
    makeExam(
      'dexm_arc_v1_full_ordered_all',
      `البحث الإجرائي (قسم المناهج) — المذكرة كاملة بالترتيب (${totalCount} سؤالاً)`,
      ACTION_RESEARCH_CURR_QUESTIONS,
      65,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_arc_v1_tf_all',
      `البحث الإجرائي (قسم المناهج) — كل أسئلة الصواب والخطأ (${tfCount} سؤالاً)`,
      ARC_TF_ALL,
      50,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_arc_v1_tf_part_1',
      `صواب وخطأ — الجزء 1 (ص 2–4: س 1 ← 36 · ${tfPart1.length} سؤالاً)`,
      tfPart1,
      25,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_arc_v1_tf_part_2',
      `صواب وخطأ — الجزء 2 (ص 5–8: س 37 ← 73 · ${tfPart2.length} سؤالاً)`,
      tfPart2,
      25,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_arc_v1_mcq_all',
      `البحث الإجرائي (قسم المناهج) — أسئلة الاختيار من متعدد (${mcqCount} سؤالاً)`,
      ARC_MCQ_ALL,
      20,
      false,
      'mcq4'
    ),
    makeExam(
      'dexm_arc_v1_comprehensive_mock',
      `امتحان محاكاة شامل ومخلوط — البحث الإجرائي قسم المناهج (${totalCount} سؤالاً)`,
      ACTION_RESEARCH_CURR_QUESTIONS,
      60,
      true,
      'mixed'
    ),
  ];

  return { course, bankQuestions, exams };
}
