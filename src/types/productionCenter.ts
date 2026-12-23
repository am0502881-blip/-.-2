import type { QuestionItem } from '../types';
import type { PosterDeckBlueprint } from './poster';

export type ProductionProductType =
  | 'full_notebook'
  | 'comprehensive_summary'
  | 'unit_summary'
  | 'lesson_summary'
  | 'night_revision'
  | 'question_bank'
  | 'diverse_exam'
  | 'answer_key'
  | 'worksheet'
  | 'homework_drill'
  | 'mind_map'
  | 'educational_infographic'
  | 'comparison_table'
  | 'flashcards'
  | 'content_index';

export interface ProductionProductMeta {
  type: ProductionProductType;
  label: string;
  shortDesc: string;
  catalogOutputType:
    | 'master_notebook'
    | 'summary'
    | 'unit_summary'
    | 'lesson_explanation'
    | 'final_revision'
    | 'qa_cards'
    | 'exam'
    | 'worksheet'
    | 'drill'
    | 'mind_map'
    | 'infographic'
    | 'comparison_table'
    | 'content_index';
}

export const PRODUCTION_PRODUCTS_CATALOG: ProductionProductMeta[] = [
  {
    type: 'full_notebook',
    label: '1. مذكرة شرح كاملة',
    shortDesc: 'مذكرة شاملة منظمة مع الأهداف والشرح والتطبيقات والأسئلة.',
    catalogOutputType: 'master_notebook',
  },
  {
    type: 'comprehensive_summary',
    label: '2. ملخص شامل',
    shortDesc: 'تلخيص مركز يجمع كل النقاط الأساسية في جميع الدروس المحددة.',
    catalogOutputType: 'summary',
  },
  {
    type: 'unit_summary',
    label: '3. ملخص وحدة',
    shortDesc: 'تلخيص مخصص لوحدة كاملة مع الخريطة المفاهيمية وأهم المقارنات.',
    catalogOutputType: 'unit_summary',
  },
  {
    type: 'lesson_summary',
    label: '4. ملخص درس',
    shortDesc: 'بطاقة تلخيص سريعة لدرس واحد جاهزة للطباعة والمشاركة.',
    catalogOutputType: 'summary',
  },
  {
    type: 'night_revision',
    label: '5. مراجعة ليلة الامتحان',
    shortDesc: 'تريكات الامتحانات وأهم التوقعات والمقارنات الحاسمة قبل اللجنة.',
    catalogOutputType: 'final_revision',
  },
  {
    type: 'question_bank',
    label: '6. بنك أسئلة',
    shortDesc: 'تجميع أسئلة متنوعة متدرجة الصعوبة ومربوطة بكل درس.',
    catalogOutputType: 'qa_cards',
  },
  {
    type: 'diverse_exam',
    label: '7. امتحانات متنوعة',
    shortDesc: 'نماذج امتحانات متوازنة (نموذج أ / نموذج ب) شاملة كل الأنماط.',
    catalogOutputType: 'exam',
  },
  {
    type: 'answer_key',
    label: '8. نماذج إجابات',
    shortDesc: 'نموذج إجابة رسمي مفصل بالتفسير وتوزيع الدرجات.',
    catalogOutputType: 'qa_cards',
  },
  {
    type: 'worksheet',
    label: '9. أوراق عمل',
    shortDesc: 'أوراق تطبيق صفي وجماعي بأسئلة تفاعلية ومساحات حل.',
    catalogOutputType: 'worksheet',
  },
  {
    type: 'homework_drill',
    label: '10. تدريبات وواجبات',
    shortDesc: 'سلسلة واجبات منزلية متدرجة مع تعليمات التسليم.',
    catalogOutputType: 'drill',
  },
  {
    type: 'mind_map',
    label: '11. خرائط ذهنية',
    shortDesc: 'تفرعات هرمية بصرية لربط المحاور والمفاهيم الأساسية.',
    catalogOutputType: 'mind_map',
  },
  {
    type: 'educational_infographic',
    label: '12. إنفوجرافيك تعليمي',
    shortDesc: 'صفحات إنفوجرافيك متعددة تحفظ الهوية الأصلية وتغطي المحتوى كاملاً.',
    catalogOutputType: 'infographic',
  },
  {
    type: 'comparison_table',
    label: '13. جداول مقارنات',
    shortDesc: 'جداول مقارنة دقيقة (أوجه الشبه والاختلاف، السبب والنتيجة).',
    catalogOutputType: 'comparison_table',
  },
  {
    type: 'flashcards',
    label: '14. بطاقات تعريفات ومصطلحات',
    shortDesc: 'بطاقات س/ج ومصطلحات وتواريخ للمراجعة السريعة.',
    catalogOutputType: 'qa_cards',
  },
  {
    type: 'content_index',
    label: '15. فهارس محتوى',
    shortDesc: 'فهرس تفصيلي للوحدات والدروس والمصادر والمخرجات المرتبطة.',
    catalogOutputType: 'content_index',
  },
];

