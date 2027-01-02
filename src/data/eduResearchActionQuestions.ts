import type {
  DiplomaBankQuestion,
  DiplomaCourse,
  DiplomaExam,
  DiplomaMcqQuestion,
} from '../types';

export const EDU_RESEARCH_ACTION_COURSE_ID = 'course_edu_research_action';
export const EDU_RESEARCH_ACTION_COURSE_NAME = 'البحث التربوي وبحوث الفعل';

export type EduResearchActionTopicKey =
  | 'science_method'
  | 'researcher_traits'
  | 'knowledge_types'
  | 'research_types'
  | 'edu_research_core'
  | 'fields_ethics_action';

export interface EduResearchActionSeedQuestion {
  id: string;
  page: number;
  number: number;
  topic: EduResearchActionTopicKey;
  topicLabel: string;
  type: 'true_false' | 'mcq';
  prompt: string;
  options: string[];
  correctIndex: number;
  correctAnswer: string;
  explanation: string;
  focusTip: string;
  reviewNote?: string;
}

const TF_OPTS: [string, string] = ['صح', 'خطأ'];

function mkTf(
  page: number,
  number: number,
  topic: EduResearchActionTopicKey,
  topicLabel: string,
  prompt: string,
  correctIndex: 0 | 1,
  explanation?: string,
  reviewNote?: string
): EduResearchActionSeedQuestion {
  const ans = correctIndex === 0 ? 'صح' : 'خطأ';
  return {
    id: `era_tf_p${page}_q${number}`,
    page,
    number,
    topic,
    topicLabel,
    type: 'true_false',
    prompt,
    options: [...TF_OPTS],
    correctIndex,
    correctAnswer: ans,
    explanation:
      explanation || `الإجابة الصحيحة: ${ans} — (${topicLabel}، ص ${page}، س ${number}).`,
    focusTip: `${topicLabel} (ص ${page} س ${number}): ${ans}`,
    reviewNote,
  };
}

function mkMcq(
  page: number,
  number: number,
  topic: EduResearchActionTopicKey,
  topicLabel: string,
  prompt: string,
  options: string[],
  correctIndex: number,
  explanation?: string
): EduResearchActionSeedQuestion {
  const ans = options[correctIndex] ?? '';
  return {
    id: `era_mcq_p${page}_q${number}`,
    page,
    number,
    topic,
    topicLabel,
    type: 'mcq',
    prompt,
    options,
    correctIndex,
    correctAnswer: ans,
    explanation:
      explanation || `الإجابة الصحيحة: ${ans} — (${topicLabel}، ص ${page}، س ${number}).`,
    focusTip: `${topicLabel} (ص ${page} س ${number}): ${ans}`,
  };
}

