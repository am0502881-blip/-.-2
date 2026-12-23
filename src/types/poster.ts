export type PosterThemeId =
  | 'royal_navy_gold'
  | 'sky_crimson_gold'
  | 'emerald_azhar'
  | 'purple_pedagogy';

export type PosterMode =
  | 'auto'
  | 'cover'
  | 'infographic_split'
  | 'lesson_cards'
  | 'exam_sheet'
  | 'final_revision';

export type PosterLayoutType =
  | 'cover'
  | 'infographic_split'
  | 'lesson_cards'
  | 'exam_sheet'
  | 'answer_key';

export type PosterIllustrationKey =
  | 'globe'
  | 'landmarks'
  | 'mountains'
  | 'plateau'
  | 'river'
  | 'map'
  | 'mine'
  | 'energy'
  | 'population'
  | 'climate'
  | 'water'
  | 'history_scroll'
  | 'books'
  | 'exam_quill'
  | 'atom'
  | 'classroom';

export type PosterSectionColor =
  | 'navy'
  | 'crimson'
  | 'emerald'
  | 'amber'
  | 'purple'
  | 'sky';

export interface PosterBullet {
  label?: string;
  text: string;
  highlight?: boolean;
}

export interface PosterComparisonColumn {
  title: string;
  subtitle?: string;
  bullets: string[];
}

export interface PosterQuestionEntry {
  num: number;
  prompt: string;
  options?: string[];
  answer?: string;
  questionType?: string;
}

export type PosterDensityMode = 'balanced' | 'dense' | 'detailed';

export type PosterFidelityMode = 'strict_original' | 'light_rephrase';

export type PosterPageSize = 'a4_portrait' | 'compact_a4' | 'wide_slide';

export interface PosterTableData {
  headers: string[];
  rows: string[][];
  caption?: string;
}

export interface PosterFlowStep {
  stepNumber: number;
  title: string;
  detail: string;
  badge?: string;
}

export interface PosterSection {
  id: string;
  title: string;
  subBanner?: string;
  colorTheme: PosterSectionColor;
  illustrationKey?: PosterIllustrationKey;
  layoutVariant:
    | 'split_columns'
    | 'scene_bullets'
    | 'four_mini_cards'
    | 'questions_list'
    | 'index_list'
    | 'comparison_table'
    | 'sequence_flow';
  bullets?: PosterBullet[];
  comparisonColumns?: PosterComparisonColumn[];
  questions?: PosterQuestionEntry[];
  tableData?: PosterTableData;
  flowSteps?: PosterFlowStep[];
}

export interface PosterTrickItem {
  num: number;
  q: string;
  a: string;
}

export interface PosterPage {
  id: string;
  pageNumber: number;
  layoutType: PosterLayoutType;
  ribbonTitle: string;
  heroTitle: string;
  lessonBadge?: string;
  lessonSubtitle?: string;
  gradeBadge: string;
  termBadge: string;
  subjectTag: string;
  stampText?: string;
  sections: PosterSection[];
  highlightsTitle?: string;
  highlights?: string[];
  tricksTitle?: string;
  tricks?: PosterTrickItem[];
  footerWish: string;
  totalBookletPagesLabel?: string;
  teacherAudioDataUrl?: string;
}

export type PosterEdition = 'full' | 'student_practice' | 'pocket_revision';

export interface ContentExtractionManifest {
  totalChars: number;
  totalWords: number;
  headings: string[];
  definitions: Array<{ term: string; explanation: string }>;
  causesAndEffects: Array<{ cause: string; effect: string }>;
  comparisons: Array<{ title: string; items: string[] }>;
  datesAndNumbers: string[];
  examples: string[];
  rulesAndExceptions: string[];
  questionsAndAnswers: Array<{ question: string; answer?: string }>;
  mustPreserveFacts: string[];
  thematicUnits: Array<{
    index: number;
    title: string;
    topicType: string;
    summary: string;
    keyFacts: string[];
  }>;
  unreadableWarnings: string[];
}

export interface CompletenessAuditReport {
  analysisCompleted: boolean;
  allItemsDistributed: boolean;
  generatedPageCount: number;
  distributionRatioPct: number;
  totalImportantFactsCount: number;
  distributedFactsCount: number;
  totalSourceAnchorsCount: number;
  preservedSourceAnchorsCount: number;
  missingItems: string[];
  duplicateSectionsWarning: string[];
  targetPageShortfallWarning?: string;
  unreadableSegmentsWarning?: string;
  catalogTemplateId?: string;
  catalogTemplateName?: string;
  fidelityMode: PosterFidelityMode;
  verifiedAt: string;
}

