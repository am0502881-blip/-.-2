import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Cpu,
  Edit3,
  FileDown,
  FileText,
  History,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Palette,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { formatUserError, safeParseJsonResponse } from '../lib/clipboard';
import { downloadEducationalWordDocx } from '../lib/wordExport';
import { printArabicA4Document } from '../lib/arabicPdfPrint';
import {
  ALL_GRADES,
  GRADES_BY_STAGE,
  STAGES,
  SUBJECTS,
  SYSTEMS,
  type LibraryItem,
  type PlatformSettings,
  type StageType,
} from '../types';
import {
  CURRICULUM_TERMS,
  DEFAULT_ACADEMIC_YEARS,
  type CurriculumEntry,
} from '../types/curriculum';
import {
  CATALOG_OUTPUT_TYPE_LABELS,
  type DesignCatalogTemplate,
} from '../types/designCatalog';
import type { PosterLaunchPrefill } from '../types/poster';
import {
  DEFAULT_AI_WORKFLOW_CONFIG,
  DEFAULT_IDENTITY_PRINT_CONFIG,
  PRODUCTION_PRODUCTS_CATALOG,
  type AiWorkflowAutomationConfig,
  type CurriculumNotebook,
  type GeneratedContentProduct,
  type IdentityPrintConfig,
  type ProductionJob,
  type ProductionProductType,
} from '../types/productionCenter';
import {
  approveCurriculumNotebook,
  approveGeneratedProduct,
  buildCurriculumKey,
  computeNotebookCompleteness,
  deleteCurriculumNotebookById,
  deleteGeneratedProductById,
  deleteProductionJobById,
  makeId,
  saveCurriculumNotebook,
  saveGeneratedProduct,
  savePlatformSettings,
  saveProductionJob,
} from '../services/platformService';
import { ConfirmModal } from './TeacherBrand';
import { GoogleAiAuditPanel } from './GoogleAIAssistantBar';

interface QuotaStatusInfo {
  dateKey: string;
  requestsToday: number;
  fallbackCallsToday: number;
  freeTierLimitHint: number;
  isCoolingDown: boolean;
  retryAfterSec: number;
  primaryModel: string;
  fallbackModel: string;
  lastErrorMessage: string;
}

