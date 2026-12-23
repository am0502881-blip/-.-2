import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeftRight,
  ArrowUpCircle,
  Award,
  BookOpen,
  Check,
  Copy,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileDown,
  Link2,
  Lock,
  MessageCircle,
  Play,
  Plus,
  Printer,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { VoiceMicButton } from './VoiceMicButton';
import { computeInviteHash, getAuthHeader } from '../lib/firebase';
import {
  copyTextSafely,
  formatUserError,
  getShareableAppOrigin,
  safeParseJsonResponse,
} from '../lib/clipboard';
import {
  buildDiplomaInviteWhatsAppMessage,
  buildPortalInviteWhatsAppMessage,
  buildUnifiedParentReportMessage,
  buildWhatsAppUrl,
  formatWhatsAppPhoneValidationError,
  getTeacherSenderWhatsAppPhone,
  isRealWhatsAppPhone,
  normalizeEgyptPhoneForWhatsApp,
} from '../lib/whatsapp';
import type {
  AssistantTeacher,
  AttendanceRecord,
  DiplomaAdminAccessMode,
  DiplomaAdminPermission,
  DiplomaCohort,
  DiplomaDepartment,
  DiplomaMember,
  DiplomaMemberRole,
  DiplomaTrack,
  Evaluation,
  ExamAttempt,
  Group,
  GroupLeaderboardEntry,
  HomeworkSubmission,
  JoinRequest,
  Payment,
  PlatformSettings,
  PointReward,
  PrivateNote,
  RewardRedemption,
  RewardStoreItem,
  StageType,
  Student,
  StudentAchievementState,
  TeacherPermission,
  VideoLesson,
  VideoWatchProgress,
} from '../types';
import { ALL_GRADES, GRADES_BY_STAGE, STAGES, SUBJECTS, SYSTEMS } from '../types';
import {
  addPrivateNote,
  approveJoinRequestAutomatically,
  archiveOrDeleteStudent,
  changeStudentTrackAsOwner,
  createDiplomaInvite,
  deduplicateExistingStudents,
  deleteGroupById,
  ensureAllSubjectGroupsSeeded,
  ensureStudentDirectInviteLink,
  findDuplicateStudentGroups,
  findMatchingGroup,
  findOrCreateSubjectGroups,
  generateAccessCode,
  getStudentConsecutiveAbsences,
  getStudentPrivateNotes,
  getStudentReferralCode,
  lookupStudentAccountIdentity,
  makeId,
  promoteUserToAdminAsOwner,
  rolloverStudentsAcademicYear,
  saveGroup,
  saveStudentWithInvites,
  updateJoinRequestStatus,
} from '../services/platformService';
import { StudentQRCardModal } from './QRScannerModal';
import { StudentIdCardsModal } from './StudentIdCardsModal';
import { GradePromotionModal } from './GradePromotionModal';
import { ParentQuickLinkModal } from './ParentQuickLinkModal';
import { ConfirmModal } from './TeacherBrand';
import { ExcellenceLeaderboardPanel } from './ExcellenceLeaderboardPanel';
import { DIPLOMA_PERMISSION_LABELS } from './diploma/diplomaTypes';

interface StudentsGroupsViewProps {
  students: Student[];
  groups: Group[];
  attendance: AttendanceRecord[];
  evaluations: Evaluation[];
  payments: Payment[];
  attempts: ExamAttempt[];
  joinRequests?: JoinRequest[];
  achievementsList?: StudentAchievementState[];
  pointRewards?: PointReward[];
  groupLeaderboard?: GroupLeaderboardEntry[];
  rewardStoreItems?: RewardStoreItem[];
  rewardRedemptions?: RewardRedemption[];
  subjects?: string[];
  settings?: PlatformSettings;
  diplomaTracks?: DiplomaTrack[];
  diplomaCohorts?: DiplomaCohort[];
  diplomaDepartments?: DiplomaDepartment[];
  diplomaMembers?: DiplomaMember[];
  assistants?: AssistantTeacher[];
  videoLessons?: VideoLesson[];
  videoProgress?: VideoWatchProgress[];
  homeworkSubmissions?: HomeworkSubmission[];
  isOwner?: boolean;
  initialAddStudent?: boolean;
  initialTab?: 'students' | 'groups' | 'join_requests' | 'excellence';
  subAction?: string;
  subActionNonce?: number;
  readOnlyDemo?: boolean;
  onOpenStudentRunner?: (
    student: Student,
    tab?: 'dashboard' | 'exams_training' | 'library_activities' | 'achievements'
  ) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const ALL_DIPLOMA_PERMS_SG: DiplomaAdminPermission[] = [
  'sources',
  'exams',
  'tasks',
  'notices',
  'qna',
  'practicum',
  'content_approval',
  'students_manage',
  'dept_reports',
  'curriculum_manage',
  'videos_whiteboard',
  'competitions_manage',
  'admins_manage',
];

type PromoteExpiryPresetSG = 'permanent' | '7d' | '14d' | '30d' | 'custom';

function computeAdminExpiryIsoSG(preset: PromoteExpiryPresetSG, customDate: string): string | null {
  if (preset === 'permanent') return null;
  if (preset === 'custom') {
    if (!customDate.trim()) return null;
    const d = new Date(`${customDate.trim()}T23:59:59.000Z`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const days = preset === '7d' ? 7 : preset === '14d' ? 14 : 30;
  return new Date(Date.now() + days * 86400000).toISOString();
}

const CENTER_PERM_OPTIONS_SG: Array<{ id: TeacherPermission; label: string }> = [
  { id: 'students', label: 'الطلاب والمجموعات' },
  { id: 'attendance', label: 'الحضور والجدول' },
  { id: 'payments', label: 'المدفوعات' },
  { id: 'exams', label: 'الامتحانات وبنك الأسئلة' },
  { id: 'library', label: 'المكتبة والملفات' },
  { id: 'announcements', label: 'الإعلانات' },
  { id: 'settings', label: 'المزامنة والتدقيق' },
  { id: 'teacher_diploma', label: 'الدبلومة والكليات (مقيّد)' },
];

export const StudentsGroupsView: React.FC<StudentsGroupsViewProps> = ({
  students,
  groups,
  attendance,
  evaluations,
  payments,
  attempts,
  joinRequests = [],
  achievementsList = [],
  pointRewards = [],
  groupLeaderboard = [],
  rewardStoreItems = [],
  rewardRedemptions = [],
  subjects,
  settings,
  diplomaTracks = [],
  diplomaCohorts = [],
  diplomaDepartments = [],
  diplomaMembers = [],
  assistants = [],
  videoLessons = [],
  videoProgress = [],
  homeworkSubmissions = [],
  isOwner = false,
  initialAddStudent = false,
  initialTab,
  subAction,
  subActionNonce,
  readOnlyDemo = false,
  onOpenStudentRunner,
  onRefresh,
  notify,
}) => {
  const teacherSenderPhone = getTeacherSenderWhatsAppPhone(settings);
  const subjectOptions = subjects && subjects.length > 0 ? subjects : SUBJECTS;
  const [tab, setTab] = useState<'students' | 'groups' | 'join_requests' | 'excellence'>(
    initialTab || 'students'
  );
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [studentDirectLinks, setStudentDirectLinks] = useState<Record<string, string>>({});

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let active = true;
    const buildLinks = async () => {
      const origin = getShareableAppOrigin();
      const pairs = await Promise.all(
        students.map(async (s) => {
          const phoneOrId = s.studentPhone?.trim() || s.parentPhone?.trim() || s.id;
          const code = s.studentCode || s.id;
          const hash = await computeInviteHash(phoneOrId, code);
          return [s.id, `${origin}/?portal=${hash}&role=student`] as const;
        })
      );
      if (active) {
        setStudentDirectLinks(Object.fromEntries(pairs));
      }
    };
    void buildLinks();
    return () => {
      active = false;
    };
  }, [students]);

  const handleCopyStudentDirectLink = async (s: Student) => {
    if (readOnlyDemo) {
      const demoUrl = studentDirectLinks[s.id] || `${getShareableAppOrigin()}/?register=1`;
      const copied = await copyTextSafely(demoUrl);
      notify(
        copied ? 'success' : 'info',
        copied
          ? `تم نسخ رابط عرض نموذجي للطالب ${s.fullName}.`
          : 'تعذر النسخ التلقائي — يمكنك نسخ الرابط من بطاقة الطالب.'
      );
      return;
    }
    try {
      const { url } = await ensureStudentDirectInviteLink(s);
      const copied = await copyTextSafely(url);
      notify(
        copied ? 'success' : 'info',
        copied
          ? `تم نسخ الرابط الشخصي للتسجيل السريع الخاص بالطالب ${s.fullName}.`
          : 'تم تجهيز الرابط الشخصي للطالب — تعذر النسخ التلقائي في هذا المتصفح.'
      );
    } catch {
      const fallback = studentDirectLinks[s.id];
      if (fallback) {
        const copied = await copyTextSafely(fallback);
        notify('info', copied ? 'تم نسخ رابط الطالب الشخصي.' : 'تعذر نسخ رابط الطالب تلقائياً.');
      } else {
        notify('error', 'تعذر نسخ رابط الطالب.');
      }
    }
  };
  const [qrStudent, setQrStudent] = useState<Student | null>(null);
  const [idCardsModalOpen, setIdCardsModalOpen] = useState(false);
  const [radarOpen, setRadarOpen] = useState(true);
  const [radarSeverityFilter, setRadarSeverityFilter] = useState<'all' | 'high' | 'medium'>('all');
  const [rolloverConfirmOpen, setRolloverConfirmOpen] = useState(false);
  const [gradePromotionOpen, setGradePromotionOpen] = useState(false);
  const [parentLinksOpen, setParentLinksOpen] = useState(false);
  const [draftingReport, setDraftingReport] = useState(false);
  const [aiReportDraft, setAiReportDraft] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStage, setFilterStage] = useState('');
  const [filterGrade, setFilterGrade] = useState('');
  const [filterSubject, setFilterSubject] = useState('');
  const [filterGroup, setFilterGroup] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [groupSubjectFilter, setGroupSubjectFilter] = useState('');
  const [seedingGroups, setSeedingGroups] = useState(false);
  const [approvingReqId, setApprovingReqId] = useState<string | null>(null);
  const [approvedStudentModal, setApprovedStudentModal] = useState<{
    student: Student;
    studentCode: string;
    directCodeUrl: string;
    directPortalUrl: string;
    autoLinkedUid: boolean;
    createdGroupsCount: number;
    phone: string;
    senderPhone: string;
    message: string;
  } | null>(null);

  // Student Modal State
  const [studentModalOpen, setStudentModalOpen] = useState(initialAddStudent);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [fullName, setFullName] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [stage, setStage] = useState<StageType>('المرحلة الإعدادية');
  const [grade, setGrade] = useState(GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
  const [system, setSystem] = useState<string>('التربية والتعليم');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['اللغة العربية']);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [monthlyFee, setMonthlyFee] = useState<number>(250);
  const [enrolledAt, setEnrolledAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Student Profile Drawer
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);
  const [privateNotes, setPrivateNotes] = useState<PrivateNote[]>([]);
  const [newPrivateNote, setNewPrivateNote] = useState('');
  const [followUpPlanText, setFollowUpPlanText] = useState('');
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  // Confirm Archive/Delete Student (Owner Only)
  const [deleteTarget, setDeleteTarget] = useState<{ student: Student; mode: 'archive' | 'delete' } | null>(null);

