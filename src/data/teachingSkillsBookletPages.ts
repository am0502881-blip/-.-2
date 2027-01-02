import type { TeachingSkillsTopicKey } from './teachingSkillsQuestions';

export interface TeachingSkillsBookletPageEntry {
  pageNumber: number; // 0 = Cover, 1..8 = Booklet Pages
  printedLabel: string;
  imagePath: string;
  topicKey: TeachingSkillsTopicKey | 'cover';
  topicLabel: string;
  questionRange: string;
  summaryNote: string;
  defaultRotation: 0 | 90 | 180 | 270;
}

export const TEACHING_SKILLS_BOOKLET_META = {
  title: 'التطبيقات العملية — تدريبات مقرر المهارات الأساسية في التدريس',
  subtitle: 'طلاب الدبلوم العام في التربية — مسار 2 / 431 (الغلاف + ص 1 ← ص 8)',
  totalPhotos: 9,
  totalContentPages: 8,
  totalQuestions: 100,
};

// All 9 attached photos are stored upright on disk (defaultRotation: 0), ordered Cover -> Page 8.
export const TEACHING_SKILLS_BOOKLET_PAGES: TeachingSkillsBookletPageEntry[] = [
  {
    pageNumber: 0,
    printedLabel: 'الغلاف',
    imagePath: '/assets/aistudio/IMG-20270101-WA0096_ce5e6147.jpg',
    topicKey: 'cover',
    topicLabel: 'غلاف المذكرة الأصلي',
    questionRange: 'بيانات المقرر',
    summaryNote: 'التطبيقات العملية — تدريبات مقرر (المهارات الأساسية في التدريس) — مسار 2 / 431 — أحمد عبده',
    defaultRotation: 0,
  },
  {
    pageNumber: 1,
    printedLabel: 'ص 1',
    imagePath: '/assets/aistudio/IMG-20270101-WA0104_8e14a98d.jpg',
    topicKey: 'microteaching',
    topicLabel: 'التدريس المصغر والتعليم والتعلم',
    questionRange: 'س 1–9',
    summaryNote: 'فكرة التدريس المصغر وتحليل المهارات المركبة إلى بسيطة + تعريف التعليم والتعلم',
    defaultRotation: 0,
  },
  {
    pageNumber: 2,
    printedLabel: 'ص 2',
    imagePath: '/assets/aistudio/IMG-20270101-WA0100_c94f26b0.jpg',
    topicKey: 'concepts',
    topicLabel: 'التعليم vs التعلم والتدريس وطريقة التدريس',
    questionRange: 'س 10–19',
    summaryNote: 'الفرق بين التعليم والتعلم والتدريس والتصميم التدريسي وطريقة التدريس (تشمل تصحيحات خط اليد)',
    defaultRotation: 0,
  },
  {
    pageNumber: 3,
    printedLabel: 'ص 3',
    imagePath: '/assets/aistudio/IMG-20270101-WA0098_68acc0ca.jpg',
    topicKey: 'methods',
    topicLabel: 'قواعد التدرج والاستراتيجية والمدخل والأسلوب',
    questionRange: 'س 20–34',
    summaryNote: 'الاقتصاد في الوقت والجهد، قواعد التدرج الـ 8، مقارنة الاستراتيجية والطريقة والمدخل والأسلوب',
    defaultRotation: 0,
  },
  {
    pageNumber: 4,
    printedLabel: 'ص 4',
    imagePath: '/assets/aistudio/IMG-20270101-WA0102_50af5120.jpg',
    topicKey: 'planning',
    topicLabel: 'سلوك التدريس والتخطيط وتحليل المحتوى',
    questionRange: 'س 35–48',
    summaryNote: 'أهمية التخطيط ومهاراته الثلاث (أولها تحليل المحتوى) + تصحيح خط اليد في س 42',
    defaultRotation: 0,
  },
  {
    pageNumber: 5,
    printedLabel: 'ص 5',
    imagePath: '/assets/aistudio/IMG-20270101-WA0097_6bd742a1.jpg',
    topicKey: 'knowledge',
    topicLabel: 'البناء المعرفي والاتجاه والميل والقيمة والعقيدة',
    questionRange: 'س 49–63',
    summaryNote: 'الحقائق والمفاهيم والتعميمات والمبادئ والقوانين والنظريات + الاتجاه والميل والقيمة والعقيدة',
    defaultRotation: 0,
  },
  {
    pageNumber: 6,
    printedLabel: 'ص 6',
    imagePath: '/assets/aistudio/IMG-20270101-WA0099_3b4127a1.jpg',
    topicKey: 'objectives',
    topicLabel: 'الوسائل والأنشطة ومستويات التخطيط والأهداف',
    questionRange: 'س 64–78',
    summaryNote: 'الوسائل vs الأنشطة، مستويات التخطيط الـ 4 وشروطه، الغايات Aims والمرامي Goals',
    defaultRotation: 0,
  },
  {
    pageNumber: 7,
    printedLabel: 'ص 7',
    imagePath: '/assets/aistudio/IMG-20270101-WA0101_85ef94ec.jpg',
    topicKey: 'objectives',
    topicLabel: 'الأهداف السلوكية ومستويات بلوم المعرفي',
    questionRange: 'س 79–90',
    summaryNote: 'شروط الهدف السلوكي الـ 3، مستويات المجال المعرفي الـ 6، وتطبيقات على التذكر والفهم والتطبيق والتحليل',
    defaultRotation: 0,
  },
  {
    pageNumber: 8,
    printedLabel: 'ص 8',
    imagePath: '/assets/aistudio/IMG-20270101-WA0103_ac5fa23c.jpg',
    topicKey: 'objectives',
    topicLabel: 'تطبيقات الأهداف وبلوم مقابل سمبسون',
    questionRange: 'س 91–100',
    summaryNote: 'تصويب س 91 (يصمم = تركيب ✓)، أخطاء صياغة الهدف السلوكي، والفرق بين بلوم وسمبسون',
    defaultRotation: 0,
  },
];

