import type {
  DiplomaBankQuestion,
  DiplomaCourse,
  DiplomaExam,
  DiplomaMcqQuestion,
} from '../types';
import {
  SKS_QUESTIONS_PART_1,
  type SubjectKnowledgeSeedQuestion,
  type SubjectKnowledgeTopicKey,
} from './subjectKnowledgePart1';
import { SKS_QUESTIONS_PART_2 } from './subjectKnowledgePart2';

export type { SubjectKnowledgeSeedQuestion, SubjectKnowledgeTopicKey };

export const SUBJECT_KNOWLEDGE_COURSE_ID = 'course_subject_knowledge_skills';
export const SUBJECT_KNOWLEDGE_COURSE_NAME = 'معارف المادة ومهاراتها';

export const SUBJECT_KNOWLEDGE_QUESTIONS: SubjectKnowledgeSeedQuestion[] = [
  ...SKS_QUESTIONS_PART_1,
  ...SKS_QUESTIONS_PART_2,
];

export const SUBJECT_KNOWLEDGE_EXAM_COUNT = 8;

export interface SubjectKnowledgeBundleParams {
  createdByUid: string;
  createdByName: string;
  isOwner: boolean;
  departmentId?: string;
  departmentName?: string;
  allDepartmentIds?: string[];
  trackId?: string;
  publishOfficially?: boolean;
}

export interface SubjectKnowledgeDiplomaBundle {
  course: DiplomaCourse;
  bankQuestions: DiplomaBankQuestion[];
  exams: DiplomaExam[];
}

