import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  Film,
  Lock,
  MessageCircle,
  PenTool,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import {
  ALL_GRADES,
  GRADES_BY_STAGE,
  STAGES,
  SUBJECTS,
  SYSTEMS,
  type Exam,
  type Group,
  type LessonUnlockRule,
  type LibraryItem,
  type PlatformSettings,
  type SmartWhiteboard,
  type StageType,
  type Student,
  type VideoLesson,
  type VideoWatchProgress,
} from '../types';
import {
  deleteVideoLessonById,
  makeId,
  parseVideoUrl,
  saveVideoLesson,
  saveVideoWatchProgress,
} from '../services/platformService';
import { buildWhatsAppUrl, getTeacherSenderWhatsAppPhone } from '../lib/whatsapp';
import { formatUserError } from '../lib/clipboard';
import { ConfirmModal } from './TeacherBrand';

interface ProtectedVideoPlayerProps {
  lesson: VideoLesson;
  studentId: string;
  studentUid?: string;
  viewerName: string;
  viewerCode?: string;
  viewerPhone?: string;
  existingProgress?: VideoWatchProgress | null;
  linkedWhiteboard?: SmartWhiteboard | null;
  linkedLibraryItems?: LibraryItem[];
  linkedExams?: Exam[];
  readOnlyDemo?: boolean;
  onProgressUpdated?: (progress: VideoWatchProgress) => void;
  onOpenWhiteboard?: (boardId: string) => void;
  onOpenExam?: (examId: string) => void;
  onOpenLibraryItem?: (item: LibraryItem) => void;
  onClose?: () => void;
}

const WATERMARK_CORNERS = [
  'top-4 right-4',
  'top-4 left-4',
  'bottom-14 right-4',
  'bottom-14 left-4',
  'top-1/2 right-8 -translate-y-1/2',
];

