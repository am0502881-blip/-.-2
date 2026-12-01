import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Download,
  Eraser,
  FolderOpen,
  Highlighter,
  ImagePlus,
  Layers,
  Minus,
  Pen,
  PenTool,
  Plus,
  Printer,
  Radio,
  Redo2,
  Save,
  Share2,
  Square,
  Trash2,
  Type,
  Undo2,
  Volume2,
  X,
} from 'lucide-react';
import {
  ALL_GRADES,
  STAGES,
  SUBJECTS,
  SYSTEMS,
  type PlatformSettings,
  type SmartWhiteboard,
  type WhiteboardPage,
  type WhiteboardStroke,
  type WhiteboardTheme,
  type WhiteboardTool,
} from '../types';
import {
  compressImageFileToDataUrl,
  deleteSmartWhiteboardById,
  makeId,
  saveSmartWhiteboard,
  subscribeSmartWhiteboard,
} from '../services/platformService';
import { formatUserError } from '../lib/clipboard';
import { ConfirmModal } from './TeacherBrand';

type ActiveBoardTool = WhiteboardTool | 'laser';

const THEME_CONFIG: Record<
  WhiteboardTheme,
  { label: string; bg: string; defaultInk: string; lineColor?: string }
> = {
  white: { label: 'سبورة بيضاء', bg: '#FFFFFF', defaultInk: '#0F172A' },
  navy_chalk: { label: 'سبورة كحلية', bg: '#0A192F', defaultInk: '#F8FAFC' },
  green_chalk: { label: 'سبورة خضراء', bg: '#0F3D2E', defaultInk: '#FEFCE8' },
  grid: { label: 'شبكة مربعات', bg: '#FFFFFF', defaultInk: '#0F172A', lineColor: '#E2E8F0' },
  lined: { label: 'صفحة مسطرة', bg: '#FFFDF7', defaultInk: '#0F172A', lineColor: '#DBEAFE' },
};

const COLOR_SWATCHES = [
  '#0F172A',
  '#FFFFFF',
  '#DC2626',
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#FACC15',
];

function drawCanvasBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: WhiteboardTheme
) {
  const cfg = THEME_CONFIG[theme] || THEME_CONFIG.white;
  ctx.fillStyle = cfg.bg;
  ctx.fillRect(0, 0, width, height);

  if (theme === 'grid' && cfg.lineColor) {
    ctx.save();
    ctx.strokeStyle = cfg.lineColor;
    ctx.lineWidth = 1;
    const step = Math.max(24, Math.round(width / 32));
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  } else if (theme === 'lined' && cfg.lineColor) {
    ctx.save();
    ctx.strokeStyle = cfg.lineColor;
    ctx.lineWidth = 1;
    const step = Math.max(28, Math.round(height / 14));
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#FCA5A5';
    ctx.beginPath();
    ctx.moveTo(width - 48, 0);
    ctx.lineTo(width - 48, height);
    ctx.stroke();
    ctx.restore();
  }
}