export interface PosterDeckBlueprint {
  title: string;
  subject: string;
  grade: string;
  stage: string;
  term: string;
  teacherName: string;
  teacherSubtitle: string;
  phonePrimary: string;
  phoneSecondary: string;
  themeId: PosterThemeId;
  includeAnswerKey: boolean;
  edition?: PosterEdition;
  showQrCode?: boolean;
  qrTargetUrl?: string;
  pageSize?: PosterPageSize;
  includeIllustrations?: boolean;
  fidelityMode?: PosterFidelityMode;
  density?: PosterDensityMode;
  catalogTemplateId?: string;
  catalogTemplateName?: string;
  auditReport?: CompletenessAuditReport;
  extractionManifest?: ContentExtractionManifest;
  pages: PosterPage[];
}

export interface PosterLaunchPrefill {
  title: string;
  rawText: string;
  mode: PosterMode;
  themeId?: PosterThemeId;
  subject?: string;
  grade?: string;
  stage?: string;
  sourceLabel?: string;
  departmentId?: string;
  courseId?: string;
  audience?: PosterTargetAudience;
  blueprint?: PosterDeckBlueprint;
  publishedDeckId?: string;
  academicYear?: string;
  system?: string;
  curriculumId?: string;
  curriculumVersionId?: number;
  curriculumSourceIds?: string[];
  designTemplateId?: string;
  fidelityMode?: PosterFidelityMode;
  includeIllustrations?: boolean;
  pageSize?: PosterPageSize;
}

export type PosterTargetAudience = 'all' | 'school' | 'diploma' | 'both';

export interface PublishedPosterDeck {
  id: string;
  title: string;
  subject: string;
  stage: string;
  grade: string;
  system?: string;
  academicYear?: string;
  term: string;
  unit?: string;
  lesson?: string;
  audience: PosterTargetAudience;
  departmentId?: string;
  courseId?: string;
  groupIds?: string[];
  sharedWithStudents: boolean;
  sharedWithDiploma: boolean;
  blueprint: PosterDeckBlueprint;
  pageCount: number;
  curriculumId?: string;
  curriculumVersionId?: number;
  curriculumSourceIds?: string[];
  designTemplateId?: string;
  createdByUid?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt: string;
}

export const POSTER_THEMES: Array<{
  id: PosterThemeId;
  label: string;
  primaryNavy: string;
  secondaryNavy: string;
  gold: string;
  goldLight: string;
  crimson: string;
  skyTop: string;
  skyBottom: string;
}> = [
  {
    id: 'royal_navy_gold',
    label: 'الملكي الكحلي والذهبي (النموذج الرسمي)',
    primaryNavy: '#071B3B',
    secondaryNavy: '#0F2E5C',
    gold: '#D4AF37',
    goldLight: '#FDE68A',
    crimson: '#B91C1C',
    skyTop: '#BAE6FD',
    skyBottom: '#E0F2FE',
  },
  {
    id: 'sky_crimson_gold',
    label: 'السماوي والأحمر التفاعلي (انفوجرافيك الدروس)',
    primaryNavy: '#0B2545',
    secondaryNavy: '#134074',
    gold: '#D99B26',
    goldLight: '#FEF08A',
    crimson: '#C81E1E',
    skyTop: '#93C5FD',
    skyBottom: '#F0F9FF',
  },
  {
    id: 'emerald_azhar',
    label: 'الزمردي الأزهري والذهبي',
    primaryNavy: '#063B2B',
    secondaryNavy: '#0B533D',
    gold: '#D4AF37',
    goldLight: '#FDE68A',
    crimson: '#9F1239',
    skyTop: '#A7F3D0',
    skyBottom: '#ECFDF5',
  },
  {
    id: 'purple_pedagogy',
    label: 'البنفسجي التربوي والذهبي (الدبلومة والتربوي)',
    primaryNavy: '#2E1065',
    secondaryNavy: '#4C1D95',
    gold: '#D4AF37',
    goldLight: '#FDE68A',
    crimson: '#BE123C',
    skyTop: '#DDD6FE',
    skyBottom: '#F5F3FF',
  },
];

export const POSTER_ILLUSTRATION_LABELS: Record<PosterIllustrationKey, string> = {
  globe: 'الكرة الأرضية',
  landmarks: 'أشهر المعالم والأهرامات',
  mountains: 'الجبال والتضاريس',
  plateau: 'الهضاب والصحاري',
  river: 'الأنهار والسهول الفيضية',
  map: 'خريطة العالم والقارات',
  mine: 'المعادن والمناجم',
  energy: 'مصادر الطاقة والشمس والرياح',
  population: 'السكان والكثافة السكانية',
  climate: 'المناخ والنبات الطبيعي',
  water: 'الموارد المائية والشلالات',
  history_scroll: 'مخطوطة التاريخ والبوصلة',
  books: 'الكتب الأكاديمية',
  exam_quill: 'قلم وريشة الامتحان',
  atom: 'العلوم والمفاهيم التربوية',
  classroom: 'الفصل والمعلم',
};