export const BTS_CONCEPT_CARDS: Array<{
  termAr: string;
  termEn: string;
  keyword: string;
  definition: string;
  ref: string;
}> = [
  {
    termAr: 'التدريس المصغر',
    termEn: 'Microteaching',
    keyword: 'تحليل المركب ← بسيط',
    definition: 'تقسيم المواقف التعليمية لمواقف تدريبية مصغّرة داخل مجموعات صغيرة؛ يهدف لصياغة الأهداف والتخطيط.',
    ref: 'ص 1 (س 1–6)',
  },
  {
    termAr: 'التعليم',
    termEn: 'Instruction',
    keyword: 'عملية خارجية مقصودة',
    definition: 'تشكيل بيئة المتعلم من قِبل جهة (مؤسسة/فريق/فرد) لتمكينه من سلوك محدد لإحداث التعلم.',
    ref: 'ص 1–2 (س 7، 10، 11)',
  },
  {
    termAr: 'التعلم',
    termEn: 'Learning',
    keyword: 'عملية داخلية افتراضية',
    definition: 'تحدث داخل الفرد ولا نراها مباشرة، بل نستدل عليها من نتائجها والسلوك الصادر عنه.',
    ref: 'ص 1 (س 8–9)',
  },
  {
    termAr: 'التصميم التدريسي',
    termEn: 'Teaching Design',
    keyword: 'وضع خطط / خطة',
    definition: 'وضع خطة لاستخدام عناصر بيئة المتعلم وعلاقاتها لدفعه إلى الإيجاب في مواقف محددة.',
    ref: 'ص 2 (س 14)',
  },
  {
    termAr: 'التدريس',
    termEn: 'Teaching',
    keyword: 'تنظيم فعلي لبيئة المتعلم',
    definition: 'استخدام بيئة المتعلم وإحداث تغير مقصود فيها لاستحثاثه على أداء سلوك معين لتحقيق أهداف محددة.',
    ref: 'ص 2 (س 12، 15)',
  },
];

