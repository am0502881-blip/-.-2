import type { InclusiveDesignTopicKey } from './inclusiveDesignQuestions';

export interface InclusiveDesignBookletPageEntry {
  pageNumber: number; // 0 = Cover, 1 = Mini Quiz, 2..5 = Theory Summary, 6..11 = T/F Bank, 12..20 = MCQ Bank
  printedLabel: string;
  imagePath: string;
  section: 'cover' | 'training' | 'summary' | 'tf' | 'mcq';
  topicKey: InclusiveDesignTopicKey | 'cover' | 'summary';
  topicLabel: string;
  questionRange: string;
  summaryNote: string;
  defaultRotation: 0 | 90 | 180 | 270;
}

export const INCLUSIVE_DESIGN_BOOKLET_META = {
  title: 'دليل الطالب في مادة (تصميم التعليم الشامل)',
  subtitle: 'طلاب الدبلوم العام في التربية — الفصل الدراسي الأول (مسار 2 / 431)',
  author: 'مكتبة بايونيرز — Mr. Ahmed Maher Hassan',
  totalPhotos: 21,
  totalSummaryPages: 4,
  totalTfQuestions: 150,
  totalMcqQuestions: 80,
  totalTrainingQuestions: 9,
  totalQuestions: 239,
};

// All 21 attached photos verified visually — every image is upright (defaultRotation: 0)
export const INCLUSIVE_DESIGN_BOOKLET_PAGES: InclusiveDesignBookletPageEntry[] = [
  { pageNumber: 0, printedLabel: 'الغلاف', imagePath: '/assets/aistudio/IMG-20270101-WA0124_56ad3479.jpg', section: 'cover', topicKey: 'cover', topicLabel: 'غلاف المذكرة الأصلي', questionRange: 'بيانات المادة', summaryNote: 'دليل الطالب في مادة (تصميم التعليم الشامل) — مسار 2 / 431 — أحمد عبده', defaultRotation: 0 },
  { pageNumber: 1, printedLabel: 'ص 1', imagePath: '/assets/aistudio/IMG-20270101-WA0125_61b02c7e.jpg', section: 'training', topicKey: 'basics_learning', topicLabel: 'تدريب سريع: صح وخطأ واختر', questionRange: '5 ص/خ + 4 اختر', summaryNote: 'نموذج تدريبي مختصر شامل لمفاهيم التشكيل والممارسة والتمييز والمنحنيات', defaultRotation: 0 },
  { pageNumber: 2, printedLabel: 'ص 2', imagePath: '/assets/aistudio/IMG-20270101-WA0144_3aecd267.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: التعلم والتعليم والدافعية والنضج والممارسة', questionRange: 'شرح نظري', summaryNote: 'التعلم vs التعليم، منحنى التعلم، الدوافع الأولية والثانوية، النضج، وأنواع الممارسة الأربعة', defaultRotation: 0 },
  { pageNumber: 3, printedLabel: 'ص 3', imagePath: '/assets/aistudio/IMG-20270101-WA0136_83604882.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: الاسترجاع والنظرية وقوانين ثورنديك', questionRange: 'شرح نظري', summaryNote: 'الاسترجاع والاستدعاء والاستكمال + النظرية + قوانين التكرار والأثر والاستعداد + شروط الاقتران', defaultRotation: 0 },
  { pageNumber: 4, printedLabel: 'ص 4', imagePath: '/assets/aistudio/IMG-20270101-WA0126_008192a6.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: الاشتراط الكلاسيكي والإجرائي والاستبصار', questionRange: 'شرح نظري', summaryNote: 'بافلوف (الإيجابي/السلبي/الاكتساب/التعزيز/الإنطفاء/التعميم/التمييز) + سكنر + الجشطالت', defaultRotation: 0 },
  { pageNumber: 5, printedLabel: 'ص 5', imagePath: '/assets/aistudio/IMG-20270101-WA0132_35ae41f5.jpg', section: 'summary', topicKey: 'summary', topicLabel: 'ملخص: قوانين الجشطالت والتعلم المجالي والبيئة', questionRange: 'شرح نظري', summaryNote: 'التقارب والإغلاق والاستمرار الجيد + البنية المعرفية والدافعية والاتجاهات + البيئة النفسية والموضوعية', defaultRotation: 0 },
  { pageNumber: 6, printedLabel: 'ص 6', imagePath: '/assets/aistudio/IMG-20270101-WA0140_dbc7c70a.jpg', section: 'tf', topicKey: 'basics_learning', topicLabel: 'صح وخطأ: مفهوم التعلم والنضج والدوافع', questionRange: 'س 1–27', summaryNote: 'أساسيات التعلم، الفرق بين النضج والتعلم، الحافز والباعث، والنظريات الارتباطية والمعرفية', defaultRotation: 0 },
  { pageNumber: 7, printedLabel: 'ص 7', imagePath: '/assets/aistudio/IMG-20270101-WA0128_b5013d6d.jpg', section: 'tf', topicKey: 'motivation_practice', topicLabel: 'صح وخطأ: النظريات والمنحنيات والممارسة', questionRange: 'س 28–57', summaryNote: 'ثورنديك وكوهلر وماسلو والممارسة المركزة وتمثيل منحنى التعلم بيانياً', defaultRotation: 0 },
  { pageNumber: 8, printedLabel: 'ص 8', imagePath: '/assets/aistudio/IMG-20270101-WA0130_58170a8f.jpg', section: 'tf', topicKey: 'classical_conditioning', topicLabel: 'صح وخطأ: بافلوف والمنحنيات والدوافع', questionRange: 'س 58–86', summaryNote: 'المثيرات الشرطية، الاكتساب، الاستدعاء الاستجابي، نصف ثانية، والممارسة الموزعة', defaultRotation: 0 },
  { pageNumber: 9, printedLabel: 'ص 9', imagePath: '/assets/aistudio/IMG-20270101-WA0134_235935de.jpg', section: 'tf', topicKey: 'classical_conditioning', topicLabel: 'صح وخطأ: ثورنديك وبافلوف والسلوكية vs المعرفية', questionRange: 'س 87–111', summaryNote: 'قوانين ثورنديك وبافلوف، منحنى التعلم، السلوكية vs المعرفية، وعلاج مخاوف الأطفال', defaultRotation: 0 },
  { pageNumber: 10, printedLabel: 'ص 10', imagePath: '/assets/aistudio/IMG-20270101-WA0138_8317457b.jpg', section: 'tf', topicKey: 'operant_conditioning', topicLabel: 'صح وخطأ: تطبيقات بافلوف وثورنديك والإنطفاء', questionRange: 'س 112–130', summaryNote: 'القيم والميول، الفرق بين توقيت التعزيز في الكلاسيكي والإجرائي، وتطبيقات الممارسة الموزعة', defaultRotation: 0 },
  { pageNumber: 11, printedLabel: 'ص 11', imagePath: '/assets/aistudio/IMG-20270101-WA0142_edb71259.jpg', section: 'tf', topicKey: 'gestalt_field', topicLabel: 'صح وخطأ: الجشطالت والتعلم المجالي والبيئة', questionRange: 'س 131–150', summaryNote: 'نقد السلوكية، منحنى العكسي، إدراك العلاقات الكلية، البنية المعرفية، والبيئة النفسية vs الموضوعية', defaultRotation: 0 },
  { pageNumber: 12, printedLabel: 'ص 12', imagePath: '/assets/aistudio/IMG-20270101-WA0127_f7ab82e3.jpg', section: 'mcq', topicKey: 'basics_learning', topicLabel: 'اختر من متعدد: علم النفس ومفهوم التعلم', questionRange: 'س 1–9', summaryNote: 'أهداف علم النفس، مفاهيم التعلم، قياس الأداء، ومنحنى النجاح', defaultRotation: 0 },
  { pageNumber: 13, printedLabel: 'ص 13', imagePath: '/assets/aistudio/IMG-20270101-WA0129_4c32e089.jpg', section: 'mcq', topicKey: 'motivation_practice', topicLabel: 'اختر من متعدد: المنحنيات وهرم ماسلو والدافعية', questionRange: 'س 10–19', summaryNote: 'المنحنى العكسي والطردي والسلبي، هرم ماسلو، الحافز والباعث والدافعية', defaultRotation: 0 },
  { pageNumber: 14, printedLabel: 'ص 14', imagePath: '/assets/aistudio/IMG-20270101-WA0131_b0a09451.jpg', section: 'mcq', topicKey: 'motivation_practice', topicLabel: 'اختر من متعدد: النضج والممارسة والاختبارات الإسقاطية', questionRange: 'س 20–28', summaryNote: 'النضج، الممارسة الموزعة والمركزة، تصنيف الدوافع، واختبار التات', defaultRotation: 0 },
  { pageNumber: 15, printedLabel: 'ص 15', imagePath: '/assets/aistudio/IMG-20270101-WA0133_d13c3b08.jpg', section: 'mcq', topicKey: 'classical_conditioning', topicLabel: 'اختر من متعدد: قوانين ثورنديك والاشتراط الإيجابي والسلبي', questionRange: 'س 29–37', summaryNote: 'الاستعداد، الإسقاط، الجشطالت، الشرطي الإيجابي والسلبي، المران والأثر', defaultRotation: 0 },
  { pageNumber: 16, printedLabel: 'ص 16', imagePath: '/assets/aistudio/IMG-20270101-WA0135_7678827d.jpg', section: 'mcq', topicKey: 'classical_conditioning', topicLabel: 'اختر من متعدد: التعميم والإنطفاء والتعزيز والتمييز', questionRange: 'س 38–45', summaryNote: 'قوانين بافلوف، مقارنة السلوكية vs المعرفية، والتدرج من السهل للصعب', defaultRotation: 0 },
  { pageNumber: 17, printedLabel: 'ص 17', imagePath: '/assets/aistudio/IMG-20270101-WA0137_4c4079dd.jpg', section: 'mcq', topicKey: 'classical_conditioning', topicLabel: 'اختر من متعدد: التطبيقات التربوية والمثير المحايد', questionRange: 'س 46–54', summaryNote: 'تطبيقات الشرطي الكلاسيكي والمحاولة والخطأ وترتيب عمليات الاشتراط الكلاسيكي', defaultRotation: 0 },
  { pageNumber: 18, printedLabel: 'ص 18', imagePath: '/assets/aistudio/IMG-20270101-WA0139_143d771f.jpg', section: 'mcq', topicKey: 'operant_conditioning', topicLabel: 'اختر من متعدد: مراحل الاسترجاع والاشتراط الإجرائي', questionRange: 'س 55–62', summaryNote: 'بافلوف، الاسترجاع، الإجرائي، الاكتساب، التعلم التجنبي، والمنحنى السلبي', defaultRotation: 0 },
  { pageNumber: 19, printedLabel: 'ص 19', imagePath: '/assets/aistudio/IMG-20270101-WA0141_f066bf13.jpg', section: 'mcq', topicKey: 'operant_conditioning', topicLabel: 'اختر من متعدد: جداول التعزيز والتعاقد السلوكي', questionRange: 'س 63–71', summaryNote: 'الدافعية الداخلية، النسبة الثابتة، الفترة الزمنية الثابتة، التعاقد السلوكي، وقانون التنظيم', defaultRotation: 0 },
  { pageNumber: 20, printedLabel: 'ص 20', imagePath: '/assets/aistudio/IMG-20270101-WA0143_205fd47b.jpg', section: 'mcq', topicKey: 'gestalt_field', topicLabel: 'اختر من متعدد: الجشطالت والتعلم المجالي والاستبصار', questionRange: 'س 72–80', summaryNote: 'الاستمرار، التمايز، عدم التوازن، التغير القسري، البيئة الموضوعية، والمجالي والاستبصاري', defaultRotation: 0 },
];

