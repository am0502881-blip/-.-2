export type CurriculumWorkflowStatus =
  | 'جديد'
  | 'قيد البحث'
  | 'تم العثور على مصدر'
  | 'تم تحميل الملف'
  | 'تم استخراج النص'
  | 'يحتاج مراجعة'
  | 'توجد اختلافات مع النسخة السابقة'
  | 'معتمد'
  | 'غير مكتمل'
  | 'تعذر العثور على الملف'
  | 'مؤرشف';

export const ALL_CURRICULUM_STATUSES: CurriculumWorkflowStatus[] = [
  'جديد',
  'قيد البحث',
  'تم العثور على مصدر',
  'تم تحميل الملف',
  'تم استخراج النص',
  'يحتاج مراجعة',
  'توجد اختلافات مع النسخة السابقة',
  'معتمد',
  'غير مكتمل',
  'تعذر العثور على الملف',
  'مؤرشف',
];

export type CurriculumApprovalStatus =
  | 'pending_review'
  | 'approved'
  | 'needs_revision'
  | 'rejected'
  | 'archived';

export type CurriculumSourceTier =
  | 'official_moe'
  | 'official_azhar'
  | 'trusted_edu'
  | 'manual_upload';

export interface CurriculumSourceItem {
  id: string;
  title: string;
  url: string;
  domain: string;
  tier: CurriculumSourceTier;
  fileType: 'pdf' | 'html' | 'docx' | 'text' | 'manual';
  reliabilityScore: number; // 0..100
  fetchedAt: string;
  status: 'found' | 'downloaded' | 'extracted' | 'missing' | 'failed';
  checksum?: string;
  excerpt?: string;
  notes?: string;
}

export interface CurriculumDiffReport {
  previousVersionNumber: number;
  hasChanges: boolean;
  addedConcepts: string[];
  removedConcepts: string[];
  changedFields: string[];
  textSimilarityPct: number;
  summary: string;
}

export interface CurriculumVersionSnapshot {
  versionNumber: number;
  academicYear: string;
  educationSystem: string;
  branch?: string;
  stage: string;
  grade: string;
  term: string;
  subject: string;
  unit: string;
  lesson: string;
  summary: string;
  objectives: string[];
  keyConcepts: string[];
  extractedText: string;
  sourcesCount: number;
  diffSummary?: string;
  createdAt: string;
  createdByUid?: string;
  createdByName?: string;
  isApprovedSnapshot: boolean;
}

export interface CurriculumPendingDraft {
  summary: string;
  objectives: string[];
  keyConcepts: string[];
  extractedText: string;
  sources: CurriculumSourceItem[];
  detectedAt: string;
  searchNotes?: string;
}

