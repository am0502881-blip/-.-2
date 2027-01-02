import type { LearningTechTopicKey } from './learningTechAppsQuestions';

export type BookletSectionId = 'rev2026' | 'rev2025' | 'extra';

export interface BookletSectionMeta {
  id: BookletSectionId;
  title: string;
  shortTitle: string;
  subtitle: string;
  pageFrom: number;
  pageTo: number;
  pageCount: number;
  accentHex: string;
  highlights: string[];
}

export interface BookletPageEntry {
  pageNumber: number;
  printedLabel: string;
  imagePath: string;
  sectionId: BookletSectionId;
  topicKey: LearningTechTopicKey | 'mixed';
  topicLabel: string;
  questionRange: string;
  questionTypeLabel: 'صح وخطأ' | 'اختيار من متعدد' | 'صح وخطأ + اختر';
  summaryNote: string;
  defaultRotation: 0 | 90 | 180 | 270;
}

export interface InfographicMetricItem {
  value: string;
  label: string;
  detail: string;
  refPage: number;
}

export interface InfographicTrendItem {
  rank: number;
  titleAr: string;
  titleEn: string;
  summary: string;
  refPage: number;
}

export interface InfographicComparisonRow {
  criterion: string;
  colA: string;
  colB: string;
  colC?: string;
}

export interface InfographicTrapItem {
  id: string;
  topic: LearningTechTopicKey | 'all';
  badge: string;
  statement: string;
  correctAnswer: string;
  tip: string;
  refPage: number;
}

export interface InfographicStepItem {
  letter: string;
  titleAr: string;
  titleEn: string;
  desc: string;
}

export const LEARNING_TECH_BOOKLET_PDF_PATH =
  '/assets/aistudio/_________________________a9f585fa.pdf';

export const LEARNING_TECH_BOOKLET_META = {
  title: 'المراجعة النهائية — تطبيقات تكنولوجية 2026 م',
  subtitle: 'المرجع الأساسي المصوّر والمرتّب بالكامل من الصفحة 1 حتى الصفحة 52',
  author: 'د/ أحمد عامر حسن — مكتبة بايونيرز',
  totalPages: 52,
  totalSections: 3,
};

export const BOOKLET_SECTIONS: BookletSectionMeta[] = [
  {
    id: 'rev2026',
    title: 'القسم الأول: المراجعة النهائية 2026 م',
    shortTitle: 'المراجعة 2026',
    subtitle: 'الواقع المعزز، الإنفوجرافيك، المنصات وMoodle، الذكاء الاصطناعي، الميتافيرس ومحفزات الألعاب',
    pageFrom: 1,
    pageTo: 29,
    pageCount: 29,
    accentHex: '#C89B3C',
    highlights: [
      'صح وخطأ: ص 1–18 (س 1 إلى س 330)',
      'اختر من متعدد (المجموعة 1): ص 18–24 (س 1 إلى س 53)',
      'اختر من متعدد (المجموعة 2): ص 24–29 (س 1 إلى س 40)',
    ],
  },
  {
    id: 'rev2025',
    title: 'القسم الثاني: المراجعة النهائية 2025 م',
    shortTitle: 'المراجعة 2025',
    subtitle: 'نماذج مراجعة شاملة مجمعة (اختر من متعدد + صح وخطأ) لجميع أبواب المقرر',
    pageFrom: 30,
    pageTo: 34,
    pageCount: 5,
    accentHex: '#1D4ED8',
    highlights: [
      'اختر من متعدد: ص 30–33 (س 1 إلى س 25)',
      'صح وخطأ: ص 33–34 (س 1 إلى س 30)',
    ],
  },
  {
    id: 'extra',
    title: 'القسم الثالث: جزء إضافي من خارج الكتاب',
    shortTitle: 'الجزء الإضافي',
    subtitle: 'أساسيات تكنولوجيا التعليم، الوسائل التعليمية، نموذج ADDIE، مداخل الحاسب (CAI/CMI/CBI)، Moodle والبحث',
    pageFrom: 35,
    pageTo: 52,
    pageCount: 18,
    accentHex: '#0F766E',
    highlights: [
      'صح وخطأ (3 مجموعات): ص 35–41',
      'اختر من متعدد (مجموعة 4): ص 41–46 (س 1 إلى س 47)',
      'اختر من متعدد (مجموعة 5): ص 46–52 (س 1 إلى س 63)',
    ],
  },
];