export const IID_CORE_CONCEPTS: Array<{ title: string; badge: string; desc: string }> = [
  { title: 'التعلّم (Learning)', badge: 'شبه دائم', desc: 'تعديل وتغير شبه دائم في سلوك الفرد نحو الأفضل نتيجة الخبرة والممارسة (وليس مؤقتاً كالتعب أو العقاقير).' },
  { title: 'التعليم (Teaching)', badge: 'إجراءات', desc: 'مجموعة الإجراءات التي يُقصد بها تسهيل حدوث التعلم داخل بيئة التعليم المدرسي أو التدريبي.' },
  { title: 'النضج (Maturation)', badge: 'فسيولوجي/وراثي', desc: 'اكتمال النمو بطرق لاإرادية تشمل مظهراً خارجياً (الوزن والطول) وداخلياً (الجهاز العصبي) ويتأثر أكثر بالوراثة.' },
  { title: 'منحنى التعلّم', badge: 'رسم بياني', desc: 'الممارسة على المحور الأفقي (X) × التغير في الأداء على المحور الرأسي (Y) — طردي / عكسي / نجاح / خطأ.' },
];

export const IID_PRACTICE_TYPES: Array<{ type: string; desc: string; result: string; tone: string }> = [
  { type: '1. التكرار الآلي', desc: 'تكرار العمل كما هو دون توجيه أو تعديل.', result: 'لا يؤدي إلى حدوث تعلم.', tone: 'rose' },
  { type: '2. تصويب وتعديل الأداء', desc: 'يتحسن أداء الفرد بتكرار الممارسة مع التوجيه والتصحيح.', result: 'يؤدي إلى تعلم فعّال.', tone: 'emerald' },
  { type: '3. الممارسة الموزعة', desc: 'تدريب على فترات يتخللها قسط من الراحة.', result: 'أفضل للمادة المعقدة/قليلي الخبرة.', tone: 'sky' },
  { type: '4. الممارسة المركّزة', desc: 'تدريب متصل في جلسة واحدة دون توقف.', result: 'تُستخدم عند وجود خبرة سابقة.', tone: 'amber' },
];

