import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Code2,
  Copy,
  DatabaseBackup,
  Download,
  FileArchive,
  FileCode2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Square,
  Terminal,
} from 'lucide-react';
import {
  downloadProjectSourceZip,
  fetchProjectSourceFile,
  fetchProjectSourceTree,
  type ProjectSourceFileMeta,
  type ProjectSourceFileResponse,
  type ProjectSourceTreeResponse,
  type SourceFileCategory,
} from '../services/platformService';
import { copyTextSafely, formatUserError } from '../lib/clipboard';
import { PlatformFullReportSection } from './PlatformFullReportSection';

interface SourceVaultViewProps {
  onOpenDataBackup?: () => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const CATEGORY_LABELS: Record<SourceFileCategory, string> = {
  frontend: 'الواجهات والمكونات',
  services: 'الخدمات والمنطق',
  backend: 'الخادم الخلفي',
  firebase: 'قواعد Firebase',
  config: 'الإعدادات والبناء',
  assets: 'الأصول والأيقونات',
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export const SourceVaultView: React.FC<SourceVaultViewProps> = ({
  onOpenDataBackup,
  notify,
}) => {
  const [tree, setTree] = useState<ProjectSourceTreeResponse | null>(null);
  const [treeLoading, setTreeLoading] = useState(true);
  const [treeError, setTreeError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SourceFileCategory>('all');
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);

  const [activeFilePath, setActiveFilePath] = useState<string>('');
  const [fileData, setFileData] = useState<ProjectSourceFileResponse | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const [zipDownloadingScope, setZipDownloadingScope] = useState<string | null>(null);

  const loadFile = useCallback(async (filePath: string) => {
    setActiveFilePath(filePath);
    setFileLoading(true);
    setFileError(null);
    try {
      const data = await fetchProjectSourceFile(filePath);
      setFileData(data);
    } catch (err) {
      setFileData(null);
      setFileError(formatUserError(err, 'تعذر قراءة محتوى الملف.'));
    } finally {
      setFileLoading(false);
    }
  }, []);

  const loadTree = useCallback(async () => {
    setTreeLoading(true);
    setTreeError(null);
    try {
      const data = await fetchProjectSourceTree();
      setTree(data);
      const preferred =
        data.files.find((f) => f.path === 'src/App.tsx') ||
        data.files.find((f) => f.path === 'server.ts') ||
        data.files.find((f) => !f.isBinary) ||
        data.files[0];
      if (preferred) {
        void loadFile(preferred.path);
      }
    } catch (err) {
      setTreeError(formatUserError(err, 'تعذر تحميل قائمة ملفات المنصة.'));
    } finally {
      setTreeLoading(false);
    }
  }, [loadFile]);

  useEffect(() => {
    void loadTree();
  }, [loadTree]);

  const filteredFiles = useMemo<ProjectSourceFileMeta[]>(() => {
    if (!tree) return [];
    const q = searchQuery.trim().toLowerCase();
    return tree.files.filter((f) => {
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        f.path.toLowerCase().includes(q) ||
        f.name.toLowerCase().includes(q) ||
        CATEGORY_LABELS[f.category].toLowerCase().includes(q)
      );
    });
  }, [tree, searchQuery, categoryFilter]);

  const handleDownloadZip = async (
    scope: 'all' | 'frontend' | 'backend' | 'code_only' | 'selected'
  ) => {
    if (scope === 'selected' && selectedPaths.length === 0) {
      notify('info', 'حدد ملفاً واحداً على الأقل من القائمة لتنزيل حزمة مخصصة.');
      return;
    }
    setZipDownloadingScope(scope);
    try {
      const { blob, fileName } = await downloadProjectSourceZip(
        scope,
        scope === 'selected' ? selectedPaths : undefined
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      notify(
        'success',
        scope === 'all'
          ? 'تم تجهيز وتنزيل حزمة الكود الكاملة للمنصة (ZIP) بنجاح!'
          : `تم تنزيل حزمة ZIP (${fileName}) بنجاح.`
      );
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تنزيل حزمة ZIP.'));
    } finally {
      setZipDownloadingScope(null);
    }
  };

  const handleCopyActiveFile = async () => {
    if (!fileData || fileData.isBinary || !fileData.content) return;
    const copied = await copyTextSafely(fileData.content);
    if (copied) {
      notify('success', `تم نسخ كود الملف (${fileData.path}) إلى الحافظة.`);
    } else {
      notify('info', 'تعذر النسخ التلقائي — يمكنك استخدام زر تنزيل الملف مباشرة.');
    }
  };

  const handleDownloadActiveFile = async () => {
    if (!activeFilePath) return;
    if (fileData && !fileData.isBinary) {
      const blob = new Blob([fileData.content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = activeFilePath.split('/').pop() || 'code.txt';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('success', `تم تنزيل الملف ${a.download}.`);
      return;
    }
    setZipDownloadingScope('single');
    try {
      const { blob, fileName } = await downloadProjectSourceZip('selected', [activeFilePath]);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('success', `تم تنزيل ${activeFilePath} داخل ملف مضغوط.`);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تنزيل الملف.'));
    } finally {
      setZipDownloadingScope(null);
    }
  };

  const toggleSelectPath = (filePath: string) => {
    setSelectedPaths((prev) =>
      prev.includes(filePath) ? prev.filter((p) => p !== filePath) : [...prev, filePath]
    );
  };

  const selectAllFiltered = () => {
    const filteredPaths = filteredFiles.map((f) => f.path);
    setSelectedPaths((prev) => Array.from(new Set([...prev, ...filteredPaths])));
  };

  const clearSelection = () => setSelectedPaths([]);

  const activeMeta = useMemo(
    () => tree?.files.find((f) => f.path === activeFilePath) || null,
    [tree, activeFilePath]
  );

  const codeLines = useMemo(() => {
    if (!fileData || fileData.isBinary) return [];
    return fileData.content.split('\n');
  }, [fileData]);

  return (
    <div className="space-y-6">
      {/* Primary Hero Export Bar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#C89B3C]">
              <FileArchive className="w-4 h-4 shrink-0" />
              <span>مركز الأكواد المصدرية والتصدير الكامل للمنصة</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white">
              تنزيل أكواد المنصة كاملة بصيغة ZIP
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              تصفّح جميع ملفات المنصة (الواجهات، محركات الذكاء الاصطناعي، الخادم الخلفي، قواعد
              Firebase، والأصول) وحمّل المشروع كاملاً في ملف واحد مضغوط جاهز للتشغيل على أي
              خادم أو جهاز.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={Boolean(zipDownloadingScope) || treeLoading || !tree}
              onClick={() => void handleDownloadZip('all')}
              data-testid="download-full-zip-btn"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] hover:opacity-95 px-5 py-3 text-sm font-bold transition-opacity disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {zipDownloadingScope === 'all'
                  ? 'جاري ضغط وتنزيل المشروع...'
                  : 'تحميل المشروع كاملاً (ZIP)'}
              </span>
            </button>

            <button
              type="button"
              disabled={treeLoading}
              onClick={() => void loadTree()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3.5 py-3 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${treeLoading ? 'animate-spin' : ''}`} />
              <span>تحديث القائمة</span>
            </button>

            <a
              href="#platform-full-report-section"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 px-3.5 py-3 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] whitespace-nowrap shrink-0"
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>التقرير الشامل (PDF)</span>
            </a>
          </div>
        </div>

        {/* Summary Metrics Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="space-y-1">
            <p className="text-slate-500 dark:text-slate-400">إجمالي الملفات الكامل</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {tree ? `${tree.totalFiles} ملف` : '—'}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-500 dark:text-slate-400">الحجم الكلي قبل الضغط</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {tree ? formatBytes(tree.totalBytes) : '—'}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-500 dark:text-slate-400">الواجهات والمكونات والخدمات</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {tree
                ? `${tree.countsByCategory.frontend + tree.countsByCategory.services} ملف`
                : '—'}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-500 dark:text-slate-400">الخادم وقواعد Firebase والأصول</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {tree
                ? `${
                    tree.countsByCategory.backend +
                    tree.countsByCategory.firebase +
                    tree.countsByCategory.assets +
                    tree.countsByCategory.config
                  } ملف`
                : '—'}
            </p>
          </div>
        </div>

        {/* Targeted Package Exports */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-500 dark:text-slate-400 font-semibold">
              تنزيلات مخصصة حسب الحاجة:
            </span>
            <button
              type="button"
              disabled={Boolean(zipDownloadingScope) || !tree}
              onClick={() => void handleDownloadZip('code_only')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Code2 className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>
                {zipDownloadingScope === 'code_only'
                  ? 'جاري الضغط...'
                  : 'الأكواد البرمجية فقط (بدون صور)'}
              </span>
            </button>
            <button
              type="button"
              disabled={Boolean(zipDownloadingScope) || !tree}
              onClick={() => void handleDownloadZip('frontend')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>
                {zipDownloadingScope === 'frontend' ? 'جاري الضغط...' : 'الواجهة الأمامية (src)'}
              </span>
            </button>
            <button
              type="button"
              disabled={Boolean(zipDownloadingScope) || !tree}
              onClick={() => void handleDownloadZip('backend')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 font-semibold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Server className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>
                {zipDownloadingScope === 'backend'
                  ? 'جاري الضغط...'
                  : 'الخادم وقواعد Firebase'}
              </span>
            </button>
            {selectedPaths.length > 0 && (
              <button
                type="button"
                disabled={Boolean(zipDownloadingScope)}
                onClick={() => void handleDownloadZip('selected')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C89B3C]/15 border border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] px-3 py-1.5 font-bold whitespace-nowrap shrink-0 tabular-nums"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {zipDownloadingScope === 'selected'
                    ? 'جاري الضغط...'
                    : `تنزيل المحدد (${selectedPaths.length})`}
                </span>
              </button>
            )}
          </div>

          {onOpenDataBackup && (
            <button
              type="button"
              onClick={onOpenDataBackup}
              className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-[#C89B3C] font-semibold whitespace-nowrap shrink-0"
            >
              <DatabaseBackup className="w-3.5 h-3.5" />
              <span>تصدير بيانات الطلاب السحابية (JSON)</span>
            </button>
          )}
        </div>
      </section>

      {/* Error State if tree failed */}
      {treeError && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#0D1B30] p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-red-600 dark:text-red-400">{treeError}</p>
          <button
            type="button"
            onClick={() => void loadTree()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}

      {/* Split Interactive Code Explorer */}
      {!treeError && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* File Explorer Column */}
          <section className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                  <FolderOpen className="w-4 h-4 text-[#C89B3C]" />
                  <span>مستكشف ملفات المنصة</span>
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredFiles.length} ملف
                </span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث باسم الملف أو المجلد (مثال: server.ts)..."
                  className="w-full h-9 pr-9 pl-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#C89B3C]"
                />
              </div>

              {/* Category Filter Segmented Control */}
              <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900/80 text-[11px]">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'frontend', label: 'الواجهات' },
                    { id: 'services', label: 'الخدمات' },
                    { id: 'backend', label: 'الخادم' },
                    { id: 'firebase', label: 'Firebase' },
                    { id: 'config', label: 'الإعدادات' },
                    { id: 'assets', label: 'الأصول' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                      categoryFilter === tab.id
                        ? 'bg-white dark:bg-[#0D1B30] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Multi-select actions */}
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={selectAllFiltered}
                    className="font-semibold hover:text-[#C89B3C]"
                  >
                    تحديد المعروض
                  </button>
                  {selectedPaths.length > 0 && (
                    <button
                      type="button"
                      onClick={clearSelection}
                      className="font-semibold hover:text-red-500"
                    >
                      إلغاء التحديد ({selectedPaths.length})
                    </button>
                  )}
                </div>
                {selectedPaths.length > 0 && (
                  <span className="font-bold text-[#C89B3C] tabular-nums">
                    محدد: {selectedPaths.length}
                  </span>
                )}
              </div>
            </div>

            {/* File List */}
            <div className="flex-1 max-h-[540px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
              {treeLoading ? (
                <div className="p-4 space-y-2.5">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-9 rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredFiles.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                  <p>لا توجد ملفات مطابقة للبحث الحالي.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('all');
                    }}
                    className="text-[#C89B3C] font-semibold hover:underline"
                  >
                    إظهار جميع الملفات
                  </button>
                </div>
              ) : (
                filteredFiles.map((file) => {
                  const isActive = activeFilePath === file.path;
                  const isChecked = selectedPaths.includes(file.path);
                  return (
                    <div
                      key={file.path}
                      className={`flex items-center gap-2 px-3 py-2 text-xs transition-colors ${
                        isActive
                          ? 'bg-[#C89B3C]/12 dark:bg-[#C89B3C]/15'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSelectPath(file.path)}
                        aria-label={`تحديد ${file.path}`}
                        className="p-1 text-slate-400 hover:text-[#C89B3C] shrink-0"
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-[#C89B3C]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void loadFile(file.path)}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 text-right"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {file.isBinary ? (
                            <ImageIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <FileText
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isActive ? 'text-[#C89B3C]' : 'text-slate-400'
                              }`}
                            />
                          )}
                          <span
                            dir="ltr"
                            title={file.path}
                            className={`truncate font-mono text-[11px] ${
                              isActive
                                ? 'font-bold text-slate-900 dark:text-[#D4AF37]'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {file.path}
                          </span>
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                          {formatBytes(file.sizeBytes)}
                        </span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Code Viewer Column */}
          <section className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] flex flex-col overflow-hidden">
            {/* Code Header */}
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p
                  dir="ltr"
                  className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate text-right"
                >
                  {activeFilePath || 'اختر ملفاً من القائمة لاستعراض الكود'}
                </p>
                {activeMeta && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{CATEGORY_LABELS[activeMeta.category]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(activeMeta.sizeBytes)}</span>
                    {fileData && !fileData.isBinary && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{fileData.lineCount} سطر</span>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {fileData && !fileData.isBinary && (
                  <button
                    type="button"
                    onClick={() => void handleCopyActiveFile()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>نسخ الكود</span>
                  </button>
                )}
                {activeFilePath && (
                  <button
                    type="button"
                    disabled={Boolean(zipDownloadingScope)}
                    onClick={() => void handleDownloadActiveFile()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>تنزيل هذا الملف</span>
                  </button>
                )}
              </div>
            </div>

            {/* Code Viewport */}
            <div className="flex-1 min-h-[420px] max-h-[540px] overflow-auto bg-[#0B1324] text-slate-100">
              {fileLoading ? (
                <div className="p-6 space-y-2">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-4 rounded bg-slate-800/80 animate-pulse"
                      style={{ width: `${55 + ((idx * 17) % 40)}%` }}
                    />
                  ))}
                </div>
              ) : fileError ? (
                <div className="p-8 text-center text-xs text-red-300 space-y-3">
                  <p>{fileError}</p>
                  {activeFilePath && (
                    <button
                      type="button"
                      onClick={() => void loadFile(activeFilePath)}
                      className="rounded-lg border border-slate-700 px-3 py-1.5 font-semibold text-white"
                    >
                      إعادة التحميل
                    </button>
                  )}
                </div>
              ) : !fileData ? (
                <div className="h-full flex items-center justify-center p-8 text-xs text-slate-400">
                  اختر أي ملف من شجرة الملفات لعرض محتواه الكامل ونسخه أو تنزيله.
                </div>
              ) : fileData.isBinary ? (
                <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
                  {fileData.previewDataUrl ? (
                    <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-4">
                      <img
                        src={fileData.previewDataUrl}
                        alt={activeFilePath}
                        className="max-h-56 max-w-full object-contain rounded-lg mx-auto"
                      />
                    </div>
                  ) : (
                    <ImageIcon className="w-10 h-10 text-[#D4AF37]" />
                  )}
                  <p className="text-sm font-bold text-white">ملف وسائط / أيقونة ({activeMeta?.ext})</p>
                  <p className="text-xs text-slate-300 max-w-md leading-relaxed">
                    هذا الملف مرفق بالكامل داخل حزمة ZIP للمشروع، ويمكنك تنزيله مباشرة بالضغط على زر
                    «تنزيل هذا الملف».
                  </p>
                </div>
              ) : (
                <div dir="ltr" className="p-4 font-mono text-xs leading-relaxed">
                  <table className="w-full border-collapse">
                    <tbody>
                      {codeLines.map((line, idx) => (
                        <tr key={idx} className="hover:bg-white/5">
                          <td className="select-none pr-4 text-right text-slate-500 tabular-nums align-top w-12">
                            {idx + 1}
                          </td>
                          <td className="whitespace-pre text-slate-100">{line || ' '}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Deployment & Reuse Guide */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <Terminal className="w-4 h-4 text-[#C89B3C]" />
            <span>كيف تستفيد من حزمة ZIP وتشغّل المنصة في أي مكان آخر؟</span>
          </h3>
          <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>الملف مضغوط ونظيف بدون مفاتيحك السرية الخاصة (يُرفق .env.example ودليل التشغيل)</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">01. فك الضغط وتثبيت الحزم</p>
            <p>
              بعد تنزيل ملف <span className="font-mono">ZIP</span> وفك ضغطه، افتح المجلد في الطرفية وشغّل{' '}
              <span dir="ltr" className="font-mono text-slate-900 dark:text-white">npm install</span>{' '}
              لتثبيت كافة الاعتماديات.
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">02. إضافة مفتاح الذكاء الاصطناعي</p>
            <p>
              انسخ <span className="font-mono">.env.example</span> إلى{' '}
              <span className="font-mono">.env</span> وضع مفتاح{' '}
              <span className="font-mono">GEMINI_API_KEY</span> الخاص بك لتفعيل توليد الامتحانات وOCR.
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">03. التشغيل والبناء الفوري</p>
            <p>
              شغّل محلياً عبر{' '}
              <span dir="ltr" className="font-mono text-slate-900 dark:text-white">npm run dev</span>{' '}
              أو للإنتاج عبر{' '}
              <span dir="ltr" className="font-mono text-slate-900 dark:text-white">npm run build && npm start</span>.
            </p>
          </div>
          <div className="space-y-1">
            <p className="font-bold text-slate-900 dark:text-white">04. قاعدة البيانات والأصول</p>
            <p>
              كل إعدادات Firebase وقواعد <span className="font-mono">firestore.rules</span> والأيقونات
              وأدوات Word وPDF مدمجة بالكامل داخل الحزمة مع ملف{' '}
              <span className="font-mono">PLATFORM_MODULES_MANIFEST.json</span> دون أي ملفات ناقصة.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
            الإضافات والأنظمة المدمجة بالكامل داخل حزمة الكود (جاهزة للعمل فور فك الضغط):
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs text-slate-600 dark:text-slate-300">
            <p>• إدارة الطلاب والمجموعات + QR للحضور + المصروفات</p>
            <p>• المكتبة الذكية + تصنيف الدروس بالذكاء الاصطناعي وOCR</p>
            <p>• مصنع الامتحانات + التشفير + المؤقت + التصدير لـ Word</p>
            <p>• أكاديمية الدبلومة التربوية + الأقسام المتعددة + البابل شيت</p>
            <p>• ساحة التحدي المباشر (WebSocket) + الأنشطة التفاعلية</p>
            <p>• روابط الدعوة الدائمة في Firestore + العمل أوفلاين (IDB/PWA)</p>
          </div>
        </div>
      </section>

      {/* Comprehensive Printable PDF & Word Platform Report */}
      <PlatformFullReportSection
        totalFiles={tree?.totalFiles}
        totalBytes={tree?.totalBytes}
        notify={notify}
      />
    </div>
  );
};
