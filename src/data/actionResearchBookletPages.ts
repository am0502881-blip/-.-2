import type { ActionResearchTopicKey } from './actionResearchQuestions';

export interface ActionResearchBookletPageEntry {
  pageNumber: number; // 0 = Cover, 1..12 = Questions, 13..18 = Theoretical Summary Pages
  printedLabel: string;
  imagePath: string;
  section: 'cover' | 'questions' | 'summary';
  topicKey: ActionResearchTopicKey | 'cover' | 'summary';
  topicLabel: string;
  questionRange: string;
  summaryNote: string;
  defaultRotation: 0 | 90 | 180 | 270;
}

export const ACTION_RESEARCH_BOOKLET_META = {
  title: 'دليل الطالب في مادة (أصول البحث الإجرائي والبحوث التشاركية)',
  subtitle: 'طلاب الدبلوم العام في التربية — الفصل الدراسي الأول — 2026 م (مسار 2 / 431)',
  author: 'مكتبة بايونيرز — Mr. Ahmed Maher Hassan',
  totalPhotos: 19,
  totalQuestionPages: 12,
  totalSummaryPages: 6,
  totalQuestions: 259,
};

// All 19 attached photos verified pixel-by-pixel via contact sheet.
// Pages 0–4 are upright (0°); pages 5–18 are stored -90° CCW on disk -> defaultRotation: 90 makes Arabic upright!
export const ACTION_RESEARCH_BOOKLET_PAGES: ActionResearchBookletPageEntry[] = [
  { pageNumber: 0, printedLabel: 'الغلاف', imagePath: '/assets/aistudio/IMG-20270101-WA0105_2a094ffc.jpg', section: 'cover', topicKey: 'cover', topicLabel: 'غلاف المذكرة الأصلي', questionRange: 'بيانات المادة', summaryNote: 'أصول البحث الإجرائي والبحوث التشاركية — 2026 م — مسار 2 / 431 — أحمد عبده', defaultRotation: 0 },
  { pageNumber: 1, printedLabel: 'ص 1', imagePath: '/assets/aistudio/IMG-20270101-WA0119_00c84831.jpg', section: 'questions', topicKey: 'analysis_traits', topicLabel: 'التحليل وسمات المعلم وبداية المستوى الأول', questionRange: 'س 1–15', summaryNote: 'خطوة التحليل الاستقرائية، صفات معلم البحوث التشاركية، والمستوى الأول', defaultRotation: 0 },
  { pageNumber: 2, printedLabel: 'ص 2', imagePath: '/assets/aistudio/IMG-20270101-WA0111_51529ca7.jpg', section: 'questions', topicKey: 'levels_barriers', topicLabel: 'مستويات إشراك المعلم ومعوقات التعاون', questionRange: 'س 16–35', summaryNote: 'المستويات الثلاثة لإشراك المعلم وأبرز معوقات التعاون بين المعلمين والباحثين', defaultRotation: 0 },
  { pageNumber: 3, printedLabel: 'ص 3', imagePath: '/assets/aistudio/IMG-20270101-WA0107_4715458b.jpg', section: 'questions', topicKey: 'participatory_core', topicLabel: 'أهمية البحث التربوي وأهداف البحوث التشاركية', questionRange: 'س 36–58', summaryNote: 'فوائد البحث التربوي، أهداف البحوث التشاركية، وبداية معوقات الاستفادة', defaultRotation: 0 },
  { pageNumber: 4, printedLabel: 'ص 4', imagePath: '/assets/aistudio/IMG-20270101-WA0115_02ebec28.jpg', section: 'questions', topicKey: 'edu_research', topicLabel: 'مفهوم البحث التربوي والمنهج مقابل المنهجية', questionRange: 'س 59–76', summaryNote: 'تعريف البحث التربوي، ركناه الأساسيان، والفرق بين «المنهج» و«المنهجية»', defaultRotation: 0 },
  { pageNumber: 5, printedLabel: 'ص 5', imagePath: '/assets/aistudio/IMG-20270101-WA0123_fbfdbd4a.jpg', section: 'questions', topicKey: 'quant_qual', topicLabel: 'أهداف البحث التربوي والبحث الكمي والكيفي', questionRange: 'س 77–97', summaryNote: 'أهداف وخصائص البحث العلمي، والبحث الكيفي والنوعي', defaultRotation: 90 },
  { pageNumber: 6, printedLabel: 'ص 6', imagePath: '/assets/aistudio/IMG-20270101-WA0109_2ddd0124.jpg', section: 'questions', topicKey: 'participatory_core', topicLabel: 'نشأة ومسميات البحوث التشاركية', questionRange: 'س 98–120', summaryNote: 'التربية التقدمية وجون ديوي وكوري + مسميات البحث التشاركي', defaultRotation: 90 },
  { pageNumber: 7, printedLabel: 'ص 7', imagePath: '/assets/aistudio/IMG-20270101-WA0113_8e311feb.jpg', section: 'questions', topicKey: 'participatory_core', topicLabel: 'الخصائص والكمي/الكيفي وكورت ليون', questionRange: 'س 121–149', summaryNote: 'خصائص البحث العلمي، كورت ليون، ودور المعلم النشط في البحوث التشاركية', defaultRotation: 90 },
  { pageNumber: 8, printedLabel: 'ص 8', imagePath: '/assets/aistudio/IMG-20270101-WA0117_20da2c54.jpg', section: 'questions', topicKey: 'participatory_core', topicLabel: 'المحاور الـ 4 وعوامل النجاح والحلزونية', questionRange: 'س 150–172', summaryNote: 'الأفكار المحورية الأربعة، المناخ المدرسي، والعملية الحلزونية التأملية', defaultRotation: 90 },
  { pageNumber: 9, printedLabel: 'ص 9', imagePath: '/assets/aistudio/IMG-20270101-WA0121_7e07eca8.jpg', section: 'questions', topicKey: 'types_comparison', topicLabel: 'الأنواع الـ 3 وبداية مقارنة التشاركي بالتقليدي', questionRange: 'س 173–194', summaryNote: 'التقني والعملي والمتحرر + دور الميسر + بداية المقارنة بالتقليدي', defaultRotation: 90 },
  { pageNumber: 10, printedLabel: 'ص 10', imagePath: '/assets/aistudio/IMG-20270101-WA0106_71bfb7e9.jpg', section: 'questions', topicKey: 'types_comparison', topicLabel: 'تابع مقارنة البحث التشاركي والتقليدي', questionRange: 'س 195–220', summaryNote: 'الذاتية، الديمقراطية vs البيروقراطية، العوامل الدخيلة، التعميم، والتدريب', defaultRotation: 90 },
  { pageNumber: 11, printedLabel: 'ص 11', imagePath: '/assets/aistudio/IMG-20270101-WA0108_5ef41a91.jpg', section: 'questions', topicKey: 'types_comparison', topicLabel: 'ختام المقارنة والمعلم القائد والمتأمل', questionRange: 'س 221–244', summaryNote: 'المرونة مقابل الصرامة، العينة، الذاتية والموضوعية، والمعايير القومية للتعليم', defaultRotation: 90 },
  { pageNumber: 12, printedLabel: 'ص 12', imagePath: '/assets/aistudio/IMG-20270101-WA0110_25efcd54.jpg', section: 'questions', topicKey: 'steps_cycle', topicLabel: 'خطوات البحوث التشاركية (التخطيط والإجراء والملاحظة)', questionRange: 'س 245–259', summaryNote: 'التأمل مبدأ رئيسي، العملية الحلزونية، وأدوات الملاحظة (المذكرات والسجلات القصصية)', defaultRotation: 90 },
  { pageNumber: 13, printedLabel: 'ص 13', imagePath: '/assets/aistudio/IMG-20270101-WA0112_2bf88801.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: مفهوم البحث التربوي وخصائصه والكمي vs الكيفي', questionRange: 'شرح وجداول', summaryNote: 'الخصائص الـ 4 للبحث العلمي + جدول مقارنة البحث الكمي والكيفي', defaultRotation: 90 },
  { pageNumber: 14, printedLabel: 'ص 14', imagePath: '/assets/aistudio/IMG-20270101-WA0114_02aa0781.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: مفهومات وأهداف وطبيعة البحوث التشاركية', questionRange: 'شرح نظري', summaryNote: 'المسميات الأربعة + الأهداف الـ 4 + الطبيعة الحلزونية والاستمرارية والتناوب', defaultRotation: 90 },
  { pageNumber: 15, printedLabel: 'ص 15', imagePath: '/assets/aistudio/IMG-20270101-WA0116_11b2b4f9.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: أنواع بحوث المعلمين التشاركية الثلاثة', questionRange: 'جدول ص 15', summaryNote: 'جدول مقارنة التقني (Technical) · العملي (Practical) · المتحرر (Emancipatory)', defaultRotation: 90 },
  { pageNumber: 16, printedLabel: 'ص 16', imagePath: '/assets/aistudio/IMG-20270101-WA0118_5e3db96a.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: التشاركي vs التقليدي ومستويات إشراك المعلم', questionRange: 'جداول ص 16', summaryNote: 'جدول المقارنة المختصر + جدول مستويات إشراك المعلم الثلاثة', defaultRotation: 90 },
  { pageNumber: 17, printedLabel: 'ص 17', imagePath: '/assets/aistudio/IMG-20270101-WA0120_b5842e1e.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: مخطط الدائرة (التأمل) وخطوة التخطيط', questionRange: 'مخطط ص 17', summaryNote: 'رسمة الدائرة: التخطيط · الإجراء · الملاحظة · التحليل · التأمل في الوسط', defaultRotation: 90 },
  { pageNumber: 18, printedLabel: 'ص 18', imagePath: '/assets/aistudio/IMG-20270101-WA0122_435ae0ed.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: خطوات الإجراء والملاحظة والتحليل', questionRange: 'شرح ص 18', summaryNote: 'تفاصيل التنفيذ والملاحظة والتنمية المهنية وعملية التحليل الاستقرائية', defaultRotation: 90 },
];