export const IID_MASLOW_AND_MOTIVES: Array<{ level: string; note: string }> = [
  { level: 'القمة: الحاجة للمعرفة والفهم', note: 'أعلى هرم ماسلو وفق المذكرة (س 42 ص/خ وس 15 اختر)' },
  { level: 'تحقيق الذات وتقدير الذات', note: 'دوافع ثانوية مكتسبة من البيئة وتقتصر على الإنسان' },
  { level: 'الحاجة للحب والانتماء', note: 'تتوسط بين تقدير الذات والحاجة للأمن والطمأنينة (س 13 اختر)' },
  { level: 'الحاجة للأمن والطمأنينة', note: 'من مستويات هرم ماسلو المتدرجة' },
  { level: 'القاعدة: الحاجات الفسيولوجية (الأولية)', note: 'أساس عضوي فطري يولد به الكائن الحي ويشترك فيه الإنسان والحيوان' },
];

export const IID_THEORIES_COMPARISON: Array<{
  theory: string;
  school: string;
  owner: string;
  laws: string;
  keyApps: string;
}> = [
  {
    theory: 'الاشتراط الكلاسيكي (الاقتران)',
    school: 'سلوكية (ارتباطية)',
    owner: 'بافلوف',
    laws: 'الاكتساب · التعزيز (يسبق الاستجابة) · الإنطفاء · الاسترجاع التلقائي · التعميم · التمييز',
    keyApps: 'علاج مخاوف الأطفال، تعلم القراءة بالربط، إطفاء العادات غير المرغوبة، تعلم أوجه الشبه والاختلاف',
  },
  {
    theory: 'المحاولة والخطأ (الجزئي)',
    school: 'سلوكية (ارتباطية)',
    owner: 'ثورنديك',
    laws: 'التكرار/المران (الاستعمال والإهمال) · الأثر · الاستعداد (الأساس الفسيولوجي للأثر)',
    keyApps: 'التدرج من السهل للصعب، استخدام التكرار، الثواب والعقاب، تعلم المهارات الحركية واليدوية',
  },
  {
    theory: 'الاشتراط الإجرائي',
    school: 'سلوكية',
    owner: 'سكنر',
    laws: 'التعزيز (يلي الاستجابة) · التجنبي · الهروب · جداول التعزيز (نسبة ثابتة / فترة ثابتة)',
    keyApps: 'أسلوب التشكيل لتعلم السلوك المركب، التعاقد السلوكي، علاج عيوب الكلام والمشكلات السلوكية',
  },
  {
    theory: 'الجشطالت (الاستبصار)',
    school: 'معرفية (كلية)',
    owner: 'كوهلر (الجشطالت)',
    laws: 'التنظيم · التشابه · التقارب (= الحداثة) · الإغلاق · الاستمرار الجيد',
    keyApps: 'إدراك العلاقات الكلية، حل المشكلة فجأة بعد التأمل، استجابة أكثر قابلية للتعميم وأقل للنسيان',
  },
  {
    theory: 'نظرية المجال',
    school: 'معرفية (امتداد للجشطالت)',
    owner: 'التعلم المجالي',
    laws: 'البنية المعرفية (التمايز/التعميم/إعادة بناء الحيز) · الدافعية (عدم التوازن/الثواب والعقاب/الإحلال) · الاتجاهات والقيم (الإدراك الانتقائي/الخبرة/التغير القسري/الذاتي)',
    keyApps: 'التمييز بين البيئة النفسية (تثير الاهتمام والتفاعل) والبيئة الموضوعية (لا يتفاعل معها الفرد)',
  },
];

