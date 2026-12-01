import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Copy,
  Download,
  Eye,
  GraduationCap,
  History,
  KeyRound,
  Link2,
  MessageCircle,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sliders,
  Trash2,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG,
  DEFAULT_DIPLOMA_TEACHING_SUBJECTS,
  DEFAULT_DIPLOMA_UNIVERSITIES,
  UNIVERSITY_CATEGORY_LABELS,
  type DiplomaAdminAccessMode,
  type DiplomaAdminPermission,
  type DiplomaCustomBlock,
  type DiplomaDepartment,
  type DiplomaEligibilityConfig,
  type DiplomaEligibilityRule,
  type DiplomaInvite,
  type DiplomaJoinRequest,
  type DiplomaJoinRequestStatus,
  type DiplomaMember,
  type DiplomaMemberRole,
  type DiplomaPointsConfig,
  type DiplomaUniversityItem,
  type UniversityCategory,
  type WhatsappDispatchLog,
  type WhatsappTemplateItem,
} from '../../types';
import {
  DEFAULT_DIPLOMA_POINTS_CONFIG,
  DEFAULT_WHATSAPP_TEMPLATES,
  createDiplomaInvite,
  deleteDiplomaCustomBlockById,
  deleteDiplomaInviteById,
  dispatchWhatsappMessage,
  fetchWhatsappDispatchLogs,
  fetchWhatsappStatus,
  logDiplomaActivity,
  makeId,
  removeDiplomaMemberById,
  revokeAndReissueDiplomaRequestCode,
  saveDiplomaCatalogSettings,
  saveDiplomaCustomBlock,
  saveDiplomaPointsConfig,
  sendScopedDiplomaNotification,
  toggleDiplomaInviteActive,
  toggleDiplomaMemberActive,
  transitionDiplomaJoinRequest,
  updateDiplomaMemberPermissions,
  updateDiplomaMemberTrackAndRoleAsOwner,
} from '../../services/platformService';
import { copyTextSafely, formatUserError, getShareableAppOrigin } from '../../lib/clipboard';
import {
  buildDiplomaInviteWhatsAppMessage,
  buildDiplomaNeedsInfoWhatsAppMessage,
  buildWhatsAppUrl,
  formatWhatsAppPhoneValidationError,
  getTeacherSenderWhatsAppPhone,
  isRealWhatsAppPhone,
  normalizeEgyptPhoneForWhatsApp,
} from '../../lib/whatsapp';
import {
  DIPLOMA_PERMISSION_LABELS,
  exportCsvWithBom,
  hasDiplomaPerm,
  isDiplomaAdminExpired,
  JOIN_STATUS_META,
  TASK_STATUS_META,
  type DiplomaSharedContext,
} from './diplomaTypes';

interface DiplomaDirectorAdminViewProps {
  ctx: DiplomaSharedContext;
  initialSubTab?:
    | 'join_requests'
    | 'rbac_admins'
    | 'eligibility_catalog'
    | 'customization'
    | 'audit_logs'
    | 'reports_exports';
  onPreviewAdmin?: (memberUid: string) => void;
}