function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: WhiteboardStroke,
  width: number,
  height: number,
  theme: WhiteboardTheme
) {
  ctx.save();
  const isEraser = stroke.tool === 'eraser';
  const strokeColor = isEraser ? THEME_CONFIG[theme].bg : stroke.color;
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = Math.max(1, (stroke.width / 1000) * width * (stroke.tool === 'highlighter' ? 2.8 : 1));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = stroke.tool === 'highlighter' ? 0.35 : stroke.opacity ?? 1;

  if (stroke.tool === 'text' && stroke.text) {
    const px = (stroke.x ?? 0.5) * width;
    const py = (stroke.y ?? 0.5) * height;
    const fs = Math.max(14, Math.round(((stroke.fontSize || 22) / 1000) * width));
    ctx.font = `700 ${fs}px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    const lines = stroke.text.split('\n');
    lines.forEach((ln, idx) => {
      ctx.fillText(ln, px, py + idx * (fs * 1.35));
    });
    ctx.restore();
    return;
  }

  if (stroke.tool === 'rect') {
    const rx = (stroke.x ?? 0) * width;
    const ry = (stroke.y ?? 0) * height;
    const rw = (stroke.w ?? 0) * width;
    const rh = (stroke.h ?? 0) * height;
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
    return;
  }

  if (stroke.tool === 'circle') {
    const cx = ((stroke.x ?? 0) + (stroke.w ?? 0) / 2) * width;
    const cy = ((stroke.y ?? 0) + (stroke.h ?? 0) / 2) * height;
    const rx = Math.abs(((stroke.w ?? 0) * width) / 2);
    const ry = Math.abs(((stroke.h ?? 0) * height) / 2);
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (stroke.tool === 'line' || stroke.tool === 'arrow') {
    const pts = stroke.points || [];
    if (pts.length >= 4) {
      const x1 = pts[0] * width;
      const y1 = pts[1] * height;
      const x2 = pts[2] * width;
      const y2 = pts[3] * height;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      if (stroke.tool === 'arrow') {
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = Math.max(10, ctx.lineWidth * 3.5);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
    return;
  }

  // Freehand: pen, highlighter, eraser
  const pts = stroke.points || [];
  if (pts.length >= 2) {
    ctx.beginPath();
    ctx.moveTo(pts[0] * width, pts[1] * height);
    if (pts.length === 2) {
      ctx.lineTo(pts[0] * width + 0.5, pts[1] * height + 0.5);
    } else {
      for (let i = 2; i < pts.length; i += 2) {
        ctx.lineTo(pts[i] * width, pts[i + 1] * height);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

export const LiveWhiteboardViewer: React.FC<{
  boardId: string;
  initialBoard?: SmartWhiteboard | null;
  onClose?: () => void;
}> = ({ boardId, initialBoard = null, onClose }) => {
  const [board, setBoard] = useState<SmartWhiteboard | null>(initialBoard);
  const [viewerPageIdx, setViewerPageIdx] = useState<number>(initialBoard?.currentPageIndex || 0);
  const [followLive, setFollowLive] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgCacheRef = useRef<Record<string, HTMLImageElement>>({});

  useEffect(() => {
    const unsub = subscribeSmartWhiteboard(boardId, (next) => {
      if (next) {
        setBoard(next);
        if (followLive || next.isLive) {
          setViewerPageIdx(next.currentPageIndex || 0);
        }
      }
    });
    return () => unsub();
  }, [boardId, followLive]);

  const activePage = useMemo(() => {
    if (!board || board.pages.length === 0) return null;
    const safeIdx = Math.min(board.pages.length - 1, Math.max(0, viewerPageIdx));
    return board.pages[safeIdx];
  }, [board, viewerPageIdx]);

  const drawScene = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !board || !activePage) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    drawCanvasBackdrop(ctx, canvas.width, canvas.height, board.boardTheme);

    const drawStrokesAndLaser = () => {
      for (const s of activePage.strokes || []) {
        renderStroke(ctx, s, canvas.width, canvas.height, board.boardTheme);
      }
      if (board.isLive && board.laserPoint?.active) {
        const lx = board.laserPoint.x * canvas.width;
        const ly = board.laserPoint.y * canvas.height;
        ctx.save();
        ctx.beginPath();
        ctx.arc(lx, ly, 12 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(lx, ly, 5 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = '#EF4444';
        ctx.fill();
        ctx.restore();
      }
    };

    if (activePage.backgroundImageDataUrl) {
      const cached = bgImgCacheRef.current[activePage.backgroundImageDataUrl];
      if (cached && cached.complete) {
        ctx.drawImage(cached, 0, 0, canvas.width, canvas.height);
        drawStrokesAndLaser();
      } else {
        const img = new Image();
        img.onload = () => {
          bgImgCacheRef.current[activePage.backgroundImageDataUrl!] = img;
          drawScene();
        };
        img.src = activePage.backgroundImageDataUrl;
      }
    } else {
      drawStrokesAndLaser();
    }
  }, [board, activePage]);

  useEffect(() => {
    drawScene();
  }, [drawScene]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => drawScene());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [drawScene]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !board) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${board.title}-slide-${viewerPageIdx + 1}.png`;
    a.click();
  };

  if (!board) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-8 text-center text-xs text-slate-500">
        جاري الاتصال بالسبورة الذكية...
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
            <PenTool className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-display font-bold truncate text-slate-900 dark:text-white">
                {board.title}
              </h3>
              {board.isLive && (
                <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 text-white px-2 py-0.5 text-[10px] font-bold animate-pulse">
                  <Radio className="w-3 h-3" />
                  <span>بث مباشر الآن</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              {board.subject} · الشريحة {viewerPageIdx + 1} من {board.pages.length}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {board.isLive && (
            <button
              type="button"
              onClick={() => setFollowLive((f) => !f)}
              className={`rounded-xl px-3 py-1.5 font-bold border ${
                followLive
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              {followLive ? 'متابعة الشريحة المباشرة ✓' : 'مزامنة مع المعلم'}
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold"
          >
            <Download className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>حفظ الشريحة صورة</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 dark:border-slate-700 p-1.5"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {activePage?.audioNoteUrl && (
        <div className="px-4 py-2 bg-amber-50/50 dark:bg-amber-950/20 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-amber-800 dark:text-amber-300">
            <Volume2 className="w-3.5 h-3.5" />
            <span>شرح صوتي للشريحة:</span>
          </span>
          <audio controls src={activePage.audioNoteUrl} className="h-8 flex-1" />
        </div>
      )}

      <div className="p-3 bg-slate-100 dark:bg-slate-950">
        <canvas
          ref={canvasRef}
          className="w-full aspect-video rounded-xl border border-slate-300 dark:border-slate-800 shadow-inner block"
        />
      </div>

      {board.pages.length > 1 && (
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
          <button
            type="button"
            disabled={viewerPageIdx <= 0}
            onClick={() => {
              setFollowLive(false);
              setViewerPageIdx((i) => Math.max(0, i - 1));
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 font-semibold disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" />
            <span>الشريحة السابقة</span>
          </button>
          <span className="font-bold tabular-nums">
            {activePage?.title || `شريحة ${viewerPageIdx + 1}`} ({viewerPageIdx + 1}/{board.pages.length})
          </span>
          <button
            type="button"
            disabled={viewerPageIdx >= board.pages.length - 1}
            onClick={() => {
              setFollowLive(false);
              setViewerPageIdx((i) => Math.min(board.pages.length - 1, i + 1));
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1 font-semibold disabled:opacity-40"
          >
            <span>الشريحة التالية</span>
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

interface SmartWhiteboardViewProps {
  whiteboards: SmartWhiteboard[];
  settings: PlatformSettings;
  userUid: string;
  userName: string;
  initialBoardId?: string | null;
  lockedDepartmentId?: string;
  readOnlyDemo?: boolean;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SmartWhiteboardView: React.FC<SmartWhiteboardViewProps> = ({
  whiteboards,
  settings,
  userUid,
  userName,
  initialBoardId,
  lockedDepartmentId,
  readOnlyDemo = false,
  onRefresh,
  notify,
}) => {
  const createInitialPage = (index = 1): WhiteboardPage => ({
    id: makeId('pg'),
    title: `شريحة ${index}`,
    strokes: [],
  });

  const [boardId, setBoardId] = useState<string>(() => makeId('wb'));
  const [title, setTitle] = useState('سبورة شرح جديدة');
  const [subject, setSubject] = useState(settings.subjects[0] || SUBJECTS[0]);
  const [grade, setGrade] = useState(ALL_GRADES[6] || ALL_GRADES[0]);
  const [stage, setStage] = useState<string>(STAGES[1] || 'المرحلة الإعدادية');
  const [system, setSystem] = useState<string>(SYSTEMS[0]);
  const [boardTheme, setBoardTheme] = useState<WhiteboardTheme>('navy_chalk');
  const [pages, setPages] = useState<WhiteboardPage[]>(() => [createInitialPage(1)]);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [sharedWithStudents, setSharedWithStudents] = useState(true);
  const [isLive, setIsLive] = useState(false);
  const [groupId, setGroupId] = useState('');
  const [lectureSessionLabel, setLectureSessionLabel] = useState('');
  const [archived, setArchived] = useState(false);
  const [showArchivedFilter, setShowArchivedFilter] = useState<'active' | 'archived'>('active');

  const [tool, setTool] = useState<ActiveBoardTool>('pen');
  const [color, setColor] = useState('#F8FAFC');
  const [strokeWidth, setStrokeWidth] = useState(4);
  const [redoStacks, setRedoStacks] = useState<Record<string, WhiteboardStroke[]>>({});
  const [laserPoint, setLaserPoint] = useState<{ x: number; y: number; active: boolean } | null>(null);

  const [textDraft, setTextDraft] = useState<{ x: number; y: number; value: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SmartWhiteboard | null>(null);
  const [audioNoteInput, setAudioNoteInput] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgCacheRef = useRef<Record<string, HTMLImageElement>>({});
  const activeStrokeRef = useRef<WhiteboardStroke | null>(null);
  const isDrawingRef = useRef(false);
  const lastLivePushRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadBoardIntoEditor = (b: SmartWhiteboard) => {
    setBoardId(b.id);
    setTitle(b.title);
    setSubject(b.subject);
    setGrade(b.grade || ALL_GRADES[0]);
    setStage(b.stage || STAGES[1] || 'المرحلة الإعدادية');
    setSystem(b.system || SYSTEMS[0]);
    setGroupId(b.groupId || '');
    setLectureSessionLabel(b.lectureSessionLabel || '');
    setArchived(Boolean(b.archived));
    setBoardTheme(b.boardTheme);
    setPages(b.pages.length > 0 ? b.pages : [createInitialPage(1)]);
    setCurrentPageIndex(Math.min(Math.max(0, b.currentPageIndex || 0), Math.max(0, b.pages.length - 1)));
    setSharedWithStudents(b.sharedWithStudents);
    setIsLive(b.isLive);
    setAudioNoteInput(b.pages[b.currentPageIndex || 0]?.audioNoteUrl || '');
    setRedoStacks({});
    setLibraryOpen(false);
  };

  useEffect(() => {
    if (!initialBoardId) return;
    const found = whiteboards.find((w) => w.id === initialBoardId);
    if (found) loadBoardIntoEditor(found);
  }, [initialBoardId]);

  const activePage = pages[currentPageIndex] || pages[0];

  useEffect(() => {
    setAudioNoteInput(activePage?.audioNoteUrl || '');
  }, [activePage?.id]);

  const drawScene = useCallback(
    (previewStroke?: WhiteboardStroke | null) => {
      const canvas = canvasRef.current;
      if (!canvas || !activePage) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      drawCanvasBackdrop(ctx, canvas.width, canvas.height, boardTheme);

      const renderAll = () => {
        for (const s of activePage.strokes) {
          renderStroke(ctx, s, canvas.width, canvas.height, boardTheme);
        }
        if (previewStroke) {
          renderStroke(ctx, previewStroke, canvas.width, canvas.height, boardTheme);
        }
        if (laserPoint?.active) {
          const lx = laserPoint.x * canvas.width;
          const ly = laserPoint.y * canvas.height;
          ctx.save();
          ctx.beginPath();
          ctx.arc(lx, ly, 12 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(lx, ly, 5 * dpr, 0, Math.PI * 2);
          ctx.fillStyle = '#EF4444';
          ctx.fill();
          ctx.restore();
        }
      };

      if (activePage.backgroundImageDataUrl) {
        const cached = bgImgCacheRef.current[activePage.backgroundImageDataUrl];
        if (cached && cached.complete) {
          ctx.drawImage(cached, 0, 0, canvas.width, canvas.height);
          renderAll();
        } else {
          const img = new Image();
          img.onload = () => {
            bgImgCacheRef.current[activePage.backgroundImageDataUrl!] = img;
            drawScene(previewStroke);
          };
          img.src = activePage.backgroundImageDataUrl;
        }
      } else {
        renderAll();
      }
    },
    [activePage, boardTheme, laserPoint]
  );

  useEffect(() => {
    drawScene(activeStrokeRef.current);
  }, [drawScene]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => drawScene(activeStrokeRef.current));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [drawScene]);

  const buildBoardPayload = useCallback(
    (overridePages?: WhiteboardPage[], overrideLive?: boolean, overridePageIdx?: number, overrideLaser?: { x: number; y: number; active: boolean } | null): SmartWhiteboard => {
      const now = new Date().toISOString();
      const existing = whiteboards.find((w) => w.id === boardId);
      const liveState = typeof overrideLive === 'boolean' ? overrideLive : isLive;
      return {
        id: boardId,
        title: title.trim() || 'سبورة شرح ذكية',
        subject: subject || SUBJECTS[0],
        stage,
        grade,
        system,
        groupId: groupId.trim() || undefined,
        lectureSessionLabel: lectureSessionLabel.trim() || undefined,
        archived,
        departmentId: lockedDepartmentId || existing?.departmentId,
        boardTheme,
        pages: overridePages || pages,
        currentPageIndex: typeof overridePageIdx === 'number' ? overridePageIdx : currentPageIndex,
        isLive: liveState,
        laserPoint: overrideLaser !== undefined ? overrideLaser : laserPoint,
        sharedWithStudents: liveState ? true : sharedWithStudents,
        createdByUid: existing?.createdByUid || userUid,
        createdByName: existing?.createdByName || userName,
        publishedAt: existing?.publishedAt || (sharedWithStudents || liveState ? now : undefined),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
    },
    [boardId, title, subject, stage, grade, system, groupId, lectureSessionLabel, archived, lockedDepartmentId, boardTheme, pages, currentPageIndex, isLive, laserPoint, sharedWithStudents, userUid, userName, whiteboards]
  );

  const syncBoardIfLive = useCallback(
    (nextPages: WhiteboardPage[], force = false, nextLaser?: { x: number; y: number; active: boolean } | null, nextPageIdx?: number) => {
      if (!isLive || readOnlyDemo) return;
      const nowMs = Date.now();
      if (!force && nowMs - lastLivePushRef.current < 380) return;
      lastLivePushRef.current = nowMs;
      const payload = buildBoardPayload(nextPages, true, nextPageIdx, nextLaser);
      void saveSmartWhiteboard(payload).catch(() => {});
    },
    [isLive, readOnlyDemo, buildBoardPayload]
  );

  const getNormalizedCoords = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0.5, y: 0.5 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const { x, y } = getNormalizedCoords(e);

    if (tool === 'text') {
      setTextDraft({ x, y, value: '' });
      return;
    }

    if (tool === 'laser') {
      isDrawingRef.current = true;
      const nextLaser = { x, y, active: true };
      setLaserPoint(nextLaser);
      syncBoardIfLive(pages, false, nextLaser);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const id = makeId('stk');

    if (tool === 'rect' || tool === 'circle') {
      activeStrokeRef.current = { id, tool, color, width: strokeWidth, x, y, w: 0, h: 0 };
    } else if (tool === 'line' || tool === 'arrow') {
      activeStrokeRef.current = { id, tool, color, width: strokeWidth, points: [x, y, x, y] };
    } else {
      activeStrokeRef.current = {
        id,
        tool,
        color,
        width: tool === 'eraser' ? strokeWidth * 3 : strokeWidth,
        points: [x, y],
      };
    }
    drawScene(activeStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const { x, y } = getNormalizedCoords(e);

    if (tool === 'laser') {
      const nextLaser = { x, y, active: true };
      setLaserPoint(nextLaser);
      syncBoardIfLive(pages, false, nextLaser);
      return;
    }

    const cur = activeStrokeRef.current;
    if (!cur) return;

    if (cur.tool === 'rect' || cur.tool === 'circle') {
      cur.w = x - (cur.x ?? 0);
      cur.h = y - (cur.y ?? 0);
    } else if (cur.tool === 'line' || cur.tool === 'arrow') {
      const pts = cur.points || [x, y, x, y];
      cur.points = [pts[0], pts[1], x, y];
    } else {
      const pts = cur.points || [];
      const lastX = pts[pts.length - 2] ?? x;
      const lastY = pts[pts.length - 1] ?? y;
      if (Math.hypot(x - lastX, y - lastY) > 0.0025) {
        pts.push(x, y);
        if (pts.length > 800) {
          // Thin older points slightly to keep Firestore document light
          cur.points = pts.filter((_, i) => i < 4 || i % 2 === 0 || i >= pts.length - 4);
        }
      }
    }
    drawScene(cur);
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if (tool === 'laser') {
      setLaserPoint(null);
      syncBoardIfLive(pages, true, null);
      return;
    }

    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (!finished || !activePage) return;

    const nextPages = pages.map((p, idx) =>
      idx === currentPageIndex ? { ...p, strokes: [...p.strokes, finished] } : p
    );
    setPages(nextPages);
    setRedoStacks((prev) => ({ ...prev, [activePage.id]: [] }));
    syncBoardIfLive(nextPages, true);
  };

  const handleCommitText = () => {
    if (!textDraft || !activePage) return;
    const val = textDraft.value.trim();
    if (val) {
      const stroke: WhiteboardStroke = {
        id: makeId('txt'),
        tool: 'text',
        color,
        width: strokeWidth,
        x: textDraft.x,
        y: textDraft.y,
        text: val,
        fontSize: Math.max(18, strokeWidth * 5),
      };
      const nextPages = pages.map((p, idx) =>
        idx === currentPageIndex ? { ...p, strokes: [...p.strokes, stroke] } : p
      );
      setPages(nextPages);
      syncBoardIfLive(nextPages, true);
    }
    setTextDraft(null);
  };

  const handleUndo = () => {
    if (!activePage || activePage.strokes.length === 0) return;
    const removed = activePage.strokes[activePage.strokes.length - 1];
    const nextPages = pages.map((p, idx) =>
      idx === currentPageIndex ? { ...p, strokes: p.strokes.slice(0, -1) } : p
    );
    setPages(nextPages);
    setRedoStacks((prev) => ({
      ...prev,
      [activePage.id]: [...(prev[activePage.id] || []), removed],
    }));
    syncBoardIfLive(nextPages, true);
  };

  const handleRedo = () => {
    if (!activePage) return;
    const stack = redoStacks[activePage.id] || [];
    if (stack.length === 0) return;
    const restored = stack[stack.length - 1];
    const nextPages = pages.map((p, idx) =>
      idx === currentPageIndex ? { ...p, strokes: [...p.strokes, restored] } : p
    );
    setPages(nextPages);
    setRedoStacks((prev) => ({
      ...prev,
      [activePage.id]: stack.slice(0, -1),
    }));
    syncBoardIfLive(nextPages, true);
  };

  const handleClearSlide = () => {
    if (!activePage) return;
    const nextPages = pages.map((p, idx) =>
      idx === currentPageIndex ? { ...p, strokes: [], backgroundImageDataUrl: undefined } : p
    );
    setPages(nextPages);
    syncBoardIfLive(nextPages, true);
  };

  const handleImportBackgroundImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePage) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1100, 620, 0.7);
      const nextPages = pages.map((p, idx) =>
        idx === currentPageIndex ? { ...p, backgroundImageDataUrl: dataUrl } : p
      );
      setPages(nextPages);
      syncBoardIfLive(nextPages, true);
      notify('success', 'تم إدراج الصورة/صفحة الدرس كخلفية للشريحة للكتابة عليها.');
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر إدراج الصورة على السبورة.'));
    }
  };

  const handleAddSlide = () => {
    if (pages.length >= 25) {
      notify('info', 'الحد الأقصى للسبورة الواحدة 25 شريحة.');
      return;
    }
    const nextPages = [...pages, createInitialPage(pages.length + 1)];
    const nextIdx = nextPages.length - 1;
    setPages(nextPages);
    setCurrentPageIndex(nextIdx);
    syncBoardIfLive(nextPages, true, null, nextIdx);
  };

  const handleDeleteSlide = (idx: number) => {
    if (pages.length <= 1) return;
    const nextPages = pages.filter((_, i) => i !== idx);
    const nextIdx = Math.min(currentPageIndex, nextPages.length - 1);
    setPages(nextPages);
    setCurrentPageIndex(nextIdx);
    syncBoardIfLive(nextPages, true, null, nextIdx);
  };

  const handleSaveBoard = async (forcePublish?: boolean) => {
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط دون حفظ.');
      return;
    }
    setSaving(true);
    try {
      const nextShared = typeof forcePublish === 'boolean' ? forcePublish : sharedWithStudents;
      if (typeof forcePublish === 'boolean') setSharedWithStudents(forcePublish);
      const payload = buildBoardPayload();
      payload.sharedWithStudents = payload.isLive ? true : nextShared;
      await saveSmartWhiteboard(payload);
      notify(
        'success',
        forcePublish ? 'تم حفظ السبورة ونشرها لبوابة الطلاب بنجاح!' : 'تم حفظ السبورة الذكية في السحابة بنجاح.'
      );
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ السبورة الذكية.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLiveBroadcast = async () => {
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — البث المباشر متاح في حساب المعلم الرسمي.');
      return;
    }
    const nextLive = !isLive;
    setIsLive(nextLive);
    if (nextLive) setSharedWithStudents(true);
    try {
      const payload = buildBoardPayload(pages, nextLive);
      await saveSmartWhiteboard(payload);
      notify(
        nextLive ? 'success' : 'info',
        nextLive
          ? 'تم تشغيل البث المباشر للسبورة! يرى طلابك كل خط تكتبه الآن لحظياً.'
          : 'تم إيقاف البث المباشر للسبورة مع الاحتفاظ بالشرائح محفوظة.'
      );
      await onRefresh();
    } catch (err) {
      setIsLive(!nextLive);
      notify('error', formatUserError(err, 'تعذر تغيير حالة البث المباشر.'));
    }
  };

  const handleDownloadSlidePng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${title.trim() || 'whiteboard'}-slide-${currentPageIndex + 1}.png`;
    a.click();
  };

  const handleResetNewBoard = () => {
    setBoardId(makeId('wb'));
    setTitle('سبورة شرح جديدة');
    setGroupId('');
    setLectureSessionLabel('');
    setArchived(false);
    setPages([createInitialPage(1)]);
    setCurrentPageIndex(0);
    setIsLive(false);
    setSharedWithStudents(true);
    setRedoStacks({});
  };

  const handleThemeChange = (nextTheme: WhiteboardTheme) => {
    setBoardTheme(nextTheme);
    setColor(THEME_CONFIG[nextTheme].defaultInk);
  };

  const handleToggleArchiveBoard = async (wb: SmartWhiteboard) => {
    if (readOnlyDemo) return;
    try {
      const nextArchived = !wb.archived;
      await saveSmartWhiteboard({
        ...wb,
        archived: nextArchived,
        isLive: nextArchived ? false : wb.isLive,
        updatedAt: new Date().toISOString(),
      });
      if (wb.id === boardId) setArchived(nextArchived);
      notify('success', nextArchived ? `تم أرشفة "${wb.title}".` : `تم استعادة "${wb.title}" من الأرشيف.`);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تحديث حالة أرشفة السبورة.'));
    }
  };

  const visibleSavedBoards = useMemo(
    () =>
      whiteboards.filter((w) => {
        if (lockedDepartmentId && w.departmentId !== lockedDepartmentId) return false;
        return showArchivedFilter === 'archived' ? Boolean(w.archived) : !w.archived;
      }),
    [whiteboards, lockedDepartmentId, showArchivedFilter]
  );

  return (
    <div className="space-y-4">
      {/* Top Studio Control Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <PenTool className="w-5 h-5 text-[#C89B3C] shrink-0" />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان السبورة / الدرس..."
              className="flex-1 min-w-[180px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-sm font-display font-bold"
            />
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold"
            >
              {(settings.subjects.length > 0 ? settings.subjects : SUBJECTS).map((sb) => (
                <option key={sb} value={sb}>
                  {sb}
                </option>
              ))}
            </select>
            <select
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold"
            >
              {ALL_GRADES.map((gr) => (
                <option key={gr} value={gr}>
                  {gr}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setLibraryOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-bold whitespace-nowrap hover:border-[#C89B3C]"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>السبورات المحفوظة ({visibleSavedBoards.length})</span>
            </button>

            <button
              type="button"
              onClick={handleResetNewBoard}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-semibold whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>جديدة</span>
            </button>

            <button
              type="button"
              onClick={() => void handleToggleLiveBroadcast()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 font-bold whitespace-nowrap transition-colors ${
                isLive
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{isLive ? 'إيقاف البث المباشر' : 'بث مباشر للطلاب'}</span>
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveBoard(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 font-bold whitespace-nowrap disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ ونشر للطلاب'}</span>
            </button>
          </div>
        </div>

        {/* Drawing Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'pen' as ActiveBoardTool, label: 'قلم', icon: Pen },
                { id: 'highlighter' as ActiveBoardTool, label: 'تظليل', icon: Highlighter },
                { id: 'eraser' as ActiveBoardTool, label: 'ممحاة', icon: Eraser },
                { id: 'line' as ActiveBoardTool, label: 'خط', icon: Minus },
                { id: 'arrow' as ActiveBoardTool, label: 'سهم', icon: ArrowUpRight },
                { id: 'rect' as ActiveBoardTool, label: 'مربع', icon: Square },
                { id: 'circle' as ActiveBoardTool, label: 'دائرة', icon: Circle },
                { id: 'text' as ActiveBoardTool, label: 'نص', icon: Type },
                { id: 'laser' as ActiveBoardTool, label: 'مؤشر ليزر', icon: Radio },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tool === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTool(t.id)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? t.id === 'laser'
                        ? 'bg-rose-600 text-white'
                        : 'bg-[#0A192F] text-[#D4AF37]'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Colors */}
            <div className="flex items-center gap-1">
              {COLOR_SWATCHES.map((sw) => (
                <button
                  key={sw}
                  type="button"
                  onClick={() => setColor(sw)}
                  className={`w-5 h-5 rounded-full border transition-transform ${
                    color === sw ? 'scale-125 ring-2 ring-[#C89B3C]' : 'border-slate-300 dark:border-slate-600'
                  }`}
                  style={{ backgroundColor: sw }}
                  title={sw}
                />
              ))}
            </div>

            {/* Stroke Width */}
            <div className="flex items-center gap-1.5 px-2">
              <span className="text-slate-500">السمك:</span>
              <input
                type="range"
                min={2}
                max={16}
                value={strokeWidth}
                onChange={(e) => setStrokeWidth(Number(e.target.value))}
                className="w-16 accent-[#C89B3C]"
              />
            </div>

            {/* Theme Selector */}
            <select
              value={boardTheme}
              onChange={(e) => handleThemeChange(e.target.value as WhiteboardTheme)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-semibold"
            >
              {(Object.keys(THEME_CONFIG) as WhiteboardTheme[]).map((tk) => (
                <option key={tk} value={tk}>
                  {THEME_CONFIG[tk].label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-semibold hover:border-[#C89B3C]"
              title="استيراد صورة أو صفحة كتاب للشرح فوقها"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>صورة خلفية</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleImportBackgroundImage(e)}
              className="hidden"
            />

            <button
              type="button"
              onClick={handleUndo}
              disabled={!activePage || activePage.strokes.length === 0}
              className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 disabled:opacity-40"
              title="تراجع"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!activePage || (redoStacks[activePage.id] || []).length === 0}
              className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 disabled:opacity-40"
              title="إعادة"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleClearSlide}
              className="rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-600 p-1.5"
              title="مسح الشريحة الحالية"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleDownloadSlidePng}
              className="rounded-lg border border-slate-300 dark:border-slate-700 p-1.5"
              title="تصدير الشريحة صورة PNG"
            >
              <Download className="w-3.5 h-3.5 text-[#C89B3C]" />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-bold inline-flex items-center gap-1"
              title="طباعة كل الشرائح A4"
            >
              <Printer className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>طباعة كل الشرائح A4</span>
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
          <input
            type="text"
            value={lectureSessionLabel}
            onChange={(e) => setLectureSessionLabel(e.target.value)}
            placeholder="عنوان المحاضرة / الحصة (مثال: حصة الأسبوع 3)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 min-w-[200px]"
          />
          <input
            type="text"
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            placeholder="كود/اسم المجموعة أو الشعبة (اختياري)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 min-w-[180px]"
          />
        </div>
      </div>

      {/* Saved Whiteboards Drawer */}
      {libraryOpen && (
        <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-4 space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <h3 className="text-sm font-display font-bold flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#C89B3C]" />
                <span>السبورات الذكية المحفوظة</span>
              </h3>
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setShowArchivedFilter('active')}
                  className={`px-2.5 py-1 rounded-md font-bold ${
                    showArchivedFilter === 'active'
                      ? 'bg-[#0A192F] text-[#D4AF37]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  النشطة
                </button>
                <button
                  type="button"
                  onClick={() => setShowArchivedFilter('archived')}
                  className={`px-2.5 py-1 rounded-md font-bold ${
                    showArchivedFilter === 'archived'
                      ? 'bg-[#0A192F] text-[#D4AF37]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  المؤرشفة
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLibraryOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {visibleSavedBoards.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {showArchivedFilter === 'archived'
                ? 'لا توجد سبورات مؤرشفة.'
                : 'لا توجد سبورات نشطة محفوظة بعد.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {visibleSavedBoards.map((wb) => (
                <div
                  key={wb.id}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                    wb.id === boardId
                      ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/10'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadBoardIntoEditor(wb)}
                    className="flex-1 text-right min-w-0"
                  >
                    <p className="font-bold truncate">{wb.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {wb.subject} · {wb.pages.length} شريحة {wb.isLive ? '· 🔴 مباشر' : ''}
                      {wb.lectureSessionLabel ? ` · ${wb.lectureSessionLabel}` : ''}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleArchiveBoard(wb)}
                    className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title={wb.archived ? 'استعادة من الأرشيف' : 'أرشفة السبورة'}
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(wb)}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    title="حذف السبورة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Interactive Drawing Canvas Surface */}
      <div className="relative rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-2 sm:p-3">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full aspect-video rounded-xl border border-slate-300 dark:border-slate-800 shadow-sm touch-none cursor-crosshair block"
        />

        {textDraft && (
          <div
            className="absolute z-20 bg-white dark:bg-[#0D1B30] border-2 border-[#C89B3C] rounded-xl p-2 shadow-lg space-y-1.5 w-64"
            style={{
              left: `${Math.min(72, Math.max(4, textDraft.x * 100))}%`,
              top: `${Math.min(72, Math.max(4, textDraft.y * 100))}%`,
            }}
          >
            <textarea
              autoFocus
              rows={2}
              value={textDraft.value}
              onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
              placeholder="اكتب النص على السبورة..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1 text-xs"
            />
            <div className="flex justify-end gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setTextDraft(null)}
                className="px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleCommitText}
                className="px-2.5 py-1 rounded-md bg-[#0A192F] text-[#D4AF37] font-bold"
              >
                إدراج
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Multi-Slide Bar & Slide Audio Attachment */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {pages.map((p, idx) => (
            <div key={p.id} className="inline-flex items-center shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCurrentPageIndex(idx);
                  syncBoardIfLive(pages, true, null, idx);
                }}
                className={`px-3 py-1.5 rounded-xl font-bold border whitespace-nowrap ${
                  idx === currentPageIndex
                    ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                    : 'border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]'
                }`}
              >
                شريحة {idx + 1} ({p.strokes.length})
              </button>
              {pages.length > 1 && idx === currentPageIndex && (
                <button
                  type="button"
                  onClick={() => handleDeleteSlide(idx)}
                  className="mr-1 text-rose-500 hover:text-rose-700"
                  title="حذف الشريحة"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={handleAddSlide}
            className="inline-flex items-center gap-1 rounded-xl border border-dashed border-[#C89B3C] text-[#C89B3C] px-3 py-1.5 font-bold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>شريحة جديدة</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-[#C89B3C]" />
            <input
              type="url"
              dir="ltr"
              value={audioNoteInput}
              onChange={(e) => {
                const val = e.target.value;
                setAudioNoteInput(val);
                setPages((prev) =>
                  prev.map((pg, idx) =>
                    idx === currentPageIndex ? { ...pg, audioNoteUrl: val.trim() || undefined } : pg
                  )
                );
              }}
              placeholder="رابط شرح صوتي للشريحة (اختياري)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-[11px] font-mono w-56"
            />
          </div>
          <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={sharedWithStudents}
              onChange={(e) => setSharedWithStudents(e.target.checked)}
            />
            <Share2 className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>مشاركة في بوابة الطلاب</span>
          </label>
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف السبورة الذكية"
        message={`هل تريد حذف "${deleteTarget?.title || ''}" نهائياً؟`}
        confirmLabel="حذف السبورة"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (readOnlyDemo) {
            setDeleteTarget(null);
            return;
          }
          try {
            await deleteSmartWhiteboardById(deleteTarget.id, deleteTarget.title);
            notify('success', 'تم حذف السبورة الذكية.');
            if (deleteTarget.id === boardId) handleResetNewBoard();
            setDeleteTarget(null);
            await onRefresh();
          } catch (err) {
            notify('error', formatUserError(err, 'تعذر حذف السبورة.'));
          }
        }}
      />

      {/* Hidden Printable Multi-Slide A4 View */}
      <div className="hidden print:block space-y-6 pt-4">
        <div className="border-b pb-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-xs text-slate-600">
            {subject} · {grade} {lectureSessionLabel ? `· ${lectureSessionLabel}` : ''} · {pages.length} شريحة
          </p>
        </div>
        {pages.map((pg, idx) => (
          <div key={pg.id} className="break-inside-avoid border rounded-xl p-3 space-y-1">
            <p className="text-xs font-bold">
              {pg.title || `شريحة ${idx + 1}`} ({pg.strokes.length} عنصر رسم)
            </p>
            <div className="text-[11px] text-slate-600 space-y-0.5">
              {pg.strokes
                .filter((s) => s.tool === 'text' && s.text)
                .map((s) => (
                  <p key={s.id}>• {s.text}</p>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