export const IID_EXAM_TRAPS: Array<{ badge: string; title: string; answer: string; note: string }> = [
  { badge: 'فخ الحافز vs الباعث', title: 'العلاقة بين الحافز (الداخلي) والباعث (الخارجي)', answer: 'علاقة عكسية ✓ (ليست طردية ✗)', note: 'كلما زادت حدة الحافز قلّت حدة الباعث والعكس صحيح.' },
  { badge: 'فخ توقيت التعزيز', title: 'متى يأتي التعزيز في الكلاسيكي vs الإجرائي؟', answer: 'الكلاسيكي: يسبق الاستجابة · الإجرائي: يلي الاستجابة', note: 'أفضل زمن بين المثير الشرطي والطبيعي = نصف ثانية (ص 8 س 79).' },
  { badge: 'فخ التعميم vs التمييز', title: 'الاستجابة لمثير واحد دون آخر مشابه له', answer: 'قانون التمييز ✓ (وليس التعميم ✗)', note: 'التعميم = الاستجابة لكل المثيرات المتشابهة بنفس الطريقة.' },
  { badge: 'فخ منحنيات التعلم', title: 'الطردي vs العكسي vs النجاح vs الخطأ', answer: 'زيادة معلومات = طردي · نقص زمن/أخطاء = عكسي · استجابة صحيحة = نجاح', note: 'التمثيل البياني: الممارسة أفقي (X) والأداء رأسي (Y).' },
  { badge: 'فخ محاور التعلم المجالي', title: 'التمايز/التعميم vs عدم التوازن vs التغير القسري', answer: 'بنية معرفية = تمايز/تعميم · دافعية = عدم توازن · اتجاهات وقيم = إدراك انتقائي/تغير قسري/ذاتي', note: 'أهم أسئلة صفحة 20 (س 73–76).' },
  { badge: 'فخ البيئة النفسية vs الموضوعية', title: 'البيئة التي لا ينتبه لها الفرد ولا يتفاعل معها', answer: 'البيئة الموضوعية ✓ · التي يتفاعل معها = البيئة النفسية', note: 'تكررت في ص 11 (س 149–150) وص 20 (س 77).' },
];
