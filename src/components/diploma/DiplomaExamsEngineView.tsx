import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Copy,
  Eye,
  FileSpreadsheet,
  FileText,
  Flag,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type {
  DiplomaAnswerRevealPolicy,
  DiplomaAttempt,
  DiplomaBankQuestion,
  DiplomaCourse,
  DiplomaExam,
  DiplomaMcqQuestion,
  DiplomaMistake,
  DiplomaQuestionType,
  DiplomaSource,
  LessonUnlockRule,
} from '../../types';
import {
  deleteDiplomaBankQuestionById,
  deleteDiplomaExamById,
  evaluateDiplomaEssayWithAi,
  evaluateLessonUnlockStatus,
  extractDiplomaSourceTextFromDataUrl,
  extractDiplomaSourceTextFromFile,
  generateDiplomaMcqExam,
  generateStudentSelfExamWithAi,
  logDiplomaActivity,
  makeId,
  parseDiplomaExamTextWithAi,
  recordRichDiplomaAttempt,
  reinforceDiplomaMistakeWithAi,
  rephraseDiplomaExamWithAi,
  saveDiplomaBankQuestion,
  saveDiplomaExam,
  saveDiplomaSource,
  saveVerifiedCertificate,
  sendScopedDiplomaNotification,
  transitionDiplomaApprovalStatus,
} from '../../services/platformService';
import {
  LEARNING_TECH_COURSE_ID,
  LEARNING_TECH_ORDERED_QUESTIONS,
} from '../../data/learningTechAppsQuestions';
import {
  TEACHING_SKILLS_COURSE_ID,
  TEACHING_SKILLS_QUESTIONS,
} from '../../data/teachingSkillsQuestions';
import {
  ACTION_RESEARCH_COURSE_ID,
  ACTION_RESEARCH_QUESTIONS,
} from '../../data/actionResearchQuestions';
import {
  INCLUSIVE_DESIGN_COURSE_ID,
  INCLUSIVE_DESIGN_QUESTIONS,
} from '../../data/inclusiveDesignQuestions';
import {
  EDU_RESEARCH_ACTION_COURSE_ID,
  EDU_RESEARCH_ACTION_QUESTIONS,
} from '../../data/eduResearchActionQuestions';
import {
  EDU_THOUGHT_APPS_COURSE_ID,
  EDU_THOUGHT_APPS_QUESTIONS,
} from '../../data/eduThoughtAppsQuestions';
import {
  SUBJECT_KNOWLEDGE_COURSE_ID,
} from '../../data/subjectKnowledgeQuestions';
import {
  TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
} from '../../data/teachingSubjectKnowledge1Questions';
import {
  SOCIAL_PSYCHOLOGY_COURSE_ID,
} from '../../data/socialPsychologyQuestions';
import {
  ACTION_RESEARCH_CURR_COURSE_ID,
} from '../../data/actionResearchCurrQuestions';
import {
  ASSESSMENT_LEARNING_1_COURSE_ID,
} from '../../data/assessmentLearning1Questions';
import { LearningTechBundleBanner } from './LearningTechBundleBanner';
import { TeachingSkillsBundleBanner } from './TeachingSkillsBundleBanner';
import { ActionResearchBundleBanner } from './ActionResearchBundleBanner';
import { InclusiveDesignBundleBanner } from './InclusiveDesignBundleBanner';
import { EduResearchActionBundleBanner } from './EduResearchActionBundleBanner';
import { EduThoughtAppsBundleBanner } from './EduThoughtAppsBundleBanner';
import { SubjectKnowledgeBundleBanner } from './SubjectKnowledgeBundleBanner';
import { TeachingSubjectKnowledge1BundleBanner } from './TeachingSubjectKnowledge1BundleBanner';
import { SocialPsychologyBundleBanner } from './SocialPsychologyBundleBanner';
import { ActionResearchCurrBundleBanner } from './ActionResearchCurrBundleBanner';
import { AssessmentLearning1BundleBanner } from './AssessmentLearning1BundleBanner';
import { copyTextSafely, getShareableAppOrigin } from '../../lib/clipboard';
import {
  buildDiplomaExamAlertWhatsAppMessage,
  buildWhatsAppUrl,
  isValidWhatsAppPhone,
} from '../../lib/whatsapp';
import { DiplomaPrintTemplates, type DiplomaPrintPayload } from './DiplomaPrintTemplates';
import { DiplomaAdminAnalyticsModal } from './DiplomaAdminAnalyticsModal';
import { DiplomaBatchExamFactoryModal } from './DiplomaBatchExamFactoryModal';
import { PublicDiplomaLinkManagerModal } from './PublicDiplomaLinkManagerModal';
import {
  APPROVAL_STATUS_LABELS,
  canAccessCourse,
  canAccessDepartment,
  doesDiplomaCourseMatchDepartment,
  doesDiplomaSourceMatchCourse,
  hasDiplomaPerm,
  isSourceExamEligible,
  normalizeArabicDiplomaText,
  QUESTION_TYPE_LABELS,
  type DiplomaSharedContext,
} from './diplomaTypes';

interface DiplomaExamsEngineViewProps {
  ctx: DiplomaSharedContext;
}

function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildRuntimeQuestions(exam: DiplomaExam): DiplomaMcqQuestion[] {
  let pool = [...(exam.questions || [])];
  if (exam.shuffleQuestions) {
    pool = fisherYatesShuffle(pool);
  }
  if (exam.randomSubsetCount && exam.randomSubsetCount > 0 && exam.randomSubsetCount < pool.length) {
    pool = pool.slice(0, exam.randomSubsetCount);
  }
  if (!exam.shuffleOptions) {
    return pool;
  }
  return pool.map((q) => {
    const qType: DiplomaQuestionType = q.questionType || 'mcq';
    if (qType !== 'mcq' || !Array.isArray(q.options) || q.options.length < 2) {
      return q;
    }
    const tagged = q.options.map((text, idx) => ({
      text,
      isCorrect: idx === q.correctIndex,
    }));
    const shuffled = fisherYatesShuffle(tagged);
    const nextCorrectIndex = Math.max(
      0,
      shuffled.findIndex((o) => o.isCorrect)
    );
    return {
      ...q,
      options: shuffled.map((o) => o.text),
      correctIndex: nextCorrectIndex,
    };
  });
}