export interface CurriculumEntry {
  id: string;
  academicYear: string;
  educationSystem: string;
  branch?: string;
  stage: string;
  grade: string;
  term: string;
  subject: string;
  unit: string;
  unitOrder?: number;
  lesson: string;
  lessonOrder: number;
  summary: string;
  objectives: string[];
  keyConcepts: string[];
  extractedText: string;
  sources: CurriculumSourceItem[];
  status: CurriculumWorkflowStatus;
  approvalStatus: CurriculumApprovalStatus;
  approvedForOutputs: boolean;
  pendingDraft?: CurriculumPendingDraft;
  diffReport?: CurriculumDiffReport;
  activeVersionNumber: number;
  versions: CurriculumVersionSnapshot[];
  reviewNotes?: string;
  missingReason?: string;
  lastCheckedAt?: string;
  approvedAt?: string;
  approvedByUid?: string;
  approvedByName?: string;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CurriculumSyncRun {
  id: string;
  academicYear: string;
  educationSystem: string;
  stage?: string;
  grade?: string;
  subject?: string;
  foundCount: number;
  missingCount: number;
  diffCount: number;
  status: 'completed' | 'partial' | 'failed';
  notes: string;
  sourcesChecked: string[];
  createdByUid?: string;
  createdAt: string;
}

export interface CurriculumScheduleConfig {
  enabled: boolean;
  intervalDays: 7 | 14 | 30 | 90;
  lastAutoRunAt?: string;
  nextPlannedRunAt?: string;
  defaultAcademicYear: string;
  autoFlagDiffsOnly: boolean;
}

export const DEFAULT_CURRICULUM_SCHEDULE: CurriculumScheduleConfig = {
  enabled: false,
  intervalDays: 30,
  defaultAcademicYear: '2026 / 2027',
  autoFlagDiffsOnly: true,
};

export const CURRICULUM_EDUCATION_SYSTEMS = [
  'التعليم العام',
  'التعليم الأزهري',
  'نظام البكالوريا المصرية',
  'البكالوريا الأزهرية',
  'الدبلومة التربوية',
] as const;

export const CURRICULUM_BRANCHES = [
  'عام',
  'علمي',
  'أدبي',
  'علمي علوم',
  'علمي رياضة',
  'شعبة متخصصة',
] as const;

export const CURRICULUM_TERMS = [
  'الترم الأول',
  'الترم الثاني',
  'العام الكامل',
] as const;

export const DEFAULT_ACADEMIC_YEARS = [
  '2025 / 2026',
  '2026 / 2027',
  '2027 / 2028',
] as const;

export const CURRICULUM_STAGES_TREE: Array<{
  stage: string;
  grades: string[];
}> = [
  {
    stage: 'المرحلة الابتدائية',
    grades: [
      'الصف الأول الابتدائي',
      'الصف الثاني الابتدائي',
      'الصف الثالث الابتدائي',
      'الصف الرابع الابتدائي',
      'الصف الخامس الابتدائي',
      'الصف السادس الابتدائي',
    ],
  },
  {
    stage: 'المرحلة الإعدادية',
    grades: [
      'الصف الأول الإعدادي',
      'الصف الثاني الإعدادي',
      'الصف الثالث الإعدادي',
    ],
  },
  {
    stage: 'المرحلة الثانوية',
    grades: [
      'الصف الأول الثانوي',
      'الصف الثاني الثانوي',
      'الصف الثالث الثانوي',
    ],
  },
  {
    stage: 'رياض الأطفال (KG)',
    grades: ['KG 1 (المستوى الأول)', 'KG 2 (المستوى الثاني)'],
  },
  {
    stage: 'الدبلومة التربوية (التربوي)',
    grades: [
      'الدبلومة التربوية العامة (نظام السنة الواحدة)',
      'الدبلومة التربوية التخصصية / المهنية',
      'دبلومة تربوية - مسار التربوي والأساليب',
    ],
  },
];

export const CURRICULUM_SYSTEM_COMPATIBILITY: Record<string, string[]> = {
  'التعليم العام': ['رياض الأطفال (KG)', 'المرحلة الابتدائية', 'المرحلة الإعدادية', 'المرحلة الثانوية'],
  'التعليم الأزهري': ['رياض الأطفال (KG)', 'المرحلة الابتدائية', 'المرحلة الإعدادية', 'المرحلة الثانوية'],
  'نظام البكالوريا المصرية': ['المرحلة الثانوية'],
  'البكالوريا الأزهرية': ['المرحلة الثانوية'],
  'الدبلومة التربوية': ['الدبلومة التربوية (التربوي)'],
};

export const CURRICULUM_SUBJECTS_CATALOG: string[] = [
  'اللغة العربية',
  'الدراسات الاجتماعية',
  'التاريخ',
  'الجغرافيا',
  'التربية الدينية الإسلامية',
  'الفلسفة والمنطق',
  'علم النفس والاجتماع',
  'اللغة الإنجليزية',
  'الرياضيات',
  'العلوم',
  'الفقه والحديث والتفسير (أزهري)',
  'النحو والصرف والبلاغة (أزهري)',
  'التربوي',
];

export interface CurriculumLineageRef {
  academicYear?: string;
  curriculumId?: string;
  curriculumVersionId?: number;
  curriculumSourceIds?: string[];
  designTemplateId?: string;
}
