import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Command,
  Compass,
  FileSpreadsheet,
  GraduationCap,
  Layers,
  MessageCircle,
  Moon,
  Palette,
  PenTool,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import type { Exam, Group, LibraryItem, Student } from '../types';
import type { NavSection } from './DashboardView';
import { SIDEBAR_ITEMS } from './MainSidebar';
import { buildWhatsAppUrl, isValidWhatsAppPhone } from '../lib/whatsapp';
import type { ThemeMode } from './TopBarHeader';

interface CommandItem {
  id: string;
  group: 'actions' | 'recent' | 'pages' | 'students' | 'groups' | 'exams' | 'library';
  title: string;
  subtitle: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string }>;
  whatsappUrl?: string;
  onSelect: () => void;
}

interface RecentCmdEntry {
  id: string;
  title: string;
  subtitle: string;
  target: NavSection;
  subAction?: string;
}

const RECENT_CMD_KEY = 'mr_aboo_cmd_recent_v1';

function loadRecentEntries(): RecentCmdEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_CMD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentCmdEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRecentEntry(entry: RecentCmdEntry): RecentCmdEntry[] {
  const prev = loadRecentEntries().filter((e) => e.id !== entry.id);
  const next = [entry, ...prev].slice(0, 5);
  try {
    localStorage.setItem(RECENT_CMD_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (section: NavSection, subAction?: string) => void;
  isSectionPermitted: (section: NavSection) => boolean;
  students: Student[];
  groups: Group[];
  exams: Exam[];
  libraryItems: LibraryItem[];
  onSelectLibraryItem?: (item: LibraryItem) => void;
  onOpenSmartAssistant?: () => void;
  onManualSync?: () => Promise<void>;
  isOnline: boolean;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  teacherName: string;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  onNavigate,
  isSectionPermitted,
  students,
  groups,
  exams,
  libraryItems,
  onSelectLibraryItem,
  onOpenSmartAssistant,
  onManualSync,
  isOnline,
  themeMode,
  onChangeThemeMode,
  teacherName,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentEntries, setRecentEntries] = useState<RecentCmdEntry[]>(() => loadRecentEntries());
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setRecentEntries(loadRecentEntries());
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const navigateAndRemember = (
    id: string,
    title: string,
    subtitle: string,
    target: NavSection,
    subAction?: string
  ) => {
    setRecentEntries(saveRecentEntry({ id, title, subtitle, target, subAction }));
    onNavigate(target, subAction);
    onClose();
  };

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const list: CommandItem[] = [];

    // 1. Instant Operational Actions
    const quickActions: Array<{
      id: string;
      title: string;
      subtitle: string;
      keywords: string;
      icon: React.ComponentType<{ className?: string }>;
      allowed: boolean;
      onSelect: () => void;
    }> = [
      {
        id: 'act_attendance',
        title: 'تسجيل حضور اليوم والحصص',
        subtitle: 'فتح دفتر الحضور والغياب السريع',
        keywords: 'حضور غياب حصة اليوم تسجيل',
        icon: CalendarCheck,
        allowed: isSectionPermitted('schedule_attendance'),
        onSelect: () =>
          navigateAndRemember(
            'act_attendance',
            'تسجيل حضور اليوم',
            'الحضور والجدول',
            'schedule_attendance',
            'attendance'
          ),
      },
      {
        id: 'act_exam_factory',
        title: 'إنشاء امتحان جديد بالذكاء أو من البنك',
        subtitle: 'مصنع الامتحانات التفاعلية والورقية',
        keywords: 'امتحان اختبار سؤال مصنع توليد',
        icon: FileSpreadsheet,
        allowed: isSectionPermitted('exams'),
        onSelect: () =>
          navigateAndRemember(
            'act_exam_factory',
            'مصنع الامتحانات',
            'إنشاء اختبار جديد',
            'exams',
            'factory'
          ),
      },
      {
        id: 'act_production',
        title: 'مركز إنتاج المذكرات والملخصات (15 منتجاً)',
        subtitle: 'تحويل المنهج إلى ملخصات وأوراق عمل وبنك مراجعة',
        keywords: 'مذكرة ملخص إنتاج محتوى مراجعة',
        icon: Layers,
        allowed: isSectionPermitted('production_center'),
        onSelect: () =>
          navigateAndRemember(
            'act_production',
            'مركز إنتاج المحتوى',
            'المذكرات والملخصات',
            'production_center'
          ),
      },
      {
        id: 'act_poster',
        title: 'استوديو الإنفوجرافيك متعدد الصفحات',
        subtitle: 'تحويل أي ملف أو درس لبوسترات تعليمية متناسقة',
        keywords: 'بوستر إنفوجرافيك تصميم ملخص بصري',
        icon: Palette,
        allowed: isSectionPermitted('poster_studio'),
        onSelect: () =>
          navigateAndRemember(
            'act_poster',
            'استوديو الإنفوجرافيك',
            'تصميم البوسترات',
            'poster_studio'
          ),
      },
      {
        id: 'act_whiteboard',
        title: 'فتح السبورة الذكية والبث المباشر',
        subtitle: 'شرح تفاعلي مباشر لطلاب المجموعات',
        keywords: 'سبورة شرح بث مباشر رسم',
        icon: PenTool,
        allowed: isSectionPermitted('smart_whiteboard'),
        onSelect: () =>
          navigateAndRemember(
            'act_whiteboard',
            'السبورة الذكية',
            'الشرح والبث المباشر',
            'smart_whiteboard'
          ),
      },
      {
        id: 'act_payments',
        title: 'التحصيل المالي والاشتراكات والمصروفات',
        subtitle: 'مراجعة المتبقي واعتماد التحويلات الإلكترونية',
        keywords: 'مدفوعات فلوس اشتراك تحصيل مصروفات فودافون كاش',
        icon: Wallet,
        allowed: isSectionPermitted('payments'),
        onSelect: () =>
          navigateAndRemember(
            'act_payments',
            'المدفوعات والمصروفات',
            'التحصيل المالي',
            'payments'
          ),
      },
      {
        id: 'act_assistant',
        title: 'فتح المساعد التشغيلي الذكي للمنصة',
        subtitle: 'تنفيذ أوامر فورية واستعلام عن بيانات الطلاب والحصص',
        keywords: 'مساعد ذكي ذكاء اصطناعي بحث جوجل أمر',
        icon: Sparkles,
        allowed: Boolean(onOpenSmartAssistant),
        onSelect: () => {
          onClose();
          onOpenSmartAssistant?.();
        },
      },
      {
        id: 'act_sync',
        title: 'مزامنة البيانات السحابية الآن',
        subtitle: isOnline ? 'رفع ومزامنة آخر التعديلات مع السحابة' : 'غير متصل حالياً — محفوظ محلياً',
        keywords: 'مزامنة حفظ سحابة تحديث',
        icon: RefreshCw,
        allowed: Boolean(onManualSync && isOnline),
        onSelect: () => {
          onClose();
          void onManualSync?.();
        },
      },
      {
        id: 'act_theme',
        title: themeMode === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي',
        subtitle: 'تغيير فوري لمظهر المنصة',
        keywords: 'مظهر ثيم ليلي نهاري ألوان dark light',
        icon: themeMode === 'dark' ? Sun : Moon,
        allowed: true,
        onSelect: () => {
          onChangeThemeMode(themeMode === 'dark' ? 'light' : 'dark');
          onClose();
        },
      },
    ];

    for (const act of quickActions) {
      if (!act.allowed) continue;
      if (
        !q ||
        act.title.toLowerCase().includes(q) ||
        act.subtitle.toLowerCase().includes(q) ||
        act.keywords.toLowerCase().includes(q)
      ) {
        list.push({
          id: act.id,
          group: 'actions',
          title: act.title,
          subtitle: act.subtitle,
          badge: 'إجراء سريع',
          icon: act.icon,
          onSelect: act.onSelect,
        });
      }
    }

    // 2. Recent Entries when query is empty
    if (!q && recentEntries.length > 0) {
      for (const rec of recentEntries) {
        if (!isSectionPermitted(rec.target)) continue;
        list.push({
          id: `rec_${rec.id}`,
          group: 'recent',
          title: rec.title,
          subtitle: rec.subtitle,
          badge: 'حديث',
          icon: Zap,
          onSelect: () =>
            navigateAndRemember(rec.id, rec.title, rec.subtitle, rec.target, rec.subAction),
        });
      }
    }

    // 3. Pages & Subsections (when searching)
    if (q) {
      for (const item of SIDEBAR_ITEMS) {
        if (isSectionPermitted(item.targetSection) && item.label.toLowerCase().includes(q)) {
          list.push({
            id: `page_${item.id}`,
            group: 'pages',
            title: item.label,
            subtitle: 'قسم رئيسي في المنصة',
            badge: 'قسم',
            icon: Compass,
            onSelect: () =>
              navigateAndRemember(
                `page_${item.id}`,
                item.label,
                'قسم رئيسي',
                item.targetSection,
                item.defaultSubAction
              ),
          });
        }
        for (const sub of item.subItems || []) {
          if (
            isSectionPermitted(sub.targetSection) &&
            (sub.label.toLowerCase().includes(q) || item.label.toLowerCase().includes(q))
          ) {
            list.push({
              id: `sub_${sub.id}`,
              group: 'pages',
              title: sub.label,
              subtitle: item.label,
              badge: 'فرعي',
              icon: Compass,
              onSelect: () =>
                navigateAndRemember(
                  `sub_${sub.id}`,
                  sub.label,
                  item.label,
                  sub.targetSection,
                  sub.subAction
                ),
            });
          }
        }
      }

      // 4. Students
      if (isSectionPermitted('students')) {
        students
          .filter((s) => !s.isArchived)
          .filter(
            (s) =>
              s.fullName.toLowerCase().includes(q) ||
              (s.parentPhone && s.parentPhone.includes(q)) ||
              (s.studentPhone && s.studentPhone.includes(q)) ||
              s.grade.toLowerCase().includes(q)
          )
          .slice(0, 6)
          .forEach((s) => {
            const phone = s.parentPhone || s.studentPhone || '';
            const waUrl = isValidWhatsAppPhone(phone)
              ? buildWhatsAppUrl(
                  phone,
                  `السلام عليكم ولي أمر الطالب/ة ${s.fullName} — فريق ${teacherName}.`
                )
              : undefined;
            list.push({
              id: `stu_${s.id}`,
              group: 'students',
              title: s.fullName,
              subtitle: `${s.grade}${phone ? ` · ${phone}` : ''}`,
              badge: 'طالب',
              icon: Users,
              whatsappUrl: waUrl || undefined,
              onSelect: () =>
                navigateAndRemember(
                  `stu_${s.id}`,
                  s.fullName,
                  s.grade,
                  'students',
                  'profiles'
                ),
            });
          });

        // 5. Groups
        groups
          .filter(
            (g) =>
              g.name.toLowerCase().includes(q) ||
              g.subject.toLowerCase().includes(q) ||
              g.grade.toLowerCase().includes(q)
          )
          .slice(0, 5)
          .forEach((g) => {
            list.push({
              id: `grp_${g.id}`,
              group: 'groups',
              title: g.name,
              subtitle: `${g.subject} · ${g.grade}`,
              badge: 'مجموعة',
              icon: GraduationCap,
              onSelect: () =>
                navigateAndRemember(
                  `grp_${g.id}`,
                  g.name,
                  `${g.subject} · ${g.grade}`,
                  'students',
                  'groups'
                ),
            });
          });
      }

      // 6. Exams
      if (isSectionPermitted('exams')) {
        exams
          .filter(
            (ex) =>
              ex.title.toLowerCase().includes(q) ||
              ex.subject.toLowerCase().includes(q) ||
              ex.grade.toLowerCase().includes(q)
          )
          .slice(0, 5)
          .forEach((ex) => {
            list.push({
              id: `ex_${ex.id}`,
              group: 'exams',
              title: ex.title,
              subtitle: `${ex.subject} · ${ex.totalMarks} درجة · ${ex.published ? 'منشور' : 'مسودة'}`,
              badge: 'امتحان',
              icon: FileSpreadsheet,
              onSelect: () =>
                navigateAndRemember(
                  `ex_${ex.id}`,
                  ex.title,
                  `${ex.subject} · ${ex.grade}`,
                  'exams',
                  'exams'
                ),
            });
          });
      }

      // 7. Library Lessons
      if (isSectionPermitted('library')) {
        libraryItems
          .filter(
            (item) =>
              item.title.toLowerCase().includes(q) ||
              (item.lesson && item.lesson.toLowerCase().includes(q)) ||
              (item.unit && item.unit.toLowerCase().includes(q)) ||
              item.subject.toLowerCase().includes(q)
          )
          .slice(0, 5)
          .forEach((item) => {
            list.push({
              id: `lib_${item.id}`,
              group: 'library',
              title: item.title,
              subtitle: `${item.contentType} · ${item.subject} · ${item.lesson || item.grade}`,
              badge: 'مكتبة',
              icon: BookOpen,
              onSelect: () => {
                onSelectLibraryItem?.(item);
                navigateAndRemember(
                  `lib_${item.id}`,
                  item.title,
                  `${item.subject} · ${item.grade}`,
                  'library'
                );
              },
            });
          });
      }
    }

    return list;
  }, [
    query,
    isSectionPermitted,
    recentEntries,
    students,
    groups,
    exams,
    libraryItems,
    isOnline,
    themeMode,
    teacherName,
    onOpenSmartAssistant,
    onManualSync,
    onChangeThemeMode,
    onSelectLibraryItem,
    onClose,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // Keep active row scrolled into view
  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-cmd-idx="${activeIndex}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length > 0) setActiveIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = items[activeIndex];
      if (target) target.onSelect();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const groupLabels: Record<CommandItem['group'], string> = {
    actions: 'الأوامر والإجراءات الفورية',
    recent: 'صفحات زرتها مؤخراً',
    pages: 'الأقسام والصفحات',
    students: 'الطلاب',
    groups: 'المجموعات',
    exams: 'الامتحانات',
    library: 'المكتبة والدروس',
  };

  const groupedOrder: CommandItem['group'][] = [
    'recent',
    'actions',
    'pages',
    'students',
    'groups',
    'exams',
    'library',
  ];

  let flatCounter = -1;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[12vh] bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4 no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="لوحة الأوامر السريعة"
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Search Input */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A192F]">
          <Search className="w-4 h-4 text-[#C89B3C] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="ابحث عن طالب، مجموعة، امتحان، درس، أو اكتب أمراً مثل: حضور، بوستر، مدفوعات..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="مسح النص"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 hover:border-[#C89B3C]"
          >
            Esc
          </button>
        </div>

        {/* Results List */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2.5 space-y-3">
          {items.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Command className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                لا توجد نتائج مطابقة لـ «{query}»
              </p>
              <p className="text-[11px] text-slate-400">
                جرّب اسم الطالب، رقم الهاتف، اسم المجموعة، أو كلمة مثل: امتحان، حضور، مكتبة
              </p>
            </div>
          ) : (
            groupedOrder.map((grp) => {
              const grpItems = items.filter((it) => it.group === grp);
              if (grpItems.length === 0) return null;
              return (
                <div key={grp} className="space-y-1">
                  <p className="px-2.5 py-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {groupLabels[grp]}
                  </p>
                  <div className="space-y-0.5">
                    {grpItems.map((it) => {
                      flatCounter += 1;
                      const currentIdx = flatCounter;
                      const isActive = currentIdx === activeIndex;
                      const Icon = it.icon;
                      return (
                        <div
                          key={it.id}
                          data-cmd-idx={currentIdx}
                          onMouseEnter={() => setActiveIndex(currentIdx)}
                          className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition-colors ${
                            isActive
                              ? 'bg-[#0A192F] text-white dark:bg-[#C89B3C]/20 dark:text-white'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={it.onSelect}
                            className="flex-1 flex items-center gap-3 text-right min-w-0"
                          >
                            <span
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                isActive
                                  ? 'bg-[#C89B3C] text-[#0A192F]'
                                  : 'bg-slate-100 dark:bg-slate-800 text-[#C89B3C]'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold truncate">{it.title}</p>
                              <p
                                className={`text-[11px] truncate ${
                                  isActive
                                    ? 'text-slate-300'
                                    : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {it.subtitle}
                              </p>
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            {it.whatsappUrl && (
                              <a
                                href={it.whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[10px] font-bold whitespace-nowrap"
                                title="تواصل فوري عبر واتساب"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>واتساب</span>
                              </a>
                            )}
                            <ArrowLeft
                              className={`w-3.5 h-3.5 ${
                                isActive ? 'text-[#D4AF37]' : 'text-slate-400'
                              }`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Keyboard Hints */}
        <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A192F] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-mono text-[10px]">
                ↑↓
              </kbd>
              <span>للتنقل</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-mono text-[10px]">
                Enter
              </kbd>
              <span>للفتح الفوري</span>
            </span>
          </div>
          <span className="font-mono tabular-nums text-[10px] text-[#C89B3C]">
            Ctrl + K للفتح من أي صفحة
          </span>
        </div>
      </div>
    </div>
  );
};