export const DiplomaExamsEngineView: React.FC<DiplomaExamsEngineViewProps> = ({ ctx }) => {
  const [activeTab, setActiveTab] = useState<'official' | 'question_bank' | 'student_self'>(
    'official'
  );
  const [examSubjectFilter, setExamSubjectFilter] = useState<string>('all');
  const [examKindFilter, setExamKindFilter] = useState<'all' | 'official' | 'past_paper'>('all');
  const [libraryPullOpen, setLibraryPullOpen] = useState<boolean>(false);
  const [pullCourseId, setPullCourseId] = useState<string>('');
  const [pullFolderSection, setPullFolderSection] = useState<string>('all');
  const [pullSelectedSourceIds, setPullSelectedSourceIds] = useState<string[]>([]);
  const [showBundleBanners, setShowBundleBanners] = useState<boolean>(false);

  // Print, Analytics & Exam Alert WhatsApp Modal
  const [printPayload, setPrintPayload] = useState<DiplomaPrintPayload | null>(null);
  const [analyticsExam, setAnalyticsExam] = useState<DiplomaExam | null>(null);
  const [alertExam, setAlertExam] = useState<DiplomaExam | null>(null);
  const [alertCustomMsg, setAlertCustomMsg] = useState('');
  const [sendingAlertNotif, setSendingAlertNotif] = useState(false);

  // Exam Runner State
  const [takingExam, setTakingExam] = useState<DiplomaExam | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<DiplomaMcqQuestion[]>([]);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [subjectiveAnswers, setSubjectiveAnswers] = useState<Record<string, string>>({});
  const [matchingAnswers, setMatchingAnswers] = useState<Record<string, Record<string, string>>>(
    {}
  );
  const [orderingAnswers, setOrderingAnswers] = useState<Record<string, string[]>>({});
  const [essayEvals, setEssayEvals] = useState<DiplomaAttempt['essayEvaluations']>({});
  const [evaluatingQId, setEvaluatingQId] = useState<string | null>(null);
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [examStartedAt, setExamStartedAt] = useState<number>(0);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [submittingExam, setSubmittingExam] = useState(false);
  const [lastAttempt, setLastAttempt] = useState<DiplomaAttempt | null>(null);
  const [lastAttemptQuestions, setLastAttemptQuestions] = useState<DiplomaMcqQuestion[]>([]);
  const [lastAttemptSourceExam, setLastAttemptSourceExam] = useState<DiplomaExam | null>(null);
  const [rephrasingExamId, setRephrasingExamId] = useState<string | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [resultOverlayOpen, setResultOverlayOpen] = useState(false);
  const [resultReviewTab, setResultReviewTab] = useState<'mistakes' | 'correct' | 'all'>('mistakes');
  const autoSubmittedExamIdRef = useRef<string | null>(null);

  // Official Exam Builder Modal
  const [builderOpen, setBuilderOpen] = useState(false);
  const [exTitle, setExTitle] = useState('');
  const [exCourseId, setExCourseId] = useState('');
  const [exDeptId, setExDeptId] = useState('');
  const [exDuration, setExDuration] = useState(20);
  const [exMaxAttempts, setExMaxAttempts] = useState(2);
  const [exPassingPct, setExPassingPct] = useState(60);
  const [exOpenAt, setExOpenAt] = useState('');
  const [exCloseAt, setExCloseAt] = useState('');
  const [exRevealPolicy, setExRevealPolicy] = useState<DiplomaAnswerRevealPolicy>('immediate');
  const [exPublished, setExPublished] = useState(true);
  const [exShuffleQuestions, setExShuffleQuestions] = useState(true);
  const [exShuffleOptions, setExShuffleOptions] = useState(true);
  const [exRandomSubsetCount, setExRandomSubsetCount] = useState(0);
  const [builderStrictCourseFilter, setBuilderStrictCourseFilter] = useState(true);
  const [exSourceFolderFilter, setExSourceFolderFilter] = useState('all');
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);
  const [genFromFilesCount, setGenFromFilesCount] = useState(30);
  const [genFromFilesStyle, setGenFromFilesStyle] = useState<'mcq4' | 'true_false' | 'mixed'>('mixed');
  const [genIncludeMistakes, setGenIncludeMistakes] = useState(true);
  const [generatingFromFiles, setGeneratingFromFiles] = useState(false);
  const [batchFactoryOpen, setBatchFactoryOpen] = useState(false);
  const [publicLinkManagerOpen, setPublicLinkManagerOpen] = useState(false);
  const [bankVisibleLimit, setBankVisibleLimit] = useState(80);
  const [builderDirectText, setBuilderDirectText] = useState('');
  const [builderDirectFileName, setBuilderDirectFileName] = useState('');
  const [builderExtractingFile, setBuilderExtractingFile] = useState(false);
  const [exRequireVideoId, setExRequireVideoId] = useState('');
  const [exMinVideoPct, setExMinVideoPct] = useState(70);
  const [exRequireExamId, setExRequireExamId] = useState('');
  const [exMinExamPct, setExMinExamPct] = useState(60);

  // Quick Edit Official Exam Modal
  const [editingExam, setEditingExam] = useState<DiplomaExam | null>(null);
  const [editExTitle, setEditExTitle] = useState('');
  const [editExCourseId, setEditExCourseId] = useState('');
  const [editExDuration, setEditExDuration] = useState(20);
  const [editExPassingPct, setEditExPassingPct] = useState(60);
  const [editExIsPastPaper, setEditExIsPastPaper] = useState(false);
  const [editExYear, setEditExYear] = useState('');
  const [editExTerm, setEditExTerm] = useState('');
  const [editExShuffleQuestions, setEditExShuffleQuestions] = useState(true);
  const [editExPublished, setEditExPublished] = useState(true);
  const [editExOpenAt, setEditExOpenAt] = useState('');
  const [editExCloseAt, setEditExCloseAt] = useState('');
  const [editExInstructions, setEditExInstructions] = useState('');
  const [savingExamEdit, setSavingExamEdit] = useState(false);

  // Question Bank Builder
  const [qModalOpen, setQModalOpen] = useState(false);
  const [qCourseName, setQCourseName] = useState('');
  const [qType, setQType] = useState<DiplomaQuestionType>('mcq');
  const [qPrompt, setQPrompt] = useState('');
  const [qOpts, setQOpts] = useState(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState(0);
  const [qCorrectAnswer, setQCorrectAnswer] = useState('');
  const [qRubric, setQRubric] = useState('');
  const [qMatchingText, setQMatchingText] = useState('');
  const [qOrderingText, setQOrderingText] = useState('');
  const [qMarks, setQMarks] = useState(1);
  const [qDifficulty, setQDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [qFilterType, setQFilterType] = useState<string>('all');
  const [qFilterCourse, setQFilterCourse] = useState<string>('all');

  // Student Self-Exam Generator
  const [selfCourseId, setSelfCourseId] = useState('');
  const [selfFolderFilter, setSelfFolderFilter] = useState<string>('all');
  const [selectedSelfSourceIds, setSelectedSelfSourceIds] = useState<string[]>([]);
  const [selfCount, setSelfCount] = useState(15);
  const [selfDiff, setSelfDiff] = useState<'easy' | 'medium' | 'hard' | 'mixed'>('medium');
  const [selfTypes, setSelfTypes] = useState<DiplomaQuestionType[]>(['mcq', 'true_false']);
  const [generatingSelf, setGeneratingSelf] = useState(false);
  const [selfDirectText, setSelfDirectText] = useState('');
  const [selfDirectFileName, setSelfDirectFileName] = useState('');
  const [selfExtractingFile, setSelfExtractingFile] = useState(false);
  const [selfPreferExistingQs, setSelfPreferExistingQs] = useState(true);
  // Mega Bank-Direct Self-Exam Builder (up to 1,200 unique ordered questions, zero AI delay)
  const [bankBuildCount, setBankBuildCount] = useState<number>(100);
  const [bankBuildOrder, setBankBuildOrder] = useState<'ordered' | 'shuffled'>('ordered');
  const [bankBuildTypes, setBankBuildTypes] = useState<
    Array<'true_false' | 'mcq' | 'fill_blank' | 'why' | 'results'>
  >(['true_false', 'mcq', 'fill_blank', 'why', 'results']);

  // Mistake AI note
  const [reinforceMap, setReinforceMap] = useState<Record<string, string>>({});
  const [reinforcingId, setReinforcingId] = useState<string | null>(null);

  const canManageExams = ctx.isOwner || hasDiplomaPerm(ctx, 'exams');
  const canApproveContent = ctx.isOwner || hasDiplomaPerm(ctx, 'content_approval');

  const accessibleCourses = useMemo(
    () => ctx.courses.filter((c) => canAccessCourse(ctx, c) && !c.archived),
    [ctx]
  );

  const baseOfficialExams = useMemo(() => {
    return ctx.exams.filter((ex) => {
      if (ex.isPrivate || ex.examOrigin === 'student_self') return false;
      if (!ctx.isOwner && !canManageExams && !ex.publishedToDept && ex.createdByUid !== ctx.currentUserUid) {
        return false;
      }
      if (ex.departmentId && !canAccessDepartment(ctx, ex.departmentId)) return false;
      return true;
    });
  }, [ctx, canManageExams]);

  const visibleOfficialExams = useMemo(() => {
    return baseOfficialExams
      .filter((ex) => {
        if (examSubjectFilter === 'all') return true;
        const matchedCourse = accessibleCourses.find((c) => c.id === examSubjectFilter);
        return (
          ex.courseId === examSubjectFilter ||
          doesDiplomaSourceMatchCourse(ex, matchedCourse || { id: examSubjectFilter, name: examSubjectFilter })
        );
      })
      .filter((ex) => {
        if (examKindFilter === 'all') return true;
        if (examKindFilter === 'past_paper') return Boolean(ex.isPastPaper);
        return !ex.isPastPaper;
      });
  }, [baseOfficialExams, examSubjectFilter, examKindFilter, accessibleCourses]);

  const mySelfExams = useMemo(() => {
    return ctx.exams.filter(
      (ex) =>
        (ex.isPrivate || ex.examOrigin === 'student_self') &&
        ex.createdByUid === ctx.currentUserUid
    );
  }, [ctx.exams, ctx.currentUserUid]);

  const visibleBankQuestions = useMemo(() => {
    return ctx.questionBank
      .filter((q) => {
        if (canManageExams || canApproveContent) return true;
        return q.approvalStatus === 'approved' || q.createdByUid === ctx.currentUserUid;
      })
      .filter((q) => (qFilterType === 'all' ? true : q.questionType === qFilterType))
      .filter((q) =>
        qFilterCourse === 'all'
          ? true
          : doesDiplomaSourceMatchCourse(q, { id: '', name: qFilterCourse })
      );
  }, [ctx.questionBank, canManageExams, canApproveContent, ctx.currentUserUid, qFilterType, qFilterCourse]);

  const serializeSourceContent = (s: DiplomaSource): string => {
    const focusLines = (s.focusPoints || [])
      .map((fp) => `${fp.title}: ${fp.detail}${fp.examTrap ? ` (تنبيه: ${fp.examTrap})` : ''}`)
      .join('\n');
    const essentials = (s.preDiplomaEssentials || []).join('\n');
    const body = [s.extractedText, s.summary, focusLines, essentials]
      .filter((p) => Boolean(p && p.trim()))
      .join('\n\n');
    return body ? `=== ملف: ${s.title} (${s.courseName}) ===\n${body}` : `=== ملف: ${s.title} (${s.courseName}) ===`;
  };

  // Consume deep-linked exam scope launched from Library folders/courses
  useEffect(() => {
    const scope = ctx.preselectedExamScope;
    if (!scope) return;
    const matchedCourse = accessibleCourses.find((c) =>
      doesDiplomaSourceMatchCourse({ courseId: scope.courseId, courseName: scope.courseName }, c)
    );
    const eligibleScopeIds = (scope.sourceIds || []).filter((id) => {
      const found = ctx.sources.find((s) => s.id === id);
      if (!found) return false;
      if (isSourceExamEligible(found)) return true;
      return (
        Boolean(scope.openSelfExam) &&
        found.createdByUid === ctx.currentUserUid &&
        (found.approvalStatus || 'approved') !== 'rejected'
      );
    });
    if (scope.openOfficialBuilder && canManageExams) {
      setActiveTab('official');
      if (scope.departmentId) setExDeptId(scope.departmentId);
      if (matchedCourse) setExCourseId(matchedCourse.id);
      if (scope.folderSection) setExSourceFolderFilter(scope.folderSection);
      if (eligibleScopeIds.length > 0) {
        setSelectedSourceIds(eligibleScopeIds);
      }
      setBuilderStrictCourseFilter(true);
      setBuilderOpen(true);
    } else if (scope.openSelfExam || scope.openMistakesTab) {
      setActiveTab('student_self');
      if (matchedCourse) setSelfCourseId(matchedCourse.id);
      if (eligibleScopeIds.length > 0) {
        setSelectedSelfSourceIds(eligibleScopeIds);
      }
    } else if (matchedCourse || scope.courseId) {
      setActiveTab('official');
      setExamSubjectFilter(matchedCourse?.id || scope.courseId || 'all');
      if (matchedCourse) setPullCourseId(matchedCourse.id);
    }
  }, [ctx.preselectedExamScope?.nonce]);

  const builderFilteredCourses = useMemo(() => {
    if (!exDeptId) return accessibleCourses;
    return accessibleCourses.filter((c) =>
      doesDiplomaCourseMatchDepartment(c, exDeptId, ctx.departments)
    );
  }, [accessibleCourses, exDeptId, ctx.departments]);

  const builderFolderOptions = useMemo(() => {
    if (exDeptId && builderFilteredCourses.length === 0 && !exCourseId) return [] as string[];
    const selectedCourse = builderFilteredCourses.find((c) => c.id === exCourseId);
    if (exCourseId && !selectedCourse) return [] as string[];
    const folders = new Set<string>(selectedCourse?.librarySections || []);
    ctx.sources.forEach((s) => {
      if (!isSourceExamEligible(s)) return;
      if (selectedCourse) {
        if (!doesDiplomaSourceMatchCourse(s, selectedCourse)) return;
        if (exDeptId && s.departmentId && s.departmentId !== exDeptId) return;
      } else if (exDeptId && s.departmentId !== exDeptId) {
        return;
      } else if (!exDeptId && !selectedCourse) {
        return;
      }
      if (s.folderSection?.trim()) folders.add(s.folderSection.trim());
    });
    return Array.from(folders);
  }, [ctx.sources, builderFilteredCourses, exCourseId, exDeptId]);

  const pullActiveCourse = useMemo(
    () => accessibleCourses.find((c) => c.id === pullCourseId) || accessibleCourses[0] || null,
    [accessibleCourses, pullCourseId]
  );

  const pullCourseSections = useMemo(() => {
    if (!pullActiveCourse) return [] as string[];
    const set = new Set<string>(pullActiveCourse.librarySections || []);
    ctx.sources.forEach((s) => {
      if (!isSourceExamEligible(s)) return;
      if (s.departmentId && !canAccessDepartment(ctx, s.departmentId)) return;
      if (doesDiplomaSourceMatchCourse(s, pullActiveCourse)) {
        if (s.folderSection?.trim()) set.add(s.folderSection.trim());
      }
    });
    return Array.from(set);
  }, [ctx, pullActiveCourse]);

  const pullFilteredLibrarySources = useMemo(() => {
    if (!pullActiveCourse) return [] as DiplomaSource[];
    return ctx.sources.filter((s) => {
      if (!isSourceExamEligible(s)) return false;
      if (s.departmentId && !canAccessDepartment(ctx, s.departmentId)) return false;
      if (!doesDiplomaSourceMatchCourse(s, pullActiveCourse)) return false;
      if (pullFolderSection !== 'all' && (s.folderSection?.trim() || '') !== pullFolderSection) return false;
      return true;
    });
  }, [ctx, pullActiveCourse, pullFolderSection]);

  const accessibleBuilderSources = useMemo(() => {
    const selectedCourse = builderFilteredCourses.find((c) => c.id === exCourseId);
    if (builderStrictCourseFilter) {
      if (!exCourseId && !exDeptId) return [] as DiplomaSource[];
      if (exCourseId && !selectedCourse) return [] as DiplomaSource[];
      if (exDeptId && !exCourseId && builderFilteredCourses.length === 0) {
        return ctx.sources.filter(
          (s) =>
            (isSourceExamEligible(s) || s.createdByUid === ctx.currentUserUid) &&
            s.departmentId === exDeptId &&
            canAccessDepartment(ctx, s.departmentId)
        );
      }
    }
    const filtered = ctx.sources.filter((s) => {
      if (!isSourceExamEligible(s) && s.createdByUid !== ctx.currentUserUid) return false;
      if (s.departmentId && !canAccessDepartment(ctx, s.departmentId)) return false;
      if (builderStrictCourseFilter) {
        if (selectedCourse) {
          if (!doesDiplomaSourceMatchCourse(s, selectedCourse)) return false;
          if (exDeptId && s.departmentId && s.departmentId !== exDeptId) return false;
        } else if (exDeptId) {
          if (s.departmentId !== exDeptId) return false;
        }
        if (exSourceFolderFilter !== 'all' && (s.folderSection?.trim() || '') !== exSourceFolderFilter) {
          return false;
        }
      }
      return true;
    });
    if (!selectedCourse) return filtered;
    return [...filtered].sort((a, b) => {
      const aMatch = doesDiplomaSourceMatchCourse(a, selectedCourse) ? 0 : 1;
      const bMatch = doesDiplomaSourceMatchCourse(b, selectedCourse) ? 0 : 1;
      return aMatch - bMatch;
    });
  }, [ctx, builderFilteredCourses, exCourseId, exDeptId, builderStrictCourseFilter, exSourceFolderFilter]);

  const builderScopedBankQuestions = useMemo(() => {
    const selectedCourse = builderFilteredCourses.find((c) => c.id === exCourseId);
    if (builderStrictCourseFilter) {
      if (!exCourseId && !exDeptId) return [];
      if (exCourseId && !selectedCourse) return [];
    }
    return ctx.questionBank.filter((q) => {
      if (!canManageExams && !canApproveContent && q.approvalStatus !== 'approved' && q.createdByUid !== ctx.currentUserUid) {
        return false;
      }
      if (!builderStrictCourseFilter) return true;
      if (selectedCourse) {
        if (!doesDiplomaSourceMatchCourse(q, selectedCourse)) return false;
        if (exDeptId && q.departmentId && q.departmentId !== exDeptId) return false;
      } else if (exDeptId) {
        if (q.departmentId !== exDeptId) return false;
      }
      return true;
    });
  }, [ctx.questionBank, builderFilteredCourses, exCourseId, exDeptId, builderStrictCourseFilter, canManageExams, canApproveContent, ctx.currentUserUid]);

  const activeSelfCourse = useMemo(
    () => accessibleCourses.find((c) => c.id === selfCourseId) || accessibleCourses[0] || null,
    [accessibleCourses, selfCourseId]
  );

  const selfCourseSections = useMemo(() => {
    if (!activeSelfCourse) return [] as string[];
    const set = new Set<string>(activeSelfCourse.librarySections || []);
    ctx.sources.forEach((s) => {
      const usable =
        isSourceExamEligible(s) ||
        (s.createdByUid === ctx.currentUserUid && (s.approvalStatus || 'approved') !== 'rejected');
      if (doesDiplomaSourceMatchCourse(s, activeSelfCourse) && usable) {
        if (s.folderSection?.trim()) set.add(s.folderSection.trim());
      }
    });
    return Array.from(set);
  }, [ctx.sources, ctx.currentUserUid, activeSelfCourse]);

  const selfCourseApprovedSources = useMemo(() => {
    if (!activeSelfCourse) return [];
    return ctx.sources.filter(
      (s) =>
        doesDiplomaSourceMatchCourse(s, activeSelfCourse) &&
        (isSourceExamEligible(s) ||
          (s.createdByUid === ctx.currentUserUid && (s.approvalStatus || 'approved') !== 'rejected')) &&
        (!s.departmentId || canAccessDepartment(ctx, s.departmentId)) &&
        (selfFolderFilter === 'all' || (s.folderSection?.trim() || '') === selfFolderFilter)
    );
  }, [ctx, activeSelfCourse, selfFolderFilter]);

  useEffect(() => {
    const scopeIds = ctx.preselectedExamScope?.openSelfExam
      ? ctx.preselectedExamScope.sourceIds
      : undefined;
    if (scopeIds && scopeIds.length > 0 && selfCourseApprovedSources.some((s) => scopeIds.includes(s.id))) {
      setSelectedSelfSourceIds(scopeIds.filter((id) => selfCourseApprovedSources.some((s) => s.id === id)));
      return;
    }
    setSelectedSelfSourceIds(selfCourseApprovedSources.map((s) => s.id));
  }, [activeSelfCourse?.id, selfCourseApprovedSources.length, ctx.preselectedExamScope?.nonce]);

  const getDraftStorageKey = (examId: string) =>
    `diploma_exam_draft_${ctx.currentUserUid || 'anon'}_${examId}`;

  // Countdown timer for active exam + auto-submit immediately at 00:00
  useEffect(() => {
    if (!takingExam) {
      autoSubmittedExamIdRef.current = null;
      return;
    }
    if (secondsLeft <= 0) {
      if (autoSubmittedExamIdRef.current !== takingExam.id) {
        autoSubmittedExamIdRef.current = takingExam.id;
        void handleSubmitActiveExam();
      }
      return;
    }
    const t = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [takingExam, secondsLeft]);

  // Anti-cheat tab visibility focus monitor
  useEffect(() => {
    if (!takingExam) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        setTabSwitchCount((c) => c + 1);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [takingExam]);

  // Lock page scroll so distraction-free fullscreen exam / mistakes page owns the entire viewport
  useEffect(() => {
    if (!takingExam && !(resultOverlayOpen && lastAttempt)) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [takingExam, resultOverlayOpen, lastAttempt]);

  // Auto-save exam draft to localStorage while solving
  useEffect(() => {
    if (!takingExam) return;
    try {
      const payload = {
        examId: takingExam.id,
        activeQuestions,
        mcqAnswers,
        subjectiveAnswers,
        matchingAnswers,
        orderingAnswers,
        flaggedIds,
        secondsLeft,
        tabSwitchCount,
        savedAt: Date.now(),
      };
      window.localStorage.setItem(getDraftStorageKey(takingExam.id), JSON.stringify(payload));
    } catch {
      // ignore storage quota
    }
  }, [
    takingExam,
    activeQuestions,
    mcqAnswers,
    subjectiveAnswers,
    matchingAnswers,
    orderingAnswers,
    flaggedIds,
    secondsLeft,
    tabSwitchCount,
  ]);

  const startExamRunner = (exam: DiplomaExam) => {
    if (!exam.questions || exam.questions.length === 0) {
      ctx.notify('error', 'هذا الامتحان لا يحتوي على أسئلة بعد.');
      return;
    }
    const myAttemptsCount = ctx.attempts.filter(
      (a) => a.examId === exam.id && a.ownerUid === ctx.currentUserUid
    ).length;
    if (exam.maxAttempts && myAttemptsCount >= exam.maxAttempts && !ctx.isOwner) {
      ctx.notify('error', `وصلت للحد الأقصى للمحاولات المسموح بها (${exam.maxAttempts}).`);
      return;
    }
    const now = Date.now();
    if (exam.openAt && new Date(exam.openAt).getTime() > now && !ctx.isOwner) {
      ctx.notify('error', 'لم يفتح موعد هذا الامتحان بعد.');
      return;
    }
    if (exam.closeAt && new Date(exam.closeAt).getTime() < now && !ctx.isOwner) {
      ctx.notify('error', 'انتهى الوقت المحدد لدخول هذا الامتحان.');
      return;
    }

    if (!ctx.isOwner && !canManageExams && exam.unlockRule) {
      const unlockCheck = evaluateLessonUnlockStatus({
        rule: exam.unlockRule,
        videoProgressList: ctx.videoProgress || [],
        examAttempts: ctx.attempts.filter((a) => a.ownerUid === ctx.currentUserUid),
      });
      if (unlockCheck.locked) {
        ctx.notify('error', unlockCheck.reasons.map((r) => r.label).join(' · '));
        return;
      }
    }

    // Attempt to restore interrupted draft first
    let restored = false;
    try {
      const raw = window.localStorage.getItem(getDraftStorageKey(exam.id));
      if (raw) {
        const parsed = JSON.parse(raw) as {
          examId?: string;
          activeQuestions?: DiplomaMcqQuestion[];
          mcqAnswers?: Record<string, number>;
          subjectiveAnswers?: Record<string, string>;
          matchingAnswers?: Record<string, Record<string, string>>;
          orderingAnswers?: Record<string, string[]>;
          flaggedIds?: string[];
          secondsLeft?: number;
          tabSwitchCount?: number;
        };
        if (
          parsed &&
          parsed.examId === exam.id &&
          Array.isArray(parsed.activeQuestions) &&
          parsed.activeQuestions.length > 0 &&
          (parsed.secondsLeft ?? 0) > 10
        ) {
          setActiveQuestions(parsed.activeQuestions);
          setMcqAnswers(parsed.mcqAnswers || {});
          setSubjectiveAnswers(parsed.subjectiveAnswers || {});
          setMatchingAnswers(parsed.matchingAnswers || {});
          setOrderingAnswers(parsed.orderingAnswers || {});
          setFlaggedIds(parsed.flaggedIds || []);
          setSecondsLeft(parsed.secondsLeft || (exam.durationMinutes || 15) * 60);
          setTabSwitchCount(parsed.tabSwitchCount || 0);
          setRestoredFromDraft(true);
          restored = true;
        }
      }
    } catch {
      restored = false;
    }

    if (!restored) {
      const runtimeQs = buildRuntimeQuestions(exam);
      const initialOrdering: Record<string, string[]> = {};
      runtimeQs.forEach((q) => {
        if (q.questionType === 'ordering' && Array.isArray(q.orderingItems)) {
          initialOrdering[q.id] = [...q.orderingItems].reverse();
        }
      });
      setActiveQuestions(runtimeQs);
      setMcqAnswers({});
      setSubjectiveAnswers({});
      setMatchingAnswers({});
      setOrderingAnswers(initialOrdering);
      setFlaggedIds([]);
      setSecondsLeft((exam.durationMinutes || 15) * 60);
      setTabSwitchCount(0);
      setRestoredFromDraft(false);
    }

    setTakingExam(exam);
    setEssayEvals({});
    setLastAttempt(null);
    setResultOverlayOpen(false);
    setShowExitConfirm(false);
    autoSubmittedExamIdRef.current = null;
    setExamStartedAt(Date.now());
  };

  const isQuestionAnswered = (q: DiplomaMcqQuestion): boolean => {
    const qType: DiplomaQuestionType = q.questionType || 'mcq';
    if (qType === 'mcq' || qType === 'true_false') {
      return typeof mcqAnswers[q.id] === 'number';
    }
    if (qType === 'fill_blank' || qType === 'short_answer' || qType === 'essay') {
      return Boolean((subjectiveAnswers[q.id] || '').trim());
    }
    if (qType === 'matching') {
      return (
        Array.isArray(q.matchingPairs) &&
        q.matchingPairs.length > 0 &&
        q.matchingPairs.every((p) => Boolean(matchingAnswers[q.id]?.[p.left]))
      );
    }
    if (qType === 'ordering') {
      return Array.isArray(orderingAnswers[q.id]) && orderingAnswers[q.id].length > 0;
    }
    return false;
  };

  const handleRetakeRephrasedExam = async (
    baseExam: DiplomaExam,
    overrideQuestions?: DiplomaMcqQuestion[]
  ) => {
    const sourceQs =
      overrideQuestions && overrideQuestions.length > 0
        ? overrideQuestions
        : baseExam.questions || [];
    if (sourceQs.length === 0) {
      ctx.notify('error', 'لا توجد أسئلة في هذا الامتحان لإعادة صياغتها.');
      return;
    }
    setRephrasingExamId(baseExam.id);
    ctx.notify('info', `جاري إعادة صياغة ${sourceQs.length} سؤالاً بصياغة جديدة ومختلفة...`);
    try {
      const rephrasedQs = await rephraseDiplomaExamWithAi({
        examTitle: baseExam.title,
        courseName: baseExam.courseName,
        questions: sourceQs,
      });
      const now = new Date().toISOString();
      const baseTitle = baseExam.title.replace(/^إعادة بصياغة مختلفة:\s*/, '');
      const variantExam: DiplomaExam = {
        ...baseExam,
        id: `dexm_rp_${Date.now()}`,
        title: `إعادة بصياغة مختلفة: ${baseTitle}`.slice(0, 220),
        questions: rephrasedQs,
        totalMarks: rephrasedQs.reduce((s, q) => s + (q.marks || 1), 0),
        shuffleQuestions: true,
        shuffleOptions: true,
        examOrigin: 'student_self',
        examKind: 'practice',
        isPrivate: true,
        publishedToDept: false,
        maxAttempts: 99,
        answerRevealPolicy: 'immediate',
        openAt: undefined,
        closeAt: undefined,
        unlockRule: undefined,
        createdAt: now,
        updatedAt: now,
      };
      ctx.notify(
        'success',
        `تم تجهيز نسخة جديدة بنفس الأسئلة بصياغات مختلفة (${rephrasedQs.length} سؤالاً) — ابدأ الحل الآن!`
      );
      startExamRunner(variantExam);
    } catch (err) {
      ctx.notify(
        'error',
        err instanceof Error ? err.message : 'تعذر إعادة صياغة الامتحان حالياً.'
      );
    } finally {
      setRephrasingExamId(null);
    }
  };

  const handleEvaluateEssayQuestion = async (q: DiplomaMcqQuestion) => {
    const stuAns = subjectiveAnswers[q.id] || '';
    if (!stuAns.trim()) {
      ctx.notify('error', 'اكتب إجابتك أولاً قبل طلب التقييم الاسترشادي.');
      return;
    }
    setEvaluatingQId(q.id);
    try {
      const res = await evaluateDiplomaEssayWithAi({
        prompt: q.prompt,
        studentAnswer: stuAns,
        modelAnswer: q.correctAnswer,
        rubric: q.rubric,
        maxMarks: q.marks || 5,
        courseName: takingExam?.courseName,
      });
      setEssayEvals((prev) => ({
        ...(prev || {}),
        [q.id]: res,
      }));
      ctx.notify('info', 'تم إصدار تقييم استرشادي آلي (غير نهائي).');
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر التقييم الاسترشادي.');
    } finally {
      setEvaluatingQId(null);
    }
  };

  const handleSubmitActiveExam = async () => {
    if (!takingExam || submittingExam) return;
    setSubmittingExam(true);
    const submittedExamSnapshot = takingExam;
    const submittedQuestions =
      activeQuestions.length > 0 ? activeQuestions : takingExam.questions;
    const usedSec = Math.max(1, Math.round((Date.now() - examStartedAt) / 1000));

    let openedImmediately = false;
    const openResultNow = (attempt: DiplomaAttempt) => {
      if (openedImmediately) return;
      openedImmediately = true;
      setLastAttempt(attempt);
      setLastAttemptQuestions(submittedQuestions);
      setLastAttemptSourceExam(submittedExamSnapshot);
      setResultReviewTab(attempt.wrongCount > 0 ? 'mistakes' : 'correct');
      setResultOverlayOpen(true);
      setTakingExam(null);
      setActiveQuestions([]);
      setRestoredFromDraft(false);
      setShowExitConfirm(false);
    };

    try {
      window.localStorage.removeItem(getDraftStorageKey(submittedExamSnapshot.id));
    } catch {
      // ignore
    }

    try {
      const res = await recordRichDiplomaAttempt({
        exam: submittedExamSnapshot,
        questionsOverride: submittedQuestions,
        answers: mcqAnswers,
        subjectiveAnswers,
        matchingAnswers,
        orderingAnswers,
        essayEvaluations: essayEvals,
        flaggedIds,
        durationUsedSeconds: usedSec,
        tabSwitchCount,
        pointsConfig: ctx.pointsConfig,
        existingMistakes: ctx.mistakes,
        ownerUid: ctx.currentUserUid,
        ownerName: ctx.currentUserName,
        onImmediateAttempt: openResultNow,
      });
      openResultNow(res.attempt);
      ctx.onPatchLocalState({
        diplomaAttempts: [res.attempt, ...ctx.attempts.filter((a) => a.id !== res.attempt.id)],
        diplomaMistakes: res.updatedMistakes,
      });
      ctx.notify(
        'success',
        `تم تسليم الامتحان فوراً! نتيجتك: ${res.attempt.scorePct}%${
          res.attempt.wrongCount > 0
            ? ` · ${res.attempt.wrongCount} خطأ معروض الآن في صفحة الأخطاء`
            : ' · بدون أي خطأ'
        }${res.masteredCount > 0 ? ` · أتقنت ${res.masteredCount} سؤالاً` : ''}.`
      );
    } catch (err) {
      ctx.notify(
        'error',
        err instanceof Error
          ? `تم عرض النتيجة لكن تعذر الحفظ السحابي: ${err.message}`
          : 'تعذر حفظ المحاولة في السحابة، تحقق من الاتصال.'
      );
    } finally {
      setSubmittingExam(false);
    }
  };

  const startMistakesDrillExam = (
    items: Array<{
      id: string;
      prompt: string;
      options: string[];
      correctIndex: number;
      correctAnswer: string;
      explanation?: string;
      focusTip?: string;
      courseName?: string;
      questionType?: DiplomaQuestionType;
    }>,
    label: string,
    courseNameFallback = 'مراجعة الأخطاء'
  ) => {
    const valid = items.filter(
      (x) => x.prompt && Array.isArray(x.options) && x.options.length >= 2
    );
    if (valid.length === 0) {
      ctx.notify('info', 'لا توجد أسئلة موضوعية (صح وخطأ / اختر) قابلة لإعادة الحل حالياً.');
      return;
    }
    const now = new Date().toISOString();
    const mappedQs: DiplomaMcqQuestion[] = valid.map((m, idx) => {
      const safeOpts = m.options.slice(0, 4);
      const isTf =
        safeOpts.length === 2 && safeOpts[0].trim() === 'صح' && safeOpts[1].trim().includes('خط');
      const safeIdx = Math.min(safeOpts.length - 1, Math.max(0, m.correctIndex || 0));
      return {
        id: `dmq_retry_${m.id}_${idx}`,
        questionType: m.questionType || (isTf ? 'true_false' : 'mcq'),
        prompt: m.prompt,
        options: safeOpts,
        correctIndex: safeIdx,
        correctAnswer: m.correctAnswer || safeOpts[safeIdx],
        explanation: m.explanation || `الإجابة الصحيحة: ${m.correctAnswer || safeOpts[safeIdx]}`,
        focusTip: m.focusTip || `تثبيت الخطأ السابق: ${m.correctAnswer || safeOpts[safeIdx]}`,
        courseName: m.courseName || courseNameFallback,
        marks: 1,
      };
    });
    const drillExam: DiplomaExam = {
      id: makeId('ddrill'),
      title: label,
      courseName: courseNameFallback,
      durationMinutes: Math.max(10, Math.round(mappedQs.length * 1.2)),
      questions: mappedQs,
      questionTypes: Array.from(new Set(mappedQs.map((q) => q.questionType || 'mcq'))),
      shuffleQuestions: true,
      shuffleOptions: false,
      includesMistakesCount: mappedQs.length,
      mode: 'mistakes_drill',
      examOrigin: 'student_self',
      examKind: 'practice',
      totalMarks: mappedQs.length,
      passingScorePct: 80,
      answerRevealPolicy: 'immediate',
      isPrivate: true,
      publishedToDept: false,
      maxAttempts: 99,
      createdByUid: ctx.currentUserUid,
      createdByName: ctx.currentUserName,
      createdAt: now,
      updatedAt: now,
    };
    setLastAttempt(null);
    startExamRunner(drillExam);
  };

  const handleSaveBankQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qPrompt.trim()) return;
    try {
      const matchingPairs =
        qType === 'matching'
          ? qMatchingText
              .split('\n')
              .map((line) => line.split('='))
              .filter((parts) => parts.length >= 2)
              .map((parts) => ({ left: parts[0].trim(), right: parts.slice(1).join('=').trim() }))
          : undefined;
      const orderingItems =
        qType === 'ordering'
          ? qOrderingText
              .split('\n')
              .map((x) => x.trim())
              .filter(Boolean)
          : undefined;
      const opts =
        qType === 'true_false'
          ? ['صح', 'خطأ']
          : qType === 'mcq'
          ? qOpts.map((o) => o.trim()).filter(Boolean)
          : undefined;

      const saved = await saveDiplomaBankQuestion({
        id: makeId('dbkq'),
        courseName: qCourseName || accessibleCourses[0]?.name || 'أصول التربية',
        questionType: qType,
        prompt: qPrompt.trim(),
        options: opts,
        correctIndex: qType === 'mcq' || qType === 'true_false' ? qCorrectIdx : undefined,
        correctAnswer:
          qType === 'mcq' || qType === 'true_false'
            ? opts?.[qCorrectIdx] || ''
            : qCorrectAnswer.trim(),
        matchingPairs,
        orderingItems,
        rubric: qRubric.trim() || undefined,
        difficulty: qDifficulty,
        marks: qMarks,
        approvalStatus: canApproveContent || ctx.isOwner ? 'approved' : 'pending_review',
        createdByUid: ctx.currentUserUid,
        createdByName: ctx.currentUserName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      ctx.onPatchLocalState({ diplomaQuestionBank: [saved, ...ctx.questionBank] });
      setQModalOpen(false);
      setQPrompt('');
      setQCorrectAnswer('');
      ctx.notify('success', 'تمت إضافة السؤال إلى بنك الأسئلة.');
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ السؤال.');
    }
  };

  const handleCreateOfficialExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exTitle.trim() || selectedBankIds.length === 0) {
      ctx.notify('error', 'أدخل عنوان الامتحان واختر سؤالاً واحداً على الأقل من بنك الأسئلة.');
      return;
    }
    const chosenQs = ctx.questionBank.filter((q) => selectedBankIds.includes(q.id));
    const mappedQs: DiplomaMcqQuestion[] = chosenQs.map((q) => ({
      id: q.id,
      questionType: q.questionType,
      prompt: q.prompt,
      options: q.options || [],
      correctIndex: q.correctIndex ?? 0,
      correctAnswer: q.correctAnswer || q.options?.[q.correctIndex ?? 0] || '',
      acceptedAnswers: q.acceptedAnswers,
      matchingPairs: q.matchingPairs,
      orderingItems: q.orderingItems,
      rubric: q.rubric,
      marks: q.marks || 1,
      explanation: q.explanation || '',
      focusTip: q.focusTip || '',
      courseName: q.courseName,
    }));
    const course = accessibleCourses.find((c) => c.id === exCourseId);
    const dept = ctx.departments.find((d) => d.id === exDeptId);
    const now = new Date().toISOString();

    const reqVid = (ctx.videoLessons || []).find((v) => v.id === exRequireVideoId);
    const reqExm = ctx.exams.find((x) => x.id === exRequireExamId);
    const unlockRulePayload: LessonUnlockRule | undefined =
      exRequireVideoId || exRequireExamId
        ? {
            ...(exRequireVideoId
              ? {
                  requireVideoId: exRequireVideoId,
                  requireVideoTitle: reqVid?.title || '',
                  minVideoPercent: exMinVideoPct,
                }
              : {}),
            ...(exRequireExamId
              ? {
                  requireExamId: exRequireExamId,
                  requireExamTitle: reqExm?.title || '',
                  minExamPercent: exMinExamPct,
                }
              : {}),
          }
        : undefined;

    const examObj: DiplomaExam = {
      id: makeId('dexm'),
      title: exTitle.trim(),
      courseId: course?.id,
      courseName: course?.name || chosenQs[0]?.courseName || 'عام',
      departmentId: dept?.id || ctx.memberProfile?.departmentId,
      departmentName: dept?.name || ctx.memberProfile?.departmentName,
      trackId: course?.trackIds?.[0] || dept?.trackId,
      durationMinutes: exDuration,
      questions: mappedQs,
      questionTypes: Array.from(new Set(chosenQs.map((q) => q.questionType))),
      sourceIds: selectedSourceIds.slice(0, 30),
      sourceFolderFilter: exSourceFolderFilter !== 'all' ? exSourceFolderFilter : undefined,
      shuffleQuestions: exShuffleQuestions,
      shuffleOptions: exShuffleOptions,
      randomSubsetCount: exRandomSubsetCount > 0 ? exRandomSubsetCount : undefined,
      includesMistakesCount: 0,
      mode: 'standard',
      examOrigin: 'official',
      examKind: 'official',
      totalMarks: mappedQs.reduce((s, q) => s + (q.marks || 1), 0),
      passingScorePct: exPassingPct,
      answerRevealPolicy: exRevealPolicy,
      isPrivate: false,
      publishedToDept: exPublished,
      openAt: exOpenAt || undefined,
      closeAt: exCloseAt || undefined,
      maxAttempts: exMaxAttempts,
      createdByRole: ctx.isOwner ? 'owner' : 'dept_admin',
      createdByUid: ctx.currentUserUid,
      createdByName: ctx.currentUserName,
      ...(exRequireVideoId ? { linkedVideoId: exRequireVideoId } : {}),
      ...(unlockRulePayload ? { unlockRule: unlockRulePayload } : {}),
      createdAt: now,
      updatedAt: now,
    };

    await saveDiplomaExam(examObj);
    ctx.onPatchLocalState({ diplomaExams: [examObj, ...ctx.exams] });
    if (exPublished) {
      const notif = await sendScopedDiplomaNotification({
        departmentId: examObj.departmentId,
        courseId: examObj.courseId,
        trackId: examObj.trackId,
        kind: 'exam_published',
        title: `امتحان رسمي جديد: ${examObj.title}`,
        body: `المادة: ${examObj.courseName} · المدة: ${examObj.durationMinutes} دقيقة · عدد الأسئلة: ${
          examObj.randomSubsetCount && examObj.randomSubsetCount > 0
            ? examObj.randomSubsetCount
            : examObj.questions.length
        }`,
        linkTab: 'exams',
        linkEntityId: examObj.id,
      }).catch(() => null);
      if (notif) {
        ctx.onPatchLocalState({ diplomaNotifications: [notif, ...ctx.notifications] });
      }
    }
    void logDiplomaActivity({
      departmentId: examObj.departmentId,
      departmentName: examObj.departmentName,
      actorUid: ctx.currentUserUid,
      actorName: ctx.currentUserName,
      actorRole: ctx.memberRole,
      action: 'إنشاء ونشر امتحان رسمي',
      targetType: 'exam',
      targetId: examObj.id,
      targetTitle: examObj.title,
      afterSummary: selectedSourceIds.length > 0 ? `معتمد على ${selectedSourceIds.length} ملف من المكتبة` : undefined,
    });
    setBuilderOpen(false);
    setExTitle('');
    setSelectedBankIds([]);
    setSelectedSourceIds([]);
    ctx.notify('success', `تم إنشاء الامتحان "${examObj.title}" بـ ${mappedQs.length} سؤال.`);
  };

  const openEditOfficialExam = (ex: DiplomaExam) => {
    setEditingExam(ex);
    setEditExTitle(ex.title);
    const matchedCourse =
      accessibleCourses.find((c) => c.id === ex.courseId) ||
      accessibleCourses.find((c) => doesDiplomaSourceMatchCourse(ex, c));
    setEditExCourseId(matchedCourse?.id || '');
    setEditExDuration(ex.durationMinutes || 20);
    setEditExPassingPct(ex.passingScorePct ?? 60);
    setEditExIsPastPaper(Boolean(ex.isPastPaper));
    setEditExYear(ex.examYear || '');
    setEditExTerm(ex.examTerm || '');
    setEditExShuffleQuestions(Boolean(ex.shuffleQuestions));
    setEditExPublished(Boolean(ex.publishedToDept));
    setEditExOpenAt(ex.openAt || '');
    setEditExCloseAt(ex.closeAt || '');
    setEditExInstructions(ex.instructions || '');
  };

  const handleSaveEditedExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExam || !editExTitle.trim()) return;
    setSavingExamEdit(true);
    try {
      const course = accessibleCourses.find((c) => c.id === editExCourseId);
      const saved: DiplomaExam = {
        ...editingExam,
        title: editExTitle.trim(),
        courseId: course?.id || editingExam.courseId,
        courseName: course?.name || editingExam.courseName || 'عام',
        durationMinutes: Math.min(300, Math.max(1, Number(editExDuration) || 20)),
        passingScorePct: Math.min(100, Math.max(0, Number(editExPassingPct) || 50)),
        isPastPaper: editExIsPastPaper ? true : undefined,
        examYear: editExIsPastPaper ? editExYear.trim() || undefined : undefined,
        examTerm: editExIsPastPaper ? editExTerm.trim() || undefined : undefined,
        shuffleQuestions: editExShuffleQuestions,
        publishedToDept: editExPublished,
        openAt: editExOpenAt.trim() || undefined,
        closeAt: editExCloseAt.trim() || undefined,
        instructions: editExInstructions.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };
      await saveDiplomaExam(saved);
      ctx.onPatchLocalState({
        diplomaExams: ctx.exams.map((x) => (x.id === saved.id ? saved : x)),
      });
      void logDiplomaActivity({
        departmentId: saved.departmentId,
        departmentName: saved.departmentName,
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: 'تعديل إعدادات امتحان رسمي',
        targetType: 'exam',
        targetId: saved.id,
        targetTitle: saved.title,
      });
      setEditingExam(null);
      ctx.notify('success', `تم حفظ التعديلات على "${saved.title}" بنجاح.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ تعديلات الامتحان.');
    } finally {
      setSavingExamEdit(false);
    }
  };

  const handleBuilderFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBuilderDirectFileName(file.name);
    setBuilderExtractingFile(true);
    try {
      const res = await extractDiplomaSourceTextFromFile(file);
      if (res.extractedText && res.extractedText.trim()) {
        setBuilderDirectText((prev) =>
          prev.trim() ? `${prev.trim()}\n\n=== ملف: ${file.name} ===\n${res.extractedText.trim()}` : res.extractedText.trim()
        );
        ctx.notify('success', `تم استخراج ${res.extractedText.trim().length} حرف من "${file.name}".`);
      } else {
        ctx.notify('error', res.warning || 'لم يتم العثور على نص قابل للقراءة داخل الملف.');
      }
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر قراءة الملف المرفق.');
    } finally {
      setBuilderExtractingFile(false);
      e.target.value = '';
    }
  };

  const handleSelfFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelfDirectFileName(file.name);
    setSelfExtractingFile(true);
    try {
      const res = await extractDiplomaSourceTextFromFile(file);
      if (res.extractedText && res.extractedText.trim()) {
        setSelfDirectText((prev) =>
          prev.trim() ? `${prev.trim()}\n\n=== ملف: ${file.name} ===\n${res.extractedText.trim()}` : res.extractedText.trim()
        );
        ctx.notify('success', `تم استخراج ${res.extractedText.trim().length} حرف من "${file.name}".`);
      } else {
        ctx.notify('error', res.warning || 'لم يتم العثور على نص قابل للقراءة داخل الملف.');
      }
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر قراءة الملف المرفق.');
    } finally {
      setSelfExtractingFile(false);
      e.target.value = '';
    }
  };

  const handleGenerateFromSelectedSources = async (actionMode: 'generate' | 'parse') => {
    const hasDirectText = builderDirectText.trim().length >= 25;
    if (selectedSourceIds.length === 0 && !hasDirectText) {
      ctx.notify('error', 'اختر ملفاً من المكتبة أو ارفع ملفاً أو الصق النص/الأسئلة مباشرة أولاً.');
      return;
    }
    setGeneratingFromFiles(true);
    try {
      const selectedFiles = ctx.sources.filter(
        (s) =>
          selectedSourceIds.includes(s.id) &&
          (isSourceExamEligible(s) || s.createdByUid === ctx.currentUserUid)
      );
      if (selectedSourceIds.length > 0 && selectedFiles.length === 0 && !hasDirectText) {
        ctx.notify('error', 'الملفات المحددة غير مؤكدة للامتحانات بعد — قم باعتماد صلاحيتها للامتحانات من المكتبة أولاً.');
        return;
      }
      const updatedSourcesMap = new Map<string, DiplomaSource>();
      const textChunks: string[] = [];

      for (const s of selectedFiles) {
        let working = s;
        if (
          working.fileDataUrl &&
          (!working.extractedText?.trim() || /^--\s*\d+\s+of\s+\d+\s*--/m.test(working.extractedText))
        ) {
          try {
            const extracted = await extractDiplomaSourceTextFromDataUrl(
              working.fileDataUrl,
              working.fileName || working.title,
              working.fileMime
            );
            if (extracted) {
              working = { ...working, extractedText: extracted, updatedAt: new Date().toISOString() };
              await saveDiplomaSource(working);
              updatedSourcesMap.set(working.id, working);
            }
          } catch {
            // Fall back to summary/focus points if direct extraction fails
          }
        }
        textChunks.push(serializeSourceContent(working));
      }

      if (hasDirectText) {
        textChunks.push(
          builderDirectFileName
            ? `=== ملف مباشر: ${builderDirectFileName} ===\n${builderDirectText.trim()}`
            : builderDirectText.trim()
        );
      }

      if (updatedSourcesMap.size > 0) {
        ctx.onPatchLocalState({
          diplomaSources: ctx.sources.map((x) => updatedSourcesMap.get(x.id) || x),
        });
      }

      const course =
        accessibleCourses.find((c) => c.id === exCourseId) ||
        accessibleCourses.find((c) => doesDiplomaSourceMatchCourse(selectedFiles[0] || {}, c));
      const dept = ctx.departments.find((d) => d.id === exDeptId);
      const combinedText = textChunks.join('\n\n').trim();
      const targetCourseName =
        course?.name || selectedFiles[0]?.courseName || 'عام';

      if (combinedText.length < 25) {
        ctx.notify(
          'error',
          'النص المتاح قصير جداً. يرجى رفع ملف يحتوي على نص واضح أو لصق المحتوى/الأسئلة مباشرة.'
        );
        return;
      }

      const generated =
        actionMode === 'parse'
          ? await parseDiplomaExamTextWithAi({
              rawText: combinedText,
              courseName: targetCourseName,
              departmentName: dept?.name || selectedFiles[0]?.departmentName,
            })
          : (
              await generateDiplomaMcqExam({
                title: exTitle.trim() || `امتحان من: ${selectedFiles[0]?.title || builderDirectFileName || targetCourseName}`,
                departmentName: dept?.name || selectedFiles[0]?.departmentName,
                courseName: targetCourseName,
                bookName: (selectedFiles.map((f) => f.title).join(' + ') || builderDirectFileName || targetCourseName).slice(0, 180),
                sourceText: combinedText,
                questionCount: genFromFilesCount,
                mode: 'standard',
                questionStyle: genFromFilesStyle,
                dueMistakes: genIncludeMistakes
                  ? ctx.mistakes.filter((m) => m.status === 'active_reminder')
                  : [],
              })
            ).questions;

      if (!generated || generated.length === 0) {
        ctx.notify('error', 'لم يتم استخراج أو توليد أسئلة من المحتوى المقدم.');
        return;
      }

      const now = new Date().toISOString();
      const questionsToSave: DiplomaBankQuestion[] = generated.map((q) => {
        const isTf =
          q.options.length === 2 &&
          q.options[0]?.trim() === 'صح' &&
          q.options[1]?.trim() === 'خطأ';
        return {
          id: makeId('dbkq'),
          trackId: course?.trackIds?.[0] || dept?.trackId || selectedFiles[0]?.trackId,
          departmentId: dept?.id || selectedFiles[0]?.departmentId,
          courseId: course?.id || selectedFiles[0]?.courseId,
          courseName: targetCourseName,
          questionType: isTf ? 'true_false' : 'mcq',
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex,
          correctAnswer: q.correctAnswer,
          explanation: q.explanation,
          focusTip: q.focusTip,
          difficulty: 'medium',
          marks: q.marks || 1,
          approvalStatus: canApproveContent || canManageExams || ctx.isOwner ? 'approved' : 'pending_review',
          createdByUid: ctx.currentUserUid,
          createdByName: ctx.currentUserName,
          createdAt: now,
          updatedAt: now,
        };
      });

      const savedBankQuestions: DiplomaBankQuestion[] = [];
      for (let i = 0; i < questionsToSave.length; i += 5) {
        const batch = questionsToSave.slice(i, i + 5);
        const batchSaved = await Promise.all(batch.map((qObj) => saveDiplomaBankQuestion(qObj)));
        savedBankQuestions.push(...batchSaved);
      }

      ctx.onPatchLocalState({
        diplomaQuestionBank: [...savedBankQuestions, ...ctx.questionBank],
      });
      setSelectedBankIds((prev) =>
        Array.from(new Set([...prev, ...savedBankQuestions.map((x) => x.id)]))
      );
      if (!exTitle.trim()) {
        setExTitle(
          `امتحان ${targetCourseName}${selectedFiles.length > 0 ? ` — (${selectedFiles.map((f) => f.title).slice(0, 2).join('، ')})` : ''}`
        );
      }
      ctx.notify(
        'success',
        `تم ${actionMode === 'parse' ? 'استخراج' : 'توليد'} ${savedBankQuestions.length} سؤالاً وإضافتها للبنك وتحديدها للامتحان.`
      );
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر توليد الأسئلة من الملفات.');
    } finally {
      setGeneratingFromFiles(false);
    }
  };

  const handleGenerateSelfExam = async (e: React.FormEvent) => {
    e.preventDefault();
    const course =
      accessibleCourses.find((c) => c.id === selfCourseId) || accessibleCourses[0];
    if (!course) {
      ctx.notify('error', 'لا يوجد مقرر متاح لتوليد الامتحان.');
      return;
    }
    setGeneratingSelf(true);
    try {
      const approvedLessonsText = ctx.lessons
        .filter(
          (l) =>
            doesDiplomaSourceMatchCourse({ courseId: l.courseId, courseName: course.name }, course) &&
            l.approvalStatus === 'approved'
        )
        .map((l) => `${l.title}:\n${l.explanation}\n${l.summary || ''}`)
        .join('\n\n');

      const eligibleCourseSources = ctx.sources.filter(
        (s) =>
          doesDiplomaSourceMatchCourse(s, course) &&
          (isSourceExamEligible(s) ||
            (s.createdByUid === ctx.currentUserUid && (s.approvalStatus || 'approved') !== 'rejected'))
      );
      const usedSources =
        selectedSelfSourceIds.length > 0
          ? eligibleCourseSources.filter((s) => selectedSelfSourceIds.includes(s.id))
          : eligibleCourseSources;

      const updatedSourcesMap = new Map<string, DiplomaSource>();
      const sourceTexts: string[] = [];
      for (const s of usedSources) {
        let working = s;
        if (
          working.fileDataUrl &&
          (!working.extractedText?.trim() || /^--\s*\d+\s+of\s+\d+\s*--/m.test(working.extractedText))
        ) {
          try {
            const extracted = await extractDiplomaSourceTextFromDataUrl(
              working.fileDataUrl,
              working.fileName || working.title,
              working.fileMime
            );
            if (extracted) {
              working = { ...working, extractedText: extracted, updatedAt: new Date().toISOString() };
              await saveDiplomaSource(working);
              updatedSourcesMap.set(working.id, working);
            }
          } catch {
            // Continue with any existing text/summary
          }
        }
        sourceTexts.push(serializeSourceContent(working));
      }

      if (updatedSourcesMap.size > 0) {
        ctx.onPatchLocalState({
          diplomaSources: ctx.sources.map((x) => updatedSourcesMap.get(x.id) || x),
        });
      }

      const directChunk = selfDirectText.trim()
        ? selfDirectFileName
          ? `=== ملف الطالب: ${selfDirectFileName} ===\n${selfDirectText.trim()}`
          : selfDirectText.trim()
        : '';

      const combinedText = [directChunk, sourceTexts.join('\n\n'), approvedLessonsText]
        .filter((part) => Boolean(part && part.trim()))
        .join('\n\n')
        .trim();

      if (combinedText.length < 25) {
        ctx.notify(
          'error',
          'لا يوجد محتوى نصي كافٍ داخل المقرر — ارفع ملفاً أو الصق النص/الأسئلة مباشرة بالأسفل لبدء الامتحان.'
        );
        return;
      }

      const res = await generateStudentSelfExamWithAi({
        courseId: course.id,
        courseName: course.name,
        departmentId: ctx.memberProfile?.departmentId,
        departmentName: ctx.memberProfile?.departmentName,
        isSharedCourse: course.isShared,
        questionCount: selfCount,
        questionTypes: selfTypes.length > 0 ? selfTypes : ['mcq'],
        difficulty: selfDiff,
        approvedMaterialsText: combinedText,
        preferExistingQuestions: selfPreferExistingQs,
      });

      if (!res.questions || res.questions.length === 0) {
        ctx.notify('error', 'تعذر استخراج أو توليد أسئلة صالحة من النص أو الملفات المحددة.');
        return;
      }

      const now = new Date().toISOString();
      const privateExam: DiplomaExam = {
        id: makeId('dself'),
        title: `تدريب ذاتي: ${course.name}`,
        courseId: course.id,
        courseName: course.name,
        departmentId: ctx.memberProfile?.departmentId,
        departmentName: ctx.memberProfile?.departmentName,
        durationMinutes: Math.max(10, res.questions.length * 2),
        questions: res.questions,
        richQuestions: res.richQuestions,
        questionTypes: selfTypes,
        sourceIds: usedSources.map((s) => s.id).slice(0, 30),
        includesMistakesCount: 0,
        mode: 'standard',
        examOrigin: 'student_self',
        examKind: 'practice',
        isPrivate: true,
        publishedToDept: false,
        answerRevealPolicy: 'immediate',
        createdByUid: ctx.currentUserUid,
        createdByName: ctx.currentUserName,
        createdAt: now,
        updatedAt: now,
      };
      await saveDiplomaExam(privateExam);
      ctx.onPatchLocalState({ diplomaExams: [privateExam, ...ctx.exams] });
      ctx.notify('success', `تم إنشاء الامتحان التدريبي (${res.questions.length} سؤالاً)!`);
      startExamRunner(privateExam);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر توليد الامتحان الذاتي.');
    } finally {
      setGeneratingSelf(false);
    }
  };

  // Helper: collect deduplicated bank questions for the selected course in strict booklet order or shuffled
  const buildCourseBankCandidates = (course: DiplomaCourse) => {
    const isLta =
      course.id === LEARNING_TECH_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('تطبيقات تكنولوجيا التعلم');
    const isBts =
      course.id === TEACHING_SKILLS_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('المهارات الاساسيه في التدريس');
    const isAr =
      course.id === ACTION_RESEARCH_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('البحث الاجرائي');
    const isIid =
      course.id === INCLUSIVE_DESIGN_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('تصميم التعليم الشامل');
    const isEra =
      course.id === EDU_RESEARCH_ACTION_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('بحوث الفعل');
    const isEta =
      course.id === EDU_THOUGHT_APPS_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('الفكر التربوي');
    const seenIds = new Set<string>();
    const seenPrompts = new Set<string>();
    const results: Array<{
      mcq: DiplomaMcqQuestion;
      cat: 'true_false' | 'mcq' | 'fill_blank' | 'why' | 'results';
      page: number;
    }> = [];

    const pushUnique = (
      mcq: DiplomaMcqQuestion,
      cat: 'true_false' | 'mcq' | 'fill_blank' | 'why' | 'results',
      page: number
    ) => {
      const normPrompt = normalizeArabicDiplomaText(mcq.prompt);
      if (!normPrompt || seenIds.has(mcq.id) || seenPrompts.has(normPrompt)) return;
      seenIds.add(mcq.id);
      seenPrompts.add(normPrompt);
      results.push({ mcq, cat, page });
    };

    if (isLta) {
      for (const q of LEARNING_TECH_ORDERED_QUESTIONS) {
        const cat: 'true_false' | 'mcq' | 'fill_blank' | 'why' | 'results' =
          q.subCategory === 'why'
            ? 'why'
            : q.subCategory === 'results'
            ? 'results'
            : q.type === 'fill_blank'
            ? 'fill_blank'
            : q.type === 'true_false'
            ? 'true_false'
            : 'mcq';
        pushUnique(
          {
            id: q.id,
            questionType: q.type,
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            correctAnswer: q.correctAnswer,
            explanation:
              q.explanation ||
              `الإجابة الصحيحة: ${q.correctAnswer} — (${q.topicLabel}، ص ${q.page}).`,
            focusTip: `${q.topicLabel} (ص ${q.page}): ${q.correctAnswer}`,
            rubric:
              q.type === 'short_answer' || q.type === 'fill_blank'
                ? `الإجابة النموذجية: ${q.correctAnswer}`
                : undefined,
            marks: 1,
          },
          cat,
          q.page
        );
      }
    }

    if (isBts) {
      for (const q of TEACHING_SKILLS_QUESTIONS) {
        pushUnique(
          {
            id: q.id,
            questionType: 'true_false',
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            focusTip: q.focusTip || '',
            marks: 1,
          },
          'true_false',
          q.page
        );
      }
    }

    if (isAr) {
      for (const q of ACTION_RESEARCH_QUESTIONS) {
        pushUnique(
          {
            id: q.id,
            questionType: 'true_false',
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            focusTip: q.focusTip || '',
            marks: 1,
          },
          'true_false',
          q.page
        );
      }
    }

    if (isIid) {
      for (const q of INCLUSIVE_DESIGN_QUESTIONS) {
        const qType = q.type === 'true_false' ? 'true_false' : 'mcq';
        pushUnique(
          {
            id: q.id,
            questionType: qType,
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            focusTip: q.focusTip || '',
            marks: 1,
          },
          qType,
          q.page
        );
      }
    }

    if (isEra) {
      for (const q of EDU_RESEARCH_ACTION_QUESTIONS) {
        const qType = q.type === 'true_false' ? 'true_false' : 'mcq';
        pushUnique(
          {
            id: q.id,
            questionType: qType,
            prompt: q.prompt,
            options: q.options,
            correctIndex: q.correctIndex,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            focusTip: q.focusTip || '',
            marks: 1,
          },
          qType,
          q.page
        );
      }
    }

    if (isEta) {
      for (const q of EDU_THOUGHT_APPS_QUESTIONS) {
        pushUnique(
          {
            id: q.id,
            questionType: 'true_false',
            prompt: q.prompt,
            options: [...q.options],
            correctIndex: q.correctIndex,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            focusTip: q.focusTip || '',
            marks: 1,
          },
          'true_false',
          q.page
        );
      }
    }

    // Merge any additional approved questions stored inside the course question bank (strictly deduplicated)
    const courseBankItems = ctx.questionBank.filter((q) =>
      doesDiplomaSourceMatchCourse({ courseId: q.courseId, courseName: q.courseName }, course)
    );
    for (const q of courseBankItems) {
      const qt = q.questionType || 'mcq';
      const promptNorm = normalizeArabicDiplomaText(q.prompt);
      const cat: 'true_false' | 'mcq' | 'fill_blank' | 'why' | 'results' =
        qt === 'true_false'
          ? 'true_false'
          : qt === 'fill_blank'
          ? 'fill_blank'
          : qt === 'short_answer' || qt === 'essay'
          ? promptNorm.includes('نتائج')
            ? 'results'
            : 'why'
          : 'mcq';
      pushUnique(
        {
          id: q.id,
          questionType: qt === 'essay' ? 'short_answer' : qt,
          prompt: q.prompt,
          options: q.options || (qt === 'true_false' ? ['صح', 'خطأ'] : []),
          correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
          correctAnswer:
            q.correctAnswer || (q.options && q.options[q.correctIndex ?? 0]) || '',
          explanation: q.explanation || `الإجابة الصحيحة: ${q.correctAnswer || ''}`,
          focusTip: q.focusTip || '',
          rubric: q.rubric,
          marks: q.marks || 1,
        },
        cat,
        999
      );
    }

    return results;
  };

  const handleStartMegaBankSelfExam = async (useAll = false) => {
    const course =
      accessibleCourses.find((c) => c.id === selfCourseId) || accessibleCourses[0];
    if (!course) {
      ctx.notify('error', 'اختر مقرراً دراسياً أولاً.');
      return;
    }
    if (bankBuildTypes.length === 0) {
      ctx.notify('error', 'اختر نوع سؤال واحد على الأقل.');
      return;
    }
    const allCandidates = buildCourseBankCandidates(course);
    const filtered = allCandidates.filter((item) => bankBuildTypes.includes(item.cat));
    if (filtered.length === 0) {
      ctx.notify('error', 'لا توجد أسئلة مطابقة للأنواع المحددة داخل بنك هذا المقرر.');
      return;
    }
    const limit = Math.min(1200, filtered.length, useAll ? filtered.length : Math.max(1, bankBuildCount));
    const orderedPool =
      bankBuildOrder === 'shuffled' ? fisherYatesShuffle(filtered) : filtered;
    const picked = orderedPool.slice(0, limit).map((x) => x.mcq);

    const now = new Date().toISOString();
    const isBtsCourse =
      course.id === TEACHING_SKILLS_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('المهارات الاساسيه في التدريس');
    const isArCourse =
      course.id === ACTION_RESEARCH_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('البحث الاجرائي');
    const isIidCourse =
      course.id === INCLUSIVE_DESIGN_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('تصميم التعليم الشامل');
    const isEraCourse =
      course.id === EDU_RESEARCH_ACTION_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('بحوث الفعل');
    const isEtaCourse =
      course.id === EDU_THOUGHT_APPS_COURSE_ID ||
      normalizeArabicDiplomaText(course.name).includes('الفكر التربوي');
    const orderLabel =
      bankBuildOrder === 'ordered'
        ? isBtsCourse
          ? 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 8)'
          : isArCourse
          ? 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 12)'
          : isIidCourse
          ? 'بالترتيب من أول المذكرة لآخرها (ص 1 + ص 6 ← ص 20)'
          : isEraCourse
          ? 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 10)'
          : isEtaCourse
          ? 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 21)'
          : 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 52)'
        : 'عشوائي';
    const qTypes = Array.from(new Set(picked.map((q) => q.questionType || 'mcq')));
    const privateExam: DiplomaExam = {
      id: makeId('dself_bank'),
      title: `امتحان ذاتي شامل (${picked.length} سؤال بدون تكرار): ${course.name} — ${orderLabel}`,
      courseId: course.id,
      courseName: course.name,
      departmentId: ctx.memberProfile?.departmentId,
      departmentName: ctx.memberProfile?.departmentName,
      durationMinutes: Math.max(15, Math.min(360, Math.round(picked.length * 0.45))),
      questions: picked,
      questionTypes: qTypes,
      shuffleQuestions: bankBuildOrder === 'shuffled',
      shuffleOptions: bankBuildOrder === 'shuffled',
      includesMistakesCount: 0,
      mode: 'standard',
      examOrigin: 'student_self',
      examKind: 'practice',
      isPrivate: true,
      publishedToDept: false,
      totalMarks: picked.reduce((s, q) => s + (q.marks || 1), 0),
      passingScorePct: 60,
      answerRevealPolicy: 'immediate',
      maxAttempts: 99,
      createdByUid: ctx.currentUserUid,
      createdByName: ctx.currentUserName,
      createdAt: now,
      updatedAt: now,
    };

    // Persist compact exams (<= 200Q) to Firestore; launch mega exams (up to 1,200Q) immediately with zero delay
    if (picked.length <= 200) {
      try {
        await saveDiplomaExam(privateExam);
      } catch {
        // Proceed locally even if network/quota blocks saving practice exam
      }
    }
    ctx.onPatchLocalState({ diplomaExams: [privateExam, ...ctx.exams] });
    ctx.notify(
      'success',
      `تم تجهيز امتحان شامل فوري بدون أي تكرار: ${picked.length} سؤالاً (${orderLabel})!`
    );
    startExamRunner(privateExam);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const canRevealAnswersForAttempt = (att: DiplomaAttempt) => {
    const ex = ctx.exams.find((x) => x.id === att.examId);
    const policy = ex?.answerRevealPolicy || 'immediate';
    if (ctx.isOwner || policy === 'immediate') return true;
    if (policy === 'never') return false;
    if (policy === 'after_close') {
      if (!ex?.closeAt) return true;
      return new Date(ex.closeAt).getTime() <= Date.now();
    }
    return true;
  };

  return (
    <div className="space-y-5">
      {/* Navigation & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-1 gap-1">
          {[
            { id: 'official' as const, label: `الامتحانات الرسمية (${visibleOfficialExams.length})` },
            { id: 'question_bank' as const, label: `بنك الأسئلة (7 أنماط · ${visibleBankQuestions.length})` },
            { id: 'student_self' as const, label: `الامتحان الذاتي وبنك الأخطاء (${mySelfExams.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBatchFactoryOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] hover:opacity-95 px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 shadow-sm"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>مصنع امتحانات (صح/خطأ + اختر)</span>
          </button>
          {canManageExams && (
            <>
              <button
                type="button"
                onClick={() => setQModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 px-3.5 py-2 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37] whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>سؤال لبنك الأسئلة</span>
              </button>
              <button
                type="button"
                onClick={() => setBuilderOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>إنشاء امتحان رسمي</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Ready-to-Import Complete Bundles: scoped to active course, or collapsed into a single toggle bar at top level */}
      {!takingExam && (() => {
        const isInsideSingleCourse = activeTab === 'official' && examSubjectFilter !== 'all';
        const showBanner = (courseId: string) =>
          isInsideSingleCourse ? examSubjectFilter === courseId : showBundleBanners;
        const hasVisibleSingleBanner =
          isInsideSingleCourse &&
          [
            LEARNING_TECH_COURSE_ID,
            TEACHING_SKILLS_COURSE_ID,
            ACTION_RESEARCH_COURSE_ID,
            INCLUSIVE_DESIGN_COURSE_ID,
            EDU_RESEARCH_ACTION_COURSE_ID,
            EDU_THOUGHT_APPS_COURSE_ID,
            SUBJECT_KNOWLEDGE_COURSE_ID,
            TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID,
            SOCIAL_PSYCHOLOGY_COURSE_ID,
            ACTION_RESEARCH_CURR_COURSE_ID,
            ASSESSMENT_LEARNING_1_COURSE_ID,
          ].includes(examSubjectFilter);

        return (
          <div className="space-y-2.5">
            {!isInsideSingleCourse && canManageExams && (
              <button
                type="button"
                onClick={() => setShowBundleBanners((v) => !v)}
                className="w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] px-4 py-3 flex items-center justify-between gap-2 text-xs font-extrabold text-[#0A192F] dark:text-[#F5DC8B] hover:border-[#C89B3C] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                  <span>حالة ومزامنة حزم المواد الجاهزة (11 مقرراً)</span>
                </span>
                <span className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                  {showBundleBanners ? 'إخفاء' : 'عرض الكل'}
                </span>
              </button>
            )}

            {(hasVisibleSingleBanner || showBundleBanners) && (
              <div className="space-y-2.5">
                {showBanner(LEARNING_TECH_COURSE_ID) && (
                  <LearningTechBundleBanner
                    ctx={ctx}
                    showOpenExamsButton={examSubjectFilter !== LEARNING_TECH_COURSE_ID || activeTab !== 'official'}
                    onPublished={() => {
                      setExamSubjectFilter(LEARNING_TECH_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(TEACHING_SKILLS_COURSE_ID) && (
                  <TeachingSkillsBundleBanner
                    ctx={ctx}
                    showOpenExamsButton={examSubjectFilter !== TEACHING_SKILLS_COURSE_ID || activeTab !== 'official'}
                    onPublished={() => {
                      setExamSubjectFilter(TEACHING_SKILLS_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(ACTION_RESEARCH_COURSE_ID) && (
                  <ActionResearchBundleBanner
                    ctx={ctx}
                    showOpenExamsButton={examSubjectFilter !== ACTION_RESEARCH_COURSE_ID || activeTab !== 'official'}
                    onPublished={() => {
                      setExamSubjectFilter(ACTION_RESEARCH_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(INCLUSIVE_DESIGN_COURSE_ID) && (
                  <InclusiveDesignBundleBanner
                    ctx={ctx}
                    showOpenExamsButton={examSubjectFilter !== INCLUSIVE_DESIGN_COURSE_ID || activeTab !== 'official'}
                    onPublished={() => {
                      setExamSubjectFilter(INCLUSIVE_DESIGN_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(EDU_RESEARCH_ACTION_COURSE_ID) && (
                  <EduResearchActionBundleBanner
                    ctx={ctx}
                    showOpenExamsButton={examSubjectFilter !== EDU_RESEARCH_ACTION_COURSE_ID || activeTab !== 'official'}
                    onPublished={() => {
                      setExamSubjectFilter(EDU_RESEARCH_ACTION_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(EDU_THOUGHT_APPS_COURSE_ID) && (
                  <EduThoughtAppsBundleBanner
                    ctx={ctx}
                    showOpenExamsButton={examSubjectFilter !== EDU_THOUGHT_APPS_COURSE_ID || activeTab !== 'official'}
                    onPublished={() => {
                      setExamSubjectFilter(EDU_THOUGHT_APPS_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(SUBJECT_KNOWLEDGE_COURSE_ID) && (
                  <SubjectKnowledgeBundleBanner
                    ctx={ctx}
                    showOpenExamsButton={examSubjectFilter !== SUBJECT_KNOWLEDGE_COURSE_ID || activeTab !== 'official'}
                    onPublished={() => {
                      setExamSubjectFilter(SUBJECT_KNOWLEDGE_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID) && (
                  <TeachingSubjectKnowledge1BundleBanner
                    ctx={ctx}
                    showOpenExamsButton={
                      examSubjectFilter !== TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID || activeTab !== 'official'
                    }
                    onPublished={() => {
                      setExamSubjectFilter(TEACHING_SUBJECT_KNOWLEDGE_1_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(SOCIAL_PSYCHOLOGY_COURSE_ID) && (
                  <SocialPsychologyBundleBanner
                    ctx={ctx}
                    showOpenExamsButton={
                      examSubjectFilter !== SOCIAL_PSYCHOLOGY_COURSE_ID || activeTab !== 'official'
                    }
                    onPublished={() => {
                      setExamSubjectFilter(SOCIAL_PSYCHOLOGY_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(ACTION_RESEARCH_CURR_COURSE_ID) && (
                  <ActionResearchCurrBundleBanner
                    ctx={ctx}
                    showOpenExamsButton={
                      examSubjectFilter !== ACTION_RESEARCH_CURR_COURSE_ID || activeTab !== 'official'
                    }
                    onPublished={() => {
                      setExamSubjectFilter(ACTION_RESEARCH_CURR_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
                {showBanner(ASSESSMENT_LEARNING_1_COURSE_ID) && (
                  <AssessmentLearning1BundleBanner
                    ctx={ctx}
                    showOpenExamsButton={
                      examSubjectFilter !== ASSESSMENT_LEARNING_1_COURSE_ID || activeTab !== 'official'
                    }
                    onPublished={() => {
                      setExamSubjectFilter(ASSESSMENT_LEARNING_1_COURSE_ID);
                      setActiveTab('official');
                    }}
                  />
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Active Exam Runner — Distraction-Free Fullscreen Mode */}
      {takingExam && (() => {
        const renderedQuestions =
          activeQuestions.length > 0 ? activeQuestions : takingExam.questions;
        const totalQs = renderedQuestions.length;
        const answeredCount = renderedQuestions.filter((q) => isQuestionAnswered(q)).length;
        const remainingCount = Math.max(0, totalQs - answeredCount);
        const progressPct = totalQs > 0 ? Math.round((answeredCount / totalQs) * 100) : 0;
        const firstUnanswered = renderedQuestions.find((q) => !isQuestionAnswered(q));
        const isUrgentTime = secondsLeft > 0 && secondsLeft <= 60;

        const scrollToQuestion = (qId: string) => {
          const el = document.getElementById(`exam_q_${qId}`);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        };

        return (
          <div
            dir="rtl"
            className="fixed inset-0 z-[80] bg-slate-50 dark:bg-[#071120] overflow-y-auto flex flex-col"
          >
            {/* Distraction-Free Sticky Top Bar */}
            <header className="sticky top-0 z-20 bg-[#0A192F] text-white border-b border-[#C89B3C]/50 shadow-md">
              <div className="max-w-4xl mx-auto px-4 py-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-[11px] font-bold text-[#D4AF37] truncate tabular-nums">
                      {takingExam.courseName}
                      {takingExam.id.startsWith('dexm_rp_') ? ' · نسخة معادة بصياغات مختلفة' : ''}
                      {restoredFromDraft ? ' · تم استرجاع تقدمك المحفوظ' : ''}
                    </p>
                    <h3 className="text-sm sm:text-base font-display font-bold text-white truncate">
                      {takingExam.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div
                      className={`rounded-xl border px-3 py-1.5 font-mono text-sm font-bold flex items-center gap-1.5 tabular-nums ${
                        isUrgentTime
                          ? 'border-rose-400 bg-rose-600/20 text-rose-200 animate-pulse'
                          : 'border-[#C89B3C]/60 bg-white/10 text-[#D4AF37]'
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                      <span>{formatTimer(secondsLeft)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExitConfirm(true)}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/25 bg-white/5 hover:bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>خروج</span>
                    </button>
                  </div>
                </div>

                {/* Live Solved / Remaining Progress Strip */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold tabular-nums">
                    <span className="text-emerald-300">
                      تم حل: {answeredCount} / {totalQs} ({progressPct}%)
                    </span>
                    <span className={remainingCount > 0 ? 'text-amber-300' : 'text-emerald-300'}>
                      {remainingCount > 0
                        ? `متبقي بدون إجابة: ${remainingCount} سؤال`
                        : '✓ تم حل جميع الأسئلة — جاهز للتسليم'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-[#C89B3C] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Clickable Question Number Navigator */}
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {renderedQuestions.map((q, i) => {
                    const answered = isQuestionAnswered(q);
                    const flagged = flaggedIds.includes(q.id);
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => scrollToQuestion(q.id)}
                        title={
                          flagged
                            ? `سؤال ${i + 1} (مميز للمراجعة)`
                            : answered
                            ? `سؤال ${i + 1} (تم حله)`
                            : `سؤال ${i + 1} (لم يُحل بعد)`
                        }
                        className={`w-7 h-7 rounded-lg text-[11px] font-mono font-bold shrink-0 transition-colors tabular-nums ${
                          flagged
                            ? 'bg-amber-400 text-[#0A192F]'
                            : answered
                            ? 'bg-emerald-500 text-white'
                            : 'bg-white/10 text-slate-200 hover:bg-white/25'
                        }`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>

                {tabSwitchCount > 0 && (
                  <p className="text-[11px] font-semibold text-amber-300 flex items-center gap-1 tabular-nums">
                    <Eye className="w-3.5 h-3.5" />
                    <span>تنبيه التركيز: غادرت صفحة الامتحان {tabSwitchCount} مرة</span>
                  </p>
                )}
              </div>
            </header>

            {/* Inline Exit Confirmation */}
            {showExitConfirm && (
              <div className="max-w-4xl w-full mx-auto px-4 pt-4">
                <div className="rounded-2xl border border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <p className="font-bold text-amber-900 dark:text-amber-200">
                    تم حل {answeredCount} من {totalQs} سؤالاً (متبقي {remainingCount}). هل تريد الخروج؟
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowExitConfirm(false)}
                      className="rounded-xl bg-[#0A192F] text-white px-3.5 py-2 font-bold"
                    >
                      الاستمرار في الحل
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExitConfirm(false);
                        setTakingExam(null);
                        setActiveQuestions([]);
                      }}
                      className="rounded-xl border border-[#C89B3C] bg-white dark:bg-slate-900 text-[#9A721C] dark:text-[#D4AF37] px-3.5 py-2 font-bold"
                    >
                      حفظ التقدم والخروج
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          window.localStorage.removeItem(getDraftStorageKey(takingExam.id));
                        } catch {
                          // ignore
                        }
                        setShowExitConfirm(false);
                        setTakingExam(null);
                        setActiveQuestions([]);
                      }}
                      className="rounded-xl border border-rose-300 text-rose-700 dark:text-rose-300 px-3.5 py-2 font-bold"
                    >
                      إلغاء وحذف المسودة
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Focused Questions Body */}
            <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 space-y-4">
              {renderedQuestions.map((q, idx) => {
                const qType: DiplomaQuestionType = q.questionType || 'mcq';
                const isFlagged = flaggedIds.includes(q.id);
                const answered = isQuestionAnswered(q);
                return (
                  <div
                    key={q.id}
                    id={`exam_q_${q.id}`}
                    className={`rounded-2xl border bg-white dark:bg-[#0D1B30] p-5 space-y-3.5 transition-colors ${
                      answered
                        ? 'border-emerald-300/80 dark:border-emerald-800/80'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] flex items-center gap-2 flex-wrap">
                          <span>
                            سؤال {idx + 1} من {totalQs} · {QUESTION_TYPE_LABELS[qType]} · {q.marks || 1} درجة
                          </span>
                          {answered && (
                            <span className="text-emerald-600 dark:text-emerald-400">✓ محلول</span>
                          )}
                        </span>
                        <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                          {q.prompt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setFlaggedIds((prev) =>
                            prev.includes(q.id) ? prev.filter((x) => x !== q.id) : [...prev, q.id]
                          )
                        }
                        title={isFlagged ? 'إزالة علامة المراجعة' : 'تمييز السؤال للمراجعة'}
                        className={`p-2 rounded-xl border shrink-0 ${
                          isFlagged
                            ? 'border-amber-400 bg-amber-50 text-amber-700'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-600'
                        }`}
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Type 1 & 2: MCQ / True False */}
                    {(qType === 'mcq' || qType === 'true_false') && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(q.options || ['صح', 'خطأ']).map((opt, optIdx) => {
                          const selected = mcqAnswers[q.id] === optIdx;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() => setMcqAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                              className={`text-right rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
                                selected
                                  ? 'border-[#C89B3C] bg-[#0A192F] text-[#D4AF37]'
                                  : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]/60'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Type 3: Fill Blank */}
                    {qType === 'fill_blank' && (
                      <input
                        type="text"
                        value={subjectiveAnswers[q.id] || ''}
                        onChange={(e) =>
                          setSubjectiveAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="أكمل الفراغ بالإجابة الدقيقة..."
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                      />
                    )}

                    {/* Type 4 & 5: Short Answer & Essay + Assisted Advisory Evaluator */}
                    {(qType === 'short_answer' || qType === 'essay') && (
                      <div className="space-y-2">
                        <textarea
                          rows={qType === 'essay' ? 4 : 2}
                          value={subjectiveAnswers[q.id] || ''}
                          onChange={(e) =>
                            setSubjectiveAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="اكتب إجابتك التربوية الوافية هنا..."
                          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={evaluatingQId === q.id}
                            onClick={() => void handleEvaluateEssayQuestion(q)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>
                              {evaluatingQId === q.id
                                ? 'جاري التقييم الاسترشادي...'
                                : 'طلب تقييم استرشادي آلي (غير نهائي)'}
                            </span>
                          </button>
                        </div>
                        {essayEvals?.[q.id] && (
                          <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/25 p-3 space-y-1 text-xs">
                            <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>{essayEvals[q.id].advisoryNote}</span>
                            </p>
                            <p className="font-bold tabular-nums">
                              الدرجة الاسترشادية المقترحة: {essayEvals[q.id].suggestedScore} /{' '}
                              {essayEvals[q.id].maxMarks}
                            </p>
                            <p className="text-slate-700 dark:text-slate-200">
                              {essayEvals[q.id].feedback}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Type 6: Matching */}
                    {qType === 'matching' && Array.isArray(q.matchingPairs) && (
                      <div className="space-y-2">
                        {q.matchingPairs.map((pair, pIdx) => (
                          <div
                            key={pIdx}
                            className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center"
                          >
                            <div className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold">
                              {pair.left}
                            </div>
                            <select
                              value={matchingAnswers[q.id]?.[pair.left] || ''}
                              onChange={(e) =>
                                setMatchingAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: {
                                    ...(prev[q.id] || {}),
                                    [pair.left]: e.target.value,
                                  },
                                }))
                              }
                              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                            >
                              <option value="">اختر المطابق...</option>
                              {q.matchingPairs?.map((optPair, oIdx) => (
                                <option key={oIdx} value={optPair.right}>
                                  {optPair.right}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Type 7: Ordering */}
                    {qType === 'ordering' && (
                      <div className="space-y-1.5">
                        {(orderingAnswers[q.id] || q.orderingItems || []).map((item, oIdx, arr) => (
                          <div
                            key={`${item}_${oIdx}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
                          >
                            <span className="font-semibold">
                              {oIdx + 1}. {item}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={oIdx === 0}
                                onClick={() => {
                                  const copy = [...arr];
                                  const [el] = copy.splice(oIdx, 1);
                                  copy.splice(oIdx - 1, 0, el);
                                  setOrderingAnswers((prev) => ({ ...prev, [q.id]: copy }));
                                }}
                                className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-600 disabled:opacity-40"
                              >
                                أعلى
                              </button>
                              <button
                                type="button"
                                disabled={oIdx === arr.length - 1}
                                onClick={() => {
                                  const copy = [...arr];
                                  const [el] = copy.splice(oIdx, 1);
                                  copy.splice(oIdx + 1, 0, el);
                                  setOrderingAnswers((prev) => ({ ...prev, [q.id]: copy }));
                                }}
                                className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-600 disabled:opacity-40"
                              >
                                أسفل
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

            </main>

            {/* Sticky Bottom Submit Action Bar — Instant Submit on Single Click */}
            <footer className="sticky bottom-0 z-20 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0A192F]/95 backdrop-blur-md">
              <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
                  <span className="text-slate-700 dark:text-slate-200">
                    تم حل {answeredCount} من {totalQs}
                  </span>
                  {remainingCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => firstUnanswered && scrollToQuestion(firstUnanswered.id)}
                      className="text-amber-700 dark:text-amber-300 underline"
                    >
                      متبقي {remainingCount} (انتقل إليه)
                    </button>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      · جميع الأسئلة محلولة
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={submittingExam}
                  onClick={() => void handleSubmitActiveExam()}
                  className="rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-6 py-2.5 text-sm font-bold disabled:opacity-60"
                >
                  {submittingExam ? 'جاري التسليم...' : 'إنهاء وتسليم الامتحان'}
                </button>
              </div>
            </footer>
          </div>
        );
      })()}

      {/* Compact Reopen Strip when user leaves the fullscreen result/mistakes page */}
      {lastAttempt && !takingExam && !resultOverlayOpen && (
        <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate tabular-nums">
              آخر نتيجة: {lastAttempt.examTitle} — {lastAttempt.scorePct}% ({lastAttempt.correctCount}/{lastAttempt.totalQuestions})
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {lastAttempt.wrongCount > 0
                ? `يوجد ${lastAttempt.wrongCount} سؤال خطأ محفوظ للمراجعة`
                : 'ممتاز! جميع إجاباتك كانت صحيحة'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setResultReviewTab(lastAttempt.wrongCount > 0 ? 'mistakes' : 'correct');
                setResultOverlayOpen(true);
              }}
              className="rounded-xl bg-[#0A192F] text-[#D4AF37] px-4 py-2 text-xs font-bold"
            >
              {lastAttempt.wrongCount > 0
                ? `فتح صفحة الأخطاء (${lastAttempt.wrongCount})`
                : 'عرض النتيجة التفصيلية'}
            </button>
            <button
              type="button"
              onClick={() => setLastAttempt(null)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-500"
            >
              إخفاء
            </button>
          </div>
        </div>
      )}

      {/* Dedicated Fullscreen Result & Mistakes Page (Zero Surrounding Clutter) */}
      {lastAttempt && resultOverlayOpen && (() => {
        const targetExam =
          lastAttemptSourceExam ||
          ctx.exams.find((x) => x.id === lastAttempt.examId) ||
          null;
        const targetQs =
          lastAttemptQuestions.length > 0
            ? lastAttemptQuestions
            : targetExam?.questions || [];
        const isRephrasingThis = Boolean(targetExam && rephrasingExamId === targetExam.id);
        const revealAllowed = canRevealAnswersForAttempt(lastAttempt);

        const wrongRows = lastAttempt.breakdown.filter((b) => !b.isCorrect);
        const correctRows = lastAttempt.breakdown.filter((b) => b.isCorrect);
        const retryItems = wrongRows
          .map((b) => {
            const origQ =
              targetQs.find((q) => q.id === b.questionId) ||
              targetExam?.questions.find((q) => q.id === b.questionId);
            const fallbackMis = ctx.mistakes.find(
              (m) => m.prompt.trim() === b.prompt.trim()
            );
            const opts = origQ?.options || fallbackMis?.options || [];
            return {
              id: b.questionId,
              prompt: b.prompt,
              options: opts,
              correctIndex:
                origQ?.correctIndex ?? fallbackMis?.correctIndex ?? Math.max(0, b.correctIndex),
              correctAnswer: b.correctAnswer,
              explanation: b.explanation || origQ?.explanation || fallbackMis?.explanation,
              focusTip: b.focusTip || origQ?.focusTip || fallbackMis?.focusTip,
              courseName: lastAttempt.courseName,
              questionType: b.questionType,
            };
          })
          .filter((x) => x.options.length >= 2);

        const activeRows =
          resultReviewTab === 'mistakes'
            ? wrongRows
            : resultReviewTab === 'correct'
            ? correctRows
            : lastAttempt.breakdown;

        const usedMins = Math.floor((lastAttempt.durationUsedSeconds || 0) / 60);
        const usedSecs = (lastAttempt.durationUsedSeconds || 0) % 60;

        return (
          <div
            dir="rtl"
            className="fixed inset-0 z-[80] bg-slate-50 dark:bg-[#071120] overflow-y-auto flex flex-col"
          >
            {/* Clean Top Bar */}
            <header className="sticky top-0 z-20 bg-[#0A192F] text-white border-b border-[#C89B3C]/50 shadow-md">
              <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-[#D4AF37]">
                    {resultReviewTab === 'mistakes' && wrongRows.length > 0
                      ? 'صفحة الأخطاء فقط'
                      : 'نتيجة الامتحان'}
                    {' · '}
                    {lastAttempt.courseName}
                  </p>
                  <h3 className="text-sm sm:text-base font-display font-bold truncate">
                    {lastAttempt.examTitle}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setResultOverlayOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/5 hover:bg-white/15 px-3.5 py-2 text-xs font-bold text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>العودة للامتحانات</span>
                </button>
              </div>
            </header>

            <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 space-y-5">
              {/* Calm Score Summary */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="rounded-xl bg-[#0A192F] text-white p-3">
                    <p className="text-[11px] text-slate-300">النتيجة</p>
                    <p className="text-2xl font-display font-bold text-[#D4AF37] tabular-nums">
                      {lastAttempt.scorePct}%
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 p-3">
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">إجابات صحيحة</p>
                    <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {lastAttempt.correctCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 p-3">
                    <p className="text-[11px] text-rose-700 dark:text-rose-300">الأخطاء</p>
                    <p className="text-2xl font-bold text-rose-700 dark:text-rose-300 tabular-nums">
                      {lastAttempt.wrongCount}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-100 dark:bg-slate-800/60 p-3">
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">الوقت</p>
                    <p className="text-xl font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {String(usedMins).padStart(2, '0')}:{String(usedSecs).padStart(2, '0')}
                    </p>
                  </div>
                </div>

                {lastAttempt.speedBonusPoints && lastAttempt.speedBonusPoints > 0 && (
                  <p className="text-xs font-bold text-[#9A721C] dark:text-[#D4AF37] flex items-center gap-1.5 tabular-nums">
                    <Zap className="w-4 h-4 shrink-0" />
                    <span>
                      مكافأة التفوق والسرعة: +{lastAttempt.speedBonusPoints} نقطة إضافية في لوحة الشرف!
                    </span>
                  </p>
                )}

                {/* Primary Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                  {retryItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setResultOverlayOpen(false);
                        startMistakesDrillExam(
                          retryItems,
                          `إعادة حل أخطاء: ${lastAttempt.examTitle}`,
                          lastAttempt.courseName || 'مراجعة الأخطاء'
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] hover:opacity-95 px-4 py-2.5 text-xs font-bold"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>إعادة حل الأخطاء فقط ({retryItems.length})</span>
                    </button>
                  )}
                  {targetExam && targetQs.length > 0 && (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(rephrasingExamId)}
                        onClick={() => void handleRetakeRephrasedExam(targetExam, targetQs)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] hover:opacity-95 px-4 py-2.5 text-xs font-bold disabled:opacity-60"
                      >
                        <RefreshCw className={`w-4 h-4 ${isRephrasingThis ? 'animate-spin' : ''}`} />
                        <span>
                          {isRephrasingThis
                            ? 'جاري إعادة صياغة الأسئلة...'
                            : 'إعادة الامتحان بصياغات مختلفة'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => startExamRunner(targetExam)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#C89B3C]"
                      >
                        <span>إعادة بنفس الأسئلة</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const certCode = `CERT_${lastAttempt.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}`;
                      const issuedDate = lastAttempt.createdAt.slice(0, 10);
                      if (ctx.isOwner || ctx.memberRole !== 'member') {
                        void saveVerifiedCertificate({
                          certCode,
                          studentName: ctx.currentUserName,
                          category: 'diploma',
                          title: lastAttempt.examTitle,
                          departmentOrGrade: lastAttempt.departmentName || 'الدبلومة التربوية',
                          scoreSummary: `${lastAttempt.correctCount} / ${lastAttempt.totalQuestions} (${lastAttempt.scorePct}%)`,
                          issuedDate,
                          issuedBy: 'إدارة الدبلومة التربوية',
                          createdAt: new Date().toISOString(),
                        }).catch(() => {});
                      }
                      setPrintPayload({
                        kind: 'certificate',
                        certCode,
                        studentName: ctx.currentUserName,
                        departmentName: lastAttempt.departmentName || 'الدبلومة التربوية',
                        examTitle: lastAttempt.examTitle,
                        scorePct: lastAttempt.scorePct,
                        correctCount: lastAttempt.correctCount,
                        totalQuestions: lastAttempt.totalQuestions,
                        issuedDate,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 px-3.5 py-2.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
                  >
                    <Award className="w-4 h-4" />
                    <span>طباعة الشهادة</span>
                  </button>
                </div>
              </div>

              {/* Clean Separated Tabs: Mistakes ONLY by Default */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                <button
                  type="button"
                  onClick={() => setResultReviewTab('mistakes')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors tabular-nums ${
                    resultReviewTab === 'mistakes'
                      ? 'bg-rose-600 text-white'
                      : 'bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  الأخطاء فقط ({wrongRows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setResultReviewTab('correct')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors tabular-nums ${
                    resultReviewTab === 'correct'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  الإجابات الصحيحة ({correctRows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setResultReviewTab('all')}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors tabular-nums ${
                    resultReviewTab === 'all'
                      ? 'bg-[#0A192F] text-[#D4AF37]'
                      : 'bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  مراجعة الكل ({lastAttempt.breakdown.length})
                </button>
              </div>

              {/* Focused Review Cards */}
              {!revealAllowed ? (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-8 text-center text-xs font-semibold text-slate-500">
                  سياسة هذا الامتحان تخفي الإجابات النموذجية حتى إغلاق نافذة الامتحان للجميع.
                </div>
              ) : resultReviewTab === 'mistakes' && wrongRows.length === 0 ? (
                <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25 p-8 text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <p className="text-base font-display font-bold text-emerald-800 dark:text-emerald-200">
                    ممتاز! مفيش أي أخطاء في الامتحان ده
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    تقدر تختبر نفسك تاني بصياغات أسئلة جديدة ومختلفة من زرار «إعادة الامتحان بصياغات مختلفة» فوق.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeRows.map((b, i) => (
                    <div
                      key={`${b.questionId}_${i}`}
                      className={`rounded-2xl border bg-white dark:bg-[#0D1B30] p-4 sm:p-5 space-y-2.5 ${
                        b.isCorrect
                          ? 'border-emerald-200 dark:border-emerald-800/80'
                          : 'border-rose-300 dark:border-rose-800/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`text-[11px] font-bold ${
                            b.isCorrect
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {b.isCorrect ? '✓ إجابة صحيحة' : `✗ خطأ رقم ${i + 1}`}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {QUESTION_TYPE_LABELS[b.questionType || 'mcq']}
                        </span>
                      </div>

                      <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                        {b.prompt}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-1">
                        <div
                          className={`rounded-xl px-3.5 py-2.5 border ${
                            b.isCorrect
                              ? 'border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-200'
                              : 'border-rose-200 bg-rose-50/70 dark:bg-rose-950/25 text-rose-800 dark:text-rose-200'
                          }`}
                        >
                          <p className="text-[10px] font-bold opacity-80 mb-0.5">إجابتك</p>
                          <p className="font-bold">{b.chosenAnswer}</p>
                        </div>

                        {!b.isCorrect && (
                          <div className="rounded-xl px-3.5 py-2.5 border border-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-200">
                            <p className="text-[10px] font-bold opacity-80 mb-0.5">الإجابة الصحيحة</p>
                            <p className="font-bold">{b.correctAnswer}</p>
                          </div>
                        )}
                      </div>

                      {(b.explanation || b.focusTip || b.advisoryNote) && (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300 space-y-1">
                          {b.explanation && <p>{b.explanation}</p>}
                          {b.focusTip && b.focusTip !== b.explanation && (
                            <p className="font-semibold text-[#9A721C] dark:text-[#D4AF37]">
                              ملاحظة تثبيت: {b.focusTip}
                            </p>
                          )}
                          {b.advisoryNote && (
                            <p className="text-amber-700 dark:text-amber-300 font-semibold">
                              {b.advisoryNote}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </main>
          </div>
        );
      })()}

      {/* TAB 1: Official Exams — Organized Per Subject + Direct Library Pull Box */}
      {activeTab === 'official' && (
        <div className="space-y-4">
          {/* Subject & Exam Kind Separation Strip + Quick Library Pull Toggle */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setExamKindFilter('all')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                    examKindFilter === 'all'
                      ? 'bg-[#0A192F] text-[#D4AF37]'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  كل الامتحانات ({baseOfficialExams.length})
                </button>
                <button
                  type="button"
                  onClick={() => setExamKindFilter('official')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                    examKindFilter === 'official'
                      ? 'bg-[#0A192F] text-[#D4AF37]'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  امتحانات رسمية
                </button>
                <button
                  type="button"
                  onClick={() => setExamKindFilter('past_paper')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                    examKindFilter === 'past_paper'
                      ? 'bg-[#0A192F] text-[#D4AF37]'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  امتحانات سنوات سابقة
                </button>
              </div>

              {canManageExams && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPublicLinkManagerOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#F5DC8B] border border-[#C89B3C]/60 px-3.5 py-2 text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#102A43] transition-colors"
                  >
                    <Link2 className="w-4 h-4 text-[#D4AF37]" />
                    <span>رابط الامتحانات العام وترتيب الدفعة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!pullCourseId && accessibleCourses[0]) {
                        setPullCourseId(accessibleCourses[0].id);
                      }
                      setLibraryPullOpen((v) => !v);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                      libraryPullOpen
                        ? 'bg-[#0A192F] text-[#D4AF37]'
                        : 'border border-[#C89B3C] text-[#9A721C] dark:text-[#D4AF37]'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>سحب ملفات من مكتبة المادة لبناء امتحان</span>
                  </button>
                </div>
              )}
            </div>

            {examSubjectFilter !== 'all' && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg shrink-0">
                    {accessibleCourses.find((c) => c.id === examSubjectFilter)?.icon || '📘'}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {accessibleCourses.find((c) => c.id === examSubjectFilter)?.name || 'امتحانات المادة'}
                    </h3>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {visibleOfficialExams.length} امتحان ·{' '}
                      {visibleOfficialExams
                        .reduce((sum, ex) => sum + ex.questions.length, 0)
                        .toLocaleString('ar-EG')}{' '}
                      سؤال
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setExamSubjectFilter('all');
                    setExamKindFilter('all');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 text-xs font-extrabold hover:bg-[#D4AF37] transition-colors shrink-0"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>العودة إلى قائمة المواد</span>
                </button>
              </div>
            )}
          </div>

          {/* Dedicated Standalone Library Pull Workspace Inside Exams */}
          {canManageExams && libraryPullOpen && (
            <div className="rounded-2xl border border-[#C89B3C] bg-amber-50/40 dark:bg-[#0D1B30] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-2">
                    <FolderOpen className="w-4 h-4 text-[#C89B3C]" />
                    <span>استيراد وبناء الامتحان من ملفات المكتبة التعليمية حسب المادة والقسم</span>
                  </h3>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    اختر المادة ثم القسم الذي أنشأته داخل المكتبة، ثم حدد الملفات واضغط لتحويلها مباشرة إلى امتحان رسمي.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => ctx.navigateHubSection('libraries')}
                  className="text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:underline"
                >
                  إدارة المواد والأقسام في المكتبة ←
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">1. اختر المادة</label>
                  <select
                    value={pullActiveCourse?.id || ''}
                    onChange={(e) => {
                      setPullCourseId(e.target.value);
                      setPullFolderSection('all');
                      setPullSelectedSourceIds([]);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                  >
                    {accessibleCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">2. اختر القسم داخل المكتبة</label>
                  <select
                    value={pullFolderSection}
                    onChange={(e) => {
                      setPullFolderSection(e.target.value);
                      setPullSelectedSourceIds([]);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="all">كل أقسام المادة ({pullCourseSections.length})</option>
                    {pullCourseSections.map((sec) => (
                      <option key={sec} value={sec}>
                        قسم: {sec}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {pullFilteredLibrarySources.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 p-5 text-center text-xs text-slate-500">
                  لا يوجد منهج أو خطة دراسية أو ملفات مؤكدة للامتحانات خاصة بهذا المقرر أو القسم حالياً — أضف ملفاً داخل المكتبة أو فعّل صلاحيته للامتحانات.
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      3. الملفات المتاحة في المكتبة ({pullFilteredLibrarySources.length} ملف):
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPullSelectedSourceIds((prev) =>
                          prev.length === pullFilteredLibrarySources.length
                            ? []
                            : pullFilteredLibrarySources.map((x) => x.id)
                        )
                      }
                      className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                    >
                      {pullSelectedSourceIds.length === pullFilteredLibrarySources.length
                        ? 'إلغاء تحديد الكل'
                        : 'تحديد جميع ملفات القسم'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto">
                    {pullFilteredLibrarySources.map((src) => {
                      const checked = pullSelectedSourceIds.includes(src.id);
                      return (
                        <label
                          key={src.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#C89B3C] bg-white dark:bg-slate-900'
                              : 'border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setPullSelectedSourceIds((prev) =>
                                  e.target.checked
                                    ? [...prev, src.id]
                                    : prev.filter((id) => id !== src.id)
                                )
                              }
                            />
                            <span className="font-bold truncate">{src.title}</span>
                          </span>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            {src.folderSection || 'عام'}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={pullSelectedSourceIds.length === 0}
                      onClick={() => {
                        if (pullActiveCourse) setExCourseId(pullActiveCourse.id);
                        setExSourceFolderFilter(pullFolderSection);
                        setSelectedSourceIds(pullSelectedSourceIds);
                        setBuilderStrictCourseFilter(true);
                        setBuilderOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold disabled:opacity-45"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>فتح منشئ الامتحان بالملفات المحددة ({pullSelectedSourceIds.length})</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {examSubjectFilter === 'all' && examKindFilter === 'all' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <FolderOpen className="w-5 h-5 text-[#C89B3C]" />
                    <span>أقسام المواد ({accessibleCourses.length} مواد)</span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    اضغط على أي مادة للدخول إلى امتحاناتها الخاصة فقط.
                  </p>
                </div>
                <span className="text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]">
                  إجمالي الامتحانات: {baseOfficialExams.length} امتحان
                </span>
              </div>

              {accessibleCourses.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
                  لا توجد مواد متاحة حالياً.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {accessibleCourses.map((c) => {
                    const courseExams = baseOfficialExams.filter((ex) =>
                      doesDiplomaSourceMatchCourse(ex, c)
                    );
                    const totalQuestions = courseExams.reduce(
                      (sum, ex) => sum + ex.questions.length,
                      0
                    );
                    const solvedCount = courseExams.filter((ex) =>
                      ctx.attempts.some(
                        (a) => a.examId === ex.id && a.ownerUid === ctx.currentUserUid
                      )
                    ).length;
                    const progressPct =
                      courseExams.length > 0
                        ? Math.round((solvedCount / courseExams.length) * 100)
                        : 0;

                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setExamSubjectFilter(c.id);
                          setPullCourseId(c.id);
                        }}
                        className="group text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between gap-4 hover:border-[#C89B3C] hover:shadow-md transition-all cursor-pointer"
                      >
                        <div className="space-y-3 w-full">
                          <div className="flex items-start justify-between gap-3">
                            <div className="w-11 h-11 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center text-xl shrink-0 group-hover:bg-[#C89B3C] group-hover:text-[#0A192F] transition-colors">
                              <span>{c.icon || '📘'}</span>
                            </div>
                            <span className="rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-[#C89B3C]/40 px-2.5 py-1 text-[11px] font-extrabold text-[#9A721C] dark:text-[#F5DC8B] whitespace-nowrap">
                              {courseExams.length} امتحان
                            </span>
                          </div>

                          <div className="space-y-1">
                            <h4 className="text-sm sm:text-base font-extrabold leading-snug text-slate-900 dark:text-white group-hover:text-[#9A721C] dark:group-hover:text-[#D4AF37] transition-colors">
                              {c.name}
                            </h4>
                            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                              {totalQuestions.toLocaleString('ar-EG')} سؤال في المادة
                            </p>
                          </div>

                          <div className="space-y-1.5 pt-1">
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-slate-500 dark:text-slate-400">
                                {solvedCount > 0
                                  ? `حليت ${solvedCount} من ${courseExams.length}`
                                  : 'لم تبدأ بعد'}
                              </span>
                              {solvedCount > 0 && (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  {progressPct}%
                                </span>
                              )}
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-l from-[#D4AF37] to-[#0A192F] dark:to-[#C89B3C] transition-all"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-extrabold text-[#0A192F] dark:text-[#F5DC8B]">
                          <span>دخول لامتحانات المادة</span>
                          <ChevronLeft className="w-4 h-4 text-[#C89B3C] group-hover:-translate-x-1 transition-transform" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleOfficialExams.length === 0 ? (
                <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
                  لا يوجد منهج أو امتحانات منشورة خاصة بهذا المقرر أو الفلتر حالياً.
                </div>
              ) : (
                visibleOfficialExams.map((ex) => {
              const myAtts = ctx.attempts.filter(
                (a) => a.examId === ex.id && a.ownerUid === ctx.currentUserUid
              );
              const displayedQCount =
                ex.randomSubsetCount && ex.randomSubsetCount > 0 && ex.randomSubsetCount < ex.questions.length
                  ? `${ex.randomSubsetCount}/${ex.questions.length}`
                  : `${ex.questions.length}`;
              return (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                        {ex.courseName} · {ex.departmentName || 'عام'}
                      </p>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                        {ex.title}
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono font-bold text-slate-500 tabular-nums shrink-0">
                      {ex.durationMinutes} د · {displayedQCount} س
                    </span>
                  </div>

                  <p className="text-xs text-slate-500 tabular-nums">
                    محاولاتك: {myAtts.length}
                    {ex.maxAttempts ? ` / ${ex.maxAttempts}` : ''} · النجاح: {ex.passingScorePct || 50}%
                    {ex.shuffleQuestions ? ' · خلط تلقائي' : ''}
                    {ex.closeAt ? ` · يغلق: ${ex.closeAt.slice(0, 16).replace('T', ' ')}` : ''}
                  </p>
                  {ex.sourceIds && ex.sourceIds.length > 0 && (
                    <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        مبني على الملفات:{' '}
                        {ex.sourceIds
                          .map((sid) => ctx.sources.find((s) => s.id === sid)?.title)
                          .filter(Boolean)
                          .join('، ') || `${ex.sourceIds.length} ملف من المكتبة`}
                      </span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {(() => {
                      const lockState =
                        !ctx.isOwner && !canManageExams && ex.unlockRule
                          ? evaluateLessonUnlockStatus({
                              rule: ex.unlockRule,
                              videoProgressList: ctx.videoProgress || [],
                              examAttempts: ctx.attempts.filter((a) => a.ownerUid === ctx.currentUserUid),
                            })
                          : { locked: false, reasons: [] };
                      if (lockState.locked) {
                        return (
                          <div className="w-full rounded-xl border border-amber-300 bg-amber-50/70 dark:bg-amber-950/20 p-2.5 text-[11px] space-y-1">
                            <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                              <Lock className="w-3.5 h-3.5" />
                              <span>الامتحان مقفل حتى استيفاء المتطلب:</span>
                            </p>
                            {lockState.reasons.map((r, i) => (
                              <p key={i} className="text-slate-700 dark:text-slate-300">
                                • {r.label}
                              </p>
                            ))}
                          </div>
                        );
                      }
                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => startExamRunner(ex)}
                            className="rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                          >
                            بدء الحل بالتايمر
                          </button>
                          {myAtts.length > 0 && (
                            <button
                              type="button"
                              disabled={Boolean(rephrasingExamId)}
                              onClick={() => void handleRetakeRephrasedExam(ex)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/20 text-[#9A721C] dark:text-[#D4AF37] px-3 py-2 text-xs font-bold disabled:opacity-60"
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 ${
                                  rephrasingExamId === ex.id ? 'animate-spin' : ''
                                }`}
                              />
                              <span>
                                {rephrasingExamId === ex.id
                                  ? 'جاري إعادة الصياغة...'
                                  : 'إعادة بصياغة جديدة'}
                              </span>
                            </button>
                          )}
                        </>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() =>
                        setPrintPayload({
                          kind: 'exam_paper',
                          exam: ex,
                          includeAnswers: canManageExams,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>طباعة</span>
                    </button>
                    {canManageExams && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setPrintPayload({
                              kind: 'exam_variants',
                              exam: ex,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold"
                        >
                          <Layers className="w-3.5 h-3.5 text-[#C89B3C]" />
                          <span>نماذج أ/ب/ج</span>
                        </button>
                        {ctx.openInPosterStudio && (
                          <button
                            type="button"
                            onClick={() => {
                              const formatted = ex.questions
                                .map((q, idx) => {
                                  const opts = (q.options || [])
                                    .map((o, oIdx) => `   ${['أ', 'ب', 'ج', 'د'][oIdx] || oIdx + 1}) ${o}`)
                                    .join('\n');
                                  const ans = q.correctAnswer ? `\n   الإجابة: ${q.correctAnswer}` : '';
                                  return `${idx + 1}. ${q.prompt}${opts ? `\n${opts}` : ''}${ans}`;
                                })
                                .join('\n\n');
                              ctx.openInPosterStudio?.({
                                title: ex.title,
                                rawText: formatted,
                                mode: 'exam_sheet',
                                subject: ex.courseName,
                                grade: ex.departmentName || 'الدبلومة التربوية',
                                stage: 'الدبلومة التربوية',
                                departmentId: ex.departmentId,
                                courseId: ex.courseId,
                                audience: 'diploma',
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#C89B3C]/70 px-3 py-2 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]"
                          >
                            <ImageIcon className="w-3.5 h-3.5 text-[#C89B3C]" />
                            <span>تصميم كبوستر</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setAlertExam(ex);
                            setAlertCustomMsg(
                              buildDiplomaExamAlertWhatsAppMessage({
                                examTitle: ex.title,
                                courseName: ex.courseName,
                                departmentName: ex.departmentName,
                                durationMinutes: ex.durationMinutes,
                                questionsCount:
                                  ex.randomSubsetCount && ex.randomSubsetCount > 0
                                    ? ex.randomSubsetCount
                                    : ex.questions.length,
                                openAt: ex.openAt,
                                closeAt: ex.closeAt,
                                platformUrl: getShareableAppOrigin(),
                              })
                            );
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-400 text-emerald-700 dark:text-emerald-300 px-3 py-2 text-xs font-bold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>إخطار واتساب وإشعار</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAnalyticsExam(ex)}
                          className="inline-flex items-center gap-1 rounded-xl border border-[#C89B3C]/60 px-3 py-2 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]"
                        >
                          <BarChart3 className="w-3.5 h-3.5" />
                          <span>التحليل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditOfficialExam(ex)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#C89B3C]"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#C89B3C]" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDiplomaExamById(ex.id, ex.title);
                            ctx.onPatchLocalState({
                              diplomaExams: ctx.exams.filter((x) => x.id !== ex.id),
                            });
                            ctx.notify('info', `تم حذف الامتحان "${ex.title}".`);
                          }}
                          className="p-2 rounded-xl border border-rose-200 text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
            )}
          </div>
          )}
        </div>
      )}

      {/* TAB 2: 7-Type Question Bank */}
      {activeTab === 'question_bank' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={qFilterType}
              onChange={(e) => setQFilterType(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
            >
              <option value="all">كل الأنماط السبعة</option>
              {(Object.keys(QUESTION_TYPE_LABELS) as DiplomaQuestionType[]).map((t) => (
                <option key={t} value={t}>
                  {QUESTION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
            <select
              value={qFilterCourse}
              onChange={(e) => setQFilterCourse(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
            >
              <option value="all">كل المقررات</option>
              {accessibleCourses.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            {canManageExams && (
              <button
                type="button"
                onClick={() => setBuilderOpen(true)}
                className="rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
              >
                بناء امتحان من المحدد ({selectedBankIds.length})
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {visibleBankQuestions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
                لا يوجد منهج أو أسئلة مطابقة لهذا المقرر أو الفلتر في بنك الأسئلة التربوي حالياً.
              </div>
            ) : (
              visibleBankQuestions.slice(0, bankVisibleLimit).map((q) => {
                const selected = selectedBankIds.includes(q.id);
                return (
                  <div
                    key={q.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-start justify-between gap-3"
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                        {q.courseName} · {QUESTION_TYPE_LABELS[q.questionType]} ·{' '}
                        {APPROVAL_STATUS_LABELS[q.approvalStatus]} · {q.marks || 1} درجة
                      </p>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{q.prompt}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canManageExams && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedBankIds((prev) =>
                              prev.includes(q.id)
                                ? prev.filter((x) => x !== q.id)
                                : [...prev, q.id]
                            )
                          }
                          className={`rounded-lg px-3 py-1.5 text-[11px] font-bold border ${
                            selected
                              ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {selected ? 'محدد للامتحان' : 'اختيار للامتحان'}
                        </button>
                      )}
                      {canApproveContent && q.approvalStatus !== 'approved' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await transitionDiplomaApprovalStatus({
                              collectionName: 'diplomaQuestionBank',
                              docId: q.id,
                              approvalStatus: 'approved',
                              approverUid: ctx.currentUserUid,
                              approverName: ctx.currentUserName,
                            });
                            ctx.onPatchLocalState({
                              diplomaQuestionBank: ctx.questionBank.map((x) =>
                                x.id === q.id ? { ...x, approvalStatus: 'approved' } : x
                              ),
                            });
                          }}
                          className="rounded-lg bg-emerald-600 text-white px-2.5 py-1.5 text-[11px] font-bold"
                        >
                          اعتماد
                        </button>
                      )}
                      {canManageExams && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteDiplomaBankQuestionById(q.id);
                            ctx.onPatchLocalState({
                              diplomaQuestionBank: ctx.questionBank.filter((x) => x.id !== q.id),
                            });
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            {visibleBankQuestions.length > bankVisibleLimit && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setBankVisibleLimit((n) => n + 100)}
                  className="rounded-xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] px-5 py-2.5 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37] hover:bg-amber-50 dark:hover:bg-slate-900 tabular-nums"
                >
                  عرض 100 سؤال إضافي (المعروض {bankVisibleLimit} من أصل {visibleBankQuestions.length})
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Private Student Self-Exam & Mistakes Bank */}
      {activeTab === 'student_self' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Generator */}
          <form
            onSubmit={handleGenerateSelfExam}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#C89B3C]" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  توليد امتحان تدريبي خاص بالطالب
                </h3>
              </div>
              <p className="text-[11px] text-slate-500">
                يُنشأ حصراً من دروس ومراجع المقرر المعتمدة، ويظل خاصاً بحسابك فقط ولا يؤثر على درجاتك الرسمية.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">1. اختر المادة</label>
                <select
                  value={selfCourseId || accessibleCourses[0]?.id || ''}
                  onChange={(e) => {
                    setSelfCourseId(e.target.value);
                    setSelfFolderFilter('all');
                    setSelectedSelfSourceIds([]);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                >
                  {accessibleCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">2. القسم داخل المكتبة</label>
                <select
                  value={selfFolderFilter}
                  onChange={(e) => {
                    setSelfFolderFilter(e.target.value);
                    setSelectedSelfSourceIds([]);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                >
                  <option value="all">كل أقسام المادة</option>
                  {selfCourseSections.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selfCourseApprovedSources.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-300/80 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/15 p-3 text-center text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                لا يوجد منهج أو خطة دراسية أو ملفات معتمدة خاصة بهذا المقرر حالياً — يمكنك رفع ملفك مباشرة أدناه أو اختيار مقرر آخر.
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                <p className="text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>ملفات المقرر المتاحة للامتحان ({selfCourseApprovedSources.length}):</span>
                </p>
                <p className="text-[10px] text-slate-500">
                  تظهر هنا الملفات المعتمدة للامتحانات وملفاتك المرفوعة لهذا المقرر.
                </p>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {selfCourseApprovedSources.map((src) => (
                    <label key={src.id} className="flex items-center gap-2 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedSelfSourceIds.includes(src.id)}
                        onChange={(e) =>
                          setSelectedSelfSourceIds((prev) =>
                            e.target.checked ? [...prev, src.id] : prev.filter((id) => id !== src.id)
                          )
                        }
                      />
                      <span className="truncate">{src.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-[#0A192F]/50 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold">
                  <Upload className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>
                    {selfExtractingFile
                      ? 'جاري قراءة الملف...'
                      : selfDirectFileName
                      ? `تم إرفاق: ${selfDirectFileName}`
                      : 'أو ارفع ملفاً مباشرة (PDF / Word / نص / صورة)'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.csv,.rtf,.json,.html,.htm,image/*"
                    onChange={handleSelfFileUpload}
                    className="hidden"
                  />
                </label>
                {selfDirectText.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelfDirectText('');
                      setSelfDirectFileName('');
                    }}
                    className="text-[10px] font-bold text-rose-600 hover:underline"
                  >
                    مسح النص
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                value={selfDirectText}
                onChange={(e) => setSelfDirectText(e.target.value)}
                placeholder="أو الصق هنا نص المحاضرة أو بنك أسئلة البابل شيت ومفتاح الإجابات مباشرة..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selfPreferExistingQs}
                    onChange={(e) => setSelfPreferExistingQs(e.target.checked)}
                  />
                  <span>استخراج الأسئلة الجاهزة ومفاتيح إجاباتها كما هي إن وجدت</span>
                </label>
                {selfDirectText.trim().length > 0 && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    {selfDirectText.trim().length.toLocaleString('ar-EG')} حرف جاهز
                  </span>
                )}
              </div>
            </div>

            {/* Instant Mega Bank-Direct Self-Exam Builder (up to 1,200 unique questions, zero duplicates) */}
            {(() => {
              const activeSelfCourse =
                accessibleCourses.find((c) => c.id === selfCourseId) || accessibleCourses[0];
              const allCands = activeSelfCourse ? buildCourseBankCandidates(activeSelfCourse) : [];
              const catCounts = {
                true_false: allCands.filter((x) => x.cat === 'true_false').length,
                mcq: allCands.filter((x) => x.cat === 'mcq').length,
                fill_blank: allCands.filter((x) => x.cat === 'fill_blank').length,
                why: allCands.filter((x) => x.cat === 'why').length,
                results: allCands.filter((x) => x.cat === 'results').length,
              };
              const filteredCount = allCands.filter((x) => bankBuildTypes.includes(x.cat)).length;
              const targetCount = Math.min(1200, filteredCount, Math.max(1, bankBuildCount));

              if (allCands.length === 0) return null;
              return (
                <div className="rounded-2xl border-2 border-[#C89B3C] bg-[#0A192F] text-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-[#D4AF37]">
                        امتحان ذاتي فوري من البنك بدون أي تكرار (حتى 1,200 سؤال)
                      </p>
                      <p className="text-[11px] text-slate-300 tabular-nums">
                        متاح الآن داخل «{activeSelfCourse?.name}»: {allCands.length} سؤالاً فريداً بدون تكرار · اختر العدد والترتيب والأنواع وابدأ فوراً!
                      </p>
                    </div>
                  </div>

                  {/* Order Mode */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBankBuildOrder('ordered')}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                        bankBuildOrder === 'ordered'
                          ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C]'
                          : 'border-white/25 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {activeSelfCourse?.id === TEACHING_SKILLS_COURSE_ID
                        ? 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 8)'
                        : activeSelfCourse?.id === ACTION_RESEARCH_COURSE_ID
                        ? 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 12)'
                        : activeSelfCourse?.id === INCLUSIVE_DESIGN_COURSE_ID
                        ? 'بالترتيب من أول المذكرة لآخرها (ص 1 + ص 6 ← ص 20)'
                        : activeSelfCourse?.id === EDU_RESEARCH_ACTION_COURSE_ID
                        ? 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 10)'
                        : activeSelfCourse?.id === EDU_THOUGHT_APPS_COURSE_ID
                        ? 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 21)'
                        : 'بالترتيب من أول المذكرة لآخرها (ص 1 ← ص 52)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBankBuildOrder('shuffled')}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                        bankBuildOrder === 'shuffled'
                          ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C]'
                          : 'border-white/25 text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      عشوائي للمراجعة والتحدي
                    </button>
                  </div>

                  {/* Question Type Selector */}
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['true_false', `صح وغلط (${catCounts.true_false})`, catCounts.true_false],
                        ['mcq', `اختر (${catCounts.mcq})`, catCounts.mcq],
                        ['fill_blank', `أكمل الفراغ (${catCounts.fill_blank})`, catCounts.fill_blank],
                        ['why', `بم تفسر / علل (${catCounts.why})`, catCounts.why],
                        ['results', `ما النتائج (${catCounts.results})`, catCounts.results],
                      ] as Array<['true_false' | 'mcq' | 'fill_blank' | 'why' | 'results', string, number]>
                    )
                      .filter(([, , count]) => count > 0)
                      .map(([key, label]) => {
                      const active = bankBuildTypes.includes(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setBankBuildTypes((prev) =>
                              prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border tabular-nums transition-colors ${
                            active
                              ? 'bg-white text-[#0A192F] border-white'
                              : 'border-white/20 text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Count Presets up to 1,200 + All */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[30, 50, 100, 200, 500, 820, 1000]
                      .filter((n) => n <= Math.max(filteredCount, 100))
                      .map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setBankBuildCount(n)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border tabular-nums ${
                            bankBuildCount === n
                              ? 'bg-[#D4AF37] text-[#0A192F] border-[#D4AF37]'
                              : 'border-white/25 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    <button
                      type="button"
                      onClick={() => setBankBuildCount(Math.min(1200, filteredCount))}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-emerald-400/60 text-emerald-300 hover:bg-emerald-500/10 tabular-nums"
                    >
                      الكل ({filteredCount})
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={1200}
                      value={bankBuildCount}
                      aria-label="عدد أسئلة الامتحان الشامل"
                      onChange={(e) =>
                        setBankBuildCount(Math.min(1200, Math.max(1, Number(e.target.value) || 50)))
                      }
                      className="w-20 rounded-lg border border-white/25 bg-white/10 px-2 py-1 text-xs font-mono text-center text-white"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={filteredCount === 0}
                      onClick={() => void handleStartMegaBankSelfExam(false)}
                      className="flex-1 min-w-[200px] rounded-xl bg-[#C89B3C] hover:bg-[#D4AF37] text-[#0A192F] py-2.5 px-4 text-xs font-bold tabular-nums disabled:opacity-50"
                    >
                      ابدأ الامتحان الشامل الآن ({targetCount} سؤالاً بدون تكرار)
                    </button>
                    <button
                      type="button"
                      disabled={filteredCount === 0}
                      onClick={() => void handleStartMegaBankSelfExam(true)}
                      className="rounded-xl border border-[#D4AF37]/60 hover:bg-white/10 text-[#D4AF37] py-2.5 px-4 text-xs font-bold tabular-nums disabled:opacity-50"
                    >
                      امتحان المنهج الكامل ({filteredCount})
                    </button>
                  </div>
                </div>
              );
            })()}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold">
                  عدد الأسئلة (توليد ذكاء اصطناعي من الملفات: حتى 150)
                </label>
                <div className="flex flex-wrap gap-1">
                  {[15, 30, 50, 100, 150].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setSelfCount(n)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border tabular-nums ${
                        selfCount === n
                          ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={150}
                    value={selfCount}
                    onChange={(e) => setSelfCount(Math.min(150, Math.max(1, Number(e.target.value) || 15)))}
                    className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono text-center"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">مستوى الصعوبة</label>
                <select
                  value={selfDiff}
                  onChange={(e) =>
                    setSelfDiff(e.target.value as 'easy' | 'medium' | 'hard' | 'mixed')
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="easy">أساسي</option>
                  <option value="medium">متوسط</option>
                  <option value="hard">تطبيق عميق</option>
                  <option value="mixed">متدرج</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">أنماط الأسئلة المطلوبة</label>
              <div className="flex flex-wrap gap-1.5">
                {(['mcq', 'true_false', 'fill_blank', 'short_answer', 'essay'] as DiplomaQuestionType[]).map(
                  (qt) => {
                    const active = selfTypes.includes(qt);
                    return (
                      <button
                        key={qt}
                        type="button"
                        onClick={() =>
                          setSelfTypes((prev) =>
                            prev.includes(qt) ? prev.filter((x) => x !== qt) : [...prev, qt]
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                          active
                            ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {QUESTION_TYPE_LABELS[qt]}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={generatingSelf || selfExtractingFile}
              className="w-full rounded-xl bg-[#0A192F] text-white py-2.5 text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
              <span>
                {selfExtractingFile
                  ? 'جاري قراءة الملف...'
                  : generatingSelf
                  ? 'جاري تجهيز الامتحان التدريبي...'
                  : 'إنشاء وبدء الامتحان التدريبي'}
              </span>
            </button>
          </form>

          {/* Saved Private Exams & Mistakes Bank */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                امتحاناتك التدريبية الخاصة ({mySelfExams.length})
              </h3>
              {mySelfExams.length === 0 ? (
                <p className="text-xs text-slate-500">لم تنشئ امتحانات تدريبية خاصة بعد.</p>
              ) : (
                <div className="space-y-2">
                  {mySelfExams.map((ex) => (
                    <div
                      key={ex.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {ex.title}
                        </p>
                        <p className="text-[10px] text-slate-500 tabular-nums">
                          {ex.questions.length} سؤال · خاص بحسابك فقط
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => startExamRunner(ex)}
                        className="rounded-lg bg-[#0A192F] text-white px-3 py-1.5 text-[11px] font-bold"
                      >
                        حل الآن
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
              {(() => {
                const activeMistakes = ctx.mistakes.filter((m) => m.status === 'active_reminder');
                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          بنك الأخطاء المستمرة للمراجعة ({activeMistakes.length})
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          أي سؤال تغلط فيه يتكرر هنا تلقائياً ولا يُزال إلا بعد حله صح مرتين متتاليتين.
                        </p>
                      </div>
                      {activeMistakes.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            startMistakesDrillExam(
                              activeMistakes.map((m) => ({
                                id: m.id,
                                prompt: m.prompt,
                                options: m.options,
                                correctIndex: m.correctIndex,
                                correctAnswer: m.correctAnswer,
                                explanation: m.explanation,
                                focusTip: m.focusTip,
                                courseName: m.courseName,
                              })),
                              `اختبار مراجعة أخطائي (${activeMistakes.length} سؤالاً)`,
                              activeMistakes[0]?.courseName || 'مراجعة الأخطاء'
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 text-xs font-bold shrink-0 hover:opacity-95"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>ابدأ اختبار أخطائي الآن ({activeMistakes.length})</span>
                        </button>
                      )}
                    </div>
                    {activeMistakes.length === 0 ? (
                      <p className="text-xs text-slate-500">لا توجد أخطاء نشطة حالياً — عمل رائع!</p>
                    ) : (
                      <div className="space-y-2.5 max-h-96 overflow-y-auto pr-0.5">
                        {activeMistakes.slice(0, 40).map((m: DiplomaMistake) => (
                          <div
                            key={m.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold text-slate-500">
                              <span>{m.courseName}</span>
                              <span className="tabular-nums text-amber-700 dark:text-amber-300">
                                تكرر الخطأ: {m.wrongCount || 1}× · الإتقان: {m.consecutiveCorrect || 0}/2
                              </span>
                            </div>
                            <p className="font-bold text-slate-900 dark:text-white">{m.prompt}</p>
                            <p className="text-emerald-700 dark:text-emerald-300 font-semibold">
                              الصواب: {m.correctAnswer}
                            </p>
                            <button
                              type="button"
                              disabled={reinforcingId === m.id}
                              onClick={async () => {
                                setReinforcingId(m.id);
                                try {
                                  const txt = await reinforceDiplomaMistakeWithAi(m);
                                  setReinforceMap((prev) => ({ ...prev, [m.id]: txt }));
                                } finally {
                                  setReinforcingId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>{reinforcingId === m.id ? 'جاري الشرح...' : 'شرح تثبيت المعلومة'}</span>
                            </button>
                            {reinforceMap[m.id] && (
                              <p className="rounded-lg bg-amber-50/60 dark:bg-amber-950/20 p-2 text-[11px] whitespace-pre-wrap">
                                {reinforceMap[m.id]}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Bank Question Modal */}
      {qModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveBankQuestion}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-6"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              إضافة سؤال إلى بنك الدبلومة (7 أنماط)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">نمط السؤال</label>
                <select
                  value={qType}
                  onChange={(e) => setQType(e.target.value as DiplomaQuestionType)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {(Object.keys(QUESTION_TYPE_LABELS) as DiplomaQuestionType[]).map((t) => (
                    <option key={t} value={t}>
                      {QUESTION_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المقرر</label>
                <select
                  value={qCourseName || accessibleCourses[0]?.name || ''}
                  onChange={(e) => setQCourseName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {accessibleCourses.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">نص السؤال</label>
              <textarea
                required
                rows={2}
                value={qPrompt}
                onChange={(e) => setQPrompt(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            {qType === 'mcq' && (
              <div className="space-y-2">
                {qOpts.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="qCorrect"
                      checked={qCorrectIdx === idx}
                      onChange={() => setQCorrectIdx(idx)}
                    />
                    <input
                      required
                      value={opt}
                      onChange={(e) => {
                        const copy = [...qOpts];
                        copy[idx] = e.target.value;
                        setQOpts(copy);
                      }}
                      placeholder={`الاختيار ${idx + 1}`}
                      className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            )}

            {qType === 'true_false' && (
              <select
                value={qCorrectIdx}
                onChange={(e) => setQCorrectIdx(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value={0}>الإجابة الصحيحة: صح</option>
                <option value={1}>الإجابة الصحيحة: خطأ</option>
              </select>
            )}

            {(qType === 'fill_blank' || qType === 'short_answer' || qType === 'essay') && (
              <div className="space-y-2">
                <textarea
                  rows={2}
                  value={qCorrectAnswer}
                  onChange={(e) => setQCorrectAnswer(e.target.value)}
                  placeholder="الإجابة النموذجية المرجعية"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                {qType === 'essay' && (
                  <textarea
                    rows={2}
                    value={qRubric}
                    onChange={(e) => setQRubric(e.target.value)}
                    placeholder="معايير التصحيح (Rubric)"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                )}
              </div>
            )}

            {qType === 'matching' && (
              <textarea
                rows={3}
                value={qMatchingText}
                onChange={(e) => setQMatchingText(e.target.value)}
                placeholder="كل زوج في سطر بصيغة: المفهوم = التعريف"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            )}

            {qType === 'ordering' && (
              <textarea
                rows={3}
                value={qOrderingText}
                onChange={(e) => setQOrderingText(e.target.value)}
                placeholder="اكتب الخطوات بالترتيب الصحيح (خطوة في كل سطر)"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">الدرجة</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={qMarks}
                  onChange={(e) => setQMarks(Number(e.target.value) || 1)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">الصعوبة</label>
                <select
                  value={qDifficulty}
                  onChange={(e) => setQDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="easy">سهل</option>
                  <option value="medium">متوسط</option>
                  <option value="hard">صعب</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                حفظ السؤال
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Official Exam Builder Modal */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateOfficialExam}
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              إعداد ونشر امتحان رسمي ({selectedBankIds.length} سؤال محدد من البنك)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">عنوان الامتحان</label>
                <input
                  required
                  value={exTitle}
                  onChange={(e) => setExTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">التخصص / القسم</label>
                <select
                  value={exDeptId}
                  onChange={(e) => {
                    const nextDeptId = e.target.value;
                    setExDeptId(nextDeptId);
                    if (nextDeptId) {
                      const allowed = accessibleCourses.filter((c) =>
                        doesDiplomaCourseMatchDepartment(c, nextDeptId, ctx.departments)
                      );
                      if (!allowed.some((c) => c.id === exCourseId)) {
                        setExCourseId('');
                      }
                    }
                    setExSourceFolderFilter('all');
                    setSelectedSourceIds([]);
                    setSelectedBankIds([]);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">اختر التخصص (أو حسب المقرر)</option>
                  {ctx.departments.filter((d) => !d.isShared && !d.archived).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المقرر / المنهج</label>
                <select
                  value={exCourseId}
                  onChange={(e) => {
                    setExCourseId(e.target.value);
                    setExSourceFolderFilter('all');
                    setSelectedSourceIds([]);
                    setSelectedBankIds([]);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">
                    {exDeptId && builderFilteredCourses.length === 0
                      ? 'لا يوجد منهج أو خطة دراسية لهذا التخصص'
                      : 'اختر المقرر الدراسي...'}
                  </option>
                  {builderFilteredCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {exDeptId && builderFilteredCourses.length === 0 && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 px-3.5 py-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                لا يوجد منهج أو خطة دراسية خاصة بهذا التخصص / القسم حالياً — يمكنك إضافة مقرر وربطه بهذا القسم أو اختيار تخصص آخر.
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">الزمن (دقيقة)</label>
                <input
                  type="number"
                  min={5}
                  value={exDuration}
                  onChange={(e) => setExDuration(Number(e.target.value) || 20)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">عدد المحاولات</label>
                <input
                  type="number"
                  min={1}
                  value={exMaxAttempts}
                  onChange={(e) => setExMaxAttempts(Number(e.target.value) || 1)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">نسبة النجاح %</label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={exPassingPct}
                  onChange={(e) => setExPassingPct(Number(e.target.value) || 50)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">سياسة إظهار الإجابات</label>
                <select
                  value={exRevealPolicy}
                  onChange={(e) => setExRevealPolicy(e.target.value as DiplomaAnswerRevealPolicy)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="immediate">فوراً بعد التسليم</option>
                  <option value="after_close">بعد إغلاق الامتحان للجميع</option>
                  <option value="never">عدم إظهار الإجابات للطلاب</option>
                </select>
              </div>
            </div>

            {/* Schedule Window, Random Subset & Shuffling */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">موعد الفتح (اختياري)</label>
                  <input
                    type="datetime-local"
                    value={exOpenAt}
                    onChange={(e) => setExOpenAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">موعد الإغلاق (اختياري)</label>
                  <input
                    type="datetime-local"
                    value={exCloseAt}
                    onChange={(e) => setExCloseAt(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">سحب عشوائي (0 = كل الأسئلة)</label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={exRandomSubsetCount}
                    onChange={(e) => setExRandomSubsetCount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={exShuffleQuestions}
                    onChange={(e) => setExShuffleQuestions(e.target.checked)}
                  />
                  <span>خلط ترتيب الأسئلة لكل طالب</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={exShuffleOptions}
                    onChange={(e) => setExShuffleOptions(e.target.checked)}
                  />
                  <span>خلط ترتيب الاختيارات</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={exPublished}
                    onChange={(e) => setExPublished(e.target.checked)}
                  />
                  <span>نشر فوري للطلاب + إرسال إشعار</span>
                </label>
              </div>
            </div>

            {/* Optional Unlock Rules (Prerequisite Video or Previous Exam) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 text-xs">
              <p className="font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                <span>شروط الفتح التلقائي (اختياري)</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold">مشاهدة حصة فيديو أولاً:</label>
                  <select
                    value={exRequireVideoId}
                    onChange={(e) => setExRequireVideoId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">بدون اشتراط فيديو</option>
                    {(ctx.videoLessons || []).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title} ({v.minWatchPercentToComplete || 70}%)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold">أو اجتياز امتحان سابق:</label>
                  <select
                    value={exRequireExamId}
                    onChange={(e) => setExRequireExamId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">بدون اشتراط امتحان</option>
                    {ctx.exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {(exRequireVideoId || exRequireExamId) && (
                <div className="grid grid-cols-2 gap-2.5">
                  {exRequireVideoId && (
                    <div>
                      <label className="block text-[10px] font-semibold mb-0.5">نسبة المشاهدة %</label>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        value={exMinVideoPct}
                        onChange={(e) => setExMinVideoPct(Number(e.target.value) || 70)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-mono"
                      />
                    </div>
                  )}
                  {exRequireExamId && (
                    <div>
                      <label className="block text-[10px] font-semibold mb-0.5">درجة النجاح %</label>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        value={exMinExamPct}
                        onChange={(e) => setExMinExamPct(Number(e.target.value) || 60)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-mono"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Strict Course/Department Isolation Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3.5 py-2 text-xs">
              <label className="inline-flex items-center gap-2 font-bold cursor-pointer text-[#0A192F] dark:text-[#D4AF37]">
                <input
                  type="checkbox"
                  checked={builderStrictCourseFilter}
                  onChange={(e) => setBuilderStrictCourseFilter(e.target.checked)}
                />
                <span>عزل صارم لمصادر وأسئلة المقرر والقسم المحددين فقط</span>
              </label>
              {builderFolderOptions.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <select
                    value={exSourceFolderFilter}
                    onChange={(e) => setExSourceFolderFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px]"
                  >
                    <option value="all">كل المجلدات الفرعية</option>
                    {builderFolderOptions.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Previously Uploaded Library Files Source Selection & Question Generation */}
            <div className="rounded-xl border border-[#C89B3C]/60 bg-amber-50/40 dark:bg-[#0A192F]/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4" />
                  <span>السحب من مكتبة المادة ({selectedSourceIds.length} / {accessibleBuilderSources.length} ملف محدد)</span>
                </p>
                {accessibleBuilderSources.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedSourceIds((prev) =>
                        prev.length === accessibleBuilderSources.length
                          ? []
                          : accessibleBuilderSources.map((x) => x.id)
                      )
                    }
                    className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                  >
                    {selectedSourceIds.length === accessibleBuilderSources.length
                      ? 'إلغاء تحديد الملفات'
                      : 'تحديد جميع ملفات المكتبة الظاهرة'}
                  </button>
                )}
              </div>

              {accessibleBuilderSources.length === 0 ? (
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {builderStrictCourseFilter && !exCourseId && !exDeptId
                    ? 'اختر التخصص / القسم أو المقرر أولاً لعرض الملفات والمصادر الخاصة به فقط دون عرض باقي المناهج.'
                    : exDeptId && builderFilteredCourses.length === 0
                    ? 'لا يوجد منهج أو خطة دراسية أو ملفات خاصة بهذا التخصص / القسم حالياً.'
                    : 'لا يوجد منهج أو ملفات معتمدة خاصة بهذا المقرر حالياً — يمكنك رفع ملف مباشرة أو لصق النص وبنك الأسئلة أدناه.'}
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-2.5">
                  {accessibleBuilderSources.map((src) => {
                    const hasContent = Boolean(
                      src.extractedText?.trim() ||
                        src.focusPoints?.length ||
                        src.summary?.trim() ||
                        src.fileDataUrl
                    );
                    return (
                      <label
                        key={src.id}
                        className="flex items-center justify-between gap-2 text-xs cursor-pointer py-0.5"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedSourceIds.includes(src.id)}
                            onChange={(e) =>
                              setSelectedSourceIds((prev) =>
                                e.target.checked
                                  ? [...prev, src.id]
                                  : prev.filter((id) => id !== src.id)
                              )
                            }
                          />
                          <span className="truncate font-semibold">{src.title}</span>
                        </span>
                        <span className="text-[10px] text-slate-500 shrink-0">
                          {src.courseName}
                          {src.folderSection ? ` · ${src.folderSection}` : ''} ·{' '}
                          {hasContent ? 'جاهز للتوليد' : 'نص غير متاح'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-bold">
                    <Upload className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>
                      {builderExtractingFile
                        ? 'جاري قراءة الملف...'
                        : builderDirectFileName
                        ? `مرفق مباشر: ${builderDirectFileName}`
                        : 'رفع ملف مباشر لبناء/استخراج الأسئلة (PDF / Word / نص / صورة)'}
                    </span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.csv,.rtf,.json,.html,.htm,image/*"
                      onChange={handleBuilderFileUpload}
                      className="hidden"
                    />
                  </label>
                  {builderDirectText.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setBuilderDirectText('');
                        setBuilderDirectFileName('');
                      }}
                      className="text-[10px] font-bold text-rose-600 hover:underline"
                    >
                      مسح النص المباشر
                    </button>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={builderDirectText}
                  onChange={(e) => setBuilderDirectText(e.target.value)}
                  placeholder="أو الصق هنا نص المذكرة أو أسئلة البابل شيت ومفتاح الإجابات مباشرة..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                <div>
                  <label className="block text-[10px] font-bold mb-1">عدد الأسئلة المولّدة (حتى 150)</label>
                  <div className="flex flex-wrap gap-1 items-center">
                    {[20, 40, 60, 100, 150].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setGenFromFilesCount(n)}
                        className={`px-1.5 py-1 rounded-md text-[10px] font-bold border tabular-nums ${
                          genFromFilesCount === n
                            ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={150}
                      value={genFromFilesCount}
                      onChange={(e) =>
                        setGenFromFilesCount(Math.min(150, Math.max(1, Number(e.target.value) || 20)))
                      }
                      className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono text-center"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold mb-1">نمط التوليد</label>
                  <select
                    value={genFromFilesStyle}
                    onChange={(e) =>
                      setGenFromFilesStyle(e.target.value as 'mcq4' | 'true_false' | 'mixed')
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  >
                    <option value="mcq4">اختيار من متعدد (4 خيارات)</option>
                    <option value="true_false">صح وخطأ فقط</option>
                    <option value="mixed">مزيج اختيار من متعدد وصح/خطأ</option>
                  </select>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold pb-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={genIncludeMistakes}
                    onChange={(e) => setGenIncludeMistakes(e.target.checked)}
                  />
                  <span>دمج أخطاء سابقة</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={
                    generatingFromFiles ||
                    builderExtractingFile ||
                    (selectedSourceIds.length === 0 && builderDirectText.trim().length < 25)
                  }
                  onClick={() => void handleGenerateFromSelectedSources('generate')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>
                    {generatingFromFiles
                      ? 'جاري تجهيز الأسئلة...'
                      : 'توليد أسئلة بابل شيت'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={
                    generatingFromFiles ||
                    builderExtractingFile ||
                    (selectedSourceIds.length === 0 && builderDirectText.trim().length < 25)
                  }
                  onClick={() => void handleGenerateFromSelectedSources('parse')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3.5 py-2 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37] disabled:opacity-50"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>استخراج الأسئلة الجاهزة ومفاتيح إجاباتها</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <div className="flex items-center justify-between gap-2 mb-1">
                <p className="text-xs font-bold">
                  اختر أسئلة الامتحان من البنك ({builderScopedBankQuestions.length} سؤال متاح):
                </p>
                {builderScopedBankQuestions.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedBankIds((prev) =>
                        prev.length === builderScopedBankQuestions.length
                          ? []
                          : builderScopedBankQuestions.map((x) => x.id)
                      )
                    }
                    className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                  >
                    {selectedBankIds.length === builderScopedBankQuestions.length
                      ? 'إلغاء التحديد'
                      : 'تحديد كل أسئلة المادة'}
                  </button>
                )}
              </div>
              {builderScopedBankQuestions.length === 0 ? (
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {builderStrictCourseFilter && !exCourseId && !exDeptId
                    ? 'اختر التخصص / القسم أو المقرر أولاً لعرض أسئلة البنك الخاصة به فقط دون خلط باقي المناهج.'
                    : exDeptId && builderFilteredCourses.length === 0
                    ? 'لا يوجد منهج أو خطة دراسية أو أسئلة خاصة بهذا التخصص / القسم حالياً.'
                    : 'لا توجد أسئلة مطابقة لهذا المقرر في بنك الأسئلة حالياً. ولّد أسئلة من الملفات أعلاه أو أضف سؤالاً لبنك الأسئلة.'}
                </p>
              ) : (
                builderScopedBankQuestions.map((q) => (
                  <label key={q.id} className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedBankIds.includes(q.id)}
                      onChange={(e) =>
                        setSelectedBankIds((prev) =>
                          e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id)
                        )
                      }
                    />
                    <span className="truncate">
                      [{QUESTION_TYPE_LABELS[q.questionType]}] {q.courseName} — {q.prompt}
                    </span>
                  </label>
                ))
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                نشر الامتحان
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Exam WhatsApp & Notification Dispatch Modal */}
      {alertExam && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setAlertExam(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-emerald-400/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-6 max-h-[92vh] flex flex-col"
          >
            <div className="flex items-center justify-between gap-3 px-6 py-4 bg-[#0A192F] text-white border-b border-emerald-500/30">
              <div className="flex items-center gap-2.5">
                <MessageCircle className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-base font-display font-bold">
                    إخطار الطلاب بالامتحان عبر الواتساب وإشعار المنصة
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {alertExam.title} · {alertExam.courseName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAlertExam(null)}
                className="p-2 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto text-xs">
              <div>
                <label className="block font-bold mb-1.5">نص التنبيه الجاهز (قابل للتعديل):</label>
                <textarea
                  rows={7}
                  value={alertCustomMsg}
                  onChange={(e) => setAlertCustomMsg(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs leading-relaxed"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sendingAlertNotif}
                  onClick={async () => {
                    setSendingAlertNotif(true);
                    try {
                      const notif = await sendScopedDiplomaNotification({
                        departmentId: alertExam.departmentId,
                        courseId: alertExam.courseId,
                        trackId: alertExam.trackId,
                        kind: 'exam_published',
                        title: `تنبيه امتحان: ${alertExam.title}`,
                        body: alertCustomMsg.slice(0, 600),
                        linkTab: 'exams',
                        linkEntityId: alertExam.id,
                      });
                      ctx.onPatchLocalState({ diplomaNotifications: [notif, ...ctx.notifications] });
                      ctx.notify('success', 'تم إرسال إشعار داخل المنصة لطلاب هذا النطاق.');
                    } finally {
                      setSendingAlertNotif(false);
                    }
                  }}
                  className="rounded-xl bg-[#0A192F] text-white px-4 py-2 font-bold disabled:opacity-50"
                >
                  {sendingAlertNotif ? 'جاري الإرسال...' : 'إرسال إشعار داخلي بالمنصة'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafely(alertCustomMsg);
                    ctx.notify(ok ? 'success' : 'info', ok ? 'تم نسخ نص الإخطار لمجموعات الواتساب.' : 'تعذر النسخ.');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 font-bold"
                >
                  <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>نسخ الرسالة</span>
                </button>
              </div>

              {/* Scoped Students Direct WhatsApp Buttons */}
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="font-bold text-slate-900 dark:text-white">
                  إرسال فردي سريع لطلاب القسم عبر واتساب:
                </p>
                {(() => {
                  const scopedMembers = ctx.members.filter((m) => {
                    if (m.active === false) return false;
                    if (alertExam.departmentId && m.departmentId && m.departmentId !== alertExam.departmentId) {
                      return false;
                    }
                    const phone =
                      m.phone ||
                      ctx.joinRequests.find((r) => r.uid === m.uid || r.issuedInviteCode === m.inviteId)?.phone;
                    return isValidWhatsAppPhone(phone);
                  });
                  if (scopedMembers.length === 0) {
                    return (
                      <p className="text-slate-500">
                        لا توجد أرقام واتساب مسجلة في هذا النطاق بعد — يمكنك نسخ الرسالة أعلاه وإرسالها لجروب التخصص.
                      </p>
                    );
                  }
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto">
                      {scopedMembers.map((m) => {
                        const phone =
                          m.phone ||
                          ctx.joinRequests.find((r) => r.uid === m.uid || r.issuedInviteCode === m.inviteId)
                            ?.phone ||
                          '';
                        return (
                          <div
                            key={m.uid}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <p className="font-bold truncate">{m.displayName}</p>
                              <p className="text-[10px] font-mono text-slate-500" dir="ltr">
                                {phone}
                              </p>
                            </div>
                            <a
                              href={buildWhatsAppUrl(phone, alertCustomMsg)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold shrink-0"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>واتساب</span>
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      <DiplomaPrintTemplates payload={printPayload} onClose={() => setPrintPayload(null)} />
      <DiplomaAdminAnalyticsModal
        exam={analyticsExam}
        attempts={ctx.departmentAttempts.length > 0 ? ctx.departmentAttempts : ctx.attempts}
        onClose={() => setAnalyticsExam(null)}
        onPrintCertificate={(att) => {
          const certCode = `CERT_${att.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}`;
          const issuedDate = att.createdAt.slice(0, 10);
          if (ctx.isOwner || ctx.memberRole !== 'member') {
            void saveVerifiedCertificate({
              certCode,
              studentName: att.ownerName || 'طالب الدبلومة',
              category: 'diploma',
              title: att.examTitle,
              departmentOrGrade: att.departmentName || 'الدبلومة التربوية',
              scoreSummary: `${att.correctCount} / ${att.totalQuestions} (${att.scorePct}%)`,
              issuedDate,
              issuedBy: ctx.currentUserName || 'إدارة الدبلومة التربوية',
              createdAt: new Date().toISOString(),
            }).catch(() => {});
          }
          setPrintPayload({
            kind: 'certificate',
            certCode,
            studentName: att.ownerName || 'طالب الدبلومة',
            departmentName: att.departmentName || 'الدبلومة التربوية',
            examTitle: att.examTitle,
            scorePct: att.scorePct,
            correctCount: att.correctCount,
            totalQuestions: att.totalQuestions,
            issuedDate,
          });
        }}
      />
      {/* Quick Edit Official Exam Modal */}
      {editingExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveEditedExam}
            className="w-full max-w-lg rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                تعديل الامتحان الرسمي: {editingExam.title}
              </h3>
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">عنوان الامتحان</label>
                <input
                  required
                  value={editExTitle}
                  onChange={(e) => setEditExTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المادة الدراسية</label>
                <select
                  value={editExCourseId}
                  onChange={(e) => setEditExCourseId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">عام</option>
                  {accessibleCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">المدة (دقيقة)</label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={editExDuration}
                  onChange={(e) => setEditExDuration(Number(e.target.value) || 20)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">نسبة النجاح %</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editExPassingPct}
                  onChange={(e) => setEditExPassingPct(Number(e.target.value) || 50)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">موعد الفتح (اختياري)</label>
                <input
                  type="datetime-local"
                  value={editExOpenAt}
                  onChange={(e) => setEditExOpenAt(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">موعد الإغلاق (اختياري)</label>
                <input
                  type="datetime-local"
                  value={editExCloseAt}
                  onChange={(e) => setEditExCloseAt(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs">
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editExIsPastPaper}
                  onChange={(e) => setEditExIsPastPaper(e.target.checked)}
                />
                <span>تصنيف كامتحان سنوات سابقة</span>
              </label>
              {editExIsPastPaper && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input
                    value={editExYear}
                    onChange={(e) => setEditExYear(e.target.value)}
                    placeholder="سنة الامتحان (مثال: 2025)"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    value={editExTerm}
                    onChange={(e) => setEditExTerm(e.target.value)}
                    placeholder="الدور / الفصل (مثال: الدور الأول)"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editExShuffleQuestions}
                  onChange={(e) => setEditExShuffleQuestions(e.target.checked)}
                />
                <span>خلط ترتيب الأسئلة تلقائياً</span>
              </label>
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editExPublished}
                  onChange={(e) => setEditExPublished(e.target.checked)}
                />
                <span>منشور ومتاح للطلاب</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">تعليمات الامتحان للطلاب (اختياري)</label>
              <textarea
                rows={3}
                value={editExInstructions}
                onChange={(e) => setEditExInstructions(e.target.value)}
                placeholder="مثال: اقرأ كل سؤال بعناية..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingExam(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingExamEdit}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                {savingExamEdit ? 'جاري الحفظ...' : 'حفظ تعديلات الامتحان'}
              </button>
            </div>
          </form>
        </div>
      )}

      <DiplomaBatchExamFactoryModal
        open={batchFactoryOpen}
        onClose={() => setBatchFactoryOpen(false)}
        ctx={ctx}
        accessibleCourses={accessibleCourses}
        canManageExams={canManageExams}
        canApproveContent={canApproveContent}
        defaultCourseId={exCourseId || selfCourseId || accessibleCourses[0]?.id}
      />

      <PublicDiplomaLinkManagerModal
        open={publicLinkManagerOpen}
        onClose={() => setPublicLinkManagerOpen(false)}
        ctx={ctx}
      />
    </div>
  );
};