  // Deduplication & Owner-Only Track Change
  const duplicateGroups = useMemo(() => findDuplicateStudentGroups(students), [students]);
  const [deduplicating, setDeduplicating] = useState(false);
  const [trackChangeTarget, setTrackChangeTarget] = useState<Student | null>(null);
  const [tcStage, setTcStage] = useState<StageType>('المرحلة الإعدادية');
  const [tcGrade, setTcGrade] = useState<string>(GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
  const [tcSystem, setTcSystem] = useState<string>('التربية والتعليم');
  const [tcSubjects, setTcSubjects] = useState<string[]>(['اللغة العربية']);
  const [tcDiplomaDept, setTcDiplomaDept] = useState<string>('');
  const [tcSaving, setTcSaving] = useState(false);

  const openTrackChangeModal = (s: Student) => {
    if (!isOwner) {
      notify('error', 'تغيير مسار الطالب متاح لحساب المالك الرئيسي فقط.');
      return;
    }
    setTrackChangeTarget(s);
    const curStage = (STAGES.includes(s.stage as StageType)
      ? s.stage
      : 'المرحلة الإعدادية') as StageType;
    setTcStage(curStage);
    setTcGrade(s.grade || (GRADES_BY_STAGE[curStage] || ALL_GRADES)[0]);
    setTcSystem(s.system || 'التربية والتعليم');
    setTcSubjects(s.subjects && s.subjects.length > 0 ? s.subjects : [subjectOptions[0]]);
    setTcDiplomaDept('');
  };

  // Owner-Only Promote Student to Admin Modal
  const [promoteStudentTarget, setPromoteStudentTarget] = useState<Student | null>(null);
  const [promoteLookup, setPromoteLookup] = useState<{
    loading: boolean;
    uid: string;
    email: string;
    source?: string;
    existingTeacher?: AssistantTeacher | null;
    existingDiplomaMember?: DiplomaMember | null;
  }>({ loading: false, uid: '', email: '' });
  const [promoteScopeMode, setPromoteScopeMode] = useState<'diploma' | 'center' | 'both'>('diploma');
  const [promoteDiplomaRole, setPromoteDiplomaRole] = useState<DiplomaMemberRole>('dept_admin');
  const [promoteDiplomaAccessMode, setPromoteDiplomaAccessMode] =
    useState<DiplomaAdminAccessMode>('scoped');
  const [promoteTrackId, setPromoteTrackId] = useState('');
  const [promoteDeptId, setPromoteDeptId] = useState('');
  const [promoteCohortId, setPromoteCohortId] = useState('');
  const [promoteDiplomaPerms, setPromoteDiplomaPerms] = useState<DiplomaAdminPermission[]>([
    'sources',
    'exams',
    'tasks',
    'notices',
    'qna',
  ]);
  const [promoteCenterPerms, setPromoteCenterPerms] = useState<TeacherPermission[]>([
    'students',
    'attendance',
    'exams',
    'library',
  ]);
  const [promoteCenterStages, setPromoteCenterStages] = useState<string[]>([]);
  const [promoteCenterDivIds, setPromoteCenterDivIds] = useState<string[]>([]);
  const [promoteExpiryPreset, setPromoteExpiryPreset] =
    useState<PromoteExpiryPresetSG>('permanent');
  const [promoteCustomExpiryDate, setPromoteCustomExpiryDate] = useState('');
  const [promoteSaving, setPromoteSaving] = useState(false);
  const [promoteInviteResult, setPromoteInviteResult] = useState<{
    code: string;
    link: string;
    message: string;
    phone: string;
  } | null>(null);

  const openPromoteAdminModal = async (s: Student) => {
    if (!isOwner) {
      notify('error', 'تعيين الطالب لرتبة أدمن متاح لحساب المالك الرئيسي فقط.');
      return;
    }
    setPromoteStudentTarget(s);
    setPromoteInviteResult(null);
    setPromoteScopeMode('diploma');
    setPromoteDiplomaRole('dept_admin');
    setPromoteDiplomaAccessMode('scoped');
    setPromoteTrackId(diplomaTracks[0]?.id || '');
    setPromoteDeptId(diplomaDepartments[0]?.id || '');
    setPromoteCohortId(diplomaCohorts[0]?.id || '');
    setPromoteDiplomaPerms(['sources', 'exams', 'tasks', 'notices', 'qna']);
    setPromoteExpiryPreset('permanent');
    setPromoteCustomExpiryDate('');
    setPromoteCenterPerms(['students', 'attendance', 'exams', 'library']);
    setPromoteCenterStages(s.stage ? [s.stage] : []);
    setPromoteCenterDivIds([]);
    setPromoteLookup({ loading: true, uid: '', email: '' });
    try {
      const res = await lookupStudentAccountIdentity(s, joinRequests, diplomaMembers, assistants);
      setPromoteLookup({
        loading: false,
        uid: res.uid || '',
        email: res.email || '',
        source: res.source,
        existingTeacher: res.existingTeacher,
        existingDiplomaMember: res.existingDiplomaMember,
      });
      if (res.existingDiplomaMember) {
        if (res.existingDiplomaMember.role !== 'member') {
          setPromoteDiplomaRole(res.existingDiplomaMember.role);
        }
        setPromoteDiplomaAccessMode(res.existingDiplomaMember.adminAccessMode || 'scoped');
        if (res.existingDiplomaMember.trackId) setPromoteTrackId(res.existingDiplomaMember.trackId);
        if (res.existingDiplomaMember.departmentId) setPromoteDeptId(res.existingDiplomaMember.departmentId);
        if (res.existingDiplomaMember.cohortId) setPromoteCohortId(res.existingDiplomaMember.cohortId);
        if (res.existingDiplomaMember.adminAccessMode === 'full_diploma_director') {
          setPromoteDiplomaPerms(ALL_DIPLOMA_PERMS_SG);
        } else if (res.existingDiplomaMember.adminPermissions?.length) {
          setPromoteDiplomaPerms(res.existingDiplomaMember.adminPermissions);
        }
        if (res.existingDiplomaMember.adminExpiresAt) {
          setPromoteExpiryPreset('custom');
          setPromoteCustomExpiryDate(res.existingDiplomaMember.adminExpiresAt.slice(0, 10));
        }
      }
      if (res.existingTeacher) {
        if (Array.isArray(res.existingTeacher.permissions)) {
          setPromoteCenterPerms(res.existingTeacher.permissions as TeacherPermission[]);
        }
        if (Array.isArray(res.existingTeacher.scopedStages)) {
          setPromoteCenterStages(res.existingTeacher.scopedStages);
        }
        if (Array.isArray(res.existingTeacher.scopedDivisionIds)) {
          setPromoteCenterDivIds(res.existingTeacher.scopedDivisionIds);
        }
        if (res.existingDiplomaMember && res.existingTeacher) {
          setPromoteScopeMode('both');
        } else if (res.existingTeacher) {
          setPromoteScopeMode('center');
        }
      }
    } catch {
      setPromoteLookup({ loading: false, uid: '', email: '' });
    }
  };

  // Group Modal State
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [grpName, setGrpName] = useState('');
  const [grpStage, setGrpStage] = useState<StageType>('المرحلة الإعدادية');
  const [grpGrade, setGrpGrade] = useState(GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
  const [grpSystem, setGrpSystem] = useState<string>('التربية والتعليم');
  const [grpSubject, setGrpSubject] = useState<string>('اللغة العربية');
  const [grpFee, setGrpFee] = useState<number>(250);
  const [grpSchedule, setGrpSchedule] = useState('');
  const [grpColor, setGrpColor] = useState('#0A192F');
  const [grpStatus, setGrpStatus] = useState<'active' | 'paused'>('active');
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<Group | null>(null);

  const autoMatchGroups = (nextGrade: string, nextSystem: string, nextSubjects: string[]) => {
    const matchedIds: string[] = [];
    let suggestedFee = 0;
    for (const subj of nextSubjects) {
      const m = findMatchingGroup(groups, nextGrade, nextSystem, subj);
      if (m && !matchedIds.includes(m.id)) {
        matchedIds.push(m.id);
        suggestedFee += Number(m.monthlyFee) || 0;
      }
    }
    setSelectedGroupIds(matchedIds);
    if (suggestedFee > 0) setMonthlyFee(suggestedFee);
  };

  const openNewStudent = () => {
    setEditingStudent(null);
    setFullName('');
    setStudentPhone('');
    setParentName('');
    setParentPhone('');
    const defStage: StageType = 'المرحلة الإعدادية';
    const defGrade = GRADES_BY_STAGE[defStage][0];
    const defSystem = 'التربية والتعليم';
    const defSubjects = ['اللغة العربية'];
    setStage(defStage);
    setGrade(defGrade);
    setSystem(defSystem);
    setSelectedSubjects(defSubjects);
    autoMatchGroups(defGrade, defSystem, defSubjects);
    setEnrolledAt(new Date().toISOString().slice(0, 10));
    setNotes('');
    setStudentModalOpen(true);
  };

  const openEditStudent = (s: Student) => {
    setEditingStudent(s);
    setFullName(s.fullName);
    setStudentPhone(s.studentPhone || '');
    setParentName(s.parentName);
    setParentPhone(s.parentPhone);
    setStage((s.stage as StageType) || 'المرحلة الإعدادية');
    setGrade(s.grade);
    setSystem(s.system);
    setSelectedSubjects(s.subjects || []);
    setSelectedGroupIds(s.groupIds || []);
    setMonthlyFee(s.monthlyFee || 250);
    setEnrolledAt(s.enrolledAt);
    setNotes(s.notes || '');
    setStudentModalOpen(true);
  };

  const handleSubjectToggle = (subj: string) => {
    const exists = selectedSubjects.includes(subj);
    const updated = exists
      ? selectedSubjects.filter((item) => item !== subj)
      : [...selectedSubjects, subj];
    if (updated.length === 0) return;
    setSelectedSubjects(updated);
    if (!editingStudent) {
      autoMatchGroups(grade, system, updated);
    } else {
      const matched = findMatchingGroup(groups, grade, system, subj);
      if (matched) {
        if (!exists) {
          setSelectedGroupIds((prev) => (prev.includes(matched.id) ? prev : [...prev, matched.id]));
        } else {
          setSelectedGroupIds((prev) => prev.filter((id) => id !== matched.id));
        }
      }
    }
  };

  const handleGroupToggle = (grpId: string) => {
    if (selectedGroupIds.includes(grpId)) {
      setSelectedGroupIds(selectedGroupIds.filter((id) => id !== grpId));
    } else {
      // Prevent duplicate enrollment in same group
      setSelectedGroupIds([...selectedGroupIds, grpId]);
    }
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط دون حفظ.');
      return;
    }
    const isDiplomaStage = stage === 'الدبلومة التربوية (التربوي)';
    if (fullName.trim().length < 2 || (!isDiplomaStage && parentName.trim().length < 2)) {
      notify(
        'error',
        isDiplomaStage
          ? 'يرجى إدخال اسم الطالب الكامل (حرفين على الأقل).'
          : 'يرجى إدخال اسم الطالب واسم ولي الأمر (حرفين على الأقل لكل منهما).'
      );
      return;
    }
    if (selectedSubjects.length === 0 && selectedGroupIds.length === 0) {
      notify('error', 'يرجى اختيار مادة دراسية أو مجموعة واحدة على الأقل للطالب.');
      return;
    }
    const resolvedParentName =
      parentName.trim().length >= 2 ? parentName.trim() : fullName.trim();
    const resolvedParentPhone = parentPhone.trim() || studentPhone.trim();
    setSaving(true);
    try {
      const { matchedGroups, createdGroups } = await findOrCreateSubjectGroups({
        groups,
        stage,
        grade,
        system,
        subjects: selectedSubjects,
        defaultMonthlyFee: Number(monthlyFee) || 250,
        persistMissing: true,
      });
      const finalGroupIds = Array.from(
        new Set([...selectedGroupIds, ...matchedGroups.map((g) => g.id)])
      );
      if (finalGroupIds.length === 0) {
        notify('error', 'يرجى اختيار مجموعة واحدة على الأقل للطالب.');
        setSaving(false);
        return;
      }
      const payload: Student = {
        id: editingStudent ? editingStudent.id : makeId('stu'),
        fullName: fullName.trim(),
        studentPhone: studentPhone.trim(),
        parentName: resolvedParentName,
        parentPhone: resolvedParentPhone,
        stage,
        grade,
        system,
        subjects: selectedSubjects,
        groupIds: finalGroupIds,
        monthlyFee: Number(monthlyFee) || 0,
        enrolledAt,
        notes: notes.trim(),
        studentCode: editingStudent?.studentCode || generateAccessCode('STU'),
        parentCode: editingStudent?.parentCode || generateAccessCode('PAR'),
        isArchived: editingStudent?.isArchived || false,
        createdAt: editingStudent?.createdAt || new Date().toISOString(),
      };
      const savedRes = await saveStudentWithInvites(payload, !editingStudent);
      const extraCreatedNote =
        createdGroups.length > 0
          ? ` (وتم إنشاء ${createdGroups.length} مجموعة مادة مخصصة تلقائياً)`
          : '';
      if (savedRes.mergedWithExisting) {
        notify(
          'info',
          `الطالب "${savedRes.student.fullName}" مسجل مسبقاً — تم تحديث ودمج البيانات في سجله الوحيد بنجاح (دون تكرار).` +
            extraCreatedNote
        );
      } else {
        notify(
          'success',
          (editingStudent
            ? 'تم تحديث بيانات الطالب وإلحاقه بمجموعات مواده بنجاح.'
            : 'تم تسجيل الطالب وإضافته تلقائياً لمجموعات مواده الدراسية بنجاح.') + extraCreatedNote
        );
      }
      setStudentModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ بيانات الطالب.'));
    } finally {
      setSaving(false);
    }
  };

  const openProfile = async (s: Student) => {
    setProfileStudent(s);
    setFollowUpPlanText(s.followUpPlan || '');
    try {
      const notesList = await getStudentPrivateNotes(s.id);
      setPrivateNotes(notesList);
    } catch {
      setPrivateNotes([]);
    }
  };

  const profileAnalytics = useMemo(() => {
    if (!profileStudent) return null;
    const stuAtt = attendance.filter((a) => a.studentId === profileStudent.id);
    const presentCount = stuAtt.filter((a) => a.status === 'present').length;
    const attPct = stuAtt.length > 0 ? Math.round((presentCount / stuAtt.length) * 100) : 100;
    const hwDoneCount = stuAtt.filter((a) => a.homework === 'done').length;
    const hwPct = stuAtt.length > 0 ? Math.round((hwDoneCount / stuAtt.length) * 100) : 100;

    const stuAttempts = attempts
      .filter((a) => a.studentId === profileStudent.id && a.status !== 'in_progress')
      .sort((a, b) => (a.submittedAt || a.startedAt).localeCompare(b.submittedAt || b.startedAt));

    const examTimeline = stuAttempts.map((a, idx) => {
      const pct = a.maxScore
        ? Math.round(((a.totalScore ?? a.objectiveScore ?? 0) / a.maxScore) * 100)
        : 0;
      const prev = idx > 0 ? stuAttempts[idx - 1] : null;
      const prevPct =
        prev && prev.maxScore
          ? Math.round(((prev.totalScore ?? prev.objectiveScore ?? 0) / prev.maxScore) * 100)
          : null;
      return {
        attempt: a,
        pct,
        delta: prevPct !== null ? pct - prevPct : null,
      };
    });

    const examAvgPct =
      examTimeline.length > 0
        ? Math.round(examTimeline.reduce((acc, item) => acc + item.pct, 0) / examTimeline.length)
        : 0;

    const lessonMap = new Map<string, { correct: number; total: number }>();
    const skillMap = new Map<string, { correct: number; total: number }>();
    for (const att of stuAttempts) {
      for (const qb of att.questionBreakdown || []) {
        if (qb.isCorrect === null) continue;
        if (qb.lesson) {
          const cur = lessonMap.get(qb.lesson) || { correct: 0, total: 0 };
          cur.total += 1;
          if (qb.isCorrect) cur.correct += 1;
          lessonMap.set(qb.lesson, cur);
        }
        if (qb.skill) {
          const cur = skillMap.get(qb.skill) || { correct: 0, total: 0 };
          cur.total += 1;
          if (qb.isCorrect) cur.correct += 1;
          skillMap.set(qb.skill, cur);
        }
      }
    }

    const lessons = Array.from(lessonMap.entries())
      .map(([name, v]) => ({ name, pct: Math.round((v.correct / Math.max(1, v.total)) * 100), ...v }))
      .sort((a, b) => a.pct - b.pct);
    const skills = Array.from(skillMap.entries())
      .map(([name, v]) => ({ name, pct: Math.round((v.correct / Math.max(1, v.total)) * 100), ...v }))
      .sort((a, b) => a.pct - b.pct);

    return { attPct, hwPct, examAvgPct, examTimeline, lessons, skills };
  }, [profileStudent, attendance, attempts]);

  const handleAutoSuggestFollowUp = () => {
    if (!profileStudent || !profileAnalytics) return;
    const weakLessons = profileAnalytics.lessons.filter((l) => l.pct < 70).map((l) => l.name);
    const weakSkills = profileAnalytics.skills.filter((s) => s.pct < 70).map((s) => s.name);
    const lines: string[] = [];
    if (weakLessons.length > 0) {
      lines.push(`• مراجعة مركزة وحل تدريبات إضافية على الدروس التالية: ${weakLessons.join('، ')}.`);
    }
    if (weakSkills.length > 0) {
      lines.push(`• تدريب عملي لتعزيز مهارات: ${weakSkills.join('، ')}.`);
    }
    if (profileAnalytics.attPct < 85) {
      lines.push(`• متابعة الانتظام في الحضور (نسبة الحضور الحالية ${profileAnalytics.attPct}%).`);
    }
    if (profileAnalytics.hwPct < 80) {
      lines.push(`• الالتزام بتسليم الواجبات المنزلية في موعدها قبل كل حصة.`);
    }
    if (lines.length === 0) {
      lines.push('• الحفاظ على التفوق الحالي وتحدي الطالب بأسئلة مهارات عليا من بنك الأسئلة.');
    }
    setFollowUpPlanText(lines.join('\n'));
  };

  const handleSaveFollowUpPlan = async () => {
    if (!profileStudent) return;
    setSavingFollowUp(true);
    try {
      const updated: Student = {
        ...profileStudent,
        followUpPlan: followUpPlanText.trim(),
      };
      await saveStudentWithInvites(updated, false);
      setProfileStudent(updated);
      notify('success', 'تم حفظ خطة المتابعة ومزامنتها مع بوابة الطالب وولي الأمر.');
      await onRefresh();
    } catch {
      notify('error', 'تعذر حفظ خطة المتابعة.');
    } finally {
      setSavingFollowUp(false);
    }
  };

  const handleAddPrivateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileStudent || !newPrivateNote.trim()) return;
    try {
      const added = await addPrivateNote(profileStudent.id, newPrivateNote, 'ملاحظة سرية للمدرس');
      setPrivateNotes([added, ...privateNotes]);
      setNewPrivateNote('');
      notify('success', 'تم حفظ الملاحظة السرية (لا تظهر للطالب أو ولي الأمر).');
    } catch {
      notify('error', 'تعذر حفظ الملاحظة.');
    }
  };

  const exportStudentCsv = (s: Student) => {
    const stuAtt = attendance.filter((a) => a.studentId === s.id);
    const stuPay = payments.filter((p) => p.studentId === s.id);
    const stuExams = attempts.filter((a) => a.studentId === s.id);
    const lines = [
      `ملف الطالب,${s.fullName}`,
      `الصف,${s.grade}`,
      `النظام,${s.system}`,
      `المواد,${s.subjects.join(' / ')}`,
      `ولي الأمر,${s.parentName}`,
      `هاتف ولي الأمر,${s.parentPhone}`,
      `عدد سجلات الحضور,${stuAtt.length}`,
      `عدد الامتحانات,${stuExams.length}`,
      `إجمالي المدفوع,${stuPay.reduce((acc, p) => acc + p.paidAmount, 0)}`,
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `student-${s.fullName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const earlyWarningList = useMemo(() => {
    const active = students.filter((s) => !s.isArchived);
    const warnings: Array<{
      student: Student;
      severity: 'high' | 'medium';
      reasons: string[];
      consecutiveAbsences: number;
      latestExamPct: number | null;
      examDropPct: number;
      missedHomeworks: number;
      whatsappMessage: string;
    }> = [];

    for (const s of active) {
      const consecAbs = (s.groupIds && s.groupIds.length > 0 ? s.groupIds : ['']).reduce(
        (maxStreak, gid) =>
          Math.max(maxStreak, getStudentConsecutiveAbsences(s.id, gid, attendance).length),
        0
      );
      const stuAttempts = attempts
        .filter((a) => a.studentId === s.id && a.status !== 'in_progress' && (a.maxScore || 0) > 0)
        .sort((a, b) => (a.submittedAt || a.startedAt).localeCompare(b.submittedAt || b.startedAt));

      let latestExamPct: number | null = null;
      let examDropPct = 0;
      if (stuAttempts.length > 0) {
        const latest = stuAttempts[stuAttempts.length - 1];
        latestExamPct = Math.round(
          ((latest.totalScore ?? latest.objectiveScore ?? 0) / (latest.maxScore || 1)) * 100
        );
        if (stuAttempts.length >= 2) {
          const prevAttempts = stuAttempts.slice(0, -1);
          const prevAvg =
            prevAttempts.reduce(
              (acc, a) =>
                acc + ((a.totalScore ?? a.objectiveScore ?? 0) / Math.max(1, a.maxScore || 1)) * 100,
              0
            ) / prevAttempts.length;
          examDropPct = Math.round(prevAvg - latestExamPct);
        }
      }

      const recentAtt = attendance
        .filter((a) => a.studentId === s.id)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 6);
      const missedHomeworks = recentAtt.filter(
        (a) => a.homework === 'لم يتم' || a.homework === 'ناقص'
      ).length;

      const reasons: string[] = [];
      if (consecAbs >= 2) reasons.push(`غياب متتالي (${consecAbs} حصص)`);
      if (examDropPct >= 15) reasons.push(`تراجع درجات (${examDropPct}% عن المتوسط)`);
      if (latestExamPct !== null && latestExamPct < 55) {
        reasons.push(`درجة متدنية بالاختبار الأخير (${latestExamPct}%)`);
      }
      if (missedHomeworks >= 2) reasons.push(`تقصير في الواجبات (${missedHomeworks} مرات)`);

      if (reasons.length === 0) continue;

      const severity: 'high' | 'medium' =
        consecAbs >= 3 || reasons.length >= 2 || (latestExamPct !== null && latestExamPct < 45)
          ? 'high'
          : 'medium';

      const msgLines = [
        `تحية طيبة ولي أمر الطالب/ة ${s.fullName}،`,
        `متابعة من منصة الأستاذ أحمد أبو (رادار المتابعة المبكرة):`,
        ...reasons.map((r) => `• ${r}`),
        `نرجو المتابعة والتواصل لضمان سرعة تحسن مستوى الطالب قبل الاختبارات القادمة.`,
      ];

      warnings.push({
        student: s,
        severity,
        reasons,
        consecutiveAbsences: consecAbs,
        latestExamPct,
        examDropPct,
        missedHomeworks,
        whatsappMessage: msgLines.join('\n'),
      });
    }

    return warnings.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
      return b.reasons.length - a.reasons.length;
    });
  }, [students, attendance, attempts]);

  const filteredStudents = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return students.filter((s) => {
      if (!showArchived && s.isArchived) return false;
      if (showArchived && !s.isArchived) return false;
      if (filterStage && s.stage !== filterStage) return false;
      if (filterGrade && s.grade !== filterGrade) return false;
      if (filterSubject && !s.subjects.includes(filterSubject)) return false;
      if (filterGroup && !s.groupIds.includes(filterGroup)) return false;
      if (term) {
        const hay = `${s.fullName} ${s.studentPhone || ''} ${s.parentName} ${s.parentPhone}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [students, searchTerm, filterStage, filterGrade, filterSubject, filterGroup, showArchived]);

  const openNewGroup = () => {
    setEditingGroup(null);
    setGrpName('');
    setGrpStage('المرحلة الإعدادية');
    setGrpGrade(GRADES_BY_STAGE['المرحلة الإعدادية'][0]);
    setGrpSystem('التربية والتعليم');
    setGrpSubject('اللغة العربية');
    setGrpFee(250);
    setGrpSchedule('');
    setGrpColor('#0A192F');
    setGrpStatus('active');
    setGroupModalOpen(true);
  };

  const openEditGroup = (g: Group) => {
    setEditingGroup(g);
    setGrpName(g.name);
    setGrpStage((g.stage as StageType) || 'المرحلة الإعدادية');
    setGrpGrade(g.grade);
    setGrpSystem(g.system);
    setGrpSubject(g.subject);
    setGrpFee(g.monthlyFee);
    setGrpSchedule(g.scheduleSummary || '');
    setGrpColor(g.color || '#0A192F');
    setGrpStatus(g.status);
    setGroupModalOpen(true);
  };

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'all') {
      setTab('students');
      setShowArchived(false);
    } else if (subAction === 'add') {
      setTab('students');
      openNewStudent();
    } else if (subAction === 'search') {
      setTab('students');
      setShowArchived(false);
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    } else if (subAction === 'profiles' || subAction === 'student_reports') {
      setTab('students');
      setShowArchived(false);
      const firstActive = students.find((s) => !s.isArchived);
      if (firstActive && subAction === 'profiles') {
        void openProfile(firstActive);
      } else if (subAction === 'student_reports' && !firstActive) {
        notify('info', 'أضف طلاباً أولاً لعرض وتصدير تقاريرهم التفصيلية.');
      } else if (subAction === 'student_reports' && firstActive) {
        void openProfile(firstActive);
      }
    } else if (subAction === 'join_requests') {
      setTab('join_requests');
    } else if (subAction === 'groups') {
      setTab('groups');
    } else if (subAction === 'add_group') {
      setTab('groups');
      openNewGroup();
    } else if (subAction === 'excellence') {
      setTab('excellence');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subAction, subActionNonce]);

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط دون حفظ.');
      return;
    }
    if (!grpName.trim()) {
      notify('error', 'يرجى إدخال اسم المجموعة.');
      return;
    }
    setSaving(true);
    try {
      const payload: Group = {
        id: editingGroup ? editingGroup.id : makeId('grp'),
        name: grpName.trim(),
        stage: grpStage,
        grade: grpGrade,
        system: grpSystem,
        subject: grpSubject,
        monthlyFee: Math.max(0, Number(grpFee) || 0),
        scheduleSummary: grpSchedule.trim(),
        color: grpColor,
        status: grpStatus,
        createdAt: editingGroup?.createdAt || new Date().toISOString(),
      };
      await saveGroup(payload);
      notify('success', 'تم حفظ بيانات المجموعة بنجاح.');
      setGroupModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'فشل حفظ المجموعة.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setTab('students')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'students'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            إدارة الطلاب ({students.filter((s) => !s.isArchived).length})
          </button>
          <button
            type="button"
            onClick={() => setTab('groups')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'groups'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            المجموعات ({groups.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('join_requests')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'join_requests'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            طلبات الانضمام ({joinRequests.filter((r) => r.status === 'pending').length})
          </button>
          <button
            type="button"
            onClick={() => setTab('excellence')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === 'excellence'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Trophy className="w-4 h-4 text-[#C89B3C]" />
            <span>نقاط التميز والصدارة</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'students' && (
            <>
              {onOpenStudentRunner && students.some((s) => !s.isArchived) && (
                <button
                  type="button"
                  onClick={() => {
                    const first =
                      filteredStudents[0] || students.find((st) => !st.isArchived);
                    if (first) onOpenStudentRunner(first);
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/25 text-[#0A192F] dark:text-[#D4AF37] px-3.5 py-2.5 text-xs font-bold hover:bg-amber-100/80 min-h-[44px]"
                >
                  <Play className="w-4 h-4 text-[#C89B3C]" />
                  <span>فتح صفحات كل الطلاب (تنقل سريع)</span>
                </button>
              )}
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setRolloverConfirmOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs font-semibold hover:border-[#C89B3C] min-h-[44px]"
                >
                  <ArrowUpCircle className="w-4 h-4 text-[#C89B3C]" />
                  <span>ترحيل العام الدراسي</span>
                </button>
              )}
              {students.some((s) => !s.isArchived) && (
                <button
                  type="button"
                  onClick={() => setGradePromotionOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C89B3C]/60 bg-amber-50/60 dark:bg-amber-950/20 text-[#0A192F] dark:text-[#FDE68A] px-3.5 py-2.5 text-xs font-bold hover:border-[#C89B3C] min-h-[44px] whitespace-nowrap"
                >
                  <ArrowUpCircle className="w-4 h-4 text-[#C89B3C]" />
                  <span>ترحيل صف محدد</span>
                </button>
              )}
              {students.some((s) => !s.isArchived) && (
                <button
                  type="button"
                  onClick={() => setParentLinksOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/70 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 px-3.5 py-2.5 text-xs font-bold hover:border-emerald-500 min-h-[44px] whitespace-nowrap"
                >
                  <Link2 className="w-4 h-4" />
                  <span>روابط أولياء الأمور</span>
                </button>
              )}
              {students.some((s) => !s.isArchived) && (
                <button
                  type="button"
                  onClick={() => setIdCardsModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#C89B3C]/60 bg-white dark:bg-slate-900 text-[#0A192F] dark:text-[#D4AF37] px-3.5 py-2.5 text-xs font-bold hover:border-[#C89B3C] min-h-[44px] whitespace-nowrap"
                >
                  <CreditCard className="w-4 h-4 text-[#C89B3C]" />
                  <span>طباعة كارنيهات QR (A4)</span>
                </button>
              )}
              <button
                type="button"
                onClick={openNewStudent}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-4 py-2.5 text-sm font-semibold transition-colors min-h-[44px] whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 text-[#D4AF37]" />
                <span>إضافة طالب جديد</span>
              </button>
            </>
          )}
          {tab === 'groups' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={seedingGroups}
                onClick={async () => {
                  if (readOnlyDemo) {
                    notify('info', 'وضع الاطلاع التجريبي — للعرض فقط دون تعديل.');
                    return;
                  }
                  setSeedingGroups(true);
                  try {
                    const res = await ensureAllSubjectGroupsSeeded(groups);
                    if (res.createdCount > 0) {
                      notify(
                        'success',
                        `تم توليد وتأمين ${res.createdCount} مجموعة مادة دراسية مستقلة (عربي / دراسات / تاريخ / تربوي) بنجاح.`
                      );
                      await onRefresh();
                    } else {
                      notify('info', 'جميع مجموعات المواد الدراسية المستقلة متوفرة ومفعلة بالفعل.');
                    }
                  } catch (err) {
                    notify('error', formatUserError(err, 'تعذر تحديث مجموعات المواد التلقائية.'));
                  } finally {
                    setSeedingGroups(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/25 text-[#0A192F] dark:text-[#D4AF37] px-3.5 py-2.5 text-xs font-bold hover:bg-amber-100/80 min-h-[44px] disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                <span>{seedingGroups ? 'جاري التجهيز...' : 'تأمين مجموعات كل المواد تلقائياً'}</span>
              </button>
              <button
                type="button"
                onClick={openNewGroup}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-4 py-2.5 text-sm font-semibold transition-colors min-h-[44px]"
              >
                <Plus className="w-4 h-4 text-[#D4AF37]" />
                <span>إنشاء مجموعة جديدة</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {tab === 'students' ? (
        <>
          {/* Search & Filters */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="بحث بالاسم أو هاتف الطالب أو ولي الأمر..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-9 pl-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
              />
            </div>

            <select
              value={filterStage}
              onChange={(e) => {
                setFilterStage(e.target.value);
                setFilterGrade('');
              }}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="">كل المراحل</option>
              {STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={filterGrade}
              onChange={(e) => setFilterGrade(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="">كل الصفوف</option>
              {(filterStage ? GRADES_BY_STAGE[filterStage as StageType] || ALL_GRADES : ALL_GRADES).map(
                (g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                )
              )}
            </select>

            <select
              value={filterSubject}
              onChange={(e) => setFilterSubject(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="">كل المواد</option>
              {subjectOptions.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>

            <select
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="">كل المجموعات</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              <span className="tabular-nums">النتائج المعروضة: {filteredStudents.length} طالب</span>
              <button
                type="button"
                disabled={filteredStudents.length === 0}
                onClick={() => {
                  const escapeCsv = (v: unknown) =>
                    `"${String(v ?? '').replace(/\r?\n/g, ' ').replace(/"/g, '""')}"`;
                  const headers = [
                    'الاسم الكامل',
                    'المرحلة',
                    'الصف',
                    'النظام',
                    'المواد',
                    'المجموعات',
                    'هاتف الطالب',
                    'ولي الأمر',
                    'هاتف ولي الأمر',
                    'الرسوم الشهرية',
                    'كود الدخول',
                    'الحالة',
                  ];
                  const rows = filteredStudents.map((stu) => {
                    const grpNames = stu.groupIds
                      .map((gid) => groups.find((g) => g.id === gid)?.name || '')
                      .filter(Boolean)
                      .join(' + ');
                    return [
                      stu.fullName,
                      stu.stage,
                      stu.grade,
                      stu.system,
                      (stu.subjects || []).join('، '),
                      grpNames,
                      stu.studentPhone || '',
                      stu.parentName || '',
                      stu.parentPhone || '',
                      stu.monthlyFee ?? '',
                      stu.studentCode || '',
                      stu.isArchived ? 'مؤرشف' : 'نشط',
                    ];
                  });
                  const csvContent = [
                    headers.map(escapeCsv).join(','),
                    ...rows.map((r) => r.map(escapeCsv).join(',')),
                  ].join('\n');
                  const blob = new Blob([`\uFEFF${csvContent}`], {
                    type: 'text/csv;charset=utf-8;',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `students_roster_${new Date().toISOString().slice(0, 10)}.csv`;
                  a.click();
                  URL.revokeObjectURL(url);
                  notify('success', `تم تصدير قائمة الطلاب (${filteredStudents.length} طالب) بصيغة CSV.`);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 font-bold disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير القائمة (CSV)</span>
              </button>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>عرض الطلاب المؤرشفين فقط</span>
            </label>
          </div>

          {/* Early Warning Radar */}
          {earlyWarningList.length > 0 && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-gradient-to-l from-rose-50/80 to-amber-50/40 dark:from-rose-950/30 dark:to-[#0D1B30] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-rose-600/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>رادار الإنذار المبكر لتراجع المستوى ({earlyWarningList.length} طلاب)</span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white tabular-nums">
                        {earlyWarningList.filter((w) => w.severity === 'high').length} أولوية قصوى
                      </span>
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      يرصد تلقائياً الغياب المتكرر، تراجع درجات الاختبارات (&ge;15%)، أو تراكم عدم أداء الواجبات.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={radarSeverityFilter}
                    onChange={(e) => setRadarSeverityFilter(e.target.value as 'all' | 'high' | 'medium')}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-semibold"
                  >
                    <option value="all">كل التنبيهات ({earlyWarningList.length})</option>
                    <option value="high">أولوية قصوى فقط ({earlyWarningList.filter((w) => w.severity === 'high').length})</option>
                    <option value="medium">متابعة متوسطة ({earlyWarningList.filter((w) => w.severity === 'medium').length})</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setRadarOpen((p) => !p)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-bold whitespace-nowrap"
                  >
                    {radarOpen ? 'طي الرادار' : 'عرض التنبيهات'}
                  </button>
                </div>
              </div>

              {radarOpen && (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {earlyWarningList
                    .filter((w) => radarSeverityFilter === 'all' || w.severity === radarSeverityFilter)
                    .slice(0, 9)
                    .map((w) => {
                      const targetPhone = w.student.parentPhone?.trim() || w.student.studentPhone?.trim() || '';
                      const hasValidWa = isRealWhatsAppPhone(targetPhone);
                      return (
                        <div
                          key={w.student.id}
                          className={`rounded-xl border p-3 bg-white dark:bg-[#0D1B30] space-y-2 ${
                            w.severity === 'high'
                              ? 'border-rose-300 dark:border-rose-800/70'
                              : 'border-amber-300 dark:border-amber-800/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {w.student.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {w.student.grade} · كود: <span className="font-mono">{w.student.studentCode}</span>
                              </p>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                                w.severity === 'high'
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                              }`}
                            >
                              {w.severity === 'high' ? 'إنذار عاجل' : 'متابعة مبكرة'}
                            </span>
                          </div>
                          <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                            {w.reasons.map((r, i) => (
                              <li key={i} className="flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                                <span>{r}</span>
                              </li>
                            ))}
                          </ul>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {hasValidWa ? (
                              <a
                                href={buildWhatsAppUrl(targetPhone, w.whatsappMessage)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>إبلاغ ولي الأمر واتساب</span>
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openEditStudent(w.student)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 text-amber-700 px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>استكمال رقم ولي الأمر</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openProfile(w.student)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap"
                            >
                              <Eye className="w-3 h-3" />
                              <span>ملف الطالب</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {duplicateGroups.length > 0 && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/25 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-900 dark:text-amber-200">
                    تم رصد {duplicateGroups.length} حالة تكرار سابقة لطلاب مسجلين بأكثر من سجل
                  </p>
                  <p className="text-amber-800/80 dark:text-amber-300/80 mt-0.5">
                    الأسماء: {duplicateGroups.map((g) => g.primary.fullName).join('، ')} — النظام يمنع أي تكرار جديد تلقائياً.
                  </p>
                </div>
              </div>
              {isOwner && (
                <button
                  type="button"
                  disabled={deduplicating}
                  onClick={async () => {
                    setDeduplicating(true);
                    try {
                      const res = await deduplicateExistingStudents(students);
                      notify(
                        'success',
                        `تم دمج ${res.mergedGroups} حالة تكرار وحذف ${res.removedCount} سجل مكرر — أصبح لكل طالب سجل واحد فقط.`
                      );
                      await onRefresh();
                    } catch (err) {
                      notify('error', formatUserError(err, 'تعذر دمج السجلات المكررة.'));
                    } finally {
                      setDeduplicating(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white px-4 py-2 text-xs font-bold disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{deduplicating ? 'جاري الدمج...' : 'دمج السجلات المكررة (سجل واحد لكل طالب)'}</span>
                </button>
              )}
            </div>
          )}

          {/* Students Table */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden">
            {filteredStudents.length === 0 ? (
              <div className="p-10 text-center">
                <Users className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-700 mb-3" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  لا يوجد طلاب مطابقون للبحث الحالي
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  يمكنك إضافة طالب جديد وسيتم ربطه تلقائياً بالمجموعة المناسبة لصفه ومادته.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-3 px-4 font-semibold">الطالب</th>
                      <th className="py-3 px-4 font-semibold">الصف والنظام</th>
                      <th className="py-3 px-4 font-semibold">المواد والمجموعات</th>
                      <th className="py-3 px-4 font-semibold">ولي الأمر والهاتف</th>
                      <th className="py-3 px-4 font-semibold">أكواد البوابة</th>
                      <th className="py-3 px-4 font-semibold text-left">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredStudents.map((s) => {
                      const stuGroups = groups.filter((g) => s.groupIds.includes(g.id));
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-900 dark:text-white">{s.fullName}</p>
                            {s.studentPhone && (
                              <p className="text-xs font-mono tabular-nums text-slate-500" dir="ltr">
                                {s.studentPhone}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                            <p className="font-medium">{s.grade}</p>
                            <p className="text-slate-400">{s.system}</p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                            <p className="font-medium">{s.subjects.join(' · ')}</p>
                            <p className="text-slate-400 truncate max-w-[220px]">
                              {stuGroups.map((g) => g.name).join(' · ') || 'غير محدد'}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <p className="text-slate-800 dark:text-slate-200">{s.parentName}</p>
                            <p className="font-mono tabular-nums text-slate-500" dir="ltr">
                              {s.parentPhone}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-1.5">
                              <span>طالب: {s.studentCode}</span>
                              {s.studentCode && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const codeUrl = `${getShareableAppOrigin()}/?code=${encodeURIComponent(s.studentCode || '')}`;
                                    const copied = await copyTextSafely(codeUrl);
                                    notify(
                                      copied ? 'success' : 'info',
                                      copied
                                        ? `تم نسخ رابط الدخول المباشر بالكود للطالب ${s.fullName}.`
                                        : `كود الطالب: ${s.studentCode}`
                                    );
                                  }}
                                  className="text-[#9A721C] dark:text-[#D4AF37] hover:underline font-sans text-[11px] font-bold"
                                  title="نسخ رابط الدخول المباشر بالكود"
                                >
                                  نسخ رابط الكود
                                </button>
                              )}
                            </div>
                            <div>ولي أمر: {s.parentCode}</div>
                            <div className="text-[11px] text-indigo-600 dark:text-indigo-400">
                              دعوة: {getStudentReferralCode(s)}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-end gap-1">
                              {onOpenStudentRunner && (
                                <button
                                  type="button"
                                  onClick={() => onOpenStudentRunner(s)}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0A192F] text-[#D4AF37] text-[11px] font-bold hover:bg-[#102A43] whitespace-nowrap"
                                  title="تشغيل صفحة الطالب وحل الامتحانات والتحديات من هاتفك"
                                >
                                  <Play className="w-3 h-3" />
                                  <span>صفحة الطالب</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleCopyStudentDirectLink(s)}
                                className="p-2 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                                title="نسخ الرابط الشخصي التلقائي لتسجيل الطالب"
                              >
                                <Link2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setQrStudent(s)}
                                className="p-2 rounded-lg text-[#C89B3C] hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                title="بطاقة الحضور QR"
                              >
                                <QrCode className="w-4 h-4" />
                              </button>
                              {(() => {
                                const targetPhone = s.studentPhone?.trim() || s.parentPhone?.trim() || '';
                                const targetRole: 'student' | 'parent' = s.studentPhone?.trim() ? 'student' : 'parent';
                                const targetCode = targetRole === 'student' ? s.studentCode || '' : s.parentCode || '';
                                const validWa = isRealWhatsAppPhone(targetPhone);
                                const waHref = validWa
                                  ? buildWhatsAppUrl(
                                      targetPhone,
                                      buildPortalInviteWhatsAppMessage({
                                        studentName: s.fullName,
                                        role: targetRole,
                                        phone: targetPhone,
                                        code: targetCode,
                                        portalUrl: getShareableAppOrigin(),
                                        directLink: studentDirectLinks[s.id],
                                        senderPhone: teacherSenderPhone,
                                      })
                                    )
                                  : '';
                                return validWa ? (
                                  <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-2 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                    title="إرسال الكود والرابط والشرح على واتساب مباشرة"
                                  >
                                    <MessageCircle className="w-4 h-4" />
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => openEditStudent(s)}
                                    className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                    title="رقم الواتساب ناقص أو غير مؤكد — اضغط لتعديله"
                                  >
                                    <MessageCircle className="w-4 h-4" />
                                  </button>
                                );
                              })()}
                              <button
                                type="button"
                                onClick={() => openProfile(s)}
                                className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="ملف الطالب الكامل"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditStudent(s)}
                                className="p-2 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                                title="تعديل بيانات الطالب"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              {isOwner && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void openPromoteAdminModal(s)}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold whitespace-nowrap"
                                    title="تعيين أو ترقية هذا الطالب لرتبة أدمن مباشرة من صفحته (للمالك فقط)"
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                    <span>تعيين كأدمن</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openTrackChangeModal(s)}
                                    className="p-2 rounded-lg text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/30"
                                    title="تغيير المسار التعليمي والصف (للمالك فقط)"
                                  >
                                    <ArrowLeftRight className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget({ student: s, mode: 'archive' })}
                                    className="p-2 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                    title="نقل للأرشيف (للمالك فقط)"
                                  >
                                    <Archive className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget({ student: s, mode: 'delete' })}
                                    className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                    title="حذف نهائي (للمالك فقط)"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : tab === 'excellence' ? (
        <ExcellenceLeaderboardPanel
          mode="teacher"
          groups={groups}
          students={students}
          achievementsList={achievementsList}
          pointRewards={pointRewards}
          groupLeaderboard={groupLeaderboard}
          rewardStoreItems={rewardStoreItems}
          rewardRedemptions={rewardRedemptions}
          onRefresh={onRefresh}
          notify={notify}
        />
      ) : tab === 'join_requests' ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-display font-bold">
                طلبات الانضمام الجديدة من بوابة التسجيل ({joinRequests.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                يمكن للطلاب الجدد التقديم عبر رابط التسجيل المباشر أو قبول الطلبات هنا وبالـمساعد الذكي.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const url = `${getShareableAppOrigin()}/?register=1`;
                const copied = await copyTextSafely(url);
                notify(
                  copied ? 'success' : 'info',
                  copied
                    ? 'تم نسخ رابط تسجيل طالب جديد المباشر.'
                    : 'تعذر النسخ التلقائي في المتصفح — يمكنك نسخ الرابط من صفحة الإعدادات.'
                );
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 text-[#0A192F] dark:text-[#D4AF37] px-3.5 py-2 text-xs font-bold whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>نسخ رابط تسجيل طالب جديد</span>
            </button>
          </div>
          {joinRequests.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              لا توجد طلبات انضمام مسجلة حتى الآن. شارك رابط التسجيل المباشر مع الطلاب الجدد لتظهر طلباتهم هنا فور إرسالها.
            </p>
          ) : (
            <div className="space-y-3">
              {joinRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{req.studentName}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-bold ${
                          req.status === 'approved'
                            ? 'text-emerald-600'
                            : req.status === 'rejected'
                            ? 'text-red-600'
                            : 'text-amber-600'
                        }`}
                      >
                        {req.status === 'approved' ? 'مقبول' : req.status === 'rejected' ? 'مرفوض' : 'بانتظار المراجعة'}
                      </span>
                    </div>
                    <p className="text-slate-500">
                      {req.stage ? `${req.stage} · ` : ''}{req.grade} · {req.system} ·{' '}
                      {req.subjects && req.subjects.length > 0 ? req.subjects.join('، ') : req.subject}
                      {req.diplomaDepartmentName ? ` · شعبة: ${req.diplomaDepartmentName}` : ''}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">
                      {req.studentPhone ? (
                        <>
                          هاتف الطالب: <span className="font-mono" dir="ltr">{req.studentPhone}</span> ·{' '}
                        </>
                      ) : null}
                      ولي الأمر: {req.parentName} (<span className="font-mono" dir="ltr">{req.parentPhone}</span>)
                    </p>
                    {req.referredByCode && (
                      <p className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400">
                        دعوة صديق بكود: <span className="font-mono">{req.referredByCode}</span> (+25 نقطة للداعي عند القبول)
                      </p>
                    )}
                    {req.notes && <p className="text-slate-400">{req.notes}</p>}
                  </div>
                  {req.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={approvingReqId === req.id}
                        onClick={async () => {
                          setApprovingReqId(req.id);
                          try {
                            const reqSubjects =
                              req.subjects && req.subjects.length > 0 ? req.subjects : [req.subject];
                            const { matchedGroups, createdGroups } = await findOrCreateSubjectGroups({
                              groups,
                              stage: req.stage,
                              grade: req.grade,
                              system: req.system,
                              subjects: reqSubjects,
                              defaultMonthlyFee: 250,
                              persistMissing: true,
                            });
                            const preferred = req.preferredGroupId
                              ? groups.find((g) => g.id === req.preferredGroupId)
                              : undefined;
                            const finalGroupIds = Array.from(
                              new Set([
                                ...(preferred ? [preferred.id] : []),
                                ...matchedGroups.map((g) => g.id),
                              ])
                            );
                            const feeTotal =
                              matchedGroups.length > 0
                                ? matchedGroups.reduce((acc, g) => acc + (Number(g.monthlyFee) || 0), 0)
                                : preferred?.monthlyFee || 250;
                            const approval = await approveJoinRequestAutomatically({
                              req,
                              matchedGroupIds: finalGroupIds,
                              monthlyFee: feeTotal,
                            });
                            const recipientPhone =
                              approval.student.studentPhone?.trim() ||
                              approval.student.parentPhone?.trim() ||
                              '';
                            setApprovedStudentModal({
                              student: approval.student,
                              studentCode: approval.studentCode,
                              directCodeUrl: approval.directCodeUrl,
                              directPortalUrl: approval.directPortalUrl,
                              autoLinkedUid: Boolean(req.uid),
                              createdGroupsCount: createdGroups.length,
                              phone: recipientPhone,
                              senderPhone: teacherSenderPhone,
                              message: buildPortalInviteWhatsAppMessage({
                                studentName: approval.student.fullName,
                                role: 'student',
                                phone: recipientPhone,
                                code: approval.studentCode,
                                portalUrl: getShareableAppOrigin(),
                                directLink: approval.directCodeUrl,
                                senderPhone: teacherSenderPhone,
                              }),
                            });
                            const refSuffix = approval.referralRewardedStudentName
                              ? ` — وتم منح +25 نقطة مكافأة دعوة للطالب "${approval.referralRewardedStudentName}".`
                              : '';
                            notify(
                              'success',
                              (approval.mergedWithExisting
                                ? `تم قبول ${req.studentName} ودمج بياناته في سجله الوحيد وإصدار الكود (${approval.studentCode})`
                                : `تم قبول ${req.studentName} وإصدار كود الدخول المباشر (${approval.studentCode})`) + refSuffix
                            );
                            await onRefresh();
                          } catch (err) {
                            notify('error', formatUserError(err, 'تعذر قبول وتسجيل الطالب.'));
                          } finally {
                            setApprovingReqId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 text-white px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{approvingReqId === req.id ? 'جاري التجهيز...' : 'قبول وتسجيل الطالب'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await updateJoinRequestStatus(req, 'rejected');
                            notify('info', 'تم رفض الطلب.');
                            await onRefresh();
                          } catch (err) {
                            notify('error', formatUserError(err, 'تعذر رفض الطلب.'));
                          }
                        }}
                        className="rounded-xl border border-red-200 text-red-600 px-3 py-2 text-xs font-semibold"
                      >
                        رفض
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Groups Grid with Dedicated Subject Filter */
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 ml-1">
                تصفية حسب المادة:
              </span>
              <button
                type="button"
                onClick={() => setGroupSubjectFilter('')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                  groupSubjectFilter === ''
                    ? 'bg-[#0A192F] text-white border-[#0A192F] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#C89B3C]'
                }`}
              >
                الكل ({groups.length})
              </button>
              {Array.from(
                new Set([
                  ...subjectOptions,
                  ...groups.map((g) => g.subject).filter(Boolean),
                ])
              ).map((subj) => {
                const subjCount = groups.filter((g) => g.subject === subj).length;
                const active = groupSubjectFilter === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setGroupSubjectFilter(active ? '' : subj)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                      active
                        ? 'bg-[#0A192F] text-white border-[#0A192F] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#C89B3C]'
                    }`}
                  >
                    {subj} ({subjCount})
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              لكل مادة مجموعتها الدراسية المستقلة وينضم إليها الطالب تلقائياً عند اختيار المادة.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {groups
              .filter((g) => !groupSubjectFilter || g.subject === groupSubjectFilter)
              .map((g) => {
                const count = students.filter(
                  (s) => !s.isArchived && s.groupIds.includes(g.id)
                ).length;
                return (
                  <div
                    key={g.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                          {g.name}
                        </h3>
                        <span
                          className={`text-xs font-semibold whitespace-nowrap ${
                            g.status === 'active'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-600'
                          }`}
                        >
                          {g.status === 'active' ? '● نشطة' : '● موقوفة'}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 px-2 py-0.5 font-bold text-[#0A192F] dark:text-[#D4AF37]">
                          <BookOpen className="w-3 h-3 text-[#C89B3C]" />
                          {g.subject}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {g.stage} · {g.grade} · {g.system}
                        </span>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                        <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                          الطلاب: <strong>{count}</strong>
                        </span>
                        <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                          الرسوم: <strong>{g.monthlyFee} ج.م</strong>
                        </span>
                      </div>
                      {g.scheduleSummary && (
                        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                          المواعيد: {g.scheduleSummary}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openEditGroup(g)}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        تعديل
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteGroupTarget(g)}
                        className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Add / Edit Student Modal */}
      {studentModalOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => setStudentModalOpen(false)}
        >
          <div className="flex min-h-full items-start justify-center py-2 sm:py-6">
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                  {editingStudent ? 'تعديل بيانات الطالب' : 'إضافة طالب جديد والتسجيل التلقائي'}
                </h3>
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveStudent} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">اسم الطالب الكامل *</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">هاتف الطالب (اختياري)</label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={studentPhone}
                    onChange={(e) => setStudentPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {stage === 'الدبلومة التربوية (التربوي)'
                      ? 'اسم ولي الأمر (اختياري للدبلومة التربوية)'
                      : 'اسم ولي الأمر *'}
                  </label>
                  <input
                    type="text"
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    required={stage !== 'الدبلومة التربوية (التربوي)'}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    {stage === 'الدبلومة التربوية (التربوي)'
                      ? 'هاتف ولي الأمر (اختياري للدبلومة التربوية)'
                      : 'هاتف ولي الأمر (أساسي) *'}
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    required={stage !== 'الدبلومة التربوية (التربوي)'}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">المرحلة التعليمية</label>
                  <select
                    value={stage}
                    disabled={Boolean(editingStudent && !isOwner)}
                    onChange={(e) => {
                      const nextStage = e.target.value as StageType;
                      const nextGrade = (GRADES_BY_STAGE[nextStage] || ALL_GRADES)[0];
                      setStage(nextStage);
                      setGrade(nextGrade);
                      if (!editingStudent) {
                        if (nextStage === 'الدبلومة التربوية (التربوي)') {
                          const dipSys = 'الدبلومة التربوية';
                          const dipSubjs = subjectOptions.includes('التربوي')
                            ? ['التربوي']
                            : selectedSubjects;
                          setSystem(dipSys);
                          setSelectedSubjects(dipSubjs);
                          autoMatchGroups(nextGrade, dipSys, dipSubjs);
                        } else {
                          autoMatchGroups(nextGrade, system, selectedSubjects);
                        }
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">الصف الدراسي</label>
                  <select
                    value={grade}
                    onChange={(e) => {
                      const nextGrade = e.target.value;
                      setGrade(nextGrade);
                      if (!editingStudent) autoMatchGroups(nextGrade, system, selectedSubjects);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    {(GRADES_BY_STAGE[stage] || ALL_GRADES).map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">النظام التعليمي</label>
                  <select
                    value={system}
                    disabled={Boolean(editingStudent && !isOwner)}
                    onChange={(e) => {
                      const nextSys = e.target.value;
                      setSystem(nextSys);
                      if (!editingStudent) autoMatchGroups(grade, nextSys, selectedSubjects);
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {SYSTEMS.map((sys) => (
                      <option key={sys} value={sys}>
                        {sys}
                      </option>
                    ))}
                  </select>
                </div>
                {editingStudent && !isOwner && (
                  <p className="sm:col-span-3 text-[11px] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>تغيير المسار (المرحلة أو النظام التعليمي) وحذف الطالب مقتصران على حساب المالك الرئيسي فقط.</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">المواد المسجل بها (يمكن اختيار أكثر من مادة)</label>
                <div className="flex flex-wrap gap-2">
                  {subjectOptions.map((subj) => {
                    const active = selectedSubjects.includes(subj);
                    return (
                      <button
                        key={subj}
                        type="button"
                        onClick={() => handleSubjectToggle(subj)}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-[#0A192F] text-white border-[#0A192F] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {subj}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold">المجموعات المرتبطة (تم التحديد التلقائي حسب المواد ويمكن التعديل)</label>
                  <button
                    type="button"
                    onClick={() => autoMatchGroups(grade, system, selectedSubjects)}
                    className="text-xs font-semibold text-[#C89B3C] hover:underline"
                  >
                    إعادة التحديد التلقائي
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                  سيتم إنشاء وتخصيص مجموعة مستقلة تلقائياً عند الحفظ لأي مادة مختارة لم تُنشأ مجموعتها بعد.
                </p>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {groups
                    .filter((g) => g.status === 'active')
                    .map((g) => {
                      const checked = selectedGroupIds.includes(g.id);
                      return (
                        <label
                          key={g.id}
                          className={`flex items-center gap-2 p-2 rounded-lg text-xs cursor-pointer border ${
                            checked
                              ? 'border-[#C89B3C] bg-amber-50/50 dark:bg-amber-950/20'
                              : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleGroupToggle(g.id)}
                          />
                          <span className="truncate font-medium">{g.name}</span>
                        </label>
                      );
                    })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">الرسوم الشهرية المطلوبة (ج.م)</label>
                  <input
                    type="number"
                    min={0}
                    value={monthlyFee}
                    onChange={(e) => setMonthlyFee(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">تاريخ التسجيل</label>
                  <input
                    type="date"
                    value={enrolledAt}
                    onChange={(e) => setEnrolledAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">ملاحظات عامة</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'جاري الحفظ...' : editingStudent ? 'حفظ التعديلات' : 'حفظ وتسجيل الطالب'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* Group Modal */}
      {groupModalOpen && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => setGroupModalOpen(false)}
        >
          <div className="flex min-h-full items-start justify-center py-2 sm:py-6">
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <h3 className="text-lg font-display font-bold">
                  {editingGroup ? 'تعديل المجموعة' : 'إنشاء مجموعة جديدة'}
                </h3>
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveGroup} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">اسم المجموعة *</label>
                <input
                  type="text"
                  required
                  value={grpName}
                  onChange={(e) => setGrpName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">المرحلة</label>
                  <select
                    value={grpStage}
                    onChange={(e) => {
                      const st = e.target.value as StageType;
                      setGrpStage(st);
                      setGrpGrade((GRADES_BY_STAGE[st] || ALL_GRADES)[0]);
                      if (!editingGroup && st === 'الدبلومة التربوية (التربوي)') {
                        setGrpSystem('الدبلومة التربوية');
                        if (subjectOptions.includes('التربوي')) setGrpSubject('التربوي');
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">الصف</label>
                  <select
                    value={grpGrade}
                    onChange={(e) => setGrpGrade(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    {(GRADES_BY_STAGE[grpStage] || ALL_GRADES).map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">النظام</label>
                  <select
                    value={grpSystem}
                    onChange={(e) => setGrpSystem(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    {SYSTEMS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">المادة</label>
                  <select
                    value={grpSubject}
                    onChange={(e) => setGrpSubject(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    {subjectOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">الرسوم الشهرية</label>
                  <input
                    type="number"
                    min={0}
                    value={grpFee}
                    onChange={(e) => setGrpFee(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">الحالة</label>
                  <select
                    value={grpStatus}
                    onChange={(e) => setGrpStatus(e.target.value as 'active' | 'paused')}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    <option value="active">نشطة</option>
                    <option value="paused">موقوفة</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">لون التمييز</label>
                  <input
                    type="color"
                    value={grpColor}
                    onChange={(e) => setGrpColor(e.target.value)}
                    className="w-full h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">وصف المواعيد</label>
                <input
                  type="text"
                  value={grpSchedule}
                  onChange={(e) => setGrpSchedule(e.target.value)}
                  placeholder="مثال: السبت والثلاثاء الساعة 4 عصراً"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-sm font-semibold"
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ المجموعة'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      {/* Student Full Smart Academic File Drawer */}
      {profileStudent && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0D1B30] h-full overflow-y-auto p-6 shadow-2xl border-r border-slate-200 dark:border-slate-800">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-[11px] font-bold text-[#C89B3C]">الملف الدراسي الذكي — منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</p>
                <h3 className="text-xl font-display font-bold text-slate-900 dark:text-white mt-0.5">
                  {profileStudent.fullName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {profileStudent.grade} · {profileStudent.system} · {profileStudent.subjects.join(' / ')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 no-print">
                {isOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() => void openPromoteAdminModal(profileStudent)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                      title="ترقية وتعيين هذا الطالب لرتبة أدمن مباشرة من صفحته"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>تعيين كأدمن</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openTrackChangeModal(profileStudent)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-300 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-bold hover:bg-purple-50 dark:hover:bg-purple-950/30"
                      title="تغيير المسار التعليمي والصف (للمالك فقط)"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>تغيير المسار</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = profileStudent;
                        setProfileStudent(null);
                        setDeleteTarget({ student: target, mode: 'delete' });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs font-bold hover:bg-red-50 dark:hover:bg-red-950/30"
                      title="حذف الطالب نهائياً (للمالك فقط)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف الطالب</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="طباعة تقرير جاهز لولي الأمر (بدون الملاحظات السرية)"
                >
                  <Printer className="w-4 h-4" />
                  <span>تقرير ولي الأمر</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportStudentCsv(profileStudent)}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  title="تصدير بيانات الطالب CSV"
                >
                  <FileDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setProfileStudent(null)}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-6">
              {/* Academic KPIs */}
              {profileAnalytics && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-center">
                    <span className="text-slate-500 block">متوسط الامتحانات</span>
                    <strong className="text-lg font-display text-[#C89B3C] tabular-nums">
                      {profileAnalytics.examAvgPct}%
                    </strong>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-center">
                    <span className="text-slate-500 block">نسبة الحضور</span>
                    <strong className="text-lg font-display text-emerald-600 tabular-nums">
                      {profileAnalytics.attPct}%
                    </strong>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-center">
                    <span className="text-slate-500 block">الالتزام بالواجبات</span>
                    <strong className="text-lg font-display text-blue-600 tabular-nums">
                      {profileAnalytics.hwPct}%
                    </strong>
                  </div>
                  <div className="rounded-xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-amber-950/20 p-3 text-center">
                    <span className="text-slate-500 flex items-center justify-center gap-1">
                      <Award className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>نقاط التميز</span>
                    </span>
                    <strong className="text-lg font-display text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
                      {achievementsList.find((a) => a.studentId === profileStudent.id)?.points || 0}
                    </strong>
                  </div>
                </div>
              )}

              {/* Contact & Codes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                  <span className="text-slate-500">ولي الأمر:</span>{' '}
                  <strong>{profileStudent.parentName}</strong>
                  <div className="mt-1 font-mono tabular-nums" dir="ltr">
                    {profileStudent.parentPhone}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 font-mono tabular-nums no-print space-y-2">
                  <div>كود بوابة الطالب: <strong>{profileStudent.studentCode}</strong></div>
                  <div>كود بوابة ولي الأمر: <strong>{profileStudent.parentCode}</strong></div>
                  <div className="flex flex-wrap items-center gap-2 pt-1 font-sans">
                    <button
                      type="button"
                      onClick={() => void handleCopyStudentDirectLink(profileStudent)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 px-2.5 py-1 text-[11px] font-bold"
                    >
                      <Link2 className="w-3 h-3" />
                      <span>نسخ رابط الطالب التلقائي</span>
                    </button>
                    {onOpenStudentRunner && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = profileStudent;
                          setProfileStudent(null);
                          onOpenStudentRunner(target);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-[#D4AF37] px-2.5 py-1 text-[11px] font-bold"
                      >
                        <Play className="w-3 h-3" />
                        <span>فتح صفحة الطالب من جهازي</span>
                      </button>
                    )}
                    {isRealWhatsAppPhone(profileStudent.parentPhone || profileStudent.studentPhone) && (() => {
                      const stuAtt = attendance.filter((a) => a.studentId === profileStudent.id);
                      const presentCnt = stuAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
                      const stuAttPct = stuAtt.length ? Math.round((presentCnt / stuAtt.length) * 100) : 100;
                      const stuAttempts = attempts.filter((a) => a.studentId === profileStudent.id && (a.maxScore || 0) > 0);
                      const stuAvgPct = stuAttempts.length
                        ? Math.round(
                            stuAttempts.reduce((acc, a) => acc + ((a.totalScore ?? a.objectiveScore ?? 0) / (a.maxScore || 1)) * 100, 0) /
                              stuAttempts.length
                          )
                        : 0;
                      const stuHwCount = homeworkSubmissions.filter((h) => h.studentId === profileStudent.id).length;
                      const currentMonth = new Date().toISOString().slice(0, 7);
                      const stuPaidThisMonth = payments
                        .filter((p) => p.studentId === profileStudent.id && p.monthKey === currentMonth)
                        .reduce((acc, p) => acc + (p.paidAmount || 0), 0);
                      const stuPts = achievementsList.find((a) => a.studentId === profileStudent.id)?.points || 0;
                      const stuGradeVideos = videoLessons.filter((v) => v.published && v.grade === profileStudent.grade);
                      const stuCompletedVideos = videoProgress.filter((vp) => vp.studentId === profileStudent.id && vp.completed).length;
                      const unifiedMsg = buildUnifiedParentReportMessage({
                        parentName: profileStudent.parentName,
                        studentName: profileStudent.fullName,
                        grade: profileStudent.grade,
                        subjects: profileStudent.subjects || [],
                        attendancePresent: presentCnt,
                        attendanceTotal: stuAtt.length,
                        attendancePct: stuAttPct,
                        examAveragePct: stuAvgPct,
                        examCount: stuAttempts.length,
                        homeworkSubmittedCount: stuHwCount,
                        videoCompletedCount: stuCompletedVideos,
                        videoTotalCount: stuGradeVideos.length,
                        excellencePoints: stuPts,
                        totalPaid: stuPaidThisMonth,
                        monthlyFee: profileStudent.monthlyFee || 250,
                        followUpPlan: followUpPlanText || profileStudent.notes,
                        senderPhone: teacherSenderPhone,
                      });
                      const waReportUrl = buildWhatsAppUrl(
                        profileStudent.parentPhone || profileStudent.studentPhone || '',
                        unifiedMsg
                      );
                      return (
                        <a
                          href={waReportUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-bold"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>تقرير ولي الأمر الشامل (واتساب)</span>
                        </a>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Owner-Only Account Rank & Admin Promotion Card directly inside Student Page */}
              {isOwner && (
                <div className="rounded-xl border border-[#C89B3C]/60 bg-gradient-to-l from-amber-50/80 to-white dark:from-amber-950/25 dark:to-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3 no-print">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>رتبة الحساب داخل المنصة والترقية لرتبة أدمن</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      يمكنك من هنا مباشرة ترقية <strong>{profileStudent.fullName}</strong> إلى أدمن مقيّد على قسم/كلية/مقرر أو مساعد سنتر بالصلاحيات التي تختارها فقط.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void openPromoteAdminModal(profileStudent)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold shadow-sm shrink-0"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>تعيين / ترقية الطالب لرتبة أدمن</span>
                  </button>
                </div>
              )}

              {/* Lesson & Skill Mastery */}
              {profileAnalytics && (profileAnalytics.lessons.length > 0 || profileAnalytics.skills.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                    <h4 className="text-xs font-bold">إتقان الدروس (القوة والضعف)</h4>
                    {profileAnalytics.lessons.length === 0 ? (
                      <p className="text-[11px] text-slate-400">لا توجد بيانات دروس تفصيلية بعد.</p>
                    ) : (
                      profileAnalytics.lessons.map((l) => (
                        <div key={l.name} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="truncate max-w-[70%]">{l.name}</span>
                            <span className={`font-bold tabular-nums ${l.pct < 65 ? 'text-red-500' : 'text-emerald-600'}`}>
                              {l.pct}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${l.pct < 65 ? 'bg-red-500' : 'bg-emerald-600'}`}
                              style={{ width: `${l.pct}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                    <h4 className="text-xs font-bold">إتقان المهارات المعرفية</h4>
                    {profileAnalytics.skills.length === 0 ? (
                      <p className="text-[11px] text-slate-400">لا توجد بيانات مهارات بعد.</p>
                    ) : (
                      profileAnalytics.skills.map((sk) => (
                        <div key={sk.name} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="truncate max-w-[70%]">{sk.name}</span>
                            <span className={`font-bold tabular-nums ${sk.pct < 65 ? 'text-amber-600' : 'text-blue-600'}`}>
                              {sk.pct}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${sk.pct < 65 ? 'bg-amber-500' : 'bg-blue-600'}`}
                              style={{ width: `${sk.pct}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Exam Trajectory & Deltas */}
              <div>
                <h4 className="text-sm font-bold mb-2">مسار درجات الامتحانات والمقارنة بالامتحان السابق</h4>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {profileAnalytics?.examTimeline.map(({ attempt: a, pct, delta }) => (
                    <div key={a.id} className="p-2.5 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold">{a.examTitle}</span>
                        {a.teacherFeedback && (
                          <p className="text-[11px] text-slate-400 mt-0.5">{a.teacherFeedback}</p>
                        )}
                      </div>
                      <div className="text-left tabular-nums">
                        <span className="font-bold">
                          {a.totalScore ?? a.objectiveScore ?? 0} / {a.maxScore || 0} ({pct}%)
                        </span>
                        {delta !== null && (
                          <span
                            className={`block text-[11px] font-bold ${
                              delta >= 0 ? 'text-emerald-600' : 'text-red-500'
                            }`}
                          >
                            {delta >= 0 ? `▲ +${delta}%` : `▼ ${delta}%`}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {(!profileAnalytics || profileAnalytics.examTimeline.length === 0) && (
                    <p className="p-3 text-slate-400 text-center">لم يؤدِ امتحانات إلكترونية بعد.</p>
                  )}
                </div>
              </div>

              {/* Follow-up Plan & AI Parent Report Draft */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold">خطة المتابعة المقترحة (تظهر للطالب وولي الأمر)</h4>
                  <div className="flex items-center gap-3 no-print">
                    <button
                      type="button"
                      disabled={draftingReport}
                      onClick={async () => {
                        if (!profileStudent || !profileAnalytics) return;
                        setDraftingReport(true);
                        try {
                          const headers = await getAuthHeader();
                          const resp = await fetch('/api/ai/student-report-draft', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', ...headers },
                            body: JSON.stringify({
                              studentName: profileStudent.fullName,
                              grade: profileStudent.grade,
                              attendanceStats: `نسبة الحضور ${profileAnalytics.attPct}% · الواجبات ${profileAnalytics.hwPct}%`,
                              examSummary: `متوسط الامتحانات ${profileAnalytics.examAvgPct}% من ${profileAnalytics.examTimeline.length} امتحانات`,
                              notes: followUpPlanText || profileStudent.notes,
                            }),
                          });
                          const data = await safeParseJsonResponse<{ report?: string; error?: string }>(resp);
                          if (resp.ok && data.report) {
                            setAiReportDraft(data.report);
                            notify('success', 'تمت صياغة تقرير المتابعة عبر مساعد جوجل.');
                          } else {
                            notify('error', formatUserError(data.error, 'تعذر صياغة التقرير.'));
                          }
                        } finally {
                          setDraftingReport(false);
                        }
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] hover:underline"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{draftingReport ? 'جاري الصياغة...' : 'صياغة تقرير ولي أمر بالذكاء الاصطناعي'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAutoSuggestFollowUp}
                      className="text-xs font-bold text-[#C89B3C] hover:underline"
                    >
                      اقتراح خطة تلقائياً
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={followUpPlanText}
                  onChange={(e) => setFollowUpPlanText(e.target.value)}
                  placeholder="اكتب خطة المتابعة والمراجعة المطلوبة من الطالب وولي الأمر..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs leading-relaxed"
                />
                {aiReportDraft && (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-2 text-xs">
                    <p className="font-bold text-emerald-800 dark:text-emerald-300">مسودة تقرير ولي الأمر الجاهزة للإرسال:</p>
                    <p className="whitespace-pre-line text-slate-700 dark:text-slate-200 leading-relaxed">{aiReportDraft}</p>
                    <a
                      href={buildWhatsAppUrl(profileStudent.parentPhone, aiReportDraft)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-1.5 font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>إرسال التقرير عبر واتساب</span>
                    </a>
                  </div>
                )}
                <div className="flex justify-end no-print">
                  <button
                    type="button"
                    disabled={savingFollowUp}
                    onClick={handleSaveFollowUpPlan}
                    className="px-4 py-1.5 rounded-lg bg-[#0A192F] text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {savingFollowUp ? 'جاري الحفظ...' : 'حفظ ومزامنة الخطة'}
                  </button>
                </div>
              </div>

              {/* Attendance Summary */}
              <div>
                <h4 className="text-sm font-bold mb-2 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#C89B3C]" />
                  <span>سجل الحضور والواجبات ({attendance.filter((a) => a.studentId === profileStudent.id).length})</span>
                </h4>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {attendance
                    .filter((a) => a.studentId === profileStudent.id)
                    .slice(0, 15)
                    .map((a) => (
                      <div key={a.id} className="p-2.5 flex items-center justify-between">
                        <span>{a.date} — {a.lessonTitle || 'حصة'}</span>
                        <span className="font-semibold">
                          {a.status === 'present' ? 'حاضر' : a.status === 'absent' ? 'غائب' : a.status === 'late' ? `متأخر (${a.lateMinutes || 0} د)` : 'مستأذن'}
                        </span>
                      </div>
                    ))}
                  {attendance.filter((a) => a.studentId === profileStudent.id).length === 0 && (
                    <p className="p-3 text-slate-400 text-center">لا توجد سجلات حضور بعد.</p>
                  )}
                </div>
              </div>

              {/* Evaluations */}
              <div>
                <h4 className="text-sm font-bold mb-2">التقييمات التربوية</h4>
                <div className="space-y-2 text-xs">
                  {evaluations
                    .filter((ev) => ev.studentId === profileStudent.id)
                    .slice(0, 5)
                    .map((ev) => (
                      <div key={ev.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                        <div className="flex justify-between font-semibold">
                          <span>المستوى: {ev.level}</span>
                          <span className="font-mono">{ev.date}</span>
                        </div>
                        <p className="mt-1 text-slate-500">
                          نقاط القوة: {ev.strengths || '—'} · للمتابعة: {ev.needsFollowUp || '—'}
                        </p>
                      </div>
                    ))}
                </div>
              </div>

              {/* Payments */}
              <div>
                <h4 className="text-sm font-bold mb-2">سجل المدفوعات</h4>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {payments
                    .filter((p) => p.studentId === profileStudent.id)
                    .map((p) => (
                      <div key={p.id} className="p-2.5 flex items-center justify-between tabular-nums">
                        <span>{p.paymentDate} ({p.monthKey})</span>
                        <span>مدفوع: {p.paidAmount} ج.م · متبقي: {p.remainingAmount} ج.م</span>
                      </div>
                    ))}
                  {payments.filter((p) => p.studentId === profileStudent.id).length === 0 && (
                    <p className="p-3 text-slate-400 text-center">لا توجد مدفوعات مسجلة.</p>
                  )}
                </div>
              </div>

              {/* Teacher-Only Confidential Notes (Hidden from print reports!) */}
              <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/10 p-4 no-print">
                <h4 className="text-sm font-bold flex items-center gap-2 text-amber-900 dark:text-amber-300">
                  <Lock className="w-4 h-4" />
                  <span>ملاحظات المدرس الداخلية (سرية — لا يراها الطالب أو ولي الأمر ولا تُطبع)</span>
                </h4>
                <form onSubmit={handleAddPrivateNote} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={newPrivateNote}
                    onChange={(e) => setNewPrivateNote(e.target.value)}
                    placeholder="أضف ملاحظة سلوكية أو تعليمية داخلية أو اضغط المايك..."
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                  <VoiceMicButton
                    onTranscript={(txt) =>
                      setNewPrivateNote((prev) => (prev.trim() ? `${prev.trim()} ${txt}` : txt))
                    }
                    onNotify={notify}
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-lg bg-[#0A192F] text-white text-xs font-semibold"
                  >
                    حفظ
                  </button>
                </form>
                <ul className="mt-3 space-y-1.5 text-xs">
                  {privateNotes.map((n) => (
                    <li key={n.id} className="text-slate-700 dark:text-slate-300">
                      • {n.content} <span className="text-slate-400">({n.createdAt.slice(0, 10)})</span>
                    </li>
                  ))}
                  {privateNotes.length === 0 && (
                    <li className="text-slate-400">لا توجد ملاحظات سرية مسجلة.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Archive / Delete Confirm Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={deleteTarget?.mode === 'archive' ? 'أرشفة الطالب' : 'تأكيد الحذف النهائي للطالب'}
        message={
          deleteTarget?.mode === 'archive'
            ? `هل تريد نقل الطالب "${deleteTarget.student.fullName}" إلى الأرشيف مع الاحتفاظ بجميع سجلاته؟`
            : `سيتم حذف الطالب "${deleteTarget?.student.fullName}" وجميع سجلات الحضور والتقييم والمدفوعات المرتبطة به نهائياً.`
        }
        confirmLabel={deleteTarget?.mode === 'archive' ? 'نقل للأرشيف' : 'حذف نهائي'}
        danger={deleteTarget?.mode === 'delete'}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await archiveOrDeleteStudent(deleteTarget.student, deleteTarget.mode);
            notify(
              'success',
              deleteTarget.mode === 'archive' ? 'تم أرشفة الطالب بنجاح.' : 'تم حذف الطالب وسجلاته نهائياً.'
            );
            setDeleteTarget(null);
            await onRefresh();
          } catch {
            notify('error', 'فشل تنفيذ العملية.');
          }
        }}
      />

      {/* Delete Group Confirm Modal */}
      <ConfirmModal
        open={Boolean(deleteGroupTarget)}
        title="حذف المجموعة"
        message={`هل تريد حذف المجموعة "${deleteGroupTarget?.name}"؟ لن يتم حذف الطلاب المسجلين بها ولكن سيتعين نقلهم لمجموعة أخرى.`}
        confirmLabel="حذف المجموعة"
        danger
        onCancel={() => setDeleteGroupTarget(null)}
        onConfirm={async () => {
          if (!deleteGroupTarget) return;
          try {
            await deleteGroupById(deleteGroupTarget.id, deleteGroupTarget.name);
            notify('success', 'تم حذف المجموعة.');
            setDeleteGroupTarget(null);
            await onRefresh();
            } catch {
              notify('error', 'فشل حذف المجموعة.');
            }
          }}
        />

      <StudentQRCardModal
        student={qrStudent}
        groups={groups}
        onClose={() => setQrStudent(null)}
      />

      <ConfirmModal
        open={rolloverConfirmOpen}
        title="ترحيل العام الدراسي لجميع الطلاب"
        message="سيتم ترقية جميع الطلاب النشطين إلى الصف الدراسي التالي وتحديث مجموعاتهم المناسبة، وأرشفة طلاب الصف الثالث الثانوي تلقائياً. هل تريد المتابعة؟"
        confirmLabel="تنفيذ الترحيل الآن"
        onCancel={() => setRolloverConfirmOpen(false)}
        onConfirm={async () => {
          try {
            const res = await rolloverStudentsAcademicYear({ students, groups });
            notify('success', `تم ترحيل ${res.promoted} طالب للصف التالي وأرشفة ${res.archived} خريجين.`);
            setRolloverConfirmOpen(false);
            await onRefresh();
          } catch {
            notify('error', 'تعذر تنفيذ ترحيل العام الدراسي.');
          }
        }}
      />

      {approvedStudentModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-[#C89B3C] bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-6 py-4 bg-[#0A192F] text-white border-b border-[#C89B3C]/30 shrink-0">
              <div>
                <p className="text-xs font-bold text-emerald-400">
                  تم قبول وتسجيل الطالب بنجاح — جاهز للإرسال على الواتساب
                </p>
                <h3 className="text-lg font-display font-bold mt-0.5">
                  {approvedStudentModal.student.fullName}
                </h3>
                <p className="text-xs text-slate-300">
                  {approvedStudentModal.student.stage} · {approvedStudentModal.student.grade}
                  {approvedStudentModal.createdGroupsCount > 0
                    ? ` (تم إنشاء ${approvedStudentModal.createdGroupsCount} مجموعة تلقائياً)`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApprovedStudentModal(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              {approvedStudentModal.autoLinkedUid && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 p-3 text-emerald-800 dark:text-emerald-300">
                  تم تفعيل حساب الطالب مباشرة تلقائياً — كما يمكنك إرسال كود الدخول والرابط المباشر مع شرح الطريقتين على الواتساب أدناه.
                </div>
              )}

              <div className="rounded-xl border border-emerald-300/70 bg-emerald-50/70 dark:bg-emerald-950/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                  رقم الإرسال المسجل (واتساب الأستاذ):{' '}
                  <span className="font-mono" dir="ltr">{approvedStudentModal.senderPhone}</span>
                </span>
                <span className="text-[10px] text-emerald-700 dark:text-emerald-300">
                  يفتح محادثة الطالب جاهزة بالرسالة لتضغط إرسال فوراً
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    رقم واتساب استقبال الطالب
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={approvedStudentModal.phone}
                    onChange={(e) => {
                      const nextPhone = e.target.value;
                      setApprovedStudentModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              phone: nextPhone,
                              message: buildPortalInviteWhatsAppMessage({
                                studentName: prev.student.fullName,
                                role: 'student',
                                phone: nextPhone,
                                code: prev.studentCode,
                                portalUrl: getShareableAppOrigin(),
                                directLink: prev.directCodeUrl,
                                senderPhone: prev.senderPhone,
                              }),
                            }
                          : null
                      );
                    }}
                    placeholder="01xxxxxxxxx"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono font-bold"
                  />
                  {isRealWhatsAppPhone(approvedStudentModal.phone) ? (
                    <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400" dir="ltr">
                      ✓ جاهز للإرسال: wa.me/{normalizeEgyptPhoneForWhatsApp(approvedStudentModal.phone)}
                    </p>
                  ) : (
                    <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                      {formatWhatsAppPhoneValidationError(approvedStudentModal.phone) ||
                        'أدخل رقم واتساب حقيقي لتفعيل الإرسال المباشر.'}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/60 dark:bg-amber-950/20 p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-slate-500">كود الدخول الخاص بالطالب</p>
                    <p className="text-lg font-mono font-bold text-[#0A192F] dark:text-[#D4AF37]" dir="ltr">
                      {approvedStudentModal.studentCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const copied = await copyTextSafely(approvedStudentModal.studentCode);
                      notify(copied ? 'success' : 'info', copied ? 'تم نسخ كود الطالب.' : approvedStudentModal.studentCode);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3 py-2 text-[11px] font-bold shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>نسخ الكود</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-bold text-slate-500">رابط الدخول المباشر (بضغطة واحدة)</p>
                  <button
                    type="button"
                    onClick={async () => {
                      const copied = await copyTextSafely(approvedStudentModal.directCodeUrl);
                      notify(
                        copied ? 'success' : 'info',
                        copied ? 'تم نسخ رابط الدخول المباشر.' : 'تعذر النسخ التلقائي.'
                      );
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>نسخ الرابط</span>
                  </button>
                </div>
                <p className="text-[11px] font-mono text-slate-700 dark:text-slate-300 break-all" dir="ltr">
                  {approvedStudentModal.directCodeUrl}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    رسالة الواتساب الكاملة (تشمل الكود + الرابط + شرح طريقتي التسجيل والدخول):
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setApprovedStudentModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              message: buildPortalInviteWhatsAppMessage({
                                studentName: prev.student.fullName,
                                role: 'student',
                                phone: prev.phone,
                                code: prev.studentCode,
                                portalUrl: getShareableAppOrigin(),
                                directLink: prev.directCodeUrl,
                                senderPhone: prev.senderPhone,
                              }),
                            }
                          : null
                      )
                    }
                    className="text-[11px] font-semibold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                  >
                    استعادة النص الافتراضي
                  </button>
                </div>
                <textarea
                  rows={9}
                  value={approvedStudentModal.message}
                  onChange={(e) =>
                    setApprovedStudentModal((prev) =>
                      prev ? { ...prev, message: e.target.value } : null
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs leading-relaxed"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                {isRealWhatsAppPhone(approvedStudentModal.phone) ? (
                  <a
                    href={buildWhatsAppUrl(
                      approvedStudentModal.phone,
                      approvedStudentModal.message
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-bold"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>إرسال الكود والرابط والشرح على واتساب الآن</span>
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 px-4 py-2.5 text-xs font-bold">
                    <MessageCircle className="w-4 h-4" />
                    <span>أدخل رقم واتساب حقيقي لتفعيل الإرسال</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const copied = await copyTextSafely(approvedStudentModal.message);
                    notify(copied ? 'success' : 'info', copied ? 'تم نسخ نص الرسالة.' : 'تعذر النسخ التلقائي.');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3.5 py-2.5 text-xs font-bold"
                >
                  <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>نسخ الرسالة</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setApprovedStudentModal(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner-Only Change Student Track Modal */}
      {isOwner && trackChangeTarget && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/65 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => !tcSaving && setTrackChangeTarget(null)}
        >
          <div className="flex min-h-full items-start justify-center py-4 sm:py-10">
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-6 py-4 bg-[#0A192F] text-white border-b border-[#C89B3C]/30">
                <div>
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <ArrowLeftRight className="w-4 h-4 text-[#D4AF37]" />
                    <span>تغيير مسار الطالب (للمالك فقط)</span>
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {trackChangeTarget.fullName} — يظل في سجل واحد دون تكرار
                  </p>
                </div>
                <button
                  type="button"
                  disabled={tcSaving}
                  onClick={() => setTrackChangeTarget(null)}
                  className="p-2 rounded-lg hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3">
                  <span className="text-slate-500">المسار الحالي:</span>{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {trackChangeTarget.stage} · {trackChangeTarget.grade} · {trackChangeTarget.system}
                  </strong>
                </div>

                <div>
                  <label className="block font-bold mb-1">المرحلة الجديدة</label>
                  <select
                    value={tcStage}
                    onChange={(e) => {
                      const nextStage = e.target.value as StageType;
                      const nextGrade = (GRADES_BY_STAGE[nextStage] || ALL_GRADES)[0];
                      setTcStage(nextStage);
                      setTcGrade(nextGrade);
                      if (nextStage === 'الدبلومة التربوية (التربوي)') {
                        setTcSystem('الدبلومة التربوية');
                        if (subjectOptions.includes('التربوي')) setTcSubjects(['التربوي']);
                      } else if (nextStage === 'المرحلة الثانوية') {
                        setTcSystem('الثانوية العامة');
                      } else {
                        setTcSystem('التربية والتعليم');
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">الصف الدراسي الجديد</label>
                    <select
                      value={tcGrade}
                      onChange={(e) => setTcGrade(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    >
                      {(GRADES_BY_STAGE[tcStage] || ALL_GRADES).map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">النظام التعليمي الجديد</label>
                    <select
                      value={tcSystem}
                      onChange={(e) => setTcSystem(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    >
                      {SYSTEMS.map((sys) => (
                        <option key={sys} value={sys}>
                          {sys}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {tcStage === 'الدبلومة التربوية (التربوي)' && diplomaDepartments.length > 0 && (
                  <div>
                    <label className="block font-bold mb-1">شعبة الدبلومة التربوية (اختياري)</label>
                    <select
                      value={tcDiplomaDept}
                      onChange={(e) => setTcDiplomaDept(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    >
                      <option value="">بدون تحديد شعبة</option>
                      {diplomaDepartments.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-bold mb-1.5">المواد في المسار الجديد</label>
                  <div className="flex flex-wrap gap-2">
                    {subjectOptions.map((subj) => {
                      const active = tcSubjects.includes(subj);
                      return (
                        <button
                          key={subj}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? tcSubjects.filter((x) => x !== subj)
                              : [...tcSubjects, subj];
                            if (next.length > 0) setTcSubjects(next);
                          }}
                          className={`px-3 py-1.5 rounded-lg font-semibold border ${
                            active
                              ? 'bg-[#0A192F] text-white border-[#0A192F] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {subj}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                <button
                  type="button"
                  disabled={tcSaving}
                  onClick={() => setTrackChangeTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={tcSaving}
                  onClick={async () => {
                    if (!trackChangeTarget) return;
                    setTcSaving(true);
                    try {
                      const res = await changeStudentTrackAsOwner({
                        student: trackChangeTarget,
                        nextStage: tcStage,
                        nextGrade: tcGrade,
                        nextSystem: tcSystem,
                        nextSubjects: tcSubjects,
                        groups,
                        diplomaDepartmentName: tcDiplomaDept || undefined,
                      });
                      if (profileStudent?.id === res.student.id) {
                        setProfileStudent(res.student);
                      }
                      notify(
                        'success',
                        `تم تغيير مسار الطالب "${res.student.fullName}" إلى (${res.student.stage} - ${res.student.grade}) في نفس سجله الوحيد بنجاح.`
                      );
                      setTrackChangeTarget(null);
                      await onRefresh();
                    } catch (err) {
                      notify('error', formatUserError(err, 'تعذر تغيير مسار الطالب.'));
                    } finally {
                      setTcSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white text-xs font-bold disabled:opacity-60"
                >
                  <Check className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{tcSaving ? 'جاري التحويل...' : 'تأكيد تغيير المسار'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Owner-Only Promote Student to Admin Modal */}
      {isOwner && promoteStudentTarget && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => !promoteSaving && setPromoteStudentTarget(null)}
        >
          <div className="flex min-h-full items-start justify-center py-4 sm:py-8">
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-6 py-4 bg-[#0A192F] text-white border-b border-[#C89B3C]/30">
                <div>
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>تعيين / ترقية الطالب إلى رتبة أدمن (من صفحته)</span>
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {promoteStudentTarget.fullName} · {promoteStudentTarget.grade} · كود الطالب:{' '}
                    <span className="font-mono text-[#D4AF37]">{promoteStudentTarget.studentCode}</span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={promoteSaving}
                  onClick={() => setPromoteStudentTarget(null)}
                  className="p-2 rounded-lg hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
                {/* Account Resolution Status */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5 space-y-2.5">
                  {promoteLookup.loading ? (
                    <p className="text-slate-500 font-semibold">جاري البحث عن حساب الطالب السحابي (UID / Email)...</p>
                  ) : promoteLookup.uid ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        ✓ تم العثور على حساب الطالب المربوط ({promoteLookup.source === 'userLinks' ? 'دخول فعلي' : promoteLookup.source === 'diplomaMembers' ? 'مسجل بالدبلومة' : 'دعوة مفعلة'})
                      </span>
                      <span className="font-mono text-[10px] text-slate-500" dir="ltr">
                        UID: {promoteLookup.uid}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="font-bold text-amber-700 dark:text-amber-300">
                        هذا الطالب مضاف يدوياً ولم يقم بربط حساب Google / البريد الإلكتروني بعد:
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        يمكنك إما: <strong>(1) الضغط على «إصدار رابط وكود أدمن فوري وإرساله واتساب»</strong> بالأسفل ليدخل منه ويصبح أدمن تلقائياً، أو <strong>(2) إدخال معرّف حسابه (UID)</strong> يدوياً للترقية المباشرة فوراً.
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold mb-1 text-[11px]">معرّف الحساب السحابي (Firebase UID)</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={promoteLookup.uid}
                        onChange={(e) =>
                          setPromoteLookup((prev) => ({ ...prev, uid: e.target.value }))
                        }
                        placeholder="يُملأ تلقائياً إن دخل الطالب بحسابه..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1 text-[11px]">البريد الإلكتروني (اختياري)</label>
                      <input
                        type="email"
                        dir="ltr"
                        value={promoteLookup.email}
                        onChange={(e) =>
                          setPromoteLookup((prev) => ({ ...prev, email: e.target.value }))
                        }
                        placeholder="user@azhar.edu.eg / gmail.com"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                </div>

                {/* Promotion Scope Selector */}
                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-white">
                    نطاق التعيين كأدمن
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'diploma', label: 'أدمن دبلومة / كلية / مسار', hint: 'يدير القسم والملفات والامتحانات فقط' },
                        { id: 'center', label: 'أدمن / مساعد في السنتر', hint: 'طلاب، حضور، امتحانات، مالية' },
                        { id: 'both', label: 'الاثنين معاً (مقيّد)', hint: 'مساعد سنتر + أدمن مسار/كلية' },
                      ] as const
                    ).map((opt) => {
                      const active = promoteScopeMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPromoteScopeMode(opt.id)}
                          className={`rounded-xl border p-2.5 text-right transition-colors ${
                            active
                              ? 'bg-[#0A192F] text-white border-[#C89B3C]'
                              : 'border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]/60'
                          }`}
                        >
                          <p className={`font-bold ${active ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                            {opt.label}
                          </p>
                          <p className={`text-[10px] mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                            {opt.hint}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Diploma / Colleges Scope */}
                {(promoteScopeMode === 'diploma' || promoteScopeMode === 'both') && (
                  <div className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/30 dark:bg-amber-950/10 p-4 space-y-3">
                    <h4 className="font-bold text-slate-900 dark:text-white">
                      1) إعدادات أدمن المسار / التخصص / الدبلومة التربوية
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPromoteDiplomaAccessMode('scoped')}
                        className={`rounded-xl border p-2.5 text-right transition-colors ${
                          promoteDiplomaAccessMode === 'scoped'
                            ? 'bg-[#0A192F] text-white border-[#C89B3C]'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <p className={`font-bold text-xs ${promoteDiplomaAccessMode === 'scoped' ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                          أدمن مقيد بصلاحيات
                        </p>
                        <p className={`text-[10px] mt-0.5 ${promoteDiplomaAccessMode === 'scoped' ? 'text-slate-300' : 'text-slate-500'}`}>
                          يدير الشعبة/المسار المحدد والصلاحيات المختارة فقط
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPromoteDiplomaAccessMode('full_diploma_director');
                          setPromoteDiplomaPerms(ALL_DIPLOMA_PERMS_SG);
                        }}
                        className={`rounded-xl border p-2.5 text-right transition-colors ${
                          promoteDiplomaAccessMode === 'full_diploma_director'
                            ? 'bg-[#0A192F] text-white border-[#C89B3C]'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <p className={`font-bold text-xs ${promoteDiplomaAccessMode === 'full_diploma_director' ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                          مدير دبلوم كامل الصلاحيات (داخل التربوي فقط)
                        </p>
                        <p className={`text-[10px] mt-0.5 ${promoteDiplomaAccessMode === 'full_diploma_director' ? 'text-slate-300' : 'text-slate-500'}`}>
                          يرى ويدير كل الدبلومة التربوية مثل المالك تماماً — ومعزول عن السنتر
                        </p>
                      </button>
                    </div>

                    <div className="space-y-2 rounded-lg border border-amber-200/70 dark:border-amber-900/40 bg-white/70 dark:bg-slate-900/40 p-2.5">
                      <label className="block font-bold text-[11px] text-slate-900 dark:text-white">
                        مدة صلاحية الأدمن (دائم أم أدمن مؤقت):
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={promoteExpiryPreset}
                          onChange={(e) =>
                            setPromoteExpiryPreset(e.target.value as PromoteExpiryPresetSG)
                          }
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold"
                        >
                          <option value="permanent">دائم (بدون تاريخ انتهاء)</option>
                          <option value="7d">أدمن مؤقت لمدة 7 أيام</option>
                          <option value="14d">أدمن مؤقت لمدة 14 يوماً</option>
                          <option value="30d">أدمن مؤقت لمدة 30 يوماً</option>
                          <option value="custom">تاريخ انتهاء مخصص</option>
                        </select>
                        {promoteExpiryPreset === 'custom' && (
                          <input
                            type="date"
                            dir="ltr"
                            min={new Date().toISOString().slice(0, 10)}
                            value={promoteCustomExpiryDate}
                            onChange={(e) => setPromoteCustomExpiryDate(e.target.value)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono"
                          />
                        )}
                      </div>
                    </div>

                    {promoteDiplomaAccessMode === 'full_diploma_director' ? (
                      <div className="rounded-lg border border-emerald-300/70 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        ✓ تم اختيار وضع مدير الدبلوم الكامل: يحصل على جميع صلاحيات الدبلومة التربوية الـ 13 بالكامل، دون أي صلاحيات في السنتر.
                      </div>
                    ) : (
                    <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block font-bold mb-1 text-[11px]">الرتبة</label>
                        <select
                          value={promoteDiplomaRole}
                          onChange={(e) => setPromoteDiplomaRole(e.target.value as DiplomaMemberRole)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                        >
                          <option value="dept_admin">أدمن تخصص / شعبة</option>
                          <option value="track_admin">أدمن مسار / كلية كامل</option>
                          <option value="course_admin">أدمن مقرر</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1 text-[11px]">المسار / الكلية</label>
                        <select
                          value={promoteTrackId}
                          onChange={(e) => {
                            const tid = e.target.value;
                            setPromoteTrackId(tid);
                            const firstDept = diplomaDepartments.find((d) => d.trackId === tid);
                            if (firstDept) setPromoteDeptId(firstDept.id);
                          }}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                        >
                          <option value="">كل المسارات</option>
                          {diplomaTracks.map((t) => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1 text-[11px]">الشعبة / التخصص</label>
                        <select
                          value={promoteDeptId}
                          onChange={(e) => setPromoteDeptId(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                        >
                          <option value="">بدون تحديد شعبة</option>
                          {diplomaDepartments
                            .filter((d) => !promoteTrackId || d.trackId === promoteTrackId)
                            .map((d) => (
                              <option key={d.id} value={d.id}>{d.name}</option>
                            ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="block font-bold text-[11px] text-slate-700 dark:text-slate-200">
                          كل صلاحيات المالك الـ 13 (اختر ما يظهر لهذا الأدمن فقط):
                        </span>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setPromoteDiplomaPerms(ALL_DIPLOMA_PERMS_SG)}
                            className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            تحديد الكل (13)
                          </button>
                          <button
                            type="button"
                            onClick={() => setPromoteDiplomaPerms([])}
                            className="font-bold text-rose-600 dark:text-rose-400 hover:underline"
                          >
                            إلغاء الكل
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {ALL_DIPLOMA_PERMS_SG.map((perm) => {
                          const checked = promoteDiplomaPerms.includes(perm);
                          return (
                            <label
                              key={perm}
                              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer text-[11px] font-semibold ${
                                checked
                                  ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setPromoteDiplomaPerms((prev) =>
                                    checked ? prev.filter((p) => p !== perm) : [...prev, perm]
                                  )
                                }
                              />
                              <span>{DIPLOMA_PERMISSION_LABELS[perm]}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    </>
                    )}
                  </div>
                )}

                {/* Center Assistant Scope */}
                {(promoteScopeMode === 'center' || promoteScopeMode === 'both') && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-4 space-y-3">
                    <h4 className="font-bold text-slate-900 dark:text-white">
                      2) صلاحيات مساعد السنتر التعليمي (مقيّد بالأقسام المحددة فقط)
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {CENTER_PERM_OPTIONS_SG.map((pl) => {
                        const checked = promoteCenterPerms.includes(pl.id);
                        return (
                          <label
                            key={pl.id}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 cursor-pointer text-[11px] font-semibold ${
                              checked
                                ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setPromoteCenterPerms((prev) =>
                                  checked ? prev.filter((p) => p !== pl.id) : [...prev, pl.id]
                                )
                              }
                            />
                            <span>{pl.label}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        تقييد المراحل/الكليات (اختياري):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {STAGES.map((st) => {
                          const active = promoteCenterStages.includes(st);
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                setPromoteCenterStages((prev) =>
                                  prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
                                )
                              }
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold ${
                                active
                                  ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {st}
                            </button>
                          );
                        })}
                        {(settings?.customDivisions || []).map((div) => {
                          const active = promoteCenterDivIds.includes(div.id);
                          return (
                            <button
                              key={div.id}
                              type="button"
                              onClick={() =>
                                setPromoteCenterDivIds((prev) =>
                                  prev.includes(div.id) ? prev.filter((x) => x !== div.id) : [...prev, div.id]
                                )
                              }
                              className={`px-2 py-1 rounded-lg border text-[10px] font-bold ${
                                active
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              قسم: {div.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Ready Admin Invite Dispatch Result (if issued for unlinked student) */}
                {promoteInviteResult && (
                  <div className="rounded-xl border border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-emerald-800 dark:text-emerald-300">
                        ✓ تم إصدار كود ورابط الترقية لرتبة الأدمن:
                      </span>
                      <span className="font-mono font-bold text-sm text-[#0A192F] dark:text-[#D4AF37]" dir="ltr">
                        {promoteInviteResult.code}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono break-all text-slate-700 dark:text-slate-300" dir="ltr">
                      {promoteInviteResult.link}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {isRealWhatsAppPhone(promoteInviteResult.phone) && (
                        <a
                          href={buildWhatsAppUrl(promoteInviteResult.phone, promoteInviteResult.message)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold"
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>إرسال رابط الترقية كأدمن على واتساب الآن</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyTextSafely(promoteInviteResult.message);
                          notify(ok ? 'success' : 'info', ok ? 'تم نسخ رسالة وكود الترقية.' : promoteInviteResult.link);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3 py-2 text-xs font-bold"
                      >
                        <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
                        <span>نسخ الرسالة والرابط</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                <button
                  type="button"
                  disabled={promoteSaving}
                  onClick={async () => {
                    if (!promoteStudentTarget) return;
                    setPromoteSaving(true);
                    try {
                      const isFullDirPromo = promoteDiplomaAccessMode === 'full_diploma_director';
                      const trackObj = isFullDirPromo
                        ? undefined
                        : diplomaTracks.find((t) => t.id === promoteTrackId);
                      const deptObj = isFullDirPromo
                        ? undefined
                        : diplomaDepartments.find((d) => d.id === promoteDeptId);
                      const cohortObj = diplomaCohorts.find((c) => c.id === promoteCohortId);
                      const computedExpiresAt = computeAdminExpiryIsoSG(
                        promoteExpiryPreset,
                        promoteCustomExpiryDate
                      );
                      const created = await createDiplomaInvite({
                        displayName: promoteStudentTarget.fullName,
                        assignedEmail: promoteLookup.email.trim() || undefined,
                        notes: `ترقية/تعيين أدمن للطالب: ${promoteStudentTarget.fullName} (كود: ${promoteStudentTarget.studentCode || ''})`,
                        phone: promoteStudentTarget.studentPhone || promoteStudentTarget.parentPhone,
                        memberRole: promoteDiplomaRole,
                        adminAccessMode: promoteDiplomaAccessMode,
                        trackId: trackObj?.id,
                        trackName: trackObj?.name,
                        departmentId: deptObj?.id,
                        departmentName: deptObj?.name,
                        cohortId: cohortObj?.id,
                        cohortName: cohortObj?.name,
                        assignedTrackIds: !isFullDirPromo && trackObj?.id ? [trackObj.id] : [],
                        assignedDepartmentIds: !isFullDirPromo && deptObj?.id ? [deptObj.id] : [],
                        adminPermissions: isFullDirPromo ? ALL_DIPLOMA_PERMS_SG : promoteDiplomaPerms,
                        adminExpiresAt: computedExpiresAt || undefined,
                        maxUses: 1,
                      });
                      const link = `${getShareableAppOrigin()}/?diploma=${encodeURIComponent(created.inviteId)}`;
                      const targetPhone =
                        promoteStudentTarget.studentPhone || promoteStudentTarget.parentPhone || '';
                      const msg = buildDiplomaInviteWhatsAppMessage({
                        fullName: promoteStudentTarget.fullName,
                        role: promoteDiplomaRole,
                        adminAccessMode: promoteDiplomaAccessMode,
                        trackName: trackObj?.name,
                        departmentName: deptObj?.name,
                        cohortName: cohortObj?.name,
                        phone: targetPhone,
                        senderPhone: teacherSenderPhone,
                        code: created.inviteId,
                        directLink: link,
                        platformUrl: getShareableAppOrigin(),
                      });
                      setPromoteInviteResult({
                        code: created.inviteId,
                        link,
                        message: msg,
                        phone: targetPhone,
                      });
                      notify(
                        'success',
                        `تم إصدار كود ورابط تعيين الأدمن (${created.inviteId}) للطالب ${promoteStudentTarget.fullName}.`
                      );
                      await onRefresh();
                    } catch (err) {
                      notify('error', formatUserError(err, 'تعذر إصدار رابط التعيين كأدمن.'));
                    } finally {
                      setPromoteSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C89B3C] text-[#9A721C] dark:text-[#D4AF37] hover:bg-amber-50 dark:hover:bg-amber-950/30 text-xs font-bold disabled:opacity-60"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>إصدار رابط وكود أدمن وإرساله واتساب</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={promoteSaving}
                    onClick={() => setPromoteStudentTarget(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                  >
                    إغلاق
                  </button>
                  <button
                    type="button"
                    disabled={promoteSaving || !promoteLookup.uid.trim()}
                    onClick={async () => {
                      if (!promoteStudentTarget || !promoteLookup.uid.trim()) return;
                      setPromoteSaving(true);
                      try {
                        const isFullDirPromo = promoteDiplomaAccessMode === 'full_diploma_director';
                        const trackObj = isFullDirPromo
                          ? undefined
                          : diplomaTracks.find((t) => t.id === promoteTrackId);
                        const deptObj = isFullDirPromo
                          ? undefined
                          : diplomaDepartments.find((d) => d.id === promoteDeptId);
                        const cohortObj = diplomaCohorts.find((c) => c.id === promoteCohortId);
                        const computedExpiresAt = computeAdminExpiryIsoSG(
                          promoteExpiryPreset,
                          promoteCustomExpiryDate
                        );
                        await promoteUserToAdminAsOwner({
                          uid: promoteLookup.uid.trim(),
                          displayName: promoteStudentTarget.fullName,
                          email: promoteLookup.email.trim(),
                          phone: promoteStudentTarget.studentPhone || promoteStudentTarget.parentPhone,
                          promoteDiploma:
                            promoteScopeMode === 'diploma' || promoteScopeMode === 'both'
                              ? {
                                  role: promoteDiplomaRole,
                                  adminAccessMode: promoteDiplomaAccessMode,
                                  trackId: trackObj?.id,
                                  trackName: trackObj?.name,
                                  departmentId: deptObj?.id,
                                  departmentName: deptObj?.name,
                                  cohortId: cohortObj?.id,
                                  cohortName: cohortObj?.name,
                                  assignedTrackIds: !isFullDirPromo && trackObj?.id ? [trackObj.id] : [],
                                  assignedDepartmentIds: !isFullDirPromo && deptObj?.id ? [deptObj.id] : [],
                                  adminPermissions: isFullDirPromo ? ALL_DIPLOMA_PERMS_SG : promoteDiplomaPerms,
                                  adminExpiresAt: computedExpiresAt,
                                  existingMember: promoteLookup.existingDiplomaMember,
                                }
                              : undefined,
                          promoteCenter:
                            promoteScopeMode === 'center' || promoteScopeMode === 'both'
                              ? {
                                  active: true,
                                  permissions: promoteCenterPerms,
                                  scopedStages: promoteCenterStages,
                                  scopedDivisionIds: promoteCenterDivIds,
                                  allowDiplomaAccess:
                                    promoteScopeMode === 'both' ||
                                    promoteCenterPerms.includes('teacher_diploma'),
                                  existingTeacher: promoteLookup.existingTeacher,
                                }
                              : undefined,
                        });
                        notify(
                          'success',
                          `تم تعيين ${promoteStudentTarget.fullName} لرتبة أدمن مباشرة بنجاح! سيتم فتح صلاحياته فور تحديث صفحته.`
                        );
                        setPromoteStudentTarget(null);
                        await onRefresh();
                      } catch (err) {
                        notify('error', formatUserError(err, 'تعذر تفعيل رتبة الأدمن للطالب.'));
                      } finally {
                        setPromoteSaving(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                    title={
                      promoteLookup.uid.trim()
                        ? 'تفعيل رتبة الأدمن فوراً على حساب الطالب'
                        : 'أدخل UID الطالب أو استخدم زر إصدار رابط الأدمن للطلاب الذين لم يسجلوا الدخول بعد'
                    }
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{promoteSaving ? 'جاري التفعيل...' : 'تفعيل رتبة الأدمن مباشرة الآن'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <StudentIdCardsModal
        open={idCardsModalOpen}
        onClose={() => setIdCardsModalOpen(false)}
        students={students}
        groups={groups}
        teacherName={settings?.teacherName}
      />
      <GradePromotionModal
        open={gradePromotionOpen}
        onClose={() => setGradePromotionOpen(false)}
        students={students}
        onRefresh={onRefresh}
        notify={notify}
      />
      <ParentQuickLinkModal
        open={parentLinksOpen}
        onClose={() => setParentLinksOpen(false)}
        students={students}
        teacherName={settings?.teacherName}
        notify={notify}
      />
    </div>
  );
};