export const ProtectedVideoPlayer: React.FC<ProtectedVideoPlayerProps> = ({
  lesson,
  studentId,
  studentUid,
  viewerName,
  viewerCode,
  viewerPhone,
  existingProgress,
  linkedWhiteboard,
  linkedLibraryItems = [],
  linkedExams = [],
  readOnlyDemo = false,
  onProgressUpdated,
  onOpenWhiteboard,
  onOpenExam,
  onOpenLibraryItem,
  onClose,
}) => {
  const parsed = useMemo(() => parseVideoUrl(lesson.videoUrl), [lesson.videoUrl]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [wmIndex, setWmIndex] = useState(0);
  const [nowStr, setNowStr] = useState(() => new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
  const [watchedSeconds, setWatchedSeconds] = useState<number>(existingProgress?.watchedSeconds || 0);
  const [durationSeconds, setDurationSeconds] = useState<number>(
    existingProgress?.durationSeconds || Math.max(60, (lesson.durationMinutes || 15) * 60)
  );
  const [percentWatched, setPercentWatched] = useState<number>(existingProgress?.percentWatched || 0);
  const [completed, setCompleted] = useState<boolean>(Boolean(existingProgress?.completed));
  const [savingProg, setSavingProg] = useState(false);
  const sessionWatchCountRef = useRef<number>((existingProgress?.watchCount || 0) + 1);
  const resumedOnceRef = useRef(false);

  const isPreview = studentId === 'teacher_preview';
  const priorWatchCount = existingProgress?.watchCount || 0;
  const rewatchBlocked =
    !isPreview &&
    ((lesson.allowRewatch === false && Boolean(existingProgress?.completed)) ||
      (typeof lesson.maxRewatches === 'number' &&
        lesson.maxRewatches > 0 &&
        priorWatchCount >= lesson.maxRewatches));

  const watchedRef = useRef(watchedSeconds);
  const durationRef = useRef(durationSeconds);
  const percentRef = useRef(percentWatched);
  const completedRef = useRef(completed);

  useEffect(() => {
    watchedRef.current = watchedSeconds;
    durationRef.current = durationSeconds;
    percentRef.current = percentWatched;
    completedRef.current = completed;
  }, [watchedSeconds, durationSeconds, percentWatched, completed]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setWmIndex((i) => (i + 1) % WATERMARK_CORNERS.length);
      setNowStr(new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
    }, 6000);
    return () => window.clearInterval(t);
  }, []);

  const persistProgress = async (wSec: number, dSec: number, pct: number, done: boolean, posSec?: number) => {
    if (readOnlyDemo || !studentId || isPreview) return;
    const clampedPct = Math.min(100, Math.max(percentRef.current, Math.round(pct)));
    const isDone = done || clampedPct >= (lesson.minWatchPercentToComplete || 70);
    const now = new Date().toISOString();
    const record: VideoWatchProgress = {
      id: `${lesson.id}__${studentId}`,
      videoId: lesson.id,
      studentId,
      uid: studentUid || undefined,
      viewerName,
      watchedSeconds: Math.round(wSec),
      lastPositionSec: typeof posSec === 'number' ? Math.round(posSec) : Math.round(wSec),
      watchCount: sessionWatchCountRef.current,
      durationSeconds: Math.max(1, Math.round(dSec)),
      percentWatched: clampedPct,
      completed: isDone,
      lastWatchedAt: now,
      updatedAt: now,
    };
    onProgressUpdated?.(record);
    try {
      await saveVideoWatchProgress(record);
    } catch {
      // handled silently on background tick
    }
  };

  // Timer tracking for iframe embeds (YouTube / Drive / Vimeo)
  useEffect(() => {
    if (parsed.provider === 'mp4' || rewatchBlocked) return;
    const estDuration = Math.max(60, (lesson.durationMinutes || 15) * 60);
    durationRef.current = estDuration;
    setDurationSeconds(estDuration);

    const tick = window.setInterval(() => {
      if (document.hidden) return;
      setWatchedSeconds((prev) => {
        const nextW = prev + 5;
        const pct = Math.min(100, Math.max(percentRef.current, Math.round((nextW / estDuration) * 100)));
        const done = completedRef.current || pct >= (lesson.minWatchPercentToComplete || 70);
        setPercentWatched(pct);
        if (done) setCompleted(true);
        if (nextW % 15 === 0 || (done && !completedRef.current)) {
          void persistProgress(nextW, estDuration, pct, done, nextW);
        }
        return nextW;
      });
    }, 5000);

    return () => {
      window.clearInterval(tick);
      void persistProgress(watchedRef.current, durationRef.current, percentRef.current, completedRef.current, watchedRef.current);
    };
  }, [lesson.id, parsed.provider, rewatchBlocked]);

  const handleManualCompleteConfirm = async () => {
    setSavingProg(true);
    try {
      const nextPct = Math.max(percentWatched, 100);
      setPercentWatched(nextPct);
      setCompleted(true);
      await persistProgress(Math.max(watchedSeconds, durationSeconds), durationSeconds, nextPct, true, watchedSeconds);
    } finally {
      setSavingProg(false);
    }
  };

  const handleMp4TimeUpdate = () => {
    const el = videoRef.current;
    if (!el || !el.duration || !Number.isFinite(el.duration)) return;
    const cur = el.currentTime;
    const dur = el.duration;
    const pct = Math.min(100, Math.round((cur / dur) * 100));
    setWatchedSeconds(cur);
    setDurationSeconds(dur);
    if (pct > percentWatched) {
      setPercentWatched(pct);
      if (pct >= (lesson.minWatchPercentToComplete || 70)) {
        setCompleted(true);
      }
      if (pct % 10 === 0 || pct >= 95) {
        void persistProgress(cur, dur, pct, pct >= (lesson.minWatchPercentToComplete || 70), cur);
      }
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden shadow-sm">
      {/* Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#0A192F] text-[#D4AF37] px-2 py-0.5 text-[11px] font-bold">
              <Video className="w-3 h-3" />
              <span>{lesson.subject}</span>
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              {lesson.grade} {lesson.lesson ? `· ${lesson.lesson}` : ''}
            </span>
            {completed && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[11px] font-bold">
                <CheckCircle2 className="w-3 h-3" />
                <span>تم الإنجاز ({percentWatched}%)</span>
              </span>
            )}
          </div>
          <h3 className="text-base font-display font-bold text-slate-900 dark:text-white mt-1 truncate">
            {lesson.title}
          </h3>
        </div>

        <div className="flex items-center gap-2">
          {!completed && (
            <button
              type="button"
              disabled={savingProg}
              onClick={() => void handleManualCompleteConfirm()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{savingProg ? 'جاري التسجيل...' : 'تأكيد إتمام المشاهدة'}</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="إغلاق المشغل"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Video Player Surface with Moving Anti-Leak Watermark */}
      {rewatchBlocked ? (
        <div className="p-8 text-center bg-slate-900 text-slate-200 space-y-2">
          <Lock className="w-8 h-8 text-[#D4AF37] mx-auto" />
          <p className="text-sm font-bold">وصلت للحد الأقصى المسموح لإعادة مشاهدة هذه الحصة</p>
          <p className="text-xs text-slate-400">
            تم احتساب إتمامك للحصة بالفعل ({priorWatchCount} مشاهدة). تواصل مع المعلم إذا احتجت لإعادة الفتح.
          </p>
        </div>
      ) : (
        <div
          className="relative w-full aspect-video bg-black select-none overflow-hidden"
          onContextMenu={(e) => e.preventDefault()}
        >
          {parsed.provider === 'mp4' ? (
            <video
              ref={videoRef}
              src={parsed.embedUrl}
              controls
              controlsList="nodownload"
              playsInline
              onLoadedMetadata={() => {
                const el = videoRef.current;
                if (
                  el &&
                  !resumedOnceRef.current &&
                  existingProgress?.lastPositionSec &&
                  existingProgress.lastPositionSec > 5 &&
                  existingProgress.lastPositionSec < el.duration - 5
                ) {
                  resumedOnceRef.current = true;
                  el.currentTime = existingProgress.lastPositionSec;
                }
              }}
              onTimeUpdate={handleMp4TimeUpdate}
              onEnded={() => {
                setPercentWatched(100);
                setCompleted(true);
                void persistProgress(durationSeconds, durationSeconds, 100, true, durationSeconds);
              }}
              className="w-full h-full object-contain"
            />
          ) : (
            <iframe
              src={parsed.embedUrl}
              title={lesson.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          )}

        {!rewatchBlocked && lesson.watermarkEnabled && (
          <div
            className={`pointer-events-none absolute z-20 transition-all duration-1000 ${WATERMARK_CORNERS[wmIndex]} bg-slate-950/60 backdrop-blur-[2px] border border-amber-400/40 rounded-lg px-2.5 py-1 text-[10px] sm:text-xs font-mono text-amber-200/90 shadow-sm`}
          >
            <div className="font-bold">{viewerName}</div>
            <div className="opacity-85 tabular-nums">
              {viewerCode ? `${viewerCode} · ` : ''}
              {viewerPhone ? `${viewerPhone} · ` : ''}
              {nowStr}
            </div>
          </div>
        )}
        </div>
      )}

      {/* Watch Progress Meter */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex-1 min-w-[200px] space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              نسبة إنجاز المشاهدة (المطلوب لفتح الاختبار المرتبط: {lesson.minWatchPercentToComplete}%)
            </span>
            <span className="font-bold tabular-nums text-[#0A192F] dark:text-[#D4AF37]">
              {percentWatched}%
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                completed ? 'bg-emerald-500' : 'bg-[#C89B3C]'
              }`}
              style={{ width: `${Math.min(100, percentWatched)}%` }}
            />
          </div>
        </div>
        {lesson.durationMinutes ? (
          <span className="inline-flex items-center gap-1 text-slate-500 font-semibold tabular-nums">
            <Clock className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>{lesson.durationMinutes} دقيقة</span>
          </span>
        ) : null}
      </div>

      {/* Audio Explanation Note if provided */}
      {lesson.audioNoteUrl && (
        <div className="px-4 py-2.5 bg-amber-50/50 dark:bg-amber-950/20 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
            <Volume2 className="w-4 h-4" />
            <span>ملخص صوتي سريع من المعلم:</span>
          </span>
          <audio controls src={lesson.audioNoteUrl} className="h-8 flex-1 min-w-[220px]" />
        </div>
      )}

      {/* Integrated Lesson Bundle (Whiteboard + PDFs + Exam) */}
      {(lesson.description || linkedWhiteboard || linkedLibraryItems.length > 0 || linkedExams.length > 0) && (
        <div className="p-4 space-y-3 bg-slate-50/50 dark:bg-slate-900/30 text-xs">
          {lesson.description && (
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{lesson.description}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {linkedWhiteboard && onOpenWhiteboard && (
              <button
                type="button"
                onClick={() => onOpenWhiteboard(linkedWhiteboard.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-3 py-2 font-bold whitespace-nowrap"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>سبورة الشرح: {linkedWhiteboard.title}</span>
              </button>
            )}
            {linkedLibraryItems.map((lib) => (
              <button
                key={lib.id}
                type="button"
                onClick={() => onOpenLibraryItem?.(lib)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3 py-2 font-semibold hover:border-[#C89B3C] whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>ملف: {lib.title}</span>
              </button>
            ))}
            {linkedExams.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => onOpenExam?.(ex.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-3 py-2 font-bold whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>ابدأ اختبار الحصة: {ex.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

interface VideoStudioViewProps {
  videoLessons: VideoLesson[];
  videoProgress: VideoWatchProgress[];
  whiteboards: SmartWhiteboard[];
  libraryItems: LibraryItem[];
  exams: Exam[];
  groups: Group[];
  students: Student[];
  settings: PlatformSettings;
  userUid: string;
  readOnlyDemo?: boolean;
  lockedDepartmentId?: string;
  onRefresh: () => Promise<void>;
  onOpenWhiteboard?: (boardId: string) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const VideoStudioView: React.FC<VideoStudioViewProps> = ({
  videoLessons,
  videoProgress,
  whiteboards,
  libraryItems,
  exams,
  groups,
  students,
  settings,
  userUid,
  readOnlyDemo = false,
  lockedDepartmentId,
  onRefresh,
  onOpenWhiteboard,
  notify,
}) => {
  const [search, setSearch] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterGrade, setFilterGrade] = useState('');
  const [filterUnit, setFilterUnit] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [durationMinutes, setDurationMinutes] = useState<number>(25);
  const [stage, setStage] = useState<string>(STAGES[1] || 'المرحلة الإعدادية');
  const [grade, setGrade] = useState<string>(GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
  const [system, setSystem] = useState<string>(SYSTEMS[0]);
  const [subject, setSubject] = useState<string>(settings.subjects[0] || SUBJECTS[0]);
  const [unit, setUnit] = useState('');
  const [lessonName, setLessonName] = useState('');
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [whiteboardId, setWhiteboardId] = useState('');
  const [attachmentLibraryIds, setAttachmentLibraryIds] = useState<string[]>([]);
  const [audioNoteUrl, setAudioNoteUrl] = useState('');
  const [watermarkEnabled, setWatermarkEnabled] = useState(true);
  const [requirePaidSubscription, setRequirePaidSubscription] = useState(false);
  const [allowRewatch, setAllowRewatch] = useState(true);
  const [maxRewatches, setMaxRewatches] = useState<number>(0);
  const [minWatchPercentToComplete, setMinWatchPercentToComplete] = useState(70);
  const [published, setPublished] = useState(true);

  // Conditional Unlock Rule
  const [reqVideoId, setReqVideoId] = useState('');
  const [reqVideoPct, setReqVideoPct] = useState(70);
  const [reqExamId, setReqExamId] = useState('');
  const [reqExamPct, setReqExamPct] = useState(60);

  const [saving, setSaving] = useState(false);
  const [previewLesson, setPreviewLesson] = useState<VideoLesson | null>(null);
  const [analyticsLesson, setAnalyticsLesson] = useState<VideoLesson | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VideoLesson | null>(null);

  const availableGrades = useMemo(
    () => GRADES_BY_STAGE[stage as StageType] || ALL_GRADES,
    [stage]
  );

  const parsedPreview = useMemo(() => parseVideoUrl(videoUrl), [videoUrl]);

  const availableUnits = useMemo(() => {
    const set = new Set<string>();
    videoLessons.forEach((v) => {
      if (v.unit?.trim()) set.add(v.unit.trim());
    });
    return Array.from(set);
  }, [videoLessons]);

  const filteredLessons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return videoLessons.filter((v) => {
      if (lockedDepartmentId && v.departmentId !== lockedDepartmentId) return false;
      if (filterSubject && v.subject !== filterSubject) return false;
      if (filterGrade && v.grade !== filterGrade) return false;
      if (filterUnit && (v.unit || '').trim() !== filterUnit) return false;
      if (q) {
        const hay = `${v.title} ${v.subject} ${v.grade} ${v.lesson || ''} ${v.unit || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [videoLessons, lockedDepartmentId, filterSubject, filterGrade, filterUnit, search]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setVideoUrl('');
    setDurationMinutes(25);
    setStage(STAGES[1] || 'المرحلة الإعدادية');
    setGrade(GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
    setSystem(SYSTEMS[0]);
    setSubject(settings.subjects[0] || SUBJECTS[0]);
    setUnit('');
    setLessonName('');
    setGroupIds([]);
    setWhiteboardId('');
    setAttachmentLibraryIds([]);
    setAudioNoteUrl('');
    setWatermarkEnabled(true);
    setRequirePaidSubscription(false);
    setAllowRewatch(true);
    setMaxRewatches(0);
    setMinWatchPercentToComplete(70);
    setPublished(true);
    setReqVideoId('');
    setReqVideoPct(70);
    setReqExamId('');
    setReqExamPct(60);
  };

  const openCreate = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (v: VideoLesson) => {
    setEditingId(v.id);
    setTitle(v.title);
    setDescription(v.description || '');
    setVideoUrl(v.videoUrl);
    setDurationMinutes(v.durationMinutes || 25);
    setStage(v.stage);
    setGrade(v.grade);
    setSystem(v.system);
    setSubject(v.subject);
    setUnit(v.unit || '');
    setLessonName(v.lesson || '');
    setGroupIds(v.groupIds || []);
    setWhiteboardId(v.whiteboardId || '');
    setAttachmentLibraryIds(v.attachmentLibraryIds || []);
    setAudioNoteUrl(v.audioNoteUrl || '');
    setWatermarkEnabled(v.watermarkEnabled !== false);
    setRequirePaidSubscription(Boolean(v.requirePaidSubscription));
    setAllowRewatch(v.allowRewatch !== false);
    setMaxRewatches(v.maxRewatches || 0);
    setMinWatchPercentToComplete(v.minWatchPercentToComplete || 70);
    setPublished(v.published);
    setReqVideoId(v.unlockRule?.requireVideoId || '');
    setReqVideoPct(v.unlockRule?.minVideoPercent ?? 70);
    setReqExamId(v.unlockRule?.requireExamId || '');
    setReqExamPct(v.unlockRule?.minExamPercent ?? 60);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط دون حفظ.');
      return;
    }
    if (!title.trim() || !videoUrl.trim()) {
      notify('error', 'يرجى إدخال عنوان الحصة ورابط الفيديو.');
      return;
    }
    setSaving(true);
    try {
      const parsed = parseVideoUrl(videoUrl);
      const now = new Date().toISOString();
      const existing = editingId ? videoLessons.find((v) => v.id === editingId) : null;
      const reqVideo = reqVideoId ? videoLessons.find((v) => v.id === reqVideoId) : undefined;
      const reqExam = reqExamId ? exams.find((ex) => ex.id === reqExamId) : undefined;

      const unlockRule: LessonUnlockRule | undefined =
        reqVideoId || reqExamId || requirePaidSubscription
          ? {
              ...(reqVideoId
                ? {
                    requireVideoId: reqVideoId,
                    requireVideoTitle: reqVideo?.title,
                    minVideoPercent: reqVideoPct,
                  }
                : {}),
              ...(reqExamId
                ? {
                    requireExamId: reqExamId,
                    requireExamTitle: reqExam?.title,
                    minExamPercent: reqExamPct,
                  }
                : {}),
              ...(requirePaidSubscription ? { requirePaidStatus: true } : {}),
            }
          : undefined;

      const payload: VideoLesson = {
        id: existing ? existing.id : makeId('vid'),
        title: title.trim().slice(0, 220),
        description: description.trim() ? description.trim().slice(0, 1500) : undefined,
        videoUrl: videoUrl.trim(),
        provider: parsed.provider,
        durationMinutes: Math.max(1, Number(durationMinutes) || 20),
        stage,
        grade,
        system,
        subject,
        unit: unit.trim() || undefined,
        lesson: lessonName.trim() || undefined,
        departmentId: lockedDepartmentId || existing?.departmentId,
        groupIds: groupIds.length > 0 ? groupIds : undefined,
        whiteboardId: whiteboardId || undefined,
        attachmentLibraryIds: attachmentLibraryIds.length > 0 ? attachmentLibraryIds : undefined,
        audioNoteUrl: audioNoteUrl.trim() || undefined,
        unlockRule,
        requirePaidSubscription,
        watermarkEnabled,
        allowRewatch,
        maxRewatches: maxRewatches > 0 ? maxRewatches : undefined,
        minWatchPercentToComplete: Math.min(100, Math.max(10, Number(minWatchPercentToComplete) || 70)),
        published,
        viewCount: existing?.viewCount || 0,
        createdByUid: existing?.createdByUid || userUid,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      await saveVideoLesson(payload);
      notify('success', existing ? 'تم تحديث حصة الفيديو بنجاح.' : 'تم إضافة حصة الفيديو المحمية بنجاح.');
      setFormOpen(false);
      resetForm();
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ حصة الفيديو.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (readOnlyDemo) {
      setDeleteTarget(null);
      return;
    }
    try {
      await deleteVideoLessonById(deleteTarget.id, deleteTarget.title);
      notify('success', 'تم حذف حصة الفيديو.');
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حذف الحصة.'));
    }
  };

  const analyticsRows = useMemo(() => {
    if (!analyticsLesson) return [];
    const progMap = new Map(
      videoProgress
        .filter((p) => p.videoId === analyticsLesson.id)
        .map((p) => [p.studentId, p])
    );
    return students
      .filter((s) => !s.isArchived)
      .filter((s) => {
        if (analyticsLesson.groupIds && analyticsLesson.groupIds.length > 0) {
          return analyticsLesson.groupIds.some((gid) => s.groupIds.includes(gid));
        }
        return s.grade === analyticsLesson.grade;
      })
      .map((s) => ({
        student: s,
        progress: progMap.get(s.id) || null,
      }))
      .sort((a, b) => (b.progress?.percentWatched || 0) - (a.progress?.percentWatched || 0));
  }, [analyticsLesson, videoProgress, students]);

  const completedTotal = videoProgress.filter((p) => p.completed).length;

  return (
    <div className="space-y-6">
      {/* Header & KPI Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <Film className="w-5 h-5 text-[#C89B3C]" />
            <span>استوديو حصص الفيديو المحمية ووحدة الحصة المتكاملة</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            أضف محاضرات YouTube أو Google Drive أو MP4 مع علامة مائية متحركة باسم الطالب وكوده، وتتبع نسبة المشاهدة، وربط السبورة الذكية والاختبارات المشروطة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-4 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2">
            <div>
              <span className="text-slate-500 block">الحصص</span>
              <strong className="text-sm font-display tabular-nums">{videoLessons.length}</strong>
            </div>
            <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
            <div>
              <span className="text-slate-500 block">إتمام المشاهدات</span>
              <strong className="text-sm font-display tabular-nums text-emerald-600">{completedTotal}</strong>
            </div>
          </div>

          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 text-xs font-bold whitespace-nowrap hover:bg-[#112747]"
          >
            <Plus className="w-4 h-4 text-[#D4AF37]" />
            <span>إضافة حصة فيديو محمية</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم الحصة أو الدرس أو المادة..."
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] pr-9 pl-3 py-2"
          />
        </div>
        <select
          value={filterSubject}
          onChange={(e) => setFilterSubject(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3 py-2 font-semibold"
        >
          <option value="">كل المواد</option>
          {settings.subjects.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>
        <select
          value={filterGrade}
          onChange={(e) => setFilterGrade(e.target.value)}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3 py-2 font-semibold"
        >
          <option value="">كل الصفوف</option>
          {ALL_GRADES.map((gr) => (
            <option key={gr} value={gr}>
              {gr}
            </option>
          ))}
        </select>
        {availableUnits.length > 0 && (
          <select
            value={filterUnit}
            onChange={(e) => setFilterUnit(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3 py-2 font-semibold"
          >
            <option value="">كل الوحدات والفصول</option>
            {availableUnits.map((un) => (
              <option key={un} value={un}>
                {un}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Live Preview Player */}
      {previewLesson && (
        <ProtectedVideoPlayer
          lesson={previewLesson}
          studentId="teacher_preview"
          viewerName={`${settings.teacherName} (معاينة المعلم)`}
          viewerCode="ADMIN"
          linkedWhiteboard={whiteboards.find((w) => w.id === previewLesson.whiteboardId) || null}
          linkedLibraryItems={libraryItems.filter((l) =>
            (previewLesson.attachmentLibraryIds || []).includes(l.id)
          )}
          linkedExams={exams.filter((ex) => ex.linkedVideoId === previewLesson.id)}
          readOnlyDemo={readOnlyDemo}
          onOpenWhiteboard={onOpenWhiteboard}
          onClose={() => setPreviewLesson(null)}
        />
      )}

      {/* Video Lessons Grid */}
      {filteredLessons.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] p-12 text-center space-y-3">
          <Film className="w-10 h-10 text-[#C89B3C] mx-auto" />
          <h3 className="text-base font-display font-bold">لا توجد حصص فيديو مضافة حتى الآن</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            أضف أول حصة فيديو تعليمية مع ربطها بالسبورة الذكية أو المذكرات وامتحان الحصة، وسيظهر للطلاب مشغل محمي بالعلامة المائية.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
          >
            <Plus className="w-4 h-4 text-[#D4AF37]" />
            <span>إنشاء أول حصة فيديو</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredLessons.map((v) => {
            const lessonProgs = videoProgress.filter((p) => p.videoId === v.id);
            const completedCount = lessonProgs.filter((p) => p.completed).length;
            const linkedBoard = whiteboards.find((w) => w.id === v.whiteboardId);
            const hasLockRule = Boolean(
              v.requirePaidSubscription ||
                v.unlockRule?.requirePaidStatus ||
                v.unlockRule?.requireVideoId ||
                v.unlockRule?.requireExamId
            );

            return (
              <div
                key={v.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-col justify-between gap-4 hover:border-[#C89B3C]/60 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span className="rounded-md bg-[#0A192F] text-[#D4AF37] px-2 py-0.5">
                        {v.subject}
                      </span>
                      <span className="rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 uppercase">
                        {v.provider}
                      </span>
                      {v.watermarkEnabled && (
                        <span
                          className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400"
                          title="محمي بعلامة مائية باسم الطالب"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                        </span>
                      )}
                      {hasLockRule && (
                        <span
                          className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400"
                          title="حصة مشروطة بمتطلب مسبق أو اشتراك"
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[11px] font-bold ${
                        v.published ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {v.published ? '● منشورة' : '● مسودة'}
                    </span>
                  </div>

                  <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white line-clamp-2">
                    {v.title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {v.grade} {v.unit ? `· ${v.unit}` : ''} {v.lesson ? `· ${v.lesson}` : ''}
                  </p>

                  {v.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {v.description}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>{v.durationMinutes || 20} د</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        أتمها {completedCount} / {lessonProgs.length} مشاهدة
                      </span>
                    </span>
                    {linkedBoard && (
                      <span className="inline-flex items-center gap-1 text-[#0A192F] dark:text-[#D4AF37] font-semibold">
                        <PenTool className="w-3 h-3" />
                        <span>مرتبطة بسبورة</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => setPreviewLesson(v)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#0A192F] text-white px-3 py-1.5 font-bold whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>تشغيل ومعاينة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnalyticsLesson(v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold whitespace-nowrap hover:border-[#C89B3C]"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>تقرير المشاهدات</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(v)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 p-1.5 hover:border-[#C89B3C]"
                    title="تعديل"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(v)}
                    className="rounded-xl border border-rose-200 dark:border-rose-900/50 text-rose-600 p-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    title="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-display font-bold flex items-center gap-2">
                <Film className="w-4 h-4 text-[#C89B3C]" />
                <span>{editingId ? 'تعديل حصة الفيديو' : 'إضافة حصة فيديو محمية جديدة'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">عنوان الحصة / المحاضرة *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: شرح درس المنادى كاملاً + حل تدريبات الكتاب"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">
                  رابط الفيديو (YouTube أو Google Drive أو Vimeo أو رابط MP4 مباشر) *
                </label>
                <input
                  type="url"
                  required
                  dir="ltr"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... أو https://drive.google.com/file/d/.../view"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
                {videoUrl && (
                  <p className="text-[11px] text-emerald-600 mt-1">
                    تم التعرف على المصدر تلقائياً: <strong className="uppercase">{parsedPreview.provider}</strong>
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold mb-1">المرحلة الدراسية</label>
                <select
                  value={stage}
                  onChange={(e) => {
                    const nextSt = e.target.value;
                    setStage(nextSt);
                    const nextGrades = GRADES_BY_STAGE[nextSt as StageType];
                    if (nextGrades?.length) setGrade(nextGrades[0]);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {(settings.stages.length > 0 ? settings.stages : STAGES).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">الصف الدراسي</label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {availableGrades.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">النظام التعليمي</label>
                <select
                  value={system}
                  onChange={(e) => setSystem(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {(settings.systems.length > 0 ? settings.systems : SYSTEMS).map((sy) => (
                    <option key={sy} value={sy}>
                      {sy}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">المادة الدراسية</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {(settings.subjects.length > 0 ? settings.subjects : SUBJECTS).map((sb) => (
                    <option key={sb} value={sb}>
                      {sb}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">الوحدة / الفصل (اختياري)</label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="مثال: الوحدة الأولى"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">المدة التقريبية (دقيقة)</label>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">ربط بسبورة ذكية محفوظة (اختياري)</label>
                <select
                  value={whiteboardId}
                  onChange={(e) => setWhiteboardId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  <option value="">بدون سبورة مرتبطة</option>
                  {whiteboards.map((wb) => (
                    <option key={wb.id} value={wb.id}>
                      {wb.title} ({wb.subject})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1">رابط تسجيل صوتي ملخص (اختياري)</label>
                <input
                  type="url"
                  dir="ltr"
                  value={audioNoteUrl}
                  onChange={(e) => setAudioNoteUrl(e.target.value)}
                  placeholder="https://... (MP3 / M4A لمراجعة سريعة)"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">وصف الحصة وأهم النقاط</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="أهداف الحصة والملفات المرتبطة بها..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
                />
              </div>

              {/* Group Targeting */}
              {groups.length > 0 && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">
                    تخصيص لمجموعات محددة (اتركه فارغاً لإتاحته لكل طلاب الصف)
                  </label>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-2 rounded-xl border border-slate-200 dark:border-slate-800">
                    {groups.map((g) => {
                      const active = groupIds.includes(g.id);
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() =>
                            setGroupIds((prev) =>
                              active ? prev.filter((id) => id !== g.id) : [...prev, g.id]
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg border font-semibold ${
                            active
                              ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {g.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Conditional Unlock Rules */}
              <div className="sm:col-span-2 rounded-xl border border-amber-300/60 dark:border-amber-800/60 bg-amber-50/30 dark:bg-amber-950/10 p-3 space-y-2.5">
                <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>شروط فتح الحصة (المسار التعليمي المشروط — اختياري)</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">يشترط مشاهدة حصة سابقة:</label>
                    <select
                      value={reqVideoId}
                      onChange={(e) => setReqVideoId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    >
                      <option value="">لا يوجد</option>
                      {videoLessons
                        .filter((v) => v.id !== editingId)
                        .map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.title}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">نسبة المشاهدة المطلوبة (%)</label>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={reqVideoPct}
                      onChange={(e) => setReqVideoPct(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">يشترط اجتياز امتحان مسبق:</label>
                    <select
                      value={reqExamId}
                      onChange={(e) => setReqExamId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    >
                      <option value="">لا يوجد</option>
                      {exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                          {ex.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1">الحد الأدنى للنجاح بالامتحان (%)</label>
                    <input
                      type="number"
                      min={10}
                      max={100}
                      value={reqExamPct}
                      onChange={(e) => setReqExamPct(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* Security & Publishing Checkboxes */}
              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={watermarkEnabled}
                    onChange={(e) => setWatermarkEnabled(e.target.checked)}
                  />
                  <span>تفعيل العلامة المائية المتحركة باسم الطالب وكوده</span>
                </label>
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requirePaidSubscription}
                    onChange={(e) => setRequirePaidSubscription(e.target.checked)}
                  />
                  <span>قصر المشاهدة على الطلاب المسددين للشهر الحالي</span>
                </label>
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                  />
                  <span>نشر الحصة في بوابة الطلاب فوراً</span>
                </label>
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowRewatch}
                    onChange={(e) => setAllowRewatch(e.target.checked)}
                  />
                  <span>السماح بإعادة مشاهدة الحصة بعد الإتمام</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">حد إعادة المشاهدة (0 = مفتوح):</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={maxRewatches}
                    onChange={(e) => setMaxRewatches(Math.max(0, Number(e.target.value) || 0))}
                    className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 tabular-nums"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">نسبة احتساب الإتمام:</span>
                  <input
                    type="number"
                    min={10}
                    max={100}
                    value={minWatchPercentToComplete}
                    onChange={(e) => setMinWatchPercentToComplete(Number(e.target.value))}
                    className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 tabular-nums"
                  />
                  <span>%</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold disabled:opacity-60"
              >
                {saving ? 'جاري الحفظ...' : editingId ? 'حفظ التعديلات' : 'نشر حصة الفيديو'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Watch Progress Analytics Modal */}
      {analyticsLesson && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-display font-bold">
                  تقرير مشاهدات الطلاب: {analyticsLesson.title}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  متابعة نسبة مشاهدة كل طالب وتنبيه المتأخرين عبر واتساب
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAnalyticsLesson(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto flex-1 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {analyticsRows.length === 0 ? (
                <p className="py-8 text-center text-slate-500">لا يوجد طلاب مطابقون لهذه المجموعة أو الصف.</p>
              ) : (
                analyticsRows.map(({ student, progress }) => {
                  const pct = progress?.percentWatched || 0;
                  const done = Boolean(progress?.completed);
                  const waPhone = student.parentPhone || student.studentPhone;
                  const reminderMsg = [
                    `السلام عليكم أ/ ${student.parentName || 'ولي الأمر'}`,
                    `تذكير من منصة الأستاذ ${settings.teacherName} بضرورة استكمال مشاهدة حصة الفيديو:`,
                    `«${analyticsLesson.title}» (${analyticsLesson.subject})`,
                    `نسبة المشاهدة الحالية للطالب/ة ${student.fullName}: ${pct}%.`,
                    `يرجى متابعة إتمام الحصة لضمان فتح الاختبار المخصص لها.`,
                    `رقم المعلم: ${getTeacherSenderWhatsAppPhone(settings)}`,
                  ].join('\n');
                  const waUrl = waPhone ? buildWhatsAppUrl(waPhone, reminderMsg) : '';

                  return (
                    <div key={student.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white">{student.fullName}</p>
                        <p className="text-[11px] text-slate-500">
                          {student.grade} · {progress ? `آخر مشاهدة: ${new Date(progress.lastWatchedAt).toLocaleDateString('ar-EG')}` : 'لم يبدأ المشاهدة بعد'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="w-28 space-y-1">
                          <div className="flex justify-between font-bold tabular-nums">
                            <span className={done ? 'text-emerald-600' : 'text-amber-600'}>
                              {done ? 'مكتمل' : 'جاري'}
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full ${done ? 'bg-emerald-500' : 'bg-[#C89B3C]'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        {!done && waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 font-semibold whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>تنبيه</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف حصة الفيديو"
        message={`هل تريد حذف حصة "${deleteTarget?.title || ''}" نهائياً؟`}
        confirmLabel="حذف الحصة"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
};