export const BTS_METHODS_MATRIX: Array<{
  concept: string;
  en: string;
  coreCue: string;
  scope: string;
}> = [
  { concept: 'مدخل التدريس', en: 'Teaching Approach', coreCue: 'الفكرة الفلسفية والمسلمات', scope: 'مستوحى من طبيعة المادة وعمليتي التعليم والتعلم (س 32)' },
  { concept: 'استراتيجية التدريس', en: 'Teaching Strategy', coreCue: 'الخطة العامة الشاملة', scope: 'تشمل الأهداف + المحتوى + الطرق + الوسائل + التقويم (س 30، 31)' },
  { concept: 'طريقة التدريس', en: 'Teaching Method', coreCue: 'إجراءات وخطوات متتابعة', scope: 'تحركات وأفعال يؤديها المعلم أثناء الموقف لتيسير التعلم (س 16، 17، 33)' },
  { concept: 'أسلوب التدريس', en: 'Teaching Technique', coreCue: 'تقنية ولمسة المعلم الفنية', scope: 'الطابع الشخصي في معالجة تفاصيل الدرس (س 34)' },
];

export const BTS_PROGRESSION_RULES: Array<{ fromTo: string; verdict: 'صح ✓' | 'خطأ ✗'; note: string }> = [
  { fromTo: 'المعلوم ← المجهول', verdict: 'صح ✓', note: 'عكسها «المجهول ← المعلوم» خطأ (س 22)' },
  { fromTo: 'البسيط السهل ← المركب الصعب', verdict: 'صح ✓', note: 'عكسها خطأ (س 23، س 27)' },
  { fromTo: 'المحسوس ← المجرد', verdict: 'صح ✓', note: 'عكسها «المجرد ← المحسوس» خطأ (س 24)' },
  { fromTo: 'الكل ← الأجزاء', verdict: 'صح ✓', note: 'عكسها «الأجزاء ← الكل» خطأ (س 26، س 29)' },
  { fromTo: 'الخاص ← العام', verdict: 'صح ✓', note: 'من قواعد الاستقراء الصحيحة (س 25)' },
  { fromTo: 'العام ← الخاص', verdict: 'صح ✓', note: 'من قواعد الاستنباط الصحيحة (س 28)' },
];

export const BTS_KNOWLEDGE_LADDER: Array<{ level: string; cue: string; ref: string }> = [
  { level: '1. الحقائق', cue: 'القاعدة الأساسية للمعرفة — أشياء قابلة للإثبات والملاحظة', ref: 'س 49، 50' },
  { level: '2. المفاهيم', cue: 'مجموعة أشياء أو أحداث تجمعها خصائص أو صفات مشتركة', ref: 'س 51، 52' },
  { level: '3. التعميمات', cue: 'عبارات تربط بين مفهومين أو أكثر (تشمل المبادئ والقوانين والنظريات)', ref: 'س 53' },
  { level: '4. المبادئ', cue: 'عبارات توضح علاقة متكررة في أكثر من موقف', ref: 'س 54، 55' },
  { level: '5. القوانين', cue: 'صياغة كمية لظاهرة معينة (مثل الانعكاس والجاذبية)', ref: 'س 56' },
  { level: '6. النظريات', cue: 'مجموعة فروض ثبتت صحتها وتمثل قمة البناء المعرفي', ref: 'س 57' },
];

export const BTS_AFFECTIVE_LADDER: Array<{ level: string; cue: string; ref: string }> = [
  { level: 'الميل', cue: 'تعبير وجداني عن الحب أو الكره', ref: 'س 59، 60' },
  { level: 'الاتجاه', cue: 'مجموع استجابات الفرد بالرفض أو القبول إزاء موضوع معين', ref: 'س 58، 59' },
  { level: 'القيمة', cue: 'محصلة مجموع الاتجاهات المتكونة بالقبول أو الرفض', ref: 'س 61، 62' },
  { level: 'العقيدة', cue: 'مجموعة من القيم المترابطة والمتكاملة مثل العبادات', ref: 'س 63' },
];

export const BTS_OBJECTIVE_LEVELS: Array<{ name: string; en: string; desc: string; ref: string }> = [
  { name: 'الغايات', en: 'Aims', desc: 'عبارات عامة مفتوحة مستقبلية؛ لا يمكن ملاحظتها أو قياسها كميًا بشكل مباشر.', ref: 'س 74–76' },
  { name: 'المرامي', en: 'Goals', desc: 'أهداف تعليمية عامة أقل تجريدًا وأكثر ارتباطًا بمنهاج أو برنامج في مرحلة دراسية.', ref: 'س 77–78' },
  { name: 'الأهداف السلوكية', en: 'Behavioral Objectives', desc: 'تصف سلوك المتعلم بشكل قابل للملاحظة والقياس في حصة (أداء + شروط + محك).', ref: 'س 79–82' },
];

