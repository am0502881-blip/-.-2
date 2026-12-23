import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Copy,
  Globe,
  GraduationCap,
  KeyRound,
  LogIn,
  LogOut,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { copyTextSafely, getShareableAppOrigin } from '../lib/clipboard';
import {
  buildWhatsAppUrl,
  formatWhatsAppPhoneValidationError,
  getTeacherSenderWhatsAppPhone,
  isRealWhatsAppPhone,
  normalizePhoneDigits,
} from '../lib/whatsapp';
import { collection, doc, getDoc, getDocs, writeBatch } from 'firebase/firestore';
import {
  computeInviteHash,
  db,
  formatFirebaseAuthError,
  getFirebaseAuthErrorCode,
  loginWithEmailPassword,
  loginWithGoogle,
  logoutAccount,
  registerWithEmailPassword,
  resetPasswordByEmail,
} from '../lib/firebase';
import {
  buildStandaloneSubjectGroup,
  claimDiplomaInvite,
  claimStudentByCodeOnly,
  DEFAULT_PLATFORM_SETTINGS,
  fetchOwnDiplomaJoinRequests,
  fetchPublicPlatformSettings,
  fetchUserJoinRequests,
  fetchVerifiedCertificate,
  findMatchingGroup,
  INITIAL_STRUCTURAL_GROUPS,
  isSameStudentRecord,
  loadGuestDiplomaJoinRequests,
  makeId,
  saveJoinRequest,
  submitDiplomaJoinRequest,
  updateOwnNeedsInfoDiplomaJoinRequest,
} from '../services/platformService';
import {
  ACADEMIC_AFFILIATION_OPTIONS,
  ALL_GRADES,
  AL_AZHAR_CAMPUSES,
  AL_AZHAR_FACULTIES,
  DEFAULT_DAMANHOUR_DIPLOMA_COLLEGES,
  DEFAULT_DIPLOMA_COHORT,
  DEFAULT_DIPLOMA_DEPARTMENTS,
  DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG,
  DEFAULT_DIPLOMA_TRACKS,
  DEFAULT_DIPLOMA_UNIVERSITIES,
  DEFAULT_EGYPTIAN_FACULTIES,
  DEFAULT_EGYPTIAN_UNIVERSITIES,
  DEFAULT_FACULTY_DEPARTMENTS_BY_KEYWORD,
  DEFAULT_SHARED_DIPLOMA_COURSES,
  evaluateDiplomaEligibility,
  GENERAL_EGYPTIAN_FACULTIES,
  GRADES_BY_STAGE,
  STAGES,
  SUBJECTS,
  SYSTEMS,
  UNIVERSITY_CATEGORY_LABELS,
  type AcademicAffiliationType,
  type DiplomaCohort,
  type DiplomaCourse,
  type DiplomaDepartment,
  type DiplomaJoinRequest,
  type DiplomaTrack,
  type DiplomaUniversityItem,
  type Group,
  type JoinRequest,
  type PlatformInvite,
  type PlatformSettings,
  type StageType,
  type UniversityCategory,
  type VerifiedCertificate,
} from '../types';
import { BrandEmblem, TeacherAvatar, TeacherGalleryShowcase } from './TeacherBrand';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  mode: 'signed_out' | 'needs_link';
  userEmail?: string;
  userUid?: string;
  userDisplayName?: string;
  emailUnverified?: boolean;
  onResendVerification?: () => Promise<void>;
  onReloadVerification?: () => Promise<void>;
  darkMode: boolean;
  onToggleDark: () => void;
  onLinkedSuccess: () => void;
  platformSettings?: PlatformSettings;
  teacherBio?: string;
  heroTagline?: string;
  subjects?: string[];
  stages?: string[];
  verifiedInvite?: PlatformInvite | null;
  onOpenMap?: () => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const TRIAL_SAMPLE_QUIZ = [
  {
    id: 'tq1',
    subject: 'اللغة العربية',
    prompt: 'في الجملة: "أصبحَ المجتهدونَ متفوقينَ" — ما إعراب كلمة (متفوقينَ)؟',
    options: [
      'خبر أصبح منصوب وعلامة نصبه الياء',
      'اسم أصبح مرفوع وعلامة رفعه الواو',
      'مفعول به منصوب بالفتحة',
      'نعت منصوب بالياء',
    ],
    correct: 'خبر أصبح منصوب وعلامة نصبه الياء',
    explain: 'أصبح من أخوات كان ترفع المبتدأ وتنصب الخبر، وجمع المذكر السالم يُنصب بالياء.',
  },
  {
    id: 'tq2',
    subject: 'الدراسات الاجتماعية',
    prompt: 'ما الممر الملاحي العالمي الذي يربط بين البحرين الأحمر والمتوسط داخل مصر؟',
    options: ['قناة السويس', 'مضيق هرمز', 'مضيق جبل طارق', 'السد العالي'],
    correct: 'قناة السويس',
    explain: 'تربط قناة السويس البحر الأحمر بالبحر المتوسط وتعد شريان التجارة العالمي الأهم.',
  },
  {
    id: 'tq3',
    subject: 'التاريخ',
    prompt: 'مَن القائد الوطني الذي قاد مظاهرة عابدين عام 1881م للمطالبة بالدستور ومجلس النواب؟',
    options: ['أحمد عرابي', 'سعد زغلول', 'مصطفى كامل', 'عمر مكرم'],
    correct: 'أحمد عرابي',
    explain: 'قاد الزعيم أحمد عرابي مظاهرة عابدين في 9 سبتمبر 1881م بمشاركة الشعب والجيش.',
  },
];