// ===== 50 Exact True/False Questions (Pages 1–3) =====
export const EDU_RESEARCH_ACTION_TF_QUESTIONS: EduResearchActionSeedQuestion[] = [
  // Page 1 (Q1–Q23)
  mkTf(1, 1, 'science_method', 'العلم والمنهج', 'تعد مناهج البحث جزءًا لا يتجزأ من العلم الذي تدرسه.', 0),
  mkTf(1, 2, 'science_method', 'العلم والمنهج', 'المنهج العلمي هدف في حد ذاته وليس وسيلة للتفكير السليم.', 1, 'خطأ — المنهج العلمي وسيلة للتفكير السليم وليس هدفاً في حد ذاته.'),
  mkTf(1, 3, 'science_method', 'العلم والمنهج', 'يشير مصطلح المنهج إلى الإجراءات والأساليب التي يستخدمها الباحث في جمع البيانات وتصنيفها وتحليلها.', 0),
  mkTf(1, 4, 'science_method', 'العلم والمنهج', 'العلم هو الملاحظة العفوية للأحداث والظروف الطبيعية.', 1, 'خطأ — العلم هو الملاحظة المنتظمة وبناء منظم من المعرفة.'),
  mkTf(1, 5, 'science_method', 'العلم والمنهج', 'المقابلة والملاحظة والاستبانة والاختبار من أدوات جمع البيانات.', 0),
  mkTf(1, 6, 'science_method', 'العلم والمنهج', 'البحث العلمي استقصاء منظم ودقيق يهدف إلى اكتشاف الحقائق والقواعد العامة.', 0),
  mkTf(1, 7, 'researcher_traits', 'صفات الباحث وأخلاقياته', 'الرسالة الجامعية لا تحتاج إلى توثيق الأعمال التي ينجزها الباحث.', 1, 'خطأ — التوثيق ضروري جداً للأمانة العلمية.'),
  mkTf(1, 8, 'researcher_traits', 'صفات الباحث وأخلاقياته', 'الحذر والشك من الصفات التي ينبغي توافرها في الباحث.', 0),
  mkTf(1, 9, 'researcher_traits', 'صفات الباحث وأخلاقياته', 'الفضول الفكري وحده يكفي ليصبح الإنسان باحثاً جيداً.', 1, 'خطأ — لا يكفي وحده بل يلزم معه صفات أخرى كالصبر والموضوعية والأمانة العلمية.'),
  mkTf(1, 10, 'researcher_traits', 'صفات الباحث وأخلاقياته', 'الموضوعية تعني التجرد من الميول والأهواء الذاتية.', 0),
  mkTf(1, 11, 'researcher_traits', 'صفات الباحث وأخلاقياته', 'الأمانة العلمية تسمح للباحث بنقل أفكار الآخرين دون الإشارة إلى مصادرها.', 1, 'خطأ — الأمانة العلمية توجب الإشارة إلى المصادر وتوثيقها.'),
  mkTf(
    1,
    12,
    'researcher_traits',
    'صفات الباحث وأخلاقياته',
    'الصبر والعمل الدؤوب من الصفات المهمة للباحث.',
    0,
    'صح علمياً — ويؤكده سؤال الاختياري ص 4 (س 5: الصبر من صفات الباحث الجيد). تنبيه: طُبعت في جدول المذكرة بعلامة (×) خطأً مطبعياً، يُرجى المطابقة مع أستاذ المادة.',
    'تنبيه مراجعة: وردت في جدول المذكرة المطبوع (×) خطأً مطبعياً، بينما يؤكد سؤال الاختياري ص 4 س 5 أنها (صح).'
  ),
  mkTf(1, 13, 'knowledge_types', 'التفكير ومستويات المعرفة', 'التفكير هو كل نشاط عقلي يستخدم الرموز.', 0),
  mkTf(1, 14, 'knowledge_types', 'التفكير ومستويات المعرفة', 'المعرفة الحسية تقوم على الملاحظة البسيطة والإدراك الحسي العادي.', 0),
  mkTf(1, 15, 'knowledge_types', 'التفكير ومستويات المعرفة', 'المعرفة التأملية تقوم على اجتهاد فكر الفيلسوف.', 0),
  mkTf(1, 16, 'knowledge_types', 'التفكير ومستويات المعرفة', 'المعرفة العلمية تعتمد على الملاحظة المنتظمة وفرض الفروض وإجراء التجارب.', 0),
  mkTf(1, 17, 'science_method', 'العلم والمنهج', 'العلم بناء منظم من المعرفة ينطلق من الواقع وينتهي إلى تفسيره.', 0),
  mkTf(1, 18, 'science_method', 'العلم والمنهج', 'البحث والدراسة مصطلحان متطابقان تمامًا.', 1, 'خطأ — البحث والدراسة ليسا متطابقين تماماً.'),
  mkTf(1, 19, 'research_types', 'أنواع وتصنيفات البحوث', 'البحوث الريادية تهدف إلى اكتشاف معرفة جديدة أو حل مشكلة قديمة.', 0),
  mkTf(1, 20, 'research_types', 'أنواع وتصنيفات البحوث', 'البحوث التجميعية تهدف إلى تجميع المواد العلمية والمعارف وعرضها للمقارنة والتحليل والنقد.', 0),
  mkTf(1, 21, 'research_types', 'أنواع وتصنيفات البحوث', 'تصنف البحوث من حيث المكان إلى بحوث نوعية وكمية.', 1, 'خطأ — وفقاً للمكان: ميدانية ومختبرية؛ أما وفقاً لطبيعة البيانات: نوعية وكمية.'),
  mkTf(1, 22, 'research_types', 'أنواع وتصنيفات البحوث', 'البحوث الميدانية والمختبرية من أنواع البحوث وفقًا للمكان.', 0),
  mkTf(1, 23, 'research_types', 'أنواع وتصنيفات البحوث', 'البحوث الوصفية والتنبؤية وبحوث تقرير السببية من أنواع البحوث وفقًا للأهداف.', 0),

  // Page 2 (Q24–Q45)
  mkTf(2, 24, 'science_method', 'العلم والمنهج', 'المنهج العلمي يهدف إلى الوصول إلى الحقائق واختبار صلاحيتها وتعميمها.', 0),
  mkTf(2, 25, 'edu_research_core', 'البحث التربوي وخصائصه', 'البحث التربوي فرع من فروع علم التربية.', 0),
  mkTf(2, 26, 'edu_research_core', 'البحث التربوي وخصائصه', 'يقتصر البحث التربوي على دراسة المشكلات المتعلقة بالطلاب فقط.', 1, 'خطأ — يشمل النظم التربوية والمناهج والمعلم وطرق التدريس والتمويل وغيرها.'),
  mkTf(2, 27, 'edu_research_core', 'البحث التربوي وخصائصه', 'يسعى البحث التربوي إلى التعرف على المشكلات التربوية وإيجاد الحلول المناسبة لها.', 0),
  mkTf(2, 28, 'edu_research_core', 'البحث التربوي وخصائصه', 'يهدف البحث التربوي إلى الكشف عن المعرفة الجديدة.', 0),
  mkTf(2, 29, 'edu_research_core', 'البحث التربوي وخصائصه', 'من أهداف البحث التربوي دراسة واقع النظم التربوية ومعرفة خصائصها ومشكلاتها.', 0),
  mkTf(2, 30, 'edu_research_core', 'البحث التربوي وخصائصه', 'لا يهتم البحث التربوي بتحديد فاعلية الطرق والأساليب المستخدمة داخل حجرة الدراسة.', 1, 'خطأ — بل يهتم بتحديد فاعلية طرق وأساليب التدريس والتقويم.'),
  mkTf(2, 31, 'edu_research_core', 'البحث التربوي وخصائصه', 'يأخذ البحث التربوي بخطوات الأسلوب العلمي وفق خطة مرسومة.', 0),
  mkTf(2, 32, 'edu_research_core', 'البحث التربوي وخصائصه', 'يمكن الانتقال من خطوة بحثية إلى أخرى دون التأكد من سلامة الخطوات السابقة.', 1, 'خطأ — يجب التأكد من سلامة كل خطوة قبل الانتقال للتالية.'),
  mkTf(2, 33, 'edu_research_core', 'البحث التربوي وخصائصه', 'تتميز نتائج البحث التربوي بالثبات النسبي.', 0),
  mkTf(2, 34, 'edu_research_core', 'البحث التربوي وخصائصه', 'يعتمد البحث التربوي على جمع البيانات الشاملة للمحيط العام للمشكلة.', 0),
  mkTf(2, 35, 'researcher_traits', 'صفات الباحث وأخلاقياته', 'الموضوعية في البحث التربوي تعني تأثر النتائج بالآراء الشخصية للباحث.', 1, 'خطأ — الموضوعية تعني عدم تأثر النتائج بالآراء والميول الشخصية.'),
  mkTf(2, 36, 'edu_research_core', 'البحث التربوي وخصائصه', 'من خصائص البحث التربوي توافر قدر مناسب من الجدة والابتكار.', 0),
  mkTf(2, 37, 'research_types', 'أنواع وتصنيفات البحوث', 'البحوث الأساسية أو النظرية تهدف إلى تطبيق النظريات وحل المشكلات التربوية بصورة مباشرة.', 1, 'خطأ — هذا تعريف البحوث التطبيقية وليست الأساسية.'),
  mkTf(2, 38, 'research_types', 'أنواع وتصنيفات البحوث', 'تسهم البحوث الأساسية في نمو المعرفة العلمية بصرف النظر عن تطبيقاتها العملية.', 0),
  mkTf(2, 39, 'research_types', 'أنواع وتصنيفات البحوث', 'تهدف البحوث التطبيقية إلى تطبيق نظريات معينة وتقويم مدى نجاحها في حل المشكلات التربوية.', 0),
  mkTf(2, 40, 'research_types', 'أنواع وتصنيفات البحوث', 'تجرى البحوث التاريخية لدراسة الأحداث الماضية والوصول إلى أسبابها وآثارها.', 0),
  mkTf(2, 41, 'research_types', 'أنواع وتصنيفات البحوث', 'تهدف البحوث الوصفية إلى دراسة الحالة الراهنة لموضوع الدراسة.', 0),
  mkTf(2, 42, 'research_types', 'أنواع وتصنيفات البحوث', 'البحوث التجريبية تدرس أثر متغير مستقل واحد على الأقل في متغير تابع واحد أو أكثر.', 0),
  mkTf(2, 43, 'research_types', 'أنواع وتصنيفات البحوث', 'تهدف البحوث الارتباطية إلى معرفة العلاقة بين متغيرين أو أكثر ودرجة هذه العلاقة.', 0),
  mkTf(2, 44, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل', 'يعرف كورت ليفين بحوث الفعل بأنها خطوات دائرية تشمل التخطيط والأداء وتقويم نتائج البحث.', 0),
  mkTf(2, 45, 'research_types', 'أنواع وتصنيفات البحوث', 'بحوث الماجستير والدكتوراه من البحوث الأكاديمية.', 0),

  // Page 3 (Q46–Q50)
  mkTf(3, 46, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل', 'يجب على الباحث حماية المشاركين من أي ضرر مادي أو معنوي أو اجتماعي.', 0),
  mkTf(3, 47, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل', 'يقتصر إجراء بحوث الفعل على المعلمين دون المشرفين التربويين والإداريين.', 1, 'خطأ — تشمل المشرفين التربويين والإداريين أيضاً.'),
  mkTf(3, 48, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل', 'تهدف بحوث الفعل إلى الوصول إلى نتائج شمولية مطلقة.', 1, 'خطأ — بحوث الفعل تركز على مشكلات محلية محددة لتحسين الممارسة.'),
  mkTf(3, 49, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل', 'بحوث الفعل منهجًا للتفكير فقط وليست منهجًا للتغيير.', 1, 'خطأ — هي منهج للتفكير والتغيير والتحسين معاً.'),
  mkTf(3, 50, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل', 'ميدان اقتصاديات التربية بدراسة تمويل التربية والعائد الاقتصادي منها.', 0),
];

// ===== 40 Exact MCQ Questions (Pages 3–10) =====
export const EDU_RESEARCH_ACTION_MCQ_QUESTIONS: EduResearchActionSeedQuestion[] = [
  // Page 3 (Q1–Q4)
  mkMcq(
    3, 1, 'science_method', 'العلم والمنهج',
    'ما المقصود بالمنهج وفقًا لمحتوى الكتاب؟',
    [
      'مجموعة من الآراء الشخصية',
      'الإجراءات والأساليب المستخدمة في جمع البيانات وتصنيفها وتحليلها',
      'مجموعة من النتائج النهائية فقط',
      'طريقة حفظ المعلومات',
    ],
    1
  ),
  mkMcq(
    3, 2, 'science_method', 'العلم والمنهج',
    'أي مما يلي يعد أداة لجمع البيانات؟',
    ['المقابلة', 'الملاحظة', 'الاستبانة', 'جميع ما سبق'],
    3
  ),
  mkMcq(
    3, 3, 'science_method', 'العلم والمنهج',
    'العلم هو:',
    [
      'الملاحظة المنظمة للأحداث والظروف الطبيعية',
      'التفكير العشوائي',
      'جمع المعلومات دون تنظيم',
      'حفظ النظريات فقط',
    ],
    0
  ),
  mkMcq(
    3, 4, 'science_method', 'العلم والمنهج',
    'البحث في اللغة يعني:',
    [
      'الحفظ والتكرار',
      'النظر في ثنايا الشيء بقصد العثور على منشود',
      'نقل المعلومات',
      'إصدار الأحكام الشخصية',
    ],
    1
  ),

  // Page 4 (Q5–Q9)
  mkMcq(
    4, 5, 'researcher_traits', 'صفات الباحث وأخلاقياته',
    'أي مما يلي من صفات الباحث الجيد؟',
    ['التحيز', 'التسرع', 'الصبر', 'التعصب'],
    2
  ),
  mkMcq(
    4, 6, 'researcher_traits', 'صفات الباحث وأخلاقياته',
    'الفضول الفكري يعني:',
    [
      'الميل الطبيعي لمعرفة الأسباب',
      'رفض المعرفة',
      'الاعتماد على آراء الآخرين',
      'عدم الاهتمام بالظواهر',
    ],
    0
  ),
  mkMcq(
    4, 7, 'researcher_traits', 'صفات الباحث وأخلاقياته',
    'الموضوعية العلمية تعني:',
    [
      'التمسك بالرأي الشخصي',
      'التجرد من الميول والأهواء الذاتية',
      'الانحياز إلى اتجاه معين',
      'رفض آراء الآخرين',
    ],
    1
  ),
  mkMcq(
    4, 8, 'researcher_traits', 'صفات الباحث وأخلاقياته',
    'أي من الآتي يمثل الأمانة العلمية؟',
    [
      'نقل المعلومات دون توثيق',
      'تغيير نتائج البحث',
      'الإشارة إلى المصادر المستخدمة',
      'إخفاء مصادر المعلومات',
    ],
    2
  ),
  mkMcq(
    4, 9, 'knowledge_types', 'التفكير ومستويات المعرفة',
    'أي مما يلي يمثل نشاطًا عقليًا؟',
    ['التفكير', 'النوم', 'الحركة العضلية', 'التنفس'],
    0
  ),

  // Page 5 (Q10–Q15)
  mkMcq(
    5, 10, 'knowledge_types', 'التفكير ومستويات المعرفة',
    'المعرفة الحسية تعتمد على:',
    [
      'التجارب المعملية فقط',
      'الملاحظة البسيطة والإدراك الحسي',
      'التأمل الفلسفي',
      'التحليل الإحصائي',
    ],
    1
  ),
  mkMcq(
    5, 11, 'knowledge_types', 'التفكير ومستويات المعرفة',
    'المعرفة التأملية تعتمد على:',
    [
      'الحواس فقط',
      'اجتهاد فكر الفيلسوف',
      'الملاحظة العفوية',
      'جمع الاستبيانات',
    ],
    1
  ),
  mkMcq(
    5, 12, 'knowledge_types', 'التفكير ومستويات المعرفة',
    'المعرفة العلمية تعتمد على:',
    [
      'الملاحظة المنتظمة وفرض الفروض والتجارب',
      'التخمين فقط',
      'الآراء الشخصية',
      'الخبرات غير المنظمة',
    ],
    0
  ),
  mkMcq(
    5, 13, 'science_method', 'العلم والمنهج',
    'العلم عبارة عن:',
    [
      'بناء منظم من المعرفة',
      'مجموعة من المعلومات العشوائية',
      'مجموعة من الآراء',
      'وسيلة للحفظ فقط',
    ],
    0
  ),
  mkMcq(
    5, 14, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحث الذي يهدف إلى اكتشاف معرفة جديدة يسمى:',
    ['البحث التجميعي', 'البحث الريادي', 'البحث الوصفي', 'البحث المختبري'],
    1
  ),
  mkMcq(
    5, 15, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحوث التي تجمع المواد العلمية والمعارف للمقارنة والتحليل والنقد تسمى:',
    ['البحوث التجميعية', 'البحوث الريادية', 'البحوث التجريبية', 'البحوث الميدانية'],
    0
  ),

  // Page 6 (Q16–Q20)
  mkMcq(
    6, 16, 'research_types', 'أنواع وتصنيفات البحوث',
    'أي مما يلي من أنواع البحوث وفقًا للمكان؟',
    ['وصفية', 'تنبؤية', 'ميدانية', 'نوعية'],
    2
  ),
  mkMcq(
    6, 17, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحوث التي تعتمد على طبيعة البيانات تنقسم إلى:',
    ['تاريخية وتجريبية', 'نوعية وكمية', 'ميدانية ومختبرية', 'أساسية وتطبيقية'],
    1
  ),
  mkMcq(
    6, 18, 'science_method', 'العلم والمنهج',
    'من مميزات المنهج العلمي:',
    ['التحيز', 'العشوائية', 'الموضوعية', 'غياب الأهداف'],
    2
  ),
  mkMcq(
    6, 19, 'edu_research_core', 'البحث التربوي وخصائصه',
    'أي مما يلي يمثل أحد أهداف البحث التربوي؟',
    [
      'الكشف عن المعرفة الجديدة',
      'تجاهل مشكلات التعليم',
      'إلغاء التقويم',
      'إهمال طرق التدريس',
    ],
    0
  ),
  mkMcq(
    6, 20, 'edu_research_core', 'البحث التربوي وخصائصه',
    'البحث التربوي هو فرع من فروع:',
    ['علم الاقتصاد', 'علم التربية', 'علم الجغرافيا', 'علم التاريخ'],
    1
  ),

  // Page 7 (Q21–Q25)
  mkMcq(
    7, 21, 'edu_research_core', 'البحث التربوي وخصائصه',
    'أي مما يلي من خصائص البحث التربوي؟',
    ['عدم اتباع خطة', 'التأثر بآراء الباحث', 'الثبات النسبي للنتائج', 'غياب الموضوعية'],
    2
  ),
  mkMcq(
    7, 22, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحوث التي تهدف إلى تأكيد نظريات موجودة أو وضع نظريات جديدة هي:',
    ['البحوث التطبيقية', 'البحوث الأساسية', 'البحوث التاريخية', 'البحوث الارتباطية'],
    1
  ),
  mkMcq(
    7, 23, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحوث التي تهدف إلى تقويم نجاح النظريات في حل المشكلات التربوية هي:',
    ['البحوث التطبيقية', 'البحوث الأساسية', 'البحوث التاريخية', 'البحوث التجميعية'],
    0
  ),
  mkMcq(
    7, 24, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحوث التي تدرس الأحداث الماضية تُسمى:',
    ['البحوث الوصفية', 'البحوث التاريخية', 'البحوث التجريبية', 'البحوث الارتباطية'],
    1
  ),
  mkMcq(
    7, 25, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحوث التي تدرس الحالة الراهنة لموضوع الدراسة هي:',
    ['الوصفية', 'التاريخية', 'التجميعية', 'المستقبلية'],
    0
  ),

  // Page 8 (Q26–Q30)
  mkMcq(
    8, 26, 'research_types', 'أنواع وتصنيفات البحوث',
    'أي من أنواع البحوث التالية يهدف إلى معرفة أثر متغير مستقل على متغير تابع؟',
    ['البحث التاريخي', 'البحث التجريبي', 'البحث الوصفي', 'البحث التجميعي'],
    1
  ),
  mkMcq(
    8, 27, 'research_types', 'أنواع وتصنيفات البحوث',
    'أي من أنواع البحوث التالية يهتم بدراسة العلاقة بين متغيرين أو أكثر؟',
    ['البحث الارتباطي', 'البحث التاريخي', 'البحث الأساسي', 'البحث المختبري'],
    0
  ),
  mkMcq(
    8, 28, 'research_types', 'أنواع وتصنيفات البحوث',
    'ما الأداة التي يمكن استخدامها في البحوث الوصفية وفقًا للكتاب؟',
    ['الاستفتاءات المسحية', 'المقابلات الشخصية', 'الملاحظة', 'جميع ما سبق'],
    3
  ),
  mkMcq(
    8, 29, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحوث التي تجرى لنيل درجة الماجستير أو الدكتوراه تسمى:',
    ['بحوث مهنية', 'بحوث أكاديمية', 'بحوث ميدانية', 'بحوث ريادية'],
    1
  ),
  mkMcq(
    8, 30, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحوث التي يعدها أعضاء هيئة التدريس من أجل الترقية تسمى:',
    ['بحوث مهنية', 'بحوث تدريبية', 'بحوث فردية', 'بحوث وصفية'],
    0
  ),

  // Page 9 (Q31–Q35)
  mkMcq(
    9, 31, 'research_types', 'أنواع وتصنيفات البحوث',
    'أي نوع من البحوث يهتم بدراسة بحوث السابقين وتحليلها؟',
    ['بحوث المستقبل', 'بحوث الحاضر', 'بحوث الماضي', 'البحوث التطبيقية'],
    2
  ),
  mkMcq(
    9, 32, 'research_types', 'أنواع وتصنيفات البحوث',
    'الدراسات المسحية تعد مثالًا على:',
    ['بحوث الماضي', 'بحوث الحاضر', 'بحوث المستقبل', 'البحوث التاريخية'],
    1
  ),
  mkMcq(
    9, 33, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحوث التي تهدف إلى معرفة التغيرات التي يمكن أن تحدث في الواقع التربوي تسمى:',
    ['بحوث الماضي', 'بحوث الحاضر', 'بحوث المستقبل', 'البحوث الأكاديمية'],
    2
  ),
  mkMcq(
    9, 34, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحث الذي يدرس مشكلة تربوية من بُعد واحد يسمى:',
    ['بحث متعدد المداخل', 'بحث ذو مدخل واحد', 'بحث اجتماعي', 'بحث مهني'],
    1
  ),
  mkMcq(
    9, 35, 'research_types', 'أنواع وتصنيفات البحوث',
    'البحث الذي يدرس المشكلة من أبعاد تاريخية واجتماعية واقتصادية وثقافية يسمى:',
    ['بحثًا ذا مدخل واحد', 'بحثًا ذا مداخل متعددة', 'بحثًا فرديًا', 'بحثًا وصفيًا'],
    1
  ),

  // Page 10 (Q36–Q40)
  mkMcq(
    10, 36, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل',
    'أي من الآتي يعد من ميادين البحث التربوي؟',
    [
      'اقتصاديات التربية',
      'نظم التربية وإدارتها',
      'مناهج التربية وأساليب التدريب',
      'جميع ما سبق',
    ],
    3
  ),
  mkMcq(
    10, 37, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل',
    'دراسة تمويل التربية والعائد الاقتصادي منها تدخل ضمن:',
    [
      'الجوانب الفلسفية للتربية',
      'اقتصاديات التربية',
      'المعلم والتلميذ',
      'نظم التعليم المقارن',
    ],
    1
  ),
  mkMcq(
    10, 38, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل',
    'دراسة برامج إعداد المعلم وتدريبه تدخل ضمن ميدان:',
    [
      'المعلم والتلميذ',
      'اقتصاديات التربية',
      'الجوانب الفلسفية',
      'نظم التعليم المقارن',
    ],
    0
  ),
  mkMcq(
    10, 39, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل',
    'عدم إظهار استجابات المبحوثين يمثل مبدأ:',
    ['الموضوعية', 'السرية', 'الذكاء', 'التوافق'],
    1
  ),
  mkMcq(
    10, 40, 'fields_ethics_action', 'ميادين البحث وبحوث الفعل',
    'من العالم الذي صك مصطلح بحث الفعل؟',
    ['جون ديوي', 'كورت ليفين', 'أينشتاين', 'كوبرنيك'],
    1
  ),
];

export const EDU_RESEARCH_ACTION_QUESTIONS: EduResearchActionSeedQuestion[] = [
  ...EDU_RESEARCH_ACTION_TF_QUESTIONS,
  ...EDU_RESEARCH_ACTION_MCQ_QUESTIONS,
];

export const EDU_RESEARCH_ACTION_EXAM_COUNT = 4;

export interface EduResearchActionBundleParams {
  createdByUid: string;
  createdByName: string;
  isOwner: boolean;
  departmentId?: string;
  departmentName?: string;
  allDepartmentIds?: string[];
  trackId?: string;
  publishOfficially?: boolean;
}

export interface EduResearchActionDiplomaBundle {
  course: DiplomaCourse;
  bankQuestions: DiplomaBankQuestion[];
  exams: DiplomaExam[];
}

function toMcqQuestion(q: EduResearchActionSeedQuestion): DiplomaMcqQuestion {
  return {
    id: q.id,
    questionType: q.type === 'true_false' ? 'true_false' : 'mcq',
    prompt: q.prompt,
    options: q.options,
    correctIndex: q.correctIndex,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    focusTip: q.focusTip,
    marks: 1,
  };
}

export function buildEduResearchActionDiplomaBundle(
  params: EduResearchActionBundleParams
): EduResearchActionDiplomaBundle {
  const now = new Date().toISOString();
  const isPrivate = !params.publishOfficially;
  const deptIds =
    Array.isArray(params.allDepartmentIds) && params.allDepartmentIds.length > 0
      ? params.allDepartmentIds
      : params.departmentId
      ? [params.departmentId]
      : [];

  const course: DiplomaCourse = {
    id: EDU_RESEARCH_ACTION_COURSE_ID,
    name: EDU_RESEARCH_ACTION_COURSE_NAME,
    description:
      'دليل الطالب في مادة (البحث التربوي وبحوث الفعل) — طلاب الدبلوم العام في التربية (مسار 2 / 431) — 90 سؤال بابل شيت (50 صح وخطأ + 40 اختر) + 26 سؤالاً مقالياً نموذجياً منظماً داخل 6 لوحات إنفوجرافيك كمبيوتر (الغلاف + ص 1–16).',
    icon: '📋',
    accentColor: '#1E3A8A',
    courseType: 'shared_core',
    isShared: true,
    trackIds: params.isOwner ? [] : params.trackId ? [params.trackId] : [],
    departmentIds: deptIds,
    cohortIds: [],
    librarySections: [
      'العلم والمنهج العلمي ومستويات المعرفة',
      'صفات الباحث وأخلاقيات البحث',
      'أنواع وتصنيفات البحوث التربوية',
      'مشكلة البحث ومصادرها (مقالي نموذجي)',
      'الملاحظة والمقابلة وأدوات البحث (مقالي نموذجي)',
      'بحوث الفعل وميادين البحث التربوي',
    ],
    sortOrder: 56,
    published: true,
    createdByUid: params.createdByUid,
    createdAt: now,
    updatedAt: now,
  };

  const bankQuestions: DiplomaBankQuestion[] = EDU_RESEARCH_ACTION_QUESTIONS.map((q) => ({
    id: `dbkq_${q.id}`,
    trackId: params.trackId,
    departmentId: params.departmentId,
    courseId: EDU_RESEARCH_ACTION_COURSE_ID,
    courseName: EDU_RESEARCH_ACTION_COURSE_NAME,
    questionType: q.type === 'true_false' ? 'true_false' : 'mcq',
    prompt: q.prompt,
    options: q.options,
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
    subset: EduResearchActionSeedQuestion[],
    durationMinutes: number,
    shuffle: boolean
  ): DiplomaExam => {
    const mapped = subset.map(toMcqQuestion);
    const qTypes = Array.from(new Set(mapped.map((x) => x.questionType || 'mcq')));
    return {
      id,
      title,
      trackId: params.trackId,
      departmentId: params.departmentId,
      departmentName: params.departmentName,
      courseId: EDU_RESEARCH_ACTION_COURSE_ID,
      courseName: EDU_RESEARCH_ACTION_COURSE_NAME,
      bookName: 'البحث التربوي وبحوث الفعل (الغلاف + ص 1–16)',
      durationMinutes,
      questions: mapped,
      questionTypes: qTypes,
      questionStyle:
        qTypes.length === 1
          ? qTypes[0] === 'true_false'
            ? 'true_false'
            : 'mcq4'
          : 'mixed',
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

  const mockSubset: EduResearchActionSeedQuestion[] = [
    ...EDU_RESEARCH_ACTION_TF_QUESTIONS.filter((_, i) => i % 3 === 0).slice(0, 15),
    ...EDU_RESEARCH_ACTION_MCQ_QUESTIONS.filter((_, i) => i % 2 === 0).slice(0, 15),
  ];

  const exams: DiplomaExam[] = [
    makeExam(
      'dexm_era_v1_full_ordered_all',
      'الامتحان الشامل المرتّب — البحث التربوي وبحوث الفعل (90 سؤال: 50 صح/خطأ + 40 اختر)',
      EDU_RESEARCH_ACTION_QUESTIONS,
      60,
      false
    ),
    makeExam(
      'dexm_era_v1_tf_all',
      'قسم الصواب والخطأ الكامل — البحث التربوي وبحوث الفعل (50 سؤال · ص 1 ← ص 3)',
      EDU_RESEARCH_ACTION_TF_QUESTIONS,
      30,
      false
    ),
    makeExam(
      'dexm_era_v1_mcq_all',
      'قسم الاختيار من متعدد الكامل — البحث التربوي وبحوث الفعل (40 سؤال · ص 3 ← ص 10)',
      EDU_RESEARCH_ACTION_MCQ_QUESTIONS,
      30,
      false
    ),
    makeExam(
      'dexm_era_v1_comprehensive_mock',
      'نموذج محاكاة سريع — البحث التربوي وبحوث الفعل (30 سؤال مختلط)',
      mockSubset,
      20,
      true
    ),
  ];

  return { course, bankQuestions, exams };
}