export const AR_QUANT_VS_QUAL: Array<{ criterion: string; quant: string; qual: string }> = [
  { criterion: 'الهدف', quant: 'الكشف عن القوانين التي تحكم السلوك والتنبؤ بما يمكن أن يحدث مستقبلاً.', qual: 'فهم السلوك الاجتماعي والإنساني من منظور داخلي دون المطالبة بالتنبؤ.' },
  { criterion: 'التركيز', quant: 'يهتم بالتفاصيل الدقيقة (جزئي).', qual: 'كلي ينظر إلى الصورة الأكبر بأكملها ويبدأ بفهم الكل.' },
  { criterion: 'الظروف والبيئة', quant: 'مقيدة وتتم تحت بيئة محكمة ومضبوطة (مصطنعة).', qual: 'بيئة طبيعية (الفصل والمدرسة) وليست مصطنعة.' },
  { criterion: 'البيانات والتحليل', quant: 'موضوعية ومستقلة عن تحيز الباحث، وتُحلَّل في نهاية الجمع.', qual: 'ذاتية وتتأثر بتحيزات الباحث، وتُحلَّل بصورة مستمرة متزامنة مع الجمع.' },
];

export const AR_PARTICIPATORY_TYPES: Array<{
  typeAr: string;
  typeEn: string;
  goals: string;
  facilitatorRole: string;
  relationship: string;
}> = [
  {
    typeAr: '1. التقني (الفني)',
    typeEn: 'Technical',
    goals: 'الوصول بالممارسة التربوية للمعلم لمستوى الكفاءة وتحقيق التنمية المهنية الفعالة.',
    facilitatorRole: 'خبير خارجي',
    relationship: 'تعاون بالاعتماد على الميسر',
  },
  {
    typeAr: '2. العملي',
    typeEn: 'Practical',
    goals: 'تحقيق الكفاءة + تنمية وعي وفهم المشاركين للتحولات والتغيرات من حولهم.',
    facilitatorRole: 'محاور سقراطي يشجع المشاركة والتأمل الذاتي',
    relationship: 'متعاونون',
  },
  {
    typeAr: '3. المتحرر',
    typeEn: 'Emancipatory',
    goals: 'أهداف التقني والعملي + تحرير المشاركين من سيطرة الفلسفة الوضعية وتسلط الأنظمة البيروقراطية.',
    facilitatorRole: 'وسيط مشارك في المسؤولية',
    relationship: 'مشاركون',
  },
];

