import type { PaperDesignConfig } from '../types';
import { DEFAULT_PAPER_DESIGN } from '../types';
import type { PosterMode, PosterThemeId } from './poster';

export type CatalogOutputType =
  | 'exam'
  | 'final_revision'
  | 'summary'
  | 'infographic'
  | 'mind_map'
  | 'lesson_explanation'
  | 'qa_cards'
  | 'drill'
  | 'worksheet'
  | 'certificate'
  | 'report'
  | 'announcement'
  | 'educational_design'
  | 'master_notebook'
  | 'unit_summary'
  | 'comparison_table'
  | 'content_index';

export const CATALOG_OUTPUT_TYPE_LABELS: Record<CatalogOutputType, string> = {
  exam: 'امتحانات',
  final_revision: 'مراجعات نهائية',
  summary: 'ملخصات',
  infographic: 'إنفوجرافيك',
  mind_map: 'خرائط ذهنية',
  lesson_explanation: 'شروحات تعليمية',
  qa_cards: 'بطاقات س/ج',
  drill: 'تدريبات',
  worksheet: 'أوراق عمل',
  certificate: 'شهادات',
  report: 'تقارير',
  announcement: 'إعلانات',
  educational_design: 'تصاميم تعليمية',
  master_notebook: 'مذكرات شرح شاملة',
  unit_summary: 'ملخصات وحدات',
  comparison_table: 'جداول مقارنات',
  content_index: 'فهارس محتوى',
};

export const ALL_CATALOG_OUTPUT_TYPES: CatalogOutputType[] = [
  'exam',
  'final_revision',
  'summary',
  'infographic',
  'mind_map',
  'lesson_explanation',
  'qa_cards',
  'drill',
  'worksheet',
  'certificate',
  'report',
  'announcement',
  'educational_design',
  'master_notebook',
  'unit_summary',
  'comparison_table',
  'content_index',
];

export type CatalogEngineTarget =
  | 'poster_blueprint'
  | 'paper_docx'
  | 'mind_map'
  | 'structured_card';

export interface DesignVisualRules {
  primaryHex: string;
  accentHex: string;
  surfaceHex: string;
  headerStyle: 'royal_ribbon' | 'classic_box' | 'azhar_arch' | 'modern_split' | 'card_grid';
  typographyScale: 'compact' | 'standard' | 'large';
  includeVisualIcons: boolean;
  includeAnswerSection: boolean;
  watermarkLabel?: string;
  footerBranding?: string;
}

export interface DesignCatalogVersionSnapshot {
  versionNumber: number;
  name: string;
  outputType: CatalogOutputType;
  engineTarget: CatalogEngineTarget;
  posterMode?: PosterMode;
  themeId?: PosterThemeId;
  paperDesign?: PaperDesignConfig;
  promptInstructions: string;
  visualRules: DesignVisualRules;
  summary?: string;
  createdAt: string;
  createdByUid?: string;
}

export interface DesignCatalogTemplate {
  id: string;
  name: string;
  description: string;
  outputType: CatalogOutputType;
  engineTarget: CatalogEngineTarget;
  posterMode?: PosterMode;
  themeId?: PosterThemeId;
  paperDesign?: PaperDesignConfig;
  applicableStages: string[];
  applicableSystems: string[];
  applicableSubjects: string[];
  applicableGrades?: string[];
  promptInstructions: string;
  visualRules: DesignVisualRules;
  referenceImageDataUrl?: string;
  referenceLayoutNotes?: string;
  priorityWeight?: number;
  extractedStyleTokens?: Record<string, unknown>;
  enabled: boolean;
  isDefaultForType: boolean;
  isSystemPreset: boolean;
  versionNumber: number;
  versionHistory: DesignCatalogVersionSnapshot[];
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
}

const SEED_TS = '2026-09-01T00:00:00.000Z';