export type ProductLifecycleStatus = 'draft' | 'reviewed' | 'approved';

export interface NotebookTocItem {
  chapterId: string;
  order: number;
  unit: string;
  lesson: string;
  sectionLabel: string;
}

export interface NotebookChapter {
  id: string;
  curriculumEntryId: string;
  unit: string;
  unitOrder: number;
  lesson: string;
  lessonOrder: number;
  sourceVersionNumber: number;
  title: string;
  markdownContent: string;
  keyPoints: string[];
  definitions?: Array<{ term: string; meaning: string }>;
  comparisons?: Array<{ aspect: string; sideA: string; sideB: string }>;
  questions?: Array<{ prompt: string; answer: string }>;
  sourceIds: string[];
  updatedAt: string;
}

export interface NotebookCompletenessReport {
  totalApprovedLessons: number;
  coveredLessons: number;
  missingLessons: Array<{ id: string; unit: string; lesson: string; reason: string }>;
  unprocessedLibraryItems: Array<{ id: string; title: string; unit?: string; lesson?: string }>;
  duplicateWarnings: string[];
  conflictWarnings: string[];
  checkedAt: string;
  verifiedComplete: boolean;
}

export interface NotebookVersionSnapshot {
  versionNumber: number;
  chaptersCount: number;
  completenessPct: number;
  summaryNote: string;
  chaptersSnapshot: NotebookChapter[];
  createdAt: string;
  createdByUid?: string;
}

