import type { CurriculumEntry } from '../types/curriculum';
import {
  DEFAULT_DESIGN_CATALOG_TEMPLATES,
  type CatalogOutputType,
  type DesignCatalogTemplate,
  type DesignCatalogVersionSnapshot,
} from '../types/designCatalog';

export interface DesignSelectionCriteria {
  outputType: CatalogOutputType;
  stage?: string;
  grade?: string;
  system?: string;
  subject?: string;
  explicitTemplateId?: string;
}

export interface DesignSelectionResult {
  template: DesignCatalogTemplate;
  matchReason: string;
  fallbackUsed: boolean;
}

function normalizeMatchText(v?: string): string {
  return String(v || '')
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

function listContainsFuzzy(list: string[], value?: string): boolean {
  if (!value || !Array.isArray(list) || list.length === 0) return false;
  const target = normalizeMatchText(value);
  return list.some((item) => {
    const norm = normalizeMatchText(item);
    return norm === target || norm.includes(target) || target.includes(norm);
  });
}

export function mergeCatalogWithSeedDefaults(
  storedTemplates: DesignCatalogTemplate[]
): DesignCatalogTemplate[] {
  const byId = new Map<string, DesignCatalogTemplate>();
  for (const seed of DEFAULT_DESIGN_CATALOG_TEMPLATES) {
    byId.set(seed.id, seed);
  }
  for (const item of storedTemplates || []) {
    if (item && item.id) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    if (a.outputType !== b.outputType) {
      return a.outputType.localeCompare(b.outputType);
    }
    if (a.isDefaultForType !== b.isDefaultForType) {
      return Number(b.isDefaultForType) - Number(a.isDefaultForType);
    }
    return a.name.localeCompare(b.name, 'ar');
  });
}

export function selectTemplateForTask(
  catalog: DesignCatalogTemplate[],
  criteria: DesignSelectionCriteria
): DesignSelectionResult {
  const pool = mergeCatalogWithSeedDefaults(catalog);
  const enabledPool = pool.filter((t) => t.enabled);
  const searchPool = enabledPool.length > 0 ? enabledPool : pool;

  if (criteria.explicitTemplateId) {
    const exact = searchPool.find((t) => t.id === criteria.explicitTemplateId);
    if (exact) {
      return {
        template: exact,
        matchReason: 'اختيار يدوي مباشر من المعلم لقالب الكتالوج',
        fallbackUsed: false,
      };
    }
  }

  const sameType = searchPool.filter((t) => t.outputType === criteria.outputType);
  const candidates = sameType.length > 0 ? sameType : searchPool;

  let bestTemplate = candidates[0];
  let bestScore = -1;
  let bestReasons: string[] = [];

  for (const tpl of candidates) {
    let score = 0;
    const reasons: string[] = [];

    if (tpl.outputType === criteria.outputType) {
      score += 100;
      reasons.push('تطابق نوع المخرج');
    }

    if (tpl.applicableSystems.length > 0) {
      if (listContainsFuzzy(tpl.applicableSystems, criteria.system)) {
        score += 45;
        reasons.push('تطابق النظام التعليمي');
      } else if (criteria.system) {
        score -= 20;
      }
    }

    if (tpl.applicableStages.length > 0) {
      if (listContainsFuzzy(tpl.applicableStages, criteria.stage)) {
        score += 35;
        reasons.push('تطابق المرحلة الدراسية');
      } else if (criteria.stage) {
        score -= 15;
      }
    }

    if (Array.isArray(tpl.applicableGrades) && tpl.applicableGrades.length > 0) {
      if (listContainsFuzzy(tpl.applicableGrades, criteria.grade)) {
        score += 32;
        reasons.push('تطابق الصف الدراسي');
      } else if (criteria.grade) {
        score -= 12;
      }
    }

    if (tpl.applicableSubjects.length > 0) {
      if (listContainsFuzzy(tpl.applicableSubjects, criteria.subject)) {
        score += 30;
        reasons.push('تطابق المادة');
      } else if (criteria.subject) {
        score -= 10;
      }
    }

    if (tpl.referenceImageDataUrl) {
      score += 12;
      reasons.push('قالب مصوّر مرجعي');
    }

    if (typeof tpl.priorityWeight === 'number' && tpl.priorityWeight > 0) {
      score += Math.round(tpl.priorityWeight / 5);
    }

    if (tpl.isDefaultForType) {
      score += 20;
      reasons.push('القالب الافتراضي المعتمد');
    }

    if (score > bestScore) {
      bestScore = score;
      bestTemplate = tpl;
      bestReasons = reasons;
    }
  }

  return {
    template: bestTemplate,
    matchReason:
      bestReasons.length > 0
        ? bestReasons.join(' + ')
        : 'القالب العام التلقائي من الكتالوج',
    fallbackUsed: sameType.length === 0,
  };
}