export const AR_INVOLVEMENT_LEVELS: Array<{
  level: string;
  problemChoice: string;
  researchBuild: string;
  usingResults: string;
}> = [
  {
    level: 'المستوى الأول',
    problemChoice: 'لا يتدخل المعلم؛ الباحث الخارجي يختار المشكلة.',
    researchBuild: 'مساعد في جمع البيانات دون معرفة كيف تُستخدم.',
    usingResults: 'لا يدرك النتائج لأنه لم يشترك في عملية البحث.',
  },
  {
    level: 'المستوى الثاني',
    problemChoice: 'يتدخل بصورة محدودة، وللباحث الأول الكلمة الأخيرة.',
    researchBuild: 'يعرض مقترحاته (مساعد/باحث مبتدئ) والقرار للباحث الأول.',
    usingResults: 'نادراً ما يدرك النتائج.',
  },
  {
    level: 'المستوى الثالث',
    problemChoice: 'يختار المشكلة منفرداً أو بالتساوي مع الباحث الخارجي.',
    researchBuild: 'يصمم الدراسة بنفسه أو كشريك مساوٍ للباحث الخارجي.',
    usingResults: 'يفهم النتائج ويدركها ويستخدمها في تحسين التدريس.',
  },
];

export const AR_PARTICIPATORY_VS_TRADITIONAL: Array<{
  aspect: string;
  participatory: string;
  traditional: string;
}> = [
  { aspect: 'الطبيعة والحجم', participatory: 'مختصر، واقعي، عملي (إمبريقي)، مرن ومخفف الشروط', traditional: 'مطنب (مسهب)، تجريدي، دقيق وصارم في شروط المنهج العلمي' },
  { aspect: 'المشكلة والعينة', participatory: 'مشكلات يومية مباشرة + عينة صغيرة من الطلاب محل المشكلة', traditional: 'مشكلات أكثر عمومية من النظريات السابقة + عينة كبيرة ممثلة عشوائياً' },
  { aspect: 'من يقوم به والمكان', participatory: 'المعلمون داخل حجرة الدراسة (ديمقراطي وتشاركي)', traditional: 'خبراء من خارج المدرسة (بيروقراطي وسلطوي)' },
  { aspect: 'الذاتية والموضوعية', participatory: 'تتدخل ذاتية الباحث (وسط بين الذاتية والموضوعية)', traditional: 'لا تتدخل ذاتية الباحث (موضوعي إلى حد كبير)' },
  { aspect: 'العوامل الدخيلة', participatory: 'لا يمكن عزلها عن بيئة البحث الطبيعية', traditional: 'يمكن عزلها وضبطها داخل بيئة محكمة' },
  { aspect: 'تعميم النتائج', participatory: 'غير قابلة للتعميم (تُطبّق في موقف واحد محدد)', traditional: 'قابلة للتعميم على مواقف أخرى مشابهة' },
  { aspect: 'التدريب والحلول', participatory: 'تدريب ذاتي واستشاري · حلول مباشرة وفورية', traditional: 'تدريب مكثف · إسهام غير مباشر في حل المشكلات' },
];

