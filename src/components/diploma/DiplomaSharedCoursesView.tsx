import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Edit3,
  Eye,
  EyeOff,
  FolderOpen,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { DiplomaCourse, DiplomaCourseType } from '../../types';
import {
  deleteDiplomaCourseById,
  logDiplomaActivity,
  makeId,
  reorderDiplomaCoursesBatch,
  saveDiplomaCourse,
} from '../../services/platformService';
import { canAccessCourse, hasDiplomaPerm, type DiplomaSharedContext } from './diplomaTypes';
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

interface DiplomaSharedCoursesViewProps {
  ctx: DiplomaSharedContext;
}

const COURSE_TYPE_LABELS: Record<DiplomaCourseType, string> = {
  shared_core: 'مقرر تربوي مشترك أساسي',
  theoretical: 'مقرر نظري تربوي',
  practical: 'مقرر تطبيقي / عملي',
  methodology: 'طرق تدريس وتخطيط',
  specialization_core: 'مقرر تخصصي',
};

export const DiplomaSharedCoursesView: React.FC<DiplomaSharedCoursesViewProps> = ({ ctx }) => {
  const [filterMode, setFilterMode] = useState<'shared' | 'all' | 'spec'>('shared');
  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<DiplomaCourse | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('📚');
  const [imageUrl, setImageUrl] = useState('');
  const [courseType, setCourseType] = useState<DiplomaCourseType>('shared_core');
  const [isShared, setIsShared] = useState(true);
  const [trackIds, setTrackIds] = useState<string[]>([]);
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [cohortIds, setCohortIds] = useState<string[]>([]);
  const [adminUid, setAdminUid] = useState('');
  const [published, setPublished] = useState(true);
  const [saving, setSaving] = useState(false);

  const canManageCourses = ctx.isOwner || hasDiplomaPerm(ctx, 'curriculum_manage');

  const displayedCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return ctx.courses
      .filter((c) => {
        if (c.archived && !canManageCourses) return false;
        if (!canManageCourses && !canAccessCourse(ctx, c)) return false;
        if (filterMode === 'shared' && !c.isShared) return false;
        if (filterMode === 'spec' && c.isShared) return false;
        if (q && !c.name.toLowerCase().includes(q) && !(c.description || '').toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [ctx, filterMode, searchTerm, canManageCourses]);

  const openNewCourse = () => {
    setEditingCourse(null);
    setName('');
    setDescription('');
    setIcon('📚');
    setImageUrl('');
    setCourseType('shared_core');
    setIsShared(true);
    setTrackIds(ctx.tracks.map((t) => t.id));
    setDepartmentIds([]);
    setCohortIds([]);
    setAdminUid('');
    setPublished(true);
    setModalOpen(true);
  };

  const openEditCourse = (c: DiplomaCourse) => {
    setEditingCourse(c);
    setName(c.name);
    setDescription(c.description || '');
    setIcon(c.icon || '📚');
    setImageUrl(c.imageUrl || '');
    setCourseType(c.courseType);
    setIsShared(c.isShared);
    setTrackIds(c.trackIds || []);
    setDepartmentIds(c.departmentIds || []);
    setCohortIds(c.cohortIds || []);
    setAdminUid(c.adminUid || '');
    setPublished(c.published);
    setModalOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const matchedAdmin = ctx.members.find((m) => m.uid === adminUid);
      const courseObj: DiplomaCourse = {
        id: editingCourse?.id || makeId('dcrs'),
        name: name.trim(),
        description: description.trim() || undefined,
        icon: icon.trim() || '📚',
        imageUrl: imageUrl.trim() || undefined,
        courseType,
        isShared,
        trackIds,
        departmentIds,
        cohortIds,
        adminUid: adminUid || undefined,
        adminName: matchedAdmin?.displayName || undefined,
        sortOrder: editingCourse?.sortOrder ?? ctx.courses.length + 1,
        published,
        archived: editingCourse?.archived ?? false,
        createdByUid: editingCourse?.createdByUid || ctx.currentUserUid,
        createdAt: editingCourse?.createdAt || now,
        updatedAt: now,
      };
      await saveDiplomaCourse(courseObj);
      const nextList = editingCourse
        ? ctx.courses.map((x) => (x.id === courseObj.id ? courseObj : x))
        : [...ctx.courses, courseObj];
      ctx.onPatchLocalState({ diplomaCourses: nextList });
      void logDiplomaActivity({
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: editingCourse ? 'تعديل مقرر' : 'إنشاء مقرر جديد',
        targetType: 'course',
        targetId: courseObj.id,
        targetTitle: courseObj.name,
        beforeSummary: editingCourse?.name,
        afterSummary: `${courseObj.name} (${courseObj.isShared ? 'مشترك' : 'تخصصي'})`,
      });
      setModalOpen(false);
      ctx.notify('success', `تم حفظ المقرر "${courseObj.name}" بنجاح.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ المقرر.');
    } finally {
      setSaving(false);
    }
  };

  const handleMoveCourse = async (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= displayedCourses.length) return;
    const reordered = [...displayedCourses];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    const updatedOrder = reordered.map((c, i) => ({ ...c, sortOrder: i + 1 }));
    await reorderDiplomaCoursesBatch(updatedOrder);
    const map = new Map(updatedOrder.map((c) => [c.id, c]));
    ctx.onPatchLocalState({
      diplomaCourses: ctx.courses.map((c) => map.get(c.id) || c),
    });
  };

  const toggleArr = (arr: string[], setArr: React.Dispatch<React.SetStateAction<string[]>>, id: string) => {
    setArr(arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#C89B3C]" />
              <span>المقررات التربوية المشتركة والتخصصية</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              إدارة وتصفح المقررات التربوية — كل مقرر قابل للتعديل أو التحويل أو التخصيص لمسارات وتخصصات ودفعات محددة.
            </p>
          </div>
          {canManageCourses && (
            <button
              type="button"
              onClick={openNewCourse}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 text-xs font-semibold hover:bg-[#102A43]"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>إنشاء مقرر جديد</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-xl text-xs">
            {[
              { id: 'shared', label: 'المقررات المشتركة' },
              { id: 'spec', label: 'مقررات التخصصات' },
              { id: 'all', label: 'جميع المقررات' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterMode(t.id as 'shared' | 'all' | 'spec')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  filterMode === t.id
                    ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث باسم المقرر أو الوصف..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-9 pl-3 py-2 text-xs"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <LearningTechBundleBanner ctx={ctx} compact />
        <TeachingSkillsBundleBanner ctx={ctx} compact />
        <ActionResearchBundleBanner ctx={ctx} compact />
        <InclusiveDesignBundleBanner ctx={ctx} compact />
        <EduResearchActionBundleBanner ctx={ctx} compact />
        <EduThoughtAppsBundleBanner ctx={ctx} compact />
        <SubjectKnowledgeBundleBanner ctx={ctx} compact />
        <TeachingSubjectKnowledge1BundleBanner ctx={ctx} compact />
        <SocialPsychologyBundleBanner ctx={ctx} compact />
        <ActionResearchCurrBundleBanner ctx={ctx} compact />
        <AssessmentLearning1BundleBanner ctx={ctx} compact />
      </div>

      {/* Courses Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayedCourses.map((course, idx) => {
          const unitsCount = ctx.units.filter((u) => u.courseId === course.id).length;
          const lessonsCount = ctx.lessons.filter((l) => l.courseId === course.id).length;
          return (
            <div
              key={course.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="font-semibold text-[#9A721C] dark:text-[#D4AF37]">
                    {COURSE_TYPE_LABELS[course.courseType]}
                  </span>
                  <span>
                    {course.published ? 'منشور' : 'مسودة مخفية'}
                    {course.archived ? ' · مؤرشف' : ''}
                  </span>
                </div>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  {course.icon ? `${course.icon} ` : ''}
                  {course.name}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {course.description || 'مقرر أكاديمي منظم بالوحدات والدروس والمكتبة والتدريبات.'}
                </p>
                <div className="text-[11px] text-slate-500 pt-1 space-y-0.5 tabular-nums">
                  <p>
                    {unitsCount} وحدات · {lessonsCount} دروس
                  </p>
                  {course.adminName && <p>المسؤول: {course.adminName}</p>}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => ctx.openCourseWorkspace(course.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold hover:bg-[#102A43]"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>فتح صفحة المقرر</span>
                </button>
                {canManageCourses && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleMoveCourse(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                      title="تقديم الترتيب"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleMoveCourse(idx, 1)}
                      disabled={idx === displayedCourses.length - 1}
                      className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                      title="تأخير الترتيب"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void saveDiplomaCourse({
                          ...course,
                          published: !course.published,
                          updatedAt: new Date().toISOString(),
                        }).then(() => {
                          ctx.onPatchLocalState({
                            diplomaCourses: ctx.courses.map((x) =>
                              x.id === course.id ? { ...x, published: !course.published } : x
                            ),
                          });
                        });
                      }}
                      className="p-1.5 text-slate-400 hover:text-[#C89B3C]"
                      title={course.published ? 'إخفاء النشر' : 'نشر المقرر'}
                    >
                      {course.published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditCourse(course)}
                      className="p-1.5 text-slate-400 hover:text-[#C89B3C]"
                      title="تعديل المقرر"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void deleteDiplomaCourseById(course.id, course.name).then(() => {
                          ctx.onPatchLocalState({
                            diplomaCourses: ctx.courses.filter((x) => x.id !== course.id),
                          });
                          ctx.notify('success', `تم حذف المقرر "${course.name}".`);
                        });
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      title="حذف المقرر"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {displayedCourses.length === 0 && (
          <div className="col-span-full rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
            لا توجد مقررات مطابقة للبحث أو التصنيف المحدد.
          </div>
        )}
      </div>

      {/* Create / Edit Course Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 backdrop-blur-sm p-4 flex items-center justify-center">
          <form
            onSubmit={handleSaveCourse}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingCourse ? `تعديل المقرر: ${editingCourse.name}` : 'إنشاء مقرر تربوي جديد'}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">اسم المقرر</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">الأيقونة</label>
                <input
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">وصف المقرر</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">تصنيف المقرر</label>
                <select
                  value={courseType}
                  onChange={(e) => setCourseType(e.target.value as DiplomaCourseType)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {(Object.keys(COURSE_TYPE_LABELS) as DiplomaCourseType[]).map((k) => (
                    <option key={k} value={k}>
                      {COURSE_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">نوع الظهور</label>
                <select
                  value={isShared ? 'shared' : 'spec'}
                  onChange={(e) => setIsShared(e.target.value === 'shared')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="shared">مقرر تربوي مشترك</option>
                  <option value="spec">مقرر خاص بتخصص محدد</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">المسارات المصرح لها بالظهور</label>
              <div className="flex flex-wrap gap-2">
                {ctx.tracks.map((tr) => (
                  <label
                    key={tr.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={trackIds.includes(tr.id)}
                      onChange={() => toggleArr(trackIds, setTrackIds, tr.id)}
                    />
                    <span>{tr.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                التخصصات المسموح لها (اتركها فارغة ليظهر لكل تخصصات المسار المختار)
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {ctx.departments
                  .filter((d) => !d.isShared)
                  .map((d) => (
                    <label
                      key={d.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={departmentIds.includes(d.id)}
                        onChange={() => toggleArr(departmentIds, setDepartmentIds, d.id)}
                      />
                      <span>{d.name}</span>
                    </label>
                  ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">المسؤول عن المقرر (اختياري)</label>
                <select
                  value={adminUid}
                  onChange={(e) => setAdminUid(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">إدارة عامة</option>
                  {ctx.members
                    .filter((m) => m.role !== 'member')
                    .map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName} ({m.role})
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex items-center pt-5">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                  />
                  <span>منشور ومتاح للطلاب المصرح لهم</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                حفظ المقرر
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