export function buildTemplateWithNewVersion(
  previous: DesignCatalogTemplate,
  updates: Partial<DesignCatalogTemplate>,
  actorOrOptions?: string | { summary?: string; createdByUid?: string }
): DesignCatalogTemplate {
  const now = new Date().toISOString();
  const actorUid =
    typeof actorOrOptions === 'string' ? actorOrOptions : actorOrOptions?.createdByUid;
  const summaryText =
    typeof actorOrOptions === 'object' && actorOrOptions?.summary
      ? actorOrOptions.summary
      : `نسخة سابقة قبل التحديث بتاريخ ${now.slice(0, 10)}`;

  const prevSnapshot: DesignCatalogVersionSnapshot = {
    versionNumber: previous.versionNumber || 1,
    name: previous.name,
    outputType: previous.outputType,
    engineTarget: previous.engineTarget,
    posterMode: previous.posterMode,
    themeId: previous.themeId,
    paperDesign: previous.paperDesign,
    promptInstructions: previous.promptInstructions,
    visualRules: previous.visualRules,
    summary: summaryText,
    createdAt: previous.updatedAt || previous.createdAt || now,
    createdByUid: actorUid,
  };

  const nextHistory = [prevSnapshot, ...(previous.versionHistory || [])].slice(0, 15);
  return {
    ...previous,
    ...updates,
    versionNumber: (previous.versionNumber || 1) + 1,
    versionHistory: nextHistory,
    updatedAt: now,
  };
}

export function restoreTemplateFromVersion(
  current: DesignCatalogTemplate,
  snapshotOrVersion: DesignCatalogVersionSnapshot | number,
  actorUid?: string
): DesignCatalogTemplate {
  const snapshot =
    typeof snapshotOrVersion === 'number'
      ? (current.versionHistory || []).find((v) => v.versionNumber === snapshotOrVersion)
      : snapshotOrVersion;
  if (!snapshot) {
    throw new Error(`الإصدار المطلوب (${String(snapshotOrVersion)}) غير موجود في سجل القالب.`);
  }
  return buildTemplateWithNewVersion(
    current,
    {
      name: snapshot.name,
      outputType: snapshot.outputType,
      engineTarget: snapshot.engineTarget,
      posterMode: snapshot.posterMode,
      themeId: snapshot.themeId,
      paperDesign: snapshot.paperDesign,
      promptInstructions: snapshot.promptInstructions,
      visualRules: snapshot.visualRules,
    },
    { summary: `استعادة من الإصدار v${snapshot.versionNumber}`, createdByUid: actorUid }
  );
}

export function buildCurriculumContextSnippet(
  entries: CurriculumEntry[],
  maxChars = 240000
): {
  combinedText: string;
  sourceIds: string[];
  curriculumIds: string[];
  versionIds: number[];
} {
  const approved = entries.filter((e) => e.approvedForOutputs || e.approvalStatus === 'approved');
  const activeList = approved.length > 0 ? approved : entries;
  const sourceIds = new Set<string>();
  const curriculumIds: string[] = [];
  const versionIds: number[] = [];

  const chunks: string[] = [];
  for (const entry of activeList) {
    curriculumIds.push(entry.id);
    versionIds.push(entry.activeVersionNumber || 1);
    for (const s of entry.sources || []) {
      if (s.id) sourceIds.add(s.id);
    }
    const header = `[${entry.academicYear} | ${entry.educationSystem} | ${entry.grade} | ${entry.subject} | ${entry.unit} | ${entry.lesson}]`;
    const concepts = (entry.keyConcepts || []).length
      ? `المفاهيم: ${entry.keyConcepts.join('، ')}`
      : '';
    const objectives = (entry.objectives || []).length
      ? `الأهداف: ${entry.objectives.join(' - ')}`
      : '';
    const body = entry.extractedText || entry.summary || '';
    chunks.push([header, objectives, concepts, body].filter(Boolean).join('\n'));
  }

  return {
    combinedText: chunks.join('\n\n---\n\n').slice(0, maxChars),
    sourceIds: Array.from(sourceIds),
    curriculumIds,
    versionIds,
  };
}