export interface CurriculumNotebook {
  id: string;
  curriculumKey: string;
  title: string;
  academicYear: string;
  educationSystem: string;
  branch?: string;
  stage: string;
  grade: string;
  term: string;
  subject: string;
  tocItems?: NotebookTocItem[];
  chapters: NotebookChapter[];
  completenessPct: number;
  completenessReport?: NotebookCompletenessReport;
  activeVersionNumber: number;
  versions: NotebookVersionSnapshot[];
  designTemplateId?: string;
  status: 'draft' | 'needs_update' | 'reviewed' | 'approved';
  approvedAt?: string;
  approvedByUid?: string;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedProductVersionSnapshot {
  versionNumber: number;
  title: string;
  markdownBody?: string;
  summaryNote: string;
  createdAt: string;
  createdByUid?: string;
}

export interface GeneratedContentProduct {
  id: string;
  productType: ProductionProductType;
  title: string;
  academicYear: string;
  educationSystem: string;
  branch?: string;
  stage: string;
  grade: string;
  term?: string;
  subject: string;
  unit?: string;
  lesson?: string;
  status: ProductLifecycleStatus;
  markdownBody?: string;
  structuredPayload?: {
    posterBlueprint?: PosterDeckBlueprint;
    comparisonColumns?: string[];
    comparisonRows?: string[][];
    flashcards?: Array<{ front: string; back: string; tag?: string }>;
    mindMapBranches?: Array<{ title: string; children: string[] }>;
    questions?: Array<QuestionItem & { correctAnswer: string; explanation?: string }>;
    indexEntries?: Array<{ unit: string; lesson: string; topics: string[]; status: string }>;
  };
  designTemplateId?: string;
  sourceLessonIds: string[];
  sourceLibraryItemIds?: string[];
  sourceVersionMap?: Record<string, number>;
  needsUpdate: boolean;
  impactReason?: string;
  impactDetectedAt?: string;
  sharedWithStudents?: boolean;
  activeVersionNumber: number;
  versions: GeneratedProductVersionSnapshot[];
  approvedAt?: string;
  approvedByUid?: string;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export type ProductionJobStatus =
  | 'جديد'
  | 'قيد التحليل'
  | 'يحتاج مراجعة'
  | 'قيد الإنتاج'
  | 'مكتمل'
  | 'معتمد'
  | 'فشل';

export interface ProductionJob {
  id: string;
  jobType: string;
  title: string;
  stage?: string;
  grade?: string;
  subject?: string;
  unit?: string;
  lesson?: string;
  status: ProductionJobStatus;
  progressPct: number;
  errorReason?: string;
  resultEntityId?: string;
  resultEntityType?: string;
  payload?: Record<string, unknown>;
  retryCount?: number;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClassificationPreference {
  id: string;
  keywordSignature: string;
  stage: string;
  grade: string;
  system: string;
  subject: string;
  unit?: string;
  lesson?: string;
  contentType?: string;
  usageCount: number;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiWorkflowAutomationConfig {
  autoClassifyOnInput: boolean;
  autoMergeCurriculum: boolean;
  autoFlagMasterNotebookOnChange: boolean;
  autoSuggestInfographics: boolean;
  autoSuggestExams: boolean;
  requireTeacherApprovalBeforePublish: boolean;
  certaintyThresholdPct: number; // default 75
}

export const DEFAULT_AI_WORKFLOW_CONFIG: AiWorkflowAutomationConfig = {
  autoClassifyOnInput: true,
  autoMergeCurriculum: true,
  autoFlagMasterNotebookOnChange: true,
  autoSuggestInfographics: true,
  autoSuggestExams: true,
  requireTeacherApprovalBeforePublish: true,
  certaintyThresholdPct: 75,
};

export interface IdentityPrintConfig {
  brandTitle: string; // Locked default: 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜
  phones: string[]; // ['01069128848', '01120296310']
  showCoverLogo: boolean;
  showCoverTeacherPhoto: boolean;
  showCoverSignature: boolean;
  showCoverStamp: boolean;
  showInnerHeader: boolean;
  showInnerFooter: boolean;
  showInnerLogo: boolean;
  showInnerStamp: boolean;
  watermarkText?: string;
  customTagline?: string;
}

export const DEFAULT_IDENTITY_PRINT_CONFIG: IdentityPrintConfig = {
  brandTitle: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
  phones: ['01069128848', '01120296310'],
  showCoverLogo: true,
  showCoverTeacherPhoto: true,
  showCoverSignature: true,
  showCoverStamp: true,
  showInnerHeader: true,
  showInnerFooter: true,
  showInnerLogo: false,
  showInnerStamp: false,
  watermarkText: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
  customTagline: 'المنصة التعليمية والإدارية الذكية',
};

export type LegacyAuditCategory =
  | 'uncategorized_library_item'
  | 'unlinked_curriculum'
  | 'empty_or_short_lesson'
  | 'duplicate_content'
  | 'unsummarized_source'
  | 'exam_missing_answer_key'
  | 'infographic_candidate'
  | 'stale_notebook';

export interface LegacyAuditIssue {
  id: string;
  category: LegacyAuditCategory;
  severity: 'high' | 'medium' | 'low';
  entityType: 'libraryItem' | 'curriculumEntry' | 'exam' | 'curriculumNotebook';
  entityId: string;
  title: string;
  detail: string;
  suggestedActionLabel: string;
  metadata?: {
    stage?: string;
    grade?: string;
    subject?: string;
    unit?: string;
    lesson?: string;
    curriculumKey?: string;
  };
}

export interface LegacyAuditReport {
  scannedAt: string;
  summary: {
    totalScanned: number;
    issuesCount: number;
    uncategorizedCount: number;
    unlinkedCount: number;
    incompleteCount: number;
    duplicateCount: number;
    unsummarizedCount: number;
    missingKeysCount: number;
    infographicCandidatesCount: number;
    staleNotebooksCount: number;
  };
  issues: LegacyAuditIssue[];
}

export interface UnifiedSearchHit {
  id: string;
  sourceType: 'library' | 'curriculum' | 'notebook' | 'product' | 'question' | 'exam' | 'poster';
  sourceTypeLabel: string;
  title: string;
  subtitle: string;
  snippet: string;
  stage?: string;
  grade?: string;
  subject?: string;
  unit?: string;
  lesson?: string;
  matchedScore: number;
}
