import type {
  DiplomaBankQuestion,
  DiplomaCourse,
  DiplomaExam,
  DiplomaMcqQuestion,
} from '../types';
import {
  SOC_TF_PART_1,
  type SocialPsychologySeedQuestion,
  type SocialPsychologyTopicKey,
} from './socialPsychologyTfPart1';
import { SOC_TF_PART_2 } from './socialPsychologyTfPart2';
import { SOC_MCQ_ALL } from './socialPsychologyMcq';

export type { SocialPsychologySeedQuestion, SocialPsychologyTopicKey };

export const SOCIAL_PSYCHOLOGY_COURSE_ID = 'course_social_psychology';
export const SOCIAL_PSYCHOLOGY_COURSE_NAME = 'علم النفس الاجتماعي';

export const SOCIAL_PSYCHOLOGY_QUESTIONS: SocialPsychologySeedQuestion[] = [
  ...SOC_TF_PART_1,
  ...SOC_TF_PART_2,
  ...SOC_MCQ_ALL,
];

export const SOCIAL_PSYCHOLOGY_EXAM_COUNT = 9;

export interface SocialPsychologyBundleParams {
  createdByUid: string;
  createdByName: string;
  isOwner: boolean;
  departmentId?: string;
  departmentName?: string;
  allDepartmentIds?: string[];
  trackId?: string;
  publishOfficially?: boolean;
}

export interface SocialPsychologyDiplomaBundle {
  course: DiplomaCourse;
  bankQuestions: DiplomaBankQuestion[];
  exams: DiplomaExam[];
}

