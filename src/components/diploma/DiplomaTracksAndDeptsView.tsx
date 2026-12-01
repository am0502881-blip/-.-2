import React, { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  Calendar,
  Edit3,
  FileSpreadsheet,
  FolderPlus,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import type { DiplomaCohort, DiplomaDepartment, DiplomaTrack } from '../../types';
import {
  deleteDiplomaCohortById,
  deleteDiplomaDepartmentById,
  deleteDiplomaTrackById,
  logDiplomaActivity,
  makeId,
  saveDiplomaCohort,
  saveDiplomaCourse,
  saveDiplomaDepartment,
  saveDiplomaTrack,
} from '../../services/platformService';
import {
  canAccessCourse,
  canAccessDepartment,
  canAccessTrack,
  hasDiplomaPerm,
  type DiplomaSharedContext,
} from './diplomaTypes';

interface DiplomaTracksAndDeptsViewProps {
  ctx: DiplomaSharedContext;
}

export const DiplomaTracksAndDeptsView: React.FC<DiplomaTracksAndDeptsViewProps> = ({ ctx }) => {
  const [selectedTrackId, setSelectedTrackId] = useState<string>('all');
  const [openDeptId, setOpenDeptId] = useState<string | null>(null);

  // Director Track Modal State
  const [trackModalOpen, setTrackModalOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<DiplomaTrack | null>(null);
  const [trackName, setTrackName] = useState('');
  const [trackDesc, setTrackDesc] = useState('');
  const [trackIcon, setTrackIcon] = useState('🎓');
  const [trackColor, setTrackColor] = useState('#0F766E');

  // Director Specialization Modal State
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DiplomaDepartment | null>(null);
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptTrackId, setDeptTrackId] = useState('');
  const [deptCoursesText, setDeptCoursesText] = useState('');
  const [deptIcon, setDeptIcon] = useState('📖');
  const [deptColor, setDeptColor] = useState('#B45309');

  // Director Cohort Modal State
  const [cohortModalOpen, setCohortModalOpen] = useState(false);
  const [editingCohort, setEditingCohort] = useState<DiplomaCohort | null>(null);
  const [cohortName, setCohortName] = useState('');
  const [cohortYear, setCohortYear] = useState('2026 / 2027');
  const [cohortDesc, setCohortDesc] = useState('');

  // Quick Course inside Dept Modal State
  const [courseModalDept, setCourseModalDept] = useState<DiplomaDepartment | null>(null);
  const [quickCourseName, setQuickCourseName] = useState('');
  const [quickCourseDesc, setQuickCourseDesc] = useState('');

  const [saving, setSaving] = useState(false);

  const canManageCurriculum = ctx.isOwner || hasDiplomaPerm(ctx, 'curriculum_manage');
  const canManageAdmins = ctx.isOwner || hasDiplomaPerm(ctx, 'admins_manage');

  const visibleTracks = useMemo(
    () =>
      ctx.tracks
        .filter((t) => (!t.archived || canManageCurriculum) && canAccessTrack(ctx, t.id))
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [ctx, canManageCurriculum]
  );

  const visibleDepartments = useMemo(
    () =>
      ctx.departments
        .filter(
          (d) =>
            !d.isShared &&
            (!d.archived || canManageCurriculum) &&
            canAccessDepartment(ctx, d.id) &&
            (selectedTrackId === 'all' || d.trackId === selectedTrackId)
        )
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [ctx, selectedTrackId, canManageCurriculum]
  );

  const activeDept = useMemo(
    () => ctx.departments.find((d) => d.id === openDeptId) || null,
    [ctx.departments, openDeptId]
  );

  const openNewTrack = () => {
    setEditingTrack(null);
    setTrackName('');
    setTrackDesc('');
    setTrackIcon('🎓');
    setTrackColor('#0F766E');
    setTrackModalOpen(true);
  };

  const openEditTrack = (t: DiplomaTrack) => {
    setEditingTrack(t);
    setTrackName(t.name);
    setTrackDesc(t.description || '');
    setTrackIcon(t.icon || '🎓');
    setTrackColor(t.color || '#0F766E');
    setTrackModalOpen(true);
  };

  const handleSaveTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackName.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const id = editingTrack?.id || makeId('dtrk');
      const trackObj: DiplomaTrack = {
        id,
        name: trackName.trim(),
        code: editingTrack?.code || id.replace(/^dtrk_/, ''),
        description: trackDesc.trim() || undefined,
        icon: trackIcon.trim() || '🎓',
        color: trackColor,
        sortOrder: editingTrack?.sortOrder ?? ctx.tracks.length + 1,
        active: editingTrack ? editingTrack.active : true,
        archived: editingTrack?.archived ?? false,
        createdAt: editingTrack?.createdAt || now,
        updatedAt: now,
      };
      await saveDiplomaTrack(trackObj);
      const nextTracks = editingTrack
        ? ctx.tracks.map((x) => (x.id === trackObj.id ? trackObj : x))
        : [...ctx.tracks, trackObj];
      ctx.onPatchLocalState({ diplomaTracks: nextTracks });
      void logDiplomaActivity({
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: editingTrack ? 'تعديل مسار تربوي' : 'إضافة مسار تربوي',
        targetType: 'track',
        targetId: trackObj.id,
        targetTitle: trackObj.name,
        beforeSummary: editingTrack?.name,
        afterSummary: trackObj.name,
      });
      setTrackModalOpen(false);
      ctx.notify('success', `تم حفظ المسار "${trackObj.name}" بنجاح.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ المسار.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTrackArchive = async (t: DiplomaTrack) => {
    const updated: DiplomaTrack = {
      ...t,
      archived: !t.archived,
      active: t.archived ? true : false,
      updatedAt: new Date().toISOString(),
    };
    await saveDiplomaTrack(updated);
    ctx.onPatchLocalState({
      diplomaTracks: ctx.tracks.map((x) => (x.id === updated.id ? updated : x)),
    });
    ctx.notify('info', updated.archived ? `تم إيقاف/أرشفة "${t.name}".` : `تم إعادة تفعيل "${t.name}".`);
  };

  const handleDeleteTrack = async (t: DiplomaTrack) => {
    await deleteDiplomaTrackById(t.id, t.name);
    ctx.onPatchLocalState({ diplomaTracks: ctx.tracks.filter((x) => x.id !== t.id) });
    ctx.notify('success', `تم حذف المسار "${t.name}".`);
  };

  const openNewDept = () => {
    setEditingDept(null);
    setDeptName('');
    setDeptDesc('');
    setDeptTrackId(selectedTrackId !== 'all' ? selectedTrackId : visibleTracks[0]?.id || '');
    setDeptCoursesText('');
    setDeptIcon('📖');
    setDeptColor('#B45309');
    setDeptModalOpen(true);
  };

  const openEditDept = (d: DiplomaDepartment) => {
    setEditingDept(d);
    setDeptName(d.name);
    setDeptDesc(d.description || '');
    setDeptTrackId(d.trackId || '');
    setDeptCoursesText((d.courses || []).join('\n'));
    setDeptIcon(d.icon || '📖');
    setDeptColor(d.color || '#B45309');
    setDeptModalOpen(true);
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const matchedTrack = ctx.tracks.find((t) => t.id === deptTrackId);
      const courseNames = deptCoursesText
        .split('\n')
        .map((c) => c.trim())
        .filter(Boolean);
      const deptObj: DiplomaDepartment = {
        id: editingDept?.id || makeId('ddept'),
        name: deptName.trim(),
        description: deptDesc.trim() || undefined,
        trackId: matchedTrack?.id || undefined,
        trackName: matchedTrack?.name || undefined,
        courses: courseNames,
        icon: deptIcon.trim() || '📖',
        color: deptColor,
        active: editingDept ? editingDept.active : true,
        archived: editingDept?.archived ?? false,
        sortOrder: editingDept?.sortOrder ?? ctx.departments.length + 1,
        createdAt: editingDept?.createdAt || now,
        updatedAt: now,
      };
      await saveDiplomaDepartment(deptObj);
      const nextDepts = editingDept
        ? ctx.departments.map((x) => (x.id === deptObj.id ? deptObj : x))
        : [...ctx.departments, deptObj];
      ctx.onPatchLocalState({ diplomaDepartments: nextDepts });
      void logDiplomaActivity({
        departmentId: deptObj.id,
        departmentName: deptObj.name,
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: editingDept ? 'تعديل تخصص' : 'إضافة تخصص جديد',
        targetType: 'department',
        targetId: deptObj.id,
        targetTitle: deptObj.name,
        beforeSummary: editingDept?.name,
        afterSummary: `${deptObj.name} (${matchedTrack?.name || 'بدون مسار'})`,
      });
      setDeptModalOpen(false);
      ctx.notify('success', `تم حفظ التخصص "${deptObj.name}".`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ التخصص.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCourseInsideDept = (dept: DiplomaDepartment) => {
    setCourseModalDept(dept);
    setQuickCourseName('');
    setQuickCourseDesc('');
  };

  const handleConfirmCreateQuickCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseModalDept || !quickCourseName.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const newCourse = {
        id: makeId('dcrs'),
        name: quickCourseName.trim(),
        description: quickCourseDesc.trim() || `مقرر تخصصي تابع لـ ${courseModalDept.name}`,
        icon: courseModalDept.icon || '📘',
        courseType: 'specialization_core' as const,
        isShared: false,
        trackIds: courseModalDept.trackId ? [courseModalDept.trackId] : [],
        departmentIds: [courseModalDept.id],
        cohortIds: [],
        sortOrder: ctx.courses.length + 1,
        published: true,
        archived: false,
        createdByUid: ctx.currentUserUid,
        createdAt: now,
        updatedAt: now,
      };
      await saveDiplomaCourse(newCourse);
      ctx.onPatchLocalState({ diplomaCourses: [...ctx.courses, newCourse] });
      ctx.notify('success', `تم إنشاء مقرر "${newCourse.name}" داخل التخصص.`);
      setCourseModalDept(null);
      setQuickCourseName('');
      setQuickCourseDesc('');
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر إنشاء المقرر.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cohortName.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const cohortObj: DiplomaCohort = {
        id: editingCohort?.id || makeId('dcoh'),
        name: cohortName.trim(),
        academicYear: cohortYear.trim() || '2026 / 2027',
        description: cohortDesc.trim() || undefined,
        trackIds: ctx.tracks.map((t) => t.id),
        active: editingCohort ? editingCohort.active : true,
        archived: editingCohort?.archived ?? false,
        sortOrder: editingCohort?.sortOrder ?? ctx.cohorts.length + 1,
        createdAt: editingCohort?.createdAt || now,
        updatedAt: now,
      };
      await saveDiplomaCohort(cohortObj);
      const next = editingCohort
        ? ctx.cohorts.map((x) => (x.id === cohortObj.id ? cohortObj : x))
        : [...ctx.cohorts, cohortObj];
      ctx.onPatchLocalState({ diplomaCohorts: next });
      setCohortModalOpen(false);
      ctx.notify('success', `تم حفظ الدفعة "${cohortObj.name}".`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ الدفعة.');
    } finally {
      setSaving(false);
    }
  };

  // DEDICATED SPECIALIZATION WORKSPACE PAGE
  if (activeDept) {
    const deptCourses = ctx.courses.filter(
      (c) =>
        !c.archived &&
        (c.departmentIds.includes(activeDept.id) || (c.isShared && canAccessCourse(ctx, c)))
    );
    const deptAdmins = ctx.members.filter(
      (m) =>
        m.role !== 'member' &&
        (m.departmentId === activeDept.id || m.assignedDepartmentIds?.includes(activeDept.id))
    );
    const deptStudents = ctx.members.filter(
      (m) => m.role === 'member' && m.departmentId === activeDept.id
    );
    const deptSources = ctx.sources.filter((s) => s.departmentId === activeDept.id);
    const deptExams = ctx.exams.filter(
      (e) => e.departmentId === activeDept.id && (!e.isPrivate || e.createdByUid === ctx.currentUserUid)
    );
    const deptTasks = ctx.tasks.filter(
      (t) =>
        t.departmentId === activeDept.id ||
        t.targetDepartmentIds?.includes(activeDept.id) ||
        t.scopeMode === 'shared'
    );

    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setOpenDeptId(null)}
                className="text-xs font-semibold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
              >
                ← العودة إلى دليل المسارات والتخصصات
              </button>
              <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                {activeDept.icon ? `${activeDept.icon} ` : ''}
                {activeDept.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activeDept.trackName || 'تخصص تربوي'} · {deptStudents.length} طالب ·{' '}
                {deptAdmins.length} مسؤولين · {deptCourses.length} مقرر متاح
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canManageCurriculum && (
                <button
                  type="button"
                  onClick={() => void handleCreateCourseInsideDept(activeDept)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold"
                >
                  <Plus className="w-4 h-4 text-[#D4AF37]" />
                  <span>إضافة مقرر للتخصص</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => ctx.navigateHubSection('libraries')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
              >
                المكتبة ({deptSources.length})
              </button>
              <button
                type="button"
                onClick={() => ctx.navigateHubSection('exams')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
              >
                الامتحانات ({deptExams.length})
              </button>
              <button
                type="button"
                onClick={() => ctx.navigateHubSection('tasks')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
              >
                التكليفات ({deptTasks.length})
              </button>
            </div>
          </div>
        </div>

        {/* Courses inside specialization */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#C89B3C]" />
              <span>مقررات التخصص والمقررات المشتركة المرتبطة</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {deptCourses.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => ctx.openCourseWorkspace(c.id)}
                  className="text-right rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 hover:border-[#C89B3C] transition-colors space-y-1"
                >
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {c.icon ? `${c.icon} ` : ''}
                    {c.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {c.isShared ? 'مقرر تربوي مشترك' : 'مقرر تخصصي'} ·{' '}
                    {ctx.units.filter((u) => u.courseId === c.id).length} وحدات
                  </p>
                </button>
              ))}
              {deptCourses.length === 0 && (
                <p className="col-span-2 text-xs text-slate-500 py-4 text-center">
                  لم تُنشأ مقررات إلكترونية لهذا التخصص بعد.
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C89B3C]" />
              <span>المسؤولون وأعضاء التخصص</span>
            </h3>
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-slate-500">المسؤولون المعيّنون ({deptAdmins.length})</p>
              {deptAdmins.length === 0 ? (
                <p className="text-slate-400">لم يُعيّن مسؤول خاص بعد — يديره المدير العام.</p>
              ) : (
                deptAdmins.map((a) => (
                  <div
                    key={a.uid}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between"
                  >
                    <span className="font-bold text-slate-900 dark:text-white">{a.displayName}</span>
                    <span className="text-[11px] text-[#9A721C] dark:text-[#D4AF37]">
                      {a.adminAccessMode === 'full_diploma_director'
                        ? 'مدير دبلوم كامل'
                        : a.role === 'track_admin'
                        ? 'أدمن مسار'
                        : a.role === 'course_admin'
                        ? 'مسؤول مقرر'
                        : 'أدمن تخصص'}
                    </span>
                  </div>
                ))
              )}

              <div className="flex items-center justify-between pt-2">
                <p className="font-semibold text-slate-500">الطلاب المسجلون ({deptStudents.length})</p>
                {canManageAdmins && (
                  <button
                    type="button"
                    onClick={() => ctx.navigateHubSection('director_admin')}
                    className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                  >
                    إدارة وتعيين أدمن القسم ←
                  </button>
                )}
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {deptStudents.map((st) => (
                  <div key={st.uid} className="py-2 flex items-center justify-between">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{st.displayName}</span>
                    <span className="text-[11px] font-mono text-slate-500">{st.points || 0} نقطة</span>
                  </div>
                ))}
                {deptStudents.length === 0 && <p className="text-slate-400 py-2">لا يوجد طلاب بعد.</p>}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Track Selector */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#C89B3C]" />
              <span>المسارات الدراسية والتخصصات والدفعات</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تصفح المسارات والتخصصات المستقلة — كل مسار وتخصص قابل للتوسع والتعديل بالكامل من لوحة الإدارة.
            </p>
          </div>
          {canManageCurriculum && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openNewTrack}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>إضافة مسار</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCohort(null);
                  setCohortName('');
                  setCohortYear('2026 / 2027');
                  setCohortDesc('');
                  setCohortModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Calendar className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>إضافة دفعة</span>
              </button>
              <button
                type="button"
                onClick={openNewDept}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold hover:bg-[#102A43]"
              >
                <FolderPlus className="w-4 h-4 text-[#D4AF37]" />
                <span>إضافة تخصص جديد</span>
              </button>
            </div>
          )}
        </div>

        {/* Dynamic Track Filter Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedTrackId('all')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedTrackId === 'all'
                ? 'bg-[#0A192F] text-white'
                : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            جميع المسارات ({visibleTracks.length})
          </button>
          {visibleTracks.map((tr) => (
            <div key={tr.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedTrackId(tr.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  selectedTrackId === tr.id
                    ? 'bg-[#0A192F] text-white'
                    : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {tr.icon ? `${tr.icon} ` : ''}
                {tr.name}
                {tr.archived ? ' (مؤرشف)' : ''}
              </button>
              {canManageCurriculum && (
                <button
                  type="button"
                  onClick={() => openEditTrack(tr)}
                  title="تعديل المسار"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#C89B3C]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Specializations Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visibleDepartments.map((dept) => {
          const stuCount = ctx.members.filter(
            (m) => m.role === 'member' && m.departmentId === dept.id
          ).length;
          const srcCount = ctx.sources.filter((s) => s.departmentId === dept.id).length;
          const exmCount = ctx.exams.filter(
            (e) => e.departmentId === dept.id && !e.isPrivate
          ).length;
          const crsCount = ctx.courses.filter((c) => c.departmentIds.includes(dept.id)).length;
          return (
            <div
              key={dept.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-[#9A721C] dark:text-[#D4AF37]">
                  {dept.trackName || 'تخصص تربوي'}
                </p>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  {dept.icon ? `${dept.icon} ` : ''}
                  {dept.name}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {dept.description || 'صفحة تخصص مستقلة تضم المقررات والمكتبة والامتحانات والتكليفات.'}
                </p>
                <div className="pt-2 text-[11px] text-slate-500 flex flex-wrap gap-3 tabular-nums">
                  <span>{crsCount} مقررات</span>
                  <span>·</span>
                  <span>{srcCount} مصادر</span>
                  <span>·</span>
                  <span>{exmCount} امتحانات</span>
                  <span>·</span>
                  <span>{stuCount} طلاب</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setOpenDeptId(dept.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold hover:bg-[#102A43]"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>فتح صفحة التخصص</span>
                </button>
                {canManageCurriculum && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditDept(dept)}
                      className="p-2 rounded-lg text-slate-400 hover:text-[#C89B3C]"
                      title="تعديل التخصص"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void saveDiplomaDepartment({
                          ...dept,
                          archived: !dept.archived,
                          active: Boolean(dept.archived),
                          updatedAt: new Date().toISOString(),
                        }).then(() => {
                          ctx.onPatchLocalState({
                            diplomaDepartments: ctx.departments.map((d) =>
                              d.id === dept.id
                                ? { ...d, archived: !dept.archived, active: Boolean(dept.archived) }
                                : d
                            ),
                          });
                        });
                      }}
                      className="p-2 rounded-lg text-slate-400 hover:text-amber-600"
                      title={dept.archived ? 'استعادة التخصص' : 'إيقاف / أرشفة التخصص'}
                    >
                      <Archive className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void deleteDiplomaDepartmentById(dept.id, dept.name).then(() => {
                          ctx.onPatchLocalState({
                            diplomaDepartments: ctx.departments.filter((d) => d.id !== dept.id),
                          });
                          ctx.notify('success', `تم حذف "${dept.name}".`);
                        });
                      }}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600"
                      title="حذف التخصص"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Cohorts Strip */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="w-4 h-4 text-[#C89B3C]" />
          <span>الدفعات الدراسية المسجلة ({ctx.cohorts.length})</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ctx.cohorts.map((coh) => (
            <div
              key={coh.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-2 text-xs"
            >
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{coh.name}</p>
                <p className="text-[11px] text-slate-500">
                  {coh.academicYear || 'دفعة نشطة'} · {coh.active ? 'مفعلة' : 'متوقفة'}
                </p>
              </div>
              {canManageCurriculum && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCohort(coh);
                      setCohortName(coh.name);
                      setCohortYear(coh.academicYear || '');
                      setCohortDesc(coh.description || '');
                      setCohortModalOpen(true);
                    }}
                    className="p-1.5 text-slate-400 hover:text-[#C89B3C]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void deleteDiplomaCohortById(coh.id, coh.name).then(() => {
                        ctx.onPatchLocalState({
                          diplomaCohorts: ctx.cohorts.filter((c) => c.id !== coh.id),
                        });
                      });
                    }}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Track Modal */}
      {trackModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTrack}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingTrack ? 'تعديل المسار الدراسي' : 'إضافة مسار دراسي جديد'}
              </h3>
              {editingTrack && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleToggleTrackArchive(editingTrack).then(() => setTrackModalOpen(false))}
                    className="text-xs text-amber-600 hover:underline px-2"
                  >
                    {editingTrack.archived ? 'استعادة' : 'أرشفة'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTrack(editingTrack).then(() => setTrackModalOpen(false))}
                    className="text-xs text-red-600 hover:underline px-2"
                  >
                    حذف
                  </button>
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">اسم المسار</label>
              <input
                required
                value={trackName}
                onChange={(e) => setTrackName(e.target.value)}
                placeholder="مثال: مسار المرحلة الابتدائية"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">الوصف</label>
              <textarea
                rows={2}
                value={trackDesc}
                onChange={(e) => setTrackDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">الرمز / الأيقونة</label>
                <input
                  value={trackIcon}
                  onChange={(e) => setTrackIcon(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">اللون</label>
                <input
                  type="color"
                  value={trackColor}
                  onChange={(e) => setTrackColor(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTrackModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                حفظ المسار
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Dept Modal */}
      {deptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveDept}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingDept ? 'تعديل التخصص' : 'إضافة تخصص جديد'}
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">المسار التابع له</label>
              <select
                value={deptTrackId}
                onChange={(e) => setDeptTrackId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">عام / بدون تحديد مسار</option>
                {ctx.tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">اسم التخصص</label>
              <input
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                placeholder="مثال: الحاسب الآلي / التربية الفنية"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">الوصف</label>
              <textarea
                rows={2}
                value={deptDesc}
                onChange={(e) => setDeptDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">المقررات الفرعية (مقرر في كل سطر)</label>
              <textarea
                rows={3}
                value={deptCoursesText}
                onChange={(e) => setDeptCoursesText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeptModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                حفظ التخصص
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cohort Modal */}
      {cohortModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCohort}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingCohort ? 'تعديل الدفعة' : 'إضافة دفعة دراسية جديدة'}
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">اسم الدفعة</label>
              <input
                required
                value={cohortName}
                onChange={(e) => setCohortName(e.target.value)}
                placeholder="مثال: دفعة التربوي 2027 - مجموعة ب"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">العام الجامعي</label>
              <input
                value={cohortYear}
                onChange={(e) => setCohortYear(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">ملاحظات</label>
              <textarea
                rows={2}
                value={cohortDesc}
                onChange={(e) => setCohortDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCohortModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                حفظ الدفعة
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Quick Course Inside Dept Modal */}
      {courseModalDept && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCreateQuickCourse}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              إضافة مقرر جديد داخل تخصص {courseModalDept.name}
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">اسم المقرر</label>
              <input
                required
                value={quickCourseName}
                onChange={(e) => setQuickCourseName(e.target.value)}
                placeholder="مثال: طرق تدريس التخصص / تكنولوجيا التعليم"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">وصف مختصر (اختياري)</label>
              <textarea
                rows={2}
                value={quickCourseDesc}
                onChange={(e) => setQuickCourseDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCourseModalDept(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                إنشاء المقرر
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