const ALL_DIPLOMA_PERMS: DiplomaAdminPermission[] = [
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

type AdminExpiryPreset = 'permanent' | '7d' | '14d' | '30d' | 'custom';

function computeAdminExpiryIso(preset: AdminExpiryPreset, customDate: string): string | null {
  if (preset === 'permanent') return null;
  if (preset === 'custom') {
    if (!customDate.trim()) return null;
    const d = new Date(`${customDate.trim()}T23:59:59.000Z`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  const days = preset === '7d' ? 7 : preset === '14d' ? 14 : 30;
  return new Date(Date.now() + days * 86400000).toISOString();
}

export const DiplomaDirectorAdminView: React.FC<DiplomaDirectorAdminViewProps> = ({
  ctx,
  initialSubTab = 'join_requests',
  onPreviewAdmin,
}) => {
  const [subTab, setSubTab] = useState<
    | 'join_requests'
    | 'rbac_admins'
    | 'eligibility_catalog'
    | 'customization'
    | 'audit_logs'
    | 'reports_exports'
  >(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  // No-Code Points Config & Dynamic Custom Blocks State
  const [pointsDraft, setPointsDraft] = useState<DiplomaPointsConfig>(() => ({
    ...DEFAULT_DIPLOMA_POINTS_CONFIG,
    ...(ctx.pointsConfig || {}),
    updatedAt: ctx.pointsConfig?.updatedAt || new Date().toISOString(),
  }));
  useEffect(() => {
    if (ctx.pointsConfig) {
      setPointsDraft(ctx.pointsConfig);
    }
  }, [ctx.pointsConfig]);

  // No-Code Universities, Faculties, Departments, Eligibility Rules & WhatsApp Templates Draft
  const [universitiesDraft, setUniversitiesDraft] = useState<DiplomaUniversityItem[]>(() =>
    ctx.platformSettings?.diplomaUniversities?.length
      ? ctx.platformSettings.diplomaUniversities
      : DEFAULT_DIPLOMA_UNIVERSITIES
  );
  const [eligibilityDraft, setEligibilityDraft] = useState<DiplomaEligibilityConfig>(() =>
    ctx.platformSettings?.diplomaEligibilityConfig || DEFAULT_DIPLOMA_ELIGIBILITY_CONFIG
  );
  const [templatesDraft, setTemplatesDraft] = useState<WhatsappTemplateItem[]>(() =>
    ctx.platformSettings?.whatsappTemplates?.length
      ? ctx.platformSettings.whatsappTemplates
      : DEFAULT_WHATSAPP_TEMPLATES
  );
  useEffect(() => {
    if (ctx.platformSettings?.diplomaUniversities?.length) {
      setUniversitiesDraft(ctx.platformSettings.diplomaUniversities);
    }
    if (ctx.platformSettings?.diplomaEligibilityConfig) {
      setEligibilityDraft(ctx.platformSettings.diplomaEligibilityConfig);
    }
    if (ctx.platformSettings?.whatsappTemplates?.length) {
      setTemplatesDraft(ctx.platformSettings.whatsappTemplates);
    }
  }, [ctx.platformSettings]);

  const [selectedUniId, setSelectedUniId] = useState<string>(
    () =>
      (ctx.platformSettings?.diplomaUniversities?.[0] || DEFAULT_DIPLOMA_UNIVERSITIES[0])?.id || ''
  );
  const [newUniName, setNewUniName] = useState('');
  const [newUniCategory, setNewUniCategory] = useState<UniversityCategory>('public');
  const [newFacultyName, setNewFacultyName] = useState('');
  const [newFacultyDeptsText, setNewFacultyDeptsText] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleTrackId, setNewRuleTrackId] = useState('track_prep_sec');
  const [newRuleFacKeywords, setNewRuleFacKeywords] = useState('');
  const [newRuleDeptKeywords, setNewRuleDeptKeywords] = useState('');
  const [newRuleAllowedSubjects, setNewRuleAllowedSubjects] = useState<string[]>([]);
  const [newRuleMinSubjects, setNewRuleMinSubjects] = useState(1);
  const [newRuleMaxSubjects, setNewRuleMaxSubjects] = useState(2);
  const [newRuleNotes, setNewRuleNotes] = useState('');
  const [catalogSaving, setCatalogSaving] = useState(false);

  const [blkTitle, setBlkTitle] = useState('');
  const [blkBody, setBlkBody] = useState('');
  const [blkType, setBlkType] = useState<DiplomaCustomBlock['blockType']>('announcement');
  const [blkScopeMode, setBlkScopeMode] = useState<DiplomaCustomBlock['scopeMode']>('all');
  const [blkTrackId, setBlkTrackId] = useState('');
  const [blkDeptId, setBlkDeptId] = useState('');
  const [blkOptionsText, setBlkOptionsText] = useState('');
  const [blkPinned, setBlkPinned] = useState(true);

  // Join Request Filter & Search & Modals
  const [reqFilter, setReqFilter] = useState<'all' | DiplomaJoinRequestStatus>('all');
  const [reqSearchQuery, setReqSearchQuery] = useState('');
  const [reqTrackFilter, setReqTrackFilter] = useState('all');
  const [reqUniFilter, setReqUniFilter] = useState('all');
  const [detailReq, setDetailReq] = useState<DiplomaJoinRequest | null>(null);
  const [codeExpiryDays, setCodeExpiryDays] = useState<number>(30);
  const [reviewReq, setReviewReq] = useState<DiplomaJoinRequest | null>(null);
  const [reviewTargetStatus, setReviewTargetStatus] =
    useState<DiplomaJoinRequestStatus>('approved');
  const [reviewAdminNotes, setReviewAdminNotes] = useState('');

  // Invite & RBAC Builder
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPhone, setInvPhone] = useState('');
  const [invRole, setInvRole] = useState<DiplomaMemberRole>('dept_admin');
  const [invAccessMode, setInvAccessMode] = useState<DiplomaAdminAccessMode>('scoped');
  const [invTrackIds, setInvTrackIds] = useState<string[]>([]);
  const [invDeptIds, setInvDeptIds] = useState<string[]>([]);
  const [invCourseIds, setInvCourseIds] = useState<string[]>([]);
  const [invCohortId, setInvCohortId] = useState('');
  const [invPerms, setInvPerms] = useState<DiplomaAdminPermission[]>([
    'sources',
    'exams',
    'tasks',
    'notices',
  ]);
  const [invMode, setInvMode] = useState<'single' | 'multi'>('single');
  const [invExpiryPreset, setInvExpiryPreset] = useState<AdminExpiryPreset>('permanent');
  const [invCustomExpiryDate, setInvCustomExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [deleteMemberTarget, setDeleteMemberTarget] = useState<DiplomaMember | null>(null);
  const [deletingMember, setDeletingMember] = useState(false);
  const [trackMemberTarget, setTrackMemberTarget] = useState<DiplomaMember | null>(null);
  const [tmTrackId, setTmTrackId] = useState('');
  const [tmDeptId, setTmDeptId] = useState('');
  const [tmCohortId, setTmCohortId] = useState('');
  const [tmRole, setTmRole] = useState<DiplomaMemberRole>('member');
  const [tmAccessMode, setTmAccessMode] = useState<DiplomaAdminAccessMode>('scoped');
  const [tmAssignedTrackIds, setTmAssignedTrackIds] = useState<string[]>([]);
  const [tmAssignedDeptIds, setTmAssignedDeptIds] = useState<string[]>([]);
  const [tmAssignedCourseIds, setTmAssignedCourseIds] = useState<string[]>([]);
  const [tmPerms, setTmPerms] = useState<DiplomaAdminPermission[]>([
    'sources',
    'exams',
    'tasks',
    'notices',
    'qna',
  ]);
  const [tmExpiryPreset, setTmExpiryPreset] = useState<AdminExpiryPreset>('permanent');
  const [tmCustomExpiryDate, setTmCustomExpiryDate] = useState('');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [memberViewMode, setMemberViewMode] = useState<'flat' | 'by_dept'>('flat');
  const [memberDeptFilter, setMemberDeptFilter] = useState<string>('all');
  const [tmSaving, setTmSaving] = useState(false);

  const canManageStudents = ctx.isOwner || hasDiplomaPerm(ctx, 'students_manage');
  const canManageAdmins = ctx.isOwner || hasDiplomaPerm(ctx, 'admins_manage');
  const canViewReports = ctx.isOwner || hasDiplomaPerm(ctx, 'dept_reports');
  const teacherSenderPhone = getTeacherSenderWhatsAppPhone(ctx.platformSettings);

  useEffect(() => {
    if (!canManageStudents && canManageAdmins && subTab === 'join_requests') {
      setSubTab('rbac_admins');
    } else if (!canManageStudents && !canManageAdmins && canViewReports && subTab === 'join_requests') {
      setSubTab('reports_exports');
    }
  }, [canManageStudents, canManageAdmins, canViewReports, subTab]);

  const openMemberTrackModal = (
    m: DiplomaMember,
    presetRole?: DiplomaMemberRole,
    presetAccessMode?: DiplomaAdminAccessMode
  ) => {
    if (!canManageAdmins) {
      ctx.notify('error', 'تعيين الأدمن وإدارة الصلاحيات متاح للمالك أو لمن لديه صلاحية إدارة الأدمن.');
      return;
    }
    if (!ctx.isRealOwner && (m.email || '').trim().toLowerCase() === 'am0502881@gmail.com') {
      ctx.notify('error', 'لا يمكن تعديل حساب المالك الرئيسي.');
      return;
    }
    if (!ctx.isOwner && m.adminAccessMode === 'full_diploma_director') {
      ctx.notify('error', 'تعديل مدير الدبلومة الكامل متاح للمالك الرئيسي فقط.');
      return;
    }
    const targetRole = presetRole || m.role || 'member';
    const nextAccessMode: DiplomaAdminAccessMode =
      targetRole === 'member' || !ctx.isOwner
        ? 'scoped'
        : presetAccessMode || m.adminAccessMode || 'scoped';
    setTrackMemberTarget(m);
    setTmTrackId(m.trackId || ctx.tracks[0]?.id || '');
    setTmDeptId(m.departmentId || ctx.departments[0]?.id || '');
    setTmCohortId(m.cohortId || ctx.cohorts[0]?.id || '');
    setTmRole(targetRole);
    setTmAccessMode(nextAccessMode);
    setTmAssignedTrackIds(
      m.assignedTrackIds && m.assignedTrackIds.length > 0
        ? m.assignedTrackIds
        : m.trackId
        ? [m.trackId]
        : []
    );
    setTmAssignedDeptIds(
      m.assignedDepartmentIds && m.assignedDepartmentIds.length > 0
        ? m.assignedDepartmentIds
        : m.departmentId
        ? [m.departmentId]
        : []
    );
    setTmAssignedCourseIds(
      m.assignedCourseIds && m.assignedCourseIds.length > 0 ? m.assignedCourseIds : []
    );
    setTmPerms(
      nextAccessMode === 'full_diploma_director'
        ? ALL_DIPLOMA_PERMS
        : m.adminPermissions && m.adminPermissions.length > 0
        ? m.adminPermissions
        : ['sources', 'exams', 'tasks', 'notices', 'qna']
    );
    if (m.adminExpiresAt) {
      setTmExpiryPreset('custom');
      setTmCustomExpiryDate(m.adminExpiresAt.slice(0, 10));
    } else {
      setTmExpiryPreset('permanent');
      setTmCustomExpiryDate('');
    }
  };

  const openInviteModalForDept = (dept?: DiplomaDepartment | null, rolePreset: DiplomaMemberRole = 'dept_admin') => {
    setInvRole(rolePreset);
    setInvAccessMode('scoped');
    setInvTrackIds(dept?.trackId ? [dept.trackId] : []);
    setInvDeptIds(dept?.id ? [dept.id] : []);
    setInvCourseIds([]);
    setInvExpiryPreset('permanent');
    setInvCustomExpiryDate('');
    setInvModalOpen(true);
  };

  // Ready-to-Send WhatsApp Dispatch Modal after Acceptance or Manual Invite
  const [whatsappDispatchModal, setWhatsappDispatchModal] = useState<{
    fullName: string;
    role: DiplomaMemberRole;
    adminAccessMode?: DiplomaAdminAccessMode;
    trackName?: string;
    departmentName?: string;
    cohortName?: string;
    phone: string;
    senderPhone: string;
    code: string;
    directLink: string;
    message: string;
    relatedRequestId?: string;
  } | null>(null);
  const [waApiStatus, setWaApiStatus] = useState<{
    configured: boolean;
    mode: 'cloud_api' | 'wa_me_fallback';
    checked: boolean;
  }>({ configured: false, mode: 'wa_me_fallback', checked: false });
  const [waSendingApi, setWaSendingApi] = useState(false);
  const [waLogs, setWaLogs] = useState<WhatsappDispatchLog[]>([]);

  const uniqueRequestUniversities = useMemo(() => {
    const set = new Set<string>();
    ctx.joinRequests.forEach((r) => {
      if (r.universityName?.trim()) set.add(r.universityName.trim());
    });
    return Array.from(set);
  }, [ctx.joinRequests]);

  const filteredRequests = useMemo(() => {
    const q = reqSearchQuery.trim().toLowerCase();
    return ctx.joinRequests.filter((r) => {
      if (reqFilter !== 'all' && r.status !== reqFilter) {
        return false;
      }
      if (reqTrackFilter !== 'all' && r.trackId !== reqTrackFilter) return false;
      if (reqUniFilter !== 'all' && (r.universityName || '').trim() !== reqUniFilter) return false;
      if (!q) return true;
      return [
        r.fullName,
        r.academicTitle,
        r.specialtyBio,
        r.phone,
        r.whatsappPhone,
        r.universityName,
        r.facultyName,
        r.academicDepartment,
        r.academicQualification,
        r.trackName,
        r.departmentName,
        r.issuedInviteCode,
        ...(r.selectedTeachingSubjects || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [ctx.joinRequests, reqFilter, reqTrackFilter, reqUniFilter, reqSearchQuery]);

  const buildDirectInviteLink = (inviteId: string) =>
    `${getShareableAppOrigin()}/?diploma=${encodeURIComponent(inviteId)}`;

  const openWhatsAppDispatchModal = (params: {
    fullName: string;
    role?: DiplomaMemberRole;
    adminAccessMode?: DiplomaAdminAccessMode;
    trackName?: string;
    departmentName?: string;
    cohortName?: string;
    phone?: string;
    code: string;
    relatedRequestId?: string;
  }) => {
    const origin = getShareableAppOrigin();
    const directLink = buildDirectInviteLink(params.code);
    const senderPhone = getTeacherSenderWhatsAppPhone(ctx.platformSettings);
    const message = buildDiplomaInviteWhatsAppMessage({
      fullName: params.fullName,
      role: params.role || 'member',
      adminAccessMode: params.adminAccessMode,
      trackName: params.trackName,
      departmentName: params.departmentName,
      cohortName: params.cohortName,
      phone: params.phone,
      senderPhone,
      code: params.code,
      directLink,
      platformUrl: origin,
    });
    setWhatsappDispatchModal({
      fullName: params.fullName,
      role: params.role || 'member',
      adminAccessMode: params.adminAccessMode,
      trackName: params.trackName,
      departmentName: params.departmentName,
      cohortName: params.cohortName,
      phone: params.phone || '',
      senderPhone,
      code: params.code,
      directLink,
      message,
      relatedRequestId: params.relatedRequestId,
    });
    void fetchWhatsappStatus().then((st) => setWaApiStatus({ ...st, checked: true }));
    void fetchWhatsappDispatchLogs(10).then(setWaLogs);
  };

  const resolvePhoneForInvite = (inv: DiplomaInvite): string => {
    if (inv.phone?.trim()) return inv.phone.trim();
    const byReq = ctx.joinRequests.find((r) => r.issuedInviteCode === inv.inviteId);
    if (byReq?.phone?.trim()) return byReq.phone.trim();
    const byMember = ctx.members.find((m) => m.inviteId === inv.inviteId);
    return byMember?.phone?.trim() || '';
  };

  const resolvePhoneForMember = (m: DiplomaMember): string => {
    if (m.phone?.trim()) return m.phone.trim();
    const byInvite = ctx.invites.find((inv) => inv.inviteId === m.inviteId);
    if (byInvite?.phone?.trim()) return byInvite.phone.trim();
    const byReq = ctx.joinRequests.find(
      (r) => (r.uid && r.uid === m.uid) || (r.issuedInviteCode && r.issuedInviteCode === m.inviteId)
    );
    return byReq?.phone?.trim() || '';
  };

  const handleReissueRequestCode = async (req: DiplomaJoinRequest) => {
    setSaving(true);
    try {
      const res = await revokeAndReissueDiplomaRequestCode({
        request: req,
        reviewerUid: ctx.currentUserUid,
        reviewerName: ctx.currentUserName,
        expiresInDays: codeExpiryDays > 0 ? codeExpiryDays : 30,
      });
      ctx.onPatchLocalState({
        diplomaJoinRequests: ctx.joinRequests.map((x) =>
          x.id === res.request.id ? res.request : x
        ),
        diplomaInvites: [
          res.newInvite,
          ...ctx.invites.map((inv) =>
            req.issuedInviteCode && inv.inviteId === req.issuedInviteCode
              ? { ...inv, active: false }
              : inv
          ),
        ],
      });
      if (detailReq?.id === res.request.id) {
        setDetailReq(res.request);
      }
      void logDiplomaActivity({
        departmentId: res.request.departmentId,
        departmentName: res.request.departmentName,
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: req.issuedInviteCode ? 'إلغاء كود سابق وإصدار كود جديد' : 'إصدار كود تفعيل فريد',
        targetType: 'join_request',
        targetId: res.request.id,
        targetTitle: res.request.fullName,
        afterSummary: res.newInvite.inviteId,
      });
      openWhatsAppDispatchModal({
        fullName: res.request.fullName,
        role: 'member',
        trackName: res.request.trackName,
        departmentName: res.request.departmentName,
        cohortName: res.request.cohortName,
        phone: res.request.whatsappPhone || res.request.phone,
        code: res.newInvite.inviteId,
        relatedRequestId: res.request.id,
      });
      ctx.notify('success', `تم إصدار كود التفعيل (${res.newInvite.inviteId}) لـ "${res.request.fullName}".`);
    } catch (err) {
      ctx.notify('error', formatUserError(err, 'تعذر إصدار كود التفعيل.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCatalogSettings = async (
    nextUniversities: DiplomaUniversityItem[] = universitiesDraft,
    nextEligibility: DiplomaEligibilityConfig = eligibilityDraft,
    nextTemplates: WhatsappTemplateItem[] = templatesDraft,
    successMsg = 'تم حفظ بيانات الجامعات وقواعد الأهلية ونشرها فوراً في صفحة التسجيل.'
  ) => {
    setCatalogSaving(true);
    try {
      const base = ctx.platformSettings;
      const nextEligibilityPayload: DiplomaEligibilityConfig = {
        ...nextEligibility,
        updatedAt: new Date().toISOString(),
      };
      await saveDiplomaCatalogSettings({
        diplomaUniversities: nextUniversities,
        diplomaEligibilityConfig: nextEligibilityPayload,
        whatsappTemplates: nextTemplates,
      });
      if (base) {
        ctx.onPatchLocalState({
          platformSettings: {
            ...base,
            diplomaUniversities: nextUniversities,
            diplomaEligibilityConfig: nextEligibilityPayload,
            whatsappTemplates: nextTemplates,
            updatedAt: new Date().toISOString(),
          },
        });
      }
      ctx.notify('success', successMsg);
    } catch (err) {
      ctx.notify('error', formatUserError(err, 'تعذر حفظ إعدادات الجامعات وقواعد الأهلية.'));
    } finally {
      setCatalogSaving(false);
    }
  };

  const runJoinRequestTransition = async (
    req: DiplomaJoinRequest,
    nextStatus: DiplomaJoinRequestStatus,
    adminNotes?: string,
    staffOverrides?: {
      approvedMemberRole: DiplomaMemberRole;
      approvedAccessMode: DiplomaAdminAccessMode;
      approvedPermissions: DiplomaAdminPermission[];
      approvedTrackIds?: string[];
      approvedDepartmentIds?: string[];
    }
  ) => {
    if (nextStatus === 'rejected' && !(adminNotes || '').trim()) {
      ctx.notify('error', 'يرجى كتابة سبب الرفض في خانة الملاحظات قبل رفض الطلب.');
      return;
    }
    setSaving(true);
    try {
      const res = await transitionDiplomaJoinRequest({
        request: req,
        nextStatus,
        reviewerUid: ctx.currentUserUid,
        reviewerName: ctx.currentUserName,
        adminNotes: adminNotes?.trim() || undefined,
        expiresInDays: codeExpiryDays > 0 ? codeExpiryDays : 30,
        ...(staffOverrides || {}),
      });
      ctx.onPatchLocalState({
        diplomaJoinRequests: ctx.joinRequests.map((x) =>
          x.id === res.request.id ? res.request : x
        ),
        ...(res.generatedInvite
          ? { diplomaInvites: [res.generatedInvite, ...ctx.invites] }
          : {}),
        ...(res.memberActivated
          ? {
              diplomaMembers: [
                res.memberActivated,
                ...ctx.members.filter((m) => m.uid !== res.memberActivated?.uid),
              ],
            }
          : {}),
      });
      if (detailReq?.id === res.request.id) {
        setDetailReq(res.request);
      }
      void logDiplomaActivity({
        departmentId: res.request.departmentId,
        departmentName: res.request.departmentName,
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: `تحديث طلب التحاق إلى (${JOIN_STATUS_META[nextStatus].label})`,
        targetType: 'join_request',
        targetId: res.request.id,
        targetTitle: res.request.fullName,
        afterSummary: res.request.issuedInviteCode || adminNotes,
      });
      if (res.request.uid) {
        void sendScopedDiplomaNotification({
          recipientUid: res.request.uid,
          departmentId: res.request.departmentId,
          kind: 'join_request',
          title: `تحديث حالة طلب التحاقك: ${JOIN_STATUS_META[nextStatus].label}`,
          body: res.request.issuedInviteCode
            ? `تم اعتماد طلبك وإصدار كود التفعيل الخاص بك: ${res.request.issuedInviteCode}`
            : adminNotes?.trim() || `تم تحديث حالة طلب انضمامك إلى: ${JOIN_STATUS_META[nextStatus].label}`,
          linkTab: 'home',
          linkEntityId: res.request.id,
        })
          .then((n) =>
            ctx.onPatchLocalState({ diplomaNotifications: [n, ...ctx.notifications] })
          )
          .catch(() => {});
      }
      setReviewReq(null);
      setReviewAdminNotes('');
      const issuedCode = res.request.issuedInviteCode || res.generatedInvite?.inviteId;
      if ((nextStatus === 'approved' || nextStatus === 'code_issued') && issuedCode) {
        openWhatsAppDispatchModal({
          fullName: res.request.fullName,
          role: 'member',
          trackName: res.request.trackName,
          departmentName: res.request.departmentName,
          cohortName: res.request.cohortName,
          phone: res.request.whatsappPhone || res.request.phone,
          code: issuedCode,
          relatedRequestId: res.request.id,
        });
        ctx.notify(
          'success',
          `تم قبول "${res.request.fullName}" وإصدار كوده (${issuedCode}) وتجهيز رسالة الواتساب.`
        );
      } else {
        ctx.notify('success', `تم تحديث حالة طلب "${res.request.fullName}".`);
      }
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر تحديث الطلب.');
    } finally {
      setSaving(false);
    }
  };

  const handleTransitionJoinReq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewReq) return;
    await runJoinRequestTransition(reviewReq, reviewTargetStatus, reviewAdminNotes);
  };

  const handleCreateRbacInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invName.trim()) return;
    setSaving(true);
    try {
      const isFullDirectorInvite =
        ctx.isOwner && invRole !== 'member' && invAccessMode === 'full_diploma_director';
      const primaryTrack = isFullDirectorInvite
        ? undefined
        : ctx.tracks.find((t) => invTrackIds.includes(t.id));
      const primaryDept = isFullDirectorInvite
        ? undefined
        : ctx.departments.find((d) => invDeptIds.includes(d.id));
      const cohort = ctx.cohorts.find((c) => c.id === invCohortId);
      const cleanPhone = invPhone.trim() || undefined;
      const computedExpiresAt =
        invRole !== 'member' ? computeAdminExpiryIso(invExpiryPreset, invCustomExpiryDate) : null;
      const created = await createDiplomaInvite({
        displayName: invName.trim(),
        assignedEmail: invEmail.trim() || undefined,
        phone: cleanPhone,
        memberRole: invRole,
        adminAccessMode: invRole === 'member' || !ctx.isOwner ? 'scoped' : invAccessMode,
        trackId: primaryTrack?.id,
        trackName: primaryTrack?.name,
        departmentId: primaryDept?.id,
        departmentName: primaryDept?.name,
        cohortId: cohort?.id,
        cohortName: cohort?.name,
        assignedTrackIds: isFullDirectorInvite ? [] : invTrackIds,
        assignedDepartmentIds: isFullDirectorInvite ? [] : invDeptIds,
        assignedCourseIds: isFullDirectorInvite ? [] : invCourseIds,
        inviteMode: invMode,
        adminPermissions:
          invRole === 'member'
            ? undefined
            : isFullDirectorInvite
            ? ALL_DIPLOMA_PERMS
            : invPerms,
        adminExpiresAt: computedExpiresAt || undefined,
      });
      ctx.onPatchLocalState({ diplomaInvites: [created, ...ctx.invites] });
      void logDiplomaActivity({
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: isFullDirectorInvite
          ? 'إصدار كود دعوة مدير دبلوم كامل الصلاحيات'
          : `إصدار كود دعوة (${invRole})`,
        targetType: 'invite',
        targetId: created.inviteId,
        targetTitle: created.displayName,
      });
      setInvModalOpen(false);
      setInvName('');
      setInvEmail('');
      setInvPhone('');
      setInvAccessMode('scoped');
      setInvExpiryPreset('permanent');
      setInvCustomExpiryDate('');
      openWhatsAppDispatchModal({
        fullName: created.displayName,
        role: created.memberRole || 'member',
        adminAccessMode: created.adminAccessMode,
        trackName: created.trackName,
        departmentName: created.departmentName,
        cohortName: created.cohortName,
        phone: created.phone,
        code: created.inviteId,
      });
      ctx.notify('success', `تم إصدار الكود: ${created.inviteId} وتجهيز رسالة الواتساب.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر إصدار كود الدعوة.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyInviteLink = async (inviteId: string) => {
    const url = buildDirectInviteLink(inviteId);
    const ok = await copyTextSafely(url);
    ctx.notify(
      ok ? 'success' : 'info',
      ok ? `تم نسخ رابط الدعوة المباشر (${inviteId}).` : url
    );
  };

  const handleExportStudentsCsv = () => {
    exportCsvWithBom(
      'diploma-students-report.csv',
      ['الاسم', 'الدور', 'المسار', 'التخصص', 'الدفعة', 'النقاط', 'الحالة'],
      ctx.members.map((m) => [
        m.displayName,
        m.role,
        m.trackName || '',
        m.departmentName || '',
        m.cohortName || '',
        m.points || 0,
        m.active ? 'نشط' : 'موقوف',
      ])
    );
    ctx.notify('success', 'تم تنزيل تقرير الطلاب بصيغة CSV متوافق مع Excel.');
  };

  const handleExportAttemptsCsv = () => {
    const allAtts = ctx.departmentAttempts.length > 0 ? ctx.departmentAttempts : ctx.attempts;
    exportCsvWithBom(
      'diploma-exams-report.csv',
      ['الطالب', 'الامتحان', 'المقرر', 'التخصص', 'الدرجة %', 'الصحيح', 'الإجمالي', 'التاريخ'],
      allAtts.map((a) => [
        a.ownerName || 'طالب',
        a.examTitle,
        a.courseName,
        a.departmentName || '',
        a.scorePct,
        a.correctCount,
        a.totalQuestions,
        a.createdAt.slice(0, 10),
      ])
    );
    ctx.notify('success', 'تم تنزيل تقرير نتائج الامتحانات بصيغة CSV.');
  };

  const handleExportTasksCsv = () => {
    exportCsvWithBom(
      'diploma-tasks-receipt-report.csv',
      ['الطالب', 'معرف التكليف', 'حالة التسليم', 'مؤكد الاستلام بواسطة', 'تاريخ التأكيد', 'الدرجة'],
      ctx.taskSubmissions.map((s) => [
        s.displayName,
        s.taskId,
        TASK_STATUS_META[s.status]?.label || s.status,
        s.receivedByName || 'لم يُؤكد بعد',
        s.receivedAt ? s.receivedAt.slice(0, 16).replace('T', ' ') : '—',
        s.score ?? '—',
      ])
    );
    ctx.notify('success', 'تم تنزيل تقرير التسليمات وتأكيدات الاستلام بصيغة CSV.');
  };

  const handleExportCoursesCsv = () => {
    exportCsvWithBom(
      'diploma-courses-report.csv',
      ['المقرر', 'النوع', 'عدد الوحدات', 'عدد الدروس', 'منشور'],
      ctx.courses.map((c) => [
        c.name,
        c.isShared ? 'مشترك' : 'تخصصي',
        ctx.units.filter((u) => u.courseId === c.id).length,
        ctx.lessons.filter((l) => l.courseId === c.id).length,
        c.published ? 'منشور' : 'مسودة',
      ])
    );
    ctx.notify('success', 'تم تنزيل تقرير المقررات والوحدات بصيغة CSV.');
  };

  return (
    <div className="space-y-5">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-1 gap-1">
          {canManageStudents && (
            <button
              type="button"
              onClick={() => setSubTab('join_requests')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                subTab === 'join_requests'
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>طلبات الانضمام ({ctx.joinRequests.length})</span>
            </button>
          )}
          {canManageAdmins && (
            <button
              type="button"
              onClick={() => setSubTab('rbac_admins')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                subTab === 'rbac_admins'
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>الطلاب وتعيين الأدمن والأكواد ({ctx.members.length})</span>
            </button>
          )}
          {canManageStudents && (
            <button
              type="button"
              onClick={() => setSubTab('eligibility_catalog')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                subTab === 'eligibility_catalog'
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>الجامعات وقواعد الأهلية ({universitiesDraft.length})</span>
            </button>
          )}
          {ctx.isOwner && (
            <button
              type="button"
              onClick={() => setSubTab('customization')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                subTab === 'customization'
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>تخصيص النقاط والبنود ({ctx.customBlocks.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('audit_logs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
              subTab === 'audit_logs'
                ? 'bg-[#0A192F] text-[#D4AF37]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>سجل العمليات والتدقيق ({ctx.activityLogs.length})</span>
          </button>
          {canViewReports && (
            <button
              type="button"
              onClick={() => setSubTab('reports_exports')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                subTab === 'reports_exports'
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>التقارير والتحليلات والـ PDF / CSV</span>
            </button>
          )}
        </div>

        {canManageAdmins && (
          <button
            type="button"
            onClick={() => openInviteModalForDept(null, 'dept_admin')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 text-[#D4AF37]" />
            <span>إصدار كود / رابط لمسؤول أو طالب</span>
          </button>
        )}
      </div>

      {/* TAB 1: Join Requests (7 Statuses + Search & Filters + Academic Eligibility View) */}
      {subTab === 'join_requests' && canManageStudents && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="sm:col-span-2 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={reqSearchQuery}
                  onChange={(e) => setReqSearchQuery(e.target.value)}
                  placeholder="ابحث بالاسم، الهاتف، الواتساب، الجامعة، القسم، أو الكود..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-3 py-2 text-xs"
                />
              </div>
              <select
                value={reqTrackFilter}
                onChange={(e) => setReqTrackFilter(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="all">كل المسارات التربوية</option>
                {ctx.tracks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                value={reqUniFilter}
                onChange={(e) => setReqUniFilter(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="all">كل الجامعات</option>
                {uniqueRequestUniversities.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `الكل (${ctx.joinRequests.length})` },
                    { id: 'new', label: 'جديد' },
                    { id: 'under_review', label: 'قيد المراجعة' },
                    { id: 'needs_info', label: 'يحتاج استكمال' },
                    { id: 'approved', label: 'مقبول' },
                    { id: 'code_issued', label: 'صدر الكود' },
                    { id: 'activated', label: 'مفعّل' },
                    { id: 'rejected', label: 'مرفوض' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReqFilter(f.id)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold border ${
                      reqFilter === f.id
                        ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                <span>صلاحية الكود (أيام):</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={codeExpiryDays}
                  onChange={(e) => setCodeExpiryDays(Math.max(1, Number(e.target.value) || 30))}
                  className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono text-center"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {filteredRequests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
                لا توجد طلبات التحاق مطابقة حالياً.
              </div>
            ) : (
              filteredRequests.map((req) => {
                const meta = JOIN_STATUS_META[req.status];
                const whatsappTarget = req.whatsappPhone || req.phone;
                const hasPhone = isRealWhatsAppPhone(whatsappTarget);
                const isCodeIssuedOrApproved =
                  req.status === 'approved' || req.status === 'code_issued' || req.status === 'activated';
                const approvedDirectLink = req.issuedInviteCode
                  ? buildDirectInviteLink(req.issuedInviteCode)
                  : '';
                const approvedWhatsAppMsg = req.issuedInviteCode
                  ? buildDiplomaInviteWhatsAppMessage({
                      fullName: req.fullName,
                      role: 'member',
                      trackName: req.trackName,
                      departmentName: req.departmentName,
                      cohortName: req.cohortName,
                      phone: whatsappTarget,
                      senderPhone: teacherSenderPhone,
                      code: req.issuedInviteCode,
                      directLink: approvedDirectLink,
                      platformUrl: getShareableAppOrigin(),
                    })
                  : '';
                const needsInfoWhatsAppMsg = buildDiplomaNeedsInfoWhatsAppMessage({
                  fullName: req.fullName,
                  trackName: req.trackName,
                  departmentName: req.departmentName,
                  adminNotes: req.adminNotes,
                  platformUrl: getShareableAppOrigin(),
                });
                return (
                  <div
                    key={req.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {req.fullName}
                        </h4>
                        {req.applicantType === 'faculty_admin' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0A192F] text-[#D4AF37] border border-[#C89B3C]">
                            <ShieldCheck className="w-3 h-3" />
                            <span>{req.academicTitle || 'طلب دكتور / معيد / أدمن'}</span>
                          </span>
                        )}
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${meta.colorClass}`}>
                          {meta.label}
                        </span>
                        {req.unknownDepartmentFlag && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            <AlertCircle className="w-3 h-3" />
                            <span>قسم غير موجود — مراجعة يدوية</span>
                          </span>
                        )}
                        {req.issuedInviteCode && (
                          <span className="text-[11px] font-mono font-bold text-[#9A721C] dark:text-[#D4AF37]">
                            كود التفعيل: {req.issuedInviteCode}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#0A192F] dark:text-white">{req.trackName}</span>
                        {req.academicQualification && <span>· {req.academicQualification}</span>}
                        {req.diplomaGrantingCollege && (
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            · الدبلوم: {req.diplomaGrantingCollege}
                          </span>
                        )}
                        {(req.facultyName || req.universityName) && (
                          <span className="text-[#9A721C] dark:text-[#D4AF37] font-semibold">
                            · التخرج: {req.facultyName || ''}
                            {req.universityName ? ` (${req.universityName})` : ''}
                            {req.academicDepartment ? ` — قسم ${req.academicDepartment}` : ''}
                          </span>
                        )}
                        <span>· واتساب:</span>
                        <span
                          className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 dark:text-emerald-400"
                          dir="ltr"
                        >
                          <Phone className="w-3 h-3" />
                          {whatsappTarget}
                        </span>
                      </p>

                      {req.selectedTeachingSubjects && req.selectedTeachingSubjects.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <span className="text-[10px] font-bold text-slate-500">المواد المؤهلة المختارة:</span>
                          {req.selectedTeachingSubjects.map((sub) => (
                            <span
                              key={sub}
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-700 dark:text-slate-200"
                            >
                              {sub}
                            </span>
                          ))}
                        </div>
                      )}

                      {req.specialtyBio && (
                        <p className="text-[11px] text-slate-700 dark:text-slate-300 bg-amber-50/70 dark:bg-amber-950/20 border border-[#C89B3C]/40 rounded-lg px-2.5 py-1.5">
                          <strong>التخصص والمقررات:</strong> {req.specialtyBio}
                        </p>
                      )}

                      {req.adminNotes && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">
                          ملاحظة الإدارة: {req.adminNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setDetailReq(req)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#C89B3C]"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#C89B3C]" />
                        <span>بطاقة المتقدم</span>
                      </button>

                      {!isCodeIssuedOrApproved ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void runJoinRequestTransition(req, 'approved')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-bold disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>قبول + إصدار كود</span>
                        </button>
                      ) : (
                        <>
                          {req.status !== 'activated' && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleReissueRequestCode(req)}
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 text-indigo-700 dark:text-indigo-300 px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-60"
                              title="إلغاء الكود السابق وإصدار كود تفعيل جديد"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>إعادة إصدار كود</span>
                            </button>
                          )}
                          {req.issuedInviteCode && (
                            <>
                              {hasPhone && (
                                <a
                                  href={buildWhatsAppUrl(whatsappTarget, approvedWhatsAppMsg)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-bold"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>إرسال بالواتساب</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  openWhatsAppDispatchModal({
                                    fullName: req.fullName,
                                    role: 'member',
                                    trackName: req.trackName,
                                    departmentName: req.departmentName,
                                    cohortName: req.cohortName,
                                    phone: whatsappTarget,
                                    code: req.issuedInviteCode!,
                                    relatedRequestId: req.id,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400 text-emerald-700 dark:text-emerald-300 px-2.5 py-1.5 text-[11px] font-bold"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>مركز الواتساب</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyInviteLink(req.issuedInviteCode!)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold"
                              >
                                <Link2 className="w-3.5 h-3.5 text-[#C89B3C]" />
                                <span>نسخ الرابط</span>
                              </button>
                            </>
                          )}
                        </>
                      )}

                      {req.status === 'needs_info' && hasPhone && (
                        <a
                          href={buildWhatsAppUrl(whatsappTarget, needsInfoWhatsAppMsg)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-400 text-emerald-700 dark:text-emerald-300 px-2.5 py-1.5 text-[11px] font-bold"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب استكمال</span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setReviewReq(req);
                          setReviewTargetStatus('needs_info');
                          setReviewAdminNotes(req.adminNotes || '');
                        }}
                        className="rounded-lg border border-orange-300 text-orange-700 dark:text-orange-300 px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        استكمال بيانات
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewReq(req);
                          setReviewTargetStatus('under_review');
                          setReviewAdminNotes(req.adminNotes || '');
                        }}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold"
                      >
                        قيد المراجعة
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewReq(req);
                          setReviewTargetStatus('rejected');
                          setReviewAdminNotes(req.adminNotes || '');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 text-rose-600 px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>رفض</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 1B: No-Code Universities, Faculties, Academic Departments & Eligibility Rules Manager */}
      {subTab === 'eligibility_catalog' && canManageStudents && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-[#C89B3C]/40 bg-amber-50/60 dark:bg-amber-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#9A721C] dark:text-[#D4AF37]" />
                <span>إدارة الجامعات والكليات والأقسام وقواعد الأهلية والتخصصات (بدون تعديل برمجي)</span>
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                أي تعديل هنا يُحفظ مباشرة في المنصة وينعكس فوراً في صفحة التسجيل (المسار الثاني الابتدائي / المسار الثالث الإعدادي والثانوي).
              </p>
            </div>
            <button
              type="button"
              disabled={catalogSaving}
              onClick={() => void handleSaveCatalogSettings()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />
              <span>{catalogSaving ? 'جاري الحفظ...' : 'حفظ ونشر كل التعديلات'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Universities, Faculties & Departments Editor */}
            <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                1. دليل الجامعات والكليات والأقسام ({universitiesDraft.length} جامعة)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <input
                  value={newUniName}
                  onChange={(e) => setNewUniName(e.target.value)}
                  placeholder="اسم الجامعة الجديدة..."
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
                <select
                  value={newUniCategory}
                  onChange={(e) => setNewUniCategory(e.target.value as UniversityCategory)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  {(Object.keys(UNIVERSITY_CATEGORY_LABELS) as UniversityCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {UNIVERSITY_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!newUniName.trim()) return;
                    const created: DiplomaUniversityItem = {
                      id: makeId('uni'),
                      name: newUniName.trim(),
                      category: newUniCategory,
                      active: true,
                      faculties: [
                        { name: 'كلية الآداب', departments: ['اللغة العربية', 'التاريخ', 'الجغرافيا', 'علم الاجتماع'] },
                        { name: 'كلية التربية', departments: ['اللغة العربية', 'الدراسات الاجتماعية', 'الرياضيات', 'العلوم'] },
                      ],
                    };
                    const next = [created, ...universitiesDraft];
                    setUniversitiesDraft(next);
                    setSelectedUniId(created.id);
                    setNewUniName('');
                  }}
                  className="rounded-xl bg-[#0A192F] text-white px-3 py-2 font-bold"
                >
                  + إضافة جامعة
                </button>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold">اختر الجامعة لتعديل كلياتها وأقسامها:</label>
                <select
                  value={selectedUniId}
                  onChange={(e) => setSelectedUniId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                >
                  {universitiesDraft.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} — ({UNIVERSITY_CATEGORY_LABELS[u.category]}) {u.active ? '' : '[موقوفة]'}
                    </option>
                  ))}
                </select>
              </div>

              {(() => {
                const activeUni = universitiesDraft.find((u) => u.id === selectedUniId);
                if (!activeUni) return null;
                return (
                  <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{activeUni.name}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setUniversitiesDraft((prev) =>
                              prev.map((u) => (u.id === activeUni.id ? { ...u, active: !u.active } : u))
                            )
                          }
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold"
                        >
                          {activeUni.active ? 'إيقاف ظهورها' : 'تفعيل ظهورها'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = universitiesDraft.filter((u) => u.id !== activeUni.id);
                            setUniversitiesDraft(next);
                            setSelectedUniId(next[0]?.id || '');
                          }}
                          className="rounded-lg border border-rose-200 text-rose-600 px-2 py-1 text-[11px] font-bold"
                        >
                          حذف الجامعة
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5 max-h-52 overflow-y-auto">
                      {activeUni.faculties.map((fac, fIdx) => (
                        <div
                          key={`${fac.name}-${fIdx}`}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-2.5 flex items-start justify-between gap-2"
                        >
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">{fac.name}</p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              الأقسام: {fac.departments.join('، ') || 'عام'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setUniversitiesDraft((prev) =>
                                prev.map((u) =>
                                  u.id === activeUni.id
                                    ? {
                                        ...u,
                                        faculties: u.faculties.filter((_, idx) => idx !== fIdx),
                                      }
                                    : u
                                )
                              )
                            }
                            className="text-rose-600 p-1"
                            title="حذف الكلية"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <p className="font-bold text-[11px]">إضافة كلية وأقسام جديدة داخل {activeUni.name}:</p>
                      <input
                        value={newFacultyName}
                        onChange={(e) => setNewFacultyName(e.target.value)}
                        placeholder="اسم الكلية (مثال: كلية البنات للآداب والعلوم والتربية)"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        value={newFacultyDeptsText}
                        onChange={(e) => setNewFacultyDeptsText(e.target.value)}
                        placeholder="الأقسام مفصولة بفاصلة: اللغة العربية، التاريخ، الجغرافيا، الاجتماع"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newFacultyName.trim()) return;
                          const depts = newFacultyDeptsText
                            .split(/,|،/)
                            .map((x) => x.trim())
                            .filter(Boolean);
                          setUniversitiesDraft((prev) =>
                            prev.map((u) =>
                              u.id === activeUni.id
                                ? {
                                    ...u,
                                    faculties: [
                                      ...u.faculties,
                                      { name: newFacultyName.trim(), departments: depts },
                                    ],
                                  }
                                : u
                            )
                          );
                          setNewFacultyName('');
                          setNewFacultyDeptsText('');
                        }}
                        className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-[11px] font-bold"
                      >
                        + إضافة الكلية وأقسامها
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Teaching Subjects + Track 2 Config + Track 3 Eligibility Rules */}
            <div className="lg:col-span-6 space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  2. قائمة المواد التدريسية وإعدادات المسار الثاني (الابتدائي)
                </h4>
                <div className="flex gap-2">
                  <input
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    placeholder="أضف مادة جديدة (مثال: التربية الفنية أو اللغة الألمانية)..."
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const s = newSubjectName.trim();
                      if (!s) return;
                      if (!eligibilityDraft.teachingSubjectsCatalog.includes(s)) {
                        setEligibilityDraft((prev) => ({
                          ...prev,
                          teachingSubjectsCatalog: [...prev.teachingSubjectsCatalog, s],
                        }));
                      }
                      setNewSubjectName('');
                    }}
                    className="rounded-xl bg-[#0A192F] text-white px-3 py-1.5 font-bold"
                  >
                    + إضافة مادة
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-bold mb-1">أدنى عدد مواد (المسار الثاني الابتدائي)</label>
                    <input
                      type="number"
                      min={1}
                      max={8}
                      value={eligibilityDraft.trackPrimaryMinSubjects}
                      onChange={(e) =>
                        setEligibilityDraft((prev) => ({
                          ...prev,
                          trackPrimaryMinSubjects: Math.max(1, Number(e.target.value) || 2),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">أقصى عدد مواد (المسار الثاني الابتدائي)</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={eligibilityDraft.trackPrimaryMaxSubjects}
                      onChange={(e) =>
                        setEligibilityDraft((prev) => ({
                          ...prev,
                          trackPrimaryMaxSubjects: Math.max(1, Number(e.target.value) || 4),
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono"
                    />
                  </div>
                </div>

                <div>
                  <span className="block font-bold mb-1.5">المواد الظاهرة في المسار الثاني (الابتدائي):</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(eligibilityDraft.teachingSubjectsCatalog.length
                      ? eligibilityDraft.teachingSubjectsCatalog
                      : DEFAULT_DIPLOMA_TEACHING_SUBJECTS
                    ).map((sub) => {
                      const active = eligibilityDraft.trackPrimarySubjects.includes(sub);
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() =>
                            setEligibilityDraft((prev) => ({
                              ...prev,
                              trackPrimarySubjects: active
                                ? prev.trackPrimarySubjects.filter((x) => x !== sub)
                                : [...prev.trackPrimarySubjects, sub],
                            }))
                          }
                          className={`rounded-lg px-2.5 py-1 font-bold border ${
                            active
                              ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Eligibility Rules Builder & List */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  3. قواعد أهلية التخصصات للمسار الثالث ({eligibilityDraft.rules.length} قاعدة)
                </h4>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2.5">
                  <p className="font-bold">إضافة قاعدة أهلية جديدة (مثال: قسم الآثار → التاريخ والدراسات):</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={newRuleTitle}
                      onChange={(e) => setNewRuleTitle(e.target.value)}
                      placeholder="اسم القاعدة (مثال: خريجو الآثار)"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                    <select
                      value={newRuleTrackId}
                      onChange={(e) => setNewRuleTrackId(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    >
                      {ctx.tracks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={newRuleFacKeywords}
                      onChange={(e) => setNewRuleFacKeywords(e.target.value)}
                      placeholder="كلمات الكلية (اختياري، مفصولة بفاصلة)"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                    <input
                      value={newRuleDeptKeywords}
                      onChange={(e) => setNewRuleDeptKeywords(e.target.value)}
                      placeholder="كلمات القسم الجامعي (مثال: آثار، تاريخ)"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {eligibilityDraft.teachingSubjectsCatalog.map((sub) => {
                      const sel = newRuleAllowedSubjects.includes(sub);
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() =>
                            setNewRuleAllowedSubjects((prev) =>
                              sel ? prev.filter((x) => x !== sub) : [...prev, sub]
                            )
                          }
                          className={`rounded-lg px-2 py-1 text-[11px] font-bold border ${
                            sel
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-center">
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={newRuleMinSubjects}
                      onChange={(e) => setNewRuleMinSubjects(Math.max(1, Number(e.target.value) || 1))}
                      placeholder="الحد الأدنى"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                    />
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={newRuleMaxSubjects}
                      onChange={(e) => setNewRuleMaxSubjects(Math.max(1, Number(e.target.value) || 1))}
                      placeholder="الحد الأقصى"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
                    />
                    <input
                      value={newRuleNotes}
                      onChange={(e) => setNewRuleNotes(e.target.value)}
                      placeholder="توضيح يظهر للمتقدم"
                      className="col-span-2 sm:col-span-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newRuleTitle.trim() || newRuleAllowedSubjects.length === 0) {
                        ctx.notify('error', 'أدخل اسم القاعدة واختر مادة مسموحة واحدة على الأقل.');
                        return;
                      }
                      const rule: DiplomaEligibilityRule = {
                        id: makeId('rule'),
                        title: newRuleTitle.trim(),
                        trackId: newRuleTrackId,
                        facultyKeywords: newRuleFacKeywords.split(/,|،/).map((x) => x.trim()).filter(Boolean),
                        departmentKeywords: newRuleDeptKeywords.split(/,|،/).map((x) => x.trim()).filter(Boolean),
                        allowedSubjects: newRuleAllowedSubjects,
                        minSubjects: newRuleMinSubjects,
                        maxSubjects: Math.max(newRuleMinSubjects, newRuleMaxSubjects),
                        allowMultiple: Math.max(newRuleMinSubjects, newRuleMaxSubjects) > 1,
                        active: true,
                        notes: newRuleNotes.trim() || undefined,
                      };
                      setEligibilityDraft((prev) => ({
                        ...prev,
                        rules: [rule, ...prev.rules],
                      }));
                      setNewRuleTitle('');
                      setNewRuleFacKeywords('');
                      setNewRuleDeptKeywords('');
                      setNewRuleAllowedSubjects([]);
                      setNewRuleNotes('');
                    }}
                    className="rounded-xl bg-emerald-600 text-white px-4 py-1.5 font-bold"
                  >
                    + إضافة القاعدة (لا تنس الضغط على حفظ ونشر أعلى الصفحة)
                  </button>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {eligibilityDraft.rules.map((rule) => (
                    <div
                      key={rule.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-start justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {rule.title} {!rule.active && <span className="text-rose-600">(موقوفة)</span>}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          الأقسام المطابقة: {rule.departmentKeywords.join('، ') || 'الكل'} ← المواد:{' '}
                          <span className="font-semibold text-[#9A721C] dark:text-[#D4AF37]">
                            {rule.allowedSubjects.join('، ')}
                          </span>{' '}
                          ({rule.minSubjects}-{rule.maxSubjects})
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEligibilityDraft((prev) => ({
                              ...prev,
                              rules: prev.rules.map((r) =>
                                r.id === rule.id ? { ...r, active: !r.active } : r
                              ),
                            }))
                          }
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[10px] font-bold"
                        >
                          {rule.active ? 'إيقاف' : 'تفعيل'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEligibilityDraft((prev) => ({
                              ...prev,
                              rules: prev.rules.filter((r) => r.id !== rule.id),
                            }))
                          }
                          className="text-rose-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: RBAC Admins, Members & Invites */}
      {subTab === 'rbac_admins' && canManageAdmins && (() => {
        const q = memberSearchQuery.trim().toLowerCase();
        const filteredMembers = ctx.members.filter((m) => {
          if (memberDeptFilter !== 'all' && (m.departmentId || 'unassigned') !== memberDeptFilter) {
            return false;
          }
          if (!q) return true;
          return [
            m.displayName,
            m.email,
            m.phone,
            m.inviteId,
            m.universityName,
            m.facultyName,
            m.departmentName,
            m.trackName,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q);
        });

        const sortedDepts = [...ctx.departments]
          .filter((d) => !d.isShared && !d.archived)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

        const sortMembersInDept = (list: DiplomaMember[]) =>
          [...list].sort((a, b) => {
            const rankOf = (x: DiplomaMember) =>
              x.role === 'member'
                ? 2
                : x.adminAccessMode === 'full_diploma_director'
                ? 0
                : 1;
            const diff = rankOf(a) - rankOf(b);
            if (diff !== 0) return diff;
            return (a.displayName || '').localeCompare(b.displayName || '', 'ar');
          });

        const deptGroups = sortedDepts
          .map((dept) => {
            const track = ctx.tracks.find((t) => t.id === dept.trackId);
            const items = sortMembersInDept(
              filteredMembers.filter((m) => m.departmentId === dept.id)
            );
            return { dept, trackName: track?.name || '', items };
          })
          .filter((g) => !q || g.items.length > 0);

        const knownDeptIds = new Set(sortedDepts.map((d) => d.id));
        const unassignedMembers = sortMembersInDept(
          filteredMembers.filter((m) => !m.departmentId || !knownDeptIds.has(m.departmentId))
        );

        const renderMemberRow = (m: DiplomaMember) => {
          const memberPhone = resolvePhoneForMember(m);
          const isAdminMember = m.role !== 'member';
          const isFullDirectorMember =
            isAdminMember && m.adminAccessMode === 'full_diploma_director';
          const isExpiredAdmin = isAdminMember && isDiplomaAdminExpired(m);
          const isProtectedRealOwner =
            (m.email || '').trim().toLowerCase() === 'am0502881@gmail.com';
          const canEditThisMember =
            canManageAdmins &&
            !(isProtectedRealOwner && !ctx.isRealOwner) &&
            !(!ctx.isOwner && isFullDirectorMember);
          const roleLabel = isFullDirectorMember
            ? 'مدير دبلوم كامل (داخل التربوي فقط)'
            : m.role === 'track_admin'
            ? 'أدمن مسار'
            : m.role === 'dept_admin'
            ? 'أدمن تخصص'
            : m.role === 'course_admin'
            ? 'أدمن مقرر'
            : 'طالب';

          return (
            <div
              key={m.uid}
              className={`rounded-xl border p-3.5 space-y-2.5 ${
                isFullDirectorMember
                  ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/20'
                  : isAdminMember
                  ? 'border-[#C89B3C]/60 bg-amber-50/20 dark:bg-[#0D1B30]'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => openMemberTrackModal(m)}
                    className="text-right group"
                    title="فتح صفحة العضو وتعيين رتبة الأدمن"
                  >
                    <p className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-[#9A721C] dark:group-hover:text-[#D4AF37] transition-colors flex flex-wrap items-center gap-1.5">
                      <span>{m.displayName}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                          isFullDirectorMember
                            ? 'bg-[#0A192F] text-[#D4AF37] border border-[#C89B3C]'
                            : isAdminMember
                            ? 'bg-amber-100 text-[#8A661B] dark:bg-amber-950/60 dark:text-[#D4AF37]'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {roleLabel}
                      </span>
                      {isAdminMember && m.adminExpiresAt && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            isExpiredAdmin
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300'
                          }`}
                        >
                          {isExpiredAdmin
                            ? `صلاحية منتهية (${m.adminExpiresAt.slice(0, 10)})`
                            : `مؤقت حتى ${m.adminExpiresAt.slice(0, 10)}`}
                        </span>
                      )}
                    </p>
                  </button>
                  <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span>{m.trackName || 'كل المسارات'} · {m.departmentName || 'كل الأقسام / بدون قسم'}</span>
                    {m.email ? (
                      <span className="font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                        · {m.email}
                      </span>
                    ) : null}
                    {m.universityName ? (
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        · {m.universityName}{m.facultyName ? ` (${m.facultyName})` : ''}
                      </span>
                    ) : null}
                    <span>· <span className="font-mono tabular-nums">{m.points || 0} نقطة</span></span>
                    {memberPhone ? (
                      <span className="font-mono text-emerald-700 dark:text-emerald-400" dir="ltr">
                        · {memberPhone}
                      </span>
                    ) : null}
                    {m.inviteId ? (
                      <span className="font-mono text-[#9A721C] dark:text-[#D4AF37]" dir="ltr">
                        · {m.inviteId}
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {canEditThisMember && ctx.isOwner && !isFullDirectorMember && (
                    <button
                      type="button"
                      onClick={() => openMemberTrackModal(m, 'track_admin', 'full_diploma_director')}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] hover:bg-[#102849] text-[#D4AF37] border border-[#C89B3C] px-2.5 py-1 text-[11px] font-bold"
                      title="ترقية فورية إلى أدمن كامل الصلاحيات (داخل الدبلومة التربوية فقط)"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>أدمن كامل</span>
                    </button>
                  )}
                  {canEditThisMember && (
                    <button
                      type="button"
                      onClick={() =>
                        openMemberTrackModal(
                          m,
                          isAdminMember ? m.role : 'dept_admin',
                          'scoped'
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                        isAdminMember
                          ? 'border border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 text-[#8A661B] dark:text-[#D4AF37]'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                      title="تحديد صلاحيات مخصصة أو مدة مؤقتة أو تحويله لطالب"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>{isAdminMember ? 'تعديل الصلاحيات / الرتبة' : 'أدمن بصلاحيات محددة'}</span>
                    </button>
                  )}
                  {m.inviteId && (
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsAppDispatchModal({
                          fullName: m.displayName,
                          role: m.role,
                          adminAccessMode: m.adminAccessMode,
                          trackName: m.trackName,
                          departmentName: m.departmentName,
                          cohortName: m.cohortName,
                          phone: memberPhone,
                          code: m.inviteId,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-[11px] font-bold"
                      title="فتح رسالة الواتساب بالكود والرابط"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>واتساب</span>
                    </button>
                  )}
                  {canEditThisMember && (
                    <button
                      type="button"
                      onClick={async () => {
                        const updated = await toggleDiplomaMemberActive(m);
                        ctx.onPatchLocalState({
                          diplomaMembers: ctx.members.map((x) =>
                            x.uid === updated.uid ? updated : x
                          ),
                        });
                      }}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                        m.active
                          ? 'border-emerald-300 text-emerald-700'
                          : 'border-rose-300 text-rose-600'
                      }`}
                    >
                      {m.active ? 'نشط' : 'موقوف'}
                    </button>
                  )}
                  {(ctx.isRealOwner ?? ctx.isOwner) && m.role !== 'member' && onPreviewAdmin && (
                    <button
                      type="button"
                      onClick={() => onPreviewAdmin(m.uid)}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-300 text-sky-700 dark:text-sky-300 px-2.5 py-1 text-[11px] font-bold"
                      title="معاينة المنصة كما يراها هذا الأدمن"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>معاينة</span>
                    </button>
                  )}
                  {canEditThisMember && (
                    <button
                      type="button"
                      onClick={() => openMemberTrackModal(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-purple-300 text-purple-700 dark:text-purple-300 px-2.5 py-1 text-[11px] font-bold"
                      title="تغيير مسار أو شعبة الطالب"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>تغيير المسار</span>
                    </button>
                  )}
                  {ctx.isOwner && !(isProtectedRealOwner && !ctx.isRealOwner) && (
                    <button
                      type="button"
                      onClick={() => setDeleteMemberTarget(m)}
                      className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      title="حذف العضو نهائياً"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {m.role !== 'member' && isFullDirectorMember && (
                <div className="pt-2 border-t border-[#C89B3C]/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#8A661B] dark:text-[#D4AF37]">
                    ✓ يمتلك كافة صلاحياتك الإدارية الـ 13 داخل الدبلومة التربوية فقط (إدارة الأقسام، المسارات، الطلاب، تعيين الأدمن، المقررات، الامتحانات، المسابقات، الفيديو) مع عزل تام عن السنتر.
                  </span>
                </div>
              )}

              {m.role !== 'member' && !isFullDirectorMember && (
                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  {ALL_DIPLOMA_PERMS.map((perm) => {
                    const has = (m.adminPermissions || []).includes(perm);
                    return (
                      <button
                        key={perm}
                        type="button"
                        disabled={!canEditThisMember}
                        onClick={async () => {
                          if (!canEditThisMember) return;
                          const nextPerms = has
                            ? (m.adminPermissions || []).filter((p) => p !== perm)
                            : [...(m.adminPermissions || []), perm];
                          const updated = await updateDiplomaMemberPermissions(m, nextPerms);
                          ctx.onPatchLocalState({
                            diplomaMembers: ctx.members.map((x) =>
                              x.uid === updated.uid ? updated : x
                            ),
                          });
                        }}
                        className={`rounded-lg px-2 py-1 text-[10px] font-bold border disabled:opacity-60 ${
                          has
                            ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {DIPLOMA_PERMISSION_LABELS[perm]}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        };

        return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Active Members Grouped Vertically by Department */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-[#C89B3C]/50 bg-amber-50/70 dark:bg-amber-950/20 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#9A721C] dark:text-[#D4AF37] shrink-0 mt-0.5" />
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  كل أعضاء وطلاب الدبلومة التربوية ظاهرون هنا <strong>تحت بعضهم مباشرة</strong>. اضغط أمام أي اسم{' '}
                  <strong>«أدمن كامل»</strong> لمنحه كافة صلاحياتك داخل التربوي فقط، أو{' '}
                  <strong>«أدمن بصلاحيات محددة»</strong> لاختيار صلاحياته ومدته، أو{' '}
                  <strong>«تعديل الصلاحيات / الرتبة»</strong> لتعديله في أي وقت.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMemberViewMode('flat')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold border ${
                    memberViewMode === 'flat'
                      ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  كل طلاب الدبلومة تحت بعض ({filteredMembers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMemberViewMode('by_dept')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold border ${
                    memberViewMode === 'by_dept'
                      ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  تجميع حسب الأقسام
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
                <select
                  value={memberDeptFilter}
                  onChange={(e) => setMemberDeptFilter(e.target.value)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
                >
                  <option value="all">كل الأقسام ({ctx.members.length})</option>
                  {sortedDepts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                  <option value="unassigned">بدون قسم محدد</option>
                </select>
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={memberSearchQuery}
                    onChange={(e) => setMemberSearchQuery(e.target.value)}
                    placeholder="ابحث بالاسم أو الهاتف أو الإيميل أو الكود..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            {memberViewMode === 'flat' ? (
              <div className="space-y-2.5">
                {sortMembersInDept(filteredMembers).length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                    لا يوجد طلاب أو أعضاء مفعلون في الدبلومة التربوية مطابقون للبحث حالياً.
                  </div>
                ) : (
                  sortMembersInDept(filteredMembers).map((m) => renderMemberRow(m))
                )}
              </div>
            ) : (
              <>
                {deptGroups.map(({ dept, trackName, items }) => (
                  <div
                    key={dept.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-white dark:bg-[#0D1B30] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[#0A192F] dark:text-[#D4AF37]">
                          {dept.name}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {trackName ? `${trackName} · ` : ''}
                          {items.length} عضو / طالب
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openInviteModalForDept(dept, 'dept_admin')}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#C89B3C]/60 bg-amber-50/70 dark:bg-amber-950/20 px-3 py-1.5 text-[11px] font-bold text-[#8A661B] dark:text-[#D4AF37] hover:bg-amber-100/70"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>+ دعوة / تعيين في القسم</span>
                      </button>
                    </div>
                    <div className="p-3 space-y-2">
                      {items.length === 0 ? (
                        <p className="text-xs text-slate-400 text-center py-3">
                          لا يوجد أعضاء مسجلون في هذا القسم حتى الآن.
                        </p>
                      ) : (
                        items.map((m) => renderMemberRow(m))
                      )}
                    </div>
                  </div>
                ))}

                {unassignedMembers.length > 0 && (
                  <div className="rounded-2xl border border-[#C89B3C]/40 bg-slate-50/70 dark:bg-slate-900/40 overflow-hidden">
                    <div className="px-4 py-3 bg-white dark:bg-[#0D1B30] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[#0A192F] dark:text-[#D4AF37]">
                          مديرو الدبلومة العامون وأعضاء بدون قسم محدد ({unassignedMembers.length})
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          أعضاء على مستوى الدبلومة بالكامل أو لم يُحدد لهم قسم بعد
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openInviteModalForDept(null, 'track_admin')}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#C89B3C]/60 bg-amber-50/70 dark:bg-amber-950/20 px-3 py-1.5 text-[11px] font-bold text-[#8A661B] dark:text-[#D4AF37]"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>+ إضافة / تعيين</span>
                      </button>
                    </div>
                    <div className="p-3 space-y-2">
                      {unassignedMembers.map((m) => renderMemberRow(m))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Invites List */}
          <div className="lg:col-span-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              أكواد وروابط الدعوة الصادرة ({ctx.invites.length})
            </h3>
            {ctx.invites.map((inv) => {
              const invResolvedPhone = resolvePhoneForInvite(inv);
              const isPaused = inv.active === false;
              const isBusy = busyInviteId === inv.inviteId;
              const isFullDirInvite =
                inv.memberRole &&
                inv.memberRole !== 'member' &&
                inv.adminAccessMode === 'full_diploma_director';
              return (
                <div
                  key={inv.inviteId}
                  className={`rounded-2xl border p-4 space-y-2.5 ${
                    isPaused
                      ? 'border-amber-300 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/10'
                      : isFullDirInvite
                      ? 'border-[#C89B3C] bg-amber-50/25 dark:bg-[#0D1B30]'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {inv.displayName} · <span className="font-mono text-[#C89B3C]">{inv.inviteId}</span>
                        </p>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isPaused
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                              : inv.used
                              ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          }`}
                        >
                          {isPaused ? 'موقوف مؤقتاً' : inv.used ? 'مستخدم' : 'نشط وجاهز'}
                        </span>
                        {isFullDirInvite && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0A192F] text-[#D4AF37]">
                            مدير دبلوم كامل (داخل التربوي فقط)
                          </span>
                        )}
                        {inv.adminExpiresAt && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300">
                            مؤقت حتى {inv.adminExpiresAt.slice(0, 10)}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {isFullDirInvite
                          ? 'صلاحيات كاملة داخل الدبلومة التربوية فقط'
                          : `${inv.memberRole || 'member'} · ${inv.departmentName || inv.trackName || 'عام'}`}
                        {invResolvedPhone ? (
                          <span className="font-mono text-emerald-700 dark:text-emerald-400" dir="ltr">
                            {' '}· {invResolvedPhone}
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openWhatsAppDispatchModal({
                            fullName: inv.displayName,
                            role: inv.memberRole || 'member',
                            adminAccessMode: inv.adminAccessMode,
                            trackName: inv.trackName,
                            departmentName: inv.departmentName,
                            cohortName: inv.cohortName,
                            phone: invResolvedPhone,
                            code: inv.inviteId,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold"
                        title="فتح وإرسال رسالة الواتساب بالكود والرابط"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>واتساب</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyInviteLink(inv.inviteId)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold"
                        title="نسخ الرابط المباشر"
                      >
                        <ClipboardCopy className="w-3.5 h-3.5" />
                        <span>نسخ</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyInviteId(inv.inviteId);
                          try {
                            const nextActive = isPaused;
                            const updated = await toggleDiplomaInviteActive(inv, nextActive);
                            ctx.onPatchLocalState({
                              diplomaInvites: ctx.invites.map((x) =>
                                x.inviteId === inv.inviteId ? updated : x
                              ),
                            });
                            ctx.notify(
                              nextActive ? 'success' : 'info',
                              nextActive
                                ? `تم إعادة تفعيل دعوة "${inv.displayName}".`
                                : `تم إيقاف دعوة "${inv.displayName}" مؤقتاً بنجاح.`
                            );
                          } catch (err) {
                            ctx.notify('error', formatUserError(err, 'تعذر تغيير حالة رابط الدعوة.'));
                          } finally {
                            setBusyInviteId(null);
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-bold disabled:opacity-50 ${
                          isPaused
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                            : 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300'
                        }`}
                        title={isPaused ? 'تفعيل الرابط' : 'إيقاف الرابط مؤقتاً'}
                      >
                        {isPaused ? (
                          <PlayCircle className="w-3.5 h-3.5" />
                        ) : (
                          <PauseCircle className="w-3.5 h-3.5" />
                        )}
                        <span>{isBusy ? 'جاري...' : isPaused ? 'تفعيل' : 'إيقاف'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          setBusyInviteId(inv.inviteId);
                          try {
                            await deleteDiplomaInviteById(inv.inviteId);
                            ctx.onPatchLocalState({
                              diplomaInvites: ctx.invites.filter((x) => x.inviteId !== inv.inviteId),
                            });
                            ctx.notify('info', `تم حذف دعوة "${inv.displayName}" (${inv.inviteId}) نهائياً.`);
                          } catch (err) {
                            ctx.notify('error', formatUserError(err, 'تعذر حذف رابط الدعوة.'));
                          } finally {
                            setBusyInviteId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/20 text-rose-600 text-[11px] font-bold disabled:opacity-50"
                        title="حذف الدعوة نهائياً"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        );
      })()}

      {/* TAB 2B: No-Code Points Config & Custom Dynamic Blocks */}
      {subTab === 'customization' && ctx.isOwner && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Points Rule Editor */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                const saved = await saveDiplomaPointsConfig({
                  ...pointsDraft,
                  updatedByUid: ctx.currentUserUid,
                });
                ctx.onPatchLocalState({ diplomaPointsConfig: saved });
                ctx.notify('success', 'تم حفظ قواعد النقاط والمكافآت وتطبيقها فوراً.');
              } catch (err) {
                ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ قواعد النقاط.');
              } finally {
                setSaving(false);
              }
            }}
            className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-[#C89B3C]" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                تخصيص جدول نقاط التحفيز والامتحانات (بدون تعديل برمجي)
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {(
                [
                  { key: 'officialExamPass', label: 'نجاح امتحان رسمي' },
                  { key: 'excellenceBonus90', label: 'بونص تفوق 90%+ وسرعة' },
                  { key: 'selfExamDone', label: 'إنهاء تدريب ذاتي' },
                  { key: 'taskSubmitted', label: 'تسليم تكليف' },
                  { key: 'taskApproved', label: 'اعتماد تكليف مكتمل' },
                  { key: 'qnaQuestion', label: 'طرح سؤال منهجي' },
                  { key: 'qnaReply', label: 'المشاركة بإجابة Q&A' },
                  { key: 'qnaBestReply', label: 'اعتماد أفضل إجابة' },
                  { key: 'competitionWin', label: 'الفوز في مسابقة القسم' },
                  { key: 'dailyStreakBonus', label: 'بونص المواظبة اليومية' },
                ] as const
              ).map((field) => (
                <div key={field.key}>
                  <label className="block text-[11px] font-semibold mb-1">{field.label}</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={pointsDraft[field.key]}
                    onChange={(e) =>
                      setPointsDraft((prev) => ({
                        ...prev,
                        [field.key]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              ))}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#0A192F] text-white py-2.5 text-xs font-bold disabled:opacity-50"
            >
              {saving ? 'جاري الحفظ...' : 'حفظ وتطبيق قواعد النقاط'}
            </button>
          </form>

          {/* Dynamic Custom Blocks Builder + Active List */}
          <div className="lg:col-span-7 space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!blkTitle.trim() || !blkBody.trim()) return;
                setSaving(true);
                try {
                  const now = new Date().toISOString();
                  const opts =
                    blkType === 'poll'
                      ? blkOptionsText
                          .split(/\n|,|،/)
                          .map((x) => x.trim())
                          .filter(Boolean)
                      : undefined;
                  const saved = await saveDiplomaCustomBlock({
                    id: makeId('dblk'),
                    title: blkTitle.trim(),
                    body: blkBody.trim(),
                    blockType: blkType,
                    scopeMode: blkScopeMode,
                    trackId: blkScopeMode === 'track' ? blkTrackId || undefined : undefined,
                    departmentId: blkScopeMode === 'department' ? blkDeptId || undefined : undefined,
                    options: opts && opts.length > 0 ? opts : undefined,
                    pinned: blkPinned,
                    active: true,
                    createdByUid: ctx.currentUserUid,
                    createdByName: ctx.currentUserName,
                    createdAt: now,
                    updatedAt: now,
                  });
                  ctx.onPatchLocalState({ diplomaCustomBlocks: [saved, ...ctx.customBlocks] });
                  setBlkTitle('');
                  setBlkBody('');
                  setBlkOptionsText('');
                  ctx.notify('success', 'تم إضافة البند التفاعلي ونشره للطلاب في الرئيسية.');
                } catch (err) {
                  ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ البند.');
                } finally {
                  setSaving(false);
                }
              }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                إضافة بند أو استطلاع أو إعلان تفاعلي مخصص في لوحة الطلاب
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  required
                  value={blkTitle}
                  onChange={(e) => setBlkTitle(e.target.value)}
                  placeholder="عنوان البند / الاستطلاع..."
                  className="sm:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                />
                <select
                  value={blkType}
                  onChange={(e) => setBlkType(e.target.value as DiplomaCustomBlock['blockType'])}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  <option value="announcement">إعلان / تنبيه مخصص</option>
                  <option value="poll">استطلاع رأي وتصويت</option>
                  <option value="event">حدث أو مسابقة قادمة</option>
                  <option value="custom_card">بطاقة معرفية مخصصة</option>
                </select>
              </div>
              <textarea
                required
                rows={2}
                value={blkBody}
                onChange={(e) => setBlkBody(e.target.value)}
                placeholder="محتوى البند أو سؤال الاستطلاع..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs"
              />
              {blkType === 'poll' && (
                <textarea
                  rows={2}
                  value={blkOptionsText}
                  onChange={(e) => setBlkOptionsText(e.target.value)}
                  placeholder="خيارات التصويت (خيار في كل سطر أو مفصولة بفاصلة)"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs"
                />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center text-xs">
                <select
                  value={blkScopeMode}
                  onChange={(e) => setBlkScopeMode(e.target.value as DiplomaCustomBlock['scopeMode'])}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                >
                  <option value="all">يظهر لكل الدبلومة</option>
                  <option value="track">مسار محدد فقط</option>
                  <option value="department">تخصص محدد فقط</option>
                </select>
                {blkScopeMode === 'track' && (
                  <select
                    value={blkTrackId}
                    onChange={(e) => setBlkTrackId(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    <option value="">اختر المسار...</option>
                    {ctx.tracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                )}
                {blkScopeMode === 'department' && (
                  <select
                    value={blkDeptId}
                    onChange={(e) => setBlkDeptId(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    <option value="">اختر التخصص...</option>
                    {ctx.departments.filter((d) => !d.isShared).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={blkPinned}
                    onChange={(e) => setBlkPinned(e.target.checked)}
                  />
                  <span>تثبيت في الأعلى</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold disabled:opacity-50"
              >
                نشر البند المخصص
              </button>
            </form>

            {/* Saved Blocks List */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-2.5">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                البنود التفاعلية المنشورة ({ctx.customBlocks.length})
              </h4>
              {ctx.customBlocks.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">لم تُضف بنود تفاعلية مخصصة بعد.</p>
              ) : (
                ctx.customBlocks.map((b) => {
                  const totalVotes = b.votes ? Object.keys(b.votes).length : 0;
                  return (
                    <div
                      key={b.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-start justify-between gap-2 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {b.title} ·{' '}
                          <span className="text-[#9A721C] dark:text-[#D4AF37]">
                            {b.blockType === 'poll'
                              ? `استطلاع (${totalVotes} صوت)`
                              : b.blockType === 'event'
                              ? 'حدث'
                              : 'إعلان/بطاقة'}
                          </span>
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 line-clamp-2">{b.body}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDiplomaCustomBlockById(b.id);
                          ctx.onPatchLocalState({
                            diplomaCustomBlocks: ctx.customBlocks.filter((x) => x.id !== b.id),
                          });
                        }}
                        className="p-1.5 rounded-lg border border-rose-200 text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Audit Logs */}
      {subTab === 'audit_logs' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            سجل التدقيق الإداري غير القابل للتعديل
          </h3>
          {ctx.activityLogs.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">لا توجد حركات مسجلة بعد.</p>
          ) : (
            <div className="space-y-2">
              {ctx.activityLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {log.actorName} — {log.action}: {log.targetTitle}
                    </p>
                    {(log.beforeSummary || log.afterSummary) && (
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {log.beforeSummary ? `${log.beforeSummary} ← ` : ''}
                        {log.afterSummary || ''}
                      </p>
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                    {log.createdAt.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: Reports & Exports (Printable A4 + UTF-8 BOM CSV) */}
      {subTab === 'reports_exports' && canViewReports && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  تصدير التقارير الاحترافية (Excel CSV + طباعة PDF A4)
                </h3>
                <p className="text-xs text-slate-500">
                  ملفات CSV بترميز UTF-8 BOM لفتح اللغة العربية مباشرة في Excel، مع زر طباعة PDF رسمي.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold no-print"
              >
                <Printer className="w-4 h-4 text-[#D4AF37]" />
                <span>طباعة التقرير العام PDF (A4)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 no-print">
              <button
                type="button"
                onClick={handleExportStudentsCsv}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-right space-y-1 hover:border-[#C89B3C]"
              >
                <Download className="w-4 h-4 text-[#C89B3C]" />
                <p className="text-xs font-bold">تقرير الطلاب والمسارات (CSV)</p>
                <p className="text-[11px] text-slate-500 tabular-nums">{ctx.members.length} عضو</p>
              </button>
              <button
                type="button"
                onClick={handleExportAttemptsCsv}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-right space-y-1 hover:border-[#C89B3C]"
              >
                <Download className="w-4 h-4 text-[#C89B3C]" />
                <p className="text-xs font-bold">تقرير نتائج الامتحانات (CSV)</p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {(ctx.departmentAttempts.length || ctx.attempts.length)} محاولة
                </p>
              </button>
              <button
                type="button"
                onClick={handleExportTasksCsv}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-right space-y-1 hover:border-[#C89B3C]"
              >
                <Download className="w-4 h-4 text-[#C89B3C]" />
                <p className="text-xs font-bold">تقرير التكليفات والاستلام (CSV)</p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {ctx.taskSubmissions.length} تسليم
                </p>
              </button>
              <button
                type="button"
                onClick={handleExportCoursesCsv}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-right space-y-1 hover:border-[#C89B3C]"
              >
                <Download className="w-4 h-4 text-[#C89B3C]" />
                <p className="text-xs font-bold">تقرير المقررات والوحدات (CSV)</p>
                <p className="text-[11px] text-slate-500 tabular-nums">{ctx.courses.length} مقرر</p>
              </button>
            </div>
          </div>

          {/* Printable Executive Summary */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
              ملخص مؤشرات منظومة الدبلومة التربوية
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900">
                <p className="text-slate-500">المسارات</p>
                <p className="text-lg font-bold tabular-nums">{ctx.tracks.length}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900">
                <p className="text-slate-500">التخصصات</p>
                <p className="text-lg font-bold tabular-nums">
                  {ctx.departments.filter((d) => !d.isShared).length}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900">
                <p className="text-slate-500">المقررات (مشتركة + تخصصية)</p>
                <p className="text-lg font-bold tabular-nums">{ctx.courses.length}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900">
                <p className="text-slate-500">طلبات الالتحاق المعلقة</p>
                <p className="text-lg font-bold tabular-nums">
                  {
                    ctx.joinRequests.filter(
                      (r) => r.status === 'new' || r.status === 'under_review'
                    ).length
                  }
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Applicant Full Profile & Status Timeline Modal */}
      {detailReq && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setDetailReq(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-6 max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between px-6 py-4 bg-[#0A192F] text-white border-b border-[#C89B3C]/30 shrink-0">
              <div>
                <h3 className="text-base font-display font-bold">
                  بطاقة المتقدم للدبلوم التربوي: {detailReq.fullName}
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  {detailReq.trackName} · الحالة الحالية: {JOIN_STATUS_META[detailReq.status].label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailReq(null)}
                className="p-2 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                <div>
                  <span className="text-slate-500 block text-[11px]">الاسم الكامل</span>
                  <strong className="text-slate-900 dark:text-white">{detailReq.fullName}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">الهاتف والواتساب</span>
                  <strong className="font-mono text-emerald-700 dark:text-emerald-400" dir="ltr">
                    {detailReq.whatsappPhone || detailReq.phone}
                    {detailReq.whatsappPhone && detailReq.phone !== detailReq.whatsappPhone
                      ? ` / ${detailReq.phone}`
                      : ''}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">جهة الحصول على الدبلوم التربوي</span>
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {detailReq.diplomaGrantingCollege || 'كلية التربية — جامعة دمنهور (بنين وبنات)'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block text-[11px]">كلية وجامعة التخرج الأصلية</span>
                  <strong className="text-slate-900 dark:text-white">
                    {detailReq.facultyName || 'غير محددة'}
                    {detailReq.universityName ? ` — ${detailReq.universityName}` : ''}
                  </strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block text-[11px]">القسم الجامعي والمؤهل</span>
                  <strong className="text-slate-900 dark:text-white">
                    {detailReq.academicDepartment || 'غير محدد'}
                    {detailReq.academicQualification ? ` (${detailReq.academicQualification})` : ''}
                  </strong>
                </div>
                {(detailReq.applicantType === 'faculty_admin' || detailReq.specialtyBio) && (
                  <div className="sm:col-span-2 rounded-lg border border-[#C89B3C]/40 bg-amber-50/60 dark:bg-amber-950/20 p-3">
                    <span className="text-slate-500 block text-[11px]">الصفة الأكاديمية والتخصص الدقيق والمقررات</span>
                    <strong className="text-slate-900 dark:text-white">
                      {detailReq.academicTitle ? `${detailReq.academicTitle}` : 'دكتور / معيد / أدمن'}
                      {detailReq.specialtyBio ? ` — ${detailReq.specialtyBio}` : ''}
                    </strong>
                  </div>
                )}
              </div>

              {detailReq.selectedTeachingSubjects && detailReq.selectedTeachingSubjects.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                  <p className="font-bold text-slate-900 dark:text-white">المواد التربوية / التدريسية المختارة:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {detailReq.selectedTeachingSubjects.map((sub) => (
                      <span
                        key={sub}
                        className="px-2.5 py-1 rounded-lg bg-[#0A192F] text-[#D4AF37] font-bold text-[11px]"
                      >
                        {sub}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {detailReq.issuedInviteCode && (
                <div className="rounded-xl border border-[#C89B3C]/50 bg-amber-50/60 dark:bg-amber-950/20 p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      كود التفعيل الوحيد المربوط بالطلب
                    </p>
                    <p className="text-base font-mono font-bold text-[#0A192F] dark:text-[#D4AF37]" dir="ltr">
                      {detailReq.issuedInviteCode}
                    </p>
                    {detailReq.activationExpiresAt && (
                      <p className="text-[10px] text-slate-500">
                        صالح حتى: {detailReq.activationExpiresAt.slice(0, 10)}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleReissueRequestCode(detailReq)}
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 text-indigo-700 dark:text-indigo-300 px-3 py-1.5 font-bold"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>إلغاء القديم وإصدار جديد</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsAppDispatchModal({
                          fullName: detailReq.fullName,
                          role: 'member',
                          trackName: detailReq.trackName,
                          departmentName: detailReq.departmentName,
                          cohortName: detailReq.cohortName,
                          phone: detailReq.whatsappPhone || detailReq.phone,
                          code: detailReq.issuedInviteCode!,
                          relatedRequestId: detailReq.id,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-1.5 font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>فتح مركز الواتساب</span>
                    </button>
                  </div>
                </div>
              )}

              {detailReq.statusHistory && detailReq.statusHistory.length > 0 && (
                <div className="space-y-2">
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>سجل تغيّر حالة الطلب (Audit Timeline)</span>
                  </p>
                  <div className="space-y-1.5">
                    {detailReq.statusHistory.map((h, idx) => (
                      <div
                        key={`${h.changedAt}-${idx}`}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {JOIN_STATUS_META[h.status]?.label || h.status}
                          </span>
                          {h.changedByName ? <span className="text-slate-500"> · بواسطة {h.changedByName}</span> : null}
                          {h.note ? <p className="text-slate-600 dark:text-slate-300 mt-0.5">{h.note}</p> : null}
                        </div>
                        <span className="font-mono text-[10px] text-slate-500" dir="ltr">
                          {h.changedAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
              <div className="flex flex-wrap gap-2">
                {detailReq.status !== 'activated' && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void runJoinRequestTransition(detailReq, 'approved')}
                    className="rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-bold"
                  >
                    قبول وإصدار كود التفعيل
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDetailReq(null);
                    setReviewReq(detailReq);
                    setReviewTargetStatus('rejected');
                    setReviewAdminNotes(detailReq.adminNotes || '');
                  }}
                  className="rounded-xl border border-rose-300 text-rose-600 px-3.5 py-2 text-xs font-bold"
                >
                  رفض أو استكمال
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDetailReq(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Join Request Review Modal */}
      {reviewReq && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleTransitionJoinReq}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              تحديث طلب: {reviewReq.fullName}
            </h3>
            <select
              value={reviewTargetStatus}
              onChange={(e) =>
                setReviewTargetStatus(e.target.value as DiplomaJoinRequestStatus)
              }
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="approved">مقبول (إصدار كود وتفعيل)</option>
              <option value="code_issued">تم إصدار كود التفعيل فقط</option>
              <option value="under_review">قيد المراجعة</option>
              <option value="needs_info">يحتاج استكمال بيانات</option>
              <option value="rejected">مرفوض (سبب إجباري)</option>
            </select>
            <textarea
              rows={3}
              required={reviewTargetStatus === 'rejected' || reviewTargetStatus === 'needs_info'}
              value={reviewAdminNotes}
              onChange={(e) => setReviewAdminNotes(e.target.value)}
              placeholder={
                reviewTargetStatus === 'rejected'
                  ? 'اكتب سبب الرفض (مطلوب)...'
                  : 'ملاحظات الإدارة أو سبب طلب استكمال البيانات...'
              }
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewReq(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                تأكيد التحديث
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create RBAC Invite Modal */}
      {invModalOpen && canManageAdmins && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateRbacInvite}
            className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              إصدار كود ورابط دعوة وتعيين أدمن من داخل المنصة
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="اسم الشخص / عنوان المجموعة"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <input
                type="tel"
                dir="ltr"
                value={invPhone}
                onChange={(e) => setInvPhone(e.target.value)}
                placeholder="رقم الواتساب (اختياري) 01xxxxxxxxx"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
              <input
                type="email"
                dir="ltr"
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                placeholder="البريد المخصص (اختياري)"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <select
                value={invRole}
                onChange={(e) => setInvRole(e.target.value as DiplomaMemberRole)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="track_admin">مسؤول مسار</option>
                <option value="dept_admin">مسؤول تخصص</option>
                <option value="course_admin">مسؤول مقرر</option>
                <option value="member">طالب / عضو</option>
              </select>
              <select
                value={invCohortId}
                onChange={(e) => setInvCohortId(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">كل الدفعات</option>
                {ctx.cohorts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={invMode}
                onChange={(e) => setInvMode(e.target.value as 'single' | 'multi')}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="single">شخصي (استخدام واحد)</option>
                <option value="multi">رابط جماعي</option>
              </select>
            </div>

            {invRole !== 'member' && (
              <div className="space-y-3 rounded-xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-amber-950/15 p-3.5">
                <label className="block text-xs font-bold text-slate-900 dark:text-white">
                  مستوى صلاحيات هذا الأدمن:
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setInvAccessMode('scoped')}
                    className={`rounded-xl border p-3 text-right transition-colors ${
                      invAccessMode === 'scoped'
                        ? 'bg-[#0A192F] text-white border-[#C89B3C]'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <p className={`text-xs font-bold ${invAccessMode === 'scoped' ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                      أدمن مقيد أو مؤقت بصلاحيات محددة
                    </p>
                    <p className={`text-[10px] mt-0.5 ${invAccessMode === 'scoped' ? 'text-slate-300' : 'text-slate-500'}`}>
                      تختار له بنفسك الصلاحيات من كل أدواتك الـ 13 وتحدد مدة عمله
                    </p>
                  </button>
                  {ctx.isOwner ? (
                    <button
                      type="button"
                      onClick={() => {
                        setInvAccessMode('full_diploma_director');
                        setInvPerms(ALL_DIPLOMA_PERMS);
                      }}
                      className={`rounded-xl border p-3 text-right transition-colors ${
                        invAccessMode === 'full_diploma_director'
                          ? 'bg-[#0A192F] text-white border-[#C89B3C]'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <p className={`text-xs font-bold ${invAccessMode === 'full_diploma_director' ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                        أدمن صاحب كل الصلاحيات (مثل المالك داخل التربوي)
                      </p>
                      <p className={`text-[10px] mt-0.5 ${invAccessMode === 'full_diploma_director' ? 'text-slate-300' : 'text-slate-500'}`}>
                        يرى ويدير كل ما يخص الدبلومة التربوية مثل المالك تماماً — ومعزول تماماً عن السنتر
                      </p>
                    </button>
                  ) : (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-900/40 p-3 text-right opacity-75">
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        أدمن صاحب كل الصلاحيات
                      </p>
                      <p className="text-[10px] mt-0.5 text-slate-500">
                        تعيين مدير الدبلومة الكامل متاح للمالك الرئيسي فقط
                      </p>
                    </div>
                  )}
                </div>
                {invAccessMode === 'full_diploma_director' && ctx.isOwner && (
                  <p className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300/60 rounded-lg px-3 py-2">
                    ✓ عند فتح الرابط الخاص به: يظهر له كل محتوى وإدارة الدبلومة التربوية بالكامل (الـ 13 صلاحية) ولا يظهر له أي شيء من السنتر إطلاقاً.
                  </p>
                )}

                <div className="pt-2 border-t border-amber-200/70 dark:border-amber-900/40 space-y-2">
                  <label className="block text-[11px] font-bold text-slate-900 dark:text-white">
                    مدة صلاحية الأدمن (دائم أم أدمن مؤقت):
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={invExpiryPreset}
                      onChange={(e) => setInvExpiryPreset(e.target.value as AdminExpiryPreset)}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                    >
                      <option value="permanent">دائم (بدون تاريخ انتهاء)</option>
                      <option value="7d">أدمن مؤقت لمدة 7 أيام</option>
                      <option value="14d">أدمن مؤقت لمدة 14 يوماً</option>
                      <option value="30d">أدمن مؤقت لمدة 30 يوماً</option>
                      <option value="custom">تاريخ انتهاء مخصص</option>
                    </select>
                    {invExpiryPreset === 'custom' && (
                      <input
                        type="date"
                        dir="ltr"
                        required
                        min={new Date().toISOString().slice(0, 10)}
                        value={invCustomExpiryDate}
                        onChange={(e) => setInvCustomExpiryDate(e.target.value)}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {(invRole === 'member' || invAccessMode === 'scoped') && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold">نطاق المسارات والتخصصات:</label>
              <div className="flex flex-wrap gap-2">
                {ctx.tracks.map((t) => (
                  <label key={t.id} className="inline-flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={invTrackIds.includes(t.id)}
                      onChange={(e) =>
                        setInvTrackIds((prev) =>
                          e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id)
                        )
                      }
                    />
                    <span>{t.name}</span>
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {ctx.departments.filter((d) => !d.isShared).map((d) => (
                  <label key={d.id} className="inline-flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={invDeptIds.includes(d.id)}
                      onChange={(e) =>
                        setInvDeptIds((prev) =>
                          e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                        )
                      }
                    />
                    <span>{d.name}</span>
                  </label>
                ))}
              </div>
            </div>
            )}

            {invRole === 'course_admin' && invAccessMode === 'scoped' && (
              <div className="space-y-1">
                <label className="block text-xs font-semibold">المقررات المسؤول عنها:</label>
                <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                  {ctx.courses.map((c) => (
                    <label key={c.id} className="inline-flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={invCourseIds.includes(c.id)}
                        onChange={(e) =>
                          setInvCourseIds((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)
                          )
                        }
                      />
                      <span>{c.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {invRole !== 'member' && invAccessMode === 'scoped' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold">
                    الصلاحيات الإدارية الدقيقة (كل صلاحيات المالك الـ 13 متاحة للاختيار):
                  </label>
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setInvPerms(ALL_DIPLOMA_PERMS)}
                      className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      تحديد كل الصلاحيات (13)
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvPerms([])}
                      className="font-bold text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      إلغاء الكل
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {ALL_DIPLOMA_PERMS.map((perm) => (
                    <label key={perm} className="flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={invPerms.includes(perm)}
                        onChange={(e) =>
                          setInvPerms((prev) =>
                            e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm)
                          )
                        }
                      />
                      <span>{DIPLOMA_PERMISSION_LABELS[perm]}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInvModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                إصدار الدعوة وتجهيز الواتساب
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Ready-to-Send WhatsApp Dispatch Modal */}
      {whatsappDispatchModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setWhatsappDispatchModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-emerald-400/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-6 max-h-[92vh] flex flex-col"
          >
            <div className="flex items-center justify-between gap-3 px-6 py-4 bg-[#0A192F] text-white border-b border-emerald-500/30 shrink-0">
              <div className="flex items-center gap-2.5">
                <MessageCircle className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <h3 className="text-base font-display font-bold">
                    رسالة الواتساب — كود التسجيل والرابط المباشر (الدبلومة التربوية)
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {whatsappDispatchModal.fullName}
                    {whatsappDispatchModal.trackName ? ` · ${whatsappDispatchModal.trackName}` : ''}
                    {whatsappDispatchModal.departmentName ? ` · ${whatsappDispatchModal.departmentName}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappDispatchModal(null)}
                className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
                aria-label="إغلاق نافذة الواتساب"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="rounded-xl border border-emerald-300/70 bg-emerald-50/70 dark:bg-emerald-950/20 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                  رقم الإرسال المسجل (واتساب الأستاذ):{' '}
                  <span className="font-mono" dir="ltr">{whatsappDispatchModal.senderPhone}</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    waApiStatus.configured
                      ? 'bg-emerald-600 text-white'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                  }`}
                >
                  {waApiStatus.configured
                    ? '✓ WhatsApp Cloud API متصل للإرسال المباشر'
                    : 'وضع رابط wa.me المباشر (مفاتيح Cloud API غير مضافة بعد)'}
                </span>
              </div>

              {/* WhatsApp Phone + Code + Direct Link Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    رقم واتساب استقبال الطالب (حقيقي ومؤكد)
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={whatsappDispatchModal.phone}
                    onChange={(e) => {
                      const nextPhone = e.target.value;
                      setWhatsappDispatchModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              phone: nextPhone,
                              message: buildDiplomaInviteWhatsAppMessage({
                                fullName: prev.fullName,
                                role: prev.role,
                                adminAccessMode: prev.adminAccessMode,
                                trackName: prev.trackName,
                                departmentName: prev.departmentName,
                                cohortName: prev.cohortName,
                                phone: nextPhone,
                                senderPhone: prev.senderPhone,
                                code: prev.code,
                                directLink: prev.directLink,
                                platformUrl: getShareableAppOrigin(),
                              }),
                            }
                          : null
                      );
                    }}
                    placeholder="01xxxxxxxxx"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm font-mono font-bold"
                  />
                  {isRealWhatsAppPhone(whatsappDispatchModal.phone) ? (
                    <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400" dir="ltr">
                      ✓ جاهز للإرسال: wa.me/{normalizeEgyptPhoneForWhatsApp(whatsappDispatchModal.phone)}
                    </p>
                  ) : (
                    <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                      {formatWhatsAppPhoneValidationError(whatsappDispatchModal.phone) ||
                        'أدخل رقم واتساب حقيقي من 10-15 رقماً لتفعيل الإرسال.'}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/60 dark:bg-amber-950/20 p-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      كود التسجيل الخاص بالطالب
                    </p>
                    <p className="text-lg font-mono font-bold text-[#0A192F] dark:text-[#D4AF37]" dir="ltr">
                      {whatsappDispatchModal.code}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextSafely(whatsappDispatchModal.code);
                      ctx.notify(ok ? 'success' : 'info', ok ? 'تم نسخ كود التسجيل.' : whatsappDispatchModal.code);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#0A192F] text-white px-3 py-2 text-[11px] font-bold shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>نسخ الكود</span>
                  </button>
                </div>
              </div>

              {/* Template Quick Switcher */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">قوالب سريعة:</span>
                {templatesDraft.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      setWhatsappDispatchModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              message: `${tpl.body}\n\nالاسم: ${prev.fullName}\nكود التفعيل: ${prev.code}\nالرابط المباشر: ${prev.directLink}`,
                            }
                          : null
                      )
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[10px] font-bold hover:border-[#C89B3C]"
                  >
                    {tpl.title}
                  </button>
                ))}
              </div>

              {/* Direct Login Link */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    رابط التسجيل والدخول المباشر (بضغطة واحدة)
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyTextSafely(whatsappDispatchModal.directLink);
                      ctx.notify(
                        ok ? 'success' : 'info',
                        ok ? 'تم نسخ رابط الدخول المباشر.' : whatsappDispatchModal.directLink
                      );
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>نسخ الرابط</span>
                  </button>
                </div>
                <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all" dir="ltr">
                  {whatsappDispatchModal.directLink}
                </p>
              </div>

              {/* Editable Full Message Preview */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    نص رسالة الواتساب الكاملة (يشمل الكود + الرابط + شرح طريقتي التسجيل والدخول):
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setWhatsappDispatchModal((prev) =>
                        prev
                          ? {
                              ...prev,
                              message: buildDiplomaInviteWhatsAppMessage({
                                fullName: prev.fullName,
                                role: prev.role,
                                adminAccessMode: prev.adminAccessMode,
                                trackName: prev.trackName,
                                departmentName: prev.departmentName,
                                cohortName: prev.cohortName,
                                phone: prev.phone,
                                senderPhone: prev.senderPhone,
                                code: prev.code,
                                directLink: prev.directLink,
                                platformUrl: getShareableAppOrigin(),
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
                  rows={8}
                  value={whatsappDispatchModal.message}
                  onChange={(e) =>
                    setWhatsappDispatchModal((prev) =>
                      prev ? { ...prev, message: e.target.value } : null
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {waLogs.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                    آخر سجلات الإرسال ({waLogs.length}):
                  </p>
                  <div className="space-y-1 max-h-28 overflow-y-auto text-[10px]">
                    {waLogs.slice(0, 5).map((l) => (
                      <div key={l.id} className="flex items-center justify-between gap-2 text-slate-500">
                        <span>
                          {l.recipientName || l.recipientPhone} —{' '}
                          <strong>
                            {l.status === 'sent'
                              ? 'تم الإرسال عبر Cloud API'
                              : l.status === 'opened_link'
                              ? 'فُتح رابط wa.me'
                              : 'فشل'}
                          </strong>
                        </span>
                        <span className="font-mono" dir="ltr">{l.createdAt.slice(11, 16)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                {isRealWhatsAppPhone(whatsappDispatchModal.phone) ? (
                  <>
                    {waApiStatus.configured && (
                      <button
                        type="button"
                        disabled={waSendingApi}
                        onClick={async () => {
                          setWaSendingApi(true);
                          try {
                            const res = await dispatchWhatsappMessage({
                              toPhone: whatsappDispatchModal.phone,
                              recipientName: whatsappDispatchModal.fullName,
                              relatedRequestId: whatsappDispatchModal.relatedRequestId,
                              text: whatsappDispatchModal.message,
                              mode: 'auto',
                            });
                            setWaLogs((prev) => [res.log, ...prev]);
                            if (res.ok) {
                              ctx.notify('success', `تم إرسال الرسالة آلياً عبر WhatsApp Cloud API إلى ${whatsappDispatchModal.fullName}.`);
                            } else {
                              ctx.notify('info', res.message || 'تعذر الإرسال الآلي — استخدم زر فتح محادثة wa.me.');
                            }
                          } finally {
                            setWaSendingApi(false);
                          }
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 text-xs font-bold shadow-sm disabled:opacity-60"
                      >
                        <Send className="w-4 h-4 text-[#D4AF37]" />
                        <span>{waSendingApi ? 'جاري الإرسال...' : 'إرسال آلي (Cloud API)'}</span>
                      </button>
                    )}
                    <a
                      href={buildWhatsAppUrl(
                        whatsappDispatchModal.phone,
                        whatsappDispatchModal.message
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        void dispatchWhatsappMessage({
                          toPhone: whatsappDispatchModal.phone,
                          recipientName: whatsappDispatchModal.fullName,
                          relatedRequestId: whatsappDispatchModal.relatedRequestId,
                          text: whatsappDispatchModal.message,
                          mode: 'opened_link',
                        }).then((r) => setWaLogs((prev) => [r.log, ...prev]));
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-xs font-bold shadow-sm"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>فتح محادثة واتساب (wa.me)</span>
                    </a>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 px-4 py-2.5 text-xs font-bold">
                    <MessageCircle className="w-4 h-4" />
                    <span>أدخل رقم واتساب حقيقي أعلاه لتفعيل الإرسال</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafely(whatsappDispatchModal.message);
                    ctx.notify(
                      ok ? 'success' : 'info',
                      ok ? 'تم نسخ نص رسالة الواتساب بالكامل.' : 'تعذر النسخ التلقائي.'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3.5 py-2.5 text-xs font-bold"
                >
                  <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>نسخ نص الرسالة</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setWhatsappDispatchModal(null)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-bold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner-Only Delete Diploma Member Confirmation Modal */}
      {ctx.isOwner && deleteMemberTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          onClick={() => !deletingMember && setDeleteMemberTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-[#0D1B30] p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-display font-bold text-rose-700 dark:text-rose-400">
              تأكيد حذف عضو / طالب الدبلومة التربوية
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هل أنت متأكد من حذف <strong>{deleteMemberTarget.displayName}</strong> نهائياً من أعضاء الدبلومة التربوية؟
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingMember}
                onClick={() => setDeleteMemberTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deletingMember}
                onClick={async () => {
                  setDeletingMember(true);
                  try {
                    await removeDiplomaMemberById(deleteMemberTarget.uid);
                    ctx.onPatchLocalState({
                      diplomaMembers: ctx.members.filter((x) => x.uid !== deleteMemberTarget.uid),
                    });
                    void logDiplomaActivity({
                      departmentId: deleteMemberTarget.departmentId,
                      departmentName: deleteMemberTarget.departmentName,
                      actorUid: ctx.currentUserUid,
                      actorName: ctx.currentUserName,
                      actorRole: ctx.memberRole,
                      action: 'حذف عضو من الدبلومة',
                      targetType: 'member',
                      targetId: deleteMemberTarget.uid,
                      targetTitle: deleteMemberTarget.displayName,
                    });
                    ctx.notify('success', `تم حذف ${deleteMemberTarget.displayName} من الدبلومة بنجاح.`);
                    setDeleteMemberTarget(null);
                  } catch (err) {
                    ctx.notify('error', formatUserError(err, 'تعذر حذف العضو من الدبلومة.'));
                  } finally {
                    setDeletingMember(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60"
              >
                {deletingMember ? 'جاري الحذف...' : 'حذف نهائي'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member Profile, Track Change & Internal Admin Assignment Modal */}
      {canManageAdmins && trackMemberTarget && (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => !tmSaving && setTrackMemberTarget(null)}
        >
          <div className="flex min-h-full items-start justify-center py-4 sm:py-8">
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-6 py-4 bg-[#0A192F] text-white border-b border-[#C89B3C]/30">
                <div>
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                    <span>صفحة العضو — تعيين رتبة الأدمن وتغيير المسار</span>
                  </h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {trackMemberTarget.displayName} — ترقية أو تعديل صلاحيات الأدمن ومدته (مؤقت أم دائم) في حسابه نفسه
                  </p>
                </div>
                <button
                  type="button"
                  disabled={tmSaving}
                  onClick={() => setTrackMemberTarget(null)}
                  className="p-2 rounded-lg hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
                {/* Member Identity Card */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-500">الاسم:</span>{' '}
                    <strong className="text-slate-900 dark:text-white">{trackMemberTarget.displayName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">البريد:</span>{' '}
                    <strong className="font-mono" dir="ltr">{trackMemberTarget.email || 'غير مسجل'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">الواتساب:</span>{' '}
                    <strong className="font-mono" dir="ltr">{resolvePhoneForMember(trackMemberTarget) || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">الجامعة / الكلية:</span>{' '}
                    <strong>
                      {trackMemberTarget.universityName || 'غير محددة'}
                      {trackMemberTarget.facultyName ? ` (${trackMemberTarget.facultyName})` : ''}
                    </strong>
                  </div>
                </div>

                {/* Explicit Role Selector Cards */}
                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-white">
                    رتبة العضو في الدبلومة والكليات
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'member', label: 'طالب عادي', hint: 'مشاهدة وامتحانات فقط' },
                        { id: 'course_admin', label: 'أدمن مقرر', hint: 'يدير مقررات محددة' },
                        { id: 'dept_admin', label: 'أدمن تخصص', hint: 'يدير الشعبة أو القسم' },
                        { id: 'track_admin', label: 'أدمن مسار', hint: 'يدير المسار بالكامل' },
                      ] as Array<{ id: DiplomaMemberRole; label: string; hint: string }>
                    ).map((opt) => {
                      const selected = tmRole === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setTmRole(opt.id);
                            if (opt.id === 'member') setTmAccessMode('scoped');
                          }}
                          className={`rounded-xl border p-2.5 text-right transition-colors ${
                            selected
                              ? 'bg-[#0A192F] text-white border-[#C89B3C] shadow-sm'
                              : 'border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]/60'
                          }`}
                        >
                          <p className={`font-bold text-xs ${selected ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                            {opt.label}
                          </p>
                          <p className={`text-[10px] mt-0.5 ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                            {opt.hint}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {tmRole !== 'member' && (
                  <div className="space-y-3 rounded-xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-amber-950/15 p-3.5">
                    <label className="block font-bold text-slate-900 dark:text-white">
                      مستوى صلاحية الأدمن داخل الدبلومة التربوية:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setTmAccessMode('scoped')}
                        className={`rounded-xl border p-3 text-right transition-colors ${
                          tmAccessMode === 'scoped'
                            ? 'bg-[#0A192F] text-white border-[#C89B3C]'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <p className={`font-bold text-xs ${tmAccessMode === 'scoped' ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                          أدمن مؤقت أو مقيّد بصلاحيات محددة
                        </p>
                        <p className={`text-[10px] mt-0.5 ${tmAccessMode === 'scoped' ? 'text-slate-300' : 'text-slate-500'}`}>
                          يرى ويدير فقط المسارات والشعب والصلاحيات التي تختارها له بالأسفل من كل صلاحيات المالك الـ 13
                        </p>
                      </button>
                      {ctx.isOwner ? (
                        <button
                          type="button"
                          onClick={() => {
                            setTmAccessMode('full_diploma_director');
                            setTmPerms(ALL_DIPLOMA_PERMS);
                          }}
                          className={`rounded-xl border p-3 text-right transition-colors ${
                            tmAccessMode === 'full_diploma_director'
                              ? 'bg-[#0A192F] text-white border-[#C89B3C]'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <p className={`font-bold text-xs ${tmAccessMode === 'full_diploma_director' ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'}`}>
                            أدمن صاحب كل الصلاحيات (مثل المالك داخل التربوي)
                          </p>
                          <p className={`text-[10px] mt-0.5 ${tmAccessMode === 'full_diploma_director' ? 'text-slate-300' : 'text-slate-500'}`}>
                            كل ما يظهر لك في التربوي يظهر له ويعمل كل شيء (أقسام، مسارات، طلبات، تعيين أدمن) — بدون السنتر
                          </p>
                        </button>
                      ) : (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-900/40 p-3 text-right opacity-75">
                          <p className="font-bold text-xs text-slate-600 dark:text-slate-300">
                            أدمن صاحب كل الصلاحيات
                          </p>
                          <p className="text-[10px] mt-0.5 text-slate-500">
                            تعيين مدير الدبلومة الكامل متاح للمالك الرئيسي فقط
                          </p>
                        </div>
                      )}
                    </div>
                    {tmAccessMode === 'full_diploma_director' && ctx.isOwner && (
                      <div className="rounded-lg border border-emerald-300/70 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        ✓ تم تفعيل وضع الأدمن صاحب كل الصلاحيات: كافة الصلاحيات الـ 13 مفتوحة له داخل الدبلومة التربوية فقط، ومعزول تماماً عن السنتر والطلاب الخارجيين.
                      </div>
                    )}

                    <div className="pt-2 border-t border-amber-200/70 dark:border-amber-900/40 space-y-2">
                      <label className="block text-[11px] font-bold text-slate-900 dark:text-white">
                        مدة صلاحية الأدمن (دائم أم أدمن مؤقت):
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={tmExpiryPreset}
                          onChange={(e) => setTmExpiryPreset(e.target.value as AdminExpiryPreset)}
                          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
                        >
                          <option value="permanent">دائم (بدون تاريخ انتهاء)</option>
                          <option value="7d">أدمن مؤقت لمدة 7 أيام</option>
                          <option value="14d">أدمن مؤقت لمدة 14 يوماً</option>
                          <option value="30d">أدمن مؤقت لمدة 30 يوماً</option>
                          <option value="custom">تاريخ انتهاء مخصص</option>
                        </select>
                        {tmExpiryPreset === 'custom' && (
                          <input
                            type="date"
                            dir="ltr"
                            required
                            min={new Date().toISOString().slice(0, 10)}
                            value={tmCustomExpiryDate}
                            onChange={(e) => setTmCustomExpiryDate(e.target.value)}
                            className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold mb-1">المسار / الدبلومة الأساسية</label>
                    <select
                      value={tmTrackId}
                      onChange={(e) => {
                        const nextTrack = e.target.value;
                        setTmTrackId(nextTrack);
                        const firstDept = ctx.departments.find((d) => d.trackId === nextTrack);
                        if (firstDept) setTmDeptId(firstDept.id);
                        if (nextTrack && !tmAssignedTrackIds.includes(nextTrack)) {
                          setTmAssignedTrackIds([nextTrack]);
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    >
                      <option value="">كل المسارات</option>
                      {ctx.tracks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold mb-1">الشعبة / التخصص الأساسي</label>
                    <select
                      value={tmDeptId}
                      onChange={(e) => {
                        const nextDept = e.target.value;
                        setTmDeptId(nextDept);
                        if (nextDept && !tmAssignedDeptIds.includes(nextDept)) {
                          setTmAssignedDeptIds((prev) => Array.from(new Set([...prev, nextDept])));
                        }
                      }}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    >
                      <option value="">بدون شعبة محددة</option>
                      {ctx.departments
                        .filter((d) => !tmTrackId || d.trackId === tmTrackId)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {ctx.cohorts.length > 0 && (
                  <div>
                    <label className="block font-bold mb-1">الدفعة / الفوج</label>
                    <select
                      value={tmCohortId}
                      onChange={(e) => setTmCohortId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    >
                      <option value="">بدون دفعة محددة</option>
                      {ctx.cohorts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {tmRole !== 'member' && tmAccessMode === 'scoped' && (
                  <div className="space-y-3 rounded-xl border border-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/15 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">
                        كل صلاحياتك الإدارية في التربوي (13 صلاحية — اختر ما تشاء للأدمن)
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setTmPerms(ALL_DIPLOMA_PERMS)}
                          className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          تحديد الكل (13)
                        </button>
                        <button
                          type="button"
                          onClick={() => setTmPerms(['sources', 'exams', 'tasks', 'notices'])}
                          className="font-bold text-slate-600 dark:text-slate-300 hover:underline"
                        >
                          الأساسية فقط
                        </button>
                        <button
                          type="button"
                          onClick={() => setTmPerms([])}
                          className="font-bold text-rose-600 dark:text-rose-400 hover:underline"
                        >
                          إلغاء الكل
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {ALL_DIPLOMA_PERMS.map((perm) => {
                        const checked = tmPerms.includes(perm);
                        return (
                          <label
                            key={perm}
                            className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer text-[11px] font-semibold ${
                              checked
                                ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setTmPerms((prev) =>
                                  checked ? prev.filter((p) => p !== perm) : [...prev, perm]
                                )
                              }
                            />
                            <span>{DIPLOMA_PERMISSION_LABELS[perm]}</span>
                          </label>
                        );
                      })}
                    </div>

                    {ctx.departments.length > 0 && (
                      <div className="pt-2 border-t border-amber-200/70 dark:border-amber-900/40 space-y-1.5">
                        <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          التخصصات/الشعب المسموح لهذا الأدمن رؤيتها وإدارتها:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {ctx.departments
                            .filter((d) => !tmTrackId || d.trackId === tmTrackId)
                            .map((d) => {
                              const active = tmAssignedDeptIds.includes(d.id) || d.id === tmDeptId;
                              return (
                                <button
                                  key={d.id}
                                  type="button"
                                  onClick={() =>
                                    setTmAssignedDeptIds((prev) =>
                                      prev.includes(d.id)
                                        ? prev.filter((id) => id !== d.id)
                                        : [...prev, d.id]
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                                    active
                                      ? 'bg-emerald-700 text-white border-emerald-700'
                                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {d.name}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {tmRole === 'course_admin' && ctx.courses.length > 0 && (
                      <div className="pt-2 border-t border-amber-200/70 dark:border-amber-900/40 space-y-1.5">
                        <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          المقررات المحددة لإدارة أدمن المقرر:
                        </span>
                        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                          {ctx.courses
                            .filter((c) => !c.archived)
                            .map((c) => {
                              const active = tmAssignedCourseIds.includes(c.id);
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() =>
                                    setTmAssignedCourseIds((prev) =>
                                      prev.includes(c.id)
                                        ? prev.filter((id) => id !== c.id)
                                        : [...prev, c.id]
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${
                                    active
                                      ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  {c.name}
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                <button
                  type="button"
                  disabled={tmSaving}
                  onClick={() => setTrackMemberTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={tmSaving}
                  onClick={async () => {
                    if (!trackMemberTarget) return;
                    setTmSaving(true);
                    try {
                      const trackObj = ctx.tracks.find((t) => t.id === tmTrackId);
                      const deptObj = ctx.departments.find((d) => d.id === tmDeptId);
                      const cohortObj = ctx.cohorts.find((c) => c.id === tmCohortId);
                      const effectiveAccessMode: DiplomaAdminAccessMode =
                        tmRole === 'member' || !ctx.isOwner ? 'scoped' : tmAccessMode;
                      const isFullDirSave =
                        ctx.isOwner &&
                        tmRole !== 'member' &&
                        effectiveAccessMode === 'full_diploma_director';
                      const finalTrackIds = isFullDirSave
                        ? []
                        : trackObj?.id
                        ? Array.from(new Set([...tmAssignedTrackIds, trackObj.id]))
                        : tmAssignedTrackIds;
                      const finalDeptIds = isFullDirSave
                        ? []
                        : deptObj?.id
                        ? Array.from(new Set([...tmAssignedDeptIds, deptObj.id]))
                        : tmAssignedDeptIds;
                      const computedExpiresAt =
                        tmRole === 'member'
                          ? null
                          : computeAdminExpiryIso(tmExpiryPreset, tmCustomExpiryDate);
                      const updated = await updateDiplomaMemberTrackAndRoleAsOwner({
                        member: trackMemberTarget,
                        trackId: trackObj?.id,
                        trackName: trackObj?.name,
                        departmentId: deptObj?.id,
                        departmentName: deptObj?.name,
                        cohortId: cohortObj?.id,
                        cohortName: cohortObj?.name,
                        assignedTrackIds: tmRole === 'member' ? undefined : finalTrackIds,
                        assignedDepartmentIds: tmRole === 'member' ? undefined : finalDeptIds,
                        assignedCourseIds:
                          tmRole === 'course_admin' && !isFullDirSave
                            ? tmAssignedCourseIds
                            : undefined,
                        adminPermissions:
                          tmRole === 'member'
                            ? undefined
                            : isFullDirSave
                            ? ALL_DIPLOMA_PERMS
                            : tmPerms,
                        role: tmRole,
                        adminAccessMode: effectiveAccessMode,
                        adminExpiresAt: computedExpiresAt,
                      });
                      ctx.onPatchLocalState({
                        diplomaMembers: ctx.members.map((x) =>
                          x.uid === updated.uid ? updated : x
                        ),
                      });
                      void logDiplomaActivity({
                        departmentId: updated.departmentId,
                        departmentName: updated.departmentName,
                        actorUid: ctx.currentUserUid,
                        actorName: ctx.currentUserName,
                        actorRole: ctx.memberRole,
                        action:
                          tmRole === 'member'
                            ? 'تغيير مسار وشعبة طالب دبلومة'
                            : isFullDirSave
                            ? 'تعيين مدير دبلوم كامل الصلاحيات (داخل التربوي فقط)'
                            : computedExpiresAt
                            ? `تعيين أدمن مؤقت حتى ${computedExpiresAt.slice(0, 10)}`
                            : 'تعيين وتحديث رتبة أدمن من صفحته',
                        targetType: 'member',
                        targetId: updated.uid,
                        targetTitle: updated.displayName,
                        afterSummary: `${tmRole} · ${effectiveAccessMode} · ${updated.trackName || ''} · ${updated.departmentName || ''}${computedExpiresAt ? ` · حتى ${computedExpiresAt.slice(0, 10)}` : ''}`,
                      });
                      void sendScopedDiplomaNotification({
                        recipientUid: updated.uid,
                        departmentId: updated.departmentId,
                        kind: 'general',
                        title:
                          tmRole === 'member'
                            ? 'تم تحديث بيانات مسارك الأكاديمي'
                            : isFullDirSave
                            ? 'تم تعيينك كمدير دبلوم كامل الصلاحيات (داخل الدبلومة التربوية)'
                            : `تم تعيينك برتبة ${
                                tmRole === 'track_admin'
                                  ? 'أدمن مسار'
                                  : tmRole === 'dept_admin'
                                  ? 'أدمن تخصص'
                                  : 'أدمن مقرر'
                              }${computedExpiresAt ? ' (مؤقت)' : ''}`,
                        body:
                          tmRole === 'member'
                            ? `المسار: ${updated.trackName || 'عام'} · الشعبة: ${updated.departmentName || 'عام'}`
                            : isFullDirSave
                            ? `أصبحت تمتلك كافة صلاحيات الإدارة الـ 13 داخل الدبلومة التربوية بالكامل${computedExpiresAt ? ` (مؤقت حتى ${computedExpiresAt.slice(0, 10)})` : ''}.`
                            : `تم تفعيل صلاحياتك الإدارية (${updated.adminPermissions?.length || 0} صلاحيات) داخل ${updated.departmentName || updated.trackName || 'الدبلومة'}${computedExpiresAt ? ` حتى ${computedExpiresAt.slice(0, 10)}` : ''}.`,
                        linkTab: 'home',
                        linkEntityId: updated.uid,
                      })
                        .then((n) =>
                          ctx.onPatchLocalState({
                            diplomaNotifications: [n, ...ctx.notifications],
                          })
                        )
                        .catch(() => {});
                      ctx.notify(
                        'success',
                        tmRole === 'member'
                          ? `تم تحديث مسار ${updated.displayName} بنجاح.`
                          : isFullDirSave
                          ? `تم تعيين ${updated.displayName} كأدمن صاحب كل الصلاحيات (داخل الدبلومة التربوية فقط) بنجاح!`
                          : `تم تعيين ${updated.displayName} كأدمن${computedExpiresAt ? ` مؤقت حتى ${computedExpiresAt.slice(0, 10)}` : ''} بنجاح.`
                      );
                      setTrackMemberTarget(null);
                    } catch (err) {
                      ctx.notify('error', formatUserError(err, 'تعذر حفظ رتبة أو مسار العضو.'));
                    } finally {
                      setTmSaving(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0A192F] hover:bg-[#102A43] text-white text-xs font-bold disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>
                    {tmSaving
                      ? 'جاري الحفظ...'
                      : tmRole === 'member'
                      ? 'حفظ المسار والبيانات'
                      : 'تأكيد التعيين كأدمن وحفظ الصلاحيات'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