export const AR_CYCLE_STEPS: Array<{ num: string; title: string; points: string[] }> = [
  {
    num: '01',
    title: 'التخطيط',
    points: [
      'يبدأ بفكرة عامة تشجع المعلمين على تحديد المشكلات الصفية.',
      'مصادرها: الانزعاج من مشكلة، المقابلات، دراسة المهام المعاصرة، ملاحظة الذات والأقران، والسيمنارات.',
      'يبني اتجاهات إيجابية ويخلّص الباحثين من إحباط العمل الروتيني.',
    ],
  },
  {
    num: '02',
    title: 'الإجراء (التنفيذ)',
    points: [
      'أداء وتنفيذ الخطط الصفية المقترحة باستخدام الأدوات المتاحة.',
      'يتضمن مفاوضات ومناقشات ومقترحات لبدائل وحلول متعددة.',
      'توثيق الممارسات في سجلات الأداء وتقارير الزميل أو التقرير الذاتي.',
    ],
  },
  {
    num: '03',
    title: 'الملاحظة',
    points: [
      'أهم خطوة في التنمية المهنية للمعلم وتُعبّر عن نقد الممارسات التعليمية.',
      'تستهدف ممارسة التأمل النقدي وتزويد المعلم بتغذية راجعة مفيدة.',
      'أهم أدواتها: المذكرات اليومية والسجلات القصصية.',
    ],
  },
  {
    num: '04',
    title: 'التحليل',
    points: [
      'عملية استقرائية تقوم على تجميع الجزئيات للوصول إلى العموميات.',
      'عملية مرحلية تبدأ قبل انتهاء جمع البيانات وقد تستدعي تعديل الأدوات.',
      'تهدف للوصول إلى الأسباب الحقيقية وراء المشكلة.',
    ],
  },
];

