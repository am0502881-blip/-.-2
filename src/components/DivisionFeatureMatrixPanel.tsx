import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  Layers,
  Plus,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AL_AZHAR_CAMPUSES,
  AL_AZHAR_FACULTIES,
  DEFAULT_EGYPTIAN_FACULTIES,
  DEFAULT_EGYPTIAN_UNIVERSITIES,
  getEnabledFeaturesCount,
  isFeatureEnabledForSection,
  PLATFORM_FEATURE_CATALOG,
  type CollegeCategory,
  type DiplomaDepartment,
  type PlatformCollege,
  type PlatformDivision,
  type PlatformFeatureKey,
  type PlatformSettings,
} from '../types';
import { ALL_GRADES, GRADES_BY_STAGE, type StageType } from '../types';
import { generateAccessCode, makeId } from '../services/platformService';
import { copyTextSafely, getShareableAppOrigin } from '../lib/clipboard';

interface DivisionFeatureMatrixPanelProps {
  settings: PlatformSettings;
  diplomaDepartments: DiplomaDepartment[];
  readOnlyDemo?: boolean;
  onSaveSettings: (next: PlatformSettings) => Promise<void>;
  onOpenDivisionWorkspace?: (divisionId: string) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const DIVISION_COLORS = [
  '#0A192F',
  '#0F766E',
  '#1D4ED8',
  '#B45309',
  '#7C3AED',
  '#BE123C',
];

const COLLEGE_CATEGORY_META: Record<CollegeCategory, { label: string; badgeClass: string }> = {
  azhar: {
    label: 'جامعة الأزهر',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  egyptian_gov: {
    label: 'جامعة حكومية مصرية',
    badgeClass: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
  },
  private_national: {
    label: 'أهلية / خاصة مصرية',
    badgeClass: 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800',
  },
  diploma: {
    label: 'دراسات عليا / دبلومة',
    badgeClass: 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
};

export const DivisionFeatureMatrixPanel: React.FC<DivisionFeatureMatrixPanelProps> = ({
  settings,
  diplomaDepartments,
  readOnlyDemo = false,
  onSaveSettings,
  onOpenDivisionWorkspace,
  notify,
}) => {
  const [divName, setDivName] = useState('');
  const [divDesc, setDivDesc] = useState('');
  const [divMode, setDivMode] = useState<'center' | 'academy'>('center');
  const [divStage, setDivStage] = useState<string>('المرحلة الابتدائية');
  const [divGrade, setDivGrade] = useState<string>('');
  const [divSubject, setDivSubject] = useState<string>('');
  const [divColor, setDivColor] = useState<string>(DIVISION_COLORS[0]);
  const [saving, setSaving] = useState(false);

  const [newUnivName, setNewUnivName] = useState('');
  const [newFacultyName, setNewFacultyName] = useState('');
  const [matrixFilter, setMatrixFilter] = useState<'all' | 'divisions' | 'stages' | 'diploma'>('all');

  const universities = useMemo(
    () =>
      settings.egyptianUniversities && settings.egyptianUniversities.length > 0
        ? settings.egyptianUniversities
        : DEFAULT_EGYPTIAN_UNIVERSITIES,
    [settings.egyptianUniversities]
  );

  const faculties = useMemo(
    () =>
      settings.egyptianFaculties && settings.egyptianFaculties.length > 0
        ? settings.egyptianFaculties
        : DEFAULT_EGYPTIAN_FACULTIES,
    [settings.egyptianFaculties]
  );

  const customColleges = useMemo(
    () => settings.customColleges || [],
    [settings.customColleges]
  );

  const [collegeName, setCollegeName] = useState('');
  const [collegeUniversity, setCollegeUniversity] = useState<string>(
    DEFAULT_EGYPTIAN_UNIVERSITIES[0] || 'جامعة الأزهر (القاهرة والأقاليم — بنين وبنات)'
  );
  const [collegeCategory, setCollegeCategory] = useState<CollegeCategory>('azhar');
  const [collegeCampus, setCollegeCampus] = useState<string>(AL_AZHAR_CAMPUSES[0]);
  const [collegeDesc, setCollegeDesc] = useState('');
  const [collegeShowExternal, setCollegeShowExternal] = useState(true);

  const divisions = useMemo(() => settings.customDivisions || [], [settings.customDivisions]);

  const matrixRows = useMemo(() => {
    const rows: Array<{
      key: string;
      name: string;
      groupLabel: string;
      groupType: 'divisions' | 'stages' | 'diploma';
    }> = [];

    for (const d of divisions) {
      rows.push({
        key: `div:${d.id}`,
        name: d.name,
        groupLabel: 'قسم مستقل بالمنصة',
        groupType: 'divisions',
      });
    }

    for (const st of settings.stages || []) {
      rows.push({
        key: `stage:${st}`,
        name: st,
        groupLabel: 'مرحلة دراسية بالمنصة',
        groupType: 'stages',
      });
    }

    rows.push({
      key: 'diploma_global',
      name: 'منظومة الدبلومة التربوية (الإعداد العام)',
      groupLabel: 'التربوي',
      groupType: 'diploma',
    });

    for (const dept of diplomaDepartments) {
      rows.push({
        key: `diploma_dept:${dept.id}`,
        name: dept.name,
        groupLabel: 'تخصص دبلومة تربوية',
        groupType: 'diploma',
      });
    }

    if (matrixFilter === 'all') return rows;
    return rows.filter((r) => r.groupType === matrixFilter);
  }, [divisions, settings.stages, diplomaDepartments, matrixFilter]);

  const availableGradesForStage = useMemo(() => {
    if (!divStage) return ALL_GRADES;
    return GRADES_BY_STAGE[divStage as StageType] || ALL_GRADES;
  }, [divStage]);

  const handleCreateDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
      return;
    }
    const cleanName = divName.trim();
    if (cleanName.length < 2) {
      notify('error', 'أدخل اسماً واضحاً للقسم الجديد (مثل: قسم طلاب المرحلة الابتدائية).');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const newDiv: PlatformDivision = {
        id: makeId('div'),
        name: cleanName.slice(0, 120),
        description: divDesc.trim() ? divDesc.trim().slice(0, 300) : undefined,
        templateMode: divMode,
        stageFilter: divStage || undefined,
        gradeFilter: divGrade || undefined,
        subjectFilter: divSubject || undefined,
        color: divColor,
        icon: divMode === 'center' ? '🏫' : '🎓',
        joinCode: generateAccessCode('DIV'),
        showOnExternalHome: true,
        active: true,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      const next: PlatformSettings = {
        ...settings,
        customDivisions: [newDiv, ...divisions],
        updatedAt: now,
      };
      await onSaveSettings(next);
      setDivName('');
      setDivDesc('');
      notify(
        'success',
        `تم إنشاء "${newDiv.name}" وتوريث جميع مميزات المنصة (${PLATFORM_FEATURE_CATALOG.length} / ${PLATFORM_FEATURE_CATALOG.length} ميزة) له تلقائياً!`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDivisionExternalHome = async (divId: string) => {
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const nextDivisions = divisions.map((d) =>
        d.id === divId
          ? { ...d, showOnExternalHome: d.showOnExternalHome === false, updatedAt: now }
          : d
      );
      await onSaveSettings({
        ...settings,
        customDivisions: nextDivisions,
        updatedAt: now,
      });
      notify('success', 'تم تحديث ظهور القسم في الواجهة الخارجية بنجاح.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDivision = async (divId: string) => {
    if (readOnlyDemo) return;
    setSaving(true);
    try {
      const nextDivisions = divisions.filter((d) => d.id !== divId);
      const nextMatrix = { ...(settings.sectionDisabledFeatures || {}) };
      delete nextMatrix[`div:${divId}`];
      await onSaveSettings({
        ...settings,
        customDivisions: nextDivisions,
        sectionDisabledFeatures: nextMatrix,
        updatedAt: new Date().toISOString(),
      });
      notify('success', 'تمت إزالة القسم من الإعدادات (مع بقاء سجلات الطلاب آمنة).');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFeature = async (sectionKey: string, feature: PlatformFeatureKey) => {
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
      return;
    }
    const currentDisabled = settings.sectionDisabledFeatures?.[sectionKey] || [];
    const isCurrentlyEnabled = !currentDisabled.includes(feature);
    const nextDisabled = isCurrentlyEnabled
      ? Array.from(new Set([...currentDisabled, feature]))
      : currentDisabled.filter((f) => f !== feature);

    const nextMatrix = { ...(settings.sectionDisabledFeatures || {}) };
    if (nextDisabled.length === 0) {
      delete nextMatrix[sectionKey];
    } else {
      nextMatrix[sectionKey] = nextDisabled;
    }

    setSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        sectionDisabledFeatures: nextMatrix,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEnableAllForSection = async (sectionKey: string) => {
    if (readOnlyDemo) return;
    const nextMatrix = { ...(settings.sectionDisabledFeatures || {}) };
    delete nextMatrix[sectionKey];
    setSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        sectionDisabledFeatures: nextMatrix,
        updatedAt: new Date().toISOString(),
      });
      notify(
        'success',
        `تم تفعيل جميع مميزات المنصة (${PLATFORM_FEATURE_CATALOG.length} / ${PLATFORM_FEATURE_CATALOG.length}) لهذا القسم تلقائياً.`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddEgyptianUniversity = async () => {
    if (readOnlyDemo) return;
    const clean = newUnivName.trim();
    if (!clean) return;
    if (
      /أوروب|europe|فرنسا|ألمانيا|لندن|أمريكا|بريطانيا/i.test(clean)
    ) {
      notify('error', 'مسموح بإضافة الجامعات المصرية المعتمدة فقط.');
      return;
    }
    if (universities.includes(clean)) {
      notify('info', 'هذه الجامعة المصرية مضافة بالفعل.');
      return;
    }
    setSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        egyptianUniversities: [...universities, clean],
        updatedAt: new Date().toISOString(),
      });
      setNewUnivName('');
      notify('success', `تمت إضافة "${clean}" لقائمة الجامعات المصرية المعتمدة.`);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveUniversity = async (name: string) => {
    if (readOnlyDemo || universities.length <= 1) return;
    setSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        egyptianUniversities: universities.filter((u) => u !== name),
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAddEgyptianFaculty = async () => {
    if (readOnlyDemo) return;
    const clean = newFacultyName.trim();
    if (clean.length < 2) return;
    if (faculties.includes(clean)) {
      notify('info', 'هذه الكلية مضافة بالفعل في قائمة الكليات المتاحة.');
      return;
    }
    setSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        egyptianFaculties: [clean, ...faculties],
        updatedAt: new Date().toISOString(),
      });
      setNewFacultyName('');
      notify('success', `تمت إضافة "${clean}" لقائمة الكليات المصرية المتاحة.`);
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveFaculty = async (name: string) => {
    if (readOnlyDemo || faculties.length <= 1) return;
    setSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        egyptianFaculties: faculties.filter((f) => f !== name),
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustomCollege = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
      return;
    }
    const cleanName = collegeName.trim();
    if (cleanName.length < 2) {
      notify('error', 'أدخل اسم الكلية المخصصة (مثل: كلية التحاليل الطبية أو أصول الدين).');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const newCollege: PlatformCollege = {
        id: makeId('col'),
        name: cleanName.slice(0, 120),
        universityName: collegeUniversity || universities[0],
        category: collegeCategory,
        campusBranch:
          collegeCategory === 'azhar' || collegeUniversity.includes('الأزهر')
            ? collegeCampus || AL_AZHAR_CAMPUSES[0]
            : undefined,
        description: collegeDesc.trim() ? collegeDesc.trim().slice(0, 300) : undefined,
        color:
          collegeCategory === 'azhar'
            ? '#0F766E'
            : collegeCategory === 'diploma'
            ? '#B45309'
            : '#0A192F',
        icon: collegeCategory === 'azhar' ? '🕌' : '🎓',
        joinCode: generateAccessCode('COL'),
        showOnExternalHome: collegeShowExternal,
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      const updatedFaculties = faculties.includes(cleanName)
        ? faculties
        : [cleanName, ...faculties];
      await onSaveSettings({
        ...settings,
        customColleges: [newCollege, ...customColleges],
        egyptianFaculties: updatedFaculties,
        updatedAt: now,
      });
      setCollegeName('');
      setCollegeDesc('');
      notify(
        'success',
        `تم إنشاء "${newCollege.name}" (${
          newCollege.showOnExternalHome ? 'ونشرها على الواجهة الخارجية للزوار' : 'محفوظة داخلياً'
        }).`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCollegeExternal = async (colId: string) => {
    if (readOnlyDemo) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const next = customColleges.map((c) =>
        c.id === colId ? { ...c, showOnExternalHome: !c.showOnExternalHome, updatedAt: now } : c
      );
      await onSaveSettings({
        ...settings,
        customColleges: next,
        updatedAt: now,
      });
      notify('success', 'تم تحديث ظهور الكلية على الواجهة الخارجية.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCollege = async (colId: string) => {
    if (readOnlyDemo) return;
    setSaving(true);
    try {
      await onSaveSettings({
        ...settings,
        customColleges: customColleges.filter((c) => c.id !== colId),
        updatedAt: new Date().toISOString(),
      });
      notify('success', 'تم حذف الكلية المخصصة من القائمة.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Dynamic Platform Divisions Creator */}
      <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <Layers className="w-4 h-4 text-[#C89B3C]" />
              <span>الأقسام التعليمية الذكية (توريث تلقائي 100% لجميع مميزات المنصة)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              أي قسم تنشئه هنا (مثل: قسم طلاب المرحلة الابتدائية، أو التأسيس، أو المراجعة النهائية) يرث تلقائياً جميع أدوات المنصة من مكتبة وامتحانات وتكليفات ومسابقات ومكافآت وتقارير، ويمكنك نشره للزوار بالواجهة الخارجية أو تعطيل أي ميزة منه من الجدول بالأسفل.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-3 py-1 text-[11px] font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>التوريث التلقائي مفعّل</span>
          </span>
        </div>

        <form onSubmit={handleCreateDivision} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3 text-xs">
          <p className="font-bold text-slate-800 dark:text-slate-100">إضافة قسم تعليمي جديد كامل الصلاحيات:</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1">اسم القسم الجديد *</label>
              <input
                type="text"
                required
                value={divName}
                onChange={(e) => setDivName(e.target.value)}
                placeholder="مثال: قسم طلاب المرحلة الابتدائية"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">المرحلة المرتبطة</label>
              <select
                value={divStage}
                onChange={(e) => {
                  setDivStage(e.target.value);
                  setDivGrade('');
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="">كل المراحل (قسم حر)</option>
                {(settings.stages || []).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">الصف المحدد (اختياري)</label>
              <select
                value={divGrade}
                onChange={(e) => setDivGrade(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="">كل صفوف المرحلة</option>
                {availableGradesForStage.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">المادة المرتبطة (اختياري)</label>
              <select
                value={divSubject}
                onChange={(e) => setDivSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="">جميع مواد القسم</option>
                {(settings.subjects || []).map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">قالب التشغيل</label>
              <select
                value={divMode}
                onChange={(e) => setDivMode(e.target.value as 'center' | 'academy')}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="center">قسم طلاب متكامل (حضور ومصاريف ومتابعة)</option>
                <option value="academy">أكاديمية مفتوحة (مكتبة وامتحانات وتكليفات)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">لون تمييز القسم</label>
              <div className="flex items-center gap-2 pt-1">
                {DIVISION_COLORS.map((clr) => (
                  <button
                    key={clr}
                    type="button"
                    onClick={() => setDivColor(clr)}
                    className={`w-6 h-6 rounded-full border-2 ${
                      divColor === clr ? 'border-[#C89B3C] scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: clr }}
                    aria-label={clr}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <input
              type="text"
              value={divDesc}
              onChange={(e) => setDivDesc(e.target.value)}
              placeholder="وصف مختصر لأهداف القسم أو المنهج (اختياري)..."
              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2.5 font-bold hover:bg-[#13294b] disabled:opacity-60"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>إنشاء القسم وتوريث كل المميزات</span>
            </button>
          </div>
        </form>

        {divisions.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {divisions.map((d) => {
              const enabledCount = getEnabledFeaturesCount(settings, `div:${d.id}`);
              const joinUrl = `${getShareableAppOrigin()}/?register=1&division=${encodeURIComponent(d.id)}`;
              const isExternalVisible = d.showOnExternalHome !== false;
              return (
                <div
                  key={d.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-white dark:bg-slate-900/40"
                  style={{ borderRightWidth: '4px', borderRightColor: d.color || '#0A192F' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{d.icon}</span>
                        <span>{d.name}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {d.stageFilter || 'كل المراحل'}
                        {d.gradeFilter ? ` · ${d.gradeFilter}` : ''}
                        {d.subjectFilter ? ` · ${d.subjectFilter}` : ''} · كود:{' '}
                        <span className="font-mono font-bold text-[#C89B3C]">{d.joinCode}</span>
                      </p>
                    </div>
                    <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-bold tabular-nums shrink-0">
                      {enabledCount} / {PLATFORM_FEATURE_CATALOG.length} ميزة
                    </span>
                  </div>
                  {d.description && <p className="text-slate-600 dark:text-slate-300">{d.description}</p>}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {onOpenDivisionWorkspace && (
                      <button
                        type="button"
                        onClick={() => onOpenDivisionWorkspace(d.id)}
                        className="rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
                      >
                        فتح مساحة القسم
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleToggleDivisionExternalHome(d.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold ${
                        isExternalVisible
                          ? 'border-emerald-300 bg-emerald-50/70 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                          : 'border-slate-300 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                      }`}
                    >
                      {isExternalVisible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{isExternalVisible ? 'ظاهر بالواجهة الخارجية' : 'مخفي عن الزوار'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextSafely(joinUrl);
                        notify(ok ? 'success' : 'info', ok ? 'تم نسخ رابط تسجيل القسم.' : joinUrl);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>رابط تسجيل القسم</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDivision(d.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 text-rose-600 px-2.5 py-1.5 font-semibold mr-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            لم تنشئ أقساماً مستقلة إضافية بعد — يمكنك إضافة أي قسم جديد (مثل: قسم طلاب المرحلة الابتدائية) وسيحصل على كل مميزات المنصة فوراً.
          </p>
        )}
      </div>

      {/* 2. Per-Section Feature Matrix (Turn ON / OFF any feature from Settings) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#C89B3C]" />
              <span>مصفوفة التحكم في الميزات لكل قسم (تفعيل / إلغاء من الإعدادات بره)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              كل المميزات مفعّلة افتراضياً لكل قسم جديد. اضغط على أي ميزة أمام أي قسم لإلغائها أو إعادة تشغيلها دون التأثير على باقي الأقسام.
            </p>
          </div>
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 text-xs">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'divisions', label: 'الأقسام المخصصة' },
                { id: 'stages', label: 'المراحل' },
                { id: 'diploma', label: 'الدبلومة التربوية' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setMatrixFilter(f.id)}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                  matrixFilter === f.id
                    ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37] shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200">
              <tr>
                <th className="p-3 font-bold min-w-[210px] sticky right-0 bg-slate-50 dark:bg-slate-900/90 z-10">
                  القسم / المرحلة / التخصص
                </th>
                {PLATFORM_FEATURE_CATALOG.map((feat) => (
                  <th key={feat.key} className="p-2.5 text-center font-bold whitespace-nowrap" title={feat.description}>
                    {feat.shortLabel}
                  </th>
                ))}
                <th className="p-2.5 text-center font-bold whitespace-nowrap">إعادة ضبط</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {matrixRows.map((row) => {
                const enabledCount = getEnabledFeaturesCount(settings, row.key);
                return (
                  <tr key={row.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/30">
                    <td className="p-3 sticky right-0 bg-white dark:bg-[#0D1B30] z-10 border-l border-slate-100 dark:border-slate-800">
                      <p className="font-bold text-slate-900 dark:text-white">{row.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {row.groupLabel} · {enabledCount}/{PLATFORM_FEATURE_CATALOG.length} مفعلة
                      </p>
                    </td>
                    {PLATFORM_FEATURE_CATALOG.map((feat) => {
                      const enabled = isFeatureEnabledForSection(settings, row.key, feat.key);
                      return (
                        <td key={feat.key} className="p-2 text-center">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleToggleFeature(row.key, feat.key)}
                            title={`${feat.label} — ${enabled ? 'مفعلة (اضغط للإلغاء)' : 'معطلة (اضغط للتفعيل)'}`}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                              enabled
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border border-slate-200 dark:border-slate-700 line-through'
                            }`}
                          >
                            {enabled ? 'مفعّل' : 'ملغي'}
                          </button>
                        </td>
                      );
                    })}
                    <td className="p-2 text-center">
                      {enabledCount < PLATFORM_FEATURE_CATALOG.length ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleEnableAllForSection(row.key)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C]/60 px-2 py-1 text-[10px] font-bold text-[#8A661B] dark:text-[#D4AF37]"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>تفعيل الكل</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-600 font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>كامل</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Custom Colleges Builder & External Homepage Publishing */}
      <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#C89B3C]" />
              <span>إدارة الكليات المخصصة (الأزهر وكل الكليات المصرية) والنشر على الواجهة الخارجية</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              أنشئ أي كلية جديدة (مثل: كلية التحاليل الطبية، أو أصول الدين، أو الشريعة، أو دار العلوم)، واختر ظهورها للزوار من بره في الصفحة الرئيسية برقم كود ورابط تسجيل مباشر.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#D4AF37] px-3 py-1 text-[11px] font-bold">
            <GraduationCap className="w-3.5 h-3.5" />
            <span>{customColleges.filter((c) => c.showOnExternalHome).length} منشورة خارجياً</span>
          </span>
        </div>

        <form
          onSubmit={handleCreateCustomCollege}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3 text-xs"
        >
          <p className="font-bold text-slate-800 dark:text-slate-100">
            إضافة كلية جديدة وربطها بالواجهة الخارجية:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold mb-1">اسم الكلية الجديدة *</label>
              <input
                type="text"
                required
                value={collegeName}
                onChange={(e) => setCollegeName(e.target.value)}
                placeholder="مثال: كلية التحاليل الطبية / أصول الدين"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">الجامعة التابعة</label>
              <select
                value={collegeUniversity}
                onChange={(e) => {
                  const val = e.target.value;
                  setCollegeUniversity(val);
                  if (val.includes('الأزهر')) {
                    setCollegeCategory('azhar');
                  } else if (/أهلية|خاصة|دولية|نيل|أكتوبر|مصر/i.test(val)) {
                    setCollegeCategory('private_national');
                  } else {
                    setCollegeCategory('egyptian_gov');
                  }
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                {universities.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">التصنيف</label>
              <select
                value={collegeCategory}
                onChange={(e) => setCollegeCategory(e.target.value as CollegeCategory)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
              >
                <option value="azhar">جامعة الأزهر الشريف</option>
                <option value="egyptian_gov">جامعة حكومية مصرية</option>
                <option value="private_national">أهلية / خاصة مصرية</option>
                <option value="diploma">دراسات عليا / دبلومة تربوية</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">
                {collegeCategory === 'azhar' || collegeUniversity.includes('الأزهر')
                  ? 'فرع جامعة الأزهر (بنين/بنات/أقاليم)'
                  : 'مقر / فرع الكلية (اختياري)'}
              </label>
              {collegeCategory === 'azhar' || collegeUniversity.includes('الأزهر') ? (
                <select
                  value={collegeCampus}
                  onChange={(e) => setCollegeCampus(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {AL_AZHAR_CAMPUSES.map((camp) => (
                    <option key={camp} value={camp}>
                      {camp}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={collegeCampus}
                  onChange={(e) => setCollegeCampus(e.target.value)}
                  placeholder="مثال: المقر الرئيسي"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <input
              type="text"
              value={collegeDesc}
              onChange={(e) => setCollegeDesc(e.target.value)}
              placeholder="نبذة مختصرة عن الكلية أو التخصصات المفتوحة..."
              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={collegeShowExternal}
                onChange={(e) => setCollegeShowExternal(e.target.checked)}
              />
              <span>إظهار الكلية للزوار على الواجهة الخارجية من بره</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2 font-bold hover:bg-[#13294b] disabled:opacity-60"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>حفظ ونشر الكلية</span>
            </button>
          </div>
        </form>

        {customColleges.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {customColleges.map((c) => {
              const meta = COLLEGE_CATEGORY_META[c.category] || COLLEGE_CATEGORY_META.egyptian_gov;
              const colJoinUrl = `${getShareableAppOrigin()}/?register=1&college=${encodeURIComponent(c.id)}`;
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 bg-white dark:bg-slate-900/40"
                  style={{ borderRightWidth: '4px', borderRightColor: c.color || '#0A192F' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                        <span>{c.icon}</span>
                        <span>{c.name}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {c.universityName}
                        {c.campusBranch ? ` · ${c.campusBranch}` : ''} · كود:{' '}
                        <span className="font-mono font-bold text-[#C89B3C]">{c.joinCode}</span>
                      </p>
                    </div>
                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-bold shrink-0 ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                  </div>
                  {c.description && <p className="text-slate-600 dark:text-slate-300">{c.description}</p>}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleToggleCollegeExternal(c.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-semibold ${
                        c.showOnExternalHome
                          ? 'border-emerald-300 bg-emerald-50/70 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
                          : 'border-slate-300 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                      }`}
                    >
                      {c.showOnExternalHome ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{c.showOnExternalHome ? 'ظاهرة من بره' : 'مخفية عن الواجهة'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextSafely(colJoinUrl);
                        notify(ok ? 'success' : 'info', ok ? 'تم نسخ رابط تسجيل الكلية.' : colJoinUrl);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-semibold"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>نسخ رابط التسجيل</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleDeleteCollege(c.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 text-rose-600 px-2.5 py-1.5 font-semibold mr-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. Egyptian Universities, Al-Azhar All Campuses/Faculties, and Egyptian Faculties Registry */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-display font-bold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#C89B3C]" />
              <span>
                جامعات الأزهر الشريف وكلياتها + الجامعات والكليات المصرية ({universities.length} جامعة · {faculties.length} كلية)
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تشمل المنصة جميع أفرع جامعة الأزهر الشريف (بنين وبنات القاهرة والوجه البحري والصعيد) وكلياتها الـ {AL_AZHAR_FACULTIES.length} بالإضافة إلى جميع الكليات الحكومية والأهلية والخاصة المصرية.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#D4AF37] px-3 py-1 text-[11px] font-bold">
            <GraduationCap className="w-3.5 h-3.5" />
            <span>جمهورية مصر العربية + الأزهر الشريف</span>
          </span>
        </div>

        {/* Al-Azhar All Campuses & Faculties showcase */}
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2.5 text-xs">
          <p className="font-bold text-emerald-900 dark:text-emerald-200">
            أفرع جامعة الأزهر الشريف المدرجة بالكامل ({AL_AZHAR_CAMPUSES.length} قطاعات / {AL_AZHAR_FACULTIES.length} كلية أزهرية):
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {AL_AZHAR_CAMPUSES.map((camp) => (
              <div
                key={camp}
                className="rounded-lg bg-white/90 dark:bg-slate-900/70 border border-emerald-200/80 dark:border-emerald-900 px-2.5 py-1.5 font-semibold text-emerald-900 dark:text-emerald-200"
              >
                • {camp}
              </div>
            ))}
          </div>
        </div>

        {/* Universities list */}
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
            الجامعات المصرية المعتمدة ({universities.length}):
          </p>
          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 rounded-xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800">
            {universities.map((u) => (
              <span
                key={u}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold"
              >
                <span>{u}</span>
                {universities.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveUniversity(u)}
                    className="text-slate-400 hover:text-rose-500"
                    title="إزالة"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={newUnivName}
              onChange={(e) => setNewUnivName(e.target.value)}
              placeholder="إضافة جامعة مصرية أخرى (مثال: جامعة 6 أكتوبر / جامعة النهضة)..."
              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAddEgyptianUniversity()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-4 py-2 font-bold"
            >
              <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>إضافة جامعة مصرية</span>
            </button>
          </div>
        </div>

        {/* Faculties list */}
        <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
            كليات الجامعات والأزهر الشريف المتاحة للطلاب عند التسجيل ({faculties.length}):
          </p>
          <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-2 rounded-xl bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800">
            {faculties.map((f) => (
              <span
                key={f}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold"
              >
                <span>{f}</span>
                {faculties.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveFaculty(f)}
                    className="text-slate-400 hover:text-rose-500"
                    title="إزالة"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              type="text"
              value={newFacultyName}
              onChange={(e) => setNewFacultyName(e.target.value)}
              placeholder="إضافة كلية مصرية جديدة لقائمة الاختيار (مثال: كلية التكنولوجيا الحيوية)..."
              className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleAddEgyptianFaculty()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-4 py-2 font-bold"
            >
              <Save className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>إضافة كلية للقائمة</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

