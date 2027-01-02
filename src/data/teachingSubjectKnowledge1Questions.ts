import type {
  DiplomaBankQuestion,
  DiplomaCourse,
  DiplomaExam,
  DiplomaMcqQuestion,
} from '../types';
import {
  TSK1_QUESTIONS_PART_1,
  type TeachingSubjectKnowledge1SeedQuestion,
  type TeachingSubjectKnowledge1TopicKey,
} from './teachingSubjectKnowledge1Part1';
import { TSK1_QUESTIONS_PART_2 } from './teachingSubjectKnowledge1Part2';

export type { TeachingSubjectKnowledge1SeedQuestion, TeachingSubjectKnowledge1TopicKey };

export const TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID = 'course_teaching_subject_knowledge_1';
export const TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME = 'تدريس معارف ومهارات المادة (1)';

export const TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS: TeachingSubjectKnowledge1SeedQuestion[] = [
  ...TSK1_QUESTIONS_PART_1,
  ...TSK1_QUESTIONS_PART_2,
];

export const TEACHING_SUBJECT_KNOWLEDGE_1_EXAM_COUNT = 7;

export interface TeachingSubjectKnowledge1BundleParams {
  createdByUid: string;
  createdByName: string;
  isOwner: boolean;
  departmentId?: string;
  departmentName?: string;
  allDepartmentIds?: string[];
  trackId?: string;
  publishOfficially?: boolean;
}

export interface TeachingSubjectKnowledge1DiplomaBundle {
  course: DiplomaCourse;
  bankQuestions: DiplomaBankQuestion[];
  exams: DiplomaExam[];
}

function toMcqQuestion(q: TeachingSubjectKnowledge1SeedQuestion): DiplomaMcqQuestion {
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

export function buildTeachingSubjectKnowledge1DiplomaBundle(
  params: TeachingSubjectKnowledge1BundleParams
): TeachingSubjectKnowledge1DiplomaBundle {
  const now = new Date().toISOString();
  const isPrivate = !params.publishOfficially;
  const deptIds =
    Array.isArray(params.allDepartmentIds) && params.allDepartmentIds.length > 0
      ? params.allDepartmentIds
      : params.departmentId
      ? [params.departmentId]
      : [];

  const totalCount = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.length;
  const tfCount = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.filter((q) => q.type === 'true_false').length;
  const mcqCount = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.filter((q) => q.type === 'mcq').length;

  const course: DiplomaCourse = {
    id: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
    name: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME,
    description: `بنك أسئلة تدريس معارف ومهارات المادة (1) — مسار ثاني / معلم الصفوف (4–6) — مكتبة بايونيرز (د. أحمد ماهر حسن) — ${totalCount} سؤال موضوعي (${mcqCount} اختيار من متعدد + ${tfCount} صواب وخطأ فريد) + 3 موضوعات مقالية نموذجية + لوحات إنفوجرافيك كمبيوتر (21 صورة).`,
    icon: '🧭',
    accentColor: '#0F766E',
    courseType: 'shared_core',
    isShared: true,
    trackIds: params.isOwner ? [] : params.trackId ? [params.trackId] : [],
    departmentIds: deptIds,
    cohortIds: [],
    librarySections: [
      'الاختيار من متعدد (ص 1–9 · 40 سؤالاً)',
      'الصواب والخطأ — المجموعة الأولى (ص 10–12)',
      'الصواب والخطأ — المجموعة الثانية (ص 13–14)',
      'الصواب والخطأ — المجموعة الثالثة (ص 15–16)',
      'الأسئلة المقالية النموذجية (ص 17–20)',
    ],
    sortOrder: 62,
    published: true,
    createdByUid: params.createdByUid,
    createdAt: now,
    updatedAt: now,
  };

  const bankQuestions: DiplomaBankQuestion[] = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.map((q) => ({
    id: `dbkq_${q.id}`,
    trackId: params.trackId,
    departmentId: params.departmentId,
    courseId: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
    courseName: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME,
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
    subset: TeachingSubjectKnowledge1SeedQuestion[],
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
      courseId: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
      courseName: TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_NAME,
      bookName: 'تدريس معارف ومهارات المادة (1) — مكتبة بايونيرز (الغلاف + ص 1–20)',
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

  const mcqAll = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.filter((q) => q.type === 'mcq');
  const tfAll = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.filter((q) => q.type === 'true_false');
  const tfPart1 = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.filter((q) => q.topic === 'tf_part_1_p10_p12');
  const tfPart2 = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.filter((q) => q.topic === 'tf_part_2_p13_p14');
  const tfPart3 = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.filter((q) => q.topic === 'tf_part_3_p15_p16');

  const mockStep = Math.max(1, Math.floor(totalCount / 35));
  const mockSubset = TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS.filter((_, i) => i % mockStep === 0).slice(0, 35);

  const exams: DiplomaExam[] = [
    makeExam(
      'dexm_tsk1_v1_full_ordered_all',
      `الامتحان الشامل المرتّب — تدريس معارف ومهارات المادة (1) (${totalCount} سؤال · ص 1 ← ص 16)`,
      TEACHING_SUBJECT_KNOWLEDGE_1_QUESTIONS,
      80,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_tsk1_v1_mcq_all',
      `تحدي الاختيار من متعدد الكامل (ص 1–9 · ${mcqAll.length} سؤال)`,
      mcqAll,
      35,
      false,
      'mcq4'
    ),
    makeExam(
      'dexm_tsk1_v1_tf_all',
      `بنك الصواب والخطأ الكامل (ص 10–16 · ${tfAll.length} سؤال فريد)`,
      tfAll,
      45,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_tsk1_v1_tf_part_1',
      `صواب وخطأ — الجزء الأول (ص 10–12 · ${tfPart1.length} سؤال)`,
      tfPart1,
      25,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_tsk1_v1_tf_part_2',
      `صواب وخطأ — الجزء الثاني (ص 13–14 · ${tfPart2.length} سؤال)`,
      tfPart2,
      20,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_tsk1_v1_tf_part_3',
      `صواب وخطأ — الجزء الثالث (ص 15–16 · ${tfPart3.length} سؤال)`,
      tfPart3,
      20,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_tsk1_v1_comprehensive_mock',
      'نموذج محاكاة سريع — تدريس معارف ومهارات المادة (1) (35 سؤال شامل)',
      mockSubset,
      25,
      true,
      'mixed'
    ),
  ];

  return { course, bankQuestions, exams };
}