export const DEFAULT_DESIGN_CATALOG_TEMPLATES: DesignCatalogTemplate[] = [
  {
    id: 'cat_exam_luxury_paper',
    name: 'نموذج الامتحان الفاخر (كحلي وذهبي + ورقة A4/Word)',
    description: 'القالب الرسمي المعتمد لامتحانات الأستاذ — يحافظ على ترويسة بيانات الطالب والطباعة المزدوجة وتصدير Word.',
    outputType: 'exam',
    engineTarget: 'paper_docx',
    posterMode: 'exam_sheet',
    themeId: 'royal_navy_gold',
    paperDesign: {
      ...DEFAULT_PAPER_DESIGN,
      templateStyle: 'luxury_navy_gold',
      showStudentBox: true,
      logoFirstPageOnly: true,
    },
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'صمم أسئلة امتحان متدرجة من الفهم والتطبيق إلى الاستنتاج والتحليل مع توزيع درجات منضبط ونموذج إجابة منفصل، والتزم بترويسة الطالب الرسمية.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#C89B3C',
      surfaceHex: '#FFFDF7',
      headerStyle: 'royal_ribbon',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: true,
      footerBranding: 'MR. Ahmed Aboo · الامتحان الرسمي المعتمد',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_exam_bubble_sheet',
    name: 'نموذج البابل شيت (ثانوية عامة وبكالوريا)',
    description: 'قالب بابل شيت متوافق مع تظليل الدوائر والتصحيح الآلي للثانوية العامة والبكالوريا المصرية.',
    outputType: 'exam',
    engineTarget: 'paper_docx',
    posterMode: 'exam_sheet',
    themeId: 'royal_navy_gold',
    paperDesign: {
      ...DEFAULT_PAPER_DESIGN,
      templateStyle: 'bubble_sheet',
      showBubbleGrid: true,
      twoColumns: true,
    },
    applicableStages: ['المرحلة الثانوية', 'الدبلومة التربوية (التربوي)'],
    applicableSystems: ['نظام البكالوريا المصرية', 'الثانوية العامة', 'البكالوريا الأزهرية', 'الدبلومة التربوية'],
    applicableSubjects: [],
    promptInstructions:
      'أنشئ أسئلة اختيار من متعدد دقيقة (4 اختيارات) مع جدول تظليل بابل شيت ومفاتيح إجابة مؤمّنة.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#1D4ED8',
      surfaceHex: '#FFFFFF',
      headerStyle: 'classic_box',
      typographyScale: 'compact',
      includeVisualIcons: false,
      includeAnswerSection: true,
      footerBranding: 'نظام البابل شيت الذكي',
    },
    enabled: true,
    isDefaultForType: false,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_final_revision_poster',
    name: 'كتالوج المراجعة النهائية المصوّرة (سماوي وذهبي + غلاف ليلة الامتحان)',
    description: 'التصميم التراثي الفاخر للمراجعات النهائية ومذكرات ليلة الامتحان بألوان الأزرق والذهبي والأحمر الملكي مع جداول المقارنة والتريكات.',
    outputType: 'final_revision',
    engineTarget: 'poster_blueprint',
    posterMode: 'final_revision',
    themeId: 'sky_crimson_gold',
    paperDesign: {
      ...DEFAULT_PAPER_DESIGN,
      templateStyle: 'final_revision',
    },
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'نظّم المراجعة النهائية في: غلاف احترافي + فهرس الدروس + مقارنات ثنائية مركّزة + قسم تريكات وأسئلة الامتحانات المتوقعة بالإجابات النموذجية.',
    visualRules: {
      primaryHex: '#0369A1',
      accentHex: '#B91C1C',
      surfaceHex: '#F0F9FF',
      headerStyle: 'royal_ribbon',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: true,
      footerBranding: 'مع تمنياتي لكم بالنجاح والتفوق · MR. Ahmed Aboo',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_summary_infographic',
    name: 'كتالوج الملخصات المنقسمة (انفوجرافيك قارن ولخّص)',
    description: 'قالب التلخيص العمودي ذو العمودين والشارات الذهبية لنقاط الدرس والمفاهيم الأساسية.',
    outputType: 'summary',
    engineTarget: 'poster_blueprint',
    posterMode: 'infographic_split',
    themeId: 'royal_navy_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'لخّص الدرس في نقاط مرقمة ومقارنات منظمة سهلة الاسترجاع البصري دون حذف المصطلحات أو التواريخ أو القواعد الأساسية.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#C89B3C',
      surfaceHex: '#F8FAFC',
      headerStyle: 'modern_split',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'ملخص معتمد على المنهج المحدّث',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_infographic_azhar',
    name: 'قالب الإنفوجرافيك الأزهري الزمردي',
    description: 'هوية زمردية وذهبية مخصصة لمناهج التعليم الأزهري واللغة العربية والعلوم الشرعية.',
    outputType: 'infographic',
    engineTarget: 'poster_blueprint',
    posterMode: 'infographic_split',
    themeId: 'emerald_azhar',
    applicableStages: [],
    applicableSystems: ['التعليم الأزهري', 'البكالوريا الأزهرية', 'الأزهر الشريف'],
    applicableSubjects: [],
    promptInstructions:
      'اعرض المعلومات بأسلوب بصري أزهري منظم يجمع الشواهد والأمثلة والتعاريف والمقارنات بدقة علمية.',
    visualRules: {
      primaryHex: '#064E3B',
      accentHex: '#C89B3C',
      surfaceHex: '#ECFDF5',
      headerStyle: 'azhar_arch',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'القسم الأزهري · MR. Ahmed Aboo',
    },
    enabled: true,
    isDefaultForType: false,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_infographic_default',
    name: 'الإنفوجرافيك التعليمي الشامل بالمشاهد المصوّرة',
    description: 'قالب الإنفوجرافيك القياسي متعدد المشاهد والأيقونات لجميع المواد الدراسية.',
    outputType: 'infographic',
    engineTarget: 'poster_blueprint',
    posterMode: 'infographic_split',
    themeId: 'sky_crimson_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'قسّم الشرح إلى مشاهد بصرية واضحة مع أيقونة مناسبة لكل محور ونقاط قصيرة عالية التركيز.',
    visualRules: {
      primaryHex: '#0369A1',
      accentHex: '#D4AF37',
      surfaceHex: '#F0F9FF',
      headerStyle: 'royal_ribbon',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: true,
      footerBranding: 'استوديو الإنفوجرافيك التعليمي',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_mind_map_structured',
    name: 'الخريطة الذهنية التفرعية للدرس والوحدة',
    description: 'قالب خرائط ذهنية هرمية يربط الفكرة المحورية بالفروع والأسباب والنتائج والمفاهيم.',
    outputType: 'mind_map',
    engineTarget: 'mind_map',
    posterMode: 'lesson_cards',
    themeId: 'royal_navy_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'ابنِ خريطة ذهنية شجرية تتكون من عقدة جذرية للدرس ثم 3 إلى 6 فروع رئيسية وتحت كل فرع تفريعات قصيرة وروابط سببية أو زمنية.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#C89B3C',
      surfaceHex: '#F8FAFC',
      headerStyle: 'card_grid',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'خريطة ذهنية تفاعلية قابلة للطباعة',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_lesson_explanation_cards',
    name: 'قالب الشرح التعليمي المتدرج بالبطاقات',
    description: 'شرح الدرس خطوة بخطوة في بطاقات تعليمية ملونة تناسب كل المراحل.',
    outputType: 'lesson_explanation',
    engineTarget: 'poster_blueprint',
    posterMode: 'lesson_cards',
    themeId: 'purple_pedagogy',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'قدم شرحاً تعليمياً مبسطاً يتدرج من التمهيد والأهداف إلى عناصر الشرح والأمثلة التطبيقية وخلاصة الدرس.',
    visualRules: {
      primaryHex: '#4C1D95',
      accentHex: '#C89B3C',
      surfaceHex: '#FAF5FF',
      headerStyle: 'modern_split',
      typographyScale: 'large',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'بطاقات الشرح الذكية',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_qa_cards',
    name: 'بطاقات سؤال وجواب (تريكات الامتحان)',
    description: 'بطاقات مركزة لأهم أسئلة: بم تفسر، ما النتائج، قارن، ما المقصود مع الإجابة النموذجية.',
    outputType: 'qa_cards',
    engineTarget: 'poster_blueprint',
    posterMode: 'exam_sheet',
    themeId: 'royal_navy_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'حوّل محتوى الدرس إلى بطاقات سؤال وجواب قصيرة مباشرة تحاكي تريكات الامتحانات الرسمية مع الإجابة الفورية.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#B91C1C',
      surfaceHex: '#FFFDF7',
      headerStyle: 'card_grid',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: true,
      footerBranding: 'بطاقات س / ج للمذاكرة السريعة',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_drill_compact',
    name: 'نموذج التدريبات اليومية السريعة',
    description: 'قالب تدريبات عملية مكثفة ومضغوطة بأسئلة متنوعة ومؤشرات مهارية.',
    outputType: 'drill',
    engineTarget: 'paper_docx',
    paperDesign: {
      ...DEFAULT_PAPER_DESIGN,
      templateStyle: 'compact',
      twoColumns: true,
      showStudentBox: true,
    },
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'أنشئ تدريباً تطبيقياً مركزاً يقيس إتقان المهارات الأساسية مع تصنيف كل سؤال حسب المهارة ومستوى الصعوبة.',
    visualRules: {
      primaryHex: '#0F766E',
      accentHex: '#C89B3C',
      surfaceHex: '#F0FDFA',
      headerStyle: 'classic_box',
      typographyScale: 'compact',
      includeVisualIcons: false,
      includeAnswerSection: true,
      footerBranding: 'تدريب تطبيقي معتمد',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_worksheet_classic',
    name: 'ورقة عمل صفية ومنزلية (شيت الطالب)',
    description: 'نموذج ورقة العمل الكلاسيكي للطباعة المباشرة وتوزيع الواجبات على الطلاب.',
    outputType: 'worksheet',
    engineTarget: 'paper_docx',
    paperDesign: {
      ...DEFAULT_PAPER_DESIGN,
      templateStyle: 'classic',
      showStudentBox: true,
    },
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'صمم ورقة عمل واضحة بمساحات إجابة منظمة تشمل عنوان الدرس والاسم والمجموعة والتدريبات المتنوعة.',
    visualRules: {
      primaryHex: '#1E3A8A',
      accentHex: '#C89B3C',
      surfaceHex: '#FFFFFF',
      headerStyle: 'classic_box',
      typographyScale: 'large',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'ورقة عمل الطالب',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_certificate_royal',
    name: 'شهادة تقدير وتفوق ملكية (QR موثق)',
    description: 'تصميم شهادة التقدير الملكية الكحلية والذهبية لتكريم الطلاب المتفوقين.',
    outputType: 'certificate',
    engineTarget: 'structured_card',
    themeId: 'royal_navy_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'صغ نص شهادة تقدير رسمية باسم الطالب والمرحلة والتقدير والتاريخ مع توقيع الأستاذ ورمز التحقق.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#D4AF37',
      surfaceHex: '#FFFDF7',
      headerStyle: 'royal_ribbon',
      typographyScale: 'large',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'شهادة تقدير معتمدة · MR. Ahmed Aboo',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_report_academic',
    name: 'التقرير الأكاديمي التحليلي الرسمي',
    description: 'قالب تقارير المتابعة الشاملة للطالب أو المجموعة أو تغطية المنهج للطباعة والمشاركة.',
    outputType: 'report',
    engineTarget: 'structured_card',
    themeId: 'royal_navy_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'اعرض مؤشرات الإتقان والأداء والحضور ونقاط القوة والاحتياج في جداول واضحة وتوصيات عملية.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#0F766E',
      surfaceHex: '#FFFFFF',
      headerStyle: 'classic_box',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'تقرير الأداء التربوي الذكي',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_announcement_banner',
    name: 'إعلان وتنبيه أكاديمي رسمي',
    description: 'قالب تنبيهات المواعيد والمراجعات والامتحانات للطلاب وأولياء الأمور.',
    outputType: 'announcement',
    engineTarget: 'poster_blueprint',
    posterMode: 'cover',
    themeId: 'royal_navy_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'صغ الإعلان بوضوح في عنوان بارز وموعد وتفاصيل الفئة المستهدفة ووسيلة التواصل.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#C89B3C',
      surfaceHex: '#FEFCE8',
      headerStyle: 'royal_ribbon',
      typographyScale: 'large',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'إعلان هام من إدارة المنصة',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_educational_design_general',
    name: 'كتالوج التصميم التعليمي متعدد الأغراض (أغلفة وملازم)',
    description: 'قالب الأغلفة والفهارس والتصاميم التعليمية الحرة داخل الاستوديو.',
    outputType: 'educational_design',
    engineTarget: 'poster_blueprint',
    posterMode: 'cover',
    themeId: 'sky_crimson_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    promptInstructions:
      'ابتكر تصميماً تعليمياً متوازناً يجمع العنوان والفهرس والمميزات والأيقونات التوضيحية بدون تشويش بصري.',
    visualRules: {
      primaryHex: '#0369A1',
      accentHex: '#C89B3C',
      surfaceHex: '#F0F9FF',
      headerStyle: 'royal_ribbon',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'كتالوج التصاميم التعليمية الذكي',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_master_notebook_royal',
    name: 'قالب المذكرة الرئيسية المستمرة (كحلي وذهبي + غلاف وفهرس)',
    description: 'القالب الرسمي لمذكرات المنهج الكاملة والمحدثة آلياً مع غلاف مستقل وترويسة داخلية مريحة للقراءة والطباعة.',
    outputType: 'master_notebook',
    engineTarget: 'paper_docx',
    themeId: 'royal_navy_gold',
    paperDesign: {
      ...DEFAULT_PAPER_DESIGN,
      templateStyle: 'luxury_navy_gold',
      showStudentBox: false,
      logoFirstPageOnly: true,
    },
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    priorityWeight: 85,
    promptInstructions:
      'رتّب المذكرة حسب الوحدات والدروس مع فهرس منظم، وأهداف كل درس، ومربعات المفاهيم والتعريفات، وجداول المقارنة والتدريبات.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#C89B3C',
      surfaceHex: '#FFFFFF',
      headerStyle: 'royal_ribbon',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: true,
      footerBranding: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 · المذكرة الرئيسية المعتمدة',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_unit_summary_grid',
    name: 'قالب ملخص الوحدة المتكامل (بطاقات ومحاور)',
    description: 'يلخص الوحدة كاملة في محاور مترابطة ومفاهيم وتواريخ ومقارنات أساسية.',
    outputType: 'unit_summary',
    engineTarget: 'poster_blueprint',
    posterMode: 'infographic_split',
    themeId: 'sky_crimson_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    priorityWeight: 80,
    promptInstructions:
      'لخص دروس الوحدة بالتسلسل، واجمع القواسم المشتركة، وأبرز التواريخ والمصطلحات والأسئلة المتوقعة على الوحدة.',
    visualRules: {
      primaryHex: '#0369A1',
      accentHex: '#C89B3C',
      surfaceHex: '#F8FAFC',
      headerStyle: 'card_grid',
      typographyScale: 'standard',
      includeVisualIcons: true,
      includeAnswerSection: true,
      footerBranding: 'ملخص الوحدة الذكي · 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_comparison_table_structured',
    name: 'قالب جداول المقارنات الذهبية',
    description: 'قالب احترافي للمقارنات الثنائية والثلاثية والسببية في التاريخ والجغرافيا والنحو والتربوي.',
    outputType: 'comparison_table',
    engineTarget: 'structured_card',
    themeId: 'royal_navy_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    priorityWeight: 80,
    promptInstructions:
      'صغ المقارنات في جداول واضحة بأعمدة متقابلة (وجه المقارنة | العنصر الأول | العنصر الثاني) دون حشو إنشائي.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#C89B3C',
      surfaceHex: '#FFFDF7',
      headerStyle: 'classic_box',
      typographyScale: 'standard',
      includeVisualIcons: false,
      includeAnswerSection: false,
      footerBranding: 'جداول المقارنات المركزة · 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
  {
    id: 'cat_content_index_directory',
    name: 'قالب فهرس المحتوى والخرائط التنظيمية',
    description: 'قالب الفهارس المنهجية التي تعرض الوحدات والدروس وحالة التغطية والمخرجات المرتبطة.',
    outputType: 'content_index',
    engineTarget: 'structured_card',
    themeId: 'royal_navy_gold',
    applicableStages: [],
    applicableSystems: [],
    applicableSubjects: [],
    priorityWeight: 75,
    promptInstructions:
      'نظّم الفهرس هرمياً حسب الوحدة ثم الدرس ثم العناصر الداخلية مع بيان حالة الاكتمال والمصادر.',
    visualRules: {
      primaryHex: '#0A192F',
      accentHex: '#0F766E',
      surfaceHex: '#FFFFFF',
      headerStyle: 'modern_split',
      typographyScale: 'compact',
      includeVisualIcons: true,
      includeAnswerSection: false,
      footerBranding: 'فهرس المنهج الرسمي · 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
    },
    enabled: true,
    isDefaultForType: true,
    isSystemPreset: true,
    versionNumber: 1,
    versionHistory: [],
    createdAt: SEED_TS,
    updatedAt: SEED_TS,
  },
];