// All 52 booklet page images strictly ordered by printed page number (1 → 52).
// Every image is stored rotated -90° CCW on disk with no EXIF tag, so defaultRotation = 90 makes Arabic upright.
export const BOOKLET_PAGES: BookletPageEntry[] = [
  { pageNumber: 1, printedLabel: '-1-', imagePath: '/assets/aistudio/IMG-20261230-WA0016_675382bd.jpg', sectionId: 'rev2026', topicKey: 'ar', topicLabel: 'الواقع المعزز', questionRange: 'غلاف 2026 م + س 1–12', questionTypeLabel: 'صح وخطأ', summaryNote: 'مفهوم الواقع المعزز وأهميته وأهدافه التربوية', defaultRotation: 90 },
  { pageNumber: 2, printedLabel: '-2-', imagePath: '/assets/aistudio/IMG-20261230-WA0062_74ed881f.jpg', sectionId: 'rev2026', topicKey: 'ar', topicLabel: 'الواقع المعزز', questionRange: 'س 13–28', questionTypeLabel: 'صح وخطأ', summaryNote: 'خصائص ومميزات وأشكال الواقع المعزز وخطوات تصميمه', defaultRotation: 90 },
  { pageNumber: 3, printedLabel: '-3-', imagePath: '/assets/aistudio/IMG-20261230-WA0019_07acb61a.jpg', sectionId: 'rev2026', topicKey: 'ar', topicLabel: 'الواقع المعزز', questionRange: 'س 29–43', questionTypeLabel: 'صح وخطأ', summaryNote: 'تابع خطوات التنفيذ ومكونات ومتطلبات الواقع المعزز', defaultRotation: 90 },
  { pageNumber: 4, printedLabel: '-4-', imagePath: '/assets/aistudio/IMG-20261230-WA0056_63372c47.jpg', sectionId: 'rev2026', topicKey: 'metaverse', topicLabel: 'الواقع المعزز والميتافيرس', questionRange: 'س 44–60', questionTypeLabel: 'صح وخطأ', summaryNote: 'تحديات الواقع المعزز والتوجهات العالمية الـ 5 لعام 2023 (Second Life وSloodle)', defaultRotation: 90 },
  { pageNumber: 5, printedLabel: '-5-', imagePath: '/assets/aistudio/IMG-20261230-WA0033_ca3a4a3d.jpg', sectionId: 'rev2026', topicKey: 'infographic', topicLabel: 'الإنفوجرافيك التعليمي', questionRange: 'س 61–79', questionTypeLabel: 'صح وخطأ', summaryNote: 'مفهوم الإنفوجرافيك وأنواعه الثابت والمتحرك والتفاعلي', defaultRotation: 90 },
  { pageNumber: 6, printedLabel: '-6-', imagePath: '/assets/aistudio/IMG-20261230-WA0055_55cb27fb.jpg', sectionId: 'rev2026', topicKey: 'infographic', topicLabel: 'الإنفوجرافيك التعليمي', questionRange: 'س 80–97', questionTypeLabel: 'صح وخطأ', summaryNote: 'الفرق بين الثابت والمتحرك والتفاعلي ومميزات وإسهامات الإنفوجرافيك', defaultRotation: 90 },
  { pageNumber: 7, printedLabel: '-7-', imagePath: '/assets/aistudio/IMG-20261230-WA0047_7edf44eb.jpg', sectionId: 'rev2026', topicKey: 'infographic', topicLabel: 'الإنفوجرافيك التعليمي', questionRange: 'س 98–115', questionTypeLabel: 'صح وخطأ', summaryNote: 'مكونات ومعايير تصميم الإنفوجرافيك التعليمي الناجح', defaultRotation: 90 },
  { pageNumber: 8, printedLabel: '-8-', imagePath: '/assets/aistudio/IMG-20261230-WA0024_9d9d6917.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'الإنفوجرافيك والمنصات', questionRange: 'س 116–134', questionTypeLabel: 'صح وخطأ', summaryNote: 'ختام الإنفوجرافيك وبداية المنصات التعليمية وأنظمة إدارة التعلم LMS', defaultRotation: 90 },
  { pageNumber: 9, printedLabel: '-9-', imagePath: '/assets/aistudio/IMG-20261230-WA0031_60b55aa3.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'المنصات التعليمية وMoodle', questionRange: 'س 135–152', questionTypeLabel: 'صح وخطأ', summaryNote: 'خصائص المنصات التعليمية الإلكترونية وأنواعها', defaultRotation: 90 },
  { pageNumber: 10, printedLabel: '-10-', imagePath: '/assets/aistudio/IMG-20261230-WA0018_5c625d8f.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'المنصات التعليمية وMoodle', questionRange: 'س 153–176', questionTypeLabel: 'صح وخطأ', summaryNote: 'أدوات التفاعل وإدارة المقررات والتقويم داخل المنصات', defaultRotation: 90 },
  { pageNumber: 11, printedLabel: '-11-', imagePath: '/assets/aistudio/IMG-20261230-WA0041_2ce21b77.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'المنصات التعليمية وMoodle', questionRange: 'س 177–192', questionTypeLabel: 'صح وخطأ', summaryNote: 'نظام الموودل Moodle مفتوح المصدر ومقارنته بالأنظمة التجارية', defaultRotation: 90 },
  { pageNumber: 12, printedLabel: '-12-', imagePath: '/assets/aistudio/IMG-20261230-WA0048_a4a7d841.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'المنصات التعليمية وMoodle', questionRange: 'س 193–212', questionTypeLabel: 'صح وخطأ', summaryNote: 'مميزات Moodle الفنية واللغوية وإدارة المحتوى', defaultRotation: 90 },
  { pageNumber: 13, printedLabel: '-13-', imagePath: '/assets/aistudio/IMG-20261230-WA0044_7cc260dd.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'المنصات التعليمية وMoodle', questionRange: 'س 213–237', questionTypeLabel: 'صح وخطأ', summaryNote: 'الأدوار السبعة لمستخدمي Moodle وصلاحيات كل دور', defaultRotation: 90 },
  { pageNumber: 14, printedLabel: '-14-', imagePath: '/assets/aistudio/IMG-20261230-WA0065_9f3fd376.jpg', sectionId: 'rev2026', topicKey: 'ai', topicLabel: 'الذكاء الاصطناعي في التعليم', questionRange: 'س 238–254', questionTypeLabel: 'صح وخطأ', summaryNote: 'مفهوم الذكاء الاصطناعي وأهدافه ونشأته', defaultRotation: 90 },
  { pageNumber: 15, printedLabel: '-15-', imagePath: '/assets/aistudio/IMG-20261230-WA0022_6cc3928f.jpg', sectionId: 'rev2026', topicKey: 'ai', topicLabel: 'الذكاء الاصطناعي في التعليم', questionRange: 'س 255–275', questionTypeLabel: 'صح وخطأ', summaryNote: 'تطبيقات الذكاء الاصطناعي التعليمية والأنظمة الذكية', defaultRotation: 90 },
  { pageNumber: 16, printedLabel: '-16-', imagePath: '/assets/aistudio/IMG-20261230-WA0026_929ba331.jpg', sectionId: 'rev2026', topicKey: 'ai', topicLabel: 'الذكاء الاصطناعي في التعليم', questionRange: 'س 276–293', questionTypeLabel: 'صح وخطأ', summaryNote: 'فوائد ومزايا توظيف AI في الفصول الدراسية والتقويم', defaultRotation: 90 },
  { pageNumber: 17, printedLabel: '-17-', imagePath: '/assets/aistudio/IMG-20261230-WA0029_e3147d32.jpg', sectionId: 'rev2026', topicKey: 'ai', topicLabel: 'الذكاء الاصطناعي في التعليم', questionRange: 'س 294–315', questionTypeLabel: 'صح وخطأ', summaryNote: 'تحديات وأخلاقيات استخدام الذكاء الاصطناعي في التعليم', defaultRotation: 90 },
  { pageNumber: 18, printedLabel: '-18-', imagePath: '/assets/aistudio/IMG-20261230-WA0017_08b8af25.jpg', sectionId: 'rev2026', topicKey: 'mixed', topicLabel: 'ختام ص/خ + بداية اختر', questionRange: 'س 316–330 ص/خ + س 1–3 اختر', questionTypeLabel: 'صح وخطأ + اختر', summaryNote: 'نهاية السؤال الأول (صح وخطأ) وبداية السؤال الثاني (اختر)', defaultRotation: 90 },
  { pageNumber: 19, printedLabel: '-19-', imagePath: '/assets/aistudio/IMG-20261230-WA0035_017d8c3f.jpg', sectionId: 'rev2026', topicKey: 'ar', topicLabel: 'الواقع المعزز (اختر)', questionRange: 'س 4–12', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'أسئلة اختيار من متعدد على الواقع المعزز', defaultRotation: 90 },
  { pageNumber: 20, printedLabel: '-20-', imagePath: '/assets/aistudio/IMG-20261230-WA0037_27496d8c.jpg', sectionId: 'rev2026', topicKey: 'infographic', topicLabel: 'الإنفوجرافيك (اختر)', questionRange: 'س 13–21', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'أسئلة اختيار من متعدد على أنواع ومميزات الإنفوجرافيك', defaultRotation: 90 },
  { pageNumber: 21, printedLabel: '-21-', imagePath: '/assets/aistudio/IMG-20261230-WA0039_12ab559c.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'الإنفوجرافيك والمنصات (اختر)', questionRange: 'س 22–29', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'الإنفوجرافيك وبداية المنصات التعليمية الإلكترونية', defaultRotation: 90 },
  { pageNumber: 22, printedLabel: '-22-', imagePath: '/assets/aistudio/IMG-20261230-WA0020_93cf6b02.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'المنصات وMoodle (اختر)', questionRange: 'س 30–38', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'وظائف ومكونات المنصات التعليمية وإدارة المقررات', defaultRotation: 90 },
  { pageNumber: 23, printedLabel: '-23-', imagePath: '/assets/aistudio/IMG-20261230-WA0051_a438f696.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'المنصات وMoodle (اختر)', questionRange: 'س 39–47', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'مستخدمو المنصات وأدوارهم وصلاحياتهم', defaultRotation: 90 },
  { pageNumber: 24, printedLabel: '-24-', imagePath: '/assets/aistudio/IMG-20261230-WA0049_c2ee1f7d.jpg', sectionId: 'rev2026', topicKey: 'ai', topicLabel: 'Moodle والذكاء الاصطناعي', questionRange: 'س 48–53 + س 1–2', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'خصائص Moodle وبداية السؤال الثالث (AI والتعلم النشط)', defaultRotation: 90 },
  { pageNumber: 25, printedLabel: '-25-', imagePath: '/assets/aistudio/IMG-20261230-WA0053_25c367a0.jpg', sectionId: 'rev2026', topicKey: 'edtech', topicLabel: 'محفزات الألعاب والتعلم النشط', questionRange: 'س 3–11', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'التلعيب Gamification والتعلم النشط والذكاءات المتعددة', defaultRotation: 90 },
  { pageNumber: 26, printedLabel: '-26-', imagePath: '/assets/aistudio/IMG-20261230-WA0021_3d8826e9.jpg', sectionId: 'rev2026', topicKey: 'edtech', topicLabel: 'محفزات الألعاب والتعلم النشط', questionRange: 'س 12–20', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'تطبيقات واستراتيجيات التعلم النشط ومقارنتها بالتقليدي', defaultRotation: 90 },
  { pageNumber: 27, printedLabel: '-27-', imagePath: '/assets/aistudio/IMG-20261230-WA0050_ceb9d9c2.jpg', sectionId: 'rev2026', topicKey: 'ai', topicLabel: 'الذكاء الاصطناعي والإنفوجرافيك', questionRange: 'س 21–30', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'أسئلة مجمعة في الذكاء الاصطناعي والإنفوجرافيك التعليمي', defaultRotation: 90 },
  { pageNumber: 28, printedLabel: '-28-', imagePath: '/assets/aistudio/IMG-20261230-WA0058_67d39508.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'المنصات والتلعيب والميتافيرس', questionRange: 'س 31–38', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'المنصات التعليمية ومحفزات الألعاب والميتافيرس', defaultRotation: 90 },
  { pageNumber: 29, printedLabel: '-29-', imagePath: '/assets/aistudio/IMG-20261230-WA0043_41618eac.jpg', sectionId: 'rev2026', topicKey: 'platforms', topicLabel: 'ختام المراجعة 2026', questionRange: 'س 39–40 + تعريف المعد', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'ختام قسم المراجعة النهائية 2026 م', defaultRotation: 90 },
  { pageNumber: 30, printedLabel: '30', imagePath: '/assets/aistudio/IMG-20261230-WA0023_0fb58d81.jpg', sectionId: 'rev2025', topicKey: 'mixed', topicLabel: 'غلاف مراجعة 2025', questionRange: 'س 1–5', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'بداية المراجعة النهائية 2025 م — اختيار من متعدد', defaultRotation: 90 },
  { pageNumber: 31, printedLabel: '31', imagePath: '/assets/aistudio/IMG-20261230-WA0025_329cf169.jpg', sectionId: 'rev2025', topicKey: 'mixed', topicLabel: 'مراجعة 2025 (اختر)', questionRange: 'س 6–14', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'تابع أسئلة اختيار من متعدد الشاملة 2025 م', defaultRotation: 90 },
  { pageNumber: 32, printedLabel: '32', imagePath: '/assets/aistudio/IMG-20261230-WA0027_8b8355bc.jpg', sectionId: 'rev2025', topicKey: 'mixed', topicLabel: 'مراجعة 2025 (اختر)', questionRange: 'س 15–22', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'تابع أسئلة اختيار من متعدد الشاملة 2025 م', defaultRotation: 90 },
  { pageNumber: 33, printedLabel: '33', imagePath: '/assets/aistudio/IMG-20261230-WA0028_9b8f7a48.jpg', sectionId: 'rev2025', topicKey: 'mixed', topicLabel: 'مراجعة 2025 (اختر + ص/خ)', questionRange: 'س 23–25 اختر + س 1–12 ص/خ', questionTypeLabel: 'صح وخطأ + اختر', summaryNote: 'ختام اختر وبداية صح وخطأ في مراجعة 2025 م', defaultRotation: 90 },
  { pageNumber: 34, printedLabel: '34', imagePath: '/assets/aistudio/IMG-20261230-WA0030_19191c26.jpg', sectionId: 'rev2025', topicKey: 'mixed', topicLabel: 'ختام مراجعة 2025', questionRange: 'س 13–30', questionTypeLabel: 'صح وخطأ', summaryNote: 'ختام أسئلة صح وخطأ — المراجعة النهائية 2025 م', defaultRotation: 90 },
  { pageNumber: 35, printedLabel: '35', imagePath: '/assets/aistudio/IMG-20261230-WA0032_b51e04bb.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'أساسيات تكنولوجيا التعليم', questionRange: 'غلاف الجزء الإضافي + س 1–20', questionTypeLabel: 'صح وخطأ', summaryNote: 'مفهوم تكنولوجيا التعليم ومجالاتها الفرعية الخمسة', defaultRotation: 90 },
  { pageNumber: 36, printedLabel: '36', imagePath: '/assets/aistudio/IMG-20261230-WA0034_9b75b568.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'الوسائل التعليمية ومصادر التعلم', questionRange: 'س 21–47', questionTypeLabel: 'صح وخطأ', summaryNote: 'أنواع الوسائل التعليمية (سمعية/بصرية/مصنعة) وشروط إنتاجها', defaultRotation: 90 },
  { pageNumber: 37, printedLabel: '37', imagePath: '/assets/aistudio/IMG-20261230-WA0036_3247d262.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'قواعد الوسائل ونموذج ADDIE', questionRange: 'س 48–70', questionTypeLabel: 'صح وخطأ', summaryNote: 'قواعد استخدام الوسيلة (قبل/أثناء/بعد) ومراحل التصميم التعليمي ADDIE', defaultRotation: 90 },
  { pageNumber: 38, printedLabel: '38', imagePath: '/assets/aistudio/IMG-20261230-WA0038_796dc58b.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'الوسائط المتعددة والنص الفائق', questionRange: 'س 71–98', questionTypeLabel: 'صح وخطأ', summaryNote: 'الوسائط المتعددة والنص المترابط/الفائق والمعرفة الإجرائية والحقائقية', defaultRotation: 90 },
  { pageNumber: 39, printedLabel: '39', imagePath: '/assets/aistudio/IMG-20261230-WA0040_e9df6281.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'مداخل الكمبيوتر التعليمي', questionRange: 'س 99–116 + س 1–2', questionTypeLabel: 'صح وخطأ', summaryNote: 'مداخل الكمبيوتر (CAI/CMI/CBI) والتعليم عن بعد', defaultRotation: 90 },
  { pageNumber: 40, printedLabel: '40', imagePath: '/assets/aistudio/IMG-20261230-WA0042_0cc70236.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'الإنترنت والتعلم عن بعد', questionRange: 'س 3–14 + س 1–13', questionTypeLabel: 'صح وخطأ', summaryNote: 'تاريخ الإنترنت والتعلم التزامني واللاتزامني وأنظمة LMS', defaultRotation: 90 },
  { pageNumber: 41, printedLabel: '41', imagePath: '/assets/aistudio/IMG-20261230-WA0054_ad0ebf44.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'ختام ص/خ + بداية اختر 4', questionRange: 'س 14–33 ص/خ + س 1 اختر', questionTypeLabel: 'صح وخطأ + اختر', summaryNote: 'نهاية صح وخطأ وبداية المجموعة الرابعة اختيار من متعدد', defaultRotation: 90 },
  { pageNumber: 42, printedLabel: '42', imagePath: '/assets/aistudio/IMG-20261230-WA0059_06e4e6ea.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'تكنولوجيا التعلم والوسائل', questionRange: 'س 2–11', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'علم نظري تطبيقي · المجالات الخمسة · التعلم النشط · شروط وقواعد الوسيلة', defaultRotation: 90 },
  { pageNumber: 43, printedLabel: '43', imagePath: '/assets/aistudio/IMG-20261230-WA0063_3f4778cf.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'التصميم التعليمي وADDIE', questionRange: 'س 12–22', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'أدوار المعلم والوسيلة ومراحل نموذج ADDIE', defaultRotation: 90 },
  { pageNumber: 44, printedLabel: '44', imagePath: '/assets/aistudio/IMG-20261230-WA0064_d6491c7b.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'الوسائط المتعددة والتفاعل', questionRange: 'س 23–32', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'تصميم الوسائط المتعددة والنص الفائق والتقويم', defaultRotation: 90 },
  { pageNumber: 45, printedLabel: '45', imagePath: '/assets/aistudio/IMG-20261230-WA0046_731ff960.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'استراتيجيات التدريس والتقويم', questionRange: 'س 33–42', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'التعلم التعاوني والعصف الذهني وأساليب التقويم', defaultRotation: 90 },
  { pageNumber: 46, printedLabel: '46', imagePath: '/assets/aistudio/IMG-20261230-WA0061_a4ee886b.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'ختام مجموعة 4 + بداية 5', questionRange: 'س 43–47 + س 1–5', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'انتقال إلى المجموعة الخامسة (الكمبيوتر والإنترنت وMoodle)', defaultRotation: 90 },
  { pageNumber: 47, printedLabel: '47', imagePath: '/assets/aistudio/IMG-20261230-WA0057_a5646489.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'التعلم الإلكتروني والكمبيوتر', questionRange: 'س 6–15', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'أسس التعلم الإلكتروني وبيئات التعلم الرقمية', defaultRotation: 90 },
  { pageNumber: 48, printedLabel: '48', imagePath: '/assets/aistudio/IMG-20261230-WA0066_7b762635.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'برامج الوسائط المتعددة', questionRange: 'س 16–25', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'خصائص وعناصر برامج الوسائط المتعددة التعليمية', defaultRotation: 90 },
  { pageNumber: 49, printedLabel: '49', imagePath: '/assets/aistudio/IMG-20261230-WA0067_a7555e01.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'مداخل الكمبيوتر والإنترنت', questionRange: 'س 26–35', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'الدور الأساسي في المداخل الـ 3 (المعزز/القائم/المدار) والإنترنت والتعلم عن بعد', defaultRotation: 90 },
  { pageNumber: 50, printedLabel: '50', imagePath: '/assets/aistudio/IMG-20261230-WA0045_fe6d0324.jpg', sectionId: 'extra', topicKey: 'edtech', topicLabel: 'أدوات التعلم الإلكتروني', questionRange: 'س 36–46', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'الاتصال التزامني واللاتزامني وأدوات إدارة المقرر', defaultRotation: 90 },
  { pageNumber: 51, printedLabel: '51', imagePath: '/assets/aistudio/IMG-20261230-WA0052_7cd4e795.jpg', sectionId: 'extra', topicKey: 'platforms', topicLabel: 'التزامني واللاتزامني وMoodle', questionRange: 'س 47–56', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'Forums وChatting Rooms وأدوار المعلم ومزايا Moodle', defaultRotation: 90 },
  { pageNumber: 52, printedLabel: '52', imagePath: '/assets/aistudio/IMG-20261230-WA0060_0bb70a69.jpg', sectionId: 'extra', topicKey: 'platforms', topicLabel: 'Moodle وأدوات البحث', questionRange: 'س 57–63 (النهاية)', questionTypeLabel: 'اختيار من متعدد', summaryNote: 'مزايا وعيوب Moodle · شروط التعلم الإلكتروني · Phrase Search · Favorites', defaultRotation: 90 },
];

export const INFOGRAPHIC_KEY_NUMBERS: InfographicMetricItem[] = [
  { value: '2023', label: 'عام التوجهات الـ 5 العالمية', detail: 'الويب المحيط، الواقع المعزز، الميتافيرس، Second Life، Sloodle', refPage: 4 },
  { value: '2003', label: 'تأسيس نظام Moodle', detail: 'منصة إدارة تعلم LMS مجانية ومفتوحة المصدر', refPage: 11 },
  { value: '75+', label: 'لغة يدعمها Moodle', detail: 'بما فيها اللغة العربية مع مجتمع عالمي نشط', refPage: 12 },
  { value: '7', label: 'أدوار مستخدمي Moodle', detail: 'مدير · منشئ مقرر · معلم · مساعد · طالب · ضيف · مستخدم موثّق', refPage: 13 },
  { value: '5', label: 'مجالات تكنولوجيا التعليم', detail: 'التصميم · التطوير · الاستخدام · الإدارة · التقويم', refPage: 35 },
  { value: '5', label: 'مراحل نموذج ADDIE', detail: 'Analysis · Design · Development · Implementation · Evaluation', refPage: 37 },
];

export const INFOGRAPHIC_GLOBAL_TRENDS_2023: InfographicTrendItem[] = [
  { rank: 1, titleAr: 'الويب المحيط', titleEn: 'Surround Web', summary: 'تحويل البيئة المحيطة بالمستخدم إلى مساحة عرض وتفاعل ذكية ثلاثية الأبعاد.', refPage: 4 },
  { rank: 2, titleAr: 'الواقع المعزز / البديل', titleEn: 'Augmented Reality', summary: 'دمج الكائنات الافتراضية الرقمية فوق المشهد الحقيقي في الوقت الفعلي دون عزل المستخدم.', refPage: 1 },
  { rank: 3, titleAr: 'الميتافيرس', titleEn: 'Metaverse', summary: 'عوالم افتراضية تشاركية مستمرة تجمع بين الواقع الحقيقي والرقمي عبر شخصيات رمزية.', refPage: 4 },
  { rank: 4, titleAr: 'الحياة الثانية', titleEn: 'Second Life', summary: 'بيئة افتراضية ثلاثية الأبعاد أطلقتها شركة «ليندن لاب» وتُستخدم في المحاكاة والتعليم.', refPage: 4 },
  { rank: 5, titleAr: 'سلودل (دمج منصتين)', titleEn: 'Sloodle', summary: 'تطبيق يدمج بين منصة إدارة التعلم Moodle والعالم الافتراضي Second Life.', refPage: 4 },
];

export const INFOGRAPHIC_TYPES_MATRIX: InfographicComparisonRow[] = [
  { criterion: 'العنصر الأساسي', colA: 'صور + نصوص ثابتة فقط', colB: 'صور ثابتة + حركة أو فيديو 3D', colC: 'عناصر تفاعلية قابلة للنقر والبحث' },
  { criterion: 'مستوى التفاعل', colA: 'مشاهدة وقراءة خطية', colB: 'مشاهدة متدرجة وجذابة بصريًا', colC: 'تفاعل مباشر وتحكم كامل للمتعلم' },
  { criterion: 'أفضل استخدام', colA: 'الملخصات والملصقات الورقية', colB: 'شرح الخطوات والعمليات المتتابعة', colC: 'الويب والمنصات التعليمية والاستكشاف' },
];

export const INFOGRAPHIC_PLATFORMS_COMPARISON: InfographicComparisonRow[] = [
  { criterion: 'نوع الرخصة والتكلفة', colA: 'مفتوح المصدر · مجاني تمامًا', colB: 'تجاري مغلق · اشتراك مدفوع' },
  { criterion: 'أمثلة مشهورة', colA: 'Moodle (الأشهر تعليميًا)', colB: 'Blackboard · WebCT · Ecollege' },
  { criterion: 'التعديل والتطوير', colA: 'مرن وقابل للتخصيص الكامل', colB: 'محدود ومرتبط بالشركة المطوّرة' },
  { criterion: 'اللغة العربية والأمان', colA: 'يدعم العربية و75+ لغة + نسخ احتياطي', colB: 'دعم تجاري رسمي بمستويات ترخيص' },
];

export const INFOGRAPHIC_ADDIE_STEPS: InfographicStepItem[] = [
  { letter: 'A', titleAr: 'التحليل', titleEn: 'Analysis', desc: 'تحديد خصائص المتعلمين، الأهداف، الاحتياجات، والبيئة التعليمية.' },
  { letter: 'D', titleAr: 'التصميم', titleEn: 'Design', desc: 'صياغة الأهداف الإجرائية، اختيار الاستراتيجيات، وبناء السيناريو والتقويم.' },
  { letter: 'D', titleAr: 'التطوير', titleEn: 'Development', desc: 'إنتاج الوسائط والبرمجيات والمحتوى الرقمي الفعلي وتحويل المخطط لمنتج.' },
  { letter: 'I', titleAr: 'التنفيذ', titleEn: 'Implementation', desc: 'تجربة المقرر وتطبيقه فعليًا مع الطلاب وتهيئة المعلمين والأجهزة.' },
  { letter: 'E', titleAr: 'التقويم', titleEn: 'Evaluation', desc: 'قياس جودة التعلم وفاعلية التصميم (تقويم تكويني وختامي مستمر).' },
];

export const INFOGRAPHIC_COMPUTER_APPROACHES: InfographicComparisonRow[] = [
  { criterion: 'التعلم المعزز بالكمبيوتر', colA: 'الدور الأساسي: المعلم', colB: 'الأقل حاجة لمهارة تقنية عالية' },
  { criterion: 'التعلم القائم على الكمبيوتر (CAI)', colA: 'الدور الأساسي: الحاسب الآلي', colB: 'يرتكز على المتعلم ومعدل سرعته' },
  { criterion: 'التعلم المدار بالحاسوب (CMI)', colA: 'الدور الأساسي: الحاسب الآلي', colB: 'إدارة الاختبارات والتتبع والتوجيه' },
];

export const INFOGRAPHIC_MOODLE_ROLES: Array<{ roleAr: string; roleEn: string; scope: string }> = [
  { roleAr: 'مدير النظام', roleEn: 'Administrator', scope: 'إعداد المنصة بالكامل وإدارة الصلاحيات والنسخ الاحتياطي' },
  { roleAr: 'منشئ المقررات', roleEn: 'Course Creator', scope: 'إنشاء المقررات الدراسية الجديدة وتعيين المعلمين لها' },
  { roleAr: 'معلم (بصلاحية تحرير)', roleEn: 'Editing Teacher', scope: 'بناء المحتوى، إضافة الاختبارات والأنشطة، وتقييم الطلاب' },
  { roleAr: 'معلم غير محرر (مساعد)', roleEn: 'Non-Editing Teacher', scope: 'التدريس وتصحيح التكليفات دون تعديل بنية المقرر' },
  { roleAr: 'الطالب', roleEn: 'Student', scope: 'الدخول للمقرر، الدراسة، التفاعل، وتسليم الاختبارات والتكليفات' },
  { roleAr: 'الضيف', roleEn: 'Guest', scope: 'استعراض محدود للقراءة فقط دون مشاركة أو تسليم' },
  { roleAr: 'المستخدم الموثّق', roleEn: 'Authenticated User', scope: 'كل مستخدم مسجّل بحساب نشط على المنصة قبل دخوله لمقرر محدد' },
];

export const INFOGRAPHIC_EXAM_TRAPS: InfographicTrapItem[] = [
  {
    id: 'trap_ar_device',
    topic: 'ar',
    badge: 'فخ صح/خطأ متكرر',
    statement: '«يساعد الواقع المعزز على التفاعل مع الكائنات الافتراضية دون الحاجة لأي أجهزة»',
    correctAnswer: 'خطأ — يحتاج أجهزة محمولة / كاميرا وبرمجيات',
    tip: 'راجع ص 2 و ص 3 (مكونات بيئة الواقع المعزز: الأجهزة + البرمجيات).',
    refPage: 2,
  },
  {
    id: 'trap_ar_forms',
    topic: 'ar',
    badge: 'فخ كلمة «فقط»',
    statement: '«من أشكال الواقع المعزز: الأكواد فقط»',
    correctAnswer: 'خطأ — الأكواد + الصور ثلاثية الأبعاد 3D + الصور المتحركة',
    tip: 'أي عبارة تحصر أشكال الواقع المعزز في «الأكواد فقط» إجابتها خطأ مباشرة.',
    refPage: 2,
  },
  {
    id: 'trap_sloodle',
    topic: 'metaverse',
    badge: 'مصطلح مهم 2023',
    statement: 'ما التطبيق الذي يدمج بين Moodle وSecond Life؟',
    correctAnswer: 'Sloodle (التوجه العالمي الخامس لعام 2023)',
    tip: 'تذكّر: Second Life أطلقتها شركة ليندن لاب (التوجه الرابع).',
    refPage: 4,
  },
  {
    id: 'trap_edtech_domains',
    topic: 'edtech',
    badge: 'سؤال «ما عدا» ثابت',
    statement: 'مجالات تكنولوجيا التعليم الفرعية الخمسة — ما المجال غير الصحيح بينها؟',
    correctAnswer: '«تنفيذ التعلم» أو «تطبيق التعلم» ليست من المجالات الخمسة',
    tip: 'المجالات الخمسة الصحيحة فقط: التصميم · التطوير · الاستخدام · الإدارة · التقويم.',
    refPage: 42,
  },
  {
    id: 'trap_computer_roles',
    topic: 'edtech',
    badge: 'جدول ص 49 الحاسم',
    statement: 'الفرق بين الدور الأساسي في التعلم المعزز vs القائم vs المدار بالكمبيوتر',
    correctAnswer: 'المعزز ← المعلم | القائم ← الحاسب الآلي | المدار ← الحاسب الآلي',
    tip: 'التعلم المعزز بالكمبيوتر هو الأقل حاجة إلى مهارة عالية لدى المعلم.',
    refPage: 49,
  },
  {
    id: 'trap_distance_ed',
    topic: 'edtech',
    badge: 'سؤال «ما عدا» مكرر',
    statement: 'من أهم مجالات التعلم عن بعد جميع ما يلي ما عدا:',
    correctAnswer: 'التعليم الأساسي (مكرر في س 34 و س 35 ص 49)',
    tip: 'التعليم الجامعي وتدريب المعلمين وبرامج التدريب العامة من مجالاته.',
    refPage: 49,
  },
  {
    id: 'trap_phrase_fav',
    topic: 'platforms',
    badge: 'أدوات الإنترنت ص 52',
    statement: 'أداة البحث بالعبارة كما هي تمامًا vs حفظ المواقع المفضلة',
    correctAnswer: 'Phrase Search ← " " | حفظ العناوين ← Favorites',
    tip: 'لا تخلط بين Favorites و History (السجل) أو Refresh (التحديث).',
    refPage: 52,
  },
  {
    id: 'trap_sync_async',
    topic: 'platforms',
    badge: 'تزامني / لاتزامني ص 51',
    statement: 'الفرق بين منتديات المناقشة Forums وغرف المحادثة Chatting Rooms',
    correctAnswer: 'Forums ← لاتزامنية | Chatting Rooms ← تزامنية',
    tip: 'الشرط المستبعد من شروط التعلم الإلكتروني في ص 52 س 60 هو: الترابط.',
    refPage: 52,
  },
];