function toMcqQuestion(q: SubjectKnowledgeSeedQuestion): DiplomaMcqQuestion {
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

export function buildSubjectKnowledgeDiplomaBundle(
  params: SubjectKnowledgeBundleParams
): SubjectKnowledgeDiplomaBundle {
  const now = new Date().toISOString();
  const isPrivate = !params.publishOfficially;
  const deptIds =
    Array.isArray(params.allDepartmentIds) && params.allDepartmentIds.length > 0
      ? params.allDepartmentIds
      : params.departmentId
      ? [params.departmentId]
      : [];

  const totalCount = SUBJECT_KNOWLEDGE_QUESTIONS.length;
  const tfCount = SUBJECT_KNOWLEDGE_QUESTIONS.filter((q) => q.type === 'true_false').length;
  const mcqCount = SUBJECT_KNOWLEDGE_QUESTIONS.filter((q) => q.type === 'mcq').length;

  const course: DiplomaCourse = {
    id: SUBJECT_KNOWLEDGE_COURSE_ID,
    name: SUBJECT_KNOWLEDGE_COURSE_NAME,
    description: `بنك أسئلة معارف المادة ومهاراتها — طلاب الدبلوم العام في التربية (مسار 2 / 431) — مكتبة بايونيرز (د. أحمد ماهر حسن) — ${totalCount} سؤال موضوعي (${tfCount} صواب وخطأ + ${mcqCount} اختيار من متعدد) + 4 أسئلة مقالية نموذجية + لوحات إنفوجرافيك كمبيوتر (16 صورة).`,
    icon: '📚',
    accentColor: '#1E3A8A',
    courseType: 'shared_core',
    isShared: true,
    trackIds: params.isOwner ? [] : params.trackId ? [params.trackId] : [],
    departmentIds: deptIds,
    cohortIds: [],
    librarySections: [
      'الموضوع الأول: المفهوم والعناصر',
      'الموضوع الثاني: خصائص معارف المادة ومهاراتها',
      'الموضوع الثالث: العوامل المؤثرة في الاختيار',
      'الموضوع الرابع: معايير اختيار المحتوى',
      'الموضوع الخامس: إجراءات الاختيار ومبادئ التنظيم',
      'الموضوع السادس: معايير تنظيم المحتوى',
      'الأسئلة المقالية النموذجية (ص 13–14)',
      'اختبر نفسك بعد المذاكرة والمراجعة (ص 15)',
    ],
    sortOrder: 58,
    published: true,
    createdByUid: params.createdByUid,
    createdAt: now,
    updatedAt: now,
  };

  const bankQuestions: DiplomaBankQuestion[] = SUBJECT_KNOWLEDGE_QUESTIONS.map((q) => ({
    id: `dbkq_${q.id}`,
    trackId: params.trackId,
    departmentId: params.departmentId,
    courseId: SUBJECT_KNOWLEDGE_COURSE_ID,
    courseName: SUBJECT_KNOWLEDGE_COURSE_NAME,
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
    subset: SubjectKnowledgeSeedQuestion[],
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
      courseId: SUBJECT_KNOWLEDGE_COURSE_ID,
      courseName: SUBJECT_KNOWLEDGE_COURSE_NAME,
      bookName: 'معارف المادة ومهاراتها — مكتبة بايونيرز (الغلاف + ص 1–15)',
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

  const t12 = SUBJECT_KNOWLEDGE_QUESTIONS.filter(
    (q) => q.topic === 'topic1_concept' || q.topic === 'topic2_characteristics'
  );
  const t34 = SUBJECT_KNOWLEDGE_QUESTIONS.filter(
    (q) => q.topic === 'topic3_factors' || q.topic === 'topic4_selection_criteria'
  );
  const t5 = SUBJECT_KNOWLEDGE_QUESTIONS.filter((q) => q.topic === 'topic5_procedures');
  const t6 = SUBJECT_KNOWLEDGE_QUESTIONS.filter((q) => q.topic === 'topic6_org_criteria');
  const mcqOnly = SUBJECT_KNOWLEDGE_QUESTIONS.filter((q) => q.type === 'mcq');
  const reviewP15 = SUBJECT_KNOWLEDGE_QUESTIONS.filter((q) => q.topic === 'review_p15');

  const mockStep = Math.max(1, Math.floor(totalCount / 35));
  const mockSubset = SUBJECT_KNOWLEDGE_QUESTIONS.filter((_, i) => i % mockStep === 0).slice(0, 35);

  const exams: DiplomaExam[] = [
    makeExam(
      'dexm_sks_v1_full_ordered_all',
      `الامتحان الشامل المرتّب — معارف المادة ومهاراتها (${totalCount} سؤال · ص 1 ← ص 15)`,
      SUBJECT_KNOWLEDGE_QUESTIONS,
      90,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_sks_v1_topics_1_2',
      `الجزء الأول — المفهوم والعناصر والخصائص (الموضوعان 1 و 2 · ${t12.length} سؤال)`,
      t12,
      30,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_sks_v1_topics_3_4',
      `الجزء الثاني — العوامل المؤثرة ومعايير الاختيار (الموضوعان 3 و 4 · ${t34.length} سؤال)`,
      t34,
      30,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_sks_v1_topic_5',
      `الجزء الثالث — إجراءات الاختيار ومبادئ التنظيم (الموضوع 5 · ${t5.length} سؤال)`,
      t5,
      25,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_sks_v1_topic_6',
      `الجزء الرابع — معايير تنظيم المحتوى (الموضوع 6 · ${t6.length} سؤال)`,
      t6,
      25,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_sks_v1_mcq_only',
      `تحدي الاختيار من متعدد الشامل — معارف المادة ومهاراتها (${mcqOnly.length} سؤال)`,
      mcqOnly,
      35,
      false,
      'mcq4'
    ),
    makeExam(
      'dexm_sks_v1_review_p15',
      `تدريب اختبر نفسك بعد المذاكرة والمراجعة (ص 15 · ${reviewP15.length} أسئلة)`,
      reviewP15,
      10,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_sks_v1_comprehensive_mock',
      'نموذج محاكاة سريع — معارف المادة ومهاراتها (35 سؤال شامل)',
      mockSubset,
      25,
      true,
      'mixed'
    ),
  ];

  return { course, bankQuestions, exams };
}
