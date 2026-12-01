import {
  ALL_GRADES,
  GRADES_BY_STAGE,
  SUBJECTS,
  SYSTEMS,
  type Announcement,
  type AssistantActionLogEntry,
  type AssistantActionPlan,
  type AssistantAmbiguityPrompt,
  type AssistantBatchAttendanceRow,
  type AssistantBatchPaymentRow,
  type AssistantConflictItem,
  type AssistantExamDraftPayload,
  type AssistantFavoriteCommand,
  type AssistantGeneratedArtifact,
  type AssistantMultiTurnDraft,
  type AssistantPlatformCommandPayload,
  type AssistantStudentDraftPayload,
  type AssistantSuggestedAction,
  type AttendanceRecord,
  type AttendanceStatus,
  type AuditLog,
  type CustomBandItem,
  type CustomPlatformBand,
  type Evaluation,
  type Exam,
  type ExamAttempt,
  type Group,
  type HomeworkSubmission,
  type JoinRequest,
  type LibraryItem,
  type MakeupRequest,
  type Payment,
  type PlatformExpense,
  type PlatformSettings,
  type QuestionBankItem,
  type QuestionItem,
  type ScheduleSlot,
  type Student,
  type StudentQuestion,
} from '../types';
import {
  archiveOrDeleteStudent,
  computeTextSimilarity,
  deleteAnnouncementById,
  deleteExamById,
  deleteGroupById,
  deleteLibraryItemById,
  deletePaymentById,
  deleteQuestionBankItemById,
  deleteScheduleSlot,
  findMatchingGroup,
  findOrCreateSubjectGroups,
  logAudit,
  makeId,
  normalizeArabicCompare,
  saveAnnouncement,
  saveAttendanceBatch,
  saveEvaluation,
  saveExamWithSealedAnswerKey,
  saveGroup,
  saveLibraryItem,
  savePayment,
  saveQuestionBankItem,
  saveScheduleSlot,
  saveSettings,
  saveStudentWithInvites,
  updateJoinRequestStatus,
} from './platformService';
import {
  getPendingSyncOps,
  loadAssistantActionLogs,
  saveAssistantActionLog,
  saveAssistantArtifact,
} from '../lib/offlineSync';

export const ENGINE_STATUS_LABEL = 'مساعد هجين ذكي: Gemini التربوي والتحليلي + محرك تنفيذ محلي بدون إنترنت';

export const STARTER_PROMPTS: string[] = [
  'أضف قسم جديد في المنصة لمتابعة تسليم المذكرات والمراجعات',
  'أضف مادة جديدة باسم التربية الإسلامية أو تصنيف امتحان باسم اختبار أسبوعي',
  'اعرض واقبل طلبات تسجيل الطلاب الجدد المعلقة في بوابة التسجيل',
  'حط الأسئلة التالية في بنك الأسئلة للغة العربية الصف الأول الإعدادي:\n1- ما إعراب كلمة المجتهدون في: نجح المجتهدون؟\n2- صح أم خطأ: علامة رفع الجمع السالم الواو.',
  'لخّص وضع المنصة اليوم: الحصص والغياب والمالية والمهام العاجلة',
  'أضف طالب جديد: محمد طارق في الصف الأول الإعدادي تربية وتعليم عربي ودراسات',
  'سجل حضور: أحمد ومحمد حضروا، علي غايب، خالد حضر وسمّع، إبراهيم اتأخر 10 دقايق',
  'اعمل امتحان عربي 10 أسئلة للصف الأول الإعدادي مع نموذج الإجابة',
];

export const SMART_TEMPLATES: Array<{
  id: string;
  title: string;
  category: string;
  command: string;
}> = [
  {
    id: 'tpl_add_section',
    title: 'إضافة قسم أو بند أو مادة جديدة بالمنصة',
    category: 'توسيع المنصة',
    command: 'أضف قسم جديد في المنصة باسم [اسم القسم] أو أضف مادة جديدة باسم [اسم المادة]',
  },
  {
    id: 'tpl_paste_exam',
    title: 'لصق امتحان ووضعه في قسم الامتحانات',
    category: 'الامتحانات',
    command: 'حط الامتحان ده في قسم الامتحانات للصف [الصف] مادة [المادة] بعنوان [العنوان]:\n1- ...\n2- ...',
  },
  {
    id: 'tpl_paste_bank',
    title: 'لصق أسئلة وحفظها في بنك الأسئلة',
    category: 'بنك الأسئلة',
    command: 'احفظ الأسئلة دي في بنك الأسئلة للصف [الصف] مادة [المادة] درس [الدرس]:\n1- ...\n2- ...',
  },
  {
    id: 'tpl_add_stu',
    title: 'قالب إضافة طالب كامل',
    category: 'الطلاب',
    command: 'أضف طالب: [الاسم] في [الصف] [النظام] مادة [المادة] رقم ولي الأمر [اختياري]',
  },
  {
    id: 'tpl_batch_att',
    title: 'قالب رصد الحضور والتسميع الجماعي',
    category: 'الحضور',
    command: 'سجل حضور مجموعة [اسم المجموعة]: [الأسماء] حضروا، [اسم] غايب، [اسم] حضر وسمّع، [اسم] اتأخر 10 دقايق',
  },
  {
    id: 'tpl_batch_pay',
    title: 'قالب تحصيل مدفوعات متعدد',
    category: 'المالية',
    command: '[اسم1] دفع [المبلغ] جنيه، و[اسم2] سدد الشهر كامل',
  },
  {
    id: 'tpl_summary',
    title: 'حفظ شرح أو ملخص في المكتبة',
    category: 'المكتبة',
    command: 'احفظ الملخص ده في المكتبة قسم [اسم المجلد] للصف [الصف] مادة [المادة]:\n...',
  },
];

export interface AssistantPlatformContext {
  settings: PlatformSettings;
  groups: Group[];
  students: Student[];
  schedule: ScheduleSlot[];
  attendance: AttendanceRecord[];
  evaluations: Evaluation[];
  payments: Payment[];
  expenses: PlatformExpense[];
  libraryItems: LibraryItem[];
  questionBank: QuestionBankItem[];
  exams: Exam[];
  attempts: ExamAttempt[];
  homeworkSubmissions: HomeworkSubmission[];
  joinRequests: JoinRequest[];
  announcements: Announcement[];
  auditLogs: AuditLog[];
  makeupRequests: MakeupRequest[];
  studentQuestions: StudentQuestion[];
  activeSection?: string;
  activeSectionLabel?: string;
  sectionSubAction?: string;
  isOwner?: boolean;
  isSectionPermitted: (section: string) => boolean;
}

export interface ContextualAssistantSuggestion {
  id: string;
  title: string;
  description: string;
  prompt?: string;
  prefillInput?: string;
  badge?: string;
}

const SECTION_ARABIC_NAMES: Record<string, string> = {
  dashboard: 'لوحة القيادة الرئيسية',
  students: 'الطلاب والمجموعات',
  schedule_attendance: 'الجدول والحضور والتقييمات',
  payments: 'المدفوعات والمصروفات',
  library: 'المكتبة التعليمية',
  exams: 'الامتحانات والاختبارات',
  question_bank: 'بنك الأسئلة',
  results: 'النتائج والتقارير',
  ai_assistant: 'المساعد التعليمي للامتحانات',
  announcements: 'الإعلانات والتواصل',
  settings: 'الإعدادات والنسخ الاحتياطي',
};

export function getContextualAssistantSuggestions(ctx: AssistantPlatformContext): {
  sectionId: string;
  sectionLabel: string;
  items: ContextualAssistantSuggestion[];
} {
  const sec = ctx.activeSection || 'dashboard';
  const sectionLabel = ctx.activeSectionLabel || SECTION_ARABIC_NAMES[sec] || 'المنصة الرئيسية';
  const activeStudents = ctx.students.filter((s) => !s.isArchived);
  const pendingJoins = ctx.joinRequests.filter((j) => j.status === 'pending').length;
  const openQuestions = ctx.studentQuestions.filter((q) => q.status === 'open').length;
  const pendingMakeups = ctx.makeupRequests.filter((m) => m.status === 'pending').length;
  const submittedAttempts = ctx.attempts.filter((a) => a.status === 'submitted').length;
  const studentsWithoutGroup = activeStudents.filter((s) => s.groupIds.length === 0).length;
  const unusedBank = ctx.questionBank.filter((q) => (q.usageCount || 0) === 0).length;

  const firstGroup = ctx.groups[0];
  const sampleGrade = firstGroup?.grade || 'الصف الأول الإعدادي';
  const sampleSubject = firstGroup?.subject || ctx.settings.subjects?.[0] || 'اللغة العربية';

  if (sec === 'students') {
    const items: ContextualAssistantSuggestion[] = [
      {
        id: 'ctx_stu_add',
        title: 'إضافة طالب جديد',
        description: 'إضافة طالب وربطه تلقائياً بالمجموعة المناسبة',
        prefillInput: `أضف طالب جديد: [اكتب اسم الطالب] في ${sampleGrade} تربية وتعليم ${sampleSubject} ولي الأمر [الاسم] هاتف [010...]`,
        badge: 'صفحة الطلاب',
      },
      {
        id: 'ctx_stu_group',
        title: 'إنشاء مجموعة جديدة',
        description: 'إضافة مجموعة دراسية برسوم ومواعيد محددة',
        prefillInput: `أنشئ مجموعة جديدة باسم ${sampleGrade} - ${sampleSubject} للصف ${sampleGrade} مادة ${sampleSubject} برسوم 250`,
      },
      ...(pendingJoins > 0
        ? [
            {
              id: 'ctx_stu_joins',
              title: `اعتماد طلبات التسجيل (${pendingJoins})`,
              description: 'عرض وقبول طلبات تسجيل الطلاب المعلقة فوراً',
              prompt: 'اعرض واقبل طلبات تسجيل الطلاب الجدد المعلقة في بوابة التسجيل',
              badge: `${pendingJoins} معلق`,
            },
          ]
        : []),
      ...(studentsWithoutGroup > 0
        ? [
            {
              id: 'ctx_stu_nogrp',
              title: `فحص طلاب بدون مجموعة (${studentsWithoutGroup})`,
              description: 'حصر الطلاب غير المنضمين لأي مجموعة ومعالجتهم',
              prompt: 'اعرض متابعة الأعمال والمهام المتأخرة',
            },
          ]
        : [
            {
              id: 'ctx_stu_top',
              title: 'ترتيب المتفوقين والمتعثرين',
              description: 'تحليل مستويات الطلاب في المجموعات الحالية',
              prompt: 'مين أكتر طلاب متفوقين ومين محتاج متابعة؟',
            },
          ]),
    ];
    return { sectionId: sec, sectionLabel, items };
  }

  if (sec === 'exams') {
    const items: ContextualAssistantSuggestion[] = [
      {
        id: 'ctx_ex_gen',
        title: 'إنشاء امتحان متكامل بالذكاء الاصطناعي',
        description: `توليد امتحان ${sampleSubject} لـ ${sampleGrade} مع نموذج الإجابة`,
        prompt: `اعمل امتحان ${sampleSubject} 10 أسئلة لـ ${sampleGrade} مع نموذج الإجابة`,
        badge: 'الامتحانات',
      },
      {
        id: 'ctx_ex_paste',
        title: 'لصق أسئلة امتحان وحفظه مباشرة',
        description: 'تحويل أسئلة مكتوبة أو منسوخة إلى امتحان منشور/مسودة',
        prefillInput: `ضع الأسئلة التالية في امتحان جديد بعنوان [اسم الامتحان] لمادة ${sampleSubject} ${sampleGrade}:\n1- \n2- `,
      },
      ...(submittedAttempts > 0
        ? [
            {
              id: 'ctx_ex_grade',
              title: `محاولات بانتظار المراجعة (${submittedAttempts})`,
              description: 'مراجعة اختبارات الطلاب المسلمة والدرجات',
              prompt: 'اعرض الامتحانات والمحاولات التي تحتاج تصحيحاً أو مراجعة',
              badge: `${submittedAttempts} جديد`,
            },
          ]
        : []),
      {
        id: 'ctx_ex_cat',
        title: 'إضافة تصنيف امتحان جديد',
        description: 'إضافة تصنيف مثل: اختبار شهري أو تقييم أسبوعي',
        prefillInput: 'أضف تصنيف امتحان جديد باسم اختبار أسبوعي',
      },
    ];
    return { sectionId: sec, sectionLabel, items };
  }

  if (sec === 'question_bank') {
    const items: ContextualAssistantSuggestion[] = [
      {
        id: 'ctx_qb_add',
        title: 'إضافة أسئلة لبنك الأسئلة',
        description: 'لصق أي عدد من الأسئلة لإدراجها مصنفة في البنك',
        prefillInput: `حط الأسئلة التالية في بنك الأسئلة لمادة ${sampleSubject} ${sampleGrade}:\n1- \n2- `,
        badge: `${ctx.questionBank.length} سؤال`,
      },
      {
        id: 'ctx_qb_build',
        title: 'تكوين امتحان من بنك الأسئلة',
        description: `توظيف الأسئلة غير المستخدمة (${unusedBank}) في اختبار جديد`,
        prompt: `اعمل امتحان من بنك الأسئلة في ${sampleSubject} ${sampleGrade} 10 أسئلة`,
      },
      ...(openQuestions > 0
        ? [
            {
              id: 'ctx_qb_sq',
              title: `أسئلة الطلاب المفتوحة (${openQuestions})`,
              description: 'مراجعة استفسارات الطلاب للإجابة عليها أو إضافتها للبنك',
              prompt: 'ما هي استفسارات الطلاب المفتوحة حالياً؟',
              badge: `${openQuestions} مفتوح`,
            },
          ]
        : []),
    ];
    return { sectionId: sec, sectionLabel, items };
  }

  if (sec === 'library') {
    const items: ContextualAssistantSuggestion[] = [
      {
        id: 'ctx_lib_save',
        title: 'حفظ ملخص أو شرح بالمكتبة',
        description: 'تخزين درس أو مراجعة داخل المجلد والصف الصحيح',
        prefillInput: `احفظ هذا الشرح في المكتبة لمادة ${sampleSubject} ${sampleGrade} بعنوان [عنوان الدرس]:\n`,
        badge: `${ctx.libraryItems.length} محتوى`,
      },
      {
        id: 'ctx_lib_folder',
        title: 'إضافة مجلد جديد بالمكتبة',
        description: 'إنشاء مجلد مخصص لتنظيم المذكرات والمراجعات',
        prefillInput: 'أضف مجلد جديد في المكتبة باسم مراجعات ليلة الامتحان',
      },
      {
        id: 'ctx_lib_exam',
        title: 'توليد امتحان من مصادر المكتبة',
        description: 'استخدام دروس المكتبة الفعلية لصياغة اختبار فوري',
        prompt: `اعمل امتحان من المكتبة لمادة ${sampleSubject} ${sampleGrade} 10 أسئلة`,
      },
    ];
    return { sectionId: sec, sectionLabel, items };
  }

  if (sec === 'payments') {
    const items: ContextualAssistantSuggestion[] = [
      {
        id: 'ctx_pay_record',
        title: 'تسجيل دفعة مالية لطالب',
        description: 'قيد سداد مصروفات الشهر لطالب أو عدة طلاب دفعة واحدة',
        prefillInput: 'سجل دفع [اسم الطالب] [المبلغ] جنيه لشهر الحالي',
        badge: 'المالية',
      },
      {
        id: 'ctx_pay_due',
        title: 'حصر المتأخرين وإجمالي التحصيل',
        description: 'عرض المصروفات والإيرادات والطلاب غير المسددين هذا الشهر',
        prompt: 'إجمالي الإيرادات والمصروفات الشهر ده ومين مادفعش؟',
      },
      {
        id: 'ctx_pay_report',
        title: 'إنشاء تقرير مالي جاهز للطباعة',
        description: 'تصدير كشف حساب Excel / Word / A4 للشهر الحالي',
        prompt: 'اعمل تقرير مالي مفصل للشهر الحالي',
      },
    ];
    return { sectionId: sec, sectionLabel, items };
  }

  if (sec === 'schedule_attendance') {
    const items: ContextualAssistantSuggestion[] = [
      {
        id: 'ctx_att_mark',
        title: 'رصد الحضور والتسميع برسالة واحدة',
        description: 'سجل الحاضرين والغائبين والمتأخرين والتسميع دفعة واحدة',
        prefillInput: 'سجل حضور: [أسماء الحاضرين] حضروا، [الاسم] غايب، [الاسم] حضر وسمّع',
        badge: 'الحضور والجدول',
      },
      {
        id: 'ctx_att_today',
        title: 'عرض جدول حصص اليوم وبكرة',
        description: 'مواعيد المجموعات المجدولة وملخص حضور اليوم',
        prompt: 'إيه جدول حصص اليوم وبكرة؟',
      },
      {
        id: 'ctx_att_slot',
        title: 'إضافة ميعاد حصة جديد',
        description: 'إدراج حصة جديدة في الجدول الأسبوعي للمنصة',
        prefillInput: `أضف حصة جديدة يوم السبت الساعة 16:00 لمجموعة ${firstGroup?.name || sampleGrade}`,
      },
      ...(pendingMakeups > 0
        ? [
            {
              id: 'ctx_att_mkp',
              title: `طلبات التعويض المعلقة (${pendingMakeups})`,
              description: 'مراجعة طلبات تعويض الحصص المقدمة من الطلاب',
              prompt: 'اعرض حالة الحضور وطلبات التعويض اليوم',
              badge: `${pendingMakeups} معلق`,
            },
          ]
        : []),
    ];
    return { sectionId: sec, sectionLabel, items };
  }

  if (sec === 'results') {
    return {
      sectionId: sec,
      sectionLabel,
      items: [
        {
          id: 'ctx_res_top',
          title: 'تحليل المتفوقين والضعاف',
          description: 'فرز درجات الامتحانات لتحديد المتفوقين ومن يحتاج دعم',
          prompt: 'مين أكتر طلاب متفوقين ومين محتاج متابعة؟',
          badge: 'التقارير',
        },
        {
          id: 'ctx_res_rep',
          title: 'إصدار تقرير تقييم شامل',
          description: 'توليد تقرير جاهز للتصدير والطباعة لجميع المجموعات',
          prompt: 'اعمل تقرير شامل لأداء الطلاب والامتحانات',
        },
        {
          id: 'ctx_res_wa',
          title: 'تجهيز رسالة واتساب لولي أمر',
          description: 'صياغة رسالة متابعة احترافية بمستوى الطالب',
          prefillInput: 'اكتب رسالة واتساب لولي أمر الطالب [اسم الطالب]',
        },
      ],
    };
  }

  if (sec === 'announcements') {
    return {
      sectionId: sec,
      sectionLabel,
      items: [
        {
          id: 'ctx_ann_new',
          title: 'صياغة ونشر إعلان فوري',
          description: 'إرسال تنبيه أو موعد امتحان لبوابة الطلاب وأولياء الأمور',
          prefillInput: 'انشر إعلان جديد بعنوان [العنوان] ومحتوى: [نص الإعلان]',
          badge: 'الإعلانات',
        },
        {
          id: 'ctx_ann_abs',
          title: 'كشف المتكرر غيابهم للتنبيه',
          description: 'مراجعة حالات الغياب لإرسال إشعارات المتابعة',
          prompt: 'اعرض متابعة الأعمال والمهام المتأخرة',
        },
      ],
    };
  }

  if (sec === 'settings') {
    return {
      sectionId: sec,
      sectionLabel,
      items: [
        {
          id: 'ctx_set_band',
          title: 'إضافة قسم أو بند جديد بالمنصة',
          description: 'توسيع أقسام المنصة أو إضافة مادة أو مرحلة جديدة',
          prefillInput: 'أضف قسم جديد في المنصة باسم [اسم القسم]',
          badge: 'الإعدادات',
        },
        {
          id: 'ctx_set_audit',
          title: 'فحص سلامة وتعارضات البيانات',
          description: 'اكتشاف السجلات المكررة أو الطلاب بدون مجموعات',
          prompt: 'اعرض متابعة الأعمال والمهام المتأخرة',
        },
      ],
    };
  }

  return {
    sectionId: sec,
    sectionLabel,
    items: [
      {
        id: 'ctx_dash_sum',
        title: 'ملخص تشغيل اليوم الكامل',
        description: 'حصص اليوم، الحضور، التحصيل المالي، والمهام العاجلة',
        prompt: 'لخّص وضع المنصة اليوم: الحصص والغياب والمالية والمهام العاجلة',
        badge: 'ملخص حي',
      },
      {
        id: 'ctx_dash_stu',
        title: 'إضافة طالب جديد بسرعة',
        description: 'إدراج طالب في الصف والمجموعة بسطر واحد',
        prefillInput: `أضف طالب جديد: [اسم الطالب] في ${sampleGrade} تربية وتعليم ${sampleSubject}`,
      },
      {
        id: 'ctx_dash_exam',
        title: 'إنشاء اختبار ذكي بالحل',
        description: 'توليد امتحان فوري جاهز للطباعة والنشر',
        prompt: `اعمل امتحان ${sampleSubject} 10 أسئلة لـ ${sampleGrade} مع نموذج الإجابة`,
      },
      {
        id: 'ctx_dash_band',
        title: 'إضافة قسم أو بند جديد',
        description: 'إضافة بند مخصص أو مادة أو تصنيف بالمنصة',
        prefillInput: 'أضف قسم جديد في المنصة لمتابعة تسليم المذكرات والمراجعات',
      },
    ],
  };
}

export interface AssistantLocalStatePatch {
  students?: Student[];
  groups?: Group[];
  attendance?: AttendanceRecord[];
  evaluations?: Evaluation[];
  payments?: Payment[];
  exams?: Exam[];
  libraryItems?: LibraryItem[];
  questionBank?: QuestionBankItem[];
  settings?: PlatformSettings;
  joinRequests?: JoinRequest[];
  announcements?: Announcement[];
  schedule?: ScheduleSlot[];
}

export interface AssistantTurnOutput {
  replyText: string;
  engineSource?: 'local_rules' | 'local_analytics' | 'gemini_ai';
  plan?: AssistantActionPlan;
  ambiguities?: AssistantAmbiguityPrompt[];
  artifact?: AssistantGeneratedArtifact;
  suggestedActions?: AssistantSuggestedAction[];
  tablePreview?: { title: string; columns: string[]; rows: string[][] };
  nextDraft?: AssistantMultiTurnDraft | null;
}

// ---------- Arabic & Egyptian Colloquial Normalization ----------

const ARABIC_WORD_NUMBERS: Record<string, number> = {
  صفر: 0,
  واحد: 1,
  واحدة: 1,
  حصة: 1,
  اثنين: 2,
  اتنين: 2,
  تنين: 2,
  ثلاثة: 3,
  تلاتة: 3,
  تلات: 3,
  أربعة: 4,
  اربعة: 4,
  اربع: 4,
  خمسة: 5,
  خمس: 5,
  ستة: 6,
  ست: 6,
  سبعة: 7,
  سبع: 7,
  ثمانية: 8,
  تمانية: 8,
  تمن: 8,
  تسعة: 9,
  تسع: 9,
  عشرة: 10,
  عشر: 10,
  خمسطاشر: 15,
  خمسةعشر: 15,
  عشرين: 20,
  عشرون: 20,
  تلاتين: 30,
  ثلاثين: 30,
  ثلاثون: 30,
  اربعين: 40,
  خمسين: 50,
  مية: 100,
  مائة: 100,
  ميتين: 200,
  ربع: 15,
  نص: 30,
  نصف: 30,
};