export const BTS_BLOOM_LEVELS: Array<{
  rank: number;
  name: string;
  exampleVerb: string;
  bookletExample: string;
}> = [
  { rank: 1, name: 'التذكر (المعرفة)', exampleVerb: 'يُعرِّف / يستدعي', bookletExample: 'أن يُعرّف الطالب التفاعل الكيميائي بدقة (س 85)' },
  { rank: 2, name: 'الفهم (الاستيعاب)', exampleVerb: 'يوضح / يعيد صياغة', bookletExample: 'أن يوضح الطالب أسباب قيام ثورة 1952 (س 86–87)' },
  { rank: 3, name: 'التطبيق', exampleVerb: 'يحل مسائل', bookletExample: 'أن يحل الطالب 5 مسائل حسابية على القسمة (س 88–89)' },
  { rank: 4, name: 'التحليل', exampleVerb: 'يقارن في جدول', bookletExample: 'أن يقارن الطالب بين الفلزات واللافلزات (س 90)' },
  { rank: 5, name: 'التركيب', exampleVerb: 'يصمم', bookletExample: 'أن يصمم الطالب جزيء DNA من خامات البيئة (س 91–92)' },
  { rank: 6, name: 'التقويم', exampleVerb: 'يحكم / ينقد', bookletExample: 'قمة مستويات المجال المعرفي عند بلوم (س 83–84)' },
];

export const BTS_KEY_TRAPS: Array<{
  badge: string;
  statement: string;
  answer: string;
  note: string;
}> = [
  {
    badge: 'تصحيح خط اليد ص 8 (س 91)',
    statement: '«أن يصمم الطالب جزيء الـ DNA من خامات البيئة» ← مستوى التركيب',
    answer: 'صح ✓ (المذكرة كاتبة بخط اليد: الإجابة صحيحة)',
    note: 'مستوى التقويم في س 92 هو الخطأ.',
  },
  {
    badge: 'تصحيح خط اليد ص 8 (س 100)',
    statement: '«صنف العالم سمبسون المجال المعرفي في ستة مستويات»',
    answer: 'خطأ ✗ — بلوم = المعرفي | سمبسون = المجال النفس حركي',
    note: 'أهم فخ في آخر صفحة بالمذكرة!',
  },
  {
    badge: 'فخ صياغة الهدف ص 8 (س 95)',
    statement: '«أن يرسم الطالب الجهاز التنفسي، ويحدد وظائفه» (وصف سلوك المعلم؟)',
    answer: 'خطأ ✗ — الفاعل طالب، لكن الخطأ هو جمع فعلين/ناتجي تعلم في هدف واحد',
    note: 'انتبه جيدًا لصياغة السؤال.',
  },
  {
    badge: 'فخ المستويات vs المجالات (س 73)',
    statement: '«مستويات الأهداف: المعرفية والمهارية والوجدانية»',
    answer: 'خطأ ✗ — هذه «مجالات» وليست «مستويات»',
    note: 'المستويات الثلاثة: الغايات · المرامي · الأهداف السلوكية.',
  },
  {
    badge: 'فخ عدد المستويات (س 68، س 84)',
    statement: 'مستويات التخطيط = 3 أم 4؟ | مستويات المجال المعرفي = 5 أم 6؟',
    answer: 'التخطيط = 4 (ينقص «الشهرية») | المعرفي = 6 (ينقص «التطبيق»)',
    note: 'أرقام ثابتة ومكررة في البابل شيت.',
  },
  {
    badge: 'تنبيه مراجعة ص 2 وص 4',
    statement: 'س 13 (تستلزم عملية التعلم جهة...) وس 37 (التخطيط تصور نظري...)',
    answer: 'مثبّتان ✓ حسب الورقة — يُنصح بالتأكد منهما مع أستاذ المادة',
    note: 'لأنهما يتقاطعان لفظيًا مع س 10 (التعليم) وس 36 (تصور إجرائي).',
  },
];