export const AR_EXAM_TRAPS: Array<{ badge: string; statement: string; answer: string; note: string }> = [
  { badge: 'فخ ص 4 (س 74–76)', statement: 'الإطار الفكري والفلسفة التي ينطلق منها الباحث = «منهج» أم «منهجية»؟', answer: 'منهجية ✓ | الإجراءات والخطوات المنبثقة عنها = منهج', note: 'يتكرر كثيرًا في صح وغلط.' },
  { badge: 'فخ ص 8 (س 151–154)', statement: 'بحوث المعلمين التشاركية: «منهج بحث» أم «طريقة لعمل بحث»؟', answer: 'ليست منهج بحث — ولكنها «طريقة لعمل بحث»', note: 'راجع س 151 (✗) وس 154 (✓).' },
  { badge: 'فخ ص 8 (س 156–159)', statement: 'عدد محاور بحوث المعلمين التشاركية = 7 أم 4؟', answer: 'أربعة محاور فقط: موقفية · تعاونية · تشاركية · ذاتية التقويم', note: 'الرقم 7 خطأ تماماً.' },
  { badge: 'فخ ص 9 (س 173–186)', statement: 'دور الميسر في الأنواع الـ 3: تقني vs عملي vs متحرر', answer: 'تقني = خبير خارجي | عملي = محاور سقراطي | متحرر = وسيط مشارك', note: 'احفظ الثلاثة بترتيب الجدول.' },
  { badge: 'فخ ص 12 (س 246–249)', statement: 'المبدأ الرئيسي الذي تقع عليه بحوث المعلمين التشاركية في الوسط', answer: '«التأمل» (قبل وأثناء وبعد كل خطوة) — وليس التخطيط ولا الإجراء', note: 'العملية حلزونية وليست خطية.' },
  { badge: 'تنبيه مراجعة ص 10 (س 219)', statement: 'س 219: حل المشكلات مباشرة وفورية في البحث التقليدي (مطبوع ✓)', answer: 'تنبّه! يتعارض مع س 218 (✗) وس 220 (✓ غير مباشرة)', note: 'يُنصح بمراجعته مع أستاذ المادة.' },
];