export interface ProductionCenterViewProps {
  settings: PlatformSettings;
  curriculumEntries: CurriculumEntry[];
  libraryItems: LibraryItem[];
  designCatalog: DesignCatalogTemplate[];
  curriculumNotebooks: CurriculumNotebook[];
  generatedProducts: GeneratedContentProduct[];
  productionJobs: ProductionJob[];
  initialPrefill?: {
    stage?: string;
    grade?: string;
    subject?: string;
    system?: string;
  } | null;
  onClearPrefill?: () => void;
  readOnlyDemo?: boolean;
  onPatchLocalState?: (patch: {
    settings?: PlatformSettings;
    curriculumNotebooks?: CurriculumNotebook[];
    generatedProducts?: GeneratedContentProduct[];
    productionJobs?: ProductionJob[];
  }) => void;
  onRefresh: () => Promise<void>;
  onLaunchPoster: (prefill: PosterLaunchPrefill) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type CenterTab = 'notebooks' | 'factory' | 'jobs' | 'automation';

export const ProductionCenterView: React.FC<ProductionCenterViewProps> = ({
  settings,
  curriculumEntries,
  libraryItems,
  designCatalog,
  curriculumNotebooks,
  generatedProducts,
  productionJobs,
  initialPrefill,
  onClearPrefill,
  readOnlyDemo = false,
  onPatchLocalState,
  onRefresh,
  onLaunchPoster,
  notify,
}) => {
  const [activeTab, setActiveTab] = useState<CenterTab>('notebooks');

  // Track selectors shared across tabs
  const stageOptions = useMemo(
    () => Array.from(new Set([...STAGES, ...(settings.stages || [])])),
    [settings.stages]
  );
  const subjectOptions = useMemo(
    () =>
      Array.from(
        new Set([...(settings.subjects && settings.subjects.length ? settings.subjects : SUBJECTS)])
      ),
    [settings.subjects]
  );
  const systemOptions = useMemo(
    () => Array.from(new Set([...SYSTEMS, ...(settings.customEducationSystems || [])])),
    [settings.customEducationSystems]
  );
  const yearOptions = useMemo(
    () =>
      Array.from(
        new Set([...(settings.academicYears || []), ...DEFAULT_ACADEMIC_YEARS].filter(Boolean))
      ),
    [settings.academicYears]
  );

  const [nbYear, setNbYear] = useState<string>(yearOptions[0] || DEFAULT_ACADEMIC_YEARS[0]);
  const [nbSystem, setNbSystem] = useState<string>(systemOptions[0] || 'التربية والتعليم');
  const [nbStage, setNbStage] = useState<string>(stageOptions[1] || stageOptions[0] || 'المرحلة الإعدادية');
  const [nbGrade, setNbGrade] = useState<string>(
    (GRADES_BY_STAGE[stageOptions[1] as StageType] || ALL_GRADES)[0]
  );
  const [nbTerm, setNbTerm] = useState<string>(CURRICULUM_TERMS[0]);
  const [nbSubject, setNbSubject] = useState<string>(subjectOptions[0] || 'اللغة العربية');
  const [nbTitle, setNbTitle] = useState<string>('');
  const [nbTemplateId, setNbTemplateId] = useState<string>('');
  const [buildingNotebook, setBuildingNotebook] = useState(false);
  const [selectedNotebookId, setSelectedNotebookId] = useState<string>(
    curriculumNotebooks[0]?.id || ''
  );
  const [activeChapterId, setActiveChapterId] = useState<string>('');
  const [deleteNotebookTarget, setDeleteNotebookTarget] = useState<CurriculumNotebook | null>(null);

  // 15-Product Factory State
  const [selectedProductType, setSelectedProductType] =
    useState<ProductionProductType>('comprehensive_summary');
  const [factoryTitle, setFactoryTitle] = useState<string>('');
  const [selectedCurriculumIds, setSelectedCurriculumIds] = useState<string[]>([]);
  const [selectedLibIds, setSelectedLibIds] = useState<string[]>([]);
  const [factoryTemplateId, setFactoryTemplateId] = useState<string>('');
  const [customNotesText, setCustomNotesText] = useState<string>('');
  const [generatingProduct, setGeneratingProduct] = useState(false);
  const [activeProductId, setActiveProductId] = useState<string>(generatedProducts[0]?.id || '');
  const [editingMarkdown, setEditingMarkdown] = useState<string>('');
  const [editingTitle, setEditingTitle] = useState<string>('');
  const [productStatusFilter, setProductStatusFilter] = useState<'all' | 'draft' | 'reviewed' | 'approved' | 'needs_update'>('all');
  const [deleteProductTarget, setDeleteProductTarget] = useState<GeneratedContentProduct | null>(null);

  // Jobs & Free-Tier Quota Monitor State
  const [jobStatusFilter, setJobStatusFilter] = useState<string>('all');
  const [quotaStatus, setQuotaStatus] = useState<QuotaStatusInfo | null>(null);
  const [quotaLoading, setQuotaLoading] = useState(false);

  // Automation & Print Identity State
  const [aiWorkflowForm, setAiWorkflowForm] = useState<AiWorkflowAutomationConfig>(() => ({
    ...DEFAULT_AI_WORKFLOW_CONFIG,
    ...(settings.aiWorkflowConfig || {}),
  }));
  const [identityForm, setIdentityForm] = useState<IdentityPrintConfig>(() => ({
    ...DEFAULT_IDENTITY_PRINT_CONFIG,
    ...(settings.identityPrintConfig || {}),
  }));
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setAiWorkflowForm({
      ...DEFAULT_AI_WORKFLOW_CONFIG,
      ...(settings.aiWorkflowConfig || {}),
    });
    setIdentityForm({
      ...DEFAULT_IDENTITY_PRINT_CONFIG,
      ...(settings.identityPrintConfig || {}),
    });
  }, [settings.aiWorkflowConfig, settings.identityPrintConfig]);

  useEffect(() => {
    if (!initialPrefill) return;
    if (initialPrefill.stage) setNbStage(initialPrefill.stage);
    if (initialPrefill.grade) setNbGrade(initialPrefill.grade);
    if (initialPrefill.subject) setNbSubject(initialPrefill.subject);
    if (initialPrefill.system) setNbSystem(initialPrefill.system);
    onClearPrefill?.();
  }, [initialPrefill, onClearPrefill]);

  useEffect(() => {
    if (!selectedNotebookId && curriculumNotebooks.length > 0) {
      setSelectedNotebookId(curriculumNotebooks[0].id);
    }
  }, [curriculumNotebooks, selectedNotebookId]);

  const activeNotebook = useMemo(
    () => curriculumNotebooks.find((n) => n.id === selectedNotebookId) || curriculumNotebooks[0] || null,
    [curriculumNotebooks, selectedNotebookId]
  );

  useEffect(() => {
    if (activeNotebook?.chapters?.length) {
      if (!activeChapterId || !activeNotebook.chapters.some((c) => c.id === activeChapterId)) {
        setActiveChapterId(activeNotebook.chapters[0].id);
      }
    } else {
      setActiveChapterId('');
    }
  }, [activeNotebook, activeChapterId]);

  const activeProduct = useMemo(
    () => generatedProducts.find((p) => p.id === activeProductId) || null,
    [generatedProducts, activeProductId]
  );

  useEffect(() => {
    if (activeProduct) {
      setEditingMarkdown(activeProduct.markdownBody || '');
      setEditingTitle(activeProduct.title || '');
    }
  }, [activeProduct]);

  const fetchQuotaStatus = useCallback(async () => {
    setQuotaLoading(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/usage-status', { headers });
      const parsed = await safeParseJsonResponse<{ ok?: boolean; status?: QuotaStatusInfo }>(resp);
      if (resp.ok && parsed?.status) {
        setQuotaStatus(parsed.status);
      }
    } catch {
      // ignore offline
    } finally {
      setQuotaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'jobs') {
      void fetchQuotaStatus();
    }
  }, [activeTab, fetchQuotaStatus]);

  // Track-filtered curriculum entries & library items
  const trackEntries = useMemo(
    () =>
      curriculumEntries.filter(
        (e) =>
          (!nbStage || e.stage === nbStage) &&
          (!nbGrade || e.grade === nbGrade) &&
          (!nbSubject || e.subject === nbSubject)
      ),
    [curriculumEntries, nbStage, nbGrade, nbSubject]
  );

  const trackLibraryItems = useMemo(
    () =>
      libraryItems.filter(
        (i) => (!nbGrade || i.grade === nbGrade) && (!nbSubject || i.subject === nbSubject)
      ),
    [libraryItems, nbGrade, nbSubject]
  );

  const liveCompleteness = useMemo(() => {
    if (!activeNotebook) return null;
    return computeNotebookCompleteness({
      notebook: activeNotebook,
      curriculumEntries,
      libraryItems,
    });
  }, [activeNotebook, curriculumEntries, libraryItems]);

  const selectedProductMeta = useMemo(
    () =>
      PRODUCTION_PRODUCTS_CATALOG.find((p) => p.type === selectedProductType) ||
      PRODUCTION_PRODUCTS_CATALOG[0],
    [selectedProductType]
  );

  const handleBuildOrUpdateNotebook = async (forceRebuildAll = false) => {
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط دون تعديل.');
      return;
    }
    const entriesPool =
      trackEntries.length > 0
        ? trackEntries
        : curriculumEntries.filter((e) => e.subject === nbSubject);
    if (entriesPool.length === 0) {
      notify(
        'error',
        'لا توجد دروس مسجلة لهذا المسار في مركز المناهج أو المكتبة المركزية بعد. أضف دروساً أولاً ليتم بناء المذكرة.'
      );
      return;
    }

    const curriculumKey = buildCurriculumKey({
      academicYear: nbYear,
      educationSystem: nbSystem,
      stage: nbStage,
      grade: nbGrade,
      term: nbTerm,
      subject: nbSubject,
    });

    const existingNotebook =
      curriculumNotebooks.find((n) => n.curriculumKey === curriculumKey) ||
      (activeNotebook &&
      activeNotebook.grade === nbGrade &&
      activeNotebook.subject === nbSubject
        ? activeNotebook
        : null);

    const chosenTemplate = designCatalog.find((t) => t.id === nbTemplateId) || null;
    const now = new Date().toISOString();
    const jobId = makeId('job');
    setBuildingNotebook(true);

    try {
      const runningJob: ProductionJob = {
        id: jobId,
        jobType: 'master_notebook_build',
        title: `${existingNotebook ? 'تحديث تراكمي للمذكرة' : 'بناء المذكرة الرئيسية'}: ${nbSubject} (${nbGrade})`,
        stage: nbStage,
        grade: nbGrade,
        subject: nbSubject,
        status: 'قيد الإنتاج',
        progressPct: 35,
        createdAt: now,
        updatedAt: now,
      };
      await saveProductionJob(runningJob).catch(() => {});

      const headers = await getAuthHeader();
      const resp = await fetch('/api/curriculum/notebook/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          curriculumKey,
          title: nbTitle.trim() || `المذكرة الرئيسية — ${nbSubject} (${nbGrade})`,
          academicYear: nbYear,
          educationSystem: nbSystem,
          stage: nbStage,
          grade: nbGrade,
          term: nbTerm,
          subject: nbSubject,
          entries: entriesPool,
          existingNotebook,
          designTemplate: chosenTemplate,
          libraryItemsCount: trackLibraryItems.length,
          forceRebuildAll,
        }),
      });

      const parsed = await safeParseJsonResponse<{
        ok?: boolean;
        notebook?: CurriculumNotebook;
        quotaStatus?: QuotaStatusInfo;
        error?: string;
      }>(resp);

      if (parsed?.quotaStatus) setQuotaStatus(parsed.quotaStatus);

      if (!resp.ok || !parsed?.notebook) {
        await saveProductionJob({
          ...runningJob,
          status: 'فشل',
          progressPct: 0,
          errorReason: parsed?.error || 'تعذر بناء المذكرة الرئيسية',
        }).catch(() => {});
        notify('error', parsed?.error || 'تعذر بناء أو تحديث المذكرة الرئيسية.');
        return;
      }

      const saved = await saveCurriculumNotebook(parsed.notebook, {
        summaryNote: forceRebuildAll
          ? 'إعادة بناء كاملة من الدروس المعتمدة'
          : `دمج تراكمي (${parsed.notebook.chapters.length} فصلاً · تغطية ${parsed.notebook.completenessPct}%)`,
      });

      await saveProductionJob({
        ...runningJob,
        status: 'مكتمل',
        progressPct: 100,
        resultEntityId: saved.id,
        resultEntityType: 'curriculumNotebook',
      }).catch(() => {});

      const nextList = [saved, ...curriculumNotebooks.filter((n) => n.id !== saved.id)];
      onPatchLocalState?.({ curriculumNotebooks: nextList });
      setSelectedNotebookId(saved.id);
      if (saved.chapters[0]) setActiveChapterId(saved.chapters[0].id);
      notify(
        'success',
        `تم تحديث المذكرة الرئيسية (${saved.chapters.length} فصلاً — تغطية ${saved.completenessPct}%).`
      );
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'حدث خطأ أثناء بناء المذكرة الرئيسية.'));
    } finally {
      setBuildingNotebook(false);
    }
  };

  const handleApproveNotebook = async (nb: CurriculumNotebook) => {
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
      return;
    }
    try {
      const approved = await approveCurriculumNotebook(nb);
      onPatchLocalState?.({
        curriculumNotebooks: curriculumNotebooks.map((n) => (n.id === approved.id ? approved : n)),
      });
      notify('success', `تم اعتماد "${approved.title}" بنجاح وجاهزة للطباعة والتصدير.`);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر اعتماد المذكرة.'));
    }
  };

  const handleRestoreNotebookVersion = async (nb: CurriculumNotebook, versionNumber: number) => {
    if (readOnlyDemo) return;
    const snap = nb.versions.find((v) => v.versionNumber === versionNumber);
    if (!snap) return;
    try {
      const updated = await saveCurriculumNotebook(
        {
          ...nb,
          chapters: snap.chaptersSnapshot,
          completenessPct: snap.completenessPct,
          status: 'reviewed',
        },
        { summaryNote: `استعادة من الإصدار v${versionNumber}` }
      );
      onPatchLocalState?.({
        curriculumNotebooks: curriculumNotebooks.map((n) => (n.id === updated.id ? updated : n)),
      });
      notify('success', `تمت استعادة المذكرة من الإصدار v${versionNumber}.`);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر استعادة الإصدار.'));
    }
  };

  const handleExportNotebookWord = async (nb: CurriculumNotebook) => {
    try {
      const tpl = designCatalog.find((t) => t.id === nb.designTemplateId);
      await downloadEducationalWordDocx({
        fileName: `${nb.title}.docx`,
        title: nb.title,
        subtitle: `${nb.educationSystem} · ${nb.term}`,
        stage: nb.stage,
        grade: nb.grade,
        subject: nb.subject,
        academicYear: nb.academicYear,
        tocItems: (nb.tocItems || []).map((t) => `${t.unit} — ${t.lesson}`),
        sections: (nb.chapters || []).map((ch) => ({
          heading: `${ch.unit} — ${ch.lesson}`,
          body: ch.markdownContent || '',
          keyPoints: ch.keyPoints || [],
          tableHeaders: ch.comparisons?.length ? ['وجه المقارنة', 'الطرف الأول', 'الطرف الثاني'] : undefined,
          tableRows: ch.comparisons?.length
            ? ch.comparisons.map((c) => [c.aspect, c.sideA, c.sideB])
            : undefined,
        })),
        identity: identityForm,
        primaryHex: tpl?.visualRules?.primaryHex,
        accentHex: tpl?.visualRules?.accentHex,
      });
      notify('success', 'تم تحميل المذكرة كملف Word قابل للتعديل بنجاح.');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تصدير المذكرة إلى Word.'));
    }
  };

  const handlePrintNotebookPdf = (nb: CurriculumNotebook) => {
    const tpl = designCatalog.find((t) => t.id === nb.designTemplateId);
    printArabicA4Document({
      title: nb.title,
      subtitle: `${nb.educationSystem} · ${nb.term} · تغطية ${nb.completenessPct}%`,
      stage: nb.stage,
      grade: nb.grade,
      subject: nb.subject,
      academicYear: nb.academicYear,
      tocItems: (nb.tocItems || []).map((t) => `${t.unit} — ${t.lesson}`),
      sections: (nb.chapters || []).map((ch) => ({
        heading: `${ch.unit} — ${ch.lesson}`,
        body: ch.markdownContent || '',
        keyPoints: ch.keyPoints || [],
        tableHeaders: ch.comparisons?.length ? ['وجه المقارنة', 'الطرف الأول', 'الطرف الثاني'] : undefined,
        tableRows: ch.comparisons?.length
          ? ch.comparisons.map((c) => [c.aspect, c.sideA, c.sideB])
          : undefined,
      })),
      identity: identityForm,
      primaryHex: tpl?.visualRules?.primaryHex,
      accentHex: tpl?.visualRules?.accentHex,
    });
  };

  // 15-Product Factory Actions
  const buildCombinedSourceForFactory = (
    curIds: string[],
    libIds: string[],
    extraNotes: string
  ): { combinedText: string; firstMeta: { stage: string; grade: string; system: string; subject: string; unit?: string; lesson?: string; year: string } } => {
    const pickedCur = curriculumEntries.filter((c) => curIds.includes(c.id));
    const pickedLib = libraryItems.filter((l) => libIds.includes(l.id));
    const parts: string[] = [];

    for (const c of pickedCur) {
      parts.push(
        `【درس منهجي: ${c.unit} — ${c.lesson}】\n${c.summary || ''}\n${c.extractedText || ''}`
      );
    }
    for (const l of pickedLib) {
      parts.push(
        `【مصدر مكتبة: ${l.title} (${l.unit || ''} / ${l.lesson || ''})】\n${l.description || ''}\n${l.extractedText || ''}`
      );
    }
    if (extraNotes.trim()) {
      parts.push(`【ملاحظات ومحتوى إضافي من المعلم】\n${extraNotes.trim()}`);
    }

    const firstC = pickedCur[0];
    const firstL = pickedLib[0];
    return {
      combinedText: parts.join('\n\n---\n\n'),
      firstMeta: {
        stage: firstC?.stage || firstL?.stage || nbStage,
        grade: firstC?.grade || firstL?.grade || nbGrade,
        system: firstC?.educationSystem || firstL?.system || nbSystem,
        subject: firstC?.subject || firstL?.subject || nbSubject,
        unit:
          pickedCur.length === 1
            ? firstC?.unit
            : pickedLib.length === 1
            ? firstL?.unit
            : undefined,
        lesson:
          pickedCur.length === 1
            ? firstC?.lesson
            : pickedLib.length === 1
            ? firstL?.lesson
            : undefined,
        year: firstC?.academicYear || firstL?.academicYear || nbYear,
      },
    };
  };

  const handleGenerateProduct = async (resyncTarget?: GeneratedContentProduct) => {
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
      return;
    }

    const useCurIds = resyncTarget ? resyncTarget.sourceLessonIds : selectedCurriculumIds;
    const useLibIds = resyncTarget ? resyncTarget.sourceLibraryItemIds || [] : selectedLibIds;
    const prodType = resyncTarget ? resyncTarget.productType : selectedProductType;
    const prodMeta =
      PRODUCTION_PRODUCTS_CATALOG.find((p) => p.type === prodType) || selectedProductMeta;

    const { combinedText, firstMeta } = buildCombinedSourceForFactory(
      useCurIds,
      useLibIds,
      resyncTarget ? '' : customNotesText
    );

    if (combinedText.trim().length < 25) {
      notify('error', 'اختر درساً من المنهج أو مصدراً من المكتبة أو الصق نصاً لتوليد المخرج.');
      return;
    }

    const chosenTitle =
      resyncTarget?.title ||
      factoryTitle.trim() ||
      `${prodMeta.label.replace(/^\d+\.\s*/, '')} — ${firstMeta.lesson || firstMeta.subject} (${firstMeta.grade})`;

    const template =
      designCatalog.find((t) => t.id === (resyncTarget?.designTemplateId || factoryTemplateId)) ||
      null;

    const now = new Date().toISOString();
    const jobId = makeId('job');
    setGeneratingProduct(true);

    try {
      const job: ProductionJob = {
        id: jobId,
        jobType: `product_${prodType}`,
        title: `إنتاج ${prodMeta.label.replace(/^\d+\.\s*/, '')}: ${chosenTitle}`,
        stage: firstMeta.stage,
        grade: firstMeta.grade,
        subject: firstMeta.subject,
        unit: firstMeta.unit,
        lesson: firstMeta.lesson,
        status: 'قيد الإنتاج',
        progressPct: 30,
        createdAt: now,
        updatedAt: now,
      };
      await saveProductionJob(job).catch(() => {});

      const headers = await getAuthHeader();
      const resp = await fetch('/api/production/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          productType: prodType,
          title: chosenTitle,
          stage: firstMeta.stage,
          grade: firstMeta.grade,
          educationSystem: firstMeta.system,
          subject: firstMeta.subject,
          unit: firstMeta.unit,
          lesson: firstMeta.lesson,
          combinedSourceText: combinedText,
          designTemplate: template,
        }),
      });

      const parsed = await safeParseJsonResponse<{
        ok?: boolean;
        markdownBody?: string;
        structuredPayload?: GeneratedContentProduct['structuredPayload'];
        quotaStatus?: QuotaStatusInfo;
        error?: string;
      }>(resp);

      if (parsed?.quotaStatus) setQuotaStatus(parsed.quotaStatus);

      if (!resp.ok || !parsed?.markdownBody) {
        await saveProductionJob({
          ...job,
          status: 'فشل',
          progressPct: 0,
          errorReason: parsed?.error || 'فشل توليد المخرج التعليمي',
        }).catch(() => {});
        notify('error', parsed?.error || 'تعذر توليد المخرج التعليمي المطلوب.');
        return;
      }

      const sourceVersionMap: Record<string, number> = {};
      for (const cid of useCurIds) {
        const cur = curriculumEntries.find((c) => c.id === cid);
        if (cur) sourceVersionMap[cid] = cur.activeVersionNumber || 1;
      }

      const draftProduct: GeneratedContentProduct = {
        ...(resyncTarget || {
          id: makeId('prod'),
          productType: prodType,
          academicYear: firstMeta.year,
          educationSystem: firstMeta.system,
          stage: firstMeta.stage,
          grade: firstMeta.grade,
          subject: firstMeta.subject,
          unit: firstMeta.unit,
          lesson: firstMeta.lesson,
          sourceLessonIds: useCurIds,
          sourceLibraryItemIds: useLibIds,
          activeVersionNumber: 1,
          versions: [],
          createdAt: now,
        }),
        title: chosenTitle,
        status: 'draft',
        markdownBody: parsed.markdownBody,
        structuredPayload: parsed.structuredPayload,
        designTemplateId: template?.id,
        sourceVersionMap,
        needsUpdate: false,
        impactReason: undefined,
        impactDetectedAt: undefined,
        updatedAt: now,
      };

      const saved = await saveGeneratedProduct(draftProduct, {
        summaryNote: resyncTarget
          ? 'إعادة مزامنة المخرج مع تعديل الدرس المصدري'
          : `إنتاج ذكي (${prodMeta.label.replace(/^\d+\.\s*/, '')})`,
      });

      await saveProductionJob({
        ...job,
        status: 'مكتمل',
        progressPct: 100,
        resultEntityId: saved.id,
        resultEntityType: 'generatedProduct',
      }).catch(() => {});

      const nextProducts = [saved, ...generatedProducts.filter((p) => p.id !== saved.id)];
      onPatchLocalState?.({ generatedProducts: nextProducts });
      setActiveProductId(saved.id);
      notify('success', `تم إنتاج وحفظ "${saved.title}" بنجاح في المسودات للمراجعة.`);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر توليد المخرج التعليمي.'));
    } finally {
      setGeneratingProduct(false);
    }
  };

  const handleSaveEditedProduct = async (nextStatus?: GeneratedContentProduct['status']) => {
    if (!activeProduct || readOnlyDemo) return;
    try {
      const updated = await saveGeneratedProduct(
        {
          ...activeProduct,
          title: editingTitle.trim() || activeProduct.title,
          markdownBody: editingMarkdown,
          status: nextStatus || activeProduct.status,
        },
        { summaryNote: nextStatus === 'reviewed' ? 'مراجعة المعلم' : 'تعديل المحتوى النصي' }
      );
      onPatchLocalState?.({
        generatedProducts: generatedProducts.map((p) => (p.id === updated.id ? updated : p)),
      });
      notify('success', 'تم حفظ التعديلات على المخرج التعليمي بنجاح.');
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ التعديلات.'));
    }
  };

  const handleApproveProduct = async (product: GeneratedContentProduct, shareWithStudents: boolean) => {
    if (readOnlyDemo) return;
    try {
      const approved = await approveGeneratedProduct(
        {
          ...product,
          title: activeProduct?.id === product.id ? editingTitle.trim() || product.title : product.title,
          markdownBody: activeProduct?.id === product.id ? editingMarkdown : product.markdownBody,
        },
        shareWithStudents
      );
      onPatchLocalState?.({
        generatedProducts: generatedProducts.map((p) => (p.id === approved.id ? approved : p)),
      });
      notify(
        'success',
        shareWithStudents
          ? `تم اعتماد "${approved.title}" ومشاركته مع الطلاب.`
          : `تم اعتماد "${approved.title}" بنجاح.`
      );
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر اعتماد المخرج.'));
    }
  };

  const handleExportProductWord = async (product: GeneratedContentProduct) => {
    try {
      const tpl = designCatalog.find((t) => t.id === product.designTemplateId);
      const sp = product.structuredPayload;
      await downloadEducationalWordDocx({
        fileName: `${product.title}.docx`,
        title: product.title,
        subtitle: `${product.educationSystem} · ${product.unit || ''} ${product.lesson || ''}`.trim(),
        stage: product.stage,
        grade: product.grade,
        subject: product.subject,
        academicYear: product.academicYear,
        sections: [
          {
            heading: product.title,
            body: activeProduct?.id === product.id ? editingMarkdown : product.markdownBody || '',
            tableHeaders: sp?.comparisonColumns,
            tableRows: sp?.comparisonRows,
          },
          ...(sp?.flashcards?.length
            ? [
                {
                  heading: 'بطاقات التعريفات والمصطلحات',
                  body: 'مراجعة سريعة للأسئلة والأجوبة الأساسية:',
                  tableHeaders: ['المصطلح / السؤال', 'التعريف / الإجابة'],
                  tableRows: sp.flashcards.map((fc) => [fc.front, fc.back]),
                },
              ]
            : []),
        ],
        identity: identityForm,
        primaryHex: tpl?.visualRules?.primaryHex,
        accentHex: tpl?.visualRules?.accentHex,
      });
      notify('success', 'تم تصدير المخرج التعليمي كملف Word قابل للتعديل.');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تصدير ملف Word.'));
    }
  };

  const handlePrintProductPdf = (product: GeneratedContentProduct) => {
    const tpl = designCatalog.find((t) => t.id === product.designTemplateId);
    const sp = product.structuredPayload;
    printArabicA4Document({
      title: product.title,
      subtitle: `${product.educationSystem} · ${product.unit || ''} ${product.lesson || ''}`.trim(),
      stage: product.stage,
      grade: product.grade,
      subject: product.subject,
      academicYear: product.academicYear,
      sections: [
        {
          heading: product.title,
          body: activeProduct?.id === product.id ? editingMarkdown : product.markdownBody || '',
          tableHeaders: sp?.comparisonColumns,
          tableRows: sp?.comparisonRows,
        },
        ...(sp?.flashcards?.length
          ? [
              {
                heading: 'بطاقات التعريفات والمصطلحات',
                body: 'مراجعة سريعة للأسئلة والأجوبة الأساسية:',
                tableHeaders: ['المصطلح / السؤال', 'التعريف / الإجابة'],
                tableRows: sp.flashcards.map((fc) => [fc.front, fc.back]),
              },
            ]
          : []),
      ],
      identity: identityForm,
      primaryHex: tpl?.visualRules?.primaryHex,
      accentHex: tpl?.visualRules?.accentHex,
    });
  };

  const handleSaveAutomationSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
      return;
    }
    setSavingSettings(true);
    try {
      const nextSettings: PlatformSettings = {
        ...settings,
        aiWorkflowConfig: aiWorkflowForm,
        identityPrintConfig: {
          ...identityForm,
          brandTitle: identityForm.brandTitle.trim() || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
          phones:
            identityForm.phones.filter((p) => p.trim()).length > 0
              ? identityForm.phones.filter((p) => p.trim())
              : ['01069128848', '01120296310'],
        },
        updatedAt: new Date().toISOString(),
      };
      await savePlatformSettings(nextSettings);
      onPatchLocalState?.({ settings: nextSettings });
      notify('success', 'تم حفظ إعدادات الأتمتة وهوية الغلاف والصفحات الداخلية بنجاح.');
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ الإعدادات.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const filteredProducts = useMemo(() => {
    return generatedProducts.filter((p) => {
      if (productStatusFilter === 'needs_update') return Boolean(p.needsUpdate);
      if (productStatusFilter === 'all') return true;
      return p.status === productStatusFilter;
    });
  }, [generatedProducts, productStatusFilter]);

  const filteredJobs = useMemo(() => {
    return productionJobs.filter((j) =>
      jobStatusFilter === 'all' ? true : j.status === jobStatusFilter
    );
  }, [productionJobs, jobStatusFilter]);

  const needsUpdateProductsCount = useMemo(
    () => generatedProducts.filter((p) => p.needsUpdate).length,
    [generatedProducts]
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-[#C89B3C]/40 bg-gradient-to-l from-[#0A192F] to-[#13294B] text-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#D4AF37]" />
              <h2 className="text-xl font-display font-bold text-white">
                مركز صناعة المحتوى التعليمي والمذكرة الرئيسية المستمرة
              </h2>
            </div>
            <p className="text-xs text-slate-300">
              إنتاج المذكرات الرئيسية التراكمية، مصنع الـ 15 مخرجاً تعليمياً، تتبع التغييرات، والتصدير الاحترافي لـ Word و PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <span className="text-slate-300 block text-[10px]">المذكرات الرئيسية</span>
              <span className="font-bold text-[#FDE68A]">{curriculumNotebooks.length} مذكرة</span>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <span className="text-slate-300 block text-[10px]">مخرجات الـ 15 نوعاً</span>
              <span className="font-bold text-emerald-300">{generatedProducts.length} مخرج</span>
            </div>
            {needsUpdateProductsCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('factory');
                  setProductStatusFilter('needs_update');
                }}
                className="rounded-xl bg-amber-500/20 border border-amber-400/50 px-3 py-2 text-right hover:bg-amber-500/30"
              >
                <span className="text-amber-200 block text-[10px]">مخرجات تحتاج مزامنة</span>
                <span className="font-bold text-amber-300">{needsUpdateProductsCount} تنبيه تحديث</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-2 mt-5 pt-4 border-t border-white/10">
          {(
            [
              { id: 'notebooks', label: 'المذكرة الرئيسية المستمرة', icon: BookOpen },
              { id: 'factory', label: 'مصنع الـ 15 مخرج تعليمي', icon: Layers },
              { id: 'jobs', label: `طابور المهام والحصة المجانية (${productionJobs.length})`, icon: Cpu },
              { id: 'automation', label: 'إعدادات الأتمتة وهوية الطباعة', icon: Settings2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#C89B3C] text-[#0A192F]'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: LIVING MASTER CURRICULUM NOTEBOOK */}
      {activeTab === 'notebooks' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Builder / Selector Column */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
              <h3 className="text-sm font-display font-bold flex items-center gap-2 text-[#0A192F] dark:text-[#D4AF37]">
                <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                <span>بناء وتحديث المذكرة الرئيسية</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                تجمع المذكرة كافة الدروس المعتمدة في المسار وتضيف الدروس الجديدة فقط دون حذف أو إتلاف الفصول السليمة.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">السنة الدراسية</label>
                  <select
                    value={nbYear}
                    onChange={(e) => setNbYear(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">النظام التعليمي</label>
                  <select
                    value={nbSystem}
                    onChange={(e) => setNbSystem(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                  >
                    {systemOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">المرحلة</label>
                  <select
                    value={nbStage}
                    onChange={(e) => {
                      const nextStage = e.target.value;
                      setNbStage(nextStage);
                      const gList = GRADES_BY_STAGE[nextStage as StageType];
                      if (gList?.length) setNbGrade(gList[0]);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                  >
                    {stageOptions.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">الصف الدراسي</label>
                  <select
                    value={nbGrade}
                    onChange={(e) => setNbGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                  >
                    {(GRADES_BY_STAGE[nbStage as StageType] || ALL_GRADES).map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">الفصل الدراسي</label>
                  <select
                    value={nbTerm}
                    onChange={(e) => setNbTerm(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                  >
                    {CURRICULUM_TERMS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">المادة</label>
                  <select
                    value={nbSubject}
                    onChange={(e) => setNbSubject(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                  >
                    {subjectOptions.map((sub) => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">عنوان المذكرة الرئيسية (اختياري)</label>
                <input
                  type="text"
                  value={nbTitle}
                  onChange={(e) => setNbTitle(e.target.value)}
                  placeholder={`المذكرة الرئيسية — ${nbSubject} (${nbGrade})`}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">قالب التصميم المعتمد (اختياري)</label>
                <select
                  value={nbTemplateId}
                  onChange={(e) => setNbTemplateId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                >
                  <option value="">القالب القياسي المعتمد (𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜)</option>
                  {designCatalog
                    .filter((t) => t.enabled)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({CATALOG_OUTPUT_TYPE_LABELS[t.outputType] || t.outputType})
                      </option>
                    ))}
                </select>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between tabular-nums">
                <span className="text-slate-600 dark:text-slate-300">الدروس المتاحة بالمسار:</span>
                <span className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                  {trackEntries.length} درس · {trackLibraryItems.length} مصدر مكتبة
                </span>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  disabled={buildingNotebook}
                  onClick={() => void handleBuildOrUpdateNotebook(false)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-[#D4AF37] py-2.5 font-bold disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${buildingNotebook ? 'animate-spin' : ''}`} />
                  <span>
                    {buildingNotebook
                      ? 'جاري البناء والدمج التراكمي...'
                      : 'بناء / تحديث المذكرة الرئيسية (تراكمي)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={buildingNotebook}
                  onClick={() => void handleBuildOrUpdateNotebook(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 py-2 font-semibold hover:border-[#C89B3C] disabled:opacity-60"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة بناء كاملة من الصفر</span>
                </button>
              </div>
            </div>

            {/* Saved Master Notebooks List */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-2.5">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">
                المذكرات الرئيسية المحفوظة ({curriculumNotebooks.length})
              </h4>
              {curriculumNotebooks.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  لم تُبنَ مذكرات رئيسية بعد. اختر مساراً واضغط بناء المذكرة.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {curriculumNotebooks.map((nb) => {
                    const isSel = activeNotebook?.id === nb.id;
                    return (
                      <button
                        key={nb.id}
                        type="button"
                        onClick={() => setSelectedNotebookId(nb.id)}
                        className={`w-full text-right rounded-xl border p-3 transition-colors space-y-1 ${
                          isSel
                            ? 'border-[#C89B3C] bg-amber-50/50 dark:bg-amber-950/20'
                            : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold truncate">{nb.title}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              nb.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : nb.status === 'needs_update'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {nb.status === 'approved'
                              ? 'معتمدة'
                              : nb.status === 'needs_update'
                              ? 'تحتاج تحديثاً'
                              : 'مسودة'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {nb.subject} · {nb.grade} · {nb.chapters.length} فصلاً · تغطية {nb.completenessPct}%
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Notebook Reader, Completeness Audit & Export Column */}
          <div className="lg:col-span-8 space-y-4">
            {!activeNotebook ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-12 text-center text-sm text-slate-400">
                اختر مذكرة رئيسية من القائمة أو قم ببناء واحدة جديدة لعرض الفصول وتقرير الاكتمال.
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-display font-bold">{activeNotebook.title}</h3>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {activeNotebook.academicYear} · {activeNotebook.educationSystem} · {activeNotebook.grade} ·{' '}
                        {activeNotebook.subject} · الإصدار v{activeNotebook.activeVersionNumber}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => void handleExportNotebookWord(activeNotebook)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-bold hover:border-[#C89B3C]"
                      >
                        <FileDown className="w-4 h-4 text-[#0A192F] dark:text-[#D4AF37]" />
                        <span>Word قابل للتعديل</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintNotebookPdf(activeNotebook)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-bold hover:border-[#C89B3C]"
                      >
                        <Printer className="w-4 h-4" />
                        <span>طباعة PDF A4</span>
                      </button>
                      {activeNotebook.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => void handleApproveNotebook(activeNotebook)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 font-bold"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>اعتماد المذكرة</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteNotebookTarget(activeNotebook)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        title="حذف المذكرة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Verified Completeness Audit Banner */}
                  {liveCompleteness && (
                    <div
                      className={`rounded-xl border p-3.5 space-y-2 text-xs ${
                        liveCompleteness.report.verifiedComplete
                          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                          : 'border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/20'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold">
                          {liveCompleteness.report.verifiedComplete ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-600" />
                          )}
                          <span>
                            فحص اكتمال المذكرة بالمنهج:{' '}
                            {liveCompleteness.report.verifiedComplete
                              ? 'مكتملة ومطابقة 100%'
                              : `نسبة التغطية ${liveCompleteness.pct}% (${liveCompleteness.report.coveredLessons} من ${liveCompleteness.report.totalApprovedLessons} درس)`}
                          </span>
                        </div>
                        {!liveCompleteness.report.verifiedComplete && (
                          <button
                            type="button"
                            onClick={() => void handleBuildOrUpdateNotebook(false)}
                            className="rounded-lg bg-[#0A192F] text-[#D4AF37] px-2.5 py-1 font-bold"
                          >
                            مزامنة النواقص الآن
                          </button>
                        )}
                      </div>

                      {liveCompleteness.report.missingLessons.length > 0 && (
                        <div className="text-[11px] text-amber-900 dark:text-amber-300">
                          <strong>دروس ناقصة غير مدرجة:</strong>{' '}
                          {liveCompleteness.report.missingLessons
                            .slice(0, 6)
                            .map((m) => `${m.unit} (${m.lesson})`)
                            .join(' · ')}
                        </div>
                      )}
                      {liveCompleteness.report.conflictWarnings.length > 0 && (
                        <div className="text-[11px] text-rose-700 dark:text-rose-300">
                          {liveCompleteness.report.conflictWarnings[0]}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Chapters Split Reader */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-4 space-y-1.5 max-h-[460px] overflow-y-auto border-l border-slate-100 dark:border-slate-800 pl-2">
                      <span className="text-[11px] font-bold text-slate-500 block mb-1">
                        فهرس الفصول ({activeNotebook.chapters.length})
                      </span>
                      {activeNotebook.chapters.map((ch, idx) => {
                        const isCur = activeChapterId === ch.id;
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => setActiveChapterId(ch.id)}
                            className={`w-full text-right rounded-xl px-3 py-2 text-xs transition-colors ${
                              isCur
                                ? 'bg-[#0A192F] text-[#D4AF37] font-bold'
                                : 'bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="truncate">
                              {idx + 1}. {ch.lesson}
                            </div>
                            <div
                              className={`text-[10px] truncate ${
                                isCur ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              {ch.unit} · v{ch.sourceVersionNumber}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="md:col-span-8">
                      {(() => {
                        const chapter =
                          activeNotebook.chapters.find((c) => c.id === activeChapterId) ||
                          activeNotebook.chapters[0];
                        if (!chapter) {
                          return (
                            <p className="text-xs text-slate-400 py-8 text-center">
                              لا توجد فصول مضافة في هذه المذكرة.
                            </p>
                          );
                        }
                        return (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 space-y-3 max-h-[460px] overflow-y-auto">
                            <div className="border-b border-slate-200 dark:border-slate-800 pb-2">
                              <span className="text-[11px] font-bold text-[#C89B3C]">
                                {chapter.unit}
                              </span>
                              <h4 className="text-base font-bold">{chapter.title}</h4>
                            </div>
                            <div className="text-xs leading-relaxed whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                              {chapter.markdownContent}
                            </div>
                            {chapter.keyPoints?.length > 0 && (
                              <div className="rounded-lg bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800 p-3 space-y-1 text-xs">
                                <span className="font-bold text-amber-900 dark:text-amber-300 block">
                                  أهم النقاط والمفاهيم:
                                </span>
                                {chapter.keyPoints.map((kp, kIdx) => (
                                  <div key={kIdx}>• {kp}</div>
                                ))}
                              </div>
                            )}

                            <GoogleAiAuditPanel
                              mode="notebook"
                              title={chapter.title}
                              subject={activeNotebook.subject}
                              grade={activeNotebook.grade}
                              text={chapter.markdownContent}
                              compactLabel={`فحص وتعديل فصل "${chapter.lesson}" ببحث جوجل الحي`}
                              notify={notify}
                              onApplyIssueFix={async (issue) => {
                                const nextBody = issue.patchedText
                                  ? issue.patchedText
                                  : `${chapter.markdownContent}\n\n[تصحيح معتمد]: ${issue.suggestedFix}`;
                                const updatedNb: CurriculumNotebook = {
                                  ...activeNotebook,
                                  chapters: activeNotebook.chapters.map((c) =>
                                    c.id === chapter.id ? { ...c, markdownContent: nextBody } : c
                                  ),
                                };
                                const saved = await saveCurriculumNotebook(updatedNb, {
                                  summaryNote: `تعديل موجّه لـ ${chapter.lesson} بمدقق جوجل`,
                                });
                                onPatchLocalState?.({
                                  curriculumNotebooks: curriculumNotebooks.map((n) =>
                                    n.id === saved.id ? saved : n
                                  ),
                                });
                                await onRefresh();
                              }}
                              onRestoreOriginal={async (_origItems, origText) => {
                                if (typeof origText !== 'string') return;
                                const restoredNb: CurriculumNotebook = {
                                  ...activeNotebook,
                                  chapters: activeNotebook.chapters.map((c) =>
                                    c.id === chapter.id ? { ...c, markdownContent: origText } : c
                                  ),
                                };
                                const saved = await saveCurriculumNotebook(restoredNb, {
                                  summaryNote: `استعادة النص الأصلي لفصل ${chapter.lesson}`,
                                });
                                onPatchLocalState?.({
                                  curriculumNotebooks: curriculumNotebooks.map((n) =>
                                    n.id === saved.id ? saved : n
                                  ),
                                });
                                await onRefresh();
                              }}
                            />
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* Version History Strip */}
                  {activeNotebook.versions?.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                      <span className="font-bold flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <History className="w-3.5 h-3.5 text-[#C89B3C]" />
                        <span>سجل إصدارات المذكرة ({activeNotebook.versions.length})</span>
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {activeNotebook.versions.slice(0, 5).map((ver) => (
                          <div
                            key={ver.versionNumber}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 bg-slate-50 dark:bg-slate-900/50"
                          >
                            <span className="font-bold tabular-nums">v{ver.versionNumber}</span>
                            <span className="text-[11px] text-slate-500">{ver.summaryNote}</span>
                            {ver.versionNumber !== activeNotebook.activeVersionNumber && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleRestoreNotebookVersion(activeNotebook, ver.versionNumber)
                                }
                                className="text-[11px] font-bold text-[#C89B3C] hover:underline"
                              >
                                استعادة
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 15-PRODUCT UNIFIED FACTORY */}
      {activeTab === 'factory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Generator Form */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4 text-xs">
              <div>
                <h3 className="text-sm font-display font-bold flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#C89B3C]" />
                  <span>اختر نوع المخرج التعليمي (15 مخرجاً)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {selectedProductMeta.shortDesc}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-60 overflow-y-auto p-1">
                {PRODUCTION_PRODUCTS_CATALOG.map((item) => {
                  const active = selectedProductType === item.type;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => setSelectedProductType(item.type)}
                      className={`text-right rounded-xl border px-2.5 py-2 transition-colors ${
                        active
                          ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F] font-bold'
                          : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]/60'
                      }`}
                    >
                      <div className="truncate">{item.label}</div>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block font-semibold mb-1">عنوان المخرج (اختياري)</label>
                <input
                  type="text"
                  value={factoryTitle}
                  onChange={(e) => setFactoryTitle(e.target.value)}
                  placeholder="سيتم توليد عنوان تلقائي إذا تُرك فارغاً..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">قالب التصميم المعتمد</label>
                <select
                  value={factoryTemplateId}
                  onChange={(e) => setFactoryTemplateId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2"
                >
                  <option value="">اختيار تلقائي لأفضل قالب مناسب للمرحلة</option>
                  {designCatalog
                    .filter((t) => t.enabled)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({CATALOG_OUTPUT_TYPE_LABELS[t.outputType] || t.outputType})
                      </option>
                    ))}
                </select>
              </div>

              {/* Multi-Curriculum & Library Source Picker */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold">تحديد الدروس والمصادر (متعدد)</span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {selectedCurriculumIds.length} درس · {selectedLibIds.length} مصدر
                  </span>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {curriculumEntries.slice(0, 60).map((c) => {
                    const checked = selectedCurriculumIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex items-center justify-between gap-2 text-[11px] cursor-pointer py-0.5"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedCurriculumIds((prev) =>
                                checked ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                              )
                            }
                          />
                          <span className="truncate font-semibold">
                            {c.unit} — {c.lesson}
                          </span>
                        </span>
                        <span className="text-slate-400 shrink-0">{c.subject}</span>
                      </label>
                    );
                  })}
                  {libraryItems.slice(0, 40).map((l) => {
                    const checked = selectedLibIds.includes(l.id);
                    return (
                      <label
                        key={l.id}
                        className="flex items-center justify-between gap-2 text-[11px] cursor-pointer py-0.5 text-slate-600 dark:text-slate-300"
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedLibIds((prev) =>
                                checked ? prev.filter((x) => x !== l.id) : [...prev, l.id]
                              )
                            }
                          />
                          <span className="truncate">{l.title}</span>
                        </span>
                        <span className="text-slate-400 shrink-0">{l.contentType}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">نص أو توجيه إضافي (اختياري)</label>
                <textarea
                  rows={3}
                  value={customNotesText}
                  onChange={(e) => setCustomNotesText(e.target.value)}
                  placeholder="أضف نص درس أو تعليمات إضافية..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
                />
              </div>

              <button
                type="button"
                disabled={generatingProduct}
                onClick={() => void handleGenerateProduct()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-[#D4AF37] py-2.5 font-bold disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {generatingProduct
                    ? 'جاري الإنتاج الذكي وحفظ المسودة...'
                    : `توليد "${selectedProductMeta.label.replace(/^\d+\.\s*/, '')}" الآن`}
                </span>
              </button>
            </div>
          </div>

          {/* Generated Products List & Editor */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-display font-bold">
                  المخرجات المنتجة والمحفوظة ({filteredProducts.length})
                </h3>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {(
                    [
                      { id: 'all', label: 'الكل' },
                      { id: 'draft', label: 'مسودة' },
                      { id: 'reviewed', label: 'تمت المراجعة' },
                      { id: 'approved', label: 'معتمد' },
                      { id: 'needs_update', label: `يحتاج مزامنة (${needsUpdateProductsCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setProductStatusFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg font-semibold border ${
                        productStatusFilter === f.id
                          ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredProducts.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  لا توجد مخرجات مطابقة لهذا الفلتر بعد.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto">
                  {filteredProducts.map((p) => {
                    const active = activeProduct?.id === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setActiveProductId(p.id)}
                        className={`text-right rounded-xl border p-3 space-y-1 transition-colors ${
                          active
                            ? 'border-[#C89B3C] bg-amber-50/50 dark:bg-amber-950/20'
                            : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold truncate">{p.title}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              p.needsUpdate
                                ? 'bg-amber-100 text-amber-800'
                                : p.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : p.status === 'reviewed'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {p.needsUpdate
                              ? 'تحديث مصدري'
                              : p.status === 'approved'
                              ? 'معتمد'
                              : p.status === 'reviewed'
                              ? 'مُراجع'
                              : 'مسودة'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {p.subject} · {p.grade} · v{p.activeVersionNumber}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeProduct && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  {activeProduct.needsUpdate && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-semibold">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          {activeProduct.impactReason ||
                            'تم تعديل الدرس المصدري المرتبط بهذا المخرج — يوصى بإعادة المزامنة.'}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={generatingProduct}
                        onClick={() => void handleGenerateProduct(activeProduct)}
                        className="rounded-lg bg-[#0A192F] text-[#D4AF37] px-3 py-1 font-bold"
                      >
                        إعادة مزامنة بالدرس المحدّث
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      className="flex-1 min-w-[200px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-bold"
                    />
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => void handleExportProductWord(activeProduct)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-bold"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>Word</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintProductPdf(activeProduct)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-bold"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>PDF A4</span>
                      </button>
                      {(activeProduct.productType === 'educational_infographic' ||
                        activeProduct.structuredPayload?.posterBlueprint) && (
                        <button
                          type="button"
                          onClick={() =>
                            onLaunchPoster({
                              title: activeProduct.title,
                              rawText: editingMarkdown,
                              mode: 'infographic_split',
                              subject: activeProduct.subject,
                              grade: activeProduct.grade,
                              stage: activeProduct.stage,
                              system: activeProduct.educationSystem,
                              blueprint: activeProduct.structuredPayload?.posterBlueprint,
                              designTemplateId: activeProduct.designTemplateId,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1.5 font-bold"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>استوديو الإنفوجرافيك</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteProductTarget(activeProduct)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Structured Previews (Comparison Table / Flashcards / Mindmap) */}
                  {activeProduct.structuredPayload?.comparisonColumns &&
                    activeProduct.structuredPayload.comparisonRows && (
                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="bg-[#0A192F] text-[#D4AF37]">
                              {activeProduct.structuredPayload.comparisonColumns.map((col, idx) => (
                                <th key={idx} className="p-2 text-right font-bold">
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {activeProduct.structuredPayload.comparisonRows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                className="border-t border-slate-200 dark:border-slate-800"
                              >
                                {row.map((cell, cIdx) => (
                                  <td key={cIdx} className="p-2">
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                  {activeProduct.structuredPayload?.flashcards &&
                    activeProduct.structuredPayload.flashcards.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeProduct.structuredPayload.flashcards.slice(0, 6).map((fc, i) => (
                          <div
                            key={i}
                            className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 p-2.5 text-xs"
                          >
                            <div className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                              {fc.front}
                            </div>
                            <div className="text-slate-600 dark:text-slate-300 mt-1">{fc.back}</div>
                          </div>
                        ))}
                      </div>
                    )}

                  {activeProduct.structuredPayload?.mindMapBranches &&
                    activeProduct.structuredPayload.mindMapBranches.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeProduct.structuredPayload.mindMapBranches.map((br, bIdx) => (
                          <div
                            key={bIdx}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-2.5 text-xs"
                          >
                            <div className="font-bold text-[#C89B3C] mb-1">{br.title}</div>
                            <ul className="space-y-0.5 text-[11px]">
                              {br.children.map((ch, cIdx) => (
                                <li key={cIdx}>• {ch}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}

                  <textarea
                    rows={10}
                    value={editingMarkdown}
                    onChange={(e) => setEditingMarkdown(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs leading-relaxed font-sans"
                  />

                  <GoogleAiAuditPanel
                    mode="library_note"
                    title={editingTitle || activeProduct.title}
                    subject={activeProduct.subject}
                    grade={activeProduct.grade}
                    text={editingMarkdown}
                    compactLabel="فحص وتعديل هذا المخرج ببحث جوجل الحي والتوجيه المخصص"
                    notify={notify}
                    onApplyIssueFix={(issue) => {
                      setEditingMarkdown((prev) =>
                        issue.patchedText
                          ? issue.patchedText
                          : `${prev}\n\n[تصحيح معتمد]: ${issue.suggestedFix}`
                      );
                    }}
                    onRestoreOriginal={(_origItems, origText) => {
                      if (typeof origText === 'string') {
                        setEditingMarkdown(origText);
                      }
                    }}
                  />

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleSaveEditedProduct()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-bold"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>حفظ التعديلات</span>
                    </button>
                    {activeProduct.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => void handleSaveEditedProduct('reviewed')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400 text-blue-700 dark:text-blue-300 px-3 py-2 font-bold"
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        <span>نقل إلى تمت المراجعة</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleApproveProduct(activeProduct, false)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 font-bold"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>اعتماد المخرج</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleApproveProduct(activeProduct, true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3 py-2 font-bold"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>اعتماد ونشر للطلاب</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PRODUCTION JOBS QUEUE & FREE-TIER QUOTA MONITOR */}
      {activeTab === 'jobs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-display font-bold flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#C89B3C]" />
                  <span>مراقب الحصة المجانية (Free Tier)</span>
                </h3>
                <button
                  type="button"
                  disabled={quotaLoading}
                  onClick={() => void fetchQuotaStatus()}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${quotaLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {quotaStatus ? (
                <div className="space-y-2.5 tabular-nums">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500">النموذج الأساسي:</span>
                      <span className="font-mono font-bold">{quotaStatus.primaryModel}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">النموذج البديل الذكي:</span>
                      <span className="font-mono font-bold">{quotaStatus.fallbackModel}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">طلبات اليوم:</span>
                      <span className="font-bold">
                        {quotaStatus.requestsToday} / {quotaStatus.freeTierLimitHint}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">التحويل التلقائي للبديل:</span>
                      <span className="font-bold">{quotaStatus.fallbackCallsToday}</span>
                    </div>
                  </div>
                  {quotaStatus.isCoolingDown ? (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-amber-900 dark:text-amber-300 font-semibold">
                      تبريد تلقائي بعد 429: متبقٍ {quotaStatus.retryAfterSec} ثانية — يتم تشغيل المحرك المحلي الحتمي خلال الانتظار.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 text-emerald-800 dark:text-emerald-300 font-semibold">
                      الحالة مستقرة: يعمل ضمن الباقة المجانية بدون أي رسوم أو مفاتيح مدفوعة.
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-slate-400 py-4 text-center">اضغط تحديث لقراءة حالة الحصة اليومية.</p>
              )}
            </div>
          </div>

          <div className="lg:col-span-8">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-display font-bold flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#C89B3C]" />
                  <span>طابور مهام الإنتاج ({filteredJobs.length})</span>
                </h3>
                <select
                  value={jobStatusFilter}
                  onChange={(e) => setJobStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                >
                  <option value="all">كل الحالات</option>
                  <option value="جديد">جديد</option>
                  <option value="قيد التحليل">قيد التحليل</option>
                  <option value="يحتاج مراجعة">يحتاج مراجعة</option>
                  <option value="قيد الإنتاج">قيد الإنتاج</option>
                  <option value="مكتمل">مكتمل</option>
                  <option value="معتمد">معتمد</option>
                  <option value="فشل">فشل</option>
                </select>
              </div>

              {filteredJobs.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  لا توجد مهام إنتاج مسجلة حتى الآن.
                </p>
              ) : (
                <div className="space-y-2 max-h-[460px] overflow-y-auto">
                  {filteredJobs.map((job) => (
                    <div
                      key={job.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold truncate">{job.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {job.subject || 'عام'} · {job.grade || 'كل الصفوف'} · {job.updatedAt.slice(0, 16).replace('T', ' ')}
                        </p>
                        {job.errorReason && (
                          <p className="text-[11px] text-rose-600 mt-0.5">{job.errorReason}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            job.status === 'مكتمل' || job.status === 'معتمد'
                              ? 'bg-emerald-100 text-emerald-800'
                              : job.status === 'فشل'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {job.status} ({job.progressPct}%)
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            if (readOnlyDemo) return;
                            await deleteProductionJobById(job.id, job.title);
                            onPatchLocalState?.({
                              productionJobs: productionJobs.filter((j) => j.id !== job.id),
                            });
                            await onRefresh();
                          }}
                          className="p-1 text-slate-400 hover:text-red-600"
                          title="حذف المهمة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: AI AUTOMATION & PRINT IDENTITY */}
      {activeTab === 'automation' && (
        <form onSubmit={handleSaveAutomationSettings} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 text-xs">
            <h3 className="text-sm font-display font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C89B3C]" />
              <span>ضوابط الأتمتة والعمل الذكي</span>
            </h3>
            {(
              [
                ['autoClassifyOnInput', 'تحليل وتصنيف النصوص والملفات تلقائياً فور الإدخال'],
                ['autoMergeCurriculum', 'دمج الإضافات الجديدة تراكمياً داخل المنهج والمكتبة المركزية'],
                ['autoFlagMasterNotebookOnChange', 'تنبيه المذكرة الرئيسية والمخرجات المرتبطة عند تعديل درس'],
                ['autoSuggestInfographics', 'اقتراح تحويل الملخصات الطويلة إلى بوسترات إنفوجرافيك متعددة الصفحات'],
                ['autoSuggestExams', 'اقتراح بناء امتحانات ونماذج إجابة بعد استكمال وحدات المنهج'],
                ['requireTeacherApprovalBeforePublish', 'عدم النشر النهائي للطلاب إلا بعد اعتماد المعلم'],
              ] as Array<[keyof AiWorkflowAutomationConfig, string]>
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={Boolean(aiWorkflowForm[key])}
                  onChange={(e) =>
                    setAiWorkflowForm((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                />
                <span>{label}</span>
              </label>
            ))}

            <div>
              <label className="block font-semibold mb-1">
                حد الثقة للتصنيف التلقائي بدون تأكيد يدوي ({aiWorkflowForm.certaintyThresholdPct}%)
              </label>
              <input
                type="range"
                min={50}
                max={95}
                value={aiWorkflowForm.certaintyThresholdPct}
                onChange={(e) =>
                  setAiWorkflowForm((prev) => ({
                    ...prev,
                    certaintyThresholdPct: Number(e.target.value),
                  }))
                }
                className="w-full"
              />
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 text-xs">
            <h3 className="text-sm font-display font-bold flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#C89B3C]" />
              <span>هوية الغلاف مقابل الصفحات الداخلية (Word و PDF)</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">اسم الهوية الرئيسي</label>
                <input
                  type="text"
                  value={identityForm.brandTitle}
                  onChange={(e) =>
                    setIdentityForm((prev) => ({ ...prev, brandTitle: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">الوصف الترحيبي على الغلاف</label>
                <input
                  type="text"
                  value={identityForm.customTagline || ''}
                  onChange={(e) =>
                    setIdentityForm((prev) => ({ ...prev, customTagline: e.target.value }))
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['showCoverLogo', 'شعار الأستاذ على الغلاف'],
                  ['showCoverTeacherPhoto', 'صورة/شارة المدرس على الغلاف'],
                  ['showCoverSignature', 'التوقيع الرسمي على الغلاف'],
                  ['showCoverStamp', 'ختم الاعتماد على الغلاف'],
                  ['showInnerHeader', 'ترويسة نظيفة بالصفحات الداخلية'],
                  ['showInnerFooter', 'تذييل بأرقام التواصل بالصفحات الداخلية'],
                  ['showInnerLogo', 'إظهار الشعار في الترويسة الداخلية'],
                  ['showInnerStamp', 'إظهار الختم في التذييل الداخلي'],
                ] as Array<[keyof IdentityPrintConfig, string]>
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(identityForm[key])}
                    onChange={(e) =>
                      setIdentityForm((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#C89B3C] hover:bg-[#b88b2e] text-[#0A192F] py-2.5 font-bold"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'جاري الحفظ...' : 'حفظ إعدادات الأتمتة والهوية'}</span>
            </button>
          </div>
        </form>
      )}

      <ConfirmModal
        open={Boolean(deleteNotebookTarget)}
        title="حذف المذكرة الرئيسية"
        message={`هل تريد حذف "${deleteNotebookTarget?.title}"؟ لن تتأثر دروس المنهج الأساسية.`}
        confirmLabel="حذف المذكرة"
        danger
        onCancel={() => setDeleteNotebookTarget(null)}
        onConfirm={async () => {
          if (!deleteNotebookTarget) return;
          await deleteCurriculumNotebookById(deleteNotebookTarget.id, deleteNotebookTarget.title);
          onPatchLocalState?.({
            curriculumNotebooks: curriculumNotebooks.filter(
              (n) => n.id !== deleteNotebookTarget.id
            ),
          });
          setDeleteNotebookTarget(null);
          notify('success', 'تم حذف المذكرة الرئيسية.');
          await onRefresh();
        }}
      />

      <ConfirmModal
        open={Boolean(deleteProductTarget)}
        title="حذف المخرج التعليمي"
        message={`هل تريد حذف "${deleteProductTarget?.title}" نهائياً؟`}
        confirmLabel="حذف المخرج"
        danger
        onCancel={() => setDeleteProductTarget(null)}
        onConfirm={async () => {
          if (!deleteProductTarget) return;
          await deleteGeneratedProductById(deleteProductTarget.id, deleteProductTarget.title);
          onPatchLocalState?.({
            generatedProducts: generatedProducts.filter((p) => p.id !== deleteProductTarget.id),
          });
          setDeleteProductTarget(null);
          notify('success', 'تم حذف المخرج التعليمي.');
          await onRefresh();
        }}
      />
    </div>
  );
};