export const LoginScreen: React.FC<LoginScreenProps> = ({
  mode,
  userEmail,
  userUid,
  userDisplayName,
  emailUnverified = false,
  onResendVerification,
  onReloadVerification,
  darkMode,
  onToggleDark,
  onLinkedSuccess,
  platformSettings,
  teacherBio,
  heroTagline,
  subjects,
  stages,
  verifiedInvite,
  onOpenMap,
  notify,
}) => {
  const [liveSettings, setLiveSettings] = useState<PlatformSettings>(
    () => platformSettings || DEFAULT_PLATFORM_SETTINGS
  );

  const [catalogGroups, setCatalogGroups] = useState<Group[]>(() => {
    const now = new Date().toISOString();
    return INITIAL_STRUCTURAL_GROUPS.map((g) => ({ ...g, createdAt: now }));
  });

  useEffect(() => {
    if (platformSettings) {
      setLiveSettings(platformSettings);
    }
  }, [platformSettings]);

  useEffect(() => {
    let active = true;
    void fetchPublicPlatformSettings().then((loaded) => {
      if (active) setLiveSettings(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  // Note: catalogGroups starts from INITIAL_STRUCTURAL_GROUPS before authentication so unlinked visitors never issue privileged collection queries.

  const stageOptions =
    liveSettings.stages && liveSettings.stages.length > 0
      ? liveSettings.stages
      : stages && stages.length > 0
      ? stages
      : STAGES;
  const subjectOptions =
    liveSettings.subjects && liveSettings.subjects.length > 0
      ? liveSettings.subjects
      : subjects && subjects.length > 0
      ? subjects
      : SUBJECTS;
  const systemOptions =
    liveSettings.systems && liveSettings.systems.length > 0
      ? liveSettings.systems
      : SYSTEMS;
  const effectiveTeacherBio = liveSettings.teacherBio || teacherBio;
  const effectiveHeroTagline = liveSettings.heroTagline || heroTagline;
  const egyptianUniOptions =
    liveSettings.egyptianUniversities && liveSettings.egyptianUniversities.length > 0
      ? liveSettings.egyptianUniversities
      : DEFAULT_EGYPTIAN_UNIVERSITIES;
  const egyptianFacultyOptions =
    liveSettings.egyptianFaculties && liveSettings.egyptianFaculties.length > 0
      ? liveSettings.egyptianFaculties
      : DEFAULT_EGYPTIAN_FACULTIES;
  const publishedExternalColleges = (liveSettings.customColleges || []).filter(
    (c) => c.active && c.showOnExternalHome
  );
  const publishedExternalDivisions = (liveSettings.customDivisions || []).filter(
    (d) => d.active && !d.archived && d.showOnExternalHome !== false
  );

  const [verifyCertCode, setVerifyCertCode] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('verify_cert') || params.get('cert') || '').trim();
    } catch {
      return '';
    }
  });
  const [certLookupOpen, setCertLookupOpen] = useState<boolean>(false);
  const [certLookupInput, setCertLookupInput] = useState<string>('');
  const [visitorInfoTab, setVisitorInfoTab] = useState<
    'teacher' | 'courses' | 'contact' | 'privacy' | null
  >(null);
  const INVITE_GUARD_KEY = 'mr_aboo_invite_guard_v1';
  const readInviteGuard = (): { failures: number; lockedUntilMs: number } => {
    try {
      const raw = localStorage.getItem(INVITE_GUARD_KEY);
      if (!raw) return { failures: 0, lockedUntilMs: 0 };
      const parsed = JSON.parse(raw) as { failures?: number; lockedUntilMs?: number };
      return {
        failures: Number(parsed.failures) || 0,
        lockedUntilMs: Number(parsed.lockedUntilMs) || 0,
      };
    } catch {
      return { failures: 0, lockedUntilMs: 0 };
    }
  };
  const [inviteGuard, setInviteGuard] = useState<{ failures: number; lockedUntilMs: number }>(() =>
    readInviteGuard()
  );
  const [inviteNowMs, setInviteNowMs] = useState<number>(() => Date.now());
  const inviteCooldownSec = Math.max(0, Math.ceil((inviteGuard.lockedUntilMs - inviteNowMs) / 1000));

  useEffect(() => {
    if (inviteCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setInviteNowMs(now);
      if (now >= inviteGuard.lockedUntilMs) {
        const next = { failures: 0, lockedUntilMs: 0 };
        setInviteGuard(next);
        try {
          localStorage.setItem(INVITE_GUARD_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [inviteCooldownSec, inviteGuard.lockedUntilMs]);

  const recordInviteFailure = () => {
    const prev = readInviteGuard();
    const nextFailures = prev.failures + 1;
    const lockedUntilMs = nextFailures >= 5 ? Date.now() + 60_000 : 0;
    const next = { failures: nextFailures >= 5 ? 0 : nextFailures, lockedUntilMs };
    setInviteNowMs(Date.now());
    setInviteGuard(next);
    try {
      localStorage.setItem(INVITE_GUARD_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    return { nextFailures, lockedUntilMs };
  };

  const resetInviteGuard = () => {
    const clean = { failures: 0, lockedUntilMs: 0 };
    setInviteGuard(clean);
    try {
      localStorage.setItem(INVITE_GUARD_KEY, JSON.stringify(clean));
    } catch {
      // ignore
    }
  };

  const [verifiedCertState, setVerifiedCertState] = useState<{
    loading: boolean;
    cert: VerifiedCertificate | null;
    checked: boolean;
  }>({ loading: false, cert: null, checked: false });

  useEffect(() => {
    if (!verifyCertCode) return;
    let active = true;
    setVerifiedCertState({ loading: true, cert: null, checked: false });
    void fetchVerifiedCertificate(verifyCertCode)
      .then((cert) => {
        if (active) setVerifiedCertState({ loading: false, cert, checked: true });
      })
      .catch(() => {
        if (active) setVerifiedCertState({ loading: false, cert: null, checked: true });
      });
    return () => {
      active = false;
    };
  }, [verifyCertCode]);

  const [loading, setLoading] = useState(false);
  const [phone, setPhone] = useState('');
  const [accessCode, setAccessCode] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('code') || sessionStorage.getItem('mr_aboo_pending_student_code') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  });
  const [portalEntryMode, setPortalEntryMode] = useState<'code_only' | 'phone_code'>('code_only');
  const [pendingStudentCode, setPendingStudentCode] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = (params.get('code') || '').trim().toUpperCase();
      if (fromUrl) {
        sessionStorage.setItem('mr_aboo_pending_student_code', fromUrl);
        return fromUrl;
      }
      return (sessionStorage.getItem('mr_aboo_pending_student_code') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  });
  const [userJoinRequests, setUserJoinRequests] = useState<JoinRequest[]>([]);
  const [linkKind, setLinkKind] = useState<'portal' | 'diploma'>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('diploma') || sessionStorage.getItem('mr_aboo_pending_diploma_code')) {
        return 'diploma';
      }
    } catch {
      // ignore
    }
    return 'portal';
  });
  const [diplomaCode, setDiplomaCode] = useState('');
  const [pendingPortalHash, setPendingPortalHash] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = (params.get('portal') || '').trim();
      if (fromUrl) {
        sessionStorage.setItem('mr_aboo_pending_portal_hash', fromUrl);
        return fromUrl;
      }
      return (sessionStorage.getItem('mr_aboo_pending_portal_hash') || '').trim();
    } catch {
      return '';
    }
  });
  const [pendingDiplomaCode, setPendingDiplomaCode] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = (params.get('diploma') || '').trim();
      if (fromUrl) {
        sessionStorage.setItem('mr_aboo_pending_diploma_code', fromUrl);
        return fromUrl;
      }
      return (sessionStorage.getItem('mr_aboo_pending_diploma_code') || '').trim();
    } catch {
      return '';
    }
  });
  const [autoClaimingPortal, setAutoClaimingPortal] = useState(false);

  // Email & Password authentication state (for Dept Admins, Diploma members, or invited users)
  const [showEmailAuth, setShowEmailAuth] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return Boolean(params.get('diploma'));
    } catch {
      return false;
    }
  });
  const [emailAuthMode, setEmailAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmailInput, setAuthEmailInput] = useState('');
  const [authPasswordInput, setAuthPasswordInput] = useState('');
  const [authNameInput, setAuthNameInput] = useState('');
  const [verifyingBusy, setVerifyingBusy] = useState(false);

  const [googleAuthHelp, setGoogleAuthHelp] = useState<{
    code: string;
    message: string;
    hostname?: string;
  } | null>(null);

  // Modal state for 'تسجيل دخول طالب جديد' (auto-opens on ?register=1)
  const [registerModalOpen, setRegisterModalOpen] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('register') === '1') return true;
      if (sessionStorage.getItem('mr_aboo_post_login_tab') === 'join_request') return true;
    } catch {
      // ignore storage/URL errors
    }
    return false;
  });

  const closeRegisterModal = () => {
    setRegisterModalOpen(false);
    try {
      sessionStorage.removeItem('mr_aboo_post_login_tab');
    } catch {
      // ignore
    }
  };

  const [diplomaTracksCatalog, setDiplomaTracksCatalog] = useState<DiplomaTrack[]>(() =>
    DEFAULT_DIPLOMA_TRACKS.map((t) => ({
      ...t,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }))
  );
  const [diplomaDeptsCatalog, setDiplomaDeptsCatalog] = useState<DiplomaDepartment[]>(() =>
    DEFAULT_DIPLOMA_DEPARTMENTS.map((d) => ({
      ...d,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }))
  );
  const [diplomaCohortsCatalog, setDiplomaCohortsCatalog] = useState<DiplomaCohort[]>(() => [
    {
      ...DEFAULT_DIPLOMA_COHORT,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ]);
  const [diplomaCoursesCatalog, setDiplomaCoursesCatalog] = useState<DiplomaCourse[]>(() =>
    DEFAULT_SHARED_DIPLOMA_COURSES.map((c) => ({
      ...c,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }))
  );
  const [ownDiplomaRequests, setOwnDiplomaRequests] = useState<DiplomaJoinRequest[]>([]);
  const [editingNeedsInfoReq, setEditingNeedsInfoReq] = useState<DiplomaJoinRequest | null>(null);
  const [needsInfoNotesDraft, setNeedsInfoNotesDraft] = useState('');
  const [needsInfoPhoneDraft, setNeedsInfoPhoneDraft] = useState('');

  const [jrStudentName, setJrStudentName] = useState('');
  const [jrStudentPhone, setJrStudentPhone] = useState('');
  const [jrParentName, setJrParentName] = useState('');
  const [jrParentPhone, setJrParentPhone] = useState('');
  const [jrStage, setJrStage] = useState<string>(stageOptions[0] || STAGES[0]);
  const [jrGrade, setJrGrade] = useState<string>(
    (GRADES_BY_STAGE[stageOptions[0] as StageType] || ALL_GRADES)[0]
  );
  const [jrSystem, setJrSystem] = useState<string>(systemOptions[1] || systemOptions[0]);
  const [jrSubjects, setJrSubjects] = useState<string[]>([subjectOptions[0]]);
  const [jrAffiliationType, setJrAffiliationType] = useState<AcademicAffiliationType>('general_education');
  const [jrDiplomaTrackId, setJrDiplomaTrackId] = useState<string>(
    DEFAULT_DIPLOMA_TRACKS[0]?.id || 'track_primary'
  );
  const [jrDiplomaDeptId, setJrDiplomaDeptId] = useState<string>(
    DEFAULT_DIPLOMA_DEPARTMENTS.find((d) => !d.isShared && (!d.trackId || d.trackId === (DEFAULT_DIPLOMA_TRACKS[0]?.id || 'track_primary')))?.id ||
      DEFAULT_DIPLOMA_DEPARTMENTS.find((d) => !d.isShared)?.id ||
      'dept_general'
  );
  const [jrDiplomaCohortId, setJrDiplomaCohortId] = useState<string>(
    DEFAULT_DIPLOMA_COHORT.id
  );
  const [jrDiplomaCourseIds, setJrDiplomaCourseIds] = useState<string[]>(
    DEFAULT_SHARED_DIPLOMA_COURSES.slice(0, 4).map((c) => c.id)
  );
  const [jrUniversity, setJrUniversity] = useState<string>(DEFAULT_EGYPTIAN_UNIVERSITIES[0] || 'جامعة الأزهر (القاهرة والأقاليم — بنين وبنات)');
  const [jrCustomUniMode, setJrCustomUniMode] = useState<boolean>(false);
  const [jrFaculty, setJrFaculty] = useState<string>('كلية التربية');
  const [jrCustomFacultyMode, setJrCustomFacultyMode] = useState<boolean>(false);
  const [jrAzharCampus, setJrAzharCampus] = useState<string>(AL_AZHAR_CAMPUSES[0]);
  const [jrNotes, setJrNotes] = useState('');
  const [jrReferralCode, setJrReferralCode] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return (params.get('ref') || '').trim().toUpperCase();
    } catch {
      return '';
    }
  });
  const [jrSubmitted, setJrSubmitted] = useState(false);
  const [jrUseEmailAuth, setJrUseEmailAuth] = useState(false);
  const [jrEmail, setJrEmail] = useState('');
  const [jrPassword, setJrPassword] = useState('');

  // Educational Diploma 3-Step Streamlined Graduate Wizard State
  const [registrationMode, setRegistrationMode] = useState<'diploma_graduate' | 'school_student'>('diploma_graduate');
  const [dipWizardStep, setDipWizardStep] = useState<1 | 2 | 3>(1);
  const [dipFullName, setDipFullName] = useState('');
  const [dipMobilePhone, setDipMobilePhone] = useState('');
  const [dipCountryCode, setDipCountryCode] = useState<'+20' | '+966' | '+971' | '+965' | '+962' | 'other'>('+20');
  const [dipSameAsMobile, setDipSameAsMobile] = useState(true);
  const [dipWhatsappPhone, setDipWhatsappPhone] = useState('');
  const [dipUniCategory, setDipUniCategory] = useState<'all' | UniversityCategory>('all');
  const [dipUniSearch, setDipUniSearch] = useState('');
  const [dipSelectedUniId, setDipSelectedUniId] = useState<string>('');
  const [dipCustomUniMode, setDipCustomUniMode] = useState(false);
  const [dipCustomUniName, setDipCustomUniName] = useState('');
  const [dipSelectedFaculty, setDipSelectedFaculty] = useState<string>('');
  const [dipCustomFacultyMode, setDipCustomFacultyMode] = useState(false);
  const [dipCustomFacultyName, setDipCustomFacultyName] = useState('');
  const [dipFacultySector, setDipFacultySector] = useState<'all' | 'azhar' | 'general'>('all');
  const [dipFacultySearch, setDipFacultySearch] = useState('');
  const [dipDiplomaCollege, setDipDiplomaCollege] = useState<string>(
    DEFAULT_DAMANHOUR_DIPLOMA_COLLEGES[0]
  );
  const [dipDeptSearch, setDipDeptSearch] = useState('');
  const [dipSelectedAcademicDept, setDipSelectedAcademicDept] = useState<string>('');
  const [dipUnknownDeptFlag, setDipUnknownDeptFlag] = useState(false);
  const [dipManualDeptName, setDipManualDeptName] = useState('');
  const [dipQualification, setDipQualification] = useState<string>('ليسانس');
  const [dipSelectedSubjects, setDipSelectedSubjects] = useState<string[]>([]);
  const [dipNotes, setDipNotes] = useState('');
  const [dipSubmittedReq, setDipSubmittedReq] = useState<DiplomaJoinRequest | null>(null);
  const [guestDiplomaRequests, setGuestDiplomaRequests] = useState<DiplomaJoinRequest[]>(() =>
    loadGuestDiplomaJoinRequests()
  );

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const divParam = (params.get('division') || '').trim();
      const stageParam = (params.get('stage') || '').trim();
      const colParam = (params.get('college') || '').trim();
      if (!divParam && !stageParam && !colParam) return;
      if (colParam) {
        const matchedCol = (liveSettings.customColleges || []).find((c) => c.id === colParam);
        if (matchedCol) {
          const dipStage = 'الدبلومة التربوية (التربوي)';
          setRegistrationMode('diploma_graduate');
          setDipWizardStep(1);
          setJrStage(dipStage);
          setJrGrade((GRADES_BY_STAGE[dipStage] || ALL_GRADES)[0]);
          if (systemOptions.includes('الدبلومة التربوية')) {
            setJrSystem('الدبلومة التربوية');
          }
          setJrUniversity(matchedCol.universityName);
          setJrFaculty(matchedCol.name);
          setDipCustomUniMode(true);
          setDipCustomUniName(matchedCol.universityName);
          setDipCustomFacultyMode(true);
          setDipCustomFacultyName(matchedCol.name);
          setJrCustomFacultyMode(false);
          if (matchedCol.campusBranch && AL_AZHAR_CAMPUSES.includes(matchedCol.campusBranch)) {
            setJrAzharCampus(matchedCol.campusBranch);
          }
          if (matchedCol.linkedTrackId) setJrDiplomaTrackId(matchedCol.linkedTrackId);
          if (matchedCol.linkedDepartmentId) setJrDiplomaDeptId(matchedCol.linkedDepartmentId);
          setRegisterModalOpen(true);
          return;
        }
      }
      const matchedDiv = (liveSettings.customDivisions || []).find((d) => d.id === divParam);
      if (matchedDiv) {
        setJrStage(matchedDiv.stageFilter || stageOptions[0] || STAGES[0]);
        setRegistrationMode(
          matchedDiv.stageFilter === 'الدبلومة التربوية (التربوي)'
            ? 'diploma_graduate'
            : 'school_student'
        );
        if (matchedDiv.gradeFilter) {
          setJrGrade(matchedDiv.gradeFilter);
        } else {
          const gradesForStage = GRADES_BY_STAGE[(matchedDiv.stageFilter || '') as StageType] || ALL_GRADES;
          if (gradesForStage.length > 0) setJrGrade(gradesForStage[0]);
        }
        if (matchedDiv.subjectFilter) {
          setJrSubjects([matchedDiv.subjectFilter]);
        }
        setRegisterModalOpen(true);
      } else if (stageParam && stageOptions.includes(stageParam)) {
        setJrStage(stageParam);
        setRegistrationMode(
          stageParam === 'الدبلومة التربوية (التربوي)' ? 'diploma_graduate' : 'school_student'
        );
        const gradesForStage = GRADES_BY_STAGE[stageParam as StageType] || ALL_GRADES;
        if (gradesForStage.length > 0) setJrGrade(gradesForStage[0]);
        setRegisterModalOpen(true);
      }
    } catch {
      // ignore
    }
  }, [liveSettings.customDivisions, liveSettings.customColleges, stageOptions, systemOptions]);

  useEffect(() => {
    if (stageOptions.length > 0 && !stageOptions.includes(jrStage)) {
      const firstStage = stageOptions[0];
      setJrStage(firstStage);
      setJrGrade((GRADES_BY_STAGE[firstStage as StageType] || ALL_GRADES)[0]);
    }
  }, [stageOptions, jrStage]);

  // Keep diploma track & department synchronized across reloads
  useEffect(() => {
    const activeTracks = diplomaTracksCatalog.filter((t) => t.active && !t.archived);
    if (activeTracks.length > 0 && !activeTracks.some((t) => t.id === jrDiplomaTrackId)) {
      setJrDiplomaTrackId(activeTracks[0].id);
    }
  }, [diplomaTracksCatalog, jrDiplomaTrackId]);

  useEffect(() => {
    const validDepts = diplomaDeptsCatalog.filter(
      (d) => !d.archived && !d.isShared && (!d.trackId || d.trackId === jrDiplomaTrackId)
    );
    if (validDepts.length > 0 && !validDepts.some((d) => d.id === jrDiplomaDeptId)) {
      setJrDiplomaDeptId(validDepts[0].id);
    }
  }, [diplomaDeptsCatalog, jrDiplomaTrackId, jrDiplomaDeptId]);

  useEffect(() => {
    if (!verifiedInvite) return;
    if (verifiedInvite.inviteType === 'student_register') {
      setJrSubmitted(false);
      setDipSubmittedReq(null);
      setRegisterModalOpen(true);
      if (verifiedInvite.preselectedStage) {
        setJrStage(verifiedInvite.preselectedStage);
        setRegistrationMode(
          verifiedInvite.preselectedStage === 'الدبلومة التربوية (التربوي)'
            ? 'diploma_graduate'
            : 'school_student'
        );
        const gradesForStage =
          GRADES_BY_STAGE[verifiedInvite.preselectedStage as StageType] || ALL_GRADES;
        if (verifiedInvite.preselectedGrade) {
          setJrGrade(verifiedInvite.preselectedGrade);
        } else if (gradesForStage.length > 0) {
          setJrGrade(gradesForStage[0]);
        }
        if (
          verifiedInvite.preselectedStage === 'الدبلومة التربوية (التربوي)' &&
          systemOptions.includes('الدبلومة التربوية')
        ) {
          setJrSystem('الدبلومة التربوية');
        }
      } else if (verifiedInvite.preselectedGrade) {
        setJrGrade(verifiedInvite.preselectedGrade);
      }
      if (verifiedInvite.preselectedSubject) {
        setJrSubjects([verifiedInvite.preselectedSubject]);
      }
    } else if (verifiedInvite.inviteType === 'diploma_join') {
      setLinkKind('diploma');
      if (verifiedInvite.diplomaInviteCode) {
        setPendingDiplomaCode(verifiedInvite.diplomaInviteCode);
        setDiplomaCode(verifiedInvite.diplomaInviteCode);
      }
    }
  }, [verifiedInvite, systemOptions]);

  const handleOpenStudentRegisterModal = (targetMode: 'diploma_graduate' | 'school_student' = 'diploma_graduate') => {
    setJrSubmitted(false);
    setDipSubmittedReq(null);
    setDipWizardStep(1);
    setRegistrationMode(targetMode);
    if (targetMode === 'diploma_graduate') {
      setJrStage('الدبلومة التربوية (التربوي)');
    } else if (jrStage === 'الدبلومة التربوية (التربوي)') {
      const nonDip = stageOptions.find((s) => s !== 'الدبلومة التربوية (التربوي)') || STAGES[1];
      setJrStage(nonDip);
      setJrGrade((GRADES_BY_STAGE[nonDip as StageType] || ALL_GRADES)[0]);
    }
    setRegisterModalOpen(true);
    void fetchPublicPlatformSettings().then((loaded) => {
      setLiveSettings(loaded);
    });
  };

  // Interactive Public Trial Quiz State
  const [showTrialQuiz, setShowTrialQuiz] = useState(false);
  const [trialAnswers, setTrialAnswers] = useState<Record<string, string>>({});
  const [trialChecked, setTrialChecked] = useState(false);

  const handleGoogleLogin = async (defaultToJoinRequest = false) => {
    setGoogleAuthHelp(null);
    setLoading(true);
    try {
      if (defaultToJoinRequest) {
        try {
          sessionStorage.setItem('mr_aboo_post_login_tab', 'join_request');
          setRegisterModalOpen(true);
        } catch {
          // ignore
        }
      } else {
        try {
          sessionStorage.removeItem('mr_aboo_post_login_tab');
        } catch {
          // ignore
        }
      }
      await loginWithGoogle();
    } catch (err) {
      const code = getFirebaseAuthErrorCode(err);
      const msg = formatFirebaseAuthError(err, 'google');
      const hostname =
        typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '';
      setGoogleAuthHelp({ code, message: msg, hostname });
      notify('error', `فشل تسجيل الدخول بحساب Google: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGoogleAuthHelp(null);
    const cleanEmail = authEmailInput.trim();
    if (!cleanEmail || !authPasswordInput) {
      notify('error', 'يرجى كتابة البريد الإلكتروني وكلمة المرور.');
      return;
    }
    setLoading(true);
    try {
      if (emailAuthMode === 'signup') {
        if (authPasswordInput.length < 6) {
          notify('error', 'كلمة المرور يجب أن لا تقل عن 6 أحرف أو أرقام.');
          setLoading(false);
          return;
        }
        await registerWithEmailPassword(cleanEmail, authPasswordInput, authNameInput.trim());
        notify(
          'success',
          'تم إنشاء الحساب وإرسال رابط التفعيل إلى بريدك الإلكتروني. يرجى فتح بريدك وتأكيده ثم الضغط على "تم التفعيل — دخول الآن".'
        );
      } else {
        await loginWithEmailPassword(cleanEmail, authPasswordInput);
      }
    } catch (err) {
      notify('error', formatFirebaseAuthError(err, 'email'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = authEmailInput.trim();
    if (!cleanEmail) {
      notify('error', 'اكتب بريدك الإلكتروني أولاً لإرسال رابط استعادة كلمة المرور.');
      return;
    }
    setLoading(true);
    try {
      await resetPasswordByEmail(cleanEmail);
      notify('success', `تم إرسال رابط إعادة تعيين كلمة المرور إلى ${cleanEmail}.`);
    } catch (err) {
      notify('error', formatFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const claimInviteByHash = async (inviteHash: string, targetUid: string) => {
    const inviteRef = doc(db, 'portalInvites', inviteHash);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) {
      notify('error', 'رابط التفعيل أو بيانات الكود غير صالحة. يرجى مراجعة الأستاذ أحمد أبو.');
      return false;
    }
    const invite = inviteSnap.data() as {
      inviteHash: string;
      role: 'student' | 'parent';
      studentId: string;
      parentPhone?: string;
      used: boolean;
    };
    if (invite.used) {
      notify('error', 'هذا الرابط أو الكود مستخدم مسبقاً بحساب آخر. يرجى مراجعة الأستاذ.');
      return false;
    }

    const batch = writeBatch(db);
    batch.update(inviteRef, {
      used: true,
      claimedByUid: targetUid,
    });
    batch.set(doc(db, 'userLinks', targetUid), {
      uid: targetUid,
      role: invite.role,
      studentId: invite.studentId,
      studentIds: [invite.studentId],
      parentPhone: invite.parentPhone || '',
      inviteHash,
      createdAt: new Date().toISOString(),
    });
    await batch.commit();
    return true;
  };

  useEffect(() => {
    if (mode !== 'needs_link' || !userUid || !pendingPortalHash || autoClaimingPortal) return;
    let active = true;
    const clearPendingPortal = () => {
      try {
        sessionStorage.removeItem('mr_aboo_pending_portal_hash');
        const url = new URL(window.location.href);
        url.searchParams.delete('portal');
        url.searchParams.delete('role');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch {
        // ignore URL/sessionStorage errors
      }
      if (active) setPendingPortalHash('');
    };

    setAutoClaimingPortal(true);
    setLoading(true);
    void claimInviteByHash(pendingPortalHash, userUid)
      .then((ok) => {
        clearPendingPortal();
        if (ok && active) {
          notify('success', 'تم تفعيل رابطك الشخصي وفتح بوابتك بنجاح!');
          onLinkedSuccess();
        }
      })
      .catch((err) => {
        console.error('Auto-claim portal link failed:', err);
        clearPendingPortal();
        if (active) {
          notify('error', 'تعذر تفعيل الرابط الشخصي تلقائياً. يمكنك إدخال رقم الهاتف والكود يدوياً.');
        }
      })
      .finally(() => {
        if (active) {
          setAutoClaimingPortal(false);
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [mode, userUid, pendingPortalHash]);

  useEffect(() => {
    if (mode !== 'needs_link' || !userUid || !pendingDiplomaCode || autoClaimingPortal || emailUnverified) {
      return;
    }
    let active = true;
    const clearPendingDiploma = () => {
      try {
        sessionStorage.removeItem('mr_aboo_pending_diploma_code');
        const url = new URL(window.location.href);
        url.searchParams.delete('diploma');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch {
        // ignore
      }
      if (active) setPendingDiplomaCode('');
    };

    setAutoClaimingPortal(true);
    setLoading(true);
    void claimDiplomaInvite({
      rawCode: pendingDiplomaCode,
      userUid,
      userDisplayName,
      userEmail,
    })
      .then((res) => {
        clearPendingDiploma();
        if (active) {
          const deptLabel = res.member.departmentName ? ` (${res.member.departmentName})` : '';
          notify(
            'success',
            res.member.role !== 'member'
              ? `تم تفعيل صلاحية الأدمن بنجاح${deptLabel}!`
              : `تم تفعيل عضويتك في ركن الدبلومة التربوية بنجاح${deptLabel}!`
          );
          onLinkedSuccess();
        }
      })
      .catch((err) => {
        clearPendingDiploma();
        if (active) {
          const msg = err instanceof Error ? err.message : 'تعذر تفعيل دعوة الدبلومة تلقائياً.';
          notify('error', msg);
        }
      })
      .finally(() => {
        if (active) {
          setAutoClaimingPortal(false);
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [mode, userUid, pendingDiplomaCode, userDisplayName, userEmail, emailUnverified]);

  // Load user's own join requests & diploma catalog on needs_link
  useEffect(() => {
    if (!userUid) {
      setUserJoinRequests([]);
      setOwnDiplomaRequests([]);
      return;
    }
    let active = true;
    void Promise.all([
      fetchUserJoinRequests(userUid),
      fetchOwnDiplomaJoinRequests(userUid),
      getDocs(collection(db, 'diplomaTracks')).catch(() => null),
      getDocs(collection(db, 'diplomaDepartments')).catch(() => null),
      getDocs(collection(db, 'diplomaCohorts')).catch(() => null),
      getDocs(collection(db, 'diplomaCourses')).catch(() => null),
    ]).then(([list, dipReqs, trkSnap, dptSnap, cohSnap, crsSnap]) => {
      if (!active) return;
      setUserJoinRequests(list);
      setOwnDiplomaRequests(dipReqs);
      if (trkSnap && trkSnap.docs.length > 0) {
        const trks = trkSnap.docs.map((d) => d.data() as DiplomaTrack).filter((t) => !t.archived);
        if (trks.length > 0) setDiplomaTracksCatalog(trks);
      }
      if (dptSnap && dptSnap.docs.length > 0) {
        const dpts = dptSnap.docs.map((d) => d.data() as DiplomaDepartment).filter((d) => !d.archived && !d.isShared);
        if (dpts.length > 0) setDiplomaDeptsCatalog(dpts);
      }
      if (cohSnap && cohSnap.docs.length > 0) {
        const cohs = cohSnap.docs.map((d) => d.data() as DiplomaCohort).filter((c) => !c.archived);
        if (cohs.length > 0) setDiplomaCohortsCatalog(cohs);
      }
      if (crsSnap && crsSnap.docs.length > 0) {
        const crss = crsSnap.docs.map((d) => d.data() as DiplomaCourse).filter((c) => c.published && !c.archived);
        if (crss.length > 0) setDiplomaCoursesCatalog(crss);
      }
    });
    return () => {
      active = false;
    };
  }, [mode, userUid]);

  // Auto-claim ?code=STU-... directly into student portal
  useEffect(() => {
    if (
      mode !== 'needs_link' ||
      !userUid ||
      !pendingStudentCode ||
      autoClaimingPortal ||
      emailUnverified
    ) {
      return;
    }
    let active = true;
    const clearPendingCode = () => {
      try {
        sessionStorage.removeItem('mr_aboo_pending_student_code');
        const url = new URL(window.location.href);
        url.searchParams.delete('code');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch {
        // ignore
      }
      if (active) setPendingStudentCode('');
    };

    setAutoClaimingPortal(true);
    setLoading(true);
    void claimStudentByCodeOnly(pendingStudentCode, userUid)
      .then((res) => {
        clearPendingCode();
        if (res.ok && active) {
          notify('success', 'تم تفعيل كودك الشخصي وفتح صفحتك مباشرة بنجاح!');
          onLinkedSuccess();
        } else if (active) {
          notify(
            'error',
            res.reason === 'used'
              ? 'هذا الكود مستخدم مسبقاً بحساب آخر. يرجى مراجعة الأستاذ.'
              : 'الكود غير موجود أو لم يتم تفعيله بعد. تأكد من كتابته أو تواصل مع الأستاذ.'
          );
        }
      })
      .catch(() => {
        clearPendingCode();
        if (active) {
          notify('error', 'تعذر التفعيل التلقائي بالكود. يمكنك إدخال الكود في الخانة أدناه.');
        }
      })
      .finally(() => {
        if (active) {
          setAutoClaimingPortal(false);
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [mode, userUid, pendingStudentCode, emailUnverified]);

  const handleClaimPortalCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid) return;
    if (inviteCooldownSec > 0) {
      notify('error', `تم إيقاف التحقق مؤقتاً لمدة ${inviteCooldownSec} ثانية للحماية من التخمين.`);
      return;
    }
    const trimmedCode = accessCode.trim().toUpperCase();
    if (!trimmedCode) {
      notify('error', 'يرجى إدخال كود الدخول الخاص بك.');
      return;
    }
    if (portalEntryMode === 'phone_code' && !phone.trim()) {
      notify('error', 'يرجى إدخال رقم الهاتف المسجل مع الكود.');
      return;
    }

    setLoading(true);
    try {
      if (portalEntryMode === 'code_only') {
        const res = await claimStudentByCodeOnly(trimmedCode, userUid);
        if (res.ok) {
          resetInviteGuard();
          notify('success', 'تم ربط حسابك وفتح صفحتك الشخصية فوراً!');
          onLinkedSuccess();
          return;
        }
        if (res.reason === 'used') {
          recordInviteFailure();
          notify('error', 'هذا الكود مستخدم مسبقاً بحساب آخر. يرجى مراجعة الأستاذ.');
          return;
        }
        if (phone.trim()) {
          const inviteHash = await computeInviteHash(phone, trimmedCode);
          const ok = await claimInviteByHash(inviteHash, userUid);
          if (ok) {
            resetInviteGuard();
            notify('success', 'تم ربط حسابك بالمنصة بنجاح.');
            onLinkedSuccess();
          } else {
            recordInviteFailure();
          }
          return;
        }
        const failInfo = recordInviteFailure();
        notify(
          'error',
          failInfo.lockedUntilMs
            ? 'تم تجاوز الحد المسموح لمحاولات الأكواد؛ تم القفل لمدة 60 ثانية للحماية.'
            : 'الكود غير صحيح أو غير مفعّل بعد. تأكد من الكود أو جرّب الدخول برقم الهاتف + الكود.'
        );
        return;
      }

      const inviteHash = await computeInviteHash(phone, trimmedCode);
      const ok = await claimInviteByHash(inviteHash, userUid);
      if (ok) {
        resetInviteGuard();
        notify('success', 'تم ربط حسابك بالمنصة بنجاح.');
        onLinkedSuccess();
      } else {
        recordInviteFailure();
      }
    } catch (err) {
      console.error('Claim code failed:', err);
      recordInviteFailure();
      notify('error', 'تعذر ربط الكود. تأكد من صحة البيانات وحالة الاتصال.');
    } finally {
      setLoading(false);
    }
  };

  const handleClaimDiplomaCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid) return;
    if (inviteCooldownSec > 0) {
      notify('error', `تم إيقاف التحقق مؤقتاً لمدة ${inviteCooldownSec} ثانية للحماية من التخمين.`);
      return;
    }
    if (emailUnverified) {
      notify('error', 'يرجى تفعيل البريد الإلكتروني أولاً من رسالة التأكيد أو الدخول بحساب Google.');
      return;
    }
    if (!diplomaCode.trim()) {
      notify('error', 'يرجى إدخال كود دعوة الدبلومة التربوية.');
      return;
    }
    setLoading(true);
    try {
      const res = await claimDiplomaInvite({
        rawCode: diplomaCode,
        userUid,
        userDisplayName,
        userEmail,
      });
      resetInviteGuard();
      const deptLabel = res.member.departmentName ? ` (${res.member.departmentName})` : '';
      notify(
        'success',
        res.member.role !== 'member'
          ? `تم تفعيل حسابك كأدمن${deptLabel} بنجاح!`
          : `تم ربط حسابك بركن الدبلومة التربوية التعاوني بنجاح${deptLabel}!`
      );
      onLinkedSuccess();
    } catch (err) {
      const failInfo = recordInviteFailure();
      const msg = failInfo.lockedUntilMs
        ? 'تم قفل إدخال أكواد الدعوة لمدة 60 ثانية بعد عدة محاولات غير صحيحة.'
        : err instanceof Error
        ? err.message
        : 'تعذر تفعيل كود الدبلومة.';
      notify('error', msg);
    } finally {
      setLoading(false);
    }
  };

  const resolvePreviewGroupsForJoin = (
    targetStage: string,
    targetGrade: string,
    targetSystem: string,
    selectedList: string[]
  ): Group[] => {
    return selectedList.map((subj) => {
      const existing = findMatchingGroup(catalogGroups, targetGrade, targetSystem, subj);
      if (existing) return existing;
      return buildStandaloneSubjectGroup({
        stage: targetStage,
        grade: targetGrade,
        system: targetSystem,
        subject: subj,
        monthlyFee: liveSettings.defaultMonthlyFee || 250,
      });
    });
  };

  const toggleJrSubject = (subj: string) => {
    const isRemoving = jrSubjects.includes(subj);
    if (isRemoving) {
      if (jrSubjects.length > 1) {
        setJrSubjects((prev) => prev.filter((item) => item !== subj));
      }
      return;
    }

    setJrSubjects((prev) => [...prev, subj]);
    if (subj === 'التربوي' && jrStage !== 'الدبلومة التربوية (التربوي)') {
      const dipStage = 'الدبلومة التربوية (التربوي)';
      setJrStage(dipStage);
      setJrGrade(GRADES_BY_STAGE[dipStage][0]);
      if (systemOptions.includes('الدبلومة التربوية')) {
        setJrSystem('الدبلومة التربوية');
      }
    } else if (subj === 'التاريخ' && jrStage !== 'المرحلة الثانوية') {
      const secStage = 'المرحلة الثانوية';
      setJrStage(secStage);
      setJrGrade(GRADES_BY_STAGE[secStage][2] || GRADES_BY_STAGE[secStage][0]);
      if (systemOptions.includes('الثانوية العامة')) {
        setJrSystem('الثانوية العامة');
      }
    } else if (
      subj === 'الدراسات الاجتماعية' &&
      (jrStage === 'رياض الأطفال (KG)' ||
        jrStage === 'الدبلومة التربوية (التربوي)' ||
        jrStage === 'المرحلة الثانوية')
    ) {
      const prepStage = 'المرحلة الإعدادية';
      setJrStage(prepStage);
      setJrGrade(GRADES_BY_STAGE[prepStage][0]);
      if (systemOptions.includes('التربية والتعليم')) {
        setJrSystem('التربية والتعليم');
      }
    }
  };

  const teacherSenderPhone = getTeacherSenderWhatsAppPhone(platformSettings);

  const handleSubmitJoinRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = jrStudentName.trim();
    const cleanedPhone = normalizePhoneDigits(jrStudentPhone);
    const phoneError = formatWhatsAppPhoneValidationError(jrStudentPhone);
    if (trimmedName.length < 2) {
      notify('error', 'يرجى إدخال اسم الطالب الكامل (حرفان على الأقل).');
      return;
    }
    if (phoneError) {
      notify('error', phoneError);
      return;
    }
    if (!jrStage.trim()) {
      notify('error', 'يرجى اختيار المرحلة الدراسية.');
      return;
    }

    const trimmedPhone = cleanedPhone;

    setGoogleAuthHelp(null);
    setLoading(true);
    try {
      let targetUid = userUid;
      if (!targetUid) {
        if (jrUseEmailAuth) {
          if (!jrEmail.trim() || jrPassword.length < 6) {
            notify('error', 'يرجى إدخال بريد إلكتروني صحيح وكلمة مرور لا تقل عن 6 أحرف.');
            setLoading(false);
            return;
          }
          try {
            const cred = await registerWithEmailPassword(jrEmail.trim(), jrPassword, trimmedName);
            targetUid = cred.user.uid;
          } catch (regErr) {
            if (getFirebaseAuthErrorCode(regErr) === 'auth/email-already-in-use') {
              const cred = await loginWithEmailPassword(jrEmail.trim(), jrPassword);
              targetUid = cred.user.uid;
            } else {
              throw regErr;
            }
          }
        } else {
          try {
            sessionStorage.setItem('mr_aboo_post_login_tab', 'join_request');
          } catch {
            // ignore
          }
          const cred = await loginWithGoogle();
          targetUid = cred.user.uid;
        }
      }
      if (!targetUid) {
        notify('error', 'تعذر تأكيد الحساب لإرسال الطلب، يرجى المحاولة مرة أخرى.');
        return;
      }

      const selectedSubjects = jrSubjects.length > 0 ? jrSubjects : [subjectOptions[0]];
      const resolvedStage = jrStage.trim();
      const resolvedGrade = jrGrade || resolvedStage;
      const resolvedParentName =
        jrParentName.trim().length >= 2 ? jrParentName.trim() : trimmedName;
      const resolvedParentPhone =
        jrParentPhone.trim().length >= 6 ? jrParentPhone.trim() : trimmedPhone;
      const previewGroups = resolvePreviewGroupsForJoin(
        resolvedStage,
        resolvedGrade,
        jrSystem,
        selectedSubjects
      );
      const needsInst = ACADEMIC_AFFILIATION_OPTIONS.find(
        (o) => o.value === jrAffiliationType
      )?.needsInstitution;

      const existingPendingReq = userJoinRequests.find(
        (r) =>
          r.status === 'pending' &&
          isSameStudentRecord(
            {
              fullName: r.studentName,
              studentPhone: r.studentPhone,
              parentPhone: r.parentPhone,
              stage: r.stage,
              grade: r.grade,
            },
            {
              fullName: trimmedName,
              studentPhone: trimmedPhone,
              parentPhone: resolvedParentPhone,
              stage: resolvedStage,
              grade: resolvedGrade,
            }
          )
      );
      const createdReq: JoinRequest = {
        id: existingPendingReq?.id || makeId('join'),
        uid: targetUid,
        studentName: trimmedName,
        studentPhone: trimmedPhone,
        parentName: resolvedParentName,
        parentPhone: resolvedParentPhone,
        stage: resolvedStage,
        grade: resolvedGrade,
        system: jrSystem,
        subject: selectedSubjects[0],
        subjects: selectedSubjects,
        preferredGroupId: previewGroups[0]?.id,
        academicAffiliationType: jrAffiliationType,
        universityName: needsInst ? jrUniversity.trim() : undefined,
        facultyName: needsInst ? jrFaculty.trim() : undefined,
        azharCampus:
          needsInst && jrUniversity.includes('الأزهر') ? jrAzharCampus : undefined,
        notes: jrNotes.trim(),
        referredByCode: jrReferralCode.trim().toUpperCase() || undefined,
        status: 'pending',
        createdAt: existingPendingReq?.createdAt || new Date().toISOString(),
      };
      await saveJoinRequest(createdReq);
      setUserJoinRequests((prev) => [createdReq, ...prev.filter((x) => x.id !== createdReq.id)]);
      try {
        sessionStorage.removeItem('mr_aboo_post_login_tab');
      } catch {
        // ignore
      }
      setJrSubmitted(true);
      notify('success', 'تم تسجيل طلب الطالب بنجاح وإرساله إلى الأستاذ.');
    } catch (err) {
      const authCode = getFirebaseAuthErrorCode(err);
      if (authCode) {
        const authMsg = formatFirebaseAuthError(err, jrUseEmailAuth ? 'email' : 'google');
        if (!jrUseEmailAuth) {
          const hostname =
            typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '';
          setGoogleAuthHelp({ code: authCode, message: authMsg, hostname });
        }
        notify('error', authMsg);
      } else {
        const msg = err instanceof Error ? err.message : '';
        notify(
          'error',
          msg
            ? `تعذر إرسال طلب التسجيل: ${msg}`
            : 'تعذر إرسال طلب التسجيل، يرجى التأكد من الاتصال.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  // Educational Diploma Graduate 5-Step Helpers & Validation
  const managedUniversities: DiplomaUniversityItem[] = useMemo(() => {
    const raw = liveSettings.diplomaUniversities;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.filter((u) => u.active !== false);
    }
    return DEFAULT_DIPLOMA_UNIVERSITIES;
  }, [liveSettings.diplomaUniversities]);

  const filteredUniversities = useMemo(() => {
    const q = dipUniSearch.trim().toLowerCase();
    return managedUniversities.filter((u) => {
      if (dipUniCategory !== 'all' && u.category !== dipUniCategory) return false;
      if (q && !u.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [managedUniversities, dipUniCategory, dipUniSearch]);

  const selectedUniversityObj = useMemo(() => {
    if (!dipSelectedUniId) return null;
    return managedUniversities.find((u) => u.id === dipSelectedUniId) || null;
  }, [managedUniversities, dipSelectedUniId]);

  const resolvedUniversityName = dipCustomUniMode
    ? dipCustomUniName.trim()
    : selectedUniversityObj?.name || '';

  const availableFacultiesForUni = useMemo(() => {
    const list: Array<{ name: string; departments: string[] }> = [];
    const pushUnique = (name: string, departments?: string[]) => {
      const trimmed = name.trim();
      if (!trimmed || list.some((x) => x.name === trimmed)) return;
      const kwMatch = DEFAULT_FACULTY_DEPARTMENTS_BY_KEYWORD.find((k) =>
        trimmed.includes(k.facultyMatch)
      );
      list.push({
        name: trimmed,
        departments: departments?.length ? departments : kwMatch?.departments || ['التخصص العام'],
      });
    };

    if (!dipCustomUniMode && selectedUniversityObj?.faculties?.length) {
      for (const f of selectedUniversityObj.faculties) {
        pushUnique(f.name, f.departments);
      }
    }

    const extraCustom = (liveSettings.customColleges || []).filter((c) => c.active);
    for (const c of extraCustom) {
      pushUnique(c.name, []);
    }

    if (dipFacultySector === 'all' || dipFacultySector === 'general') {
      for (const fName of GENERAL_EGYPTIAN_FACULTIES) {
        pushUnique(fName);
      }
    }
    if (dipFacultySector === 'all' || dipFacultySector === 'azhar') {
      for (const fName of AL_AZHAR_FACULTIES) {
        pushUnique(fName);
      }
    }

    const q = dipFacultySearch.trim().toLowerCase();
    return q ? list.filter((f) => f.name.toLowerCase().includes(q)) : list;
  }, [
    dipCustomUniMode,
    selectedUniversityObj,
    liveSettings.customColleges,
    dipFacultySector,
    dipFacultySearch,
  ]);

  const resolvedFacultyName = dipCustomFacultyMode
    ? dipCustomFacultyName.trim()
    : dipSelectedFaculty.trim();

  const availableAcademicDepts = useMemo(() => {
    const exact = availableFacultiesForUni.find((f) => f.name === resolvedFacultyName);
    let base: string[] = exact?.departments?.length ? [...exact.departments] : [];
    if (base.length === 0) {
      const kwMatch = resolvedFacultyName
        ? DEFAULT_FACULTY_DEPARTMENTS_BY_KEYWORD.find((k) =>
            resolvedFacultyName.includes(k.facultyMatch)
          )
        : undefined;
      base = kwMatch
        ? [...kwMatch.departments]
        : [
            'اللغة العربية وآدابها',
            'التاريخ',
            'الجغرافيا',
            'علم الاجتماع',
            'علم النفس',
            'الفلسفة',
            'الدراسات الاجتماعية',
            'اللغة الإنجليزية',
            'الرياضيات',
            'العلوم',
          ];
    }
    const q = dipDeptSearch.trim().toLowerCase();
    return q ? base.filter((d) => d.toLowerCase().includes(q)) : base;
  }, [availableFacultiesForUni, resolvedFacultyName, dipDeptSearch]);

  const resolvedAcademicDepartment = dipUnknownDeptFlag
    ? dipManualDeptName.trim() || 'قسم غير موجود (بانتظار مراجعة الإدارة)'
    : dipSelectedAcademicDept.trim();

  const activeDiplomaTracks = useMemo(() => {
    const active = diplomaTracksCatalog.filter((t) => t.active && !t.archived);
    return active.length > 0
      ? active
      : DEFAULT_DIPLOMA_TRACKS.map((t) => ({
          ...t,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        }));
  }, [diplomaTracksCatalog]);

  const selectedTrackObj =
    activeDiplomaTracks.find((t) => t.id === jrDiplomaTrackId) || activeDiplomaTracks[0];

  const diplomaEligibility = useMemo(() => {
    return evaluateDiplomaEligibility({
      config: liveSettings.diplomaEligibilityConfig || DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG,
      trackId: selectedTrackObj?.id || jrDiplomaTrackId,
      facultyName: resolvedFacultyName,
      academicDepartment: resolvedAcademicDepartment,
      unknownDepartmentFlag: dipUnknownDeptFlag,
      academicQualification: dipQualification,
    });
  }, [
    liveSettings.diplomaEligibilityConfig,
    selectedTrackObj,
    jrDiplomaTrackId,
    resolvedFacultyName,
    resolvedAcademicDepartment,
    dipUnknownDeptFlag,
    dipQualification,
  ]);

  const optionalSuggestedSubjects = useMemo(() => {
    if (diplomaEligibility.allowedSubjects.length > 0) {
      return diplomaEligibility.allowedSubjects;
    }
    const catalog = liveSettings.diplomaEligibilityConfig?.teachingSubjectsCatalog;
    return catalog && catalog.length > 0
      ? catalog
      : DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG.teachingSubjectsCatalog;
  }, [diplomaEligibility.allowedSubjects, liveSettings.diplomaEligibilityConfig]);

  const effectiveRawWhatsapp = dipSameAsMobile ? dipMobilePhone : dipWhatsappPhone;
  const formattedWhatsappWithCode = useMemo(() => {
    const raw = effectiveRawWhatsapp.trim();
    if (!raw) return '';
    const digits = raw.replace(/\D+/g, '');
    if (!digits) return '';
    if (raw.startsWith('+')) return `+${digits}`;
    if (dipCountryCode === '+20') {
      if (digits.startsWith('20')) return `+${digits}`;
      if (digits.startsWith('01')) return `+2${digits}`;
      return `+20${digits}`;
    }
    if (dipCountryCode === 'other') return `+${digits}`;
    return `${dipCountryCode}${digits.replace(/^0+/, '')}`;
  }, [effectiveRawWhatsapp, dipCountryCode]);

  const isWhatsappValidForDiploma = useMemo(() => {
    const digits = formattedWhatsappWithCode.replace(/\D+/g, '');
    if (dipCountryCode === '+20') {
      return /^201[0125][0-9]{8}$/.test(digits);
    }
    return digits.length >= 10 && digits.length <= 15 && !/^(\d)\1{6,}$/.test(digits);
  }, [formattedWhatsappWithCode, dipCountryCode]);

  const validateDiplomaStep = (step: 1 | 2 | 3): string | null => {
    if (step === 1) {
      if (dipFullName.trim().length < 2) return 'يرجى إدخال الاسم الكامل (حرفان على الأقل).';
      if (dipMobilePhone.replace(/\D+/g, '').length < 9) return 'يرجى إدخال رقم الهاتف المحمول الصحيح.';
      if (!isWhatsappValidForDiploma) {
        return dipCountryCode === '+20'
          ? 'يرجى إدخال رقم واتساب مصري فعال يبدأ بـ 010 أو 011 أو 012 أو 015 (11 رقماً).'
          : 'يرجى إدخال رقم واتساب دولي فعال مع مفتاح الدولة (من 10 إلى 15 رقماً).';
      }
      if (!selectedTrackObj) return 'يرجى اختيار المسار التربوي المطلوب.';
    }
    if (step === 2) {
      if (!resolvedFacultyName || resolvedFacultyName.length < 2) {
        return 'يرجى اختيار أو كتابة الكلية التي تخرجت منها وحصلت منها على شهادتك الأصلية.';
      }
    }
    return null;
  };

  const toggleDipSubject = (subj: string) => {
    setDipSelectedSubjects((prev) => {
      if (prev.includes(subj)) {
        return prev.filter((s) => s !== subj);
      }
      const cap = diplomaEligibility.maxSubjects > 0 ? diplomaEligibility.maxSubjects : 4;
      if (prev.length >= cap) {
        notify('info', `الحد الأقصى المختار هو ${cap} تخصصات.`);
        return prev;
      }
      return [...prev, subj];
    });
  };

  const handleSubmitDiplomaWizard = async () => {
    const step1Err = validateDiplomaStep(1);
    if (step1Err) {
      notify('error', step1Err);
      setDipWizardStep(1);
      return;
    }
    if (!selectedTrackObj) return;

    // Resolve matched internal DiplomaDepartment for downstream scoping & RBAC isolation
    const trackDepts = diplomaDeptsCatalog.filter(
      (d) => !d.archived && !d.isShared && (!d.trackId || d.trackId === selectedTrackObj.id)
    );
    const primaryKeyword = dipSelectedSubjects[0] || resolvedAcademicDepartment;
    const matchedDept =
      (primaryKeyword
        ? trackDepts.find((d) => d.name.includes(primaryKeyword) || primaryKeyword.includes(d.name))
        : undefined) ||
      trackDepts[0] ||
      diplomaDeptsCatalog.find((d) => !d.isShared) ||
      diplomaDeptsCatalog[0];

    const resolvedDeptLabel = matchedDept?.name || selectedTrackObj.name;
    const resolvedUniCategory: UniversityCategory | undefined = resolvedUniversityName
      ? dipCustomUniMode
        ? 'private'
        : selectedUniversityObj?.category || 'public'
      : resolvedFacultyName.includes('الأزهر')
      ? 'azhar'
      : 'public';

    const effectiveDiplomaCollege =
      dipDiplomaCollege.trim() || DEFAULT_DAMANHOUR_DIPLOMA_COLLEGES[0];

    setLoading(true);
    try {
      const created = await submitDiplomaJoinRequest({
        ...(userUid ? { uid: userUid } : {}),
        applicantType: 'student',
        fullName: dipFullName.trim(),
        ...(userEmail ? { email: userEmail } : {}),
        phone: normalizePhoneDigits(dipMobilePhone) || dipMobilePhone.trim(),
        whatsappPhone: formattedWhatsappWithCode,
        diplomaFlag: true,
        trackId: selectedTrackObj.id,
        trackName: selectedTrackObj.name,
        departmentId: matchedDept?.id || 'dept_general',
        departmentName: resolvedDeptLabel,
        ...(resolvedUniCategory ? { universityCategory: resolvedUniCategory } : {}),
        ...(resolvedUniversityName
          ? { universityName: resolvedUniversityName }
          : resolvedFacultyName.includes('الأزهر')
          ? { universityName: 'جامعة الأزهر (القاهرة والأقاليم — بنين وبنات)' }
          : {}),
        ...(resolvedFacultyName ? { facultyName: resolvedFacultyName } : {}),
        diplomaGrantingCollege: effectiveDiplomaCollege,
        ...(resolvedAcademicDepartment ? { academicDepartment: resolvedAcademicDepartment } : {}),
        unknownDepartmentFlag: dipUnknownDeptFlag,
        ...(dipQualification.trim() ? { academicQualification: dipQualification.trim() } : {}),
        selectedTeachingSubjects: dipSelectedSubjects,
        requestedCourseIds: [],
        notes:
          [
            resolvedUniversityName.includes('الأزهر') || resolvedFacultyName.includes('الأزهر')
              ? `فرع الأزهر: ${jrAzharCampus}`
              : '',
            dipNotes.trim(),
          ]
            .filter(Boolean)
            .join(' — ') || undefined,
      });

      setDipSubmittedReq(created);
      setGuestDiplomaRequests((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
      if (userUid) {
        setOwnDiplomaRequests((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
      }
      notify(
        'success',
        'تم إرسال طلب الالتحاق بالدبلوم التربوي بنجاح ووصوله فوراً للوحة الإدارة للمراجعة!'
      );
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'تعذر إرسال طلب الالتحاق، يرجى التأكد من الاتصال.'
      );
    } finally {
      setLoading(false);
    }
  };

  const jrAvailableGrades = GRADES_BY_STAGE[jrStage as StageType] || ALL_GRADES;

  const renderStudentRegistrationModal = () => {
    if (!registerModalOpen) return null;
    const isDiplomaFlow = registrationMode === 'diploma_graduate';
    const qualificationList =
      liveSettings.diplomaEligibilityConfig?.academicQualifications?.length
        ? liveSettings.diplomaEligibilityConfig.academicQualifications
        : DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG.academicQualifications;

    return (
      <div
        className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/65 backdrop-blur-sm p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-register-modal-title"
        onClick={() => !loading && closeRegisterModal()}
      >
        <div className="flex min-h-full items-center justify-center py-4 sm:py-8">
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 bg-[#0A192F] text-white border-b border-[#D4AF37]/35 shrink-0">
              <div>
                <h3 id="student-register-modal-title" className="text-base sm:text-lg font-display font-bold flex items-center gap-2">
                  <GraduationCap className="w-5 h-5 text-[#D4AF37]" />
                  <span>
                    {isDiplomaFlow
                      ? 'استمارة الالتحاق بالدبلوم التربوي (للخريجين)'
                      : 'طلب انضمام طالب (المراحل التعليمية)'}
                  </span>
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  {isDiplomaFlow
                    ? 'خطوات مبسطة وواضحة للخريجين الجامعيين بدون كلمة مرور أو اختيار مواد مقررات داخلية'
                    : 'سجّل بياناتك الأساسية وموادك الدراسية ليتم ضمك إلى مجموعتك'}
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={closeRegisterModal}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="إغلاق نافذة التسجيل"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="px-5 sm:px-6 pt-3 pb-2 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="max-w-lg mx-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setRegistrationMode('diploma_graduate');
                    setJrStage('الدبلومة التربوية (التربوي)');
                    setJrSubmitted(false);
                    setDipSubmittedReq(null);
                    setDipWizardStep(1);
                  }}
                  className={`py-2 px-3 rounded-lg font-bold transition-colors ${
                    registrationMode === 'diploma_graduate'
                      ? 'bg-[#0A192F] text-[#D4AF37] shadow-sm'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                  }`}
                >
                  🎓 الدبلوم التربوي (للخريجين)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegistrationMode('school_student');
                    if (jrStage === 'الدبلومة التربوية (التربوي)') {
                      const nextSt = stageOptions.find((s) => s !== 'الدبلومة التربوية (التربوي)') || STAGES[1];
                      setJrStage(nextSt);
                      setJrGrade((GRADES_BY_STAGE[nextSt as StageType] || ALL_GRADES)[0]);
                    }
                  }}
                  className={`py-2 px-3 rounded-lg font-bold transition-colors ${
                    registrationMode === 'school_student'
                      ? 'bg-[#0A192F] text-[#D4AF37] shadow-sm'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                  }`}
                >
                  🏫 طالب مدرسة (عام / أزهر)
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {verifiedInvite && verifiedInvite.inviteType === 'student_register' && (
                <div className="mb-4 rounded-xl border border-emerald-400/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 text-xs space-y-1">
                  <p className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>دعوة تسجيل موثّقة عبر المنصة: {verifiedInvite.label}</span>
                  </p>
                </div>
              )}

              {isDiplomaFlow ? (
                dipSubmittedReq ? (
                  /* STEP 5 COMPLETE SUMMARY */
                  <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20 p-5 sm:p-6 space-y-4 text-xs">
                    <div className="text-center space-y-2">
                      <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
                      <h4 className="text-base font-display font-bold text-emerald-900 dark:text-emerald-300">
                        تم استلام طلب التحاقك بالدبلوم التربوي بنجاح!
                      </h4>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        حالة الطلب الحالية:{' '}
                        <span className="inline-block px-2.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200 font-bold">
                          جديد — بانتظار مراجعة الإدارة
                        </span>
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 p-4 space-y-2 text-right">
                      <div className="flex flex-wrap justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-bold text-[#0A192F] dark:text-[#D4AF37]">ملخص طلبك المسجل</span>
                        <span className="font-mono text-[11px] text-slate-500" dir="ltr">#{dipSubmittedReq.id}</span>
                      </div>
                      <p><strong>الاسم:</strong> {dipSubmittedReq.fullName}</p>
                      <p>
                        <strong>رقم الواتساب للتفعيل:</strong>{' '}
                        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">
                          {dipSubmittedReq.whatsappPhone || dipSubmittedReq.phone}
                        </span>
                      </p>
                      <p><strong>المسار المختار:</strong> {dipSubmittedReq.trackName}</p>
                      <p>
                        <strong>جهة الحصول على الدبلوم التربوي:</strong>{' '}
                        {dipSubmittedReq.diplomaGrantingCollege || DEFAULT_DAMANHOUR_DIPLOMA_COLLEGES[0]}
                      </p>
                      {(dipSubmittedReq.facultyName || dipSubmittedReq.universityName) && (
                        <p>
                          <strong>كلية التخرج الأصلية:</strong>{' '}
                          {[dipSubmittedReq.facultyName, dipSubmittedReq.universityName].filter(Boolean).join(' — ')}
                        </p>
                      )}
                      {(dipSubmittedReq.academicDepartment || dipSubmittedReq.academicQualification) && (
                        <p>
                          <strong>المؤهل / القسم:</strong>{' '}
                          {[dipSubmittedReq.academicQualification, dipSubmittedReq.academicDepartment]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                      <p>
                        <strong>التخصصات المختارة:</strong>{' '}
                        {dipSubmittedReq.selectedTeachingSubjects && dipSubmittedReq.selectedTeachingSubjects.length > 0
                          ? dipSubmittedReq.selectedTeachingSubjects.join(' · ')
                          : 'تُحدد تلقائياً حسب مسارك التربوي عند القبول'}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#D4AF37]/40 bg-amber-50/60 dark:bg-amber-950/20 p-3.5 space-y-1.5 text-slate-700 dark:text-slate-200">
                      <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                        ماذا يحدث بعد الإرسال والمتابعة الفورية؟
                      </p>
                      <p>1) وصل طلبك الآن فوراً إلى لوحة تحكم الإدارة للمراجعة والقبول.</p>
                      <p>2) يمكنك إرسال إشعار واتساب فوري للأستاذ بالضغط على الزر الأخضر بالأسفل لسرعة المتابعة.</p>
                      <p>3) فور القبول سيصلك <strong>كود التفعيل ورابط الدخول المباشر</strong> على رقم الواتساب المؤكد أعلاه.</p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <a
                        href={buildWhatsAppUrl(
                          teacherSenderPhone,
                          [
                            `السلام عليكم أستاذ أحمد أبو 👋`,
                            `قدمت طلب التحاق بالدبلوم التربوي:`,
                            `• الاسم: ${dipSubmittedReq.fullName}`,
                            `• المسار: ${dipSubmittedReq.trackName}`,
                            `• جهة الدبلوم: ${dipSubmittedReq.diplomaGrantingCollege || DEFAULT_DAMANHOUR_DIPLOMA_COLLEGES[0]}`,
                            dipSubmittedReq.facultyName || dipSubmittedReq.universityName
                              ? `• الكلية/الجامعة: ${[dipSubmittedReq.facultyName, dipSubmittedReq.universityName].filter(Boolean).join(' - ')}`
                              : '',
                            dipSubmittedReq.academicQualification || dipSubmittedReq.academicDepartment
                              ? `• المؤهل/القسم: ${[dipSubmittedReq.academicQualification, dipSubmittedReq.academicDepartment].filter(Boolean).join(' - ')}`
                              : '',
                            dipSubmittedReq.selectedTeachingSubjects?.length
                              ? `• التخصص: ${dipSubmittedReq.selectedTeachingSubjects.join('، ')}`
                              : '',
                            `• رقم الواتساب لاستلام كود التفعيل: ${dipSubmittedReq.whatsappPhone || dipSubmittedReq.phone}`,
                          ]
                            .filter(Boolean)
                            .join('\n')
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 font-bold shadow-sm"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>إرسال رسالة إشعار فورية لواتساب الأستاذ</span>
                      </a>
                      <button
                        type="button"
                        onClick={closeRegisterModal}
                        className="rounded-xl bg-[#0A192F] text-white px-5 py-2.5 font-bold"
                      >
                        إغلاق
                      </button>
                    </div>
                  </div>
                ) : (
                  /* STREAMLINED 3-STEP EDUCATIONAL DIPLOMA WIZARD */
                  <div className="space-y-5 text-xs">
                    {/* Visual Stepper */}
                    <div className="grid grid-cols-3 gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                      {[
                        { num: 1 as const, title: '1) بياناتك والمسار' },
                        { num: 2 as const, title: '2) كلية التخرج والدبلوم *' },
                        { num: 3 as const, title: '3) المراجعة والإرسال' },
                      ].map((st) => {
                        const isCurrent = dipWizardStep === st.num;
                        const isDone = dipWizardStep > st.num;
                        return (
                          <button
                            key={st.num}
                            type="button"
                            onClick={() => {
                              if (st.num < dipWizardStep) setDipWizardStep(st.num);
                            }}
                            className={`flex flex-col items-center gap-1 rounded-xl px-2 py-2 border transition-colors ${
                              isCurrent
                                ? 'border-[#D4AF37] bg-[#0A192F] text-[#D4AF37] font-bold'
                                : isDone
                                ? 'border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'border-slate-200 dark:border-slate-800 text-slate-400'
                            }`}
                          >
                            <span className="font-mono text-[11px]">{isDone ? '✓' : st.num}</span>
                            <span className="text-[11px] leading-tight text-center">{st.title}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* STEP 1: Essential Info + Educational Track */}
                    {dipWizardStep === 1 && (
                      <div className="space-y-4">
                        <div>
                          <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                            1) الاسم الكامل <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={dipFullName}
                            onChange={(e) => setDipFullName(e.target.value)}
                            placeholder="الاسم الثلاثي أو الرباعي"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                              2) رقم الهاتف / الواتساب <span className="text-rose-500">*</span>
                            </label>
                            <input
                              type="tel"
                              dir="ltr"
                              value={dipMobilePhone}
                              onChange={(e) => setDipMobilePhone(e.target.value)}
                              placeholder="010xxxxxxxx"
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                            />
                          </div>
                          <div>
                            <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                              مفتاح الدولة للواتساب
                            </label>
                            <select
                              value={dipCountryCode}
                              onChange={(e) =>
                                setDipCountryCode(
                                  e.target.value as '+20' | '+966' | '+971' | '+965' | '+962' | 'other'
                                )
                              }
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm font-semibold"
                            >
                              <option value="+20">مصر (+20)</option>
                              <option value="+966">السعودية (+966)</option>
                              <option value="+971">الإمارات (+971)</option>
                              <option value="+965">الكويت (+965)</option>
                              <option value="+962">الأردن (+962)</option>
                              <option value="other">دولة أخرى (أدخل المفتاح مع الرقم)</option>
                            </select>
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2">
                          <label className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={dipSameAsMobile}
                              onChange={(e) => setDipSameAsMobile(e.target.checked)}
                              className="w-4 h-4 accent-[#0A192F]"
                            />
                            <span>رقم الواتساب الفعال هو نفس رقم الهاتف المحمول</span>
                          </label>
                          {!dipSameAsMobile && (
                            <input
                              type="tel"
                              dir="ltr"
                              value={dipWhatsappPhone}
                              onChange={(e) => setDipWhatsappPhone(e.target.value)}
                              placeholder="أدخل رقم الواتساب الفعال"
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#D4AF37]"
                            />
                          )}
                          {formattedWhatsappWithCode && (
                            <p
                              className={`text-[11px] font-semibold flex items-center gap-1.5 ${
                                isWhatsappValidForDiploma
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isWhatsappValidForDiploma ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    واتساب صالح:{' '}
                                    <span className="font-mono" dir="ltr">{formattedWhatsappWithCode}</span>
                                  </span>
                                </>
                              ) : (
                                <>
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {dipCountryCode === '+20'
                                      ? 'الرقم المصري الصالح يجب أن يبدأ بـ 010/011/012/015 ويتكون من 11 رقماً.'
                                      : 'تحقق من طول رقم الواتساب مع مفتاح الدولة (10–15 رقماً).'}
                                  </span>
                                </>
                              )}
                            </p>
                          )}
                        </div>

                        {/* Track Selection Directly in Step 1 */}
                        <div className="space-y-2.5 pt-1">
                          <div>
                            <label className="block font-bold text-slate-800 dark:text-slate-200">
                              3) اختر المسار التربوي <span className="text-rose-500">*</span>
                            </label>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              اختر مسار الدبلوم التربوي المناسب لك، ثم حدد كلية تخرجك الأصلية في الخطوة التالية.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 gap-2.5">
                            {activeDiplomaTracks.map((trk) => {
                              const selected = selectedTrackObj?.id === trk.id;
                              return (
                                <button
                                  key={trk.id}
                                  type="button"
                                  onClick={() => setJrDiplomaTrackId(trk.id)}
                                  className={`text-right rounded-2xl border-2 p-3.5 transition-all flex items-start gap-3 ${
                                    selected
                                      ? 'border-[#D4AF37] bg-[#0A192F] text-white shadow-md'
                                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-[#D4AF37]/60'
                                  }`}
                                >
                                  <span className="text-xl shrink-0">{trk.icon || '🎓'}</span>
                                  <div className="flex-1 space-y-0.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className={`text-xs sm:text-sm font-bold ${selected ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                                        {trk.name}
                                      </p>
                                      {selected && (
                                        <span className="px-2 py-0.5 rounded-md bg-[#D4AF37] text-[#0A192F] text-[10px] font-bold">
                                          مختار
                                        </span>
                                      )}
                                    </div>
                                    {trk.description && (
                                      <p className={`text-[11px] leading-relaxed ${selected ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                                        {trk.description}
                                      </p>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 2: Fixed Damanhour Diploma College + MANDATORY Egyptian Graduation College */}
                    {dipWizardStep === 2 && (
                      <div className="space-y-4">
                        {/* Fixed / Known Damanhour Educational Diploma Granting College */}
                        <div className="rounded-2xl border-2 border-[#C89B3C]/60 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5">
                              <GraduationCap className="w-4 h-4 shrink-0" />
                              <span>جهة الحصول على الدبلوم التربوي (أساسية ومعتمدة تلقائياً)</span>
                            </p>
                            <span className="px-2 py-0.5 rounded-md bg-[#0A192F] text-[#D4AF37] text-[10px] font-bold">
                              كلية التربية — دمنهور بنين وبنات
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                            جهة دراسة الدبلوم التربوي ثابتة افتراضياً على كلية التربية بدمنهور (بنين وبنات)، ويمكنك التبديل بينها وبين فرع الأزهر بدمنهور بضغطة واحدة:
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {DEFAULT_DAMANHOUR_DIPLOMA_COLLEGES.map((col) => {
                              const active = dipDiplomaCollege === col;
                              return (
                                <button
                                  key={col}
                                  type="button"
                                  onClick={() => setDipDiplomaCollege(col)}
                                  className={`rounded-xl border px-3 py-2 text-right text-[11px] font-bold transition-colors ${
                                    active
                                      ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F] shadow-sm'
                                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#C89B3C]'
                                  }`}
                                >
                                  {col}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* MANDATORY Graduation College (All Egyptian Colleges: Azhar + Public/MOE + All Fields) */}
                        <div className="rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/50 p-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <label className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <Building2 className="w-4 h-4 text-[#D4AF37]" />
                                <span>
                                  الكلية التي تخرجت منها وحصلت منها على شهادتك الأصلية{' '}
                                  <span className="text-rose-500">*</span>
                                </span>
                              </label>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                إجباري — اختر كليتك من جميع كليات مصر (جامعة الأزهر بنين وبنات + التربية والتعليم + كافة المجالات).
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setDipCustomFacultyMode((v) => !v)}
                              className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] underline shrink-0"
                            >
                              {dipCustomFacultyMode ? 'الاختيار من قائمة كليات مصر' : 'كتابة الكلية يدوياً'}
                            </button>
                          </div>

                          {!dipCustomFacultyMode ? (
                            <div className="space-y-2">
                              <div className="flex flex-wrap gap-1.5">
                                {(
                                  [
                                    { id: 'all', label: 'جميع كليات مصر (أزهر وعام)' },
                                    { id: 'azhar', label: 'كليات جامعة الأزهر (بنين وبنات)' },
                                    { id: 'general', label: 'كليات الجامعات والمعاهد (تربية وتعليم وكل المجالات)' },
                                  ] as const
                                ).map((sec) => (
                                  <button
                                    key={sec.id}
                                    type="button"
                                    onClick={() => setDipFacultySector(sec.id)}
                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                      dipFacultySector === sec.id
                                        ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {sec.label}
                                  </button>
                                ))}
                              </div>

                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                                <input
                                  type="search"
                                  value={dipFacultySearch}
                                  onChange={(e) => setDipFacultySearch(e.target.value)}
                                  placeholder="ابحث عن كلية تخرجك (مثلاً: اللغة العربية، أصول الدين، التربية، الآداب، العلوم، التجارة...)"
                                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-3 py-2 text-xs"
                                />
                              </div>

                              <select
                                value={dipSelectedFaculty}
                                onChange={(e) => {
                                  const nextFac = e.target.value;
                                  setDipSelectedFaculty(nextFac);
                                  setDipDeptSearch('');
                                  if (nextFac.includes('الأزهر') && !dipSelectedUniId && !dipCustomUniMode) {
                                    const azharUni = managedUniversities.find((u) => u.category === 'azhar');
                                    if (azharUni) setDipSelectedUniId(azharUni.id);
                                  }
                                }}
                                className="w-full rounded-xl border-2 border-[#D4AF37]/70 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
                              >
                                <option value="">— اختر كلية تخرجك الأصلية (مطلوب) —</option>
                                {availableFacultiesForUni.map((f) => (
                                  <option key={f.name} value={f.name}>
                                    {f.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={dipCustomFacultyName}
                              onChange={(e) => setDipCustomFacultyName(e.target.value)}
                              placeholder="اكتب اسم الكلية أو المعهد الذي تخرجت منه *"
                              className="w-full rounded-xl border-2 border-[#D4AF37] bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
                            />
                          )}
                        </div>

                        {/* Graduation University */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                              <Building2 className="w-4 h-4 text-[#D4AF37]" />
                              <span>الجامعة التي تخرجت منها (اختياري)</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => setDipCustomUniMode((v) => !v)}
                              className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] underline"
                            >
                              {dipCustomUniMode ? 'اختيار من قائمة الجامعات' : 'كتابة الجامعة يدوياً'}
                            </button>
                          </div>

                          {!dipCustomUniMode ? (
                            <div className="space-y-2">
                              <div className="flex flex-wrap gap-1.5">
                                {(
                                  [
                                    { id: 'all', label: 'الكل' },
                                    { id: 'azhar', label: UNIVERSITY_CATEGORY_LABELS.azhar },
                                    { id: 'public', label: UNIVERSITY_CATEGORY_LABELS.public },
                                    { id: 'national', label: UNIVERSITY_CATEGORY_LABELS.national },
                                    { id: 'private', label: UNIVERSITY_CATEGORY_LABELS.private },
                                  ] as const
                                ).map((cat) => (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setDipUniCategory(cat.id)}
                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                      dipUniCategory === cat.id
                                        ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {cat.label}
                                  </button>
                                ))}
                              </div>
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                                <input
                                  type="search"
                                  value={dipUniSearch}
                                  onChange={(e) => setDipUniSearch(e.target.value)}
                                  placeholder="ابحث باسم جامعة التخرج (الأزهر، دمنهور، القاهرة، الإسكندرية...)"
                                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-3 py-2 text-xs"
                                />
                              </div>
                              <select
                                value={dipSelectedUniId}
                                onChange={(e) => {
                                  setDipSelectedUniId(e.target.value);
                                }}
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
                              >
                                <option value="">غير محدد / اختر جامعة التخرج</option>
                                {filteredUniversities.map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <input
                              type="text"
                              value={dipCustomUniName}
                              onChange={(e) => setDipCustomUniName(e.target.value)}
                              placeholder="اكتب اسم الجامعة أو المعهد الذي تخرجت منه"
                              className="w-full rounded-xl border border-[#D4AF37] bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
                            />
                          )}
                        </div>

                        {(resolvedUniversityName.includes('الأزهر') || resolvedFacultyName.includes('الأزهر')) && (
                          <div>
                            <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                              فرع جامعة الأزهر للتخرج (اختياري)
                            </label>
                            <select
                              value={jrAzharCampus}
                              onChange={(e) => setJrAzharCampus(e.target.value)}
                              className="w-full rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                            >
                              {AL_AZHAR_CAMPUSES.map((c) => (
                                <option key={c} value={c}>
                                  {c}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block font-bold text-slate-800 dark:text-slate-200 mb-1">
                              المؤهل الأصلي الحاصل عليه
                            </label>
                            <select
                              value={dipQualification}
                              onChange={(e) => setDipQualification(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
                            >
                              <option value="">غير محدد</option>
                              {qualificationList.map((q) => (
                                <option key={q} value={q}>
                                  {q}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="font-bold text-slate-800 dark:text-slate-200">
                                قسم التخرج الجامعي (اختياري)
                              </label>
                              <button
                                type="button"
                                onClick={() => setDipUnknownDeptFlag((v) => !v)}
                                className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${
                                  dipUnknownDeptFlag
                                    ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 text-amber-900 dark:text-amber-200'
                                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {dipUnknownDeptFlag ? '✓ كتابة القسم يدوياً' : 'كتابة قسم غير موجود'}
                              </button>
                            </div>

                            {!dipUnknownDeptFlag ? (
                              <select
                                value={dipSelectedAcademicDept}
                                onChange={(e) => setDipSelectedAcademicDept(e.target.value)}
                                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                              >
                                <option value="">غير محدد الآن (تخطي)</option>
                                {availableAcademicDepts.map((dept) => (
                                  <option key={dept} value={dept}>
                                    {dept}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                value={dipManualDeptName}
                                onChange={(e) => setDipManualDeptName(e.target.value)}
                                placeholder="اكتب اسم قسمك أو تخصصك (اختياري)..."
                                className="w-full rounded-xl border border-amber-400 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                              />
                            )}
                          </div>
                        </div>

                        {/* Optional Teaching Subject Selection */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="font-bold text-slate-800 dark:text-slate-200">
                              التخصص / مواد التدريس (اختياري)
                            </label>
                            {dipSelectedSubjects.length > 0 && (
                              <span className="font-mono text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                                المختار: {dipSelectedSubjects.length}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            {optionalSuggestedSubjects.slice(0, 9).map((subj) => {
                              const checked = dipSelectedSubjects.includes(subj);
                              return (
                                <button
                                  key={subj}
                                  type="button"
                                  onClick={() => toggleDipSubject(subj)}
                                  className={`flex items-center justify-between gap-1.5 rounded-xl border px-3 py-2 text-right transition-colors ${
                                    checked
                                      ? 'border-[#D4AF37] bg-[#0A192F] text-[#D4AF37] font-bold'
                                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#D4AF37]/60'
                                  }`}
                                >
                                  <span className="truncate">{subj}</span>
                                  {checked && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* STEP 3: Final Review & Submit WITHOUT Password */}
                    {dipWizardStep === 3 && (
                      <div className="space-y-4">
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2 text-right">
                          <h4 className="font-bold text-sm text-[#0A192F] dark:text-[#D4AF37] border-b border-slate-200 dark:border-slate-700 pb-2">
                            المراجعة النهائية قبل الإرسال
                          </h4>
                          <p><strong>الاسم الكامل:</strong> {dipFullName}</p>
                          <p>
                            <strong>الهاتف / الواتساب:</strong>{' '}
                            <span className="font-mono" dir="ltr">{dipMobilePhone}</span> — واتساب:{' '}
                            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400" dir="ltr">
                              {formattedWhatsappWithCode}
                            </span>
                          </p>
                          <p><strong>المسار التربوي:</strong> {selectedTrackObj?.name}</p>
                          <p>
                            <strong>جهة الحصول على الدبلوم التربوي:</strong>{' '}
                            {dipDiplomaCollege || DEFAULT_DAMANHOUR_DIPLOMA_COLLEGES[0]}
                          </p>
                          <p>
                            <strong>كلية وجامعة التخرج الأصلية:</strong>{' '}
                            {[resolvedFacultyName, resolvedUniversityName].filter(Boolean).join(' — ')}
                          </p>
                          {(dipQualification || resolvedAcademicDepartment) && (
                            <p>
                              <strong>المؤهل / القسم:</strong>{' '}
                              {[dipQualification, resolvedAcademicDepartment].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          <p>
                            <strong>التخصصات المختارة:</strong>{' '}
                            {dipSelectedSubjects.length > 0
                              ? dipSelectedSubjects.join(' · ')
                              : 'تُحدد مع الإدارة بعد القبول'}
                          </p>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                            ملاحظات إضافية للإدارة (اختياري)
                          </label>
                          <textarea
                            rows={2}
                            value={dipNotes}
                            onChange={(e) => setDipNotes(e.target.value)}
                            placeholder="أي تفاصيل أو استفسارات ترغب في إرفاقها مع الطلب..."
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                          />
                        </div>

                        <div className="rounded-xl border border-emerald-300/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 text-[11px] text-emerald-900 dark:text-emerald-200 leading-relaxed">
                          لا يُطلب منك إنشاء كلمة مرور الآن — يصل طلبك فوراً لإدارة المنصة، وفور القبول يصلك كود التفعيل ورابط الدخول المباشر لتأكيد حسابك في خطوة التفعيل.
                        </div>
                      </div>
                    )}

                    {/* Wizard Navigation Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                      {dipWizardStep > 1 ? (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => setDipWizardStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 font-bold text-slate-700 dark:text-slate-200"
                        >
                          <ArrowRight className="w-4 h-4" />
                          <span>السابق</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={closeRegisterModal}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 font-semibold text-slate-600 dark:text-slate-300"
                        >
                          إلغاء
                        </button>
                      )}

                      {dipWizardStep < 3 ? (
                        <button
                          type="button"
                          onClick={() => {
                            const err = validateDiplomaStep(dipWizardStep);
                            if (err) {
                              notify('error', err);
                              return;
                            }
                            setDipWizardStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s));
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-[#D4AF37] px-5 py-2.5 font-bold"
                        >
                          <span>
                            {dipWizardStep === 1 ? 'التالي: كلية التخرج والدبلوم' : 'التالي: المراجعة والإرسال'}
                          </span>
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void handleSubmitDiplomaWizard()}
                          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 font-bold disabled:opacity-60"
                        >
                          <Send className="w-4 h-4" />
                          <span>{loading ? 'جاري إرسال الطلب...' : 'إرسال طلب الالتحاق بالدبلوم'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )
              ) : jrSubmitted ? (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 p-6 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                    تم إرسال طلب تسجيل دخول الطالب بنجاح
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    وصل طلبك الآن فوراً إلى لوحة تحكم الأستاذ للمراجعة، وتم حفظ رقم الواتساب المؤكد الخاص بك (
                    <span className="font-mono font-bold text-slate-900 dark:text-white" dir="ltr">
                      {normalizePhoneDigits(jrStudentPhone) || jrStudentPhone.trim()}
                    </span>
                    ). اضغط أدناه لإرسال إشعار فوري على واتساب الأستاذ ومتابعة قبولك واستلام كود الدخول المباشر.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <a
                      href={buildWhatsAppUrl(
                        teacherSenderPhone,
                        [
                          `السلام عليكم أستاذ أحمد أبو 👋`,
                          `أنا الطالب/ة: ${jrStudentName.trim()}`,
                          `قدمت طلب تسجيل في: ${jrStage} (${jrGrade})`,
                          `رقم الواتساب الخاص بي لاستلام الكود والرابط: ${normalizePhoneDigits(jrStudentPhone) || jrStudentPhone.trim()}`,
                          `رابط المنصة: ${getShareableAppOrigin()}`,
                        ].join('\n')
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-bold"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>إرسال إشعار لواتساب الأستاذ ({teacherSenderPhone})</span>
                    </a>
                    <button
                      type="button"
                      onClick={closeRegisterModal}
                      className="inline-flex items-center justify-center rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold"
                    >
                      إغلاق
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitJoinRequest} className="space-y-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      الاسم الكامل للطالب <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      placeholder="مثال: أحمد محمد محمود إبراهيم"
                      value={jrStudentName}
                      onChange={(e) => setJrStudentName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      رقم الواتساب الفعلي للطالب (لاستلام كود التسجيل والرابط المباشر){' '}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      minLength={10}
                      placeholder="010xxxxxxxx (رقم واتساب حقيقي)"
                      value={jrStudentPhone}
                      onChange={(e) => setJrStudentPhone(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                    />
                    {jrStudentPhone.trim().length > 0 && !isRealWhatsAppPhone(jrStudentPhone) && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        {formatWhatsAppPhoneValidationError(jrStudentPhone)}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        المرحلة الدراسية <span className="text-red-500">*</span>
                      </label>
                      <select
                        required
                        value={jrStage}
                        onChange={(e) => {
                          const nextStage = e.target.value;
                          if (nextStage === 'الدبلومة التربوية (التربوي)') {
                            setRegistrationMode('diploma_graduate');
                            setDipWizardStep(1);
                          }
                          setJrStage(nextStage);
                          const gradesForStage = GRADES_BY_STAGE[nextStage as StageType] || ALL_GRADES;
                          setJrGrade(gradesForStage[0]);
                        }}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                      >
                        {stageOptions.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        الصف الدراسي
                      </label>
                      <select
                        value={jrGrade}
                        onChange={(e) => setJrGrade(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                      >
                        {jrAvailableGrades.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      جهة الدراسة والانتماء (8 تصنيفات)
                    </label>
                    <select
                      value={jrAffiliationType}
                      onChange={(e) => setJrAffiliationType(e.target.value as AcademicAffiliationType)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                    >
                      {ACADEMIC_AFFILIATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        اسم ولي الأمر (اختياري)
                      </label>
                      <input
                        type="text"
                        placeholder="الاسم ثنائي أو ثلاثي"
                        value={jrParentName}
                        onChange={(e) => setJrParentName(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        هاتف ولي الأمر (اختياري)
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        placeholder="010xxxxxxxx"
                        value={jrParentPhone}
                        onChange={(e) => setJrParentPhone(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        النظام التعليمي
                      </label>
                      <select
                        value={jrSystem}
                        onChange={(e) => setJrSystem(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                      >
                        {systemOptions.filter((s) => s !== 'الدبلومة التربوية').map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        ملاحظات إضافية (اختياري)
                      </label>
                      <input
                        type="text"
                        placeholder="موعد مفضل أو مدرسة"
                        value={jrNotes}
                        onChange={(e) => setJrNotes(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      كود دعوة صديق (اختياري — يمنح صديقك +25 نقطة تميز)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="REF-XXXXXX"
                      value={jrReferralCode}
                      onChange={(e) => setJrReferralCode(e.target.value.toUpperCase())}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      المواد الدراسية المطلوبة
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {subjectOptions.filter((subj) => subj !== 'التربوي').map((subj) => {
                        const active = jrSubjects.includes(subj);
                        return (
                          <button
                            key={subj}
                            type="button"
                            onClick={() => toggleJrSubject(subj)}
                            className={`px-3 py-1.5 rounded-lg border font-semibold transition-colors ${
                              active
                                ? 'border-[#C89B3C] bg-[#0A192F] text-[#D4AF37]'
                                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {subj}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {!userUid && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          طريقة تأكيد الحساب عند الإرسال:
                        </span>
                        <button
                          type="button"
                          onClick={() => setJrUseEmailAuth((v) => !v)}
                          className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] underline"
                        >
                          {jrUseEmailAuth ? 'استخدام حساب Google' : 'التسجيل ببريد وكلمة مرور بدلاً من Google'}
                        </button>
                      </div>
                      {jrUseEmailAuth ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="email"
                            dir="ltr"
                            placeholder="name@edu.eg أو gmail.com"
                            value={jrEmail}
                            onChange={(e) => setJrEmail(e.target.value)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                            required
                          />
                          <input
                            type="password"
                            dir="ltr"
                            placeholder="كلمة المرور (6+ أحرف)"
                            value={jrPassword}
                            onChange={(e) => setJrPassword(e.target.value)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                            required
                          />
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          عند الضغط على إرسال الطلب سيُطلب تأكيد حساب Google مرة واحدة لحفظ طلبك.
                        </p>
                      )}
                    </div>
                  )}

                  {googleAuthHelp && !userUid && (
                    <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/30 p-3 text-xs space-y-2 text-rose-900 dark:text-rose-200">
                      <p className="font-bold flex items-start gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <span>{googleAuthHelp.message}</span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {googleAuthHelp.code === 'auth/unauthorized-domain' && googleAuthHelp.hostname && (
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await copyTextSafely(googleAuthHelp.hostname || '');
                              notify(ok ? 'success' : 'info', ok ? 'تم نسخ النطاق لإضافته في Firebase Console.' : googleAuthHelp.hostname || '');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-700 text-white px-2.5 py-1 text-[11px] font-bold"
                          >
                            <Copy className="w-3 h-3" />
                            <span>نسخ النطاق ({googleAuthHelp.hostname})</span>
                          </button>
                        )}
                        {!jrUseEmailAuth && (
                          <button
                            type="button"
                            onClick={() => {
                              setJrUseEmailAuth(true);
                              setGoogleAuthHelp(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-400 bg-white dark:bg-slate-900 text-rose-800 dark:text-rose-200 px-2.5 py-1 text-[11px] font-bold"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>التسجيل بالبريد وكلمة المرور بدلاً من Google</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={closeRegisterModal}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white py-2.5 px-5 text-sm font-bold transition-colors disabled:opacity-60 min-h-[44px]"
                    >
                      <UserPlus className="w-4 h-4 text-[#D4AF37]" />
                      <span>{loading ? 'جاري التسجيل...' : 'تأكيد وإرسال طلب التسجيل'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const trialScore = TRIAL_SAMPLE_QUIZ.filter((q) => trialAnswers[q.id] === q.correct).length;

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-slate-50 dark:bg-[#071120] text-slate-900 dark:text-slate-100">
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0A192F]/90 backdrop-blur-md">
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandEmblem size="sm" />
            <span className="font-display font-bold text-base sm:text-lg text-[#0A192F] dark:text-[#D4AF37] truncate">
              𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenMap && (
              <button
                type="button"
                onClick={onOpenMap}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-semibold text-[#0A192F] dark:text-[#D4AF37] hover:border-[#C89B3C] hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="خريطة الكليات والجامعات (Google Maps)"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">خريطة الكليات</span>
              </button>
            )}
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onToggleDark}
              className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={darkMode ? 'الوضع النهاري' : 'الوضع الليلي'}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full min-w-0 flex items-start lg:items-center justify-center px-3 sm:px-4 py-5 sm:py-10 overflow-x-clip">
        <div className="w-full max-w-5xl min-w-0 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch min-w-0">
            {/* Teacher Identity Column */}
            <section className="lg:col-span-7 min-w-0 rounded-2xl bg-[#0A192F] text-white p-5 sm:p-10 border border-[#C89B3C]/30 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-4">
                  <TeacherAvatar size="lg" />
                  <div>
                    <p className="text-xs font-medium text-[#D4AF37]">المنصة التعليمية والإدارية الذكية</p>
                    <h1 className="mt-1 text-2xl sm:text-3xl font-display font-extrabold tracking-tight text-white">
                      𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜
                    </h1>
                    <p className="mt-1 text-sm text-slate-300">
                      {effectiveHeroTagline || 'نظام متكامل لإدارة العملية التعليمية ومتابعة الطلاب وأولياء الأمور'}
                    </p>
                  </div>
                </div>

                {effectiveTeacherBio && (
                  <p className="mt-4 text-xs sm:text-sm text-slate-200 leading-relaxed border-r-2 border-[#D4AF37] pr-3">
                    {effectiveTeacherBio}
                  </p>
                )}

                <div className="mt-6">
                  <TeacherGalleryShowcase darkSurface />
                </div>

                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                    <div className="flex items-center gap-2 text-[#D4AF37] text-sm font-semibold">
                      <BookOpen className="w-4 h-4" />
                      <span>التخصصات التعليمية</span>
                    </div>
                    <ul className="mt-2.5 space-y-1.5 text-sm text-slate-200">
                      <li>• اللغة العربية (الابتدائية والإعدادية)</li>
                      <li>• الدراسات الاجتماعية (الابتدائية والإعدادية)</li>
                      <li>• التاريخ (المرحلة الثانوية)</li>
                      <li>• التربوي والجامعات والكليات المصرية</li>
                    </ul>
                  </div>

                  <div className="rounded-xl bg-white/5 border border-white/10 p-4">
                    <div className="flex items-center gap-2 text-[#D4AF37] text-sm font-semibold">
                      <ShieldCheck className="w-4 h-4" />
                      <span>الأنظمة والجامعات المدعومة</span>
                    </div>
                    <ul className="mt-2.5 space-y-1.5 text-sm text-slate-200">
                      <li>• جامعة الأزهر الشريف (جميع الفروع والكليات)</li>
                      <li>• الجامعات الحكومية والأهلية المصرية · التربية والتعليم</li>
                      <li>• الدبلومة التربوية والمسارات التخصصية</li>
                      <li>• امتحانات إلكترونية وتقارير فورية</li>
                    </ul>
                  </div>
                </div>

                {/* Published External Colleges, Al-Azhar Portal & Smart Divisions */}
                <div className="mt-4 rounded-xl bg-white/5 border border-[#C89B3C]/35 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#D4AF37]">
                      <Globe className="w-3.5 h-3.5" />
                      <span>الكليات وبوابة جامعة الأزهر والأقسام المنشورة (اضغط للتسجيل المباشر)</span>
                    </span>
                    <span className="text-[10px] text-slate-300 tabular-nums">
                      {publishedExternalColleges.length + publishedExternalDivisions.length + 1} مسار متاح
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenStudentRegisterModal('diploma_graduate')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-100 px-3 py-1.5 text-[11px] font-bold transition-colors"
                    >
                      <GraduationCap className="w-3.5 h-3.5 text-emerald-300" />
                      <span>بوابة جامعة الأزهر والدبلوم التربوي (التحاق مباشر)</span>
                    </button>

                    {publishedExternalColleges.map((col) => (
                      <button
                        key={`ext_col_${col.id}`}
                        type="button"
                        onClick={() => {
                          setJrUniversity(col.universityName);
                          setJrFaculty(col.name);
                          setDipCustomUniMode(true);
                          setDipCustomUniName(col.universityName);
                          setDipCustomFacultyMode(true);
                          setDipCustomFacultyName(col.name);
                          if (col.campusBranch && AL_AZHAR_CAMPUSES.includes(col.campusBranch)) {
                            setJrAzharCampus(col.campusBranch);
                          }
                          handleOpenStudentRegisterModal('diploma_graduate');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-[#C89B3C]/50 text-white px-3 py-1.5 text-[11px] font-semibold transition-colors"
                      >
                        <span>{col.icon}</span>
                        <span>{col.name}</span>
                      </button>
                    ))}

                    {publishedExternalDivisions.map((div) => (
                      <button
                        key={`ext_div_${div.id}`}
                        type="button"
                        onClick={() => {
                          const isDip = div.stageFilter === 'الدبلومة التربوية (التربوي)';
                          if (div.stageFilter && stageOptions.includes(div.stageFilter)) {
                            setJrStage(div.stageFilter);
                            const grades = GRADES_BY_STAGE[div.stageFilter as StageType] || ALL_GRADES;
                            setJrGrade(div.gradeFilter || grades[0]);
                          }
                          if (div.subjectFilter) setJrSubjects([div.subjectFilter]);
                          handleOpenStudentRegisterModal(isDip ? 'diploma_graduate' : 'school_student');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-slate-100 px-3 py-1.5 text-[11px] font-semibold transition-colors"
                      >
                        <span>{div.icon}</span>
                        <span>{div.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-300">
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#D4AF37]" />
                  <span className="tabular-nums font-mono" dir="ltr">
                    {(liveSettings.phones && liveSettings.phones.length > 0
                      ? liveSettings.phones.slice(0, 2)
                      : ['01069128848', '01120296310']
                    ).join(' · ')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCertLookupInput(verifyCertCode || '');
                      setCertLookupOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/15 text-white px-3 py-2 text-xs font-bold"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                    <span>التحقق من شهادة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTrialQuiz((s) => !s)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 text-xs font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{showTrialQuiz ? 'إخفاء التجربة التفاعلية' : 'جرّب اختباراً تفاعلياً الآن'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Authentication / Portal Linking / Join Request Column */}
            <section className="lg:col-span-5 min-w-0 rounded-2xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-5 sm:p-8 flex flex-col justify-center">
              {mode === 'signed_out' ? (
                <div>
                  {verifiedInvite && (
                    <div className="mb-4 rounded-xl border border-emerald-400/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-3.5 text-xs space-y-1">
                      <p className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span>دعوة موثّقة عبر Firestore: {verifiedInvite.label}</span>
                      </p>
                      {verifiedInvite.recipientName && (
                        <p className="text-slate-700 dark:text-slate-200">
                          مرسلة إلى: <span className="font-bold">{verifiedInvite.recipientName}</span>
                        </p>
                      )}
                      {verifiedInvite.inviteType === 'student_register' && (
                        <button
                          type="button"
                          onClick={() => handleOpenStudentRegisterModal('school_student')}
                          className="mt-1 inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 text-[11px] font-bold"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>فتح استمارة تسجيل الطالب الآن</span>
                        </button>
                      )}
                    </div>
                  )}
                  {pendingStudentCode && !pendingPortalHash && (
                    <div className="mb-4 rounded-xl border border-[#C89B3C] bg-[#C89B3C]/10 p-3.5 text-xs space-y-1">
                      <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                        كود دخول الطالب المباشر جاهز ({pendingStudentCode})
                      </p>
                      <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                        سجّل الدخول بحساب Google أو بالبريد الآن وسيتم نقلك مباشرة إلى صفحتك الشخصية فوراً بالكود الخاص بك!
                      </p>
                    </div>
                  )}
                  {pendingPortalHash && (
                    <div className="mb-4 rounded-xl border border-[#C89B3C] bg-[#C89B3C]/10 p-3.5 text-xs space-y-1">
                      <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                        رابط التسجيل الشخصي الخاص بك جاهز
                      </p>
                      <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                        اضغط «تسجيل الدخول عبر Google» الآن وسيتم تفعيل حسابك وفتح صفحتك الشخصية فوراً دون إدخال الكود يدوياً.
                      </p>
                    </div>
                  )}
                  {pendingDiplomaCode && !pendingPortalHash && (
                    <div className="mb-4 rounded-xl border border-[#C89B3C] bg-[#C89B3C]/10 p-3.5 text-xs space-y-1">
                      <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                        دعوة الانضمام إلى الدبلومة التربوية جاهزة ({pendingDiplomaCode})
                      </p>
                      <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                        سجّل الدخول بحساب Google أو بالبريد الإلكتروني وكلمة المرور الآن لتفتح لك مساحة القسم التربوي المحددة لك (مذكرات PDF، امتحانات بتايمر، التكليفات والإنذارات).
                      </p>
                    </div>
                  )}
                  <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                    تسجيل الدخول المحمي إلى المنصة
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    تحقق تلقائي من الهوية والصلاحيات عبر الخادم وقاعدة البيانات لكل دور:
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-2 text-[11px]">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-2.5 space-y-0.5">
                      <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">المعلم والإدارة</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        تحكم كامل أو بصلاحيات محددة موثّقة
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-2.5 space-y-0.5">
                      <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">الطالب (STU)</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        بياناتك وامتحاناتك فقط بعزل كامل
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-2.5 space-y-0.5">
                      <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">ولي الأمر (PAR)</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        متابعة درجات وحضور الأبناء فقط
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-3">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleGoogleLogin(false)}
                      className="w-full flex items-center justify-center gap-3 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white py-3.5 px-5 text-sm font-semibold transition-colors disabled:opacity-60 min-h-[48px]"
                    >
                      <LogIn className="w-5 h-5 text-[#D4AF37]" />
                      <span>{loading ? 'جاري التحقق من الحساب...' : 'تسجيل الدخول عبر Google'}</span>
                    </button>

                    {googleAuthHelp && (
                      <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/30 p-3 text-xs space-y-2 text-rose-900 dark:text-rose-200">
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold flex items-start gap-1.5 leading-relaxed">
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                            <span>{googleAuthHelp.message}</span>
                          </p>
                          <button
                            type="button"
                            onClick={() => setGoogleAuthHelp(null)}
                            className="p-0.5 text-rose-500 hover:text-rose-700 shrink-0"
                            aria-label="إغلاق التنبيه"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {googleAuthHelp.code === 'auth/unauthorized-domain' && googleAuthHelp.hostname && (
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await copyTextSafely(googleAuthHelp.hostname || '');
                                notify(ok ? 'success' : 'info', ok ? 'تم نسخ النطاق لإضافته في Firebase Console.' : googleAuthHelp.hostname || '');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-700 text-white px-2.5 py-1 text-[11px] font-bold"
                            >
                              <Copy className="w-3 h-3" />
                              <span>نسخ النطاق ({googleAuthHelp.hostname})</span>
                            </button>
                          )}
                          {(googleAuthHelp.code === 'auth/popup-blocked' ||
                            googleAuthHelp.code === 'auth/operation-not-supported-in-this-environment' ||
                            googleAuthHelp.code === 'auth/web-storage-unsupported') && (
                            <>
                              <a
                                href={typeof window !== 'undefined' ? window.location.href : '/'}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1 text-[11px] font-bold"
                              >
                                <Globe className="w-3 h-3 text-[#D4AF37]" />
                                <span>فتح المنصة في تبويب مستقل</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowEmailAuth(true);
                                  setGoogleAuthHelp(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-400 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold"
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>استخدام البريد وكلمة المرور</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => setShowEmailAuth((v) => !v)}
                      className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-[#C89B3C] text-slate-800 dark:text-slate-100 py-2.5 px-4 text-xs sm:text-sm font-bold transition-colors min-h-[44px]"
                    >
                      <KeyRound className="w-4 h-4 text-[#C89B3C]" />
                      <span>
                        {showEmailAuth
                          ? 'إخفاء الدخول بالبريد وكلمة المرور'
                          : 'الدخول أو التسجيل بالبريد الإلكتروني وكلمة المرور'}
                      </span>
                    </button>

                    {showEmailAuth && (
                      <form
                        onSubmit={(e) => void handleEmailPasswordSubmit(e)}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-4 space-y-3 text-xs"
                      >
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                          <button
                            type="button"
                            onClick={() => setEmailAuthMode('signin')}
                            className={`py-1.5 rounded-md font-bold transition-colors ${
                              emailAuthMode === 'signin'
                                ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37]'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            لديّ حساب (دخول)
                          </button>
                          <button
                            type="button"
                            onClick={() => setEmailAuthMode('signup')}
                            className={`py-1.5 rounded-md font-bold transition-colors ${
                              emailAuthMode === 'signup'
                                ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37]'
                                : 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            حساب جديد بالبريد
                          </button>
                        </div>

                        {emailAuthMode === 'signup' && (
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              الاسم الكامل
                            </label>
                            <input
                              type="text"
                              value={authNameInput}
                              onChange={(e) => setAuthNameInput(e.target.value)}
                              placeholder="مثال: د. محمد علي / أ. سارة"
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                              required
                            />
                          </div>
                        )}

                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            البريد الإلكتروني (جامعي أو شخصي — للجميع)
                          </label>
                          <input
                            type="email"
                            dir="ltr"
                            value={authEmailInput}
                            onChange={(e) => setAuthEmailInput(e.target.value)}
                            placeholder="name@azhar.edu.eg أو name@gmail.com"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                            required
                          />
                          <p className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-400 leading-relaxed">
                            يُقبل الدخول والتسجيل بجميع الإيميلات الجامعية (الأزهر وكل جامعات مصر .edu.eg) والإيميلات العادية (Gmail / Yahoo / Outlook) لأي متعلم داخل الجامعة أو خارجها بدون أي قيود.
                          </p>
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="font-semibold text-slate-700 dark:text-slate-300">
                              كلمة المرور
                            </label>
                            {emailAuthMode === 'signin' && (
                              <button
                                type="button"
                                onClick={() => void handleForgotPassword()}
                                className="text-[11px] font-semibold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                              >
                                نسيت كلمة المرور؟
                              </button>
                            )}
                          </div>
                          <input
                            type="password"
                            dir="ltr"
                            value={authPasswordInput}
                            onChange={(e) => setAuthPasswordInput(e.target.value)}
                            placeholder="••••••••"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                            required
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] text-white py-2.5 px-4 text-xs sm:text-sm font-bold hover:bg-[#102A43] disabled:opacity-60 min-h-[42px]"
                        >
                          <LogIn className="w-4 h-4 text-[#D4AF37]" />
                          <span>
                            {emailAuthMode === 'signup'
                              ? 'إنشاء الحساب وإرسال رابط التأكيد'
                              : 'تسجيل الدخول بالبريد وكلمة المرور'}
                          </span>
                        </button>
                      </form>
                    )}

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleOpenStudentRegisterModal('diploma_graduate')}
                      data-testid="diploma-graduate-register-cta"
                      className="w-full flex items-center justify-center gap-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-5 text-sm font-bold transition-colors disabled:opacity-60 min-h-[48px]"
                    >
                      <GraduationCap className="w-4 h-4 text-emerald-100" />
                      <span>الالتحاق بالدبلوم التربوي (للخريجين — تسجيل سريع ومبسط)</span>
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleOpenStudentRegisterModal('school_student')}
                      data-testid="student-new-register-cta"
                      className="w-full flex items-center justify-center gap-2.5 rounded-xl border-2 border-[#C89B3C] bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 text-[#0A192F] dark:text-[#D4AF37] py-3 px-5 text-sm font-bold transition-colors disabled:opacity-60 min-h-[48px]"
                    >
                      <UserPlus className="w-4 h-4 text-[#C89B3C]" />
                      <span>تسجيل دخول طالب جديد (المراحل التعليمية)</span>
                    </button>

                    {guestDiplomaRequests.length > 0 && (
                      <div className="rounded-xl border border-emerald-300/70 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 text-xs space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-emerald-900 dark:text-emerald-200">
                              طلبك المرسل مسبقاً: {guestDiplomaRequests[0].fullName}
                            </p>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {guestDiplomaRequests[0].trackName} · {guestDiplomaRequests[0].academicDepartment || guestDiplomaRequests[0].departmentName}
                            </p>
                            <p className="text-[10px] font-mono text-slate-500 mt-0.5" dir="ltr">
                              #{guestDiplomaRequests[0].id} · {guestDiplomaRequests[0].whatsappPhone || guestDiplomaRequests[0].phone}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setDipSubmittedReq(guestDiplomaRequests[0]);
                              setRegistrationMode('diploma_graduate');
                              setRegisterModalOpen(true);
                            }}
                            className="shrink-0 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-2.5 py-1.5 text-[11px] font-bold"
                          >
                            عرض الملخص
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
                    <p>• المدرس والمساعدون الإداريون يدخلون مباشرة إلى لوحة الإدارة.</p>
                    <p>• خريجو الجامعات يختارون «الالتحاق بالدبلوم التربوي» للتسجيل بدون كلمة مرور حتى وصول كود التفعيل.</p>
                    <p>• أدمن القسم أو من معه كود دعوة (DIP-...) يدخل بحساب Google أو البريد لتفعيل الكود فوراً.</p>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                      {emailUnverified
                        ? 'تأكيد البريد الإلكتروني أولاً'
                        : linkKind === 'diploma'
                        ? 'ربط دعوة القسم التربوي (أدمن أو طالب)'
                        : 'ربط حساب الطالب أو ولي الأمر'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => logoutAccount()}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-red-600"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>تبديل الحساب</span>
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    الحساب المسجل: <span className="font-mono">{userEmail}</span>
                  </p>

                  {!emailUnverified &&
                    userJoinRequests.length === 0 &&
                    ownDiplomaRequests.length === 0 && (
                      <div className="mt-3 rounded-xl border border-emerald-300/70 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 text-xs text-emerald-950 dark:text-emerald-200 leading-relaxed">
                        <p className="font-bold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>تم توثيق حساب Google بنجاح!</span>
                        </p>
                        <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300">
                          إذا كان معك كود تفعيل (STU-... أو DIP-...) أدخله بالأسفل للدخول فوراً، وإذا كنت طالباً جديداً وليس معك كود بعد اختر أحد أزرار التسجيل بالأسفل لإرسال طلبك مباشرة.
                        </p>
                      </div>
                    )}

                  {emailUnverified && (
                    <div className="mt-4 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/25 p-4 space-y-3 text-xs">
                      <p className="font-bold text-amber-900 dark:text-amber-200">
                        أرسلنا رسالة تفعيل إلى بريدك الإلكتروني ({userEmail})
                      </p>
                      <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                        لحماية حسابات الأقسام التربوية، افتح رابط التفعيل المرسل في بريدك (أو مجلد الرسائل غير المرغوب فيها Spam) ثم اضغط الزر أدناه للدخول المباشر، أو سجّل بحساب Google بدون انتظار.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={verifyingBusy}
                          onClick={async () => {
                            if (!onReloadVerification) return;
                            setVerifyingBusy(true);
                            try {
                              await onReloadVerification();
                            } finally {
                              setVerifyingBusy(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 font-bold disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
                          <span>{verifyingBusy ? 'جاري الفحص...' : 'تم التفعيل — دخول الآن'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={verifyingBusy}
                          onClick={async () => {
                            if (!onResendVerification) return;
                            setVerifyingBusy(true);
                            try {
                              await onResendVerification();
                            } finally {
                              setVerifyingBusy(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-semibold"
                        >
                          <span>إعادة إرسال رابط التفعيل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleGoogleLogin(false)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] text-[#9A721C] dark:text-[#D4AF37] px-3 py-2 font-bold"
                        >
                          <LogIn className="w-3.5 h-3.5" />
                          <span>الدخول بحساب Google فوراً</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => setLinkKind('portal')}
                      className={`py-2 px-2.5 rounded-lg font-bold transition-colors ${
                        linkKind === 'portal'
                          ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37] shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      كود طالب / ولي أمر
                    </button>
                    <button
                      type="button"
                      onClick={() => setLinkKind('diploma')}
                      className={`py-2 px-2.5 rounded-lg font-bold transition-colors ${
                        linkKind === 'diploma'
                          ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37] shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      دعوة زميل الدبلومة
                    </button>
                  </div>

                  {ownDiplomaRequests.length > 0 && (
                    <div className="mt-3 rounded-xl border border-[#C89B3C]/50 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 text-xs space-y-2.5">
                      {(() => {
                        const req = ownDiplomaRequests[0];
                        const statusMap: Record<string, string> = {
                          new: 'جديد — بانتظار المراجعة',
                          under_review: 'قيد المراجعة من إدارة الدبلومة',
                          needs_info: 'يحتاج استكمال بيانات',
                          approved: 'مقبول — تم إصدار الكود',
                          code_issued: 'تم إصدار كود التفعيل',
                          activated: 'مفعّل — تم الانضمام بنجاح',
                          rejected: 'مرفوض',
                        };
                        return (
                          <div className="space-y-2">
                            <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                              حالة طلب الدبلومة التربوية ({req.trackName} · {req.academicDepartment || req.departmentName}):{' '}
                              <span>{statusMap[req.status] || req.status}</span>
                            </p>
                            {req.selectedTeachingSubjects && req.selectedTeachingSubjects.length > 0 && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                التخصصات المختارة: {req.selectedTeachingSubjects.join(' · ')}
                              </p>
                            )}
                            {req.phone && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                رقم الواتساب المسجل: <span className="font-mono font-semibold" dir="ltr">{req.phone}</span>
                              </p>
                            )}
                            {req.adminNotes && (
                              <p className="text-slate-700 dark:text-slate-200">
                                ملاحظة الإدارة: {req.adminNotes}
                              </p>
                            )}
                            {req.status === 'needs_info' && (
                              <div className="space-y-2 pt-1">
                                <input
                                  type="tel"
                                  dir="ltr"
                                  value={editingNeedsInfoReq?.id === req.id ? needsInfoPhoneDraft : req.phone}
                                  onFocus={() => {
                                    setEditingNeedsInfoReq(req);
                                    setNeedsInfoPhoneDraft(req.phone);
                                    setNeedsInfoNotesDraft(req.notes || '');
                                  }}
                                  onChange={(e) => setNeedsInfoPhoneDraft(e.target.value)}
                                  placeholder="رقم الواتساب"
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono"
                                />
                                <textarea
                                  rows={2}
                                  value={editingNeedsInfoReq?.id === req.id ? needsInfoNotesDraft : req.notes || ''}
                                  onFocus={() => {
                                    setEditingNeedsInfoReq(req);
                                    setNeedsInfoPhoneDraft(req.phone);
                                    setNeedsInfoNotesDraft(req.notes || '');
                                  }}
                                  onChange={(e) => setNeedsInfoNotesDraft(e.target.value)}
                                  placeholder="أكمل البيانات أو الملاحظات المطلوبة هنا..."
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const updated = await updateOwnNeedsInfoDiplomaJoinRequest(req, {
                                      phone: (needsInfoPhoneDraft || req.phone).trim(),
                                      notes: (needsInfoNotesDraft || req.notes || '').trim(),
                                    });
                                    setOwnDiplomaRequests((prev) =>
                                      prev.map((x) => (x.id === updated.id ? updated : x))
                                    );
                                    setEditingNeedsInfoReq(null);
                                    notify('success', 'تم تحديث بيانات طلب الدبلومة وإعادة إرساله للمراجعة.');
                                  }}
                                  className="rounded-lg bg-[#0A192F] text-white px-4 py-1.5 font-bold"
                                >
                                  حفظ وإعادة الإرسال للمراجعة
                                </button>
                              </div>
                            )}
                            {req.status === 'approved' && (
                              <div className="space-y-2 pt-1">
                                {req.issuedInviteCode && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2">
                                    <span className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                                      كود التسجيل الخاص بك:{' '}
                                      <span className="font-mono font-bold" dir="ltr">{req.issuedInviteCode}</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        const ok = await copyTextSafely(req.issuedInviteCode || '');
                                        notify(ok ? 'success' : 'info', ok ? 'تم نسخ كود التفعيل الخاص بك.' : req.issuedInviteCode || '');
                                      }}
                                      className="inline-flex items-center gap-1 rounded-md border border-emerald-400 px-2 py-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-200"
                                    >
                                      <Copy className="w-3 h-3" />
                                      <span>نسخ الكود</span>
                                    </button>
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={onLinkedSuccess}
                                  className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-4 font-bold"
                                >
                                  دخول مباشر إلى الدبلومة التربوية الآن
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {userJoinRequests.length > 0 && (
                    <div className="mt-3 rounded-xl border border-[#C89B3C]/50 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 text-xs space-y-2">
                      {(() => {
                        const latest = userJoinRequests[0];
                        if (latest.status === 'approved') {
                          return (
                            <div className="space-y-2">
                              <p className="font-bold text-emerald-700 dark:text-emerald-300">
                                تم قبول طلب انضمامك ({latest.studentName})!
                              </p>
                              <button
                                type="button"
                                onClick={onLinkedSuccess}
                                className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-4 font-bold"
                              >
                                دخول مباشر إلى صفحتي الشخصية الآن
                              </button>
                            </div>
                          );
                        }
                        if (latest.status === 'rejected') {
                          return (
                            <p className="font-semibold text-red-700 dark:text-red-300">
                              تمت مراجعة طلبك السابق ({latest.studentName}) — يرجى التواصل مع الأستاذ أو إعادة التسجيل.
                            </p>
                          );
                        }
                        return (
                          <div className="space-y-2">
                            <p className="font-bold text-amber-900 dark:text-amber-200 leading-relaxed">
                              طلب تسجيلك ({latest.studentName}) بانتظار موافقة الأستاذ أحمد أبو — فور قبولك سيصلك على واتسابك (
                              <span className="font-mono" dir="ltr">{latest.studentPhone}</span>
                              ) الكود المباشر والرابط وشرح الدخول.
                            </p>
                            <a
                              href={buildWhatsAppUrl(
                                teacherSenderPhone,
                                [
                                  `السلام عليكم أستاذ أحمد أبو 👋`,
                                  `أتابع طلب تسجيلي في المنصة:`,
                                  `الاسم: ${latest.studentName}`,
                                  `المرحلة: ${latest.stage} (${latest.grade})`,
                                  `رقم الواتساب المسجل للاستلام: ${latest.studentPhone}`,
                                ].join('\n')
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-bold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>متابعة الطلب عبر واتساب الأستاذ ({teacherSenderPhone})</span>
                            </a>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {linkKind === 'portal' ? (
                    <>
                      <div className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPortalEntryMode('code_only')}
                          className={`py-1.5 px-2 rounded-lg font-bold transition-colors ${
                            portalEntryMode === 'code_only'
                              ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37]'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          دخول سريع بالكود فقط
                        </button>
                        <button
                          type="button"
                          onClick={() => setPortalEntryMode('phone_code')}
                          className={`py-1.5 px-2 rounded-lg font-bold transition-colors ${
                            portalEntryMode === 'phone_code'
                              ? 'bg-white dark:bg-[#0A192F] text-[#0A192F] dark:text-[#D4AF37]'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          بالهاتف + الكود (طالب/ولي أمر)
                        </button>
                      </div>

                      <form onSubmit={handleClaimPortalCode} className="mt-3 space-y-4">
                        {inviteCooldownSec > 0 && (
                          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                            حماية الأكواد مفعّلة: يرجى الانتظار {inviteCooldownSec} ثانية قبل المحاولة مرة أخرى.
                          </div>
                        )}
                        {portalEntryMode === 'phone_code' && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                              رقم الهاتف المسجل (للطالب أو ولي الأمر)
                            </label>
                            <input
                              type="tel"
                              dir="ltr"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="010xxxxxxxx"
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                              required
                            />
                          </div>
                        )}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                            {portalEntryMode === 'code_only'
                              ? 'كود الطالب الخاص (ادخل لصفحتك مباشرة بدون أي بيانات إضافية)'
                              : 'كود التفعيل السري'}
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              dir="ltr"
                              value={accessCode}
                              onChange={(e) => setAccessCode(e.target.value)}
                              placeholder={portalEntryMode === 'code_only' ? 'STU-123456' : 'STU-123456 أو PAR-123456'}
                              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                              required
                            />
                            <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                          </div>
                        </div>
                        <button
                          type="submit"
                          disabled={loading || inviteCooldownSec > 0}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white py-3 text-sm font-semibold transition-colors disabled:opacity-60 min-h-[44px]"
                        >
                          <UserCheck className="w-4 h-4 text-[#D4AF37]" />
                          <span>
                            {inviteCooldownSec > 0
                              ? `مغلق مؤقتاً (${inviteCooldownSec}ث)`
                              : loading
                              ? 'جاري التحقق والربط...'
                              : 'دخول مباشر إلى صفحتي'}
                          </span>
                        </button>
                      </form>

                      <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <button
                          type="button"
                          onClick={() => handleOpenStudentRegisterModal('diploma_graduate')}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-4 text-xs font-bold transition-colors"
                        >
                          <GraduationCap className="w-4 h-4" />
                          <span>الالتحاق بالدبلوم التربوي (للخريجين)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenStudentRegisterModal('school_student')}
                          className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-[#C89B3C] bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 text-[#0A192F] dark:text-[#D4AF37] py-2.5 px-4 text-xs font-bold transition-colors"
                        >
                          <UserPlus className="w-4 h-4 text-[#C89B3C]" />
                          <span>تسجيل دخول طالب جديد (المراحل التعليمية)</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <form onSubmit={handleClaimDiplomaCode} className="mt-4 space-y-4">
                      {inviteCooldownSec > 0 && (
                        <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                          حماية الأكواد مفعّلة: يرجى الانتظار {inviteCooldownSec} ثانية قبل المحاولة مرة أخرى.
                        </div>
                      )}
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        أدخل كود الدعوة الصادر من الأستاذ أحمد أبو للانضمام إلى مساحة المذاكرة الخاصة بالدبلومة التربوية (رفع أوراق، حل بابل شيت، والشات التعاوني).
                      </p>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          كود دعوة الدبلومة التربوية
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            dir="ltr"
                            value={diplomaCode}
                            onChange={(e) => setDiplomaCode(e.target.value)}
                            placeholder="DIP-123456-ABC"
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                            required
                          />
                          <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={loading || inviteCooldownSec > 0}
                        className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white py-3 text-sm font-semibold transition-colors disabled:opacity-60 min-h-[44px]"
                      >
                        <UserCheck className="w-4 h-4 text-[#D4AF37]" />
                        <span>
                          {inviteCooldownSec > 0
                            ? `مغلق مؤقتاً (${inviteCooldownSec}ث)`
                            : loading
                            ? 'جاري التفعيل...'
                            : 'انضمام إلى ركن الدبلومة التربوية'}
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Interactive 3-Question Free Trial Showcase Quiz */}
          {showTrialQuiz && (
            <section className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                    <span>تحدي تجريبي مجاني: اختبر مستواك مع منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</span>
                  </h3>
                  <p className="text-xs text-slate-500">3 أسئلة نموذجية في اللغة العربية والدراسات والتاريخ بتصحيح فوري</p>
                </div>
                {trialChecked && (
                  <span className="text-sm font-display font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    نتيجتك: {trialScore} / {TRIAL_SAMPLE_QUIZ.length}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {TRIAL_SAMPLE_QUIZ.map((q, idx) => {
                  const chosen = trialAnswers[q.id] || '';
                  const isOk = trialChecked && chosen === q.correct;
                  return (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs"
                    >
                      <p className="text-[11px] font-bold text-[#C89B3C]">{q.subject}</p>
                      <p className="font-bold text-slate-900 dark:text-white leading-relaxed">
                        {idx + 1}. {q.prompt}
                      </p>
                      <div className="space-y-1.5">
                        {q.options.map((opt) => (
                          <label
                            key={opt}
                            className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer ${
                              chosen === opt
                                ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/20 font-semibold'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <input
                              type="radio"
                              disabled={trialChecked}
                              name={q.id}
                              checked={chosen === opt}
                              onChange={() =>
                                setTrialAnswers((prev) => ({ ...prev, [q.id]: opt }))
                              }
                            />
                            <span>{opt}</span>
                          </label>
                        ))}
                      </div>
                      {trialChecked && (
                        <div
                          className={`p-2.5 rounded-lg ${
                            isOk
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/25 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-900 dark:bg-amber-950/25 dark:text-amber-300'
                          }`}
                        >
                          <p className="font-bold">{isOk ? 'إجابة صحيحة!' : `الصحيح: ${q.correct}`}</p>
                          <p className="mt-0.5">{q.explain}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2">
                {!trialChecked ? (
                  <button
                    type="button"
                    onClick={() => setTrialChecked(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold"
                  >
                    <Send className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>اعتماد وعرض النتيجة</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setTrialAnswers({});
                      setTrialChecked(false);
                    }}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold"
                  >
                    إعادة المحاولة
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Compact Public Footer Links: Teacher Profile, Courses, Contact, Privacy, Verify Cert */}
          <footer className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-[#0D1B30]/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-display font-bold text-[#0A192F] dark:text-[#D4AF37]">
              منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 التعليمية
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'teacher' as const, label: 'نبذة عن الأستاذ والمنهجية' },
                  { id: 'courses' as const, label: 'المراحل والدورات المتاحة' },
                  { id: 'contact' as const, label: 'تواصل معنا' },
                  { id: 'privacy' as const, label: 'سياسة الخصوصية وحماية البيانات' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setVisitorInfoTab(item.id)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setCertLookupInput(verifyCertCode || '');
                  setCertLookupOpen(true);
                }}
                className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 px-3 py-1.5 font-bold"
              >
                فحص شهادة (QR / كود)
              </button>
            </div>
          </footer>
        </div>
      </main>

      {(verifyCertCode || certLookupOpen) && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
          dir="rtl"
          onClick={() => {
            setVerifyCertCode('');
            setCertLookupOpen(false);
            try {
              const u = new URL(window.location.href);
              u.searchParams.delete('verify_cert');
              u.searchParams.delete('cert');
              window.history.replaceState(null, '', u.pathname + u.search + u.hash);
            } catch {
              // ignore
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border-2 border-[#C89B3C] bg-white dark:bg-[#0D1B30] p-6 shadow-2xl space-y-4 text-center"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-[#0A192F] dark:text-[#D4AF37] font-bold text-sm">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <span>التحقق الرقمي من شهادة المنصة (QR)</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVerifyCertCode('');
                  setCertLookupOpen(false);
                  try {
                    const u = new URL(window.location.href);
                    u.searchParams.delete('verify_cert');
                    u.searchParams.delete('cert');
                    window.history.replaceState(null, '', u.pathname + u.search + u.hash);
                  } catch {
                    // ignore
                  }
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = certLookupInput.trim();
                if (!clean) return;
                setVerifyCertCode(clean);
              }}
              className="flex items-center gap-2 text-xs"
            >
              <input
                type="text"
                dir="ltr"
                value={certLookupInput}
                onChange={(e) => setCertLookupInput(e.target.value)}
                placeholder="أدخل كود الشهادة (مثلاً CERT_...)"
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-[#0A192F] text-[#D4AF37] px-3.5 py-2 font-bold"
              >
                <Search className="w-3.5 h-3.5" />
                <span>فحص</span>
              </button>
            </form>

            {!verifyCertCode ? (
              <p className="text-xs text-slate-500 py-4">
                أدخل رمز التحقق المطبوع على الشهادة أو امسح رمز QR للتحقق الفوري من صحتها.
              </p>
            ) : verifiedCertState.loading ? (
              <p className="text-xs text-slate-500 py-6">جاري التحقق من سجل الشهادة المعتمد...</p>
            ) : verifiedCertState.cert ? (
              <div className="space-y-3 text-xs text-slate-700 dark:text-slate-200">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 px-3 py-1 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>شهادة رسمية معتمدة وصالحة</span>
                </div>
                <p className="text-lg font-display font-bold text-[#0A192F] dark:text-white">
                  {verifiedCertState.cert.studentName}
                </p>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5 text-right">
                  <p><strong>القسم / الصف:</strong> {verifiedCertState.cert.departmentOrGrade}</p>
                  <p><strong>الإنجاز / الامتحان:</strong> {verifiedCertState.cert.title}</p>
                  {verifiedCertState.cert.scoreSummary && (
                    <p><strong>النتيجة:</strong> {verifiedCertState.cert.scoreSummary}</p>
                  )}
                  <p><strong>تاريخ الإصدار:</strong> <span className="font-mono">{verifiedCertState.cert.issuedDate}</span></p>
                  <p><strong>جهة الاعتماد:</strong> {verifiedCertState.cert.issuedBy}</p>
                  <p><strong>كود التحقق:</strong> <span className="font-mono text-[#9A721C] dark:text-[#D4AF37]" dir="ltr">{verifiedCertState.cert.certCode}</span></p>
                </div>
              </div>
            ) : (
              <div className="space-y-2 py-4 text-xs text-rose-700 dark:text-rose-300">
                <p className="font-bold text-sm">لم يتم العثور على شهادة مطابقة لهذا الكود في السجل المعتمد</p>
                <p className="font-mono text-[11px]" dir="ltr">{verifyCertCode}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {visitorInfoTab && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
          dir="rtl"
          onClick={() => setVisitorInfoTab(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'teacher' as const, label: 'نبذة عن الأستاذ' },
                    { id: 'courses' as const, label: 'المراحل والدورات' },
                    { id: 'contact' as const, label: 'تواصل معنا' },
                    { id: 'privacy' as const, label: 'سياسة الخصوصية' },
                  ] as const
                ).map((tabItem) => (
                  <button
                    key={tabItem.id}
                    type="button"
                    onClick={() => setVisitorInfoTab(tabItem.id)}
                    className={`rounded-xl px-3 py-1.5 font-bold transition-colors ${
                      visitorInfoTab === tabItem.id
                        ? 'bg-[#0A192F] text-[#D4AF37]'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tabItem.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setVisitorInfoTab(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {visitorInfoTab === 'teacher' && (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <TeacherAvatar size="md" />
                  <div>
                    <h3 className="text-base font-display font-bold text-[#0A192F] dark:text-[#D4AF37]">
                      {liveSettings.teacherName || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜'}
                    </h3>
                    <p className="text-slate-500 dark:text-slate-400">
                      {effectiveHeroTagline || 'منصة متكاملة للتعليم الذكي والامتحانات الإلكترونية والتقارير الفورية'}
                    </p>
                  </div>
                </div>
                {effectiveTeacherBio && (
                  <p className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 leading-relaxed text-slate-700 dark:text-slate-200">
                    {effectiveTeacherBio}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                    <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">منهجية الشرح والمتابعة</p>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      شرح مبسّط بالملخصات والانفوجرافيك المصوّر + اختبارات إلكترونية وورقية مع خطط علاجية تلقائية لكل طالب.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                    <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">تواصل مباشر مع ولي الأمر</p>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      بوابة مخصصة لكل طالب وولي أمر لمتابعة الحضور والدرجات والواجبات والشهادات الموثقة بـ QR لحظة بلحظة.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {visitorInfoTab === 'courses' && (
              <div className="space-y-4">
                <div>
                  <p className="font-bold text-[#0A192F] dark:text-[#D4AF37] mb-2">
                    المراحل الدراسية المتاحة بالمنصة:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {stageOptions.map((st) => (
                      <span
                        key={st}
                        className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/20 px-3 py-1.5 font-bold text-slate-800 dark:text-amber-200"
                      >
                        {st}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="font-bold text-[#0A192F] dark:text-[#D4AF37] mb-2">
                    التخصصات والمواد الدراسية:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {subjectOptions.map((sub) => (
                      <span
                        key={sub}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 font-semibold"
                      >
                        {sub}
                      </span>
                    ))}
                  </div>
                </div>
                {publishedExternalColleges.length > 0 && (
                  <div>
                    <p className="font-bold text-[#0A192F] dark:text-[#D4AF37] mb-2">
                      بوابات الكليات والدبلوم التربوي المنشورة:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {publishedExternalColleges.map((c) => (
                        <span
                          key={c.id}
                          className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/25 px-3 py-1.5 font-bold"
                        >
                          {c.icon} {c.name} ({c.universityName})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setVisitorInfoTab(null);
                      handleOpenStudentRegisterModal('school_student');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-4 py-2 font-bold"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>سجّل كطالب جديد الآن</span>
                  </button>
                </div>
              </div>
            )}

            {visitorInfoTab === 'contact' && (
              <div className="space-y-4">
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  للاستفسار عن المواعيد والمجموعات والاشتراكات أو الدعم الفني، يمكنك التواصل مباشرة عبر الأرقام التالية أو واتساب:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(liveSettings.phones && liveSettings.phones.length > 0
                    ? liveSettings.phones
                    : ['01069128848', '01120296310']
                  ).map((ph) => (
                    <div
                      key={ph}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/50 p-3.5 flex items-center justify-between gap-2"
                    >
                      <span className="font-mono font-bold text-sm tabular-nums" dir="ltr">
                        {ph}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await copyTextSafely(ph);
                            notify('success', `تم نسخ الرقم ${ph}`);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-bold"
                        >
                          <Copy className="w-3 h-3" />
                          <span>نسخ</span>
                        </button>
                        <a
                          href={buildWhatsAppUrl(ph, 'مرحباً، أود الاستفسار عن الاشتراك في منصة الأستاذ أحمد أبو.')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 font-bold"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>واتساب</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
                {onOpenMap && (
                  <button
                    type="button"
                    onClick={() => {
                      setVisitorInfoTab(null);
                      onOpenMap();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] px-4 py-2 font-bold text-[#0A192F] dark:text-[#D4AF37]"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>عرض خريطة المنصة والفروع</span>
                  </button>
                )}
              </div>
            )}

            {visitorInfoTab === 'privacy' && (
              <div className="space-y-3 leading-relaxed text-slate-700 dark:text-slate-200">
                <h4 className="text-sm font-display font-bold text-[#0A192F] dark:text-[#D4AF37]">
                  سياسة الخصوصية وحماية بيانات الطلاب وأولياء الأمور
                </h4>
                <ul className="space-y-2 list-disc pr-5">
                  <li>
                    <strong>عزل وحماية السجلات:</strong> يتم عزل بيانات كل طالب وولي أمر عبر قواعد أمان مشفّرة، ولا يُسمح لأي زائر أو طالب بالاطلاع على بيانات غيره.
                  </li>
                  <li>
                    <strong>عدم مشاركة البيانات:</strong> تُستخدم أرقام الهواتف والبيانات الدراسية حصرياً للمتابعة التعليمية والتقارير وإشعارات ولي الأمر ولا تُباع أو تُشارك مع أي طرف ثالث.
                  </li>
                  <li>
                    <strong>حماية المحتوى التعليمي:</strong> تخضع الدروس المرئية والمذكرات المصوّرة لحقوق الملكية الفكرية وبصمة الطالب الخاصة داخل المنصة.
                  </li>
                  <li>
                    <strong>إدارة الحساب والحذف:</strong> يحتفظ مالك المنصة بصلاحية تعديل أو حذف السجلات بناءً على طلب ولي الأمر أو انتهاء العام الدراسي مع سلة استعادة مؤمنة.
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {renderStudentRegistrationModal()}
    </div>
  );
};