function toMcqQuestion(q: SocialPsychologySeedQuestion): DiplomaMcqQuestion {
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

export function buildSocialPsychologyDiplomaBundle(
  params: SocialPsychologyBundleParams
): SocialPsychologyDiplomaBundle {
  const now = new Date().toISOString();
  const isPrivate = !params.publishOfficially;
  const deptIds =
    Array.isArray(params.allDepartmentIds) && params.allDepartmentIds.length > 0
      ? params.allDepartmentIds
      : params.departmentId
      ? [params.departmentId]
      : [];

  const totalCount = SOCIAL_PSYCHOLOGY_QUESTIONS.length;
  const tfCount = SOCIAL_PSYCHOLOGY_QUESTIONS.filter((q) => q.type === 'true_false').length;
  const mcqCount = SOCIAL_PSYCHOLOGY_QUESTIONS.filter((q) => q.type === 'mcq').length;

  const course: DiplomaCourse = {
    id: SOCIAL_PSYCHOLOGY_COURSE_ID,
    name: SOCIAL_PSYCHOLOGY_COURSE_NAME,
    description: `مقرر تربوي اختياري — علم النفس الاجتماعي (2026 م · مسار 2 / 431) — مكتبة بايونيرز (د. أحمد ماهر حسن) — ${totalCount} سؤال موضوعي (${tfCount} صواب وخطأ + ${mcqCount} اختيار من متعدد فريد) + 10 أسئلة مقالية نموذجية + لوحات إنفوجرافيك كمبيوتر (26 صورة).`,
    icon: '🧠',
    accentColor: '#6D28D9',
    courseType: 'shared_core',
    isShared: true,
    trackIds: params.isOwner ? [] : params.trackId ? [params.trackId] : [],
    departmentIds: deptIds,
    cohortIds: [],
    librarySections: [
      'صواب وخطأ — الجزء 1 (ص 1–2)',
      'صواب وخطأ — الجزء 2 (ص 3–4)',
      'صواب وخطأ — الجزء 3 (ص 5–6)',
      'صواب وخطأ — الجزء 4 (ص 7–8)',
      'اختيار من متعدد — الجزء 1 (ص 8–12)',
      'اختيار من متعدد — الجزء 2 (ص 13–16)',
      'الأسئلة المقالية العشرة النموذجية (ص 16–25)',
    ],
    sortOrder: 64,
    published: true,
    createdByUid: params.createdByUid,
    createdAt: now,
    updatedAt: now,
  };

  const bankQuestions: DiplomaBankQuestion[] = SOCIAL_PSYCHOLOGY_QUESTIONS.map((q) => ({
    id: `dbkq_${q.id}`,
    trackId: params.trackId,
    departmentId: params.departmentId,
    courseId: SOCIAL_PSYCHOLOGY_COURSE_ID,
    courseName: SOCIAL_PSYCHOLOGY_COURSE_NAME,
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
    subset: SocialPsychologySeedQuestion[],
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
      courseId: SOCIAL_PSYCHOLOGY_COURSE_ID,
      courseName: SOCIAL_PSYCHOLOGY_COURSE_NAME,
      bookName: 'علم النفس الاجتماعي — مقرر تربوي اختياري (الغلاف + ص 1–25)',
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

  const tf1 = SOCIAL_PSYCHOLOGY_QUESTIONS.filter((q) => q.topic === 'tf_part_1_p1_p2');
  const tf2 = SOCIAL_PSYCHOLOGY_QUESTIONS.filter((q) => q.topic === 'tf_part_2_p3_p4');
  const tf3 = SOCIAL_PSYCHOLOGY_QUESTIONS.filter((q) => q.topic === 'tf_part_3_p5_p6');
  const tf4 = SOCIAL_PSYCHOLOGY_QUESTIONS.filter((q) => q.topic === 'tf_part_4_p7_p8');
  const mcq1 = SOCIAL_PSYCHOLOGY_QUESTIONS.filter((q) => q.topic === 'mcq_part_1_p8_p12');
  const mcq2 = SOCIAL_PSYCHOLOGY_QUESTIONS.filter((q) => q.topic === 'mcq_part_2_p13_p16');
  const mcqAll = [...mcq1, ...mcq2];

  const mockStep = Math.max(1, Math.floor(totalCount / 40));
  const mockSubset = SOCIAL_PSYCHOLOGY_QUESTIONS.filter((_, i) => i % mockStep === 0).slice(0, 40);

  const exams: DiplomaExam[] = [
    makeExam(
      'dexm_soc_v1_full_ordered_all',
      `الامتحان الشامل المرتّب — علم النفس الاجتماعي (${totalCount} سؤال · ص 1 ← ص 16)`,
      SOCIAL_PSYCHOLOGY_QUESTIONS,
      120,
      false,
      'mixed'
    ),
    makeExam(
      'dexm_soc_v1_tf_part_1',
      `صواب وخطأ (1) — الماهية والجماعة والمرجعية (ص 1–2 · ${tf1.length} سؤال)`,
      tf1,
      30,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_soc_v1_tf_part_2',
      `صواب وخطأ (2) — المسايرة والتنشئة والوالدية (ص 3–4 · ${tf2.length} سؤال)`,
      tf2,
      35,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_soc_v1_tf_part_3',
      `صواب وخطأ (3) — الاتجاهات والقيادة ونظرياتها (ص 5–6 · ${tf3.length} سؤال)`,
      tf3,
      35,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_soc_v1_tf_part_4',
      `صواب وخطأ (4) — المسؤولية الاجتماعية (ص 7–8 · ${tf4.length} سؤال)`,
      tf4,
      25,
      false,
      'true_false'
    ),
    makeExam(
      'dexm_soc_v1_mcq_all',
      `تحدي الاختيار من متعدد الكامل (ص 8–16 · ${mcqAll.length} سؤال فريد)`,
      mcqAll,
      60,
      false,
      'mcq4'
    ),
    makeExam(
      'dexm_soc_v1_mcq_part_1',
      `اختيار من متعدد (1) — الأساسيات والتربية والاتجاهات (ص 8–12 · ${mcq1.length} سؤال)`,
      mcq1,
      35,
      false,
      'mcq4'
    ),
    makeExam(
      'dexm_soc_v1_mcq_part_2',
      `اختيار من متعدد (2) — القيادة والتماسك والمسايرة (ص 13–16 · ${mcq2.length} سؤال)`,
      mcq2,
      30,
      false,
      'mcq4'
    ),
    makeExam(
      'dexm_soc_v1_comprehensive_mock',
      'نموذج محاكاة سريع — علم النفس الاجتماعي (40 سؤال شامل)',
      mockSubset,
      30,
      true,
      'mixed'
    ),
  ];

  return { course, bankQuestions, exams };
}