export function normalizeDigitsAndDialect(input: string): string {
  const eastern = '٠١٢٣٤٥٦٧٨٩';
  const persian = '۰۱۲۳۴۵۶۷۸۹';
  let out = String(input || '').trim();
  out = out.replace(/[٠-٩]/g, (d) => String(eastern.indexOf(d)));
  out = out.replace(/[۰-۹]/g, (d) => String(persian.indexOf(d)));
  // Normalize common colloquial variants safely for parsing
  return out
    .replace(/\u0640/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

function extractNumericNear(text: string, fallback = 0): number {
  const norm = normalizeDigitsAndDialect(text);
  const direct = norm.match(/\d+/);
  if (direct) return Number(direct[0]);
  const words = norm.split(/\s+/);
  for (const w of words) {
    const clean = w.replace(/ة$/, 'ه');
    for (const [k, v] of Object.entries(ARABIC_WORD_NUMBERS)) {
      if (clean === k || normalizeArabicCompare(w) === normalizeArabicCompare(k)) {
        return v;
      }
    }
  }
  return fallback;
}

function detectGrade(text: string): { grade?: string; stage?: string } {
  const n = normalizeArabicCompare(normalizeDigitsAndDialect(text));
  const patterns: Array<{ keys: string[]; grade: string; stage: string }> = [
    { keys: ['kg 1', 'kg1', 'تمهيدي اول', 'كي جي 1', 'روضة اولى'], grade: 'KG 1 (المستوى الأول)', stage: 'رياض الأطفال (KG)' },
    { keys: ['kg 2', 'kg2', 'تمهيدي ثاني', 'كي جي 2', 'روضة ثانية'], grade: 'KG 2 (المستوى الثاني)', stage: 'رياض الأطفال (KG)' },
    { keys: ['اول ابتدائي', 'اولي ابتدائي', '1 ابتدائي', 'الصف الاول الابتدائي', 'سنه اولي ابتدائي'], grade: 'الصف الأول الابتدائي', stage: 'المرحلة الابتدائية' },
    { keys: ['ثاني ابتدائي', 'تاني ابتدائي', 'تانيه ابتدائي', '2 ابتدائي', 'الصف الثاني الابتدائي'], grade: 'الصف الثاني الابتدائي', stage: 'المرحلة الابتدائية' },
    { keys: ['ثالث ابتدائي', 'تالت ابتدائي', 'تالته ابتدائي', '3 ابتدائي', 'الصف الثالث الابتدائي'], grade: 'الصف الثالث الابتدائي', stage: 'المرحلة الابتدائية' },
    { keys: ['رابع ابتدائي', 'رابعه ابتدائي', '4 ابتدائي', 'الصف الرابع الابتدائي', 'سنه رابعه', 'رابعه'], grade: 'الصف الرابع الابتدائي', stage: 'المرحلة الابتدائية' },
    { keys: ['خامس ابتدائي', 'خامسه ابتدائي', '5 ابتدائي', 'الصف الخامس الابتدائي', 'سنه خامسه', 'خامسه'], grade: 'الصف الخامس الابتدائي', stage: 'المرحلة الابتدائية' },
    { keys: ['سادس ابتدائي', 'سادسه ابتدائي', '6 ابتدائي', 'الصف السادس الابتدائي', 'سنه سادسه', 'سادسه'], grade: 'الصف السادس الابتدائي', stage: 'المرحلة الابتدائية' },
    { keys: ['اول اعدادي', 'اولي اعدادي', '1 اعدادي', 'الصف الاول الاعدادي', 'الاول الاعدادي'], grade: 'الصف الأول الإعدادي', stage: 'المرحلة الإعدادية' },
    { keys: ['ثاني اعدادي', 'تاني اعدادي', 'تانيه اعدادي', '2 اعدادي', 'الصف الثاني الاعدادي', 'الثاني الاعدادي'], grade: 'الصف الثاني الإعدادي', stage: 'المرحلة الإعدادية' },
    { keys: ['ثالث اعدادي', 'تالت اعدادي', 'تالته اعدادي', '3 اعدادي', 'الصف الثالث الاعدادي', 'الثالث الاعدادي', 'الشهاده الاعداديه'], grade: 'الصف الثالث الإعدادي', stage: 'المرحلة الإعدادية' },
    { keys: ['اول ثانوي', 'اولي ثانوي', '1 ثانوي', 'الصف الاول الثانوي', 'الاول الثانوي'], grade: 'الصف الأول الثانوي', stage: 'المرحلة الثانوية' },
    { keys: ['ثاني ثانوي', 'تاني ثانوي', 'تانيه ثانوي', '2 ثانوي', 'الصف الثاني الثانوي', 'الثاني الثانوي'], grade: 'الصف الثاني الثانوي', stage: 'المرحلة الثانوية' },
    { keys: ['ثالث ثانوي', 'تالت ثانوي', 'تالته ثانوي', '3 ثانوي', 'الصف الثالث الثانوي', 'الثالث الثانوي', 'ثانويه عامه', 'الثانويه العامه', 'بكالوريا'], grade: 'الصف الثالث الثانوي', stage: 'المرحلة الثانوية' },
    { keys: ['دبلومه تربويه تخصصيه', 'دبلومة تربوية تخصصية', 'دبلومه مهنيه', 'دبلومة مهنية'], grade: 'الدبلومة التربوية التخصصية / المهنية', stage: 'الدبلومة التربوية (التربوي)' },
    { keys: ['مسار التربوي', 'التربوي والاساليب'], grade: 'دبلومة تربوية - مسار التربوي والأساليب', stage: 'الدبلومة التربوية (التربوي)' },
    { keys: ['دبلومه تربويه', 'دبلومة تربوية', 'الدبلومه التربويه', 'الدبلومة التربوية', 'تبع التربوي', 'طالب تربوي', 'التربوي', 'تربوي', 'دبلومه'], grade: 'الدبلومة التربوية العامة (نظام السنة الواحدة)', stage: 'الدبلومة التربوية (التربوي)' },
  ];

  for (const item of patterns) {
    for (const k of item.keys) {
      if (n.includes(normalizeArabicCompare(k))) {
        return { grade: item.grade, stage: item.stage };
      }
    }
  }
  return {};
}

function detectSystem(text: string): string | undefined {
  const n = normalizeArabicCompare(text);
  if (n.includes('ازهر')) return 'الأزهر الشريف';
  if (n.includes('تربيه وتعليم') || n.includes('تعليم') || n.includes('عربي عام')) return 'التربية والتعليم';
  if (n.includes('دبلوم') || n.includes('تربوي')) return 'الدبلومة التربوية';
  if (n.includes('بكالوريا')) return 'البكالوريا';
  if (n.includes('ثانويه عامه') || n.includes('ثانوي عام')) return 'الثانوية العامة';
  return undefined;
}

function detectSubjects(text: string, customSubjects: string[] = []): string[] {
  const n = normalizeArabicCompare(text);
  const found: string[] = [];
  if (n.includes('عربي') || n.includes('لغه عربيه') || n.includes('نحو') || n.includes('بلاغه') || n.includes('نصوص') || n.includes('قراءه')) {
    found.push('اللغة العربية');
  }
  if (n.includes('دراسات') || n.includes('جغرافيا')) {
    found.push('الدراسات الاجتماعية');
  }
  if (n.includes('تاريخ')) {
    found.push('التاريخ');
  }
  if (n.includes('تربوي') || n.includes('دبلوم') || n.includes('مناهج') || n.includes('اصول تربيه') || n.includes('علم نفس تربوي')) {
    found.push('التربوي');
  }
  const knownUnsupported = ['كيمياء', 'فيزياء', 'احياء', 'انجليزي', 'فرنساوي', 'رياضيات', 'علوم'];
  for (const u of knownUnsupported) {
    if (n.includes(normalizeArabicCompare(u))) {
      found.push(u);
    }
  }
  for (const cs of customSubjects) {
    if (!found.includes(cs) && n.includes(normalizeArabicCompare(cs))) {
      found.push(cs);
    }
  }
  return Array.from(new Set(found));
}

export function strictMatchGroupForStudent(
  groups: Group[],
  grade: string,
  system: string,
  subject: string
): Group | undefined {
  const active = groups.filter((g) => g.status === 'active');
  // Secondary History rule: matches by system + subject inside Secondary Stage
  if (subject === 'التاريخ' && GRADES_BY_STAGE['المرحلة الثانوية'].includes(grade)) {
    const exact = active.find(
      (g) => g.subject === 'التاريخ' && (!system || g.system === system)
    );
    if (exact) return exact;
    return undefined;
  }

  // Prep Arabic rule: distinguish Azhar vs Education strictly if system given
  if (subject === 'اللغة العربية' && GRADES_BY_STAGE['المرحلة الإعدادية'].includes(grade)) {
    if (system) {
      return active.find((g) => g.grade === grade && g.subject === subject && g.system === system);
    }
    const candidates = active.filter((g) => g.grade === grade && g.subject === subject);
    return candidates.length === 1 ? candidates[0] : undefined;
  }

  // Educational Diploma rule: match exact grade first, then any active التربوي group
  if (subject === 'التربوي') {
    const exactGrade = active.find((g) => g.subject === 'التربوي' && g.grade === grade);
    if (exactGrade) return exactGrade;
    return active.find((g) => g.subject === 'التربوي');
  }

  // Exact match (Grade + Subject, and System if provided)
  if (system) {
    const exactSys = active.find((g) => g.grade === grade && g.subject === subject && g.system === system);
    if (exactSys) return exactSys;
  }
  return active.find((g) => g.grade === grade && g.subject === subject);
}

// ---------- Name Matching Helper ----------

export function matchStudentByToken(
  token: string,
  students: Student[],
  preferredGroupId?: string
): {
  exact?: Student;
  ambiguous: Student[];
  unmatched: boolean;
} {
  const cleanToken = normalizeArabicCompare(
    token
      .replace(/^(?:الطالب|الطالبة|الطلاب|طالب|طالبة)\s+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
  if (!cleanToken || cleanToken.length < 2) {
    return { ambiguous: [], unmatched: true };
  }

  const active = students.filter((s) => !s.isArchived);
  const pool =
    preferredGroupId && active.some((s) => s.groupIds.includes(preferredGroupId))
      ? active.filter((s) => s.groupIds.includes(preferredGroupId))
      : active;

  // 1. Exact full name match
  const fullMatches = pool.filter((s) => normalizeArabicCompare(s.fullName) === cleanToken);
  if (fullMatches.length === 1) return { exact: fullMatches[0], ambiguous: [], unmatched: false };
  if (fullMatches.length > 1) return { ambiguous: fullMatches, unmatched: false };

  // 2. Token words prefix/part match
  const queryWords = cleanToken.split(' ').filter(Boolean);
  const prefixMatches = pool.filter((s) => {
    const nameWords = normalizeArabicCompare(s.fullName).split(' ').filter(Boolean);
    if (queryWords.length === 1) {
      return nameWords[0] === queryWords[0];
    }
    return queryWords.every((qw, idx) => nameWords[idx]?.startsWith(qw) || nameWords.includes(qw));
  });

  if (prefixMatches.length === 1) {
    return { exact: prefixMatches[0], ambiguous: [], unmatched: false };
  }
  if (prefixMatches.length > 1) {
    return { ambiguous: prefixMatches.slice(0, 6), unmatched: false };
  }

  // 3. Fallback search across all active students if preferredGroup had none
  if (pool !== active) {
    return matchStudentByToken(token, active);
  }

  // 4. Fuzzy similarity >= 0.7
  const fuzzy = active
    .map((s) => ({ s, score: computeTextSimilarity(s.fullName, cleanToken) }))
    .filter((x) => x.score >= 0.65)
    .sort((a, b) => b.score - a.score);

  if (fuzzy.length === 1) return { exact: fuzzy[0].s, ambiguous: [], unmatched: false };
  if (fuzzy.length > 1) return { ambiguous: fuzzy.slice(0, 5).map((x) => x.s), unmatched: false };

  return { ambiguous: [], unmatched: true };
}

// ---------- Batch Attendance & Recitation Parser ----------

function splitCompoundAttendanceClauses(rawText: string): string[] {
  let cleaned = normalizeDigitsAndDialect(rawText)
    .replace(/^(?:سجل|رصد|احفظ|اعمل|تسجيل)\s+(?:حضور|غياب|تسميع|تقييم)?(?:\s+اليوم)?[:\s-]*/i, '')
    .trim();

  // Protect "وما سمعش" / "و سمّع" inside one student phrase before splitting on comma/period or "، و"
  cleaned = cleaned
    .replace(/،\s*و\s*/g, ' ، ')
    .replace(/\.\s*/g, ' ، ')
    .replace(/\n+/g, ' ، ');

  // Split when " و " precedes a new name before another status verb/phrase
  const segments = cleaned
    .split(/[،,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Also split segments like "احمد حضر و علي غاب"
  const finalClauses: string[] = [];
  for (const seg of segments) {
    const splitByConjunction = seg.split(
      /\s+و(?=[أ-ي]+\s+(?:حضر|غاب|غايب|غائب|اتأخر|اتاخر|متأخر|متاخر|دفع|سدد|حول|معذور))/
    );
    for (const part of splitByConjunction) {
      if (part.trim()) finalClauses.push(part.trim());
    }
  }
  return finalClauses;
}

function parseAttendanceClause(
  clause: string,
  students: Student[],
  groups: Group[],
  existingAttendance: AttendanceRecord[],
  dateIso: string,
  preferredGroupId?: string
): AssistantBatchAttendanceRow[] {
  const norm = normalizeArabicCompare(clause);

  // Detect explicit status
  let status: AttendanceStatus | undefined;
  let lateMinutes: number | undefined;
  if (norm.includes('اتاخر') || norm.includes('تاخير') || norm.includes('متاخر')) {
    status = 'late';
    const minsMatch = normalizeDigitsAndDialect(clause).match(/(\d+|عشر[هة]?|خمس[هة]?|ربع|نص|تلت)\s*(?:دقيق|دقائق|دقايق|ساع)/);
    lateMinutes = minsMatch ? extractNumericNear(minsMatch[1], 10) : extractNumericNear(clause, 10) || 10;
  } else if (norm.includes('غاب') || norm.includes('غايب') || norm.includes('غائب') || norm.includes('ما جاش') || norm.includes('محضرش')) {
    status = 'absent';
  } else if (norm.includes('معذور') || norm.includes('بعذر') || norm.includes('مستأذن') || norm.includes('مستاذن')) {
    status = 'excused';
  } else if (norm.includes('حضر') || norm.includes('موجود') || norm.includes('جه')) {
    status = 'present';
  }

  // Strict explicit-only Recitation extraction (never assumed if omitted!)
  let recitation: string | undefined;
  let recitationExplicit = false;
  if (norm.includes('ما سمعش') || norm.includes('لم يسمع') || norm.includes('مسمعش') || norm.includes('ماسمعش')) {
    recitation = 'لم يسمع';
    recitationExplicit = true;
  } else if (norm.includes('سمع') || norm.includes('تسميع')) {
    recitationExplicit = true;
    if (norm.includes('ضعيف')) recitation = 'ضعيف';
    else if (norm.includes('مقبول')) recitation = 'مقبول';
    else if (norm.includes('جيد جدا')) recitation = 'جيد جداً';
    else if (norm.includes('جيد')) recitation = 'جيد';
    else recitation = 'ممتاز / تم التسميع';
  }

  // Strict explicit-only Homework extraction (completely separate from recitation & attendance)
  let homework: string | undefined;
  let homeworkExplicit = false;
  if (norm.includes('ما حلش الواجب') || norm.includes('لم يحل الواجب') || norm.includes('واجب ناقص') || norm.includes('بدون واجب')) {
    homework = 'لم يحل';
    homeworkExplicit = true;
  } else if (norm.includes('حل الواجب') || norm.includes('عمل الواجب') || norm.includes('واجب ممتاز') || norm.includes('واجب كامل')) {
    homework = 'مكتمل';
    homeworkExplicit = true;
  }

  // Extract names from the prefix before the first status/action keyword
  const actionKeywordRegex = /\s+(?:حضر(?:وا)?|غاب(?:وا)?|غايب(?:ين)?|غائب(?:ين)?|ما\s*جاش|محضرش|ات[أا]خر(?:وا)?|مت[أا]خر(?:ين)?|معذور|بعذر|سمّ?ع|تسميع|ما\s*سمعش|لم\s*يسمع|حل\s*الواجب|ما\s*حلش)/i;
  const rawNormalizedClause = normalizeDigitsAndDialect(clause);
  const splitIdx = rawNormalizedClause.search(actionKeywordRegex);
  const namePart = splitIdx > 0 ? rawNormalizedClause.slice(0, splitIdx).trim() : rawNormalizedClause;

  // Support multi-student list like "أحمد ومحمد ومحمود"
  const rawNames = namePart
    .split(/\s+و\s*|\s*و(?=[أ-ي]{2,})/g)
    .map((n) => n.replace(/^و/, '').trim())
    .filter((n) => n.length >= 2 && !['اليوم', 'امس', 'كلهم', 'المجموعه'].includes(normalizeArabicCompare(n)));

  const namesList = rawNames.length > 0 ? rawNames : [namePart];
  const rows: AssistantBatchAttendanceRow[] = [];

  for (const rawName of namesList) {
    const match = matchStudentByToken(rawName, students, preferredGroupId);
    const stu = match.exact;
    const grpId = preferredGroupId || stu?.groupIds[0] || groups[0]?.id || '';
    const grp = groups.find((g) => g.id === grpId);

    const existingConflict = stu
      ? existingAttendance.find((a) => a.studentId === stu.id && a.date === dateIso && a.groupId === grpId)
      : undefined;

    rows.push({
      rowId: makeId('att_row'),
      rawName,
      matchedStudentId: stu?.id,
      matchedStudentName: stu?.fullName,
      ambiguousCandidates: match.ambiguous.map((c) => ({ id: c.id, fullName: c.fullName, grade: c.grade })),
      unmatched: match.unmatched,
      groupId: grpId,
      groupName: grp?.name || 'غير محدد',
      date: dateIso,
      status: status || 'present',
      lateMinutes,
      recitation: recitationExplicit ? recitation : undefined,
      recitationExplicit,
      homework: homeworkExplicit ? homework : undefined,
      homeworkExplicit,
      conflictWarning: existingConflict
        ? `مسجل مسبقاً بتاريخ ${dateIso} (${existingConflict.status})`
        : undefined,
    });
  }

  return rows;
}

// ---------- Batch Payment Parser ----------

function parseBatchPayments(
  rawText: string,
  students: Student[],
  groups: Group[],
  existingPayments: Payment[]
): AssistantBatchPaymentRow[] {
  const normText = normalizeDigitsAndDialect(rawText);
  const todayIso = new Date().toISOString().slice(0, 10);
  const monthKey = todayIso.slice(0, 7);

  const method = normText.includes('فودافون')
    ? 'فودافون كاش'
    : normText.includes('انستاباي')
    ? 'إنستاباي'
    : normText.includes('تحويل')
    ? 'تحويل بنكي'
    : 'نقدي';

  const clauses = normText
    .replace(/^(?:سجل|استلام|تحصيل|اضف)\s*(?:دفع|دفعات|مدفوعات|مبالغ)?[:\s-]*/i, '')
    .replace(/،\s*و\s*/g, ' ، ')
    .split(/[،,;.\n]+|\s+و(?=[أ-ي]+\s+(?:دفع|سدد|حول))/g)
    .map((s) => s.trim())
    .filter(Boolean);

  const rows: AssistantBatchPaymentRow[] = [];

  for (const clause of clauses) {
    const payVerbIdx = clause.search(/\s+(?:دفع|سدد|حول|سلم)(?=\s|$|[،,])/);
    const rawName = (payVerbIdx > 0 ? clause.slice(0, payVerbIdx) : clause.split(/\d+/)[0] || '').trim();
    if (!rawName || rawName.length < 2) continue;

    const match = matchStudentByToken(rawName, students);
    const stu = match.exact;
    const stuGroup = stu ? groups.find((g) => stu.groupIds.includes(g.id)) : undefined;
    const requiredAmount = Number(stu?.monthlyFee || stuGroup?.monthlyFee || 250);

    const isFullSettlementExplicit =
      clause.includes('كامل') || clause.includes('الشهر كامل') || clause.includes('خالص');

    const numMatch = clause.match(/(\d+(?:\.\d+)?)/);
    let amount = numMatch ? Number(numMatch[1]) : 0;
    if (amount === 0 && isFullSettlementExplicit) {
      amount = requiredAmount;
    }

    const existingMonthPay = stu
      ? existingPayments.find((p) => p.studentId === stu.id && p.monthKey === monthKey)
      : undefined;

    const dupWarning =
      stu && existingPayments.some((p) => p.studentId === stu.id && p.monthKey === monthKey && Number(p.paidAmount) === amount)
        ? `توجد دفعة مطابقة (${amount} ج.م) مسجلة لنفس الشهر (${monthKey})`
        : existingMonthPay
        ? `مسجل مسبقاً للشهر ${monthKey}: ${existingMonthPay.paidAmount} ج.م (${existingMonthPay.status})`
        : undefined;

    rows.push({
      rowId: makeId('pay_row'),
      rawName,
      matchedStudentId: stu?.id,
      matchedStudentName: stu?.fullName,
      ambiguousCandidates: match.ambiguous.map((c) => ({ id: c.id, fullName: c.fullName, grade: c.grade })),
      unmatched: match.unmatched,
      amount,
      requiredAmount,
      monthKey,
      paymentDate: todayIso,
      method,
      isFullSettlementExplicit,
      duplicateWarning: dupWarning,
      notes: `تسجيل بواسطة المساعد المحلي${isFullSettlementExplicit ? ' · سداد كامل صريح' : ''}`,
    });
  }

  return rows;
}

// ---------- Local Source-Grounded Exam / Summary / Worksheet Builder ----------

function extractFactSentences(text: string): string[] {
  return String(text || '')
    .split(/[\n.!؟؛]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18 && s.length <= 240);
}

function buildQuestionsStrictlyFromLocalData(params: {
  libraryItems: LibraryItem[];
  questionBank: QuestionBankItem[];
  grade: string;
  subject: string;
  unit: string;
  lesson: string;
  questionCount: number;
  kind: AssistantExamDraftPayload['kind'];
}): {
  questions: Array<QuestionItem & { correctAnswer: string; explanation: string }>;
  sourceLibraryIds: string[];
  missingTopicsNotice?: string;
  reviewNotes: string[];
  bodyMarkdown?: string;
} {
  const { libraryItems, questionBank, grade, subject, unit, lesson, questionCount, kind } = params;
  const nUnit = normalizeArabicCompare(unit);
  const nLesson = normalizeArabicCompare(lesson);
  const nGrade = normalizeArabicCompare(grade);
  const nSubject = normalizeArabicCompare(subject);

  const matchingLib = libraryItems.filter((item) => {
    const gradeOk = !grade || normalizeArabicCompare(item.grade) === nGrade || item.grade === 'عام';
    const subjOk = !subject || normalizeArabicCompare(item.subject) === nSubject;
    if (!gradeOk || !subjOk) return false;
    if (!nUnit && !nLesson) return true;
    const hay = normalizeArabicCompare(`${item.title} ${item.unit || ''} ${item.lesson || ''} ${item.extractedText}`);
    return (nUnit && hay.includes(nUnit)) || (nLesson && hay.includes(nLesson));
  });

  const matchingBank = questionBank.filter((q) => {
    const gradeOk = !grade || normalizeArabicCompare(q.grade) === nGrade;
    const subjOk = !subject || normalizeArabicCompare(q.subject) === nSubject;
    if (!gradeOk || !subjOk) return false;
    if (!nUnit && !nLesson) return true;
    const hay = normalizeArabicCompare(`${q.unit || ''} ${q.lesson || ''} ${q.prompt}`);
    return (nUnit && hay.includes(nUnit)) || (nLesson && hay.includes(nLesson));
  });

  const seenPrompts = new Set<string>();
  const collected: Array<QuestionItem & { correctAnswer: string; explanation: string }> = [];

  // Summary / Revision document builder directly from local library texts
  if (kind === 'summary' || kind === 'revision') {
    if (matchingLib.length === 0 && matchingBank.length === 0) {
      return {
        questions: [],
        sourceLibraryIds: [],
        missingTopicsNotice: `لا تتوفر مصادر نصية في المكتبة التعليمية أو بنك الأسئلة لـ ${subject} (${grade})${unit ? ` — ${unit}` : ''}${lesson ? ` — ${lesson}` : ''}. يرجى رفع نص الدرس أولاً ولن يتم تأليف معلومات خارج المنهج.`,
        reviewNotes: ['لم يُعثر على محتوى محلي مطابق — تم الامتناع عن تأليف حقائق غير موثقة.'],
      };
    }
    const bullets: string[] = [];
    for (const src of matchingLib) {
      bullets.push(`### المصدر: ${src.title}${src.lesson ? ` (${src.lesson})` : ''}`);
      const sentences = extractFactSentences(src.extractedText).slice(0, 10);
      if (sentences.length === 0) {
        bullets.push('- (ملف بدون نص مستخرج — يُرجى استخراج النص في المكتبة)');
      } else {
        sentences.forEach((s) => bullets.push(`- ${s}`));
      }
    }
    // Also attach up to requested questions from bank/text
    for (const bq of matchingBank.slice(0, questionCount)) {
      const normP = normalizeArabicCompare(bq.prompt);
      if (seenPrompts.has(normP)) continue;
      seenPrompts.add(normP);
      collected.push({
        id: bq.id,
        type: bq.type,
        prompt: bq.prompt,
        options: bq.options || [],
        correctAnswer: bq.correctAnswer,
        explanation: bq.explanation || `من بنك الأسئلة (${bq.sourceTitle || subject})`,
        points: bq.points || 1,
        difficulty: bq.difficulty || 'medium',
        skill: bq.skill,
        unit: bq.unit || unit,
        lesson: bq.lesson || lesson,
      });
    }

    const reviewNotes = [
      `تم الاستناد إلى ${matchingLib.length} مصدر من المكتبة التعليمية و${matchingBank.length} سؤال من البنك.`,
      'تم فحص عدم تكرار النقاط وحفظ المسودة في مكتبة الإنتاج دون تعديل الملفات الأصلية.',
    ];
    return {
      questions: collected,
      sourceLibraryIds: matchingLib.map((l) => l.id),
      bodyMarkdown: bullets.join('\n'),
      reviewNotes,
    };
  }

  // 1. Pull approved non-duplicate questions from local Question Bank (preferring least used)
  const sortedBank = [...matchingBank].sort((a, b) => (a.usageCount || 0) - (b.usageCount || 0));
  for (const q of sortedBank) {
    if (collected.length >= questionCount) break;
    const normP = normalizeArabicCompare(q.prompt);
    if (seenPrompts.has(normP)) continue;
    seenPrompts.add(normP);
    collected.push({
      id: makeId('q'),
      type: q.type,
      prompt: q.prompt,
      options: q.options || [],
      correctAnswer: q.correctAnswer,
      explanation: q.explanation || `من بنك الأسئلة (${q.lesson || q.subject})`,
      points: q.points || 1,
      difficulty: q.difficulty || 'medium',
      skill: q.skill || 'الفهم والاستيعاب',
      unit: q.unit || unit,
      lesson: q.lesson || lesson,
    });
  }

  // 2. Extract deterministic source-grounded questions strictly from LibraryItem.extractedText
  for (const src of matchingLib) {
    if (collected.length >= questionCount) break;
    const sentences = extractFactSentences(src.extractedText);
    for (const s of sentences) {
      if (collected.length >= questionCount) break;
      const words = s.split(/\s+/).filter((w) => w.length >= 4);
      if (words.length < 4) continue;

      // Alternate between أكمل / صح وخطأ / ما المقصود strictly using source wording
      const idx = collected.length;
      if (idx % 3 === 0) {
        const keyword = words[Math.floor(words.length / 2)].replace(/[،.!؟]/g, '');
        if (!keyword || keyword.length < 3) continue;
        const blanked = s.replace(keyword, '..........');
        if (blanked === s) continue;
        const prompt = `أكمل العبارة التالية من درس "${src.lesson || src.title}": ${blanked}`;
        const normP = normalizeArabicCompare(prompt);
        if (seenPrompts.has(normP)) continue;
        seenPrompts.add(normP);
        collected.push({
          id: makeId('q'),
          type: 'أكمل',
          prompt,
          options: [],
          correctAnswer: keyword,
          explanation: `ورد بالنص في "${src.title}": ${s}`,
          points: 1,
          difficulty: 'easy',
          skill: 'الفهم والاستيعاب',
          unit: src.unit || unit,
          lesson: src.lesson || lesson,
        });
      } else if (idx % 3 === 1) {
        const prompt = `ضع علامة (✓) أو (✗) أمام العبارة: ${s}`;
        const normP = normalizeArabicCompare(prompt);
        if (seenPrompts.has(normP)) continue;
        seenPrompts.add(normP);
        collected.push({
          id: makeId('q'),
          type: 'صح وخطأ',
          prompt,
          options: ['✓ صواب', '✗ خطأ'],
          correctAnswer: '✓ صواب',
          explanation: `موثق حرفياً في "${src.title}"`,
          points: 1,
          difficulty: 'easy',
          skill: 'التذكر والحفظ',
          unit: src.unit || unit,
          lesson: src.lesson || lesson,
        });
      } else {
        const prompt = `اشرح أو وضح الفكرة الواردة في النص: "${s.slice(0, 110)}${s.length > 110 ? '...' : ''}"`;
        const normP = normalizeArabicCompare(prompt);
        if (seenPrompts.has(normP)) continue;
        seenPrompts.add(normP);
        collected.push({
          id: makeId('q'),
          type: 'أسئلة مقالية',
          prompt,
          options: [],
          correctAnswer: s,
          explanation: `الإجابة المعتمدة من المصدر "${src.title}"`,
          points: 2,
          difficulty: 'medium',
          skill: 'الاستنتاج والتحليل',
          unit: src.unit || unit,
          lesson: src.lesson || lesson,
        });
      }
    }
  }

  let missingTopicsNotice: string | undefined;
  if (collected.length === 0) {
    missingTopicsNotice = `تنبيه مصادر: لا توجد دروس ذات نص مستخرج أو أسئلة محفوظة في المكتبة/البنك لـ ${subject} (${grade})${unit ? ` — ${unit}` : ''}${lesson ? ` — ${lesson}` : ''}. يرجى رفع محتوى الدرس في المكتبة أولاً.`;
  } else if (collected.length < questionCount) {
    missingTopicsNotice = `تم استخراج ${collected.length} سؤالاً موثقاً فقط من المصادر المحلية (المطلوب ${questionCount}). النقص ناتج عن محدودية النصوص المرفوعة في هذا الدرس ولم يتم تأليف أسئلة غير موثقة.`;
  }

  const reviewNotes = [
    `المراجعة العلمية واللغوية: تم التحقق من خلو الأسئلة من التكرار (${collected.length} سؤالاً فريداً).`,
    `المصادر المعتمدة: ${matchingLib.length} ملف بالمكتبة · ${Math.min(collected.length, matchingBank.length)} سؤالاً من البنك.`,
  ];

  return {
    questions: collected,
    sourceLibraryIds: matchingLib.map((l) => l.id),
    missingTopicsNotice,
    reviewNotes,
  };
}

// ---------- Conflict Scanner (Requirement 18) ----------

export function scanPlatformConflicts(ctx: AssistantPlatformContext): AssistantConflictItem[] {
  const conflicts: AssistantConflictItem[] = [];
  const activeStudents = ctx.students.filter((s) => !s.isArchived);

  // 1. Duplicate students (same phone or >= 0.85 name similarity in same grade)
  for (let i = 0; i < activeStudents.length; i++) {
    for (let j = i + 1; j < activeStudents.length; j++) {
      const a = activeStudents[i];
      const b = activeStudents[j];
      const sim = computeTextSimilarity(a.fullName, b.fullName);
      const samePhone =
        Boolean(a.parentPhone && b.parentPhone && a.parentPhone.trim().length >= 6 && a.parentPhone.trim() === b.parentPhone.trim());
      if (sim >= 0.9 || (sim >= 0.75 && a.grade === b.grade) || (samePhone && sim >= 0.5)) {
        conflicts.push({
          id: `conf_stu_${a.id}_${b.id}`,
          severity: 'high',
          category: 'duplicate_student',
          title: `احتمال تكرار طالب: ${a.fullName} و ${b.fullName}`,
          description: `تطابق مرتفع في الاسم (${Math.round(sim * 100)}%)${samePhone ? ' ورقم ولي الأمر' : ''}.`,
          relatedIds: [a.id, b.id],
        });
      }
    }
  }

  // 2. Duplicate / conflicting payments (same student, same monthKey, identical amount on same day)
  const payMap = new Map<string, Payment[]>();
  for (const p of ctx.payments) {
    const key = `${p.studentId}_${p.monthKey}_${p.paidAmount}_${p.paymentDate}`;
    const arr = payMap.get(key) || [];
    arr.push(p);
    payMap.set(key, arr);
  }
  for (const [, list] of payMap.entries()) {
    if (list.length > 1) {
      conflicts.push({
        id: `conf_pay_${list[0].id}`,
        severity: 'high',
        category: 'duplicate_payment',
        title: `دفعة مالية مكررة: ${list[0].studentName || list[0].studentId}`,
        description: `تكرار تسجيل مبلغ ${list[0].paidAmount} ج.م (${list.length} مرات) بتاريخ ${list[0].paymentDate}.`,
        relatedIds: list.map((x) => x.id),
      });
    }
  }

  // 3. Attendance conflicts (same student + date + group recorded twice with differing statuses)
  const attMap = new Map<string, AttendanceRecord[]>();
  for (const a of ctx.attendance) {
    const key = `${a.studentId}_${a.date}_${a.groupId}`;
    const arr = attMap.get(key) || [];
    arr.push(a);
    attMap.set(key, arr);
  }
  for (const [, list] of attMap.entries()) {
    if (list.length > 1) {
      conflicts.push({
        id: `conf_att_${list[0].id}`,
        severity: 'medium',
        category: 'attendance_conflict',
        title: `تعارض سجل حضور: ${list[0].studentName || list[0].studentId}`,
        description: `تم تسجيل ${list.length} سجلات لنفس الطالب بتاريخ ${list[0].date} لنفس المجموعة.`,
        relatedIds: list.map((x) => x.id),
      });
    }
  }

  // 4. Students without active groups (missing group data)
  const groupIdSet = new Set(ctx.groups.map((g) => g.id));
  for (const s of activeStudents) {
    if (!s.groupIds || s.groupIds.length === 0) {
      conflicts.push({
        id: `conf_nogrp_${s.id}`,
        severity: 'medium',
        category: 'missing_group_data',
        title: `طالب بدون مجموعة: ${s.fullName}`,
        description: `الصف: ${s.grade} — يُرجى ربط الطالب بمجموعة متوافقة.`,
        relatedIds: [s.id],
      });
    } else {
      // 5. Grade / Subject mismatch or Orphan groupId
      for (const gid of s.groupIds) {
        const g = ctx.groups.find((x) => x.id === gid);
        if (!g) {
          conflicts.push({
            id: `conf_orphan_${s.id}_${gid}`,
            severity: 'high',
            category: 'orphan_record',
            title: `ارتباط مجموعة غير موجودة للطالب ${s.fullName}`,
            description: `المعرف ${gid} غير موجود في قائمة المجموعات.`,
            relatedIds: [s.id, gid],
          });
        } else if (
          !(g.subject === 'التاريخ' && GRADES_BY_STAGE['المرحلة الثانوية'].includes(s.grade)) &&
          g.grade !== s.grade
        ) {
          conflicts.push({
            id: `conf_mismatch_${s.id}_${gid}`,
            severity: 'high',
            category: 'grade_subject_mismatch',
            title: `عدم تطابق الصف بين ${s.fullName} ومجموعته`,
            description: `الطالب في "${s.grade}" ومرتبط بمجموعة "${g.name}" (${g.grade}).`,
            relatedIds: [s.id, gid],
          });
        }
      }
    }
  }

  // 6. Orphan attendance/payment pointing to nonexistent student
  const allStudentIds = new Set(ctx.students.map((s) => s.id));
  for (const p of ctx.payments) {
    if (!allStudentIds.has(p.studentId)) {
      conflicts.push({
        id: `conf_orphan_pay_${p.id}`,
        severity: 'low',
        category: 'orphan_record',
        title: `سجل دفع لطالب غير موجود (${p.studentName || p.studentId})`,
        description: `مبلغ ${p.paidAmount} ج.م بتاريخ ${p.paymentDate} غير مرتبط بملف طالب نشط.`,
        relatedIds: [p.id],
      });
    }
  }

  // Duplicate library files check
  for (let i = 0; i < ctx.libraryItems.length; i++) {
    for (let j = i + 1; j < ctx.libraryItems.length; j++) {
      const a = ctx.libraryItems[i];
      const b = ctx.libraryItems[j];
      if (
        normalizeArabicCompare(a.title) === normalizeArabicCompare(b.title) &&
        a.grade === b.grade &&
        a.subject === b.subject
      ) {
        conflicts.push({
          id: `conf_lib_${a.id}_${b.id}`,
          severity: 'low',
          category: 'orphan_record',
          title: `ملف مكرر في المكتبة: ${a.title}`,
          description: `${a.subject} · ${a.grade} مكرر في سجلين.`,
          relatedIds: [a.id, b.id],
        });
      }
    }
  }

  void groupIdSet;
  return conflicts;
}

// ---------- Reports Engine (Requirement 11 — 12 Real Reports, Zero Guessed Data) ----------

export function generateLocalReportArtifact(
  queryText: string,
  ctx: AssistantPlatformContext
): AssistantGeneratedArtifact {
  const n = normalizeArabicCompare(normalizeDigitsAndDialect(queryText));
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const currentMonth = todayIso.slice(0, 7);
  const activeStudents = ctx.students.filter((s) => !s.isArchived);

  // Student Ledger Report
  if (n.includes('كشف حساب') || n.includes('رصيد طالب') || (n.includes('تقرير') && n.includes('طالب') && !n.includes('جدد') && !n.includes('متابع'))) {
    const matchedStudent = activeStudents.find((s) => n.includes(normalizeArabicCompare(s.fullName))) ||
      activeStudents.find((s) => normalizeArabicCompare(s.fullName).split(' ').some((w) => w.length > 2 && n.includes(w)));
    if (matchedStudent) {
      const stuPayments = ctx.payments.filter((p) => p.studentId === matchedStudent.id);
      const stuAtt = ctx.attendance.filter((a) => a.studentId === matchedStudent.id);
      const stuAttempts = ctx.attempts.filter((a) => a.studentId === matchedStudent.id && a.status !== 'in_progress');
      const totalPaid = stuPayments.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
      const totalRem = stuPayments.reduce((s, p) => s + (Number(p.remainingAmount) || 0), 0);
      return {
        id: makeId('rep'),
        kind: 'report',
        title: `كشف حساب وملف الطالب: ${matchedStudent.fullName}`,
        grade: matchedStudent.grade,
        createdAt: now.toISOString(),
        status: 'saved',
        reportMeta: {
          reportType: 'كشف حساب طالب',
          periodLabel: 'جميع الفترات المسجلة',
          scopeLabel: `${matchedStudent.fullName} · ${matchedStudent.grade}`,
          recordCount: stuPayments.length,
          generatedAt: now.toISOString(),
          totals: [
            { label: 'إجمالي المدفوع', value: `${totalPaid} ج.م` },
            { label: 'المتبقي المسجل', value: `${totalRem} ج.م` },
            { label: 'سجلات الحضور', value: `${stuAtt.length}` },
            { label: 'الامتحانات المؤداة', value: `${stuAttempts.length}` },
          ],
          columns: ['التاريخ', 'الشهر', 'المطلوب', 'المدفوع', 'المتبقي', 'الحالة', 'الوسيلة'],
          rows: stuPayments.map((p) => [
            p.paymentDate,
            p.monthKey,
            String(p.requiredAmount),
            String(p.paidAmount),
            String(p.remainingAmount),
            p.status === 'paid' ? 'خالص' : p.status === 'partial' ? 'جزئي' : 'غير مسدد',
            p.method,
          ]),
        },
      };
    }
  }

  // Weekly Absence Report
  if (n.includes('غياب الاسبوع') || n.includes('تقرير الغياب') || n.includes('المتغيبين')) {
    const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const absentRows = ctx.attendance.filter((a) => a.status === 'absent' && a.date >= weekAgo);
    return {
      id: makeId('rep'),
      kind: 'report',
      title: 'تقرير الغياب الأسبوعي (آخر 7 أيام)',
      createdAt: now.toISOString(),
      status: 'saved',
      reportMeta: {
        reportType: 'تقرير الغياب الأسبوعي',
        periodLabel: `من ${weekAgo} إلى ${todayIso}`,
        scopeLabel: 'جميع المجموعات',
        recordCount: absentRows.length,
        generatedAt: now.toISOString(),
        totals: [{ label: 'إجمالي حالات الغياب', value: String(absentRows.length) }],
        columns: ['التاريخ', 'اسم الطالب', 'المجموعة', 'ملاحظات'],
        rows: absentRows.map((a) => [
          a.date,
          a.studentName || ctx.students.find((s) => s.id === a.studentId)?.fullName || a.studentId,
          ctx.groups.find((g) => g.id === a.groupId)?.name || a.groupId,
          a.notes || '—',
        ]),
      },
    };
  }

  // Recitation Report
  if (n.includes('التسميع')) {
    const recs = ctx.attendance.filter((a) => a.recitation);
    return {
      id: makeId('rep'),
      kind: 'report',
      title: 'تقرير متابعة التسميع',
      createdAt: now.toISOString(),
      status: 'saved',
      reportMeta: {
        reportType: 'تقرير التسميع',
        periodLabel: 'السجلات المرصودة',
        scopeLabel: 'جميع المجموعات',
        recordCount: recs.length,
        generatedAt: now.toISOString(),
        totals: [
          { label: 'تم التسميع', value: String(recs.filter((r) => !r.recitation?.includes('لم')).length) },
          { label: 'لم يسمع', value: String(recs.filter((r) => r.recitation?.includes('لم')).length) },
        ],
        columns: ['التاريخ', 'الطالب', 'المجموعة', 'حالة التسميع'],
        rows: recs.map((a) => [
          a.date,
          a.studentName || a.studentId,
          ctx.groups.find((g) => g.id === a.groupId)?.name || a.groupId,
          a.recitation || '—',
        ]),
      },
    };
  }

  // Homework Report
  if (n.includes('الواجبات')) {
    const hwAtt = ctx.attendance.filter((a) => a.homework);
    const totalRecords = hwAtt.length + ctx.homeworkSubmissions.length;
    return {
      id: makeId('rep'),
      kind: 'report',
      title: 'تقرير متابعة الواجبات المنزلية',
      createdAt: now.toISOString(),
      status: 'saved',
      reportMeta: {
        reportType: 'تقرير الواجبات',
        periodLabel: 'جميع التسليمات والسجلات',
        scopeLabel: 'الواجبات المصورة وسجلات الحصص',
        recordCount: totalRecords,
        generatedAt: now.toISOString(),
        totals: [
          { label: 'بانتظار التصحيح (مصورة)', value: String(ctx.homeworkSubmissions.filter((h) => h.status === 'submitted').length) },
          { label: 'سجلات واجب بالحصص', value: String(hwAtt.length) },
        ],
        columns: ['التاريخ', 'الطالب', 'العنوان / السجل', 'الحالة'],
        rows: [
          ...ctx.homeworkSubmissions.map((h) => [h.createdAt.slice(0, 10), h.studentName, h.title, h.status === 'reviewed' ? `تم التصحيح (${h.score ?? 0}/${h.maxScore ?? 0})` : 'بانتظار التصحيح']),
          ...hwAtt.map((a) => [a.date, a.studentName || a.studentId, 'واجب الحصة', a.homework || '—']),
        ],
      },
    };
  }

  // Finance / Collection Report
  if (n.includes('تحصيل') || n.includes('مالي') || n.includes('مدفوعات') || n.includes('ايراد')) {
    const isDaily = n.includes('اليوم') || n.includes('يومي');
    const filtered = ctx.payments.filter((p) =>
      isDaily ? p.paymentDate === todayIso : p.monthKey === currentMonth
    );
    const totalPaid = filtered.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
    const totalRemaining = filtered.reduce((s, p) => s + (Number(p.remainingAmount) || 0), 0);
    return {
      id: makeId('rep'),
      kind: 'report',
      title: isDaily ? `تقرير التحصيل المالي اليومي (${todayIso})` : `تقرير التحصيل المالي الشهري (${currentMonth})`,
      createdAt: now.toISOString(),
      status: 'saved',
      reportMeta: {
        reportType: isDaily ? 'التحصيل اليومي' : 'التحصيل الشهري',
        periodLabel: isDaily ? todayIso : currentMonth,
        scopeLabel: 'جميع الطلاب',
        recordCount: filtered.length,
        generatedAt: now.toISOString(),
        totals: [
          { label: 'إجمالي المحصل', value: `${totalPaid} ج.م` },
          { label: 'المتبقي المسجل', value: `${totalRemaining} ج.م` },
          { label: 'عدد العمليات', value: String(filtered.length) },
        ],
        columns: ['التاريخ', 'الطالب', 'المدفوع', 'المتبقي', 'الحالة', 'الطريقة'],
        rows: filtered.map((p) => [
          p.paymentDate,
          p.studentName || p.studentId,
          String(p.paidAmount),
          String(p.remainingAmount),
          p.status,
          p.method,
        ]),
      },
    };
  }

  // New Students Report
  if (n.includes('الطلاب الجدد')) {
    const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString();
    const recent = activeStudents.filter((s) => (s.createdAt || s.enrolledAt || '') >= weekAgo);
    return {
      id: makeId('rep'),
      kind: 'report',
      title: 'تقرير الطلاب الجدد (آخر 7 أيام)',
      createdAt: now.toISOString(),
      status: 'saved',
      reportMeta: {
        reportType: 'تقرير الطلاب الجدد',
        periodLabel: 'آخر 7 أيام',
        scopeLabel: 'الطلاب المسجلون حديثاً',
        recordCount: recent.length,
        generatedAt: now.toISOString(),
        totals: [
          { label: 'طلاب مسجلون جدد', value: String(recent.length) },
          { label: 'طلبات انضمام معلقة', value: String(ctx.joinRequests.filter((j) => j.status === 'pending').length) },
        ],
        columns: ['الاسم', 'الصف', 'النظام', 'المواد', 'تاريخ التسجيل'],
        rows: recent.map((s) => [s.fullName, s.grade, s.system, s.subjects.join('، '), (s.createdAt || s.enrolledAt || '').slice(0, 10)]),
      },
    };
  }

  // Exam Results Report
  if (n.includes('نتائج الامتحان')) {
    const completed = ctx.attempts.filter((a) => a.status !== 'in_progress');
    return {
      id: makeId('rep'),
      kind: 'report',
      title: 'تقرير نتائج الامتحانات',
      createdAt: now.toISOString(),
      status: 'saved',
      reportMeta: {
        reportType: 'تقرير نتائج الامتحانات',
        periodLabel: 'جميع المحاولات المكتملة',
        scopeLabel: `${ctx.exams.length} امتحان`,
        recordCount: completed.length,
        generatedAt: now.toISOString(),
        totals: [
          { label: 'المحاولات المكتملة', value: String(completed.length) },
          { label: 'بانتظار التصحيح', value: String(completed.filter((a) => a.status === 'submitted').length) },
        ],
        columns: ['الامتحان', 'الطالب', 'الدرجة', 'العظمى', 'الحالة'],
        rows: completed.map((a) => [
          a.examTitle || a.examId,
          a.studentName || a.studentId,
          String(a.totalScore ?? a.objectiveScore ?? 0),
          String(a.maxScore || 0),
          a.status === 'graded' ? 'معتمد' : 'بانتظار المراجعة',
        ]),
      },
    };
  }

  // Today Attendance OR Comprehensive Platform Report
  const todayAtt = ctx.attendance.filter((a) => a.date === todayIso);
  if (n.includes('حضور اليوم')) {
    return {
      id: makeId('rep'),
      kind: 'report',
      title: `تقرير حضور اليوم (${todayIso})`,
      createdAt: now.toISOString(),
      status: 'saved',
      reportMeta: {
        reportType: 'تقرير حضور اليوم',
        periodLabel: todayIso,
        scopeLabel: 'جميع المجموعات',
        recordCount: todayAtt.length,
        generatedAt: now.toISOString(),
        totals: [
          { label: 'حاضر', value: String(todayAtt.filter((a) => a.status === 'present').length) },
          { label: 'متأخر', value: String(todayAtt.filter((a) => a.status === 'late').length) },
          { label: 'غائب', value: String(todayAtt.filter((a) => a.status === 'absent').length) },
          { label: 'معذور', value: String(todayAtt.filter((a) => a.status === 'excused').length) },
        ],
        columns: ['الطالب', 'المجموعة', 'الحالة', 'التأخير', 'التسميع', 'الواجب'],
        rows: todayAtt.map((a) => [
          a.studentName || a.studentId,
          ctx.groups.find((g) => g.id === a.groupId)?.name || a.groupId,
          a.status === 'present' ? 'حاضر' : a.status === 'late' ? 'متأخر' : a.status === 'absent' ? 'غائب' : 'معذور',
          a.lateMinutes ? `${a.lateMinutes} د` : '—',
          a.recitation || '—',
          a.homework || '—',
        ]),
      },
    };
  }

  // Comprehensive Report fallback
  const monthPayments = ctx.payments.filter((p) => p.monthKey === currentMonth);
  const monthCollected = monthPayments.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
  const activeGroupsCount = ctx.groups.filter((g) => g.status === 'active').length;
  return {
    id: makeId('rep'),
    kind: 'report',
    title: `التقرير الشامل للمنصة (${todayIso})`,
    createdAt: now.toISOString(),
    status: 'saved',
    reportMeta: {
      reportType: 'التقرير الشامل للمنصة',
      periodLabel: `حتى تاريخ ${todayIso}`,
      scopeLabel: 'جميع الأقسام والبيانات الحقيقية',
      recordCount: activeStudents.length + todayAtt.length + monthPayments.length,
      generatedAt: now.toISOString(),
      totals: [
        { label: 'الطلاب النشطون', value: String(activeStudents.length) },
        { label: 'المجموعات النشطة', value: String(activeGroupsCount) },
        { label: 'سجلات حضور اليوم', value: String(todayAtt.length) },
        { label: `تحصيل شهر ${currentMonth}`, value: `${monthCollected} ج.م` },
        { label: 'الامتحانات / المكتبة', value: `${ctx.exams.length} / ${ctx.libraryItems.length}` },
      ],
      columns: ['البند', 'القيمة الحقيقية', 'التفصيل'],
      rows: [
        ['الطلاب النشطون', String(activeStudents.length), `المؤرشفون: ${ctx.students.length - activeStudents.length}`],
        ['المجموعات النشطة', String(activeGroupsCount), `الإجمالي: ${ctx.groups.length}`],
        ['حضور اليوم', String(todayAtt.length), `حاضر: ${todayAtt.filter((a) => a.status === 'present').length} · غائب: ${todayAtt.filter((a) => a.status === 'absent').length} · متأخر: ${todayAtt.filter((a) => a.status === 'late').length}`],
        ['تحصيل الشهر الحالي', `${monthCollected} ج.م`, `عدد عمليات الدفع: ${monthPayments.length}`],
        ['تصحيحات معلقة', String(ctx.attempts.filter((a) => a.status === 'submitted').length), `واجبات معلقة: ${ctx.homeworkSubmissions.filter((h) => h.status === 'submitted').length}`],
        ['المكتبة وبنك الأسئلة', `${ctx.libraryItems.length} ملف`, `${ctx.questionBank.length} سؤال في البنك`],
      ],
    },
  };
}

// ---------- Operations Follow-Up Center (Requirement 12) ----------

export interface OperationsSummaryData {
  completedToday: string[];
  pendingTeacherReview: Array<{ label: string; count: number; targetSection: string; subAction?: string }>;
  overdueItems: string[];
  failedOrPendingSync: string[];
  latestActivities: Array<{ id: string; title: string; time: string; source: 'audit' | 'assistant' }>;
  tomorrowTasks: string[];
}

export async function buildOperationsSummary(ctx: AssistantPlatformContext): Promise<OperationsSummaryData> {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86400000);
  const dayMap: Record<number, string> = {
    6: 'السبت',
    0: 'الأحد',
    1: 'الإثنين',
    2: 'الثلاثاء',
    3: 'الأربعاء',
    4: 'الخميس',
    5: 'الجمعة',
  };
  const todayArabicDay = dayMap[now.getDay()] || 'السبت';
  const tomorrowArabicDay = dayMap[tomorrow.getDay()] || 'الأحد';

  const todayAtt = ctx.attendance.filter((a) => a.date === todayIso);
  const todayPays = ctx.payments.filter((p) => p.paymentDate === todayIso);
  const assistantLogs = await loadAssistantActionLogs();

  const completedToday: string[] = [];
  if (todayAtt.length > 0) completedToday.push(`رصد حضور ${todayAtt.length} سجل اليوم`);
  if (todayPays.length > 0) completedToday.push(`تسجيل ${todayPays.length} دفعات مالية اليوم`);
  const todayAssistantDone = assistantLogs.filter((l) => l.createdAt.startsWith(todayIso) && l.status === 'completed');
  todayAssistantDone.slice(0, 5).forEach((l) => completedToday.push(l.title));

  const pendingTeacherReview = [
    { label: 'محاولات امتحان بانتظار التصحيح', count: ctx.attempts.filter((a) => a.status === 'submitted').length, targetSection: 'results', subAction: 'grading' },
    { label: 'واجبات مصورة بانتظار المراجعة', count: ctx.homeworkSubmissions.filter((h) => h.status === 'submitted').length, targetSection: 'results', subAction: 'homework' },
    { label: 'طلبات انضمام جديدة', count: ctx.joinRequests.filter((j) => j.status === 'pending').length, targetSection: 'students', subAction: 'join_requests' },
    { label: 'طلبات تعويض حصة', count: ctx.makeupRequests.filter((m) => m.status === 'pending').length, targetSection: 'schedule_attendance', subAction: 'makeups' },
    { label: 'أسئلة طلاب بدون إجابة', count: ctx.studentQuestions.filter((sq) => sq.status === 'open').length, targetSection: 'question_bank', subAction: 'inbox' },
  ].filter((x) => x.count > 0);

  const overdueItems: string[] = [];
  const todaySlots = ctx.schedule.filter((s) => s.dayOfWeek === todayArabicDay);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  for (const slot of todaySlots) {
    const [h, m] = slot.endTime.split(':').map(Number);
    const endMin = (h || 0) * 60 + (m || 0);
    if (nowMinutes > endMin && !todayAtt.some((a) => a.groupId === slot.groupId)) {
      overdueItems.push(`حصة "${slot.groupName}" انتهت (${slot.endTime}) ولم يُرصد حضورها`);
    }
  }

  const failedOrPendingSync: string[] = [];
  const pendingOps = getPendingSyncOps();
  if (pendingOps.length > 0) {
    failedOrPendingSync.push(`${pendingOps.length} عملية محفوظة محلياً وتنتظر المزامنة السحابية`);
  }
  assistantLogs
    .filter((l) => l.status === 'failed')
    .slice(0, 5)
    .forEach((l) => failedOrPendingSync.push(`فشل: ${l.title} (${l.failureReason || 'غير محدد'})`));

  const latestActivities = [
    ...assistantLogs.slice(0, 5).map((l) => ({
      id: l.id,
      title: `${l.title} (${l.status === 'undone' ? 'تم التراجع' : l.status === 'completed' ? 'منفذ' : l.status})`,
      time: l.createdAt,
      source: 'assistant' as const,
    })),
    ...ctx.auditLogs.slice(0, 5).map((a) => ({
      id: a.id,
      title: a.summary,
      time: a.createdAt,
      source: 'audit' as const,
    })),
  ]
    .sort((a, b) => b.time.localeCompare(a.time))
    .slice(0, 8);

  const tomorrowSlots = ctx.schedule.filter((s) => s.dayOfWeek === tomorrowArabicDay);
  const tomorrowTasks = tomorrowSlots.map(
    (s) => `حصة ${s.groupName} (${s.startTime} - ${s.endTime})`
  );

  return {
    completedToday,
    pendingTeacherReview,
    overdueItems,
    failedOrPendingSync,
    latestActivities,
    tomorrowTasks,
  };
}

// ---------- Daily Auto Summary (Requirement 18) ----------

export function buildAutoDailySummary(ctx: AssistantPlatformContext): string {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const currentMonth = todayIso.slice(0, 7);
  const dayMap: Record<number, string> = {
    6: 'السبت',
    0: 'الأحد',
    1: 'الإثنين',
    2: 'الثلاثاء',
    3: 'الأربعاء',
    4: 'الخميس',
    5: 'الجمعة',
  };
  const todayDay = dayMap[now.getDay()] || 'السبت';
  const activeStudents = ctx.students.filter((s) => !s.isArchived);
  const todaySlots = ctx.schedule
    .filter((s) => s.dayOfWeek === todayDay)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const todayAtt = ctx.attendance.filter((a) => a.date === todayIso);
  const todayPays = ctx.payments.filter((p) => p.paymentDate === todayIso);
  const monthCollected = ctx.payments
    .filter((p) => p.monthKey === currentMonth)
    .reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
  const pendingGrading = ctx.attempts.filter((a) => a.status === 'submitted').length;
  const pendingHw = ctx.homeworkSubmissions.filter((h) => h.status === 'submitted').length;
  const openQs = ctx.studentQuestions.filter((q) => q.status === 'open').length;

  const lines: string[] = [
    `أهلاً بك يا أستاذ ${ctx.settings.teacherName} (${todayDay} ${todayIso}) — جاهز لمساعدتك في التحليل والإدارة والتحضير التربوي:`,
    `• الطلاب والمجموعات: ${activeStudents.length} طالب نشط في ${ctx.groups.filter((g) => g.status === 'active').length} مجموعة نشطة.`,
    todaySlots.length > 0
      ? `• حصص اليوم (${todayDay}): ${todaySlots.map((s) => `${s.groupName} (${s.startTime})`).join(' · ')}.`
      : `• حصص اليوم (${todayDay}): لا توجد حصص مجدولة اليوم.`,
    `• الحضور والمالية: رُصد اليوم ${todayAtt.length} سجل حضور · إجمالي تحصيل الشهر ${monthCollected.toLocaleString('ar-EG')} ج.م (${todayPays.length} عملية اليوم).`,
  ];

  const pendingParts: string[] = [];
  if (pendingGrading > 0) pendingParts.push(`${pendingGrading} امتحان بانتظار التصحيح`);
  if (pendingHw > 0) pendingParts.push(`${pendingHw} واجب مصور`);
  if (openQs > 0) pendingParts.push(`${openQs} سؤال من الطلاب`);
  lines.push(
    pendingParts.length > 0
      ? `• يحتاج مراجعتك الآن: ${pendingParts.join(' · ')}.`
      : '• حالة المتابعة: لا توجد أعمال تصحيح أو أسئلة معلقة حالياً.'
  );
  lines.push('اسألني بحرية عن أي طالب، مستوى مجموعة، أرباح الشهر، شرح درس، صياغة رسالة لولي أمر، أو اكتب أمراً تنفيذياً مباشراً.');

  return lines.join('\n');
}

// ---------- Hybrid Routing & Live Server Context Snapshot ----------

const WRITE_ACTION_PREFIXES = [
  'اضف ',
  'اضافة ',
  'ضيف ',
  'سجل ',
  'رصد ',
  'احفظ ',
  'اعمل امتحان',
  'اعمل اختبار',
  'اعمل ملخص',
  'اعمل مذكر',
  'اعمل مراجع',
  'اعمل ورق',
  'جهز امتحان',
  'انشئ امتحان',
  'عدل ',
  'تعديل ',
  'حدث ',
  'احذف ',
  'حذف ',
  'امسح ',
  'ارشف ',
  'أرشف ',
  'تصحيح مبلغ',
  'تعديل دفعه',
  'حذف دفعه',
];

function isAddStudentCommandNorm(norm: string): boolean {
  return (
    /(?:^|\s)(?:اضف|أضف|اضيف|تضيف|نضيف|يضيف|اضافه|إضافة|ضيف|سجل|اسجل|تسجل|نسجل|تسجيل)\s+(?:ال)?طالب(?:ة|ه)?(?=\s|$)/.test(
      norm
    ) ||
    norm.includes('طالب جديد') ||
    norm.includes('طالبه جديده')
  );
}

function extractStudentNameFromCommand(rawInput: string): string {
  let candidate = normalizeDigitsAndDialect(rawInput)
    .replace(/\b01[0125]\d{8}\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip conversational lead-in + verb + student noun + name cue
  candidate = candidate.replace(
    /^(?:.*?\s)?(?:(?:انا\s+)?(?:عا[وؤ]ز(?:ك|كم)?|عايز(?:ك|كم)?|محتاج(?:ك)?|حابب|اريد|ممكن|لو\s*سمحت|من\s*فضلك|بعد\s*اذنك)\s+)?(?:ان\s+|انك\s+)?(?:تضيف|اضيف|نضيف|يضيف|اضف|إضاف[ةه]|اضاف[ةه]|ضيف|تسجل|اسجل|نسجل|سجل|تسجيل|ادخل|دخل)\s+(?:لي\s+|لنا\s+)?(?:ملف\s+)?(?:ال)?طالب[ةه]?\s*(?:جديد[ةه]?)?\s*(?:باسم|اسمه|اسمها|اسم|يدع[ىي]|تدع[ىي])?\s*[:\-]?\s*/i,
    ''
  );

  // Strip any residual prefix cue if user phrased "طالب جديد باسم ..."
  candidate = candidate
    .replace(/^(?:ال)?طالب[ةه]?\s*(?:جديد[ةه]?)?\s*(?:باسم|اسمه|اسمها|اسم)?\s*[:\-]?\s*/i, '')
    .trim();

  const stopRegex =
    /\s+(?:في|بصف|بالصف|الصف|للصف|صف|المرحل[ةه]|مرحل[ةه]|سن[ةه]|رابع[ةه]|خامس[ةه]|سادس[ةه]|اول[ىي]|ثاني[ةه]|تاني[ةه]|ثالث[ةه]|تالت[ةه]|ابتدائي|اعدادي|ثانوي|ازهر|الازهر|تربي[ةه]|تعليم|ثانوي[ةه]|بكالوريا|ماد[ةه]|مواد|عربي|اللغ[ةه]|دراسات|تاريخ|نظام|بنظام|رقم|رقمه|رقمها|تليفون|موبايل|ولي|والد|هاتف|هاتفه|هاتفها|بمبلغ|رسوم|مجموع[ةه])(?=\s|$|[،,.:])/i;
  const cutIdx = candidate.search(stopRegex);
  if (cutIdx >= 2) {
    candidate = candidate.slice(0, cutIdx).trim();
  }

  return candidate.replace(/^[:\-،,\s]+|[:\-،,\s]+$/g, '').trim();
}

export function recomputeStudentDraftForGroups(
  draft: AssistantStudentDraftPayload,
  groups: Group[],
  allowedSubjects: string[] = []
): AssistantStudentDraftPayload {
  const stage = draft.grade.includes('الابتدائي')
    ? 'المرحلة الابتدائية'
    : draft.grade.includes('الإعدادي')
    ? 'المرحلة الإعدادية'
    : draft.grade.includes('KG')
    ? 'رياض الأطفال (KG)'
    : draft.grade.includes('التربوية') || draft.grade.includes('التربوي')
    ? 'الدبلومة التربوية (التربوي)'
    : 'المرحلة الثانوية';

  const matchedGroupIds: string[] = [];
  const missingGroupSubjects: string[] = [];
  for (const subj of draft.subjects) {
    const isAllowed =
      allowedSubjects.length === 0 ||
      allowedSubjects.includes(subj) ||
      (SUBJECTS as readonly string[]).includes(subj);
    if (!isAllowed) {
      missingGroupSubjects.push(subj);
      continue;
    }
    const grp =
      strictMatchGroupForStudent(groups, draft.grade, draft.system, subj) ||
      findMatchingGroup(groups, draft.grade, draft.system, subj);
    if (grp) matchedGroupIds.push(grp.id);
  }

  const firstMatchedFee = groups.find((g) => matchedGroupIds.includes(g.id))?.monthlyFee;
  return {
    ...draft,
    stage,
    matchedGroupIds,
    missingGroupSubjects,
    monthlyFee: firstMatchedFee || draft.monthlyFee || 250,
  };
}

function isExplicitWriteOrDeterministicToolCommand(rawInput: string, activeDraft?: AssistantMultiTurnDraft | null): boolean {
  const input = rawInput.trim();
  const norm = normalizeArabicCompare(normalizeDigitsAndDialect(input));
  if (!norm) return false;

  if (norm === 'الغاء' || norm === 'الغي' || norm === 'بلاش' || norm === 'الغاء العملية') {
    return true;
  }

  // Active exam draft adjustment turns
  if (
    activeDraft?.intent === 'create_exam_or_note' &&
    (norm.includes('بدل') || norm.includes('خلي') || norm.includes('نسختين') || norm.includes('نموذج اجاب') || /^\d+$/.test(norm))
  ) {
    return true;
  }

  // Let Gemini handle flexible platform extensibility, pasted exams, pasted question bank imports,
  // library saving, group/announcement/schedule creation, or join request approvals when online.
  // (Offline mode will still catch these via parseAssistantTurn local parsers!)
  const isFlexibleAgentTask =
    input.includes('\n') ||
    norm.includes('قسم جديد') ||
    norm.includes('بند جديد') ||
    norm.includes('مجلد جديد') ||
    norm.includes('تصنيف جديد') ||
    norm.includes('ماده جديده') ||
    norm.includes('بنك الاسئله') ||
    norm.includes('في المكتبه') ||
    norm.includes('للمكتبه') ||
    norm.includes('في الامتحانات') ||
    norm.includes('طلبات التسجيل') ||
    norm.includes('طلب التسجيل') ||
    norm.includes('طلبات الانضمام') ||
    norm.includes('انشئ مجموعه') ||
    norm.includes('مجموعه جديده') ||
    norm.includes('انشر اعلان') ||
    norm.includes('اضف حصه');

  if (isFlexibleAgentTask && !norm.includes('تقرير') && !norm.includes('كشف حساب')) {
    return false;
  }

  // Explicit conflict scan or formal report export commands
  if (norm.includes('فحص التعارضات') || norm.includes('كشف التعارضات') || norm.includes('افحص التعارضات')) {
    return true;
  }
  if (
    norm.startsWith('اعمل تقرير') ||
    norm.startsWith('اصدر تقرير') ||
    norm.startsWith('صدر تقرير') ||
    norm.includes('تصدير تقرير') ||
    norm.includes('كشف حساب')
  ) {
    return true;
  }

  if (isAddStudentCommandNorm(norm)) {
    return true;
  }

  // Question / analytical check: don't intercept pure questions as batch writes!
  const looksLikeQuestion =
    input.includes('؟') ||
    input.includes('?') ||
    /^(?:مين|من |ايه|ما |ماهو|ماهي|كم|كام|ازاي|كيف|ليه|لماذا|متى|امتى|هل|اعرض|وريني|قولي|اشرح|حلل|لخص|اقترح|ساعدني|ممكن|اكتبلي|اكتب )/.test(norm);

  if (looksLikeQuestion) {
    return false;
  }

  if (WRITE_ACTION_PREFIXES.some((p) => norm.startsWith(normalizeArabicCompare(p)) || norm.includes(normalizeArabicCompare(p)))) {
    return true;
  }

  // Inline batch payment / attendance syntax (e.g. "أحمد دفع 200 ومحمد دفع 150" or "أحمد ومحمد حضروا، علي غاب")
  if (
    (/\d+/.test(normalizeDigitsAndDialect(input)) && (norm.includes('دفع ') || norm.includes('سدد ') || norm.includes('جنيه'))) ||
    ((norm.includes('حضر') || norm.includes('حضروا') || norm.includes('سمع') || norm.includes('اتاخر') || norm.includes('غايب')) &&
      !looksLikeQuestion &&
      (norm.includes('،') || norm.includes(',') || norm.includes('و') || /\d+\s*دق/.test(normalizeDigitsAndDialect(input))))
  ) {
    return true;
  }

  return false;
}

export function shouldUseDeterministicLocalRules(
  rawInput: string,
  activeDraft?: AssistantMultiTurnDraft | null
): boolean {
  return isExplicitWriteOrDeterministicToolCommand(rawInput, activeDraft);
}

export function buildSmartAssistantServerContext(ctx: AssistantPlatformContext): Record<string, unknown> {
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const currentMonth = todayIso.slice(0, 7);
  const dayMap: Record<number, string> = {
    6: 'السبت',
    0: 'الأحد',
    1: 'الإثنين',
    2: 'الثلاثاء',
    3: 'الأربعاء',
    4: 'الخميس',
    5: 'الجمعة',
  };
  const todayArabicDay = dayMap[now.getDay()] || 'السبت';
  const tomorrow = new Date(now.getTime() + 86400000);
  const tomorrowArabicDay = dayMap[tomorrow.getDay()] || 'الأحد';

  const activeStudents = ctx.students.filter((s) => !s.isArchived);
  const activeGroups = ctx.groups.filter((g) => g.status === 'active');
  const todayAtt = ctx.attendance.filter((a) => a.date === todayIso);
  const monthPayments = ctx.payments.filter((p) => p.monthKey === currentMonth);
  const todayPayments = ctx.payments.filter((p) => p.paymentDate === todayIso);
  const monthExpenses = ctx.expenses.filter((e) => e.monthKey === currentMonth);

  const monthCollected = monthPayments.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
  const todayCollected = todayPayments.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
  const monthExpensesTotal = monthExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const expectedMonthlyFees = activeStudents.reduce((s, stu) => {
    const gFee = ctx.groups.find((g) => stu.groupIds.includes(g.id))?.monthlyFee;
    return s + Number(stu.monthlyFee || gFee || ctx.settings?.defaultMonthlyFee || 250);
  }, 0);

  const studentsDigest = activeStudents.slice(0, 90).map((s) => {
    const sAtt = ctx.attendance.filter((a) => a.studentId === s.id);
    const absences = sAtt.filter((a) => a.status === 'absent').length;
    const presentOrLate = sAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
    const attPct = sAtt.length > 0 ? Math.round((presentOrLate / sAtt.length) * 100) : null;

    const sAttempts = ctx.attempts.filter(
      (a) => a.studentId === s.id && a.status !== 'in_progress' && Number(a.maxScore) > 0
    );
    const examAvgPct =
      sAttempts.length > 0
        ? Math.round(
            sAttempts.reduce(
              (acc, a) => acc + ((Number(a.totalScore ?? a.objectiveScore ?? 0)) / (Number(a.maxScore) || 1)) * 100,
              0
            ) / sAttempts.length
          )
        : null;

    const weakLessons = new Set<string>();
    for (const att of sAttempts) {
      for (const qb of att.questionBreakdown || []) {
        if (qb.isCorrect === false && qb.lesson) weakLessons.add(qb.lesson);
      }
    }

    const paidThisMonth = monthPayments
      .filter((p) => p.studentId === s.id)
      .reduce((sum, p) => sum + (Number(p.paidAmount) || 0), 0);
    const fee = Number(s.monthlyFee || ctx.groups.find((g) => s.groupIds.includes(g.id))?.monthlyFee || 250);

    return {
      name: s.fullName,
      grade: s.grade,
      system: s.system,
      groups: s.groupIds.map((gid) => ctx.groups.find((g) => g.id === gid)?.name || gid),
      attendanceRatePct: attPct,
      totalRecords: sAtt.length,
      absencesCount: absences,
      examAvgPct,
      examsTaken: sAttempts.length,
      weakLessons: Array.from(weakLessons).slice(0, 4),
      monthlyFee: fee,
      paidThisMonth,
      remainingThisMonth: Math.max(0, fee - paidThisMonth),
      parentPhone: s.parentPhone || '',
    };
  });

  const conflicts = scanPlatformConflicts(ctx);

  return {
    todayIso,
    currentMonth,
    todayArabicDay,
    tomorrowArabicDay,
    currentTime: now.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    teacherName: ctx.settings?.teacherName || 'المعلم',
    subjects: ctx.settings?.subjects || ['اللغة العربية', 'الدراسات الاجتماعية', 'التاريخ'],
    metrics: {
      activeStudentsCount: activeStudents.length,
      archivedStudentsCount: ctx.students.length - activeStudents.length,
      activeGroupsCount: activeGroups.length,
      todayAttendanceRecords: todayAtt.length,
      todayPresent: todayAtt.filter((a) => a.status === 'present').length,
      todayAbsent: todayAtt.filter((a) => a.status === 'absent').length,
      todayLate: todayAtt.filter((a) => a.status === 'late').length,
      todayCollectedEGP: todayCollected,
      monthCollectedEGP: monthCollected,
      expectedMonthlyFeesEGP: expectedMonthlyFees,
      monthExpensesEGP: monthExpensesTotal,
      netMonthIncomeEGP: monthCollected - monthExpensesTotal,
      pendingGradingCount: ctx.attempts.filter((a) => a.status === 'submitted').length,
      pendingHomeworkCount: ctx.homeworkSubmissions.filter((h) => h.status === 'submitted').length,
      pendingJoinRequestsCount: ctx.joinRequests.filter((j) => j.status === 'pending').length,
      pendingMakeupsCount: (ctx.makeupRequests || []).filter((m) => m.status === 'pending').length,
      openStudentQuestionsCount: (ctx.studentQuestions || []).filter((q) => q.status === 'open').length,
      conflictsCount: conflicts.length,
    },
    todaySchedule: ctx.schedule
      .filter((s) => s.dayOfWeek === todayArabicDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((s) => ({
        groupName: s.groupName,
        startTime: s.startTime,
        endTime: s.endTime,
        notes: s.notes || '',
        attendanceRecordedToday: todayAtt.some((a) => a.groupId === s.groupId),
      })),
    tomorrowSchedule: ctx.schedule
      .filter((s) => s.dayOfWeek === tomorrowArabicDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((s) => ({
        groupName: s.groupName,
        startTime: s.startTime,
        endTime: s.endTime,
        notes: s.notes || '',
      })),
    groupsSummary: activeGroups.map((g) => ({
      name: g.name,
      grade: g.grade,
      subject: g.subject,
      system: g.system,
      monthlyFee: g.monthlyFee,
      studentCount: activeStudents.filter((s) => s.groupIds.includes(g.id)).length,
    })),
    studentsDigest,
    recentExams: ctx.exams.slice(0, 12).map((ex) => {
      const exAtt = ctx.attempts.filter((a) => a.examId === ex.id && a.status !== 'in_progress' && Number(a.maxScore) > 0);
      const avgPct =
        exAtt.length > 0
          ? Math.round(
              exAtt.reduce(
                (acc, a) => acc + ((Number(a.totalScore ?? a.objectiveScore ?? 0)) / (Number(a.maxScore) || 1)) * 100,
                0
              ) / exAtt.length
            )
          : null;
      return {
        title: ex.title,
        subject: ex.subject,
        grade: ex.grade,
        published: ex.published,
        questionCount: ex.questions.length,
        attemptCount: exAtt.length,
        avgPct,
      };
    }),
    librarySummary: ctx.libraryItems.slice(0, 25).map((l) => ({
      title: l.title,
      subject: l.subject,
      grade: l.grade,
      unit: l.unit || '',
      lesson: l.lesson || '',
      snippet: (l.extractedText || '').slice(0, 600),
    })),
    questionBankStats: {
      totalCount: ctx.questionBank.length,
      unusedCount: ctx.questionBank.filter((q) => (q.usageCount || 0) === 0).length,
    },
    openStudentQuestions: (ctx.studentQuestions || [])
      .filter((q) => q.status === 'open')
      .slice(0, 10)
      .map((q) => ({ studentName: q.studentName, subject: q.subject, question: q.questionText })),
    pendingJoinRequests: ctx.joinRequests
      .filter((j) => j.status === 'pending')
      .slice(0, 20)
      .map((j) => ({
        id: j.id,
        studentName: j.studentName,
        parentName: j.parentName,
        parentPhone: j.parentPhone,
        stage: j.stage,
        grade: j.grade,
        system: j.system,
        subject: j.subject,
        preferredGroupId: j.preferredGroupId,
        notes: j.notes || '',
        createdAt: j.createdAt,
      })),
    customLibraryFolders: ctx.settings?.customLibraryFolders || [],
    customExamCategories: ctx.settings?.customExamCategories || [],
    customBands: (ctx.settings?.customBands || []).map((b) => ({
      id: b.id,
      title: b.title,
      targetArea: b.targetArea,
      itemsCount: b.items.length,
      items: b.items.slice(0, 15).map((i) => i.label),
    })),
    activeContext: {
      activeSection: ctx.activeSection || 'dashboard',
      activeSectionLabel: ctx.activeSectionLabel || SECTION_ARABIC_NAMES[ctx.activeSection || 'dashboard'] || '',
      sectionSubAction: ctx.sectionSubAction || '',
    },
    topConflicts: conflicts.slice(0, 8).map((c) => ({ title: c.title, severity: c.severity, description: c.description })),
  };
}

// ---------- Deep Local Analytics Solver (Offline-Capable Intelligence) ----------

function trySolveLocalAnalyticsQuery(
  rawInput: string,
  ctx: AssistantPlatformContext
): AssistantTurnOutput | null {
  const input = rawInput.trim();
  const norm = normalizeArabicCompare(normalizeDigitsAndDialect(input));
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const currentMonth = todayIso.slice(0, 7);
  const dayMap: Record<number, string> = {
    6: 'السبت',
    0: 'الأحد',
    1: 'الإثنين',
    2: 'الثلاثاء',
    3: 'الأربعاء',
    4: 'الخميس',
    5: 'الجمعة',
  };
  const todayArabicDay = dayMap[now.getDay()] || 'السبت';
  const tomorrowArabicDay = dayMap[new Date(now.getTime() + 86400000).getDay()] || 'الأحد';
  const activeStudents = ctx.students.filter((s) => !s.isArchived);
  const activeGroups = ctx.groups.filter((g) => g.status === 'active');

  // A. Conversational Greetings -> Immediate Live Operational Briefing
  if (
    /^(?:اهلا|أهلا|مرحبا|السلام عليكم|صباح الخير|مساء الخير|ازيك|عامل ايه|هاي|hello|hi)(?:\s|$|!|؟)/.test(norm) &&
    norm.length < 36
  ) {
    return {
      replyText: buildAutoDailySummary(ctx),
      engineSource: 'local_analytics',
      suggestedActions: [
        { label: 'تحليل مستوى الطلاب', prompt: 'مين أكتر طلاب متفوقين ومين محتاج متابعة؟' },
        { label: 'جدول حصص اليوم', prompt: 'إيه جدول حصص اليوم وبكرة؟' },
        { label: 'الوضع المالي والمتأخرين', prompt: 'إجمالي الإيرادات والمصروفات الشهر ده ومين مادفعش؟' },
      ],
    };
  }

  // B. Schedule & Classes Inquiries
  if (
    norm.includes('جدول') ||
    norm.includes('حصص') ||
    norm.includes('مواعيد') ||
    norm.includes('حصه النهارده') ||
    norm.includes('حصه بكره') ||
    norm.includes('عندنا ايه النهارده')
  ) {
    const todaySlots = ctx.schedule
      .filter((s) => s.dayOfWeek === todayArabicDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const tomorrowSlots = ctx.schedule
      .filter((s) => s.dayOfWeek === tomorrowArabicDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const todayAtt = ctx.attendance.filter((a) => a.date === todayIso);

    const rows = [
      ...todaySlots.map((s) => [
        `اليوم (${todayArabicDay})`,
        s.groupName,
        `${s.startTime} - ${s.endTime}`,
        s.notes ? `${s.subject} — ${s.notes}` : s.subject || 'غير محدد',
        todayAtt.some((a) => a.groupId === s.groupId) ? 'تم رصد الحضور' : 'بانتظار الحضور',
      ]),
      ...tomorrowSlots.map((s) => [
        `غداً (${tomorrowArabicDay})`,
        s.groupName,
        `${s.startTime} - ${s.endTime}`,
        s.notes ? `${s.subject} — ${s.notes}` : s.subject || 'غير محدد',
        'مجدولة',
      ]),
    ];

    return {
      engineSource: 'local_analytics',
      replyText:
        rows.length === 0
          ? `لا توجد حصص مجدولة ليوم ${todayArabicDay} أو غداً (${tomorrowArabicDay}). إجمالي الحصص في الجدول الأسبوعي: ${ctx.schedule.length} حصة.`
          : `لديك اليوم (${todayArabicDay}) ${todaySlots.length} حصة، وغداً (${tomorrowArabicDay}) ${tomorrowSlots.length} حصة:`,
      tablePreview:
        rows.length > 0
          ? {
              title: 'جدول الحصص القريب',
              columns: ['اليوم', 'المجموعة', 'الموعد', 'المادة / الملاحظات', 'الحالة'],
              rows,
            }
          : undefined,
      suggestedActions: [
        { label: 'فتح الجدول والحضور', navSection: 'schedule_attendance', navSubAction: 'schedule' },
        { label: 'تسجيل حضور سريع', prompt: 'سجل حضور: ' },
      ],
    };
  }

  // C. Financial Analytics (Revenue, Expenses, Net Profit, Unpaid Students)
  if (
    norm.includes('ايراد') ||
    norm.includes('مصروف') ||
    norm.includes('مكسب') ||
    norm.includes('صافي') ||
    norm.includes('فلوس') ||
    norm.includes('ماليه') ||
    norm.includes('مالي') ||
    norm.includes('مادفعش') ||
    norm.includes('مدفعش') ||
    norm.includes('لم يدفع') ||
    norm.includes('لم يسدد') ||
    norm.includes('متاخرين عن الدفع') ||
    ((norm.includes('دفع') || norm.includes('سدد') || norm.includes('مدفوعات')) &&
      (norm.includes('مين') || norm.includes('كم') || norm.includes('كام') || norm.includes('اجمالي') || norm.includes('اعرض')))
  ) {
    const monthPays = ctx.payments.filter((p) => p.monthKey === currentMonth);
    const todayPays = ctx.payments.filter((p) => p.paymentDate === todayIso);
    const monthExps = ctx.expenses.filter((e) => e.monthKey === currentMonth);

    const monthRevenue = monthPays.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
    const todayRevenue = todayPays.reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
    const totalExpenses = monthExps.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const netIncome = monthRevenue - totalExpenses;

    const paidByStudent = new Map<string, number>();
    for (const p of monthPays) {
      paidByStudent.set(p.studentId, (paidByStudent.get(p.studentId) || 0) + (Number(p.paidAmount) || 0));
    }

    const unpaidList = activeStudents
      .map((s) => {
        const fee = Number(s.monthlyFee || ctx.groups.find((g) => s.groupIds.includes(g.id))?.monthlyFee || 250);
        const paid = paidByStudent.get(s.id) || 0;
        const rem = Math.max(0, fee - paid);
        return { stu: s, fee, paid, rem };
      })
      .filter((x) => x.rem > 0)
      .sort((a, b) => b.rem - a.rem);

    const expectedTotal = activeStudents.reduce(
      (s, stu) => s + Number(stu.monthlyFee || ctx.groups.find((g) => stu.groupIds.includes(g.id))?.monthlyFee || 250),
      0
    );
    const collectionPct = expectedTotal > 0 ? Math.round((monthRevenue / expectedTotal) * 100) : 0;

    return {
      engineSource: 'local_analytics',
      replyText: [
        `التحليل المالي لشهر ${currentMonth}:`,
        `• المحصل اليوم (${todayIso}): ${todayRevenue.toLocaleString('ar-EG')} ج.م (${todayPays.length} عملية).`,
        `• إجمالي إيرادات الشهر: ${monthRevenue.toLocaleString('ar-EG')} ج.م من أصل متوقع ${expectedTotal.toLocaleString('ar-EG')} ج.م (نسبة تحصيل ${collectionPct}%).`,
        `• مصروفات الشهر المسجلة: ${totalExpenses.toLocaleString('ar-EG')} ج.م · الصافي الحالي: ${netIncome.toLocaleString('ar-EG')} ج.م.`,
        `• الطلاب المتبقي عليهم سداد هذا الشهر: ${unpaidList.length} طالب.`,
      ].join('\n'),
      tablePreview:
        unpaidList.length > 0
          ? {
              title: `الطلاب غير المسددين بالكامل (${currentMonth})`,
              columns: ['الطالب', 'الصف', 'المدفوع', 'المتبقي', 'هاتف ولي الأمر'],
              rows: unpaidList.slice(0, 20).map((x) => [
                x.stu.fullName,
                x.stu.grade,
                `${x.paid} ج.م`,
                `${x.rem} ج.م`,
                x.stu.parentPhone || 'غير مسجل',
              ]),
            }
          : undefined,
      suggestedActions: [
        { label: 'قسم المدفوعات والمالية', navSection: 'payments' },
        { label: 'تصدير تقرير تحصيل شهري', prompt: 'اعمل تقرير التحصيل المالي الشهري' },
      ],
    };
  }

  // D. Attendance & Absence Analytics Questions (without falsely triggering batch attendance parser!)
  if (
    (norm.includes('غياب') || norm.includes('غاب') || norm.includes('غايبين') || norm.includes('حضور') || norm.includes('نسبه الحضور')) &&
    (norm.includes('مين') || norm.includes('كم') || norm.includes('كام') || norm.includes('نسبه') || norm.includes('اعرض') || norm.includes('تحليل') || norm.includes('احصائ') || input.includes('؟'))
  ) {
    const todayAtt = ctx.attendance.filter((a) => a.date === todayIso);
    const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const weekAtt = ctx.attendance.filter((a) => a.date >= weekAgo);
    const weekAbsent = weekAtt.filter((a) => a.status === 'absent');

    const absCountMap = new Map<string, { name: string; count: number; lastDate: string }>();
    for (const a of ctx.attendance) {
      if (a.status !== 'absent') continue;
      const cur = absCountMap.get(a.studentId) || {
        name: a.studentName || ctx.students.find((s) => s.id === a.studentId)?.fullName || a.studentId,
        count: 0,
        lastDate: a.date,
      };
      cur.count += 1;
      if (a.date > cur.lastDate) cur.lastDate = a.date;
      absCountMap.set(a.studentId, cur);
    }
    const repeatAbsentees = Array.from(absCountMap.values())
      .filter((x) => x.count >= 2)
      .sort((a, b) => b.count - a.count);

    const totalAll = ctx.attendance.length;
    const presentAll = ctx.attendance.filter((a) => a.status === 'present' || a.status === 'late').length;
    const ratePct = totalAll > 0 ? Math.round((presentAll / totalAll) * 100) : 0;
    const todayAbsentNames = Array.from(
      new Set(
        todayAtt
          .filter((a) => a.status === 'absent')
          .map((a) => a.studentName || ctx.students.find((s) => s.id === a.studentId)?.fullName || a.studentId)
      )
    );
    const weekAbsentNames = Array.from(
      new Set(
        weekAbsent.map((a) => a.studentName || ctx.students.find((s) => s.id === a.studentId)?.fullName || a.studentId)
      )
    );

    return {
      engineSource: 'local_analytics',
      replyText: [
        `ملخص تحليل الحضور والغياب:`,
        `• اليوم (${todayIso}): ${todayAtt.length} سجل (حاضر: ${todayAtt.filter((a) => a.status === 'present').length} · متأخر: ${todayAtt.filter((a) => a.status === 'late').length} · غائب: ${todayAtt.filter((a) => a.status === 'absent').length}).`,
        todayAbsentNames.length > 0 ? `• غياب اليوم: ${todayAbsentNames.slice(0, 8).join('، ')}.` : null,
        `• خلال آخر 7 أيام: ${weekAbsent.length} حالة غياب من ${weekAtt.length} سجل مرصود${weekAbsentNames.length > 0 ? ` (${weekAbsentNames.slice(0, 6).join('، ')})` : ''}.`,
        `• معدل الحضور العام بالمنصة: ${totalAll > 0 ? `${ratePct}%` : 'لا توجد سجلات حضور بعد'}.`,
        repeatAbsentees.length > 0
          ? `• طلاب تكرر غيابهم (مرتان فأكثر): ${repeatAbsentees.slice(0, 5).map((r) => `${r.name} (${r.count} مرات)`).join('، ')}.`
          : '• لا توجد حالات تكرار غياب مسجلة حالياً.',
      ]
        .filter(Boolean)
        .join('\n'),
      tablePreview:
        repeatAbsentees.length > 0 || weekAbsent.length > 0
          ? {
              title: repeatAbsentees.length > 0 ? 'الطلاب الأكثر غياباً' : 'حالات الغياب في آخر 7 أيام',
              columns: ['الطالب', 'العدد / التاريخ', 'الملاحظة'],
              rows:
                repeatAbsentees.length > 0
                  ? repeatAbsentees.slice(0, 15).map((r) => [r.name, `${r.count} مرات`, `آخر غياب: ${r.lastDate}`])
                  : weekAbsent.slice(0, 15).map((a) => [
                      a.studentName || ctx.students.find((s) => s.id === a.studentId)?.fullName || a.studentId,
                      a.date,
                      ctx.groups.find((g) => g.id === a.groupId)?.name || '—',
                    ]),
            }
          : undefined,
      suggestedActions: [
        { label: 'سجل الحضور والغياب', navSection: 'schedule_attendance', navSubAction: 'attendance' },
        { label: 'تقرير غياب أسبوعي للتصدير', prompt: 'اعمل تقرير الغياب الأسبوعي' },
      ],
    };
  }

  // E. Student Performance, Top Stars, Weak/At-Risk Students
  if (
    norm.includes('متفوق') ||
    norm.includes('اشطر') ||
    norm.includes('اوائل') ||
    norm.includes('اعلي درجات') ||
    norm.includes('مستوي الطلاب') ||
    norm.includes('اداء الطلاب') ||
    norm.includes('متعثر') ||
    norm.includes('متراجع') ||
    norm.includes('ضعيف') ||
    norm.includes('محتاج متابع') ||
    norm.includes('محتاجين متابع')
  ) {
    const scored = activeStudents
      .map((s) => {
        const sAtts = ctx.attempts.filter(
          (a) => a.studentId === s.id && a.status !== 'in_progress' && Number(a.maxScore) > 0
        );
        const avgPct =
          sAtts.length > 0
            ? Math.round(
                sAtts.reduce(
                  (acc, a) => acc + ((Number(a.totalScore ?? a.objectiveScore ?? 0)) / (Number(a.maxScore) || 1)) * 100,
                  0
                ) / sAtts.length
              )
            : null;
        const weakLessons = new Set<string>();
        sAtts.forEach((a) =>
          (a.questionBreakdown || []).forEach((q) => {
            if (q.isCorrect === false && q.lesson) weakLessons.add(q.lesson);
          })
        );
        return { stu: s, avgPct, examCount: sAtts.length, weakLessons: Array.from(weakLessons) };
      })
      .filter((x) => x.avgPct !== null);

    if (scored.length === 0) {
      return {
        engineSource: 'local_analytics',
        replyText: `يوجد حالياً ${activeStudents.length} طالب نشط، ولكن لا توجد محاولات امتحانات مصححة أو مكتملة مسجلة بعد لحساب نسب التفوق والتعثر بدقة.`,
        suggestedActions: [
          { label: 'قسم النتائج والتقارير', navSection: 'results' },
          { label: 'اعمل امتحان جديد للطلاب', prompt: 'اعمل امتحان عربي 10 أسئلة للصف الأول الإعدادي مع نموذج الإجابة' },
        ],
      };
    }

    const sortedTop = [...scored].sort((a, b) => (b.avgPct ?? 0) - (a.avgPct ?? 0));
    const struggling = sortedTop.filter((x) => (x.avgPct ?? 100) < 70).reverse();
    const overallAvg = Math.round(scored.reduce((s, x) => s + (x.avgPct ?? 0), 0) / scored.length);

    return {
      engineSource: 'local_analytics',
      replyText: [
        `تحليل المستوى الأكاديمي لـ ${scored.length} طالب لديهم نتائج مسجلة (المتوسط العام: ${overallAvg}%):`,
        `• أبرز المتفوقين: ${sortedTop.slice(0, 4).map((x) => `${x.stu.fullName} (${x.avgPct}%)`).join('، ')}.`,
        struggling.length > 0
          ? `• طلاب يحتاجون متابعة أو مراجعة علاجية (أقل من 70%): ${struggling.slice(0, 5).map((x) => `${x.stu.fullName} (${x.avgPct}%)`).join('، ')}.`
          : '• ممتاز! جميع الطلاب المختبرين حالياً فوق 70%.',
      ].join('\n'),
      tablePreview: {
        title: 'ترتيب أداء الطلاب من النتائج الحقيقية',
        columns: ['الطالب', 'الصف', 'المتوسط', 'الامتحانات', 'دروس تحتاج دعم'],
        rows: sortedTop.slice(0, 15).map((x) => [
          x.stu.fullName,
          x.stu.grade,
          `${x.avgPct}%`,
          String(x.examCount),
          x.weakLessons.slice(0, 2).join('، ') || 'جيد',
        ]),
      },
      suggestedActions: [
        { label: 'النتائج ولوحة الشرف', navSection: 'results' },
        { label: 'مصنع الامتحانات', navSection: 'exams' },
      ],
    };
  }

  // F. Specific Student Lookup by Name in Question
  const mentionedStudent = activeStudents.find((s) => {
    const fullN = normalizeArabicCompare(s.fullName);
    if (norm.includes(fullN)) return true;
    const words = fullN.split(' ').filter((w) => w.length >= 3);
    return words.length >= 2 && norm.includes(`${words[0]} ${words[1]}`);
  });
  if (
    mentionedStudent &&
    (norm.includes('مستوي') ||
      norm.includes('حاله') ||
      norm.includes('ملف') ||
      norm.includes('اخبار') ||
      norm.includes('بيانات') ||
      norm.includes('درجات') ||
      norm.includes('تحليل') ||
      norm.includes('تقرير') ||
      norm.includes('معلومات') ||
      norm.includes('تفاصيل') ||
      input.includes('؟'))
  ) {
    const stuAtt = ctx.attendance.filter((a) => a.studentId === mentionedStudent.id);
    const absCount = stuAtt.filter((a) => a.status === 'absent').length;
    const stuAttempts = ctx.attempts.filter(
      (a) => a.studentId === mentionedStudent.id && a.status !== 'in_progress' && Number(a.maxScore) > 0
    );
    const avgPct =
      stuAttempts.length > 0
        ? Math.round(
            stuAttempts.reduce(
              (acc, a) => acc + ((Number(a.totalScore ?? a.objectiveScore ?? 0)) / (Number(a.maxScore) || 1)) * 100,
              0
            ) / stuAttempts.length
          )
        : null;
    const stuPaidMonth = ctx.payments
      .filter((p) => p.studentId === mentionedStudent.id && p.monthKey === currentMonth)
      .reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
    const reqFee = Number(mentionedStudent.monthlyFee || 250);
    const groupNames = mentionedStudent.groupIds
      .map((gid) => ctx.groups.find((g) => g.id === gid)?.name || gid)
      .join('، ');

    return {
      engineSource: 'local_analytics',
      replyText: [
        `ملخص ملف الطالب: ${mentionedStudent.fullName}`,
        `• الصف والنظام: ${mentionedStudent.grade} (${mentionedStudent.system}) · المجموعات: ${groupNames || 'غير مرتبط'}.`,
        `• الحضور: ${stuAtt.length} سجل مرصود (غياب: ${absCount}).`,
        `• الامتحانات: ${avgPct !== null ? `متوسط ${avgPct}% عبر ${stuAttempts.length} امتحان` : 'لم يؤدِ امتحانات مصححة بعد'}.`,
        `• سداد شهر ${currentMonth}: دفع ${stuPaidMonth} ج.م من أصل ${reqFee} ج.م (المتبقي: ${Math.max(0, reqFee - stuPaidMonth)} ج.م).`,
        `• هاتف ولي الأمر: ${mentionedStudent.parentPhone || 'غير مسجل'}.`,
      ].join('\n'),
      suggestedActions: [
        { label: `كشف حساب ${mentionedStudent.fullName}`, prompt: `كشف حساب الطالب ${mentionedStudent.fullName}` },
        { label: 'قسم الطلاب', navSection: 'students' },
      ],
    };
  }

  // G. Daily Tasks / Platform Overview / Groups Summary
  if (
    norm.includes('لخص') ||
    norm.includes('ملخص') ||
    norm.includes('المهام') ||
    norm.includes('الوضع ايه') ||
    norm.includes('المفروض اعمل') ||
    norm.includes('المجموعات') ||
    norm.includes('عدد الطلاب') ||
    norm.includes('كم طالب') ||
    norm.includes('كام طالب')
  ) {
    const groupRows = activeGroups.map((g) => [
      g.name,
      g.grade,
      g.subject,
      String(activeStudents.filter((s) => s.groupIds.includes(g.id)).length),
      `${g.monthlyFee} ج.م`,
    ]);

    return {
      engineSource: 'local_analytics',
      replyText: buildAutoDailySummary(ctx),
      tablePreview:
        groupRows.length > 0
          ? {
              title: `توزيع الطلاب على المجموعات النشطة (${activeGroups.length})`,
              columns: ['المجموعة', 'الصف', 'المادة', 'الطلاب', 'الرسوم'],
              rows: groupRows,
            }
          : undefined,
      suggestedActions: [
        { label: 'متابعة الأعمال والتعارضات', prompt: 'اعرض متابعة الأعمال والمهام المتأخرة' },
        { label: 'الطلاب والمجموعات', navSection: 'students' },
      ],
    };
  }

  // H. Offline WhatsApp Parent Message Draft Helper
  if ((norm.includes('واتساب') || norm.includes('رساله لولي') || norm.includes('رسالة لولي')) && mentionedStudent) {
    const msgText = `السلام عليكم ولي أمر الطالب/ة ${mentionedStudent.fullName}، نود إطلاعكم على متابعة مستوى الطالب معنا في ${mentionedStudent.subjects.join(' و')} ونتمنى دوام التفوق والالتزام. تحياتي: أ/ ${ctx.settings.teacherName}.`;
    return {
      engineSource: 'local_analytics',
      replyText: `مسودة رسالة جاهزة لولي أمر الطالب (${mentionedStudent.fullName}):\n\n"${msgText}"`,
      suggestedActions: [{ label: 'نسخ نص الرسالة', copyText: msgText }],
    };
  }

  return null;
}

// ---------- Local NLU & Multi-Turn Command Parser ----------

export async function parseAssistantTurn(
  rawInput: string,
  ctx: AssistantPlatformContext,
  activeDraft?: AssistantMultiTurnDraft | null
): Promise<AssistantTurnOutput> {
  const input = rawInput.trim();
  const norm = normalizeArabicCompare(normalizeDigitsAndDialect(input));

  // Cancel active multi-turn draft explicitly
  if (norm === 'الغاء' || norm === 'الغي' || norm === 'بلاش' || norm === 'الغاء العملية') {
    return {
      replyText: 'تم إلغاء المسودة الحالية بالكامل دون حفظ أي تعديلات.',
      nextDraft: null,
    };
  }

  // Mid-flow modification on an existing exam/note draft (e.g. "خلي عدد الأسئلة 30 بدل 20")
  if (
    activeDraft?.intent === 'create_exam_or_note' &&
    (norm.includes('بدل') || norm.includes('خلي') || norm.includes('عدل') || norm.includes('غير') || norm.includes('نسختين') || norm.includes('نموذج اجاب') || norm.includes('وحد') || norm.includes('درس') || detectGrade(input).grade || detectSubjects(input, ctx.settings.customSubjects).length > 0 || /^\d+$/.test(norm))
  ) {
    const updatedDraft: AssistantMultiTurnDraft = { ...activeDraft };
    const newGrade = detectGrade(input).grade;
    if (newGrade) updatedDraft.grade = newGrade;
    const newSubj = detectSubjects(input, ctx.settings.customSubjects)[0];
    if (newSubj) updatedDraft.subject = newSubj;

    // Extract replacement number e.g. "30 بدل 20" -> takes first number (30)
    const countMatch = normalizeDigitsAndDialect(input).match(/(\d+)\s*(?:بدل|سؤال|اسئله|اسئلة)/i) || normalizeDigitsAndDialect(input).match(/^(\d+)$/);
    if (countMatch) {
      updatedDraft.questionCount = Math.min(200, Math.max(1, Number(countMatch[1])));
    }
    if (norm.includes('نسختين') || norm.includes('نموذجين')) updatedDraft.variantsCount = 2;
    if (norm.includes('اجابه') || norm.includes('اجابات')) updatedDraft.includeAnswerKey = true;

    const unitMatch = input.match(/(?:الوحدة\s+[^\s،]+(?:\s+[^\s،]+)?|وحدة\s+[^\s،]+)/i);
    if (unitMatch) updatedDraft.unit = unitMatch[0].trim();
    const lessonMatch = input.match(/(?:درس\s+[^\s،]+(?:\s+[^\s،]+)?)/i);
    if (lessonMatch) updatedDraft.lesson = lessonMatch[0].replace(/^درس\s+/, '').trim();

    return finalizeExamOrNoteTurn(updatedDraft, ctx);
  }

  // 0A. Offline-First Dynamic Extensibility & Pasted Content Routing (works even without Gemini!)
  const offlineCommandTurn = tryParseOfflinePlatformCommand(input, ctx);
  if (offlineCommandTurn) {
    return offlineCommandTurn;
  }

  // 0B. Check Deep Local Analytics Solver BEFORE any rigid write regexes so questions like
  // "مين غاب الأسبوع ده؟" or "كم دفع؟" don't falsely trigger batch attendance/payment writers!
  if (!isExplicitWriteOrDeterministicToolCommand(input, activeDraft)) {
    const analyticsAnswer = trySolveLocalAnalyticsQuery(input, ctx);
    if (analyticsAnswer) {
      return { ...analyticsAnswer, nextDraft: null };
    }
  }

  // 1. Conflict Scan Intent
  if (norm.includes('تعارض') || norm.includes('فحص البيانات') || norm.includes('تكرار') || norm.includes('فحص الاخطاء')) {
    const conflicts = scanPlatformConflicts(ctx);
    return {
      engineSource: 'local_rules',
      replyText:
        conflicts.length === 0
          ? 'تم فحص بيانات المنصة بالكامل محلياً: لا توجد تعارضات أو تكرارات في ملفات الطلاب أو المدفوعات أو الحضور أو المجموعات.'
          : `تم اكتشاف ${conflicts.length} ملاحظة/تعارض تحتاج مراجعة:`,
      tablePreview:
        conflicts.length > 0
          ? {
              title: 'نتائج الفحص الذكي لتعارضات المنصة',
              columns: ['النوع', 'الأهمية', 'العنوان', 'التفصيل'],
              rows: conflicts.map((c) => [c.category, c.severity === 'high' ? 'عالية' : c.severity === 'medium' ? 'متوسطة' : 'منخفضة', c.title, c.description]),
            }
          : undefined,
      nextDraft: null,
    };
  }

  // 2. Operations Summary / Follow-Up Center Intent
  if (norm.includes('متابعه الاعمال') || norm.includes('المهام المتاخره') || norm.includes('المعلق') || norm.includes('جدول بكره') || norm.includes('ايه اللي خلص')) {
    const ops = await buildOperationsSummary(ctx);
    const rows: string[][] = [
      ...ops.completedToday.map((c) => ['مكتمل اليوم', c]),
      ...ops.pendingTeacherReview.map((p) => ['بانتظار مراجعتك', `${p.label}: ${p.count}`]),
      ...ops.overdueItems.map((o) => ['متأخر', o]),
      ...ops.failedOrPendingSync.map((f) => ['مزامنة/تنبيه', f]),
      ...ops.tomorrowTasks.map((t) => ['مجدول غداً', t]),
    ];
    return {
      engineSource: 'local_analytics',
      replyText: `ملخص مركز متابعة الأعمال الحقيقي من سجلات المنصة:\n${buildAutoDailySummary(ctx)}`,
      tablePreview: {
        title: 'تفاصيل مركز متابعة الأعمال',
        columns: ['التصنيف', 'التفاصيل الفعلية'],
        rows: rows.length > 0 ? rows : [['الحالة', 'لا توجد مهام متأخرة أو معلقة حالياً']],
      },
      nextDraft: null,
    };
  }

  // 3. Report Intent (Tier 1 Direct)
  if (norm.includes('تقرير') || norm.includes('كشف حساب') || norm.includes('احصائيات')) {
    const rep = generateLocalReportArtifact(input, ctx);
    await saveAssistantArtifact(rep);
    return {
      engineSource: 'local_rules',
      replyText: `تم إعداد "${rep.title}" مباشرة من بيانات المنصة الفعلية (${rep.reportMeta?.recordCount || 0} سجل). يمكنك تصديره Word أو CSV أو طباعته A4 من تبويب الملفات الناتجة.`,
      artifact: rep,
      tablePreview: rep.reportMeta
        ? {
            title: rep.title,
            columns: rep.reportMeta.columns,
            rows: rep.reportMeta.rows.slice(0, 20),
          }
        : undefined,
      nextDraft: null,
    };
  }

  // 4. Delete / Archive Student Intent (Tier 3 SPECIAL APPROVAL)
  if ((norm.includes('حذف') || norm.includes('احذف') || norm.includes('امسح') || norm.includes('ارشف')) && norm.includes('طالب')) {
    if (!ctx.isSectionPermitted('students')) {
      return { replyText: 'عذراً، لا تملك صلاحية تعديل أو حذف ملفات الطلاب.' };
    }
    const cleanTarget = input.replace(/(?:احذف|حذف|امسح|ارشف|أرشف)\s*(?:الطالب|الطالبة|طالب|طالبة)?\s*/gi, '').trim();
    const match = matchStudentByToken(cleanTarget, ctx.students);
    if (match.unmatched) {
      return { replyText: `لم أجد طالباً باسم "${cleanTarget}" لحذفه أو أرشفته.` };
    }
    if (match.ambiguous.length > 1) {
      return {
        replyText: `توجد عدة أسماء مطابقة لـ "${cleanTarget}". حدد الطالب المقصود بدقة أولاً:`,
        ambiguities: [
          {
            field: 'student',
            originalToken: cleanTarget,
            question: 'اختر الطالب المقصود للحذف/الأرشفة:',
            options: match.ambiguous.map((s) => ({
              id: s.id,
              label: s.fullName,
              sublabel: `${s.grade} · ${s.system}`,
              value: s.fullName,
            })),
          },
        ],
      };
    }
    const stu = match.exact!;
    const mode: 'archive' | 'delete' = norm.includes('ارشف') ? 'archive' : 'delete';
    const plan: AssistantActionPlan = {
      planId: makeId('plan'),
      intent: 'delete_student',
      tier: 'special',
      title: mode === 'delete' ? `تحذير: حذف الطالب نهائياً (${stu.fullName})` : `أرشفة الطالب (${stu.fullName})`,
      summary:
        mode === 'delete'
          ? `عملية عالية الخطورة: سيتم حذف ملف الطالب "${stu.fullName}" (${stu.grade}). يرجى تأكيد الموافقة الخاصة.`
          : `نقل الطالب "${stu.fullName}" إلى الأرشيف مع الاحتفاظ بسجلاته.`,
      status: 'pending',
      warnings: mode === 'delete' ? ['هذه العملية تحذف سجل الطالب وتتطلب موافقة خاصة صريحة.'] : [],
      deleteTargetStudent: { id: stu.id, fullName: stu.fullName, grade: stu.grade, mode },
    };
    return {
      engineSource: 'local_rules',
      replyText: 'هذه عملية حساسة تتطلب موافقة خاصة صريحة قبل التنفيذ. راجع التفاصيل أدناه:',
      plan,
      nextDraft: null,
    };
  }

  // 5. Add Student Intent (Tier 2 APPROVAL)
  if (isAddStudentCommandNorm(norm)) {
    if (!ctx.isSectionPermitted('students')) {
      return { replyText: 'عذراً، لا تملك صلاحية إدارة الطلاب.' };
    }

    const phonesFound = normalizeDigitsAndDialect(input).match(/\b01[0125]\d{8}\b/g) || [];
    const studentPhone = norm.includes('هاتف الطالب') || norm.includes('رقم الطالب') ? phonesFound[0] || '' : '';
    const parentPhone =
      norm.includes('ولي الامر') || norm.includes('ابوه') || norm.includes('والده')
        ? phonesFound[studentPhone ? 1 : 0] || ''
        : phonesFound[0] || '';

    const { grade, stage } = detectGrade(input);
    const system = detectSystem(input);
    const detectedSubs = detectSubjects(input, ctx.settings.customSubjects);
    const validSubjects = detectedSubs.filter((s) =>
      ctx.settings.subjects.includes(s) || (SUBJECTS as readonly string[]).includes(s)
    );
    const unsupportedSubjects = detectedSubs.filter((s) => !validSubjects.includes(s));

    const nameCandidate = extractStudentNameFromCommand(input);

    const finalGrade = grade || 'الصف الأول الإعدادي';
    const finalStage =
      stage ||
      (finalGrade.includes('الابتدائي')
        ? 'المرحلة الابتدائية'
        : finalGrade.includes('الإعدادي')
        ? 'المرحلة الإعدادية'
        : finalGrade.includes('التربوية') || finalGrade.includes('التربوي')
        ? 'الدبلومة التربوية (التربوي)'
        : 'المرحلة الثانوية');
    const finalSystem =
      system ||
      (finalStage === 'المرحلة الابتدائية'
        ? 'التربية والتعليم'
        : finalStage === 'المرحلة الثانوية'
        ? 'الثانوية العامة'
        : finalStage === 'الدبلومة التربوية (التربوي)'
        ? 'الدبلومة التربوية'
        : 'التربية والتعليم');
    const finalSubjects =
      validSubjects.length > 0
        ? validSubjects
        : finalStage === 'المرحلة الثانوية'
        ? ['التاريخ']
        : finalStage === 'الدبلومة التربوية (التربوي)'
        ? ['التربوي']
        : ['اللغة العربية'];

    // Prep Arabic rule: check if system wasn't explicitly specified
    const missingSystemAmbiguity =
      !system && finalStage === 'المرحلة الإعدادية' && finalSubjects.includes('اللغة العربية');

    const matchedGroupIds: string[] = [];
    const autoProvisionSubjects: string[] = [];
    const missingGroupSubjects: string[] = [...unsupportedSubjects];
    for (const subj of finalSubjects) {
      const grp =
        strictMatchGroupForStudent(ctx.groups, finalGrade, finalSystem, subj) ||
        findMatchingGroup(ctx.groups, finalGrade, finalSystem, subj);
      if (grp) {
        if (!matchedGroupIds.includes(grp.id)) matchedGroupIds.push(grp.id);
      } else {
        autoProvisionSubjects.push(subj);
      }
    }

    const firstMatchedFee =
      ctx.groups.find((g) => matchedGroupIds.includes(g.id))?.monthlyFee ||
      ctx.settings.defaultMonthlyFee ||
      250;

    // Duplicate check
    const duplicates = ctx.students
      .filter((s) => !s.isArchived)
      .filter(
        (s) =>
          (nameCandidate.length >= 2 && computeTextSimilarity(s.fullName, nameCandidate) >= 0.72) ||
          (parentPhone && s.parentPhone === parentPhone)
      )
      .map((s) => ({ id: s.id, fullName: s.fullName, grade: s.grade, parentName: s.parentName }));

    const warnings: string[] = [];
    if (duplicates.length > 0) {
      warnings.push(`تنبيه تكرار محتمل: يوجد طالب مسجل باسم مشابه (${duplicates.map((d) => d.fullName).join('، ')}).`);
    }
    if (missingGroupSubjects.length > 0) {
      warnings.push(`المواد التالية غير مفعلة في إعدادات المواد: (${missingGroupSubjects.join('، ')}).`);
    }
    if (missingSystemAmbiguity) {
      warnings.push('للصفوف الإعدادية في اللغة العربية، يُرجى التأكد من النظام الدراسي (الأزهر الشريف أو التربية والتعليم).');
    }

    const derivedParent = nameCandidate.split(/\s+/).slice(1).join(' ').trim();
    const stuDraft: AssistantStudentDraftPayload = {
      fullName: nameCandidate.length >= 2 ? nameCandidate : 'طالب جديد',
      studentPhone,
      parentName: derivedParent.length >= 2 ? derivedParent : 'ولي الأمر',
      parentPhone,
      stage: finalStage,
      grade: finalGrade,
      system: finalSystem,
      subjects: validSubjects.length > 0 ? validSubjects : finalSubjects,
      matchedGroupIds,
      missingGroupSubjects,
      monthlyFee: firstMatchedFee,
      duplicateMatches: duplicates,
    };

    const autoProvisionNote =
      autoProvisionSubjects.length > 0
        ? ` · إنشاء تلقائي لمجموعة (${autoProvisionSubjects.join('، ')}) عند الحفظ`
        : '';

    const plan: AssistantActionPlan = {
      planId: makeId('plan'),
      intent: 'add_student',
      tier: 'approval',
      title: `معاينة إضافة الطالب: ${stuDraft.fullName}`,
      summary: `الصف: ${stuDraft.grade} · النظام: ${stuDraft.system} · المجموعات المطابقة: ${matchedGroupIds.length}${autoProvisionNote}`,
      status: 'pending',
      warnings,
      studentDraft: stuDraft,
    };

    return {
      engineSource: 'local_rules',
      replyText: 'تم تجهيز بطاقة تسجيل الطالب الجديد. راجع البيانات والمجموعات المطابقة (يمكنك التعديل قبل الحفظ):',
      plan,
      nextDraft: null,
    };
  }

  // 6. Update Student Intent (Tier 2 APPROVAL)
  if ((norm.includes('عدل') || norm.includes('تعديل') || norm.includes('حدث') || norm.includes('غير بيانات')) && norm.includes('طالب')) {
    if (!ctx.isSectionPermitted('students')) {
      return { replyText: 'عذراً، لا تملك صلاحية تعديل بيانات الطلاب.' };
    }
    const cleanInput = normalizeDigitsAndDialect(input);
    const phoneMatch = cleanInput.match(/\b01[0125]\d{8}\b/)?.[0];
    const targetStu = ctx.students.find((s) => !s.isArchived && norm.includes(normalizeArabicCompare(s.fullName)));
    if (!targetStu) {
      return {
        replyText: 'حدد اسم الطالب الكامل المراد تعديل بياناته مع التعديل المطلوب (مثل: عدل رقم ولي أمر الطالب أحمد علي إلى 010...).',
      };
    }
    const plan: AssistantActionPlan = {
      planId: makeId('plan'),
      intent: 'update_student',
      tier: 'approval',
      title: `تعديل بيانات الطالب: ${targetStu.fullName}`,
      summary: phoneMatch ? `تحديث رقم الهاتف إلى ${phoneMatch}` : 'تحديث ملاحظات وبيانات الطالب',
      status: 'pending',
      warnings: [],
      studentUpdate: {
        studentId: targetStu.id,
        studentName: targetStu.fullName,
        changes: {
          parentPhone: norm.includes('ولي') && phoneMatch ? phoneMatch : undefined,
          studentPhone: !norm.includes('ولي') && phoneMatch ? phoneMatch : undefined,
          notes: !phoneMatch ? input : undefined,
        },
        beforeSnapshot: { ...targetStu },
      },
    };
    return {
      engineSource: 'local_rules',
      replyText: `تم تجهيز تعديل بيانات الطالب "${targetStu.fullName}". اضغط اعتماد للتنفيذ:`,
      plan,
    };
  }

  // 7. Search Students / Student Profile (Tier 1 DIRECT)
  if (norm.includes('ابحث عن طالب') || norm.includes('ملف الطالب') || norm.includes('بيانات الطالب') || norm.includes('المتأخرين عن الدفع') || norm.includes('الطلاب المتاخرين')) {
    if (!ctx.isSectionPermitted('students')) {
      return { replyText: 'عذراً، لا تملك صلاحية عرض بيانات الطلاب.' };
    }
    const active = ctx.students.filter((s) => !s.isArchived);
    if (norm.includes('متاخرين عن الدفع') || norm.includes('لم يدفع')) {
      const monthKey = new Date().toISOString().slice(0, 7);
      const paidIds = new Set(ctx.payments.filter((p) => p.monthKey === monthKey && p.status === 'paid').map((p) => p.studentId));
      const unpaid = active.filter((s) => !paidIds.has(s.id));
      return {
        engineSource: 'local_analytics',
        replyText: `الطلاب غير المسددين بالكامل لشهر ${monthKey}: ${unpaid.length} طالب.`,
        tablePreview: {
          title: `متابعة سداد شهر ${monthKey}`,
          columns: ['الطالب', 'الصف', 'المجموعة', 'الرسوم الشهرية'],
          rows: unpaid.slice(0, 25).map((s) => [
            s.fullName,
            s.grade,
            ctx.groups.find((g) => s.groupIds.includes(g.id))?.name || 'بدون مجموعة',
            `${s.monthlyFee || 250} ج.م`,
          ]),
        },
      };
    }

    const q = input.replace(/(?:ابحث\s+عن|ملف|بيانات|هات)\s*(?:الطالب|طالب)?/gi, '').trim();
    const matched = active.filter(
      (s) =>
        normalizeArabicCompare(s.fullName).includes(normalizeArabicCompare(q)) ||
        (s.parentPhone && s.parentPhone.includes(q)) ||
        normalizeArabicCompare(s.grade).includes(normalizeArabicCompare(q))
    );
    return {
      engineSource: 'local_analytics',
      replyText: matched.length > 0 ? `تم العثور على ${matched.length} طالب مطابق:` : `لا يوجد طلاب مطابقون لـ "${q}".`,
      tablePreview:
        matched.length > 0
          ? {
              title: 'نتائج البحث في سجل الطلاب',
              columns: ['الاسم', 'الصف', 'النظام', 'المجموعات', 'الهاتف', 'كود الطالب'],
              rows: matched.slice(0, 15).map((s) => [
                s.fullName,
                s.grade,
                s.system,
                s.groupIds.map((gid) => ctx.groups.find((g) => g.id === gid)?.name || gid).join('، ') || 'غير مرتبط',
                s.parentPhone || s.studentPhone || 'بدون هاتف',
                s.studentCode || '—',
              ]),
            }
          : undefined,
    };
  }

  // 8. Financial Operations (Tier 2 batch payments / Tier 3 correction)
  if (norm.includes('دفع') || norm.includes('سدد') || norm.includes('تصحيح مبلغ') || norm.includes('حذف دفعه')) {
    if (!ctx.isSectionPermitted('payments')) {
      return { replyText: 'عذراً، لا تملك صلاحية إدارة المدفوعات والمالية.' };
    }

    // Tier 3 documented correction / void of approved payment
    if (norm.includes('تصحيح') || norm.includes('تعديل دفعه') || norm.includes('حذف دفعه')) {
      const targetStu = ctx.students.find((s) => norm.includes(normalizeArabicCompare(s.fullName)));
      const latestPay = targetStu
        ? ctx.payments.filter((p) => p.studentId === targetStu.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
        : undefined;
      if (!targetStu || !latestPay) {
        return { replyText: 'حدد اسم الطالب المراد تسجيل قيد تصحيح مالي له ليتم العثور على أحدث دفعة معتمدة.' };
      }
      const nums = normalizeDigitsAndDialect(input).match(/\d+/g);
      const newAmount = nums && nums.length > 0 ? Number(nums[nums.length - 1]) : latestPay.paidAmount;
      const plan: AssistantActionPlan = {
        planId: makeId('plan'),
        intent: 'finance_action',
        tier: 'special',
        title: `قيد تصحيح مالي خاص: ${targetStu.fullName}`,
        summary: `تعديل موثق من ${latestPay.paidAmount} ج.م إلى ${newAmount} ج.م دون حذف الأثر التاريخي.`,
        status: 'pending',
        warnings: ['الدفعة المالية معتمدة مسبقاً — سيتم تسجيل قيد تصحيح موثق بموافقة خاصة.'],
        financialCorrection: {
          paymentId: latestPay.id,
          studentId: targetStu.id,
          studentName: targetStu.fullName,
          oldAmount: latestPay.paidAmount,
          newAmount,
          reason: input,
        },
      };
      return {
        engineSource: 'local_rules',
        replyText: 'تصحيح أو تعديل مدفوعة معتمدة يتطلب موافقة خاصة لتسجيل قيد التصحيح:',
        plan,
      };
    }

    const paymentRows = parseBatchPayments(input, ctx.students, ctx.groups, ctx.payments);
    if (paymentRows.length > 0) {
      const totalCollected = paymentRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
      const unrecognized = paymentRows.filter((r) => r.unmatched).map((r) => r.rawName);
      const ambiguousCount = paymentRows.filter((r) => (r.ambiguousCandidates?.length || 0) > 0).length;
      const dupWarnings = paymentRows.filter((r) => r.duplicateWarning).map((r) => `${r.matchedStudentName}: ${r.duplicateWarning}`);

      const warnings: string[] = [];
      if (unrecognized.length > 0) warnings.push(`أسماء غير معروفة: ${unrecognized.join('، ')}`);
      if (ambiguousCount > 0) warnings.push(`يوجد ${ambiguousCount} اسم متشابه يحتاج اختيار الطالب المقصود قبل الحفظ.`);
      warnings.push(...dupWarnings);

      const plan: AssistantActionPlan = {
        planId: makeId('plan'),
        intent: 'finance_action',
        tier: 'approval',
        title: `معاينة تسجيل دفعات مالية (${paymentRows.length} طلاب · الإجمالي ${totalCollected} ج.م)`,
        summary: `الإجمالي المتوقع تحصيله: ${totalCollected} ج.م · يمكنك التعديل والاختيار قبل الحفظ.`,
        status: 'pending',
        warnings,
        unrecognizedNames: unrecognized,
        paymentRows,
      };

      return {
        engineSource: 'local_rules',
        replyText: `تم تحليل طلب التحصيل المالي (${paymentRows.length} عملية بإجمالي ${totalCollected} ج.م). راجع التفاصيل وأكد الحفظ:`,
        plan,
        nextDraft: null,
      };
    }
  }

  // 9. Batch Attendance, Late, Recitation, Homework Execution (Tier 2 APPROVAL)
  if (
    norm.includes('حضر') ||
    norm.includes('غايب') ||
    norm.includes('غاب') ||
    norm.includes('غائب') ||
    norm.includes('اتأخر') ||
    norm.includes('اتاخر') ||
    norm.includes('متأخر') ||
    norm.includes('متاخر') ||
    norm.includes('سمع') ||
    norm.includes('تسميع') ||
    norm.includes('تسجيل حضور')
  ) {
    if (!ctx.isSectionPermitted('schedule_attendance')) {
      return { replyText: 'عذراً، لا تملك صلاحية تسجيل الحضور أو التقييم.' };
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    const matchedGroup = ctx.groups.find((g) => norm.includes(normalizeArabicCompare(g.name)));
    const clauses = splitCompoundAttendanceClauses(input);
    const allRows: AssistantBatchAttendanceRow[] = [];
    for (const c of clauses) {
      const parsed = parseAttendanceClause(c, ctx.students, ctx.groups, ctx.attendance, todayIso, matchedGroup?.id);
      allRows.push(...parsed);
    }

    const unrecognized = allRows.filter((r) => r.unmatched).map((r) => r.rawName);
    const ambiguousRows = allRows.filter((r) => (r.ambiguousCandidates?.length || 0) > 0);
    const conflicts = allRows.filter((r) => r.conflictWarning).map((r) => `${r.matchedStudentName}: ${r.conflictWarning}`);

    const warnings: string[] = [];
    if (unrecognized.length > 0) warnings.push(`أسماء لم يتم العثور عليها: ${unrecognized.join('، ')}`);
    if (ambiguousRows.length > 0) {
      warnings.push(`يوجد ${ambiguousRows.length} اسم غير محدد لتشابه الأسماء — اختر الطالب المقصود داخل المعاينة قبل الحفظ.`);
    }
    warnings.push(...conflicts);

    const ambiguities: AssistantAmbiguityPrompt[] = ambiguousRows.map((row) => ({
      field: 'student',
      originalToken: row.rawName,
      question: `تكرر الاسم "${row.rawName}" — أي طالب تقصد؟`,
      options: (row.ambiguousCandidates || []).map((c) => ({
        id: c.id,
        label: c.fullName,
        sublabel: c.grade,
        value: row.rowId,
        payload: { rowId: row.rowId, studentId: c.id },
      })),
    }));

    const plan: AssistantActionPlan = {
      planId: makeId('plan'),
      intent: 'batch_attendance_eval',
      tier: 'approval',
      title: `معاينة الرصد الجماعي (${allRows.length} سجل بتاريخ ${todayIso})`,
      summary: `تم التعرف على ${allRows.filter((r) => r.matchedStudentId).length} طالب · غير معروف: ${unrecognized.length} · متشابه: ${ambiguousRows.length}.`,
      status: 'pending',
      warnings,
      unrecognizedNames: unrecognized,
      attendanceRows: allRows,
    };

    return {
      engineSource: 'local_rules',
      replyText: 'تم تفكيك الرسالة إلى سجلات منظمة (الحضور منفصل عن التسميع والواجب). راجع الجدول وأي أسماء متشابهة قبل الاعتماد:',
      plan,
      ambiguities: ambiguities.length > 0 ? ambiguities : undefined,
      nextDraft: null,
    };
  }

  // 10. Create Exam / Revision / Summary / Worksheet / Answer Key (Multi-turn + Strict Local Grounding)
  if (
    norm.includes('امتحان') ||
    norm.includes('اختبار') ||
    norm.includes('ملخص') ||
    norm.includes('مذكر') ||
    ((norm.includes('مراجع') && !/^(?:ازاي|كيف|ليه|لماذا|ايه|هل)/.test(norm))) ||
    norm.includes('ورق عمل') ||
    norm.includes('ورقة عمل') ||
    norm.includes('نموذج اجاب')
  ) {
    if (!ctx.isSectionPermitted('exams') && !ctx.isSectionPermitted('library')) {
      return { replyText: 'عذراً، لا تملك صلاحية إنشاء الامتحانات أو محتوى المكتبة.' };
    }
    const kind: AssistantExamDraftPayload['kind'] = norm.includes('ملخص') || norm.includes('مذكر')
      ? 'summary'
      : norm.includes('مراجع')
      ? 'revision'
      : norm.includes('ورق')
      ? 'worksheet'
      : 'exam';

    const { grade } = detectGrade(input);
    const subj = detectSubjects(input, ctx.settings.customSubjects)[0];
    const numMatch = normalizeDigitsAndDialect(input).match(/(\d+)\s*(?:سؤال|اسئله|اسئلة)/);
    const qCount = numMatch ? Math.min(200, Math.max(1, Number(numMatch[1]))) : undefined;
    const unitMatch = input.match(/(?:الوحدة\s+[^\s،]+(?:\s+[^\s،]+)?|وحدة\s+[^\s،]+)/i);
    const lessonMatch = input.match(/(?:درس\s+[^\s،]+(?:\s+[^\s،]+)?)/i);
    const topicMatch = input.match(/(?:عن\s+([^\s،]+(?:\s+[^\s،]+){0,2}))/i);

    const draft: AssistantMultiTurnDraft = {
      intent: 'create_exam_or_note',
      kind,
      grade,
      subject: subj,
      unit: unitMatch?.[0]?.trim(),
      lesson: lessonMatch?.[0]?.replace(/^درس\s+/, '').trim() || topicMatch?.[1]?.trim(),
      questionCount: qCount ?? (kind === 'summary' ? 6 : 10),
      variantsCount: norm.includes('نسختين') || norm.includes('نموذجين') ? 2 : 1,
      includeAnswerKey: !norm.includes('بدون نموذج'),
    };

    return finalizeExamOrNoteTurn(draft, ctx);
  }

  // 11. Search Educational Library Intent (Tier 1 DIRECT)
  if (
    norm.includes('في المكتبه') ||
    norm.includes('ابحث عن درس') ||
    norm.includes('ابحث في المكتبه') ||
    norm.includes('هات درس') ||
    norm.includes('محتويات المكتبه') ||
    norm === 'المكتبه' ||
    norm === 'مكتبه'
  ) {
    if (!ctx.isSectionPermitted('library')) {
      return { replyText: 'عذراً، لا تملك صلاحية تصفح المكتبة التعليمية.' };
    }
    const q = input.replace(/(?:ابحث\s*(?:في|عن)|في\s*المكتبة|هات\s*درس|المكتبة\s*التعليمية)/gi, '').trim();
    const nq = normalizeArabicCompare(q);
    const matched = ctx.libraryItems.filter((item) => {
      if (!nq) return true;
      const hay = normalizeArabicCompare(`${item.title} ${item.subject} ${item.grade} ${item.unit || ''} ${item.lesson || ''} ${item.extractedText}`);
      return hay.includes(nq) || nq.split(' ').some((w) => w.length >= 3 && hay.includes(w));
    });

    const missingMetadataCount = matched.filter((m) => !m.unit || !m.lesson || !m.extractedText?.trim()).length;
    return {
      engineSource: 'local_analytics',
      replyText:
        matched.length === 0
          ? `لم يتم العثور على مصادر مطابقة في المكتبة لـ "${q}".`
          : `تم العثور على ${matched.length} عنصر في المكتبة التعليمية.${missingMetadataCount > 0 ? ` (${missingMetadataCount} عنصر يحتاج استكمال بيانات الوحدة/الدرس أو النص).` : ''}`,
      tablePreview:
        matched.length > 0
          ? {
              title: 'نتائج البحث في المكتبة التعليمية',
              columns: ['العنوان', 'النوع', 'الصف / المادة', 'مقتطف المحتوى'],
              rows: matched.slice(0, 12).map((m) => [
                m.title,
                m.folder === 'مكتبة الإنتاج والإنشاء' ? 'إنتاج منشأ' : m.contentType,
                `${m.grade} · ${m.subject}`,
                m.extractedText ? `${m.extractedText.slice(0, 90)}...` : '⚠ بدون نص مستخرج',
              ]),
            }
          : undefined,
    };
  }

  // 12. Homework Inquiry Intent (Tier 1 DIRECT)
  if (norm.includes('واجب') || norm.includes('الواجبات')) {
    const pendingPhotos = ctx.homeworkSubmissions.filter((h) => h.status === 'submitted');
    const unsubmittedRecords = ctx.attendance.filter(
      (a) => a.homework && (a.homework.includes('لم يحل') || a.homework.includes('ناقص'))
    );
    return {
      engineSource: 'local_analytics',
      replyText: `ملخص الواجبات الحالي: ${pendingPhotos.length} واجب مصور بانتظار التصحيح، و${unsubmittedRecords.length} حالة واجب غير مكتمل في سجلات الحصص.`,
      tablePreview: {
        title: 'حالة الواجبات المعلقة',
        columns: ['الطالب', 'الموضوع / التاريخ', 'الحالة'],
        rows: [
          ...pendingPhotos.map((h) => [h.studentName, `${h.title} (${h.createdAt.slice(0, 10)})`, 'بانتظار التصحيح']),
          ...unsubmittedRecords.map((a) => [a.studentName || a.studentId, a.date, a.homework || 'غير مكتمل']),
        ],
      },
    };
  }

  // 13. General / Open-Ended Fallback in Offline Mode: Try Library Text Match + Actionable Guidance
  const qWords = norm.split(' ').filter((w) => w.length >= 3);
  const matchingLibSnippets =
    qWords.length > 0
      ? ctx.libraryItems.filter((item) => {
          const hay = normalizeArabicCompare(`${item.title} ${item.lesson || ''} ${item.unit || ''} ${item.extractedText}`);
          return qWords.some((w) => hay.includes(w));
        })
      : [];

  if (matchingLibSnippets.length > 0) {
    return {
      engineSource: 'local_analytics',
      replyText: `عُثر محلياً في مكتبتك التعليمية على ${matchingLibSnippets.length} مصدر مرتبط بطلبك "${input}":\n${matchingLibSnippets
        .slice(0, 3)
        .map((l) => `• ${l.title} (${l.subject} - ${l.grade}): ${l.extractedText ? l.extractedText.slice(0, 140) + '...' : 'بدون نص مستخرج'}`)
        .join('\n')}`,
      suggestedActions: [
        { label: `اعمل امتحان من ${matchingLibSnippets[0].title}`, prompt: `اعمل امتحان ${matchingLibSnippets[0].subject} للصف ${matchingLibSnippets[0].grade} على ${matchingLibSnippets[0].lesson || matchingLibSnippets[0].title}` },
        { label: 'فتح المكتبة التعليمية', navSection: 'library' },
      ],
    };
  }

  return {
    engineSource: 'local_analytics',
    replyText: `في الوضع المحلي بدون إنترنت لم يتطابق سؤالك "${input}" مع قاعدة بيانات محلية محددة.\nجرّب تفعيل "الوضع الذكي المتصل (Gemini)" بالأعلى للإجابة الحرة وشرح الدروس والتحليل التربوي، أو اختر أحد التحليلات والأوامر السريعة التالية:`,
    suggestedActions: [
      { label: 'ملخص المنصة اليوم', prompt: 'لخّص وضع المنصة اليوم' },
      { label: 'مستوى الطلاب والمتفوقين', prompt: 'مين أكتر طلاب متفوقين ومين محتاج متابعة؟' },
      { label: 'الوضع المالي والمتأخرين', prompt: 'إجمالي الإيرادات والمصروفات الشهر ده ومين مادفعش؟' },
      { label: 'جدول حصص اليوم', prompt: 'إيه جدول حصص اليوم؟' },
    ],
  };
}

function finalizeExamOrNoteTurn(
  draft: AssistantMultiTurnDraft,
  ctx: AssistantPlatformContext
): AssistantTurnOutput {
  // Check if essential metadata is missing -> ask clarifying question in multi-turn flow
  if (!draft.grade || !draft.subject) {
    const ambiguities: AssistantAmbiguityPrompt[] = [];
    if (!draft.grade) {
      ambiguities.push({
        field: 'grade',
        question: 'لأي صف دراسي تريد إنشاء هذا العمل؟',
        options: ALL_GRADES.map((g) => ({ id: g, label: g, value: g })),
      });
    }
    if (!draft.subject) {
      ambiguities.push({
        field: 'subject',
        question: 'ما المادة الدراسية المطلوبة؟',
        options: ctx.settings.subjects.map((s) => ({ id: s, label: s, value: s })),
      });
    }
    return {
      replyText: 'لإنشاء مسودة دقيقة مرتبطة بمصادر المكتبة، حدد البيانات الناقصة:',
      ambiguities,
      nextDraft: draft,
    };
  }

  const grade = draft.grade;
  const stage = grade.includes('الابتدائي')
    ? 'المرحلة الابتدائية'
    : grade.includes('الإعدادي')
    ? 'المرحلة الإعدادية'
    : 'المرحلة الثانوية';
  const system = draft.system || (stage === 'المرحلة الثانوية' ? 'الثانوية العامة' : 'التربية والتعليم');
  const qCount = draft.questionCount || 10;
  const kind = draft.kind || 'exam';

  const built = buildQuestionsStrictlyFromLocalData({
    libraryItems: ctx.libraryItems,
    questionBank: ctx.questionBank,
    grade,
    subject: draft.subject,
    unit: draft.unit || '',
    lesson: draft.lesson || '',
    questionCount: qCount,
    kind,
  });

  const kindArabic =
    kind === 'summary'
      ? 'ملخص ومذكرة'
      : kind === 'revision'
      ? 'مراجعة شاملة'
      : kind === 'worksheet'
      ? 'ورقة عمل'
      : 'امتحان';

  const title = `${kindArabic} ${draft.subject} — ${grade}${draft.unit ? ` (${draft.unit})` : draft.lesson ? ` (${draft.lesson})` : ''}`;
  const examPayload: AssistantExamDraftPayload = {
    kind,
    title,
    stage,
    grade,
    system,
    subject: draft.subject,
    unit: draft.unit || '',
    lesson: draft.lesson || '',
    questionCount: qCount,
    variantsCount: draft.variantsCount || 1,
    includeAnswerKey: draft.includeAnswerKey ?? true,
    questions: built.questions,
    bodyMarkdown: built.bodyMarkdown,
    sourceLibraryIds: built.sourceLibraryIds,
    missingTopicsNotice: built.missingTopicsNotice,
    reviewNotes: built.reviewNotes,
  };

  const artifact: AssistantGeneratedArtifact = {
    id: makeId('art'),
    kind,
    title,
    grade,
    subject: draft.subject,
    unit: draft.unit,
    createdAt: new Date().toISOString(),
    status: 'draft',
    sourceLibraryIds: built.sourceLibraryIds,
    examData: examPayload,
    summaryMarkdown: built.bodyMarkdown,
  };

  if (built.questions.length === 0 && !built.bodyMarkdown) {
    return {
      replyText: built.missingTopicsNotice || 'لا تتوفر مصادر محلية كافية في المكتبة أو بنك الأسئلة لهذا الاختيار.',
      nextDraft: draft,
    };
  }

  const warnings: string[] = [];
  if (built.missingTopicsNotice) warnings.push(built.missingTopicsNotice);
  warnings.push(...built.reviewNotes);

  const plan: AssistantActionPlan = {
    planId: makeId('plan'),
    intent: 'create_exam_or_note',
    tier: 'approval',
    title: `مسودة جاهزة: ${title}`,
    summary: `عدد الأسئلة المطلوب: ${qCount} · المستخرج الموثق: ${built.questions.length} · ${examPayload.variantsCount === 2 ? 'نسختان (A و B)' : 'نسخة واحدة'} · ${examPayload.includeAnswerKey ? 'شامل نموذج الإجابة' : 'بدون نموذج إجابة'}`,
    status: 'pending',
    warnings,
    examDraft: examPayload,
  };

  return {
    replyText: `تم إعداد مسودة "${title}" بالاعتماد الصارم على المكتبة وبنك الأسئلة المحلي. يمكنك تعديل عدد الأسئلة (مثلاً: خلي عدد الأسئلة 30 بدل ${qCount}) أو اعتماد الحفظ في المنصة:`,
    plan,
    artifact,
    nextDraft: draft,
  };
}

// ---------- Ambiguity Resolution Helpers ----------

export function resolveAttendanceRowStudent(
  plan: AssistantActionPlan,
  rowId: string,
  student: Student,
  groups: Group[]
): AssistantActionPlan {
  if (!plan.attendanceRows) return plan;
  const nextRows = plan.attendanceRows.map((r) => {
    if (r.rowId !== rowId) return r;
    const grpId = student.groupIds[0] || r.groupId;
    const grpName = groups.find((g) => g.id === grpId)?.name || r.groupName;
    return {
      ...r,
      matchedStudentId: student.id,
      matchedStudentName: student.fullName,
      ambiguousCandidates: [],
      unmatched: false,
      groupId: grpId,
      groupName: grpName,
    };
  });
  return { ...plan, attendanceRows: nextRows };
}

export function resolvePaymentRowStudent(
  plan: AssistantActionPlan,
  rowId: string,
  student: Student,
  groups: Group[]
): AssistantActionPlan {
  if (!plan.paymentRows) return plan;
  const nextRows = plan.paymentRows.map((r) => {
    if (r.rowId !== rowId) return r;
    const stuGrp = groups.find((g) => student.groupIds.includes(g.id));
    const reqAmount = Number(student.monthlyFee || stuGrp?.monthlyFee || 250);
    return {
      ...r,
      matchedStudentId: student.id,
      matchedStudentName: student.fullName,
      ambiguousCandidates: [],
      unmatched: false,
      requiredAmount: reqAmount,
      amount: r.isFullSettlementExplicit && r.amount === 0 ? reqAmount : r.amount,
    };
  });
  return { ...plan, paymentRows: nextRows };
}

// ---------- Tiered Execution + Detailed Audit + Local State Sync ----------

export async function executeAssistantPlan(
  plan: AssistantActionPlan,
  ctx: AssistantPlatformContext,
  onPatchState?: (patch: AssistantLocalStatePatch) => void
): Promise<{
  success: boolean;
  message: string;
  logEntry: AssistantActionLogEntry;
  createdArtifact?: AssistantGeneratedArtifact;
}> {
  const now = new Date().toISOString();

  // Safety guard: never execute batch attendance/payment with unresolved ambiguous names
  if (plan.intent === 'batch_attendance_eval' && plan.attendanceRows) {
    const unresolved = plan.attendanceRows.filter((r) => !r.matchedStudentId);
    if (unresolved.length === plan.attendanceRows.length) {
      throw new Error('لا توجد أسماء طلاب محددة صالحة للحفظ. يرجى اختيار الطالب أو تصحيح الاسم أولاً.');
    }
    const validRows = plan.attendanceRows.filter((r) => Boolean(r.matchedStudentId));
    const createdRecords: AttendanceRecord[] = [];
    const createdEvals: Evaluation[] = [];

    for (const row of validRows) {
      const recId = makeId('att');
      const rec: AttendanceRecord = {
        id: recId,
        studentId: row.matchedStudentId!,
        studentName: row.matchedStudentName,
        groupId: row.groupId,
        date: row.date,
        lessonTitle: row.lessonTitle || '',
        status: row.status || 'present',
        ...(row.lateMinutes ? { lateMinutes: row.lateMinutes } : {}),
        ...(row.recitationExplicit && row.recitation ? { recitation: row.recitation } : {}),
        ...(row.homeworkExplicit && row.homework ? { homework: row.homework } : {}),
        ...(row.performance ? { performance: row.performance } : {}),
        ...(row.notes ? { notes: row.notes } : {}),
        createdAt: now,
      };
      createdRecords.push(rec);

      if (row.recitationExplicit || row.homeworkExplicit) {
        const ev: Evaluation = {
          id: makeId('eval'),
          studentId: row.matchedStudentId!,
          studentName: row.matchedStudentName,
          date: row.date,
          level: row.recitation === 'ممتاز / تم التسميع' ? 'ممتاز' : 'متوسط',
          participation: row.status === 'present' ? 8 : 5,
          recitationLevel: row.recitationExplicit ? (row.recitation === 'لم يسمع' ? 2 : 9) : 0,
          homeworkPerformance: row.homeworkExplicit ? (row.homework === 'لم يحل' ? 2 : 9) : 0,
          quizScore: 0,
          strengths: row.recitationExplicit && row.recitation !== 'لم يسمع' ? 'أتم التسميع بالحصه' : '',
          needsFollowUp: row.recitation === 'لم يسمع' ? 'متابعة التسميع' : '',
          createdAt: now,
        };
        createdEvals.push(ev);
      }
    }

    await saveAttendanceBatch(createdRecords);
    for (const ev of createdEvals) {
      await saveEvaluation(ev);
    }

    if (onPatchState) {
      onPatchState({
        attendance: [...createdRecords, ...ctx.attendance],
        evaluations: [...createdEvals, ...ctx.evaluations],
      });
    }

    const logEntry: AssistantActionLogEntry = {
      id: makeId('actlog'),
      actionType: 'batch_attendance_save',
      intent: 'batch_attendance_eval',
      title: `حفظ ${createdRecords.length} سجل حضور/تسميع`,
      summary: `تم حفظ ${createdRecords.length} سجل بتاريخ ${validRows[0]?.date} عبر المساعد المحلي.`,
      entityType: 'attendanceRecords',
      entityId: createdRecords.map((c) => c.id).join(','),
      afterSnapshot: createdRecords,
      approvalRequired: true,
      approvedByTeacher: true,
      status: 'completed',
      undoable: true,
      createdAt: now,
    };
    await saveAssistantActionLog(logEntry);
    return { success: true, message: `تم اعتماد وحفظ ${createdRecords.length} سجل بنجاح.`, logEntry };
  }

  // Add Student Execution
  if (plan.intent === 'add_student' && plan.studentDraft) {
    const d = plan.studentDraft;
    const rawFullName = (d.fullName || '').trim();
    const rawParentName = (d.parentName || '').trim();
    const { matchedGroups, createdGroups, allGroups } = await findOrCreateSubjectGroups({
      groups: ctx.groups,
      stage: d.stage,
      grade: d.grade,
      system: d.system,
      subjects: d.subjects,
      defaultMonthlyFee: d.monthlyFee || 250,
      persistMissing: true,
    });
    const finalGroupIds = Array.from(
      new Set([...(d.matchedGroupIds || []), ...matchedGroups.map((g) => g.id)])
    );
    const stu: Student = {
      id: makeId('stu'),
      fullName: rawFullName.length >= 2 ? rawFullName : 'طالب جديد',
      studentPhone: (d.studentPhone || '').trim(),
      parentName: rawParentName.length >= 2 ? rawParentName : 'ولي الأمر',
      parentPhone: (d.parentPhone || '').trim(),
      stage: d.stage,
      grade: d.grade,
      system: d.system,
      subjects: d.subjects,
      groupIds: finalGroupIds,
      monthlyFee: d.monthlyFee,
      enrolledAt: now.slice(0, 10),
      notes: d.notes || '',
      isArchived: false,
      createdAt: now,
    };
    const saved = await saveStudentWithInvites(stu, true);
    if (onPatchState) {
      onPatchState({
        students: [saved.student, ...ctx.students.filter((s) => s.id !== saved.student.id)],
        ...(createdGroups.length > 0 ? { groups: allGroups } : {}),
      });
    }
    const logEntry: AssistantActionLogEntry = {
      id: makeId('actlog'),
      actionType: 'add_student',
      intent: 'add_student',
      title: saved.mergedWithExisting
        ? `تحديث ودمج السجل الوحيد للطالب: ${saved.student.fullName}`
        : `إضافة الطالب: ${saved.student.fullName}`,
      summary: `${saved.student.grade} · ${saved.student.system} · مجموعات: ${saved.student.groupIds.length}`,
      entityType: 'students',
      entityId: saved.student.id,
      entityLabel: saved.student.fullName,
      afterSnapshot: saved.student,
      approvalRequired: true,
      approvedByTeacher: true,
      status: 'completed',
      undoable: !saved.mergedWithExisting,
      createdAt: now,
    };
    await saveAssistantActionLog(logEntry);
    return {
      success: true,
      message: saved.mergedWithExisting
        ? `الطالب "${saved.student.fullName}" مسجل مسبقاً — تم دمج البيانات في سجله الوحيد بنجاح (دون تكرار).`
        : `تم تسجيل الطالب "${saved.student.fullName}" وإلحاقه تلقائياً بمجموعات مواده بنجاح.${
            createdGroups.length > 0 ? ` (تم إنشاء ${createdGroups.length} مجموعة مخصصة)` : ''
          }`,
      logEntry,
    };
  }

  // Update Student Execution
  if (plan.intent === 'update_student' && plan.studentUpdate) {
    const upd = plan.studentUpdate;
    const existing = ctx.students.find((s) => s.id === upd.studentId);
    if (!existing) throw new Error('لم يتم العثور على الطالب في السجل الحالي.');

    let autoAddedGroupIds: string[] = [];
    let updatedGroupsList: Group[] | null = null;
    if (upd.changes.addSubject && !upd.changes.moveToGroupId) {
      const grpRes = await findOrCreateSubjectGroups({
        groups: ctx.groups,
        stage: existing.stage,
        grade: existing.grade,
        system: existing.system,
        subjects: [upd.changes.addSubject],
        defaultMonthlyFee: existing.monthlyFee || 250,
        persistMissing: true,
      });
      autoAddedGroupIds = grpRes.matchedGroups.map((g) => g.id);
      if (grpRes.createdGroups.length > 0) {
        updatedGroupsList = grpRes.allGroups;
      }
    }

    const nextGroupIds = Array.from(
      new Set([
        ...existing.groupIds,
        ...(upd.changes.moveToGroupId ? [upd.changes.moveToGroupId] : []),
        ...autoAddedGroupIds,
      ])
    );

    const nextStu: Student = {
      ...existing,
      ...(upd.changes.studentPhone !== undefined ? { studentPhone: upd.changes.studentPhone } : {}),
      ...(upd.changes.parentPhone !== undefined ? { parentPhone: upd.changes.parentPhone } : {}),
      ...(upd.changes.parentName !== undefined ? { parentName: upd.changes.parentName } : {}),
      ...(upd.changes.notes !== undefined
        ? { notes: `${existing.notes ? existing.notes + '\n' : ''}${upd.changes.notes}` }
        : {}),
      ...(upd.changes.addSubject
        ? { subjects: Array.from(new Set([...existing.subjects, upd.changes.addSubject])) }
        : {}),
      ...(upd.changes.moveToGroupId || autoAddedGroupIds.length > 0 ? { groupIds: nextGroupIds } : {}),
      updatedAt: now,
    };
    await saveStudentWithInvites(nextStu, false);
    if (onPatchState) {
      onPatchState({
        students: ctx.students.map((s) => (s.id === nextStu.id ? nextStu : s)),
        ...(updatedGroupsList ? { groups: updatedGroupsList } : {}),
      });
    }
    const logEntry: AssistantActionLogEntry = {
      id: makeId('actlog'),
      actionType: 'update_student',
      intent: 'update_student',
      title: `تعديل بيانات الطالب: ${nextStu.fullName}`,
      summary: plan.summary,
      entityType: 'students',
      entityId: nextStu.id,
      entityLabel: nextStu.fullName,
      beforeSnapshot: upd.beforeSnapshot,
      afterSnapshot: nextStu,
      approvalRequired: true,
      approvedByTeacher: true,
      status: 'completed',
      undoable: true,
      createdAt: now,
    };
    await saveAssistantActionLog(logEntry);
    return { success: true, message: `تم تحديث بيانات الطالب "${nextStu.fullName}" بنجاح.`, logEntry };
  }

  // Delete / Archive Student (Tier 3 SPECIAL - Owner Only)
  if (plan.intent === 'delete_student' && plan.deleteTargetStudent) {
    if (!ctx.isOwner) {
      throw new Error('عذراً، حذف الطالب أو أرشفته أو تغيير مساره مقتصر على حساب المالك الرئيسي فقط.');
    }
    const target = ctx.students.find((s) => s.id === plan.deleteTargetStudent!.id);
    if (!target) throw new Error('ملف الطالب غير موجود.');
    await archiveOrDeleteStudent(target, plan.deleteTargetStudent.mode);
    if (onPatchState) {
      onPatchState({
        students:
          plan.deleteTargetStudent.mode === 'archive'
            ? ctx.students.map((s) => (s.id === target.id ? { ...s, isArchived: true } : s))
            : ctx.students.filter((s) => s.id !== target.id),
      });
    }
    const logEntry: AssistantActionLogEntry = {
      id: makeId('actlog'),
      actionType: plan.deleteTargetStudent.mode === 'archive' ? 'archive_student' : 'delete_student',
      intent: 'delete_student',
      title: `${plan.deleteTargetStudent.mode === 'archive' ? 'أرشفة' : 'حذف'} الطالب: ${target.fullName}`,
      summary: plan.summary,
      entityType: 'students',
      entityId: target.id,
      entityLabel: target.fullName,
      beforeSnapshot: target,
      approvalRequired: true,
      approvedByTeacher: true,
      status: 'completed',
      undoable: true,
      createdAt: now,
    };
    await saveAssistantActionLog(logEntry);
    return { success: true, message: `تم تنفيذ ${logEntry.title} بنجاح.`, logEntry };
  }

  // Finance Execution (Tier 2 Batch Payments or Tier 3 Financial Correction)
  if (plan.intent === 'finance_action') {
    if (plan.financialCorrection) {
      const fc = plan.financialCorrection;
      const delta = fc.newAmount - fc.oldAmount;
      const adjPayment: Payment = {
        id: makeId('pay_adj'),
        studentId: fc.studentId,
        studentName: fc.studentName,
        monthKey: now.slice(0, 7),
        requiredAmount: 0,
        paidAmount: delta,
        remainingAmount: 0,
        status: 'paid',
        paymentDate: now.slice(0, 10),
        method: 'قيد تصحيح موثق',
        notes: `قيد تسوية/تصحيح للدفعة ${fc.paymentId} (من ${fc.oldAmount} إلى ${fc.newAmount}) — السبب: ${fc.reason}`,
        createdAt: now,
      };
      await savePayment(adjPayment);
      await logAudit('قيد تصحيح مالي', adjPayment.notes || '', 'payments', adjPayment.id);
      if (onPatchState) {
        onPatchState({ payments: [adjPayment, ...ctx.payments] });
      }
      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'financial_correction',
        intent: 'finance_action',
        title: `قيد تصحيح مالي: ${fc.studentName}`,
        summary: `فرق التسوية: ${delta} ج.م دون حذف السجل الأصلي`,
        entityType: 'payments',
        entityId: adjPayment.id,
        afterSnapshot: adjPayment,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return { success: true, message: `تم تسجيل قيد التصحيح المالي الموثق للطالب "${fc.studentName}".`, logEntry };
    }

    if (plan.paymentRows) {
      const validRows = plan.paymentRows.filter((r) => Boolean(r.matchedStudentId) && r.amount > 0);
      if (validRows.length === 0) throw new Error('لا توجد دفعات صالحة بمبلغ أكبر من 0 وطلاب محددين.');
      const savedPayments: Payment[] = [];
      for (const row of validRows) {
        const prevPaidMonth = ctx.payments
          .filter((p) => p.studentId === row.matchedStudentId && p.monthKey === row.monthKey)
          .reduce((s, p) => s + (Number(p.paidAmount) || 0), 0);
        const remaining = row.isFullSettlementExplicit
          ? 0
          : Math.max(0, row.requiredAmount - (prevPaidMonth + row.amount));
        const p: Payment = {
          id: makeId('pay'),
          studentId: row.matchedStudentId!,
          studentName: row.matchedStudentName,
          monthKey: row.monthKey,
          requiredAmount: row.requiredAmount,
          paidAmount: row.amount,
          remainingAmount: remaining,
          status: remaining === 0 || row.isFullSettlementExplicit ? 'paid' : 'partial',
          paymentDate: row.paymentDate,
          method: row.method,
          notes: row.notes,
          createdAt: now,
        };
        await savePayment(p);
        savedPayments.push(p);
      }
      if (onPatchState) {
        onPatchState({ payments: [...savedPayments, ...ctx.payments] });
      }
      const total = savedPayments.reduce((s, p) => s + p.paidAmount, 0);
      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'batch_payments',
        intent: 'finance_action',
        title: `تسجيل ${savedPayments.length} دفعات مالية (${total} ج.م)`,
        summary: `تم تحصيل ${total} ج.م وتحديث المتبقي بدقة.`,
        entityType: 'payments',
        entityId: savedPayments.map((p) => p.id).join(','),
        afterSnapshot: savedPayments,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return { success: true, message: `تم اعتماد وحفظ ${savedPayments.length} دفعات مالية بإجمالي ${total} ج.م.`, logEntry };
    }
  }

  // Save Exam / Summary / Revision / Worksheet without overwriting originals
  if (plan.intent === 'create_exam_or_note' && plan.examDraft) {
    const ed = plan.examDraft;
    if (ed.kind === 'exam' || ed.kind === 'worksheet') {
      const totalMarks = ed.questions.reduce((s, q) => s + (q.points || 1), 0) || ed.questions.length;
      const newExam: Exam = {
        id: makeId('ex'),
        title: ed.title,
        examCategory: ed.kind === 'worksheet' ? 'واجب منزلي' : 'امتحان على وحدة',
        examPurpose: ed.kind === 'worksheet' ? 'homework' : 'exam',
        stage: ed.stage,
        grade: ed.grade,
        system: ed.system,
        subject: ed.subject,
        unit: ed.unit,
        lesson: ed.lesson,
        totalMarks,
        durationMinutes: ctx.settings.defaultExamDuration || 30,
        questionCount: ed.questions.length,
        questions: ed.questions,
        published: false,
        variantLabel: ed.variantsCount === 2 ? 'نسخة A / B' : 'نموذج أساسي',
        blueprint: { sourceLibraryIds: ed.sourceLibraryIds },
        createdAt: now,
      };
      const answerKey = ed.questions.map((q) => ({
        id: q.id,
        type: q.type,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        points: q.points || 1,
        skill: q.skill,
        lesson: q.lesson,
        unit: q.unit,
        prompt: q.prompt,
        difficulty: q.difficulty,
      }));
      const savedExam = await saveExamWithSealedAnswerKey(newExam, answerKey);
      if (onPatchState) {
        onPatchState({ exams: [savedExam, ...ctx.exams] });
      }
      const artifact: AssistantGeneratedArtifact = {
        id: makeId('art'),
        kind: ed.kind,
        title: savedExam.title,
        grade: savedExam.grade,
        subject: savedExam.subject,
        unit: savedExam.unit,
        createdAt: now,
        status: 'saved',
        examId: savedExam.id,
        sourceLibraryIds: ed.sourceLibraryIds,
        examData: ed,
      };
      await saveAssistantArtifact(artifact);

      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'save_local_exam',
        intent: 'create_exam_or_note',
        title: `حفظ امتحان: ${savedExam.title}`,
        summary: `${savedExam.questions.length} سؤالاً معتمداً من المصادر المحلية`,
        entityType: 'exams',
        entityId: savedExam.id,
        entityLabel: savedExam.title,
        afterSnapshot: savedExam,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return {
        success: true,
        message: `تم حفظ "${savedExam.title}" (${savedExam.questions.length} سؤال) في قسم الامتحانات ومركز الملفات الناتجة.`,
        logEntry,
        createdArtifact: artifact,
      };
    } else {
      // Save summary / revision into Creative Library without touching original sources
      const newLib: LibraryItem = {
        id: makeId('lib'),
        title: ed.title,
        stage: ed.stage,
        grade: ed.grade,
        system: ed.system,
        subject: ed.subject,
        unit: ed.unit,
        lesson: ed.lesson,
        contentType: ed.kind === 'revision' ? 'مراجعة' : 'ملخص',
        folder: 'مكتبة الإنتاج والإنشاء',
        description: 'عمل منشأ تلقائياً من المصادر المحلية عبر المساعد التشغيلي (مع الحفاظ على المصادر الأصلية)',
        extractedText: [
          ed.bodyMarkdown || '',
          ed.questions.length > 0 ? '\n\n### أسئلة تدريبية مرفقة:' : '',
          ...ed.questions.map((q, i) => `${i + 1}. ${q.prompt}\nالإجابة: ${q.correctAnswer}`),
        ].join('\n'),
        createdAt: now,
      };
      await saveLibraryItem(newLib);
      if (onPatchState) {
        onPatchState({ libraryItems: [newLib, ...ctx.libraryItems] });
      }
      const artifact: AssistantGeneratedArtifact = {
        id: makeId('art'),
        kind: ed.kind,
        title: newLib.title,
        grade: newLib.grade,
        subject: newLib.subject,
        unit: newLib.unit,
        createdAt: now,
        status: 'saved',
        libraryItemId: newLib.id,
        sourceLibraryIds: ed.sourceLibraryIds,
        summaryMarkdown: newLib.extractedText,
        examData: ed,
      };
      await saveAssistantArtifact(artifact);

      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'save_creative_library',
        intent: 'create_exam_or_note',
        title: `حفظ في مكتبة الإنتاج: ${newLib.title}`,
        summary: 'تم الحفظ كملف منشأ مستقل دون تعديل الملفات الأصلية.',
        entityType: 'libraryItems',
        entityId: newLib.id,
        entityLabel: newLib.title,
        afterSnapshot: newLib,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return {
        success: true,
        message: `تم حفظ "${newLib.title}" في مكتبة الإنتاج والإنشاء دون المساس بالمصادر الأصلية.`,
        logEntry,
        createdArtifact: artifact,
      };
    }
  }

  // Full Extensible Platform Commands (from Gemini or Offline Command Parser)
  if (plan.intent === 'platform_command' && plan.platformCommand) {
    const cmd = plan.platformCommand;

    if (cmd.kind === 'import_question_bank') {
      const savedItems: QuestionBankItem[] = [];
      for (const q of cmd.questions) {
        const item: QuestionBankItem = {
          id: q.id || makeId('qb'),
          prompt: q.prompt.trim(),
          type: q.type || 'أسئلة مقالية',
          options: q.options || [],
          correctAnswer: q.correctAnswer || 'راجع الإجابة النموذجية',
          explanation: q.explanation || '',
          grade: cmd.grade,
          subject: cmd.subject,
          unit: cmd.unit || '',
          lesson: q.lesson || cmd.lesson || '',
          skill: q.skill || 'الفهم والاستيعاب',
          points: q.points || 2,
          difficulty: q.difficulty || 'medium',
          sourceTitle: cmd.sourceTitle || 'استيراد عبر المساعد الذكي',
          createdAt: now,
        };
        await saveQuestionBankItem(item);
        savedItems.push(item);
      }
      if (onPatchState) {
        onPatchState({ questionBank: [...savedItems, ...ctx.questionBank] });
      }
      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'import_question_bank',
        intent: 'platform_command',
        title: `إضافة ${savedItems.length} سؤالاً إلى بنك الأسئلة (${cmd.subject})`,
        summary: `${cmd.grade}${cmd.lesson ? ` · درس: ${cmd.lesson}` : ''}`,
        entityType: 'questionBank',
        entityId: savedItems.map((i) => i.id).join(','),
        afterSnapshot: savedItems,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return {
        success: true,
        message: `تم حفظ ${savedItems.length} سؤالاً بنجاح في بنك الأسئلة (${cmd.grade} · ${cmd.subject}).`,
        logEntry,
      };
    }

    if (cmd.kind === 'save_exam_direct') {
      const totalMarks = cmd.questions.reduce((s, q) => s + (q.points || 2), 0) || cmd.questions.length;
      const cleanQuestions: Array<QuestionItem & { correctAnswer: string; explanation: string }> = cmd.questions.map((q) => ({
        id: q.id || makeId('q'),
        type: q.type || 'أسئلة مقالية',
        prompt: q.prompt,
        options: q.options || [],
        correctAnswer: q.correctAnswer || 'راجع الإجابة النموذجية',
        explanation: q.explanation || '',
        points: q.points || 2,
        difficulty: q.difficulty || 'medium',
        skill: q.skill || 'الفهم والاستيعاب',
        unit: q.unit || cmd.unit || '',
        lesson: q.lesson || cmd.lesson || '',
      }));

      const newExam: Exam = {
        id: makeId('ex'),
        title: cmd.title,
        examCategory: cmd.examCategory || 'امتحان تدريبي',
        examPurpose: cmd.examPurpose || 'exam',
        stage: cmd.stage,
        grade: cmd.grade,
        system: cmd.system,
        subject: cmd.subject,
        unit: cmd.unit || '',
        lesson: cmd.lesson || '',
        totalMarks,
        durationMinutes: cmd.durationMinutes || ctx.settings.defaultExamDuration || 30,
        questionCount: cleanQuestions.length,
        questions: cleanQuestions,
        published: Boolean(cmd.published),
        instructions: cmd.instructions || 'أجب عن الأسئلة التالية بدقة.',
        createdAt: now,
      };

      const answerKey = cleanQuestions.map((q) => ({
        id: q.id,
        type: q.type,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        points: q.points || 2,
        skill: q.skill,
        lesson: q.lesson,
        unit: q.unit,
        prompt: q.prompt,
        difficulty: q.difficulty,
      }));

      const savedExam = await saveExamWithSealedAnswerKey(newExam, answerKey);
      const savedBankItems: QuestionBankItem[] = [];
      if (cmd.alsoAddToBank) {
        for (const q of cleanQuestions) {
          const qb: QuestionBankItem = {
            id: makeId('qb'),
            prompt: q.prompt,
            type: q.type,
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            grade: cmd.grade,
            subject: cmd.subject,
            unit: cmd.unit || '',
            lesson: q.lesson || cmd.lesson || '',
            skill: q.skill || 'الفهم والاستيعاب',
            points: q.points || 2,
            difficulty: q.difficulty || 'medium',
            sourceTitle: cmd.title,
            createdAt: now,
          };
          await saveQuestionBankItem(qb);
          savedBankItems.push(qb);
        }
      }

      if (onPatchState) {
        onPatchState({
          exams: [savedExam, ...ctx.exams],
          ...(savedBankItems.length > 0 ? { questionBank: [...savedBankItems, ...ctx.questionBank] } : {}),
        });
      }

      const artifact: AssistantGeneratedArtifact = {
        id: makeId('art'),
        kind: 'exam',
        title: savedExam.title,
        grade: savedExam.grade,
        subject: savedExam.subject,
        unit: savedExam.unit,
        createdAt: now,
        status: 'saved',
        examId: savedExam.id,
      };
      await saveAssistantArtifact(artifact);

      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'save_exam_direct',
        intent: 'platform_command',
        title: `وضع امتحان في المنصة: ${savedExam.title}`,
        summary: `${cleanQuestions.length} سؤال في قسم الامتحانات${savedBankItems.length > 0 ? ' + بنك الأسئلة' : ''}`,
        entityType: 'exams',
        entityId: savedExam.id,
        entityLabel: savedExam.title,
        afterSnapshot: { examId: savedExam.id, bankIds: savedBankItems.map((b) => b.id) },
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return {
        success: true,
        message: `تم وضع الامتحان "${savedExam.title}" (${cleanQuestions.length} سؤال) في قسم الامتحانات${savedBankItems.length > 0 ? ` وحفظ أسئلته في بنك الأسئلة` : ''}.`,
        logEntry,
        createdArtifact: artifact,
      };
    }

    if (cmd.kind === 'save_library_direct') {
      const folderName = cmd.folder.trim() || 'المناهج الأساسية';
      const newLib: LibraryItem = {
        id: makeId('lib'),
        title: cmd.title,
        stage: cmd.stage,
        grade: cmd.grade,
        system: cmd.system,
        subject: cmd.subject,
        unit: cmd.unit || '',
        lesson: cmd.lesson || '',
        contentType: cmd.contentType || 'شرح',
        folder: folderName,
        description: 'مضاف عبر المساعد الذكي التشغيلي',
        extractedText: cmd.extractedText,
        sharedWithStudents: Boolean(cmd.sharedWithStudents),
        createdAt: now,
      };
      await saveLibraryItem(newLib);

      let updatedSettings: PlatformSettings | undefined;
      if (folderName !== 'المناهج الأساسية' && !(ctx.settings.customLibraryFolders || []).includes(folderName)) {
        updatedSettings = {
          ...ctx.settings,
          customLibraryFolders: Array.from(new Set([...(ctx.settings.customLibraryFolders || []), folderName])),
          updatedAt: now,
        };
        await saveSettings(updatedSettings);
      }

      if (onPatchState) {
        onPatchState({
          libraryItems: [newLib, ...ctx.libraryItems],
          ...(updatedSettings ? { settings: updatedSettings } : {}),
        });
      }

      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'save_library_direct',
        intent: 'platform_command',
        title: `حفظ في المكتبة: ${newLib.title}`,
        summary: `القسم/المجلد: ${folderName} · ${newLib.grade}`,
        entityType: 'libraryItems',
        entityId: newLib.id,
        entityLabel: newLib.title,
        afterSnapshot: newLib,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return {
        success: true,
        message: `تم حفظ "${newLib.title}" داخل المكتبة التعليمية في قسم "${folderName}".`,
        logEntry,
      };
    }

    if (cmd.kind === 'add_custom_band_or_setting') {
      const beforeSettings: PlatformSettings = JSON.parse(JSON.stringify(ctx.settings)) as PlatformSettings;
      const nextSettings: PlatformSettings = {
        ...ctx.settings,
        subjects: [...(ctx.settings.subjects || [])],
        customSubjects: [...(ctx.settings.customSubjects || [])],
        stages: [...(ctx.settings.stages || [])],
        systems: [...(ctx.settings.systems || [])],
        customLibraryFolders: [...(ctx.settings.customLibraryFolders || [])],
        customExamCategories: [...(ctx.settings.customExamCategories || [])],
        customBands: [...(ctx.settings.customBands || []).map((b) => ({ ...b, items: [...b.items] }))],
        updatedAt: now,
      };

      const label = cmd.label.trim();
      if (!label) throw new Error('يرجى تحديد اسم القسم أو البند المراد إضافته.');

      if (cmd.settingAction === 'add_subject') {
        if (!nextSettings.subjects.includes(label)) nextSettings.subjects.push(label);
        if (!nextSettings.customSubjects!.includes(label)) nextSettings.customSubjects!.push(label);
      } else if (cmd.settingAction === 'add_library_folder') {
        if (!nextSettings.customLibraryFolders!.includes(label)) nextSettings.customLibraryFolders!.push(label);
      } else if (cmd.settingAction === 'add_exam_category') {
        if (!nextSettings.customExamCategories!.includes(label)) nextSettings.customExamCategories!.push(label);
      } else if (cmd.settingAction === 'add_stage') {
        if (!nextSettings.stages.includes(label)) nextSettings.stages.push(label);
      } else if (cmd.settingAction === 'add_system') {
        if (!nextSettings.systems.includes(label)) nextSettings.systems.push(label);
      } else if (cmd.settingAction === 'add_band_item') {
        const bands = nextSettings.customBands!;
        let targetBand = bands.find(
          (b) =>
            (cmd.bandId && b.id === cmd.bandId) ||
            (cmd.bandTitle && normalizeArabicCompare(b.title).includes(normalizeArabicCompare(cmd.bandTitle)))
        );
        if (!targetBand) {
          targetBand = {
            id: makeId('band'),
            title: cmd.bandTitle || 'بنود المتابعة المخصصة',
            targetArea: cmd.targetArea || 'general',
            description: cmd.description || '',
            items: [],
            createdAt: now,
          };
          bands.unshift(targetBand);
        }
        const newItem: CustomBandItem = {
          id: makeId('bitem'),
          label,
          value: cmd.value,
          note: cmd.description,
          status: 'open',
          createdAt: now,
        };
        targetBand.items.unshift(newItem);
      } else {
        // create_band
        const exists = nextSettings.customBands!.find(
          (b) => normalizeArabicCompare(b.title) === normalizeArabicCompare(label)
        );
        if (!exists) {
          const newBand: CustomPlatformBand = {
            id: makeId('band'),
            title: label,
            targetArea: cmd.targetArea || 'general',
            description: cmd.description || '',
            items: cmd.value
              ? [{ id: makeId('bitem'), label: cmd.value, status: 'open', createdAt: now }]
              : [],
            createdAt: now,
          };
          nextSettings.customBands!.unshift(newBand);
        } else if (cmd.value) {
          exists.items.unshift({ id: makeId('bitem'), label: cmd.value, status: 'open', createdAt: now });
        }
      }

      await saveSettings(nextSettings);
      if (onPatchState) {
        onPatchState({ settings: nextSettings });
      }

      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'add_custom_band_or_setting',
        intent: 'platform_command',
        title: `تحديث هيكلة المنصة: ${label}`,
        summary: `${cmd.settingAction} · ${cmd.targetArea || 'general'}`,
        entityType: 'settings',
        entityId: 'platform',
        beforeSnapshot: beforeSettings,
        afterSnapshot: nextSettings,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return {
        success: true,
        message: `تمت إضافة "${label}" وتفعيله فوراً في المنصة وقاعدة البيانات.`,
        logEntry,
      };
    }

    if (cmd.kind === 'approve_join_request') {
      const nextStudents = [...ctx.students];
      const nextJoins = [...ctx.joinRequests];
      let workingGroups = [...ctx.groups];
      let anyGroupCreated = false;
      let processedCount = 0;

      for (const reqInfo of cmd.requests) {
        const origReq = ctx.joinRequests.find((j) => j.id === reqInfo.requestId);
        if (!origReq || origReq.status !== 'pending') continue;

        if (cmd.mode === 'approve') {
          const reqSubjects =
            origReq.subjects && origReq.subjects.length > 0 ? origReq.subjects : [reqInfo.subject];
          const { matchedGroups, createdGroups, allGroups } = await findOrCreateSubjectGroups({
            groups: workingGroups,
            stage: reqInfo.stage,
            grade: reqInfo.grade,
            system: reqInfo.system,
            subjects: reqSubjects,
            defaultMonthlyFee: reqInfo.monthlyFee || 250,
            persistMissing: true,
          });
          if (createdGroups.length > 0) {
            workingGroups = allGroups;
            anyGroupCreated = true;
          }

          const explicitGrp: Group | undefined =
            (reqInfo.matchedGroupId
              ? workingGroups.find((g) => g.id === reqInfo.matchedGroupId)
              : undefined) ||
            (origReq.preferredGroupId
              ? workingGroups.find((g) => g.id === origReq.preferredGroupId)
              : undefined);
          const finalGroupIds = Array.from(
            new Set([
              ...(explicitGrp ? [explicitGrp.id] : []),
              ...matchedGroups.map((g) => g.id),
            ])
          );
          const feeTotal =
            matchedGroups.length > 0
              ? matchedGroups.reduce((acc, g) => acc + (Number(g.monthlyFee) || 0), 0)
              : explicitGrp?.monthlyFee || reqInfo.monthlyFee || 250;

          const stu: Student = {
            id: makeId('stu'),
            fullName: reqInfo.studentName,
            studentPhone: origReq.studentPhone || '',
            parentName: reqInfo.parentName,
            parentPhone: reqInfo.parentPhone,
            stage: reqInfo.stage,
            grade: reqInfo.grade,
            system: reqInfo.system,
            subjects: reqSubjects,
            groupIds: finalGroupIds,
            monthlyFee: feeTotal,
            enrolledAt: now.slice(0, 10),
            notes: reqInfo.notes || 'تم القبول والتسجيل عبر المساعد الذكي',
            isArchived: false,
            createdAt: now,
          };
          const saved = await saveStudentWithInvites(stu, true);
          const existingIdx = nextStudents.findIndex((s) => s.id === saved.student.id);
          if (existingIdx >= 0) {
            nextStudents[existingIdx] = saved.student;
          } else {
            nextStudents.unshift(saved.student);
          }
          await updateJoinRequestStatus(origReq, 'approved');
        } else {
          await updateJoinRequestStatus(origReq, 'rejected');
        }

        const idx = nextJoins.findIndex((j) => j.id === origReq.id);
        if (idx >= 0) {
          nextJoins[idx] = { ...origReq, status: cmd.mode === 'approve' ? 'approved' : 'rejected' };
        }
        processedCount += 1;
      }

      if (onPatchState) {
        onPatchState({
          students: nextStudents,
          joinRequests: nextJoins,
          ...(anyGroupCreated ? { groups: workingGroups } : {}),
        });
      }

      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'approve_join_request',
        intent: 'platform_command',
        title:
          cmd.mode === 'approve'
            ? `قبول وتسجيل ${processedCount} طلب انضمام`
            : `رفض ${processedCount} طلب انضمام`,
        summary: cmd.requests.map((r) => r.studentName).join('، '),
        entityType: 'joinRequests',
        entityId: cmd.requests.map((r) => r.requestId).join(','),
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: false,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return {
        success: true,
        message:
          cmd.mode === 'approve'
            ? `تم قبول ${processedCount} طالب وإضافتهم لصفحة الطلاب مع توليد أكواد التفعيل.`
            : `تم رفض ${processedCount} طلب تسجيل.`,
        logEntry,
      };
    }

    if (cmd.kind === 'create_group') {
      const grp: Group = {
        id: makeId('grp'),
        name: cmd.name,
        stage: cmd.stage,
        grade: cmd.grade,
        system: cmd.system,
        subject: cmd.subject,
        monthlyFee: cmd.monthlyFee || 250,
        scheduleSummary: cmd.scheduleSummary || '',
        status: 'active',
        createdAt: now,
      };
      await saveGroup(grp);
      if (onPatchState) {
        onPatchState({ groups: [grp, ...ctx.groups] });
      }
      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'create_group',
        intent: 'platform_command',
        title: `إنشاء مجموعة: ${grp.name}`,
        summary: `${grp.grade} · ${grp.subject} · ${grp.monthlyFee} ج.م`,
        entityType: 'groups',
        entityId: grp.id,
        entityLabel: grp.name,
        afterSnapshot: grp,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return { success: true, message: `تم إنشاء المجموعة "${grp.name}" وحفظها بنجاح.`, logEntry };
    }

    if (cmd.kind === 'publish_announcement') {
      const ann: Announcement = {
        id: makeId('ann'),
        title: cmd.title,
        body: cmd.body,
        category: cmd.category || 'عام',
        targetType: cmd.targetType || 'all',
        targetValue: cmd.targetValue,
        pinned: Boolean(cmd.pinned),
        createdAt: now,
      };
      await saveAnnouncement(ann);
      if (onPatchState) {
        onPatchState({ announcements: [ann, ...ctx.announcements] });
      }
      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'publish_announcement',
        intent: 'platform_command',
        title: `نشر إعلان: ${ann.title}`,
        summary: ann.body.slice(0, 80),
        entityType: 'announcements',
        entityId: ann.id,
        afterSnapshot: ann,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return { success: true, message: `تم نشر الإعلان "${ann.title}" في بوابة الطلاب.`, logEntry };
    }

    if (cmd.kind === 'add_schedule_slot') {
      const matchedGrp =
        ctx.groups.find((g) => g.id === cmd.groupId) ||
        ctx.groups.find((g) => normalizeArabicCompare(g.name).includes(normalizeArabicCompare(cmd.groupName))) ||
        strictMatchGroupForStudent(ctx.groups, cmd.grade, '', cmd.subject);
      const slot: ScheduleSlot = {
        id: makeId('slot'),
        dayOfWeek: cmd.dayOfWeek,
        startTime: cmd.startTime,
        endTime: cmd.endTime,
        groupId: matchedGrp?.id || cmd.groupId || makeId('grp_ref'),
        groupName: matchedGrp?.name || cmd.groupName,
        subject: cmd.subject,
        grade: cmd.grade,
        notes: cmd.notes,
        createdAt: now,
      };
      await saveScheduleSlot(slot);
      if (onPatchState) {
        onPatchState({ schedule: [slot, ...ctx.schedule] });
      }
      const logEntry: AssistantActionLogEntry = {
        id: makeId('actlog'),
        actionType: 'add_schedule_slot',
        intent: 'platform_command',
        title: `إضافة حصة بالجدول: ${slot.dayOfWeek} (${slot.startTime})`,
        summary: slot.groupName,
        entityType: 'scheduleSlots',
        entityId: slot.id,
        afterSnapshot: slot,
        approvalRequired: true,
        approvedByTeacher: true,
        status: 'completed',
        undoable: true,
        createdAt: now,
      };
      await saveAssistantActionLog(logEntry);
      return { success: true, message: `تمت إضافة الحصة في جدول يوم ${slot.dayOfWeek} بنجاح.`, logEntry };
    }
  }

  throw new Error('نوع العملية غير مكتمل للتنفيذ.');
}

// ---------- Offline-First Platform Extensibility & Content Placement Helpers ----------

export function parseRawQuestionsLocally(
  rawText: string
): Array<QuestionItem & { correctAnswer: string; explanation?: string }> {
  const lines = String(rawText || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const questions: Array<QuestionItem & { correctAnswer: string; explanation?: string }> = [];
  let current: {
    prompt: string;
    options: string[];
    correctAnswer: string;
  } | null = null;

  const flush = () => {
    if (!current || current.prompt.length < 3) return;
    const isTf =
      current.prompt.includes('صح') ||
      current.prompt.includes('خطأ') ||
      current.prompt.includes('✓') ||
      current.prompt.includes('✗');
    const isMcq = current.options.length >= 2;
    const isComplete = current.prompt.includes('....') || current.prompt.includes('أكمل');
    questions.push({
      id: makeId('locq'),
      type: isMcq ? 'اختر الإجابة الصحيحة' : isTf ? 'صح وخطأ' : isComplete ? 'أكمل' : 'أسئلة مقالية',
      prompt: current.prompt,
      options: isMcq ? current.options : isTf ? ['✓ صواب', '✗ خطأ'] : [],
      correctAnswer: current.correctAnswer || (isMcq ? current.options[0] : 'راجع الإجابة النموذجية'),
      explanation: '',
      points: 2,
      difficulty: 'medium',
      skill: 'الفهم والاستيعاب',
    });
    current = null;
  };

  for (const line of lines) {
    // Skip introductory instruction lines
    if (
      questions.length === 0 &&
      !current &&
      /^(?:حط|اضف|أضف|ضيف|احفظ|ضع|امتحان|الاسئله|الأسئلة)/i.test(line) &&
      !line.includes('؟') &&
      !/^\d+[\-.)]/.test(line)
    ) {
      continue;
    }

    if (/^(?:الاجابة|الإجابة|الحل|الجواب)[:\s-]*/i.test(line)) {
      if (current) {
        current.correctAnswer = line.replace(/^(?:الاجابة|الإجابة|الحل|الجواب)[:\s-]*/i, '').trim();
      }
      continue;
    }

    if (/^(?:[أابجدهـ]|[-*•]|[a-dA-D][).\-])\s+/.test(line) && current) {
      current.options.push(line.replace(/^(?:[أابجدهـ][).\-]?|[-*•]|[a-dA-D][).\-])\s*/, '').trim());
      continue;
    }

    const qMatch = line.match(/^(?:س\s*\d+|\d+\s*[\-.)]|\(\d+\))\s*(.+)$/);
    if (qMatch) {
      flush();
      current = { prompt: qMatch[1].trim(), options: [], correctAnswer: '' };
    } else if (line.endsWith('؟') || line.endsWith('?')) {
      flush();
      current = { prompt: line, options: [], correctAnswer: '' };
    } else if (current) {
      // Inline options like (أ - ب - ج) or continuation
      current.prompt = `${current.prompt} ${line}`.trim();
    } else if (line.length >= 12) {
      current = { prompt: line, options: [], correctAnswer: '' };
    }
  }
  flush();
  return questions;
}

function tryParseOfflinePlatformCommand(
  rawInput: string,
  ctx: AssistantPlatformContext
): AssistantTurnOutput | null {
  const input = rawInput.trim();
  const norm = normalizeArabicCompare(normalizeDigitsAndDialect(input));

  // 1. Custom section / band / subject / library folder / exam category
  if (
    norm.includes('قسم جديد') ||
    norm.includes('بند جديد') ||
    norm.includes('مجلد جديد') ||
    norm.includes('تصنيف جديد') ||
    norm.includes('تصنيف امتحان') ||
    norm.includes('ماده جديده') ||
    norm.includes('ماده دراسيه جديده')
  ) {
    if (!ctx.isSectionPermitted('settings')) {
      return { replyText: 'عذراً، لا تملك صلاحية تعديل إعدادات وأقسام المنصة.' };
    }
    const nameMatch = input.match(/(?:باسم|اسمه|اسمها|هو|هي|:)\s*([^\n،]+)$/i) ||
      input.match(/(?:قسم|بند|مجلد|تصنيف|مادة)\s+(?:جديد|جديدة)?\s*(?:في\s+(?:المنصة|المكتبة|الامتحانات|الطلاب))?\s*(?:باسم|اسمه|لـ)?\s*([^\n،]+)$/i);
    const label = (nameMatch?.[1] || '').replace(/^["'«]|["'»]$/g, '').trim();
    if (!label || label.length < 2) {
      return {
        engineSource: 'local_rules',
        replyText: 'حدد اسم القسم أو البند أو المادة الجديدة بعد عبارة "باسم ..." (مثال: أضف قسم جديد في المنصة باسم متابعة التسميع الأسبوعي).',
      };
    }

    let settingAction: Extract<AssistantPlatformCommandPayload, { kind: 'add_custom_band_or_setting' }>['settingAction'] = 'create_band';
    let targetArea: 'general' | 'students' | 'exams' | 'library' = 'general';
    if (norm.includes('ماده')) {
      settingAction = 'add_subject';
    } else if (norm.includes('مجلد') || (norm.includes('قسم') && norm.includes('المكتبه'))) {
      settingAction = 'add_library_folder';
      targetArea = 'library';
    } else if (norm.includes('تصنيف')) {
      settingAction = 'add_exam_category';
      targetArea = 'exams';
    } else {
      if (norm.includes('الطلاب')) targetArea = 'students';
      else if (norm.includes('الامتحانات')) targetArea = 'exams';
      else if (norm.includes('المكتبه')) targetArea = 'library';
    }

    const payload: AssistantPlatformCommandPayload = {
      kind: 'add_custom_band_or_setting',
      settingAction,
      label,
      targetArea,
    };

    return {
      engineSource: 'local_rules',
      replyText: `تم تجهيز إضافة "${label}" داخل المنصة (${settingAction === 'add_subject' ? 'المواد الدراسية' : settingAction === 'add_library_folder' ? 'أقسام المكتبة' : settingAction === 'add_exam_category' ? 'تصنيفات الامتحانات' : 'الأقسام والبنود المخصصة'}). اضغط اعتماد للتنفيذ:`,
      plan: {
        planId: makeId('plan'),
        intent: 'platform_command',
        tier: 'approval',
        title: `إضافة في المنصة: ${label}`,
        summary: `تفعيل "${label}" وحفظه في الإعدادات وقاعدة البيانات`,
        status: 'pending',
        warnings: [],
        platformCommand: payload,
      },
      nextDraft: null,
    };
  }

  // 2. Join Requests Review & Approval
  if (norm.includes('طلبات التسجيل') || norm.includes('طلب التسجيل') || norm.includes('طلبات الانضمام') || norm.includes('طلب الانضمام')) {
    if (!ctx.isSectionPermitted('students')) {
      return { replyText: 'عذراً، لا تملك صلاحية إدارة طلبات تسجيل الطلاب.' };
    }
    const pending = ctx.joinRequests.filter((j) => j.status === 'pending');
    if (pending.length === 0) {
      return {
        engineSource: 'local_analytics',
        replyText: 'لا توجد طلبات تسجيل جديدة معلقة حالياً في بوابة التسجيل.',
        suggestedActions: [{ label: 'فتح صفحة الطلاب وطلبات التسجيل', navSection: 'students', navSubAction: 'join_requests' }],
      };
    }

    if (norm.includes('اقبل') || norm.includes('وافق') || norm.includes('اعتمد')) {
      const matched = pending.filter((p) => norm.includes(normalizeArabicCompare(p.studentName)));
      const targets = matched.length > 0 ? matched : pending;
      const payload: AssistantPlatformCommandPayload = {
        kind: 'approve_join_request',
        mode: 'approve',
        requests: targets.map((r) => ({
          requestId: r.id,
          studentName: r.studentName,
          parentName: r.parentName,
          parentPhone: r.parentPhone,
          stage: r.stage,
          grade: r.grade,
          system: r.system,
          subject: r.subject,
          monthlyFee: 250,
          notes: r.notes,
        })),
      };
      return {
        engineSource: 'local_rules',
        replyText: `يوجد ${targets.length} طلب تسجيل بانتظار الاعتماد (${targets.map((t) => t.studentName).join('، ')}). اضغط اعتماد للتسجيل وتوليد أكواد البوابة:`,
        plan: {
          planId: makeId('plan'),
          intent: 'platform_command',
          tier: 'approval',
          title: `قبول وتسجيل ${targets.length} طلب انضمام`,
          summary: targets.map((t) => `${t.studentName} (${t.grade})`).join(' · '),
          status: 'pending',
          warnings: [],
          platformCommand: payload,
        },
        nextDraft: null,
      };
    }

    return {
      engineSource: 'local_analytics',
      replyText: `يوجد حالياً ${pending.length} طلب تسجيل معلق من الطلاب الجدد:`,
      tablePreview: {
        title: 'طلبات التسجيل المعلقة',
        columns: ['الطالب', 'ولي الأمر', 'الهاتف', 'الصف', 'المادة'],
        rows: pending.map((p) => [p.studentName, p.parentName, p.parentPhone, p.grade, p.subject]),
      },
      suggestedActions: [
        { label: 'قبول جميع الطلبات المعلقة', prompt: 'اقبل جميع طلبات التسجيل المعلقة' },
        { label: 'فتح تبويب طلبات الانضمام', navSection: 'students', navSubAction: 'join_requests' },
      ],
    };
  }

  // 3. Pasted Questions to Question Bank (Multi-line / Explicit Bank Command)
  if (
    (norm.includes('بنك الاسئله') || norm.includes('لبنك الاسئله')) &&
    (norm.includes('حط') || norm.includes('اضف') || norm.includes('ضيف') || norm.includes('احفظ') || input.includes('\n'))
  ) {
    if (!ctx.isSectionPermitted('question_bank')) {
      return { replyText: 'عذراً، لا تملك صلاحية تعديل بنك الأسئلة.' };
    }
    const questions = parseRawQuestionsLocally(input);
    if (questions.length > 0) {
      const { grade } = detectGrade(input);
      const subject =
        detectSubjects(input, ctx.settings?.customSubjects)[0] ||
        ctx.settings?.subjects?.[0] ||
        'اللغة العربية';
      const finalGrade = grade || 'الصف الأول الإعدادي';
      const payload: AssistantPlatformCommandPayload = {
        kind: 'import_question_bank',
        grade: finalGrade,
        subject,
        sourceTitle: 'استيراد محلي عبر المساعد',
        questions,
      };
      return {
        engineSource: 'local_rules',
        replyText: `تم تحليل ${questions.length} سؤالاً وتجهيزها للإدراج في بنك الأسئلة (${finalGrade} · ${subject}). راجعها واضغط اعتماد:`,
        plan: {
          planId: makeId('plan'),
          intent: 'platform_command',
          tier: 'approval',
          title: `إضافة ${questions.length} سؤالاً إلى بنك الأسئلة`,
          summary: `${finalGrade} · ${subject}`,
          status: 'pending',
          warnings: [],
          platformCommand: payload,
        },
        nextDraft: null,
      };
    }
  }

  // 4. Pasted Exam Direct Placement (Multi-line exam content)
  if (
    input.includes('\n') &&
    (norm.includes('امتحان') || norm.includes('اختبار')) &&
    (norm.includes('حط') || norm.includes('ضع') || norm.includes('احفظ') || norm.includes('اضف') || norm.includes('ضيف'))
  ) {
    if (!ctx.isSectionPermitted('exams')) {
      return { replyText: 'عذراً، لا تملك صلاحية حفظ الامتحانات.' };
    }
    const questions = parseRawQuestionsLocally(input);
    if (questions.length > 0) {
      const { grade, stage } = detectGrade(input);
      const finalGrade = grade || 'الصف الأول الإعدادي';
      const finalStage = stage || 'المرحلة الإعدادية';
      const subject =
        detectSubjects(input, ctx.settings?.customSubjects)[0] ||
        ctx.settings?.subjects?.[0] ||
        'اللغة العربية';
      const system = detectSystem(input) || 'التربية والتعليم';
      const payload: AssistantPlatformCommandPayload = {
        kind: 'save_exam_direct',
        title: `امتحان ${subject} — ${finalGrade}`,
        examCategory: 'امتحان تدريبي',
        examPurpose: 'exam',
        stage: finalStage,
        grade: finalGrade,
        system,
        subject,
        durationMinutes: ctx.settings?.defaultExamDuration || 30,
        published: false,
        alsoAddToBank: true,
        questions,
      };
      return {
        engineSource: 'local_rules',
        replyText: `تم تحليل الامتحان محلياً (${questions.length} سؤالاً) وتجهيزه للحفظ في قسم الامتحانات وبنك الأسئلة. راجع واضغط اعتماد:`,
        plan: {
          planId: makeId('plan'),
          intent: 'platform_command',
          tier: 'approval',
          title: `وضع امتحان في المنصة (${questions.length} سؤال)`,
          summary: `${finalGrade} · ${subject}`,
          status: 'pending',
          warnings: [],
          platformCommand: payload,
        },
        nextDraft: null,
      };
    }
  }

  // 5. Pasted Content to Library
  if (
    input.includes('\n') &&
    (norm.includes('في المكتبه') || norm.includes('للمكتبه')) &&
    (norm.includes('حط') || norm.includes('اضف') || norm.includes('ضيف') || norm.includes('احفظ'))
  ) {
    if (!ctx.isSectionPermitted('library')) {
      return { replyText: 'عذراً، لا تملك صلاحية الحفظ في المكتبة التعليمية.' };
    }
    const firstBreak = input.indexOf('\n');
    const bodyText = firstBreak > 0 ? input.slice(firstBreak + 1).trim() : input;
    const { grade, stage } = detectGrade(input);
    const finalGrade = grade || 'الصف الأول الإعدادي';
    const finalStage = stage || 'المرحلة الإعدادية';
    const subject =
      detectSubjects(input, ctx.settings?.customSubjects)[0] ||
      ctx.settings?.subjects?.[0] ||
      'اللغة العربية';
    const folderMatch = input.match(/(?:قسم|مجلد)\s+([^\n،:]+)/i);
    const folder = folderMatch?.[1]?.trim() || 'المناهج الأساسية';

    const payload: AssistantPlatformCommandPayload = {
      kind: 'save_library_direct',
      title: `محتوى ${subject} — ${finalGrade}`,
      stage: finalStage,
      grade: finalGrade,
      system: detectSystem(input) || 'التربية والتعليم',
      subject,
      contentType: norm.includes('ملخص') ? 'ملخص' : norm.includes('مراجع') ? 'مراجعة' : 'شرح',
      folder,
      extractedText: bodyText,
      sharedWithStudents: norm.includes('للطلاب'),
    };
    return {
      engineSource: 'local_rules',
      replyText: `تم تجهيز المحتوى للحفظ في المكتبة التعليمية داخل قسم "${folder}". اضغط اعتماد:`,
      plan: {
        planId: makeId('plan'),
        intent: 'platform_command',
        tier: 'approval',
        title: `حفظ محتوى في المكتبة (${folder})`,
        summary: `${finalGrade} · ${subject}`,
        status: 'pending',
        warnings: [],
        platformCommand: payload,
      },
      nextDraft: null,
    };
  }

  // 6. Create Group Offline/Fallback Parser
  if (
    /(?:انشئ|إنشاء|اعمل|اضف|أضف|ضيف)\s+مجموع[ةه]/.test(norm) ||
    norm.includes('مجموعه جديده')
  ) {
    if (!ctx.isSectionPermitted('students')) {
      return { replyText: 'عذراً، لا تملك صلاحية إنشاء المجموعات الدراسية.' };
    }
    const { grade, stage } = detectGrade(input);
    const finalGrade = grade || 'الصف الأول الإعدادي';
    const finalStage =
      stage ||
      (finalGrade.includes('الابتدائي')
        ? 'المرحلة الابتدائية'
        : finalGrade.includes('الإعدادي')
        ? 'المرحلة الإعدادية'
        : 'المرحلة الثانوية');
    const system =
      detectSystem(input) ||
      (finalStage === 'المرحلة الثانوية' ? 'الثانوية العامة' : 'التربية والتعليم');
    const subject =
      detectSubjects(input, ctx.settings?.customSubjects)[0] ||
      ctx.settings?.subjects?.[0] ||
      'اللغة العربية';

    const feeMatch = normalizeDigitsAndDialect(input).match(/(?:رسوم|برسوم|مبلغ|بمبلغ|سعر)\s*(\d+)/);
    const monthlyFee = feeMatch ? Number(feeMatch[1]) : ctx.settings?.defaultMonthlyFee || 250;

    const nameExplicit = input.match(/(?:باسم|اسمها|الاسم)\s+([^\n،]+?)(?=\s+(?:للصف|الصف|مادة|نظام|برسوم|رسوم)|$)/i);
    const groupName = nameExplicit?.[1]?.trim() || `${finalGrade} - ${subject} (${system})`;

    const payload: AssistantPlatformCommandPayload = {
      kind: 'create_group',
      name: groupName,
      stage: finalStage,
      grade: finalGrade,
      system,
      subject,
      monthlyFee,
      scheduleSummary: '',
    };

    return {
      engineSource: 'local_rules',
      replyText: `تم تجهيز إنشاء المجموعة "${groupName}" (${finalGrade} · ${subject} · ${monthlyFee} ج.م). اضغط اعتماد للحفظ:`,
      plan: {
        planId: makeId('plan'),
        intent: 'platform_command',
        tier: 'approval',
        title: `إنشاء مجموعة: ${groupName}`,
        summary: `${finalGrade} · ${system} · ${subject} · ${monthlyFee} ج.م`,
        status: 'pending',
        warnings: [],
        platformCommand: payload,
      },
      nextDraft: null,
    };
  }

  return null;
}

export async function createSuggestedGroupForStudent(
  params: { grade: string; stage: string; system: string; subject: string; monthlyFee: number },
  ctx: AssistantPlatformContext,
  onPatchState?: (patch: AssistantLocalStatePatch) => void
): Promise<Group> {
  const grp: Group = {
    id: makeId('grp'),
    name: `${params.grade} - ${params.subject} (${params.system})`,
    stage: params.stage,
    grade: params.grade,
    system: params.system,
    subject: params.subject,
    monthlyFee: params.monthlyFee || 250,
    status: 'active',
    createdAt: new Date().toISOString(),
  };
  await saveGroup(grp);
  if (onPatchState) {
    onPatchState({ groups: [grp, ...ctx.groups] });
  }
  return grp;
}

// ---------- Safe Undo Engine (Requirement 16) ----------

export async function undoAssistantAction(
  logEntry: AssistantActionLogEntry,
  ctx: AssistantPlatformContext,
  onPatchState?: (patch: AssistantLocalStatePatch) => void
): Promise<{ success: boolean; message: string }> {
  if (!logEntry.undoable || logEntry.status === 'undone') {
    return { success: false, message: 'هذا الإجراء تم التراجع عنه بالفعل أو غير قابل للتراجع.' };
  }
  const now = new Date().toISOString();

  if (logEntry.actionType === 'add_student' && logEntry.entityId) {
    if (!ctx.isOwner) {
      return { success: false, message: 'أرشفة أو حذف الطالب مقتصر على المالك الرئيسي فقط.' };
    }
    const stu = ctx.students.find((s) => s.id === logEntry.entityId);
    if (stu) {
      await archiveOrDeleteStudent(stu, 'archive');
      if (onPatchState) {
        onPatchState({ students: ctx.students.map((s) => (s.id === stu.id ? { ...s, isArchived: true } : s)) });
      }
    }
  } else if (logEntry.actionType === 'update_student' && logEntry.beforeSnapshot) {
    const prevStu = logEntry.beforeSnapshot as Student;
    await saveStudentWithInvites(prevStu, false);
    if (onPatchState) {
      onPatchState({ students: ctx.students.map((s) => (s.id === prevStu.id ? prevStu : s)) });
    }
  } else if (logEntry.actionType === 'archive_student' && logEntry.beforeSnapshot) {
    const prevStu = { ...(logEntry.beforeSnapshot as Student), isArchived: false };
    await saveStudentWithInvites(prevStu, false);
    if (onPatchState) {
      onPatchState({ students: ctx.students.map((s) => (s.id === prevStu.id ? prevStu : s)) });
    }
  } else if (logEntry.actionType === 'batch_payments' && Array.isArray(logEntry.afterSnapshot)) {
    const pays = logEntry.afterSnapshot as Payment[];
    const ids = new Set(pays.map((p) => p.id));
    for (const p of pays) {
      await deletePaymentById(p);
    }
    if (onPatchState) {
      onPatchState({ payments: ctx.payments.filter((p) => !ids.has(p.id)) });
    }
  } else if (logEntry.actionType === 'save_local_exam' && logEntry.entityId) {
    await deleteExamById(logEntry.entityId, logEntry.entityLabel || 'امتحان');
    if (onPatchState) {
      onPatchState({ exams: ctx.exams.filter((e) => e.id !== logEntry.entityId) });
    }
  } else if (logEntry.actionType === 'save_exam_direct' && logEntry.afterSnapshot) {
    const snap = logEntry.afterSnapshot as { examId?: string; bankIds?: string[] };
    if (snap.examId) {
      await deleteExamById(snap.examId, logEntry.entityLabel || 'امتحان');
    }
    if (Array.isArray(snap.bankIds)) {
      for (const bid of snap.bankIds) {
        await deleteQuestionBankItemById(bid);
      }
    }
    if (onPatchState) {
      const bankSet = new Set(snap.bankIds || []);
      onPatchState({
        exams: snap.examId ? ctx.exams.filter((e) => e.id !== snap.examId) : ctx.exams,
        questionBank: bankSet.size > 0 ? ctx.questionBank.filter((q) => !bankSet.has(q.id)) : ctx.questionBank,
      });
    }
  } else if (logEntry.actionType === 'import_question_bank' && Array.isArray(logEntry.afterSnapshot)) {
    const items = logEntry.afterSnapshot as QuestionBankItem[];
    const ids = new Set(items.map((i) => i.id));
    for (const item of items) {
      await deleteQuestionBankItemById(item.id);
    }
    if (onPatchState) {
      onPatchState({ questionBank: ctx.questionBank.filter((q) => !ids.has(q.id)) });
    }
  } else if ((logEntry.actionType === 'save_creative_library' || logEntry.actionType === 'save_library_direct') && logEntry.entityId) {
    await deleteLibraryItemById(logEntry.entityId, logEntry.entityLabel || 'ملف');
    if (onPatchState) {
      onPatchState({ libraryItems: ctx.libraryItems.filter((l) => l.id !== logEntry.entityId) });
    }
  } else if (logEntry.actionType === 'add_custom_band_or_setting' && logEntry.beforeSnapshot) {
    const prevSettings = logEntry.beforeSnapshot as PlatformSettings;
    await saveSettings(prevSettings);
    if (onPatchState) {
      onPatchState({ settings: prevSettings });
    }
  } else if (logEntry.actionType === 'create_group' && logEntry.entityId) {
    await deleteGroupById(logEntry.entityId, logEntry.entityLabel || 'مجموعة');
    if (onPatchState) {
      onPatchState({ groups: ctx.groups.filter((g) => g.id !== logEntry.entityId) });
    }
  } else if (logEntry.actionType === 'publish_announcement' && logEntry.entityId) {
    await deleteAnnouncementById(logEntry.entityId);
    if (onPatchState) {
      onPatchState({ announcements: ctx.announcements.filter((a) => a.id !== logEntry.entityId) });
    }
  } else if (logEntry.actionType === 'add_schedule_slot' && logEntry.entityId) {
    await deleteScheduleSlot(logEntry.entityId);
    if (onPatchState) {
      onPatchState({ schedule: ctx.schedule.filter((s) => s.id !== logEntry.entityId) });
    }
  } else if (logEntry.actionType === 'batch_attendance_save' && Array.isArray(logEntry.afterSnapshot)) {
    const recs = logEntry.afterSnapshot as AttendanceRecord[];
    const ids = new Set(recs.map((r) => r.id));
    if (onPatchState) {
      onPatchState({ attendance: ctx.attendance.filter((a) => !ids.has(a.id)) });
    }
  } else {
    return { success: false, message: 'لا يمكن التراجع الآلي عن هذا النوع من العمليات الحساسة.' };
  }

  await saveAssistantActionLog({ ...logEntry, status: 'undone', undoneAt: now });
  await logAudit('تراجع عن عملية مساعد', `تم التراجع الآمن عن: ${logEntry.title}`, logEntry.entityType, logEntry.entityId);
  return { success: true, message: `تم التراجع الآمن عن "${logEntry.title}" بنجاح.` };
}

// ---------- Export Helpers (Word / CSV / Printable A4 HTML) ----------

export function artifactToCsv(artifact: AssistantGeneratedArtifact): string {
  if (artifact.reportMeta) {
    const { columns, rows } = artifact.reportMeta;
    const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const lines = [columns.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
    return '\uFEFF' + lines.join('\n');
  }
  if (artifact.examData) {
    const lines = ['"م","النوع","السؤال","الإجابة النموذجية","الشرح"'];
    artifact.examData.questions.forEach((q, idx) => {
      const esc = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
      lines.push([String(idx + 1), q.type, q.prompt, q.correctAnswer, q.explanation].map(esc).join(','));
    });
    return '\uFEFF' + lines.join('\n');
  }
  return '\uFEFF"العنوان","المحتوى"\n' + `"${artifact.title}","${(artifact.summaryMarkdown || '').replace(/"/g, '""')}"`;
}

export function artifactToWordHtml(artifact: AssistantGeneratedArtifact, teacherName: string): string {
  const inner = buildArtifactBodyHtml(artifact);
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8" /><title>${artifact.title}</title>
<style>
  body { font-family: 'Cairo', 'Arial', sans-serif; direction: rtl; color: #0f172a; line-height: 1.7; padding: 24px; }
  h1 { color: #0A192F; border-bottom: 2px solid #C89B3C; padding-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 8px; text-align: right; font-size: 13px; }
  th { background: #0A192F; color: #ffffff; }
  .q { margin-bottom: 12px; padding: 10px; border: 1px solid #e2e8f0; border-radius: 6px; }
</style>
</head>
<body>
  <p style="font-size:12px;color:#64748b;">${teacherName} · تصدير من المساعد التشغيلي للمنصة</p>
  <h1>${artifact.title}</h1>
  ${inner}
</body>
</html>`;
}

function buildArtifactBodyHtml(artifact: AssistantGeneratedArtifact): string {
  if (artifact.reportMeta) {
    const m = artifact.reportMeta;
    const totalsHtml = m.totals.map((t) => `<li><strong>${t.label}:</strong> ${t.value}</li>`).join('');
    const ths = m.columns.map((c) => `<th>${c}</th>`).join('');
    const trs = m.rows.map((r) => `<tr>${r.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('');
    return `<p>الفترة: ${m.periodLabel} · النطاق: ${m.scopeLabel} · عدد السجلات: ${m.recordCount}</p>
      <ul>${totalsHtml}</ul>
      <table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
  }
  if (artifact.examData) {
    const qs = artifact.examData.questions
      .map(
        (q, i) => `<div class="q"><strong>س${i + 1} [${q.type}]:</strong> ${q.prompt}
        ${q.options?.length ? `<ul>${q.options.map((o) => `<li>${o}</li>`).join('')}</ul>` : ''}
        ${artifact.examData?.includeAnswerKey ? `<div style="color:#065f46;font-size:12px;">الإجابة: ${q.correctAnswer} — ${q.explanation || ''}</div>` : ''}
        </div>`
      )
      .join('');
    return `<p>${artifact.examData.grade} · ${artifact.examData.subject}</p>
      ${artifact.examData.bodyMarkdown ? `<pre style="white-space:pre-wrap;font-family:inherit;">${artifact.examData.bodyMarkdown}</pre>` : ''}
      ${qs}`;
  }
  return `<pre style="white-space:pre-wrap;font-family:inherit;">${artifact.summaryMarkdown || ''}</pre>`;
}

export function saveFavoriteCommandHelper(label: string, command: string, category = 'عام'): AssistantFavoriteCommand {
  return {
    id: makeId('fav'),
    label,
    command,
    category,
    createdAt: new Date().toISOString(),
  };
}
