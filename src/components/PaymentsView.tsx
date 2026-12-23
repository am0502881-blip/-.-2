import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  MessageCircle,
  Package,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  Smartphone,
  Tag,
  Trash2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { QrCodeSvg } from './QrCodeSvg';
import { getShareableAppOrigin } from '../lib/clipboard';
import {
  ALL_GRADES,
  SUBJECTS,
  type BookletDistribution,
  type BookletInventoryItem,
  type Group,
  type Payment,
  type PaymentStatus,
  type PaymentTransferRequest,
  type PlatformExpense,
  type PlatformSettings,
  type PromoCoupon,
  type Student,
  type SubscriptionPackage,
} from '../types';
import {
  approvePaymentTransferRequest,
  deleteBookletItem,
  deleteExpenseById,
  deletePaymentById,
  makeId,
  rejectPaymentTransferRequest,
  saveBookletDistribution,
  saveBookletItem,
  saveExpense,
  savePayment,
  savePlatformSettings,
} from '../services/platformService';
import {
  buildPaymentReminderWhatsAppMessage,
  buildTransferReceiptConfirmationWhatsAppMessage,
  buildWhatsAppUrl,
} from '../lib/whatsapp';
import { formatUserError } from '../lib/clipboard';
import { ConfirmModal } from './TeacherBrand';
import { SubscriptionRenewalReminderModal } from './SubscriptionRenewalReminderModal';

interface PaymentsViewProps {
  students: Student[];
  payments: Payment[];
  expenses?: PlatformExpense[];
  booklets?: BookletInventoryItem[];
  bookletDistributions?: BookletDistribution[];
  groups?: Group[];
  paymentTransferRequests?: PaymentTransferRequest[];
  settings?: PlatformSettings;
  currentUserUid?: string;
  currentUserName?: string;
  readOnlyDemo?: boolean;
  initialOpenModal?: boolean;
  subAction?: string;
  subActionNonce?: number;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const EXPENSE_CATEGORIES: PlatformExpense['category'][] = [
  'إيجار وقاعات',
  'طباعة ومذكرات',
  'رواتب مساعدين',
  'أدوات وتقنية',
  'أخرى',
];

export const PaymentsView: React.FC<PaymentsViewProps> = ({
  students,
  payments,
  expenses = [],
  booklets = [],
  bookletDistributions = [],
  groups = [],
  paymentTransferRequests = [],
  settings,
  currentUserUid = 'teacher',
  currentUserName = 'الأستاذ أحمد أبو',
  readOnlyDemo = false,
  initialOpenModal = false,
  subAction,
  subActionNonce,
  onRefresh,
  notify,
}) => {
  const [subTab, setSubTab] = useState<'payments' | 'transfers' | 'defaulters' | 'expenses' | 'booklets'>('payments');
  const [previewReceiptImg, setPreviewReceiptImg] = useState<PaymentTransferRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PaymentTransferRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('لم يظهر التحويل في المحفظة حتى الآن — يرجى التأكد وإعادة الإرسال.');
  const [processingTransferId, setProcessingTransferId] = useState<string | null>(null);
  const [bkTitle, setBkTitle] = useState('');
  const [bkGrade, setBkGrade] = useState<string>('الصف الأول الإعدادي');
  const [bkSubject, setBkSubject] = useState<string>(SUBJECTS[0]);
  const [bkPrice, setBkPrice] = useState(40);
  const [bkStock, setBkStock] = useState(50);
  const [selectedBookletId, setSelectedBookletId] = useState('');
  const [bkGroupFilter, setBkGroupFilter] = useState('');
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [defaulterMonth, setDefaulterMonth] = useState(new Date().toISOString().slice(0, 7));
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(initialOpenModal);
  const [editingPayment, setEditingPayment] = useState<Payment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null);
  const [statementStudent, setStatementStudent] = useState<Student | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [receiptBookletDist, setReceiptBookletDist] = useState<BookletDistribution | null>(null);
  const [renewalModalOpen, setRenewalModalOpen] = useState(false);
  const [downloadingReceipt, setDownloadingReceipt] = useState(false);
  const receiptCanvasRef = React.useRef<HTMLDivElement | null>(null);

  const [studentId, setStudentId] = useState('');
  const [monthKey, setMonthKey] = useState(new Date().toISOString().slice(0, 7));
  const [requiredAmount, setRequiredAmount] = useState<number>(250);
  const [paidAmount, setPaidAmount] = useState<number>(250);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [method, setMethod] = useState('نقدي');
  const [notes, setNotes] = useState('');

  // Expense form state
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<PlatformExpense['category']>('طباعة ومذكرات');
  const [expAmount, setExpAmount] = useState<number>(0);
  const [expDate, setExpDate] = useState(new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<PlatformExpense | null>(null);

  // Promo Coupons Manager State
  const [couponPanelOpen, setCouponPanelOpen] = useState(false);
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponDiscount, setNewCouponDiscount] = useState<number>(20);
  const [newCouponTitle, setNewCouponTitle] = useState('');
  const [savingCoupon, setSavingCoupon] = useState(false);

  // Subscription Packages Manager State
  const [packagePanelOpen, setPackagePanelOpen] = useState(false);
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgMonths, setPkgMonths] = useState<number>(3);
  const [pkgPrice, setPkgPrice] = useState<number>(650);
  const [pkgOriginalPrice, setPkgOriginalPrice] = useState<number>(750);
  const [pkgGrade, setPkgGrade] = useState('');
  const [pkgFeatures, setPkgFeatures] = useState('');
  const [savingPkg, setSavingPkg] = useState(false);

  const openNewPayment = (prefillStudent?: Student, prefillMonth?: string) => {
    setEditingPayment(null);
    const firstStu = prefillStudent || students.find((s) => !s.isArchived);
    setStudentId(firstStu?.id || '');
    const fee = firstStu?.monthlyFee || 250;
    setRequiredAmount(fee);
    setPaidAmount(fee);
    setMonthKey(prefillMonth || new Date().toISOString().slice(0, 7));
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setMethod('نقدي');
    setNotes('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'payments') {
      setSubTab('payments');
    } else if (subAction === 'transfers') {
      setSubTab('transfers');
    } else if (subAction === 'defaulters') {
      setSubTab('defaulters');
    } else if (subAction === 'expenses') {
      setSubTab('expenses');
    } else if (subAction === 'booklets') {
      setSubTab('booklets');
    } else if (subAction === 'add') {
      setSubTab('payments');
      openNewPayment();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subAction, subActionNonce]);

  const openEditPayment = (p: Payment) => {
    setEditingPayment(p);
    setStudentId(p.studentId);
    setMonthKey(p.monthKey);
    setRequiredAmount(p.requiredAmount);
    setPaidAmount(p.paidAmount);
    setPaymentDate(p.paymentDate);
    setMethod(p.method);
    setNotes(p.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === studentId);
    if (!stu) {
      notify('error', 'يرجى اختيار الطالب.');
      return;
    }
    const reqAmt = Math.max(0, Number(requiredAmount) || 0);
    const paidAmt = Math.max(0, Number(paidAmount) || 0);
    const remAmt = Math.max(0, reqAmt - paidAmt);
    const status: PaymentStatus =
      paidAmt === 0 ? 'unpaid' : remAmt === 0 ? 'paid' : 'partial';

    try {
      await savePayment({
        id: editingPayment ? editingPayment.id : makeId('pay'),
        studentId: stu.id,
        studentName: stu.fullName,
        monthKey,
        requiredAmount: reqAmt,
        paidAmount: paidAmt,
        remainingAmount: remAmt,
        status,
        paymentDate,
        method,
        notes: notes.trim(),
        createdAt: editingPayment?.createdAt || new Date().toISOString(),
      });

      notify('success', 'تم تسجيل الدفعة المالية وتحديث كشف حساب الطالب.');
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ الدفعة المالية.'));
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || Number(expAmount) <= 0) {
      notify('error', 'يرجى إدخال بيان المصروف والمبلغ بشكل صحيح.');
      return;
    }
    try {
      await saveExpense({
        id: makeId('exp'),
        title: expTitle.trim(),
        category: expCategory,
        amount: Number(expAmount),
        date: expDate,
        monthKey: expDate.slice(0, 7),
        notes: expNotes.trim(),
        createdAt: new Date().toISOString(),
      });
      notify('success', 'تم تسجيل المصروف وتحديث صافي الربح.');
      setExpTitle('');
      setExpAmount(0);
      setExpNotes('');
      setExpModalOpen(false);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ المصروف.'));
    }
  };

  const escapeCsvCell = (val: unknown): string => {
    const str = String(val ?? '').replace(/\r?\n/g, ' ');
    return `"${str.replace(/"/g, '""')}"`;
  };

  const downloadCsvUtf8Bom = (filename: string, headers: string[], rows: unknown[][]) => {
    const csvBody = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');
    const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const promoCoupons: PromoCoupon[] = settings?.promoCoupons || [];

  const handleAddPromoCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) {
      notify('error', 'إعدادات المنصة غير متاحة حالياً.');
      return;
    }
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
      return;
    }
    const cleanCode = newCouponCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const pct = Math.min(100, Math.max(1, Math.round(Number(newCouponDiscount) || 0)));
    if (!cleanCode || cleanCode.length < 3) {
      notify('error', 'أدخل كود خصم من 3 أحرف/أرقام إنجليزية على الأقل.');
      return;
    }
    if (promoCoupons.some((c) => c.code.toUpperCase() === cleanCode)) {
      notify('error', 'هذا الكود موجود بالفعل.');
      return;
    }
    setSavingCoupon(true);
    try {
      const nextCoupon: PromoCoupon = {
        id: makeId('cpn'),
        code: cleanCode,
        discountPercent: pct,
        title: newCouponTitle.trim() || `خصم ${pct}%`,
        active: true,
        createdAt: new Date().toISOString(),
      };
      await savePlatformSettings({
        ...settings,
        promoCoupons: [nextCoupon, ...promoCoupons],
      });
      setNewCouponCode('');
      setNewCouponTitle('');
      notify('success', `تم إضافة كود الخصم "${cleanCode}" بنسبة ${pct}%.`);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ كوبون الخصم.'));
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleTogglePromoCoupon = async (couponId: string) => {
    if (!settings || readOnlyDemo) return;
    try {
      const next = promoCoupons.map((c) =>
        c.id === couponId ? { ...c, active: !c.active } : c
      );
      await savePlatformSettings({ ...settings, promoCoupons: next });
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تحديث حالة الكوبون.'));
    }
  };

  const subscriptionPackages: SubscriptionPackage[] = settings?.subscriptionPackages || [];

  const handleAddSubscriptionPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) {
      notify('error', 'إعدادات المنصة غير متاحة حالياً.');
      return;
    }
    if (readOnlyDemo) {
      notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
      return;
    }
    if (!pkgTitle.trim() || Number(pkgPrice) <= 0) {
      notify('error', 'أدخل اسم الباقة والسعر بشكل صحيح.');
      return;
    }
    setSavingPkg(true);
    try {
      const monthsVal = Math.max(1, Math.round(Number(pkgMonths) || 1));
      const nextPkg: SubscriptionPackage = {
        id: makeId('pkg'),
        title: pkgTitle.trim(),
        durationMonths: monthsVal,
        monthsCount: monthsVal,
        price: Math.max(1, Math.round(Number(pkgPrice) || 1)),
        originalPrice: Number(pkgOriginalPrice) > Number(pkgPrice) ? Math.round(Number(pkgOriginalPrice)) : undefined,
        grade: pkgGrade || undefined,
        features: pkgFeatures
          .split('،')
          .map((s) => s.trim())
          .filter(Boolean),
        active: true,
        createdAt: new Date().toISOString(),
      };
      await savePlatformSettings({
        ...settings,
        subscriptionPackages: [nextPkg, ...subscriptionPackages],
      });
      setPkgTitle('');
      setPkgFeatures('');
      notify('success', `تمت إضافة باقة الاشتراك "${nextPkg.title}".`);
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حفظ الباقة.'));
    } finally {
      setSavingPkg(false);
    }
  };

  const handleToggleSubscriptionPackage = async (pkgId: string) => {
    if (!settings || readOnlyDemo) return;
    const next = subscriptionPackages.map((p) => (p.id === pkgId ? { ...p, active: !p.active } : p));
    await savePlatformSettings({ ...settings, subscriptionPackages: next });
    await onRefresh();
  };

  const handleDeleteSubscriptionPackage = async (pkgId: string) => {
    if (!settings || readOnlyDemo) return;
    const next = subscriptionPackages.filter((p) => p.id !== pkgId);
    await savePlatformSettings({ ...settings, subscriptionPackages: next });
    notify('info', 'تم حذف الباقة.');
    await onRefresh();
  };

  const handleDeletePromoCoupon = async (couponId: string) => {
    if (!settings || readOnlyDemo) return;
    try {
      const next = promoCoupons.filter((c) => c.id !== couponId);
      await savePlatformSettings({ ...settings, promoCoupons: next });
      notify('info', 'تم حذف كوبون الخصم.');
      await onRefresh();
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر حذف الكوبون.'));
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments
      .filter((p) => {
        if (monthFilter && p.monthKey !== monthFilter) return false;
        if (statusFilter && p.status !== statusFilter) return false;
        if (q && !(p.studentName || '').toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  }, [payments, search, monthFilter, statusFilter]);

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((ex) => (!monthFilter ? true : ex.monthKey === monthFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [expenses, monthFilter]);

  // Active students who have not paid in full for `defaulterMonth`
  const defaultersList = useMemo(() => {
    const active = students.filter((s) => !s.isArchived);
    const list: Array<{
      student: Student;
      expected: number;
      paid: number;
      balanceDue: number;
      statusLabel: string;
    }> = [];

    for (const s of active) {
      const monthPayments = payments.filter((p) => p.studentId === s.id && p.monthKey === defaulterMonth);
      const expected =
        monthPayments.length > 0
          ? Math.max(...monthPayments.map((p) => p.requiredAmount))
          : s.monthlyFee || 250;
      const paid = monthPayments.reduce((acc, p) => acc + p.paidAmount, 0);
      const balanceDue = Math.max(0, expected - paid);
      if (balanceDue > 0) {
        list.push({
          student: s,
          expected,
          paid,
          balanceDue,
          statusLabel: paid === 0 ? 'لم يسدد الشهر بعد' : 'متبقي جزء من الرسوم',
        });
      }
    }
    return list;
  }, [students, payments, defaulterMonth]);

  const totalRequired = filtered.reduce((acc, p) => acc + p.requiredAmount, 0);
  const totalPaid = filtered.reduce((acc, p) => acc + p.paidAmount, 0);
  const totalRemaining = filtered.reduce((acc, p) => acc + p.remainingAmount, 0);
  const totalExpensesAmt = filteredExpenses.reduce((acc, ex) => acc + ex.amount, 0);
  const netProfit = totalPaid - totalExpensesAmt;

  const expenseByCategory = useMemo(() => {
    const map = new Map<PlatformExpense['category'], number>();
    for (const cat of EXPENSE_CATEGORIES) map.set(cat, 0);
    for (const ex of filteredExpenses) {
      map.set(ex.category, (map.get(ex.category) || 0) + ex.amount);
    }
    return EXPENSE_CATEGORIES.map((cat) => {
      const amount = map.get(cat) || 0;
      const pct = totalExpensesAmt > 0 ? Math.round((amount / totalExpensesAmt) * 100) : 0;
      return { category: cat, amount, pct };
    }).sort((a, b) => b.amount - a.amount);
  }, [filteredExpenses, totalExpensesAmt]);

  const groupNetBreakdown = useMemo(() => {
    const activeGroups = groups.filter((g) => g.status === 'active');
    const monthScopedPayments = monthFilter
      ? payments.filter((p) => p.monthKey === monthFilter)
      : payments;
    const totalActiveStudents = Math.max(
      1,
      students.filter((s) => !s.isArchived).length
    );

    return activeGroups.map((g) => {
      const gStudents = students.filter((s) => !s.isArchived && s.groupIds.includes(g.id));
      const gStuIds = new Set(gStudents.map((s) => s.id));
      const collected = monthScopedPayments
        .filter((p) => gStuIds.has(p.studentId))
        .reduce((acc, p) => acc + p.paidAmount, 0);
      const expenseShare = Math.round((gStudents.length / totalActiveStudents) * totalExpensesAmt);
      const net = collected - expenseShare;
      return {
        group: g,
        studentCount: gStudents.length,
        collected,
        expenseShare,
        net,
      };
    }).sort((a, b) => b.net - a.net);
  }, [groups, students, payments, monthFilter, totalExpensesAmt]);

  return (
    <div className="space-y-6">
      {/* Financial KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5">
          <span className="text-xs text-slate-500">إجمالي المبالغ المحصلة</span>
          <p className="mt-1.5 text-2xl font-display font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
            {totalPaid.toLocaleString('ar-EG')} ج.م
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5">
          <span className="text-xs text-slate-500">المبالغ المتبقية (المطلوب: {totalRequired.toLocaleString('ar-EG')})</span>
          <p className="mt-1.5 text-2xl font-display font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {totalRemaining.toLocaleString('ar-EG')} ج.م
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5">
          <span className="text-xs text-slate-500">إجمالي المصروفات التشغيلية</span>
          <p className="mt-1.5 text-2xl font-display font-bold tabular-nums text-red-600 dark:text-red-400">
            {totalExpensesAmt.toLocaleString('ar-EG')} ج.م
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5">
          <span className="text-xs text-slate-500">صافي الربح الفعلي</span>
          <p
            className={`mt-1.5 text-2xl font-display font-bold tabular-nums ${
              netProfit >= 0 ? 'text-[#0A192F] dark:text-[#D4AF37]' : 'text-red-600'
            }`}
          >
            {netProfit.toLocaleString('ar-EG')} ج.م
          </p>
        </div>
      </div>

      {/* Executive Net Profit Visual Breakdown */}
      <div className="rounded-2xl border border-[#C89B3C]/40 bg-[#0A192F] text-white p-4 flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="space-y-1 min-w-[200px] flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#FDE68A]">
              ملخص صافي الربح الشهري (المحصّل − المصروفات ورواتب المساعدين)
            </span>
            <span className="tabular-nums font-black text-emerald-300">
              {totalPaid > 0 ? `هامش الربح: ${Math.max(0, Math.round((netProfit / totalPaid) * 100))}%` : 'لا توجد تحصيلات مسجلة بعد'}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/15 overflow-hidden flex">
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{
                width: `${totalPaid + totalExpensesAmt > 0 ? Math.round((totalPaid / (totalPaid + totalExpensesAmt)) * 100) : 0}%`,
              }}
              title="المحصّل"
            />
            <div
              className="h-full bg-rose-500 transition-all duration-500"
              style={{
                width: `${totalPaid + totalExpensesAmt > 0 ? Math.round((totalExpensesAmt / (totalPaid + totalExpensesAmt)) * 100) : 0}%`,
              }}
              title="المصروفات"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setRenewalModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-4 py-2 text-xs font-black whitespace-nowrap hover:brightness-105"
        >
          <BellRing className="w-4 h-4" />
          <span>تذكير تجديد الاشتراك (قبل ٣ أيام)</span>
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setSubTab('payments')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'payments'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            سجل المدفوعات ({filtered.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('transfers')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
              subTab === 'transfers'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <span>طلبات التحويلات</span>
            {paymentTransferRequests.filter((t) => t.status === 'pending').length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums">
                {paymentTransferRequests.filter((t) => t.status === 'pending').length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('defaulters')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'defaulters'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            المتأخرون عن السداد ({defaultersList.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'expenses'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            دفتر المصروفات ({filteredExpenses.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('booklets')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'booklets'
                ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            المذكرات والكتب ({booklets.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {settings && (
            <>
              <button
                type="button"
                onClick={() => setPackagePanelOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                  packagePanelOpen
                    ? 'border-[#C89B3C] bg-[#0A192F] text-[#D4AF37]'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <Package className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>باقات الاشتراك ({subscriptionPackages.filter((p) => p.active).length})</span>
              </button>
              <button
                type="button"
                onClick={() => setCouponPanelOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                  couponPanelOpen
                    ? 'border-[#C89B3C] bg-[#0A192F] text-[#D4AF37]'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <Tag className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>كوبونات الخصم ({promoCoupons.filter((c) => c.active).length})</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة التقرير</span>
          </button>
          {subTab === 'expenses' ? (
            <button
              type="button"
              onClick={() => setExpModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>تسجيل مصروف</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openNewPayment()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>تسجيل دفعة جديدة</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Promo Coupons Manager */}
      {couponPanelOpen && settings && (
        <div className="rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-5 space-y-4 no-print text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-display font-bold flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#C89B3C]" />
                <span>إدارة كوبونات الخصم والعروض الترويجية للطلاب</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                يستطيع الطالب إدخال الكود داخل نموذج التحويل الإلكتروني في بوابتِه ليُحتسَب الخصم تلقائياً
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCouponPanelOpen(false)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddPromoCoupon} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <input
              type="text"
              dir="ltr"
              value={newCouponCode}
              onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
              placeholder="كود مثل TOP20"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono font-bold"
            />
            <input
              type="number"
              min={1}
              max={100}
              value={newCouponDiscount}
              onChange={(e) => setNewCouponDiscount(Number(e.target.value))}
              placeholder="نسبة الخصم %"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 tabular-nums"
            />
            <input
              type="text"
              value={newCouponTitle}
              onChange={(e) => setNewCouponTitle(e.target.value)}
              placeholder="وصف العرض (مثلاً خصم المتفوقين)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <button
              type="submit"
              disabled={savingCoupon}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-4 py-2 font-bold disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{savingCoupon ? 'جاري الإضافة...' : 'إضافة الكوبون'}</span>
            </button>
          </form>

          {promoCoupons.length === 0 ? (
            <p className="text-slate-400 text-center py-2">لا توجد كوبونات خصم مضافة بعد.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {promoCoupons.map((cpn) => (
                <div
                  key={cpn.id}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                    cpn.active
                      ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-slate-200 dark:border-slate-800 opacity-65'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-sm text-[#0A192F] dark:text-[#D4AF37]" dir="ltr">
                        {cpn.code}
                      </span>
                      <span className="font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {cpn.discountPercent}% خصم
                      </span>
                    </div>
                    {cpn.title && <p className="text-[11px] text-slate-500 mt-0.5">{cpn.title}</p>}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleTogglePromoCoupon(cpn.id)}
                      className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-bold"
                    >
                      {cpn.active ? 'إيقاف' : 'تفعيل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeletePromoCoupon(cpn.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      title="حذف الكوبون"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Subscription Packages Manager */}
      {packagePanelOpen && settings && (
        <div className="rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-5 space-y-4 no-print text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-display font-bold flex items-center gap-2">
                <Package className="w-4 h-4 text-[#C89B3C]" />
                <span>إدارة باقات الاشتراك المخفضة للطلاب</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                تظهر الباقات المفعلة داخل نموذج التحويل الإلكتروني ببوابة الطالب لاختيار الباقة بضغطة واحدة
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPackagePanelOpen(false)}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddSubscriptionPackage} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <input
              type="text"
              value={pkgTitle}
              onChange={(e) => setPkgTitle(e.target.value)}
              placeholder="اسم الباقة (مثال: باقة 3 شهور)"
              className="lg:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <input
              type="number"
              min={1}
              max={12}
              value={pkgMonths}
              onChange={(e) => setPkgMonths(Number(e.target.value))}
              placeholder="عدد الشهور"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 tabular-nums"
            />
            <input
              type="number"
              min={1}
              value={pkgPrice}
              onChange={(e) => setPkgPrice(Number(e.target.value))}
              placeholder="سعر الباقة (ج.م)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 tabular-nums"
            />
            <input
              type="number"
              min={0}
              value={pkgOriginalPrice}
              onChange={(e) => setPkgOriginalPrice(Number(e.target.value))}
              placeholder="قبل الخصم (اختياري)"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 tabular-nums"
            />
            <select
              value={pkgGrade}
              onChange={(e) => setPkgGrade(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            >
              <option value="">كل الصفوف</option>
              {ALL_GRADES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
            <input
              type="text"
              value={pkgFeatures}
              onChange={(e) => setPkgFeatures(e.target.value)}
              placeholder="المزايا مفصولة بفاصلة (مثال: مذكرة مجانية، مراجعة شاملة)"
              className="sm:col-span-2 lg:col-span-5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
            />
            <button
              type="submit"
              disabled={savingPkg}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-4 py-2 font-bold disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{savingPkg ? 'جاري الحفظ...' : 'إضافة الباقة'}</span>
            </button>
          </form>

          {subscriptionPackages.length === 0 ? (
            <p className="text-slate-400 text-center py-2">لا توجد باقات اشتراك مضافة بعد.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {subscriptionPackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className={`rounded-xl border p-3 flex items-start justify-between gap-2 ${
                    pkg.active
                      ? 'border-[#C89B3C]/60 bg-amber-50/40 dark:bg-amber-950/15'
                      : 'border-slate-200 dark:border-slate-800 opacity-65'
                  }`}
                >
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white">{pkg.title}</p>
                    <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {pkg.price} ج.م{' '}
                      {pkg.originalPrice && pkg.originalPrice > pkg.price ? (
                        <span className="line-through text-slate-400 mr-1">{pkg.originalPrice} ج.م</span>
                      ) : null}{' '}
                      · {pkg.monthsCount} شهر
                    </p>
                    {pkg.grade && <p className="text-[11px] text-slate-500">{pkg.grade}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleToggleSubscriptionPackage(pkg.id)}
                      className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-bold"
                    >
                      {pkg.active ? 'إيقاف' : 'تفعيل'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSubscriptionPackage(pkg.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: PAYMENTS TABLE */}
      {subTab === 'payments' && (
        <>
          <div className="flex flex-wrap items-center gap-3 no-print">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="بحث باسم الطالب..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-9 pl-3 py-2 text-sm"
              />
            </div>
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="">كل حالات السداد</option>
              <option value="paid">تم السداد</option>
              <option value="partial">سداد جزئي</option>
              <option value="unpaid">لم يتم السداد</option>
            </select>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => {
                downloadCsvUtf8Bom(
                  `payments_${monthFilter || 'all'}.csv`,
                  ['الطالب', 'الشهر', 'المطلوب', 'المدفوع', 'المتبقي', 'الحالة', 'التاريخ', 'الوسيلة', 'ملاحظات'],
                  filtered.map((p) => [
                    p.studentName,
                    p.monthKey,
                    p.requiredAmount,
                    p.paidAmount,
                    p.remainingAmount,
                    p.status === 'paid' ? 'تم السداد' : p.status === 'partial' ? 'سداد جزئي' : 'لم يسدد',
                    p.paymentDate,
                    p.method,
                    p.notes || '',
                  ])
                );
                notify('success', `تم تصدير ${filtered.length} عملية مالية بصيغة CSV.`);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 px-3 py-2 text-xs font-bold disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير CSV ({filtered.length})</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-10 text-center">
                <CreditCard className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-700 mb-3" />
                <p className="text-sm font-semibold">لا توجد مدفوعات مسجلة تطابق البحث</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <tr>
                      <th className="py-3 px-4">الطالب</th>
                      <th className="py-3 px-4">الشهر</th>
                      <th className="py-3 px-4">المطلوب</th>
                      <th className="py-3 px-4">المدفوع</th>
                      <th className="py-3 px-4">المتبقي</th>
                      <th className="py-3 px-4">الحالة</th>
                      <th className="py-3 px-4">التاريخ والطريقة</th>
                      <th className="py-3 px-4 no-print">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {filtered.map((p) => {
                      const stu = students.find((s) => s.id === p.studentId);
                      const reminderUrl = stu?.parentPhone && p.remainingAmount > 0
                        ? buildWhatsAppUrl(
                            stu.parentPhone,
                            buildPaymentReminderWhatsAppMessage({
                              parentName: stu.parentName,
                              studentName: stu.fullName,
                              monthKey: p.monthKey,
                              amount: p.remainingAmount,
                            })
                          )
                        : '';
                      return (
                        <tr key={p.id}>
                          <td className="py-3 px-4 font-semibold">
                            <button
                              type="button"
                              onClick={() => stu && setStatementStudent(stu)}
                              className="hover:underline text-slate-900 dark:text-white"
                            >
                              {p.studentName}
                            </button>
                          </td>
                          <td className="py-3 px-4 font-mono">{p.monthKey}</td>
                          <td className="py-3 px-4 tabular-nums">{p.requiredAmount} ج.م</td>
                          <td className="py-3 px-4 tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                            {p.paidAmount} ج.م
                          </td>
                          <td className="py-3 px-4 tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                            {p.remainingAmount} ج.م
                          </td>
                          <td className="py-3 px-4 font-semibold">
                            {p.status === 'paid'
                              ? '● تم السداد'
                              : p.status === 'partial'
                              ? '● سداد جزئي'
                              : '● لم يتم السداد'}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-mono">{p.paymentDate}</span> · {p.method}
                          </td>
                          <td className="py-3 px-4 no-print">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setReceiptPayment(p)}
                                className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 hover:text-[#C89B3C]"
                                title="إيصال رسمي للطباعة"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                <span>إيصال</span>
                              </button>
                              {reminderUrl && (
                                <a
                                  href={reminderUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-emerald-700 dark:text-emerald-400 hover:underline"
                                  title="تذكير واتساب بالمتبقي"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditPayment(p)}
                                className="text-blue-600 hover:underline"
                              >
                                تعديل
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(p)}
                                className="text-red-600 hover:underline"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
      )}

      {/* TAB 1B: ELECTRONIC TRANSFERS (VODAFONE CASH / INSTAPAY) */}
      {subTab === 'transfers' && (
        <div className="space-y-4 no-print">
          <div className="rounded-2xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-amber-950/15 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-[#C89B3C] shrink-0" />
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  أرقام الاستلام المفعّلة في بوابة الطالب:
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                  فودافون كاش:{' '}
                  <strong className="font-mono" dir="ltr">
                    {settings?.vodafoneCashNumber || 'غير محدد (اضبطه من الإعدادات)'}
                  </strong>{' '}
                  · إنستاباي:{' '}
                  <strong className="font-mono" dir="ltr">
                    {settings?.instaPayHandle || 'غير محدد'}
                  </strong>
                </p>
              </div>
            </div>
            <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
              تعتمد بضغطة واحدة مع إصدار إيصال إلكتروني معتمد
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
            <h3 className="text-sm font-display font-bold">
              طلبات مراجعة التحويلات الإلكترونية ({paymentTransferRequests.length})
            </h3>
            {paymentTransferRequests.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                لا توجد طلبات تحويل إلكتروني مرسلة من الطلاب أو أولياء الأمور حتى الآن.
              </p>
            ) : (
              <div className="space-y-3">
                {[...paymentTransferRequests]
                  .sort((a, b) => {
                    if (a.status === 'pending' && b.status !== 'pending') return -1;
                    if (a.status !== 'pending' && b.status === 'pending') return 1;
                    return b.createdAt.localeCompare(a.createdAt);
                  })
                  .map((req) => {
                    const stu = students.find((s) => s.id === req.studentId);
                    const methodLabelMap: Record<string, string> = {
                      vodafone_cash: 'فودافون كاش',
                      instapay: 'إنستاباي',
                      fawry: 'فوري',
                      bank: 'تحويل بنكي',
                    };
                    const localizedMethod = methodLabelMap[req.method] || req.method;
                    const targetPhone = stu?.parentPhone || stu?.studentPhone || req.senderPhoneLast4 || '';
                    const waConfirmUrl =
                      req.status === 'approved' && req.receiptCode && targetPhone
                        ? buildWhatsAppUrl(
                            targetPhone,
                            buildTransferReceiptConfirmationWhatsAppMessage({
                              parentName: stu?.parentName,
                              studentName: req.studentName,
                              monthKey: req.monthKey,
                              amount: req.amount,
                              methodLabel: localizedMethod,
                              receiptCode: req.receiptCode,
                            })
                          )
                        : '';
                    return (
                      <div
                        key={req.id}
                        className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 text-xs ${
                          req.status === 'pending'
                            ? 'border-amber-300 dark:border-amber-800 bg-amber-50/30 dark:bg-amber-950/10'
                            : req.status === 'approved'
                            ? 'border-emerald-200 dark:border-emerald-900/60'
                            : 'border-red-200 dark:border-red-900/50 opacity-85'
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                              {req.studentName}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-bold">
                              {localizedMethod}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md font-bold ${
                                req.status === 'pending'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                  : req.status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                              }`}
                            >
                              {req.status === 'pending'
                                ? 'بانتظار المراجعة'
                                : req.status === 'approved'
                                ? `معتمد (${req.receiptCode || 'تم الإصدار'})`
                                : 'مرفوض'}
                            </span>
                          </div>
                          <p className="text-slate-500 tabular-nums">
                            الشهر: <strong className="font-mono">{req.monthKey}</strong> · المبلغ:{' '}
                            <strong className="text-emerald-700 dark:text-emerald-400">
                              {req.amount} ج.م
                            </strong>{' '}
                            {req.senderPhoneLast4 ? `· من رقم/حساب: ${req.senderPhoneLast4}` : ''}{' '}
                            {req.transactionRef ? `· مرجع: ${req.transactionRef}` : ''}
                          </p>
                          {req.notes && <p className="text-[11px] text-slate-500">ملاحظة: {req.notes}</p>}
                          {req.rejectionReason && (
                            <p className="text-[11px] text-red-600">سبب الرفض: {req.rejectionReason}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {req.receiptImageDataUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewReceiptImg(req)}
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#C89B3C]" />
                              <span>معاينة الإيصال</span>
                            </button>
                          )}

                          {req.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                disabled={processingTransferId === req.id}
                                onClick={async () => {
                                  if (readOnlyDemo) {
                                    notify('info', 'وضع الاطلاع التجريبي — للعرض فقط.');
                                    return;
                                  }
                                  setProcessingTransferId(req.id);
                                  try {
                                    const res = await approvePaymentTransferRequest({
                                      request: req,
                                      reviewerUid: currentUserUid,
                                      reviewerName: currentUserName,
                                      studentMonthlyFee: stu?.monthlyFee || req.amount,
                                    });
                                    notify(
                                      'success',
                                      `تم اعتماد التحويل وإصدار إيصال رقم ${res.receiptCode} وتسجيله في المدفوعات.`
                                    );
                                    await onRefresh();
                                  } catch (err) {
                                    notify('error', formatUserError(err, 'تعذر اعتماد طلب التحويل.'));
                                  } finally {
                                    setProcessingTransferId(null);
                                  }
                                }}
                                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 font-bold disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>اعتماد وإصدار إيصال</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectTarget(req)}
                                className="inline-flex items-center gap-1 rounded-xl border border-red-300 text-red-600 px-3 py-1.5 font-bold"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>رفض</span>
                              </button>
                            </>
                          )}

                          {waConfirmUrl && (
                            <a
                              href={waConfirmUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-1.5 font-bold"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>إرسال الإيصال واتساب</span>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DEFAULTERS THIS MONTH */}
      {subTab === 'defaulters' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>الطلاب غير المسددين أو المتبقي عليهم رصيد لشهر {defaulterMonth}</span>
              </h3>
              <p className="text-xs text-slate-500">
                يتم مقارنة جميع الطلاب النشطين بسجل مدفوعات الشهر المحدد مع رابط تذكير واتساب فوري
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="month"
                value={defaulterMonth}
                onChange={(e) => setDefaulterMonth(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                disabled={defaultersList.length === 0}
                onClick={() => {
                  downloadCsvUtf8Bom(
                    `defaulters_${defaulterMonth}.csv`,
                    ['الطالب', 'الصف', 'هاتف ولي الأمر', 'المقرر', 'المدفوع', 'المتبقي', 'الحالة'],
                    defaultersList.map((d) => [
                      d.student.fullName,
                      d.student.grade,
                      d.student.parentPhone || '',
                      d.expected,
                      d.paid,
                      d.balanceDue,
                      d.statusLabel,
                    ])
                  );
                  notify('success', `تم تصدير قائمة المتأخرين لشهر ${defaulterMonth} (${defaultersList.length} طالب).`);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 px-3 py-2 text-xs font-bold disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تصدير CSV ({defaultersList.length})</span>
              </button>
            </div>
          </div>

          {defaultersList.length === 0 ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 py-6 text-center font-semibold">
              جميع الطلاب النشطين أتمّوا سداد رسوم شهر {defaulterMonth} بالكامل.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3">الطالب</th>
                    <th className="py-2.5 px-3">الصف</th>
                    <th className="py-2.5 px-3">هاتف ولي الأمر</th>
                    <th className="py-2.5 px-3">المقرر</th>
                    <th className="py-2.5 px-3">المدفوع</th>
                    <th className="py-2.5 px-3">المتبقي</th>
                    <th className="py-2.5 px-3">متابعة سريعة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {defaultersList.map(({ student, expected, paid, balanceDue, statusLabel }) => {
                    const waUrl = student.parentPhone
                      ? buildWhatsAppUrl(
                          student.parentPhone,
                          buildPaymentReminderWhatsAppMessage({
                            parentName: student.parentName,
                            studentName: student.fullName,
                            monthKey: defaulterMonth,
                            amount: balanceDue,
                          })
                        )
                      : '';
                    return (
                      <tr key={student.id}>
                        <td className="py-3 px-3">
                          <p className="font-bold">{student.fullName}</p>
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">{statusLabel}</p>
                        </td>
                        <td className="py-3 px-3">{student.grade}</td>
                        <td className="py-3 px-3 font-mono">{student.parentPhone}</td>
                        <td className="py-3 px-3 tabular-nums">{expected} ج.م</td>
                        <td className="py-3 px-3 tabular-nums">{paid} ج.م</td>
                        <td className="py-3 px-3 tabular-nums font-bold text-red-600">{balanceDue} ج.م</td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1.5 font-semibold"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>تذكير واتساب</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => openNewPayment(student, defaulterMonth)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1.5 font-semibold"
                            >
                              <span>تسجيل سداد الآن</span>
                            </button>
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
      )}

      {/* TAB 3: EXPENSES LEDGER */}
      {subTab === 'expenses' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#C89B3C]" />
                <span>دفتر المصروفات التشغيلية وحساب صافي الربح</span>
              </h3>
              <p className="text-xs text-slate-500">
                سجل الإيجار، طباعة المذكرات، ومكافآت المساعدين لمراقبة صافي الدخل الفعلي
              </p>
            </div>
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono no-print"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Expense Categories Distribution */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/60 dark:bg-slate-900/40">
              <div className="flex items-center justify-between text-xs">
                <h4 className="font-black text-[#0A192F] dark:text-white">توزيع المصروفات حسب الفئة</h4>
                <span className="font-bold text-red-600 tabular-nums">{totalExpensesAmt.toLocaleString('ar-EG')} ج.م</span>
              </div>
              <div className="space-y-2">
                {expenseByCategory.map((row) => (
                  <div key={row.category} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700 dark:text-slate-300">{row.category}</span>
                      <span className="tabular-nums font-bold text-slate-600 dark:text-slate-400">
                        {row.amount.toLocaleString('ar-EG')} ج.م ({row.pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#C89B3C] transition-all"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Per-Group Revenue & Net Income Contribution */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/60 dark:bg-slate-900/40">
              <div className="flex items-center justify-between text-xs">
                <h4 className="font-black text-[#0A192F] dark:text-white">صافي الدخل التقديري لكل مجموعة</h4>
                <span className={`font-black tabular-nums ${netProfit >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                  الصافي الكلي: {netProfit.toLocaleString('ar-EG')} ج.م
                </span>
              </div>
              {groupNetBreakdown.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">لا توجد مجموعات نشطة لعرض مساهمتها.</p>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {groupNetBreakdown.map((item) => (
                    <div
                      key={item.group.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-black text-[#0A192F] dark:text-white truncate">{item.group.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.studentCount} طالب · تحصيل {item.collected.toLocaleString('ar-EG')} ج.م · نصيب مصروفات {item.expenseShare.toLocaleString('ar-EG')} ج.م
                        </p>
                      </div>
                      <span
                        className={`shrink-0 font-black tabular-nums ${
                          item.net >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'
                        }`}
                      >
                        {item.net >= 0 ? '+' : ''}{item.net.toLocaleString('ar-EG')} ج.م
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {filteredExpenses.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              لا توجد مصروفات مسجلة في هذه الفترة.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-3">البيان</th>
                    <th className="py-2.5 px-3">التصنيف</th>
                    <th className="py-2.5 px-3">التاريخ</th>
                    <th className="py-2.5 px-3">المبلغ</th>
                    <th className="py-2.5 px-3">ملاحظات</th>
                    <th className="py-2.5 px-3 no-print">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredExpenses.map((ex) => (
                    <tr key={ex.id}>
                      <td className="py-3 px-3 font-semibold">{ex.title}</td>
                      <td className="py-3 px-3">{ex.category}</td>
                      <td className="py-3 px-3 font-mono">{ex.date}</td>
                      <td className="py-3 px-3 tabular-nums font-bold text-red-600">{ex.amount} ج.م</td>
                      <td className="py-3 px-3 text-slate-500">{ex.notes || '—'}</td>
                      <td className="py-3 px-3 no-print">
                        <button
                          type="button"
                          onClick={() => setDeleteExpenseTarget(ex)}
                          className="text-red-600 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: BOOKLETS & HANDOUTS INVENTORY */}
      {subTab === 'booklets' && (() => {
        const activeBookletId = selectedBookletId || booklets[0]?.id || '';
        const activeBooklet = booklets.find((b) => b.id === activeBookletId);
        const bkDists = bookletDistributions.filter((d) => d.bookletId === activeBookletId);
        const deliveredCount = bkDists.filter((d) => d.delivered).length;
        const paidTotalAmt = bkDists.filter((d) => d.paid).reduce((acc, d) => acc + (d.price || 0), 0);
        const targetStudents = students.filter(
          (s) =>
            !s.isArchived &&
            (!bkGroupFilter ? (!activeBooklet || s.grade === activeBooklet.grade) : s.groupIds.includes(bkGroupFilter))
        );

        return (
          <div className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!bkTitle.trim()) return;
                const item: BookletInventoryItem = {
                  id: makeId('bk'),
                  title: bkTitle.trim(),
                  grade: bkGrade,
                  subject: bkSubject,
                  unitPrice: Math.max(0, Number(bkPrice) || 0),
                  totalStock: Math.max(1, Number(bkStock) || 1),
                  createdAt: new Date().toISOString(),
                };
                await saveBookletItem(item);
                setSelectedBookletId(item.id);
                setBkTitle('');
                notify('success', `تمت إضافة مذكرة "${item.title}" للمخزون.`);
                await onRefresh();
              }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
              <div className="lg:col-span-2">
                <label className="block text-xs font-bold mb-1">اسم المذكرة / الملزمة *</label>
                <input
                  type="text"
                  required
                  value={bkTitle}
                  onChange={(e) => setBkTitle(e.target.value)}
                  placeholder="مثال: مذكرة النحو الشاملة - ترم أول"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الصف</label>
                <select
                  value={bkGrade}
                  onChange={(e) => setBkGrade(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                >
                  {ALL_GRADES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">السعر (ج.م)</label>
                <input
                  type="number"
                  min={0}
                  value={bkPrice}
                  onChange={(e) => setBkPrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">الكمية المطبوعة</label>
                <input
                  type="number"
                  min={1}
                  value={bkStock}
                  onChange={(e) => setBkStock(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#0A192F] text-[#D4AF37] py-2.5 px-4 text-xs font-black flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                إضافة للمخزون
              </button>
            </form>

            {booklets.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-10 text-center">
                <BookOpen className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                <p className="text-sm font-bold text-slate-500">أضف أول مذكرة لبدء تتبع التسليم والرصيد المتبقي للطلاب.</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={activeBookletId}
                      onChange={(e) => setSelectedBookletId(e.target.value)}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-black"
                    >
                      {booklets.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({b.grade}) — {b.unitPrice} ج.م
                        </option>
                      ))}
                    </select>
                    <select
                      value={bkGroupFilter}
                      onChange={(e) => setBkGroupFilter(e.target.value)}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                    >
                      <option value="">كل طلاب نفس الصف</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>{g.name}</option>
                      ))}
                    </select>
                  </div>

                  {activeBooklet && (
                    <div className="flex flex-wrap items-center gap-3 text-xs font-black tabular-nums">
                      <span className="text-slate-500">المطبوع: {activeBooklet.totalStock}</span>
                      <span className="text-emerald-600">المسلّم: {deliveredCount}</span>
                      <span className="text-amber-600">المتبقي: {Math.max(0, activeBooklet.totalStock - deliveredCount)}</span>
                      <span className="text-blue-600">المحصّل: {paidTotalAmt} ج.م</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteBookletItem(activeBooklet.id, activeBooklet.title);
                          notify('info', 'تم حذف المذكرة.');
                          await onRefresh();
                        }}
                        className="text-rose-600 hover:underline font-bold"
                      >
                        حذف المذكرة
                      </button>
                    </div>
                  )}
                </div>

                {activeBooklet && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <tr>
                          <th className="py-2.5 px-3">الطالب</th>
                          <th className="py-2.5 px-3">الصف</th>
                          <th className="py-2.5 px-3">استلام المذكرة</th>
                          <th className="py-2.5 px-3">سداد الثمن ({activeBooklet.unitPrice} ج.م)</th>
                          <th className="py-2.5 px-3">إيصال QR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {targetStudents.map((stu) => {
                          const existing = bkDists.find((d) => d.studentId === stu.id);
                          const distId = existing ? existing.id : `bdist_${activeBooklet.id}_${stu.id}`;
                          return (
                            <tr key={stu.id}>
                              <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{stu.fullName}</td>
                              <td className="py-2.5 px-3 text-slate-500">{stu.grade}</td>
                              <td className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await saveBookletDistribution({
                                      id: distId,
                                      bookletId: activeBooklet.id,
                                      bookletTitle: activeBooklet.title,
                                      studentId: stu.id,
                                      studentName: stu.fullName,
                                      groupId: stu.groupIds[0] || '',
                                      price: activeBooklet.unitPrice,
                                      delivered: !existing?.delivered,
                                      paid: existing?.paid || false,
                                      deliveredAt: !existing?.delivered ? new Date().toISOString() : undefined,
                                      createdAt: existing?.createdAt || new Date().toISOString(),
                                    });
                                    await onRefresh();
                                  }}
                                  className={`px-3 py-1 rounded-lg font-black ${
                                    existing?.delivered
                                      ? 'bg-emerald-600 text-white'
                                      : 'border border-slate-300 dark:border-slate-700 text-slate-500'
                                  }`}
                                >
                                  {existing?.delivered ? 'تم التسليم ✓' : 'لم يستلم'}
                                </button>
                              </td>
                              <td className="py-2.5 px-3">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await saveBookletDistribution({
                                      id: distId,
                                      bookletId: activeBooklet.id,
                                      bookletTitle: activeBooklet.title,
                                      studentId: stu.id,
                                      studentName: stu.fullName,
                                      groupId: stu.groupIds[0] || '',
                                      price: activeBooklet.unitPrice,
                                      delivered: existing?.delivered || false,
                                      paid: !existing?.paid,
                                      deliveredAt: existing?.deliveredAt,
                                      createdAt: existing?.createdAt || new Date().toISOString(),
                                    });
                                    await onRefresh();
                                  }}
                                  className={`px-3 py-1 rounded-lg font-black ${
                                    existing?.paid
                                      ? 'bg-[#0A192F] text-[#D4AF37]'
                                      : 'border border-amber-400 text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {existing?.paid ? 'مدفوعة ✓' : 'غير مدفوعة'}
                                </button>
                              </td>
                              <td className="py-2.5 px-3">
                                {existing && (existing.delivered || existing.paid) ? (
                                  <button
                                    type="button"
                                    onClick={() => setReceiptBookletDist(existing)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C]/60 bg-amber-50/60 dark:bg-amber-950/20 px-2.5 py-1 font-bold text-[#0A192F] dark:text-[#FDE68A] whitespace-nowrap"
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                    <span>إيصال</span>
                                  </button>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Add / Edit Payment Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-display font-bold">
                {editingPayment ? 'تعديل سجل الدفع' : 'تسجيل دفعة مالية'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1">الطالب</label>
                <select
                  required
                  value={studentId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setStudentId(id);
                    const s = students.find((st) => st.id === id);
                    if (s?.monthlyFee) {
                      setRequiredAmount(s.monthlyFee);
                      setPaidAmount(s.monthlyFee);
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="">اختر طالباً...</option>
                  {students
                    .filter((s) => !s.isArchived)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} — {s.grade}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">الشهر المستحق</label>
                  <input
                    type="month"
                    value={monthKey}
                    onChange={(e) => setMonthKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">تاريخ الدفع</label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">الرسوم المطلوبة (ج.م)</label>
                  <input
                    type="number"
                    min={0}
                    value={requiredAmount}
                    onChange={(e) => setRequiredAmount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">المبلغ المدفوع (ج.م)</label>
                  <input
                    type="number"
                    min={0}
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                المبلغ المتبقي التلقائي: <strong>{Math.max(0, requiredAmount - paidAmount)} ج.م</strong>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">طريقة الدفع</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="نقدي">نقدي</option>
                  <option value="فودافون كاش">فودافون كاش</option>
                  <option value="إنستا باي">إنستا باي (InstaPay)</option>
                  <option value="تحويل بنكي">تحويل بنكي</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">ملاحظات</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-sm font-semibold"
                >
                  حفظ الدفعة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Expense Modal */}
      {expModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print">
          <form
            onSubmit={handleSaveExpense}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold">تسجيل مصروف تشغيلي</h3>
              <button
                type="button"
                onClick={() => setExpModalOpen(false)}
                className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">بيان المصروف *</label>
              <input
                required
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="مثال: طباعة مذكرة النحو للصف الثالث"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">التصنيف</label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as PlatformExpense['category'])}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المبلغ (ج.م) *</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={expAmount}
                  onChange={(e) => setExpAmount(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">التاريخ</label>
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">ملاحظات</label>
              <input
                type="text"
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExpModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-bold"
              >
                حفظ المصروف
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Official Printable & QR-Verified Receipt Modal */}
      {receiptPayment && (() => {
        const payStu = students.find((s) => s.id === receiptPayment.studentId);
        const recCode = receiptPayment.receiptCode || `PAY-${receiptPayment.id.slice(-8).toUpperCase()}`;
        const qrPayload = `${getShareableAppOrigin()}/?receipt=${encodeURIComponent(recCode)}&amt=${receiptPayment.paidAmount}`;
        const waMsg = `إيصال سداد رسمي من منصة الأستاذ ${currentUserName}\nرقم الإيصال: ${recCode}\nالطالب: ${receiptPayment.studentName}\nالشهر: ${receiptPayment.monthKey}\nالمدفوع: ${receiptPayment.paidAmount} ج.م\nالمتبقي: ${receiptPayment.remainingAmount} ج.م\nالطريقة: ${receiptPayment.method}\nالتاريخ: ${receiptPayment.paymentDate}`;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-2xl">
              <div
                ref={receiptCanvasRef}
                dir="rtl"
                className="rounded-2xl border-2 border-[#0A192F] bg-white text-slate-900 p-5 space-y-4"
              >
                <div className="flex items-center justify-between border-b-2 border-[#C89B3C] pb-3">
                  <div>
                    <p className="text-[11px] font-bold text-[#C89B3C]">إيصال سداد رسمي موثق</p>
                    <h3 className="text-base font-display font-bold text-[#0A192F]">
                      منصة الأستاذ {currentUserName}
                    </h3>
                  </div>
                  <div className="text-left">
                    <span className="block text-[10px] text-slate-400">كود التحقق</span>
                    <span className="text-xs font-mono font-bold text-[#0A192F]">{recCode}</span>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">اسم الطالب:</span>
                    <span className="font-bold">{receiptPayment.studentName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">الشهر المستحق:</span>
                    <span className="font-mono font-bold">{receiptPayment.monthKey}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">تاريخ التحصيل:</span>
                    <span className="font-mono">{receiptPayment.paymentDate}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">طريقة السداد:</span>
                    <span>{receiptPayment.method}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-bold">
                    <span>المبلغ المدفوع:</span>
                    <span className="text-emerald-700 tabular-nums">{receiptPayment.paidAmount} ج.م</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span>المتبقي:</span>
                    <span className="font-bold tabular-nums">{receiptPayment.remainingAmount} ج.م</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-dashed border-slate-300 flex items-center justify-between gap-3">
                  <div className="space-y-1 text-[11px] text-slate-600">
                    <p className="font-bold text-[#0A192F]">ختم التوثيق الإلكتروني</p>
                    <p>امسح الرمز للتحقق من صحة الإيصال</p>
                    <p className="text-emerald-700 font-bold">✓ مسجل ومعتمد بالمنصة</p>
                  </div>
                  <div className="p-1.5 rounded-xl border border-slate-200 bg-white shrink-0">
                    <QrCodeSvg value={qrPayload} size={74} />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 no-print">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={downloadingReceipt}
                    onClick={async () => {
                      if (!receiptCanvasRef.current) return;
                      setDownloadingReceipt(true);
                      try {
                        const url = await toPng(receiptCanvasRef.current, { pixelRatio: 2, cacheBust: true });
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `إيصال_${recCode}.png`;
                        a.click();
                        notify('success', 'تم تحميل صورة الإيصال الموثق!');
                      } catch {
                        notify('error', 'تعذر تنزيل الصورة.');
                      } finally {
                        setDownloadingReceipt(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3 py-2 text-xs font-bold whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloadingReceipt ? 'جارٍ...' : 'PNG'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-3 py-2 text-xs font-bold whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة</span>
                  </button>
                  {payStu?.parentPhone && (
                    <a
                      href={buildWhatsAppUrl(payStu.parentPhone, waMsg)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 text-emerald-700 dark:text-emerald-300 px-3 py-2 text-xs font-bold whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>واتساب</span>
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptPayment(null)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Official QR-Verified Booklet Delivery Receipt Modal */}
      {receiptBookletDist && (() => {
        const bkStu = students.find((s) => s.id === receiptBookletDist.studentId);
        const recCode = `BKL-${receiptBookletDist.id.slice(-8).toUpperCase()}`;
        const qrPayload = `${getShareableAppOrigin()}/?booklet=${encodeURIComponent(recCode)}&stu=${encodeURIComponent(receiptBookletDist.studentId)}`;
        const waMsg = `إيصال تسليم مذكرة موثق من منصة الأستاذ ${currentUserName}\nرقم الإيصال: ${recCode}\nالطالب: ${receiptBookletDist.studentName}\nالمذكرة: ${receiptBookletDist.bookletTitle}\nالحالة: ${receiptBookletDist.paid ? 'مدفوعة' : 'مستلمة (آجل)'}\nالتاريخ: ${receiptBookletDist.deliveredAt || receiptBookletDist.createdAt.slice(0, 10)}`;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 overflow-y-auto">
            <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-2xl">
              <div
                ref={receiptCanvasRef}
                dir="rtl"
                className="rounded-2xl border-2 border-[#0A192F] bg-white text-slate-900 p-5 space-y-4"
              >
                <div className="flex items-center justify-between border-b-2 border-[#C89B3C] pb-3">
                  <div>
                    <p className="text-[11px] font-bold text-[#C89B3C]">إيصال استلام مذكرة موثق بـ QR</p>
                    <h3 className="text-base font-display font-bold text-[#0A192F]">
                      منصة الأستاذ {currentUserName}
                    </h3>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#0A192F]">{recCode}</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">اسم الطالب:</span>
                    <span className="font-bold">{receiptBookletDist.studentName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">اسم المذكرة:</span>
                    <span className="font-bold">{receiptBookletDist.bookletTitle}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">تاريخ التسليم:</span>
                    <span className="font-mono">{receiptBookletDist.deliveredAt || receiptBookletDist.createdAt.slice(0, 10)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">حالة الدفع:</span>
                    <span className={receiptBookletDist.paid ? 'font-bold text-emerald-700' : 'font-bold text-amber-700'}>
                      {receiptBookletDist.paid ? `مدفوعة (${receiptBookletDist.price || 0} ج.م)` : 'غير مدفوعة بعد'}
                    </span>
                  </div>
                </div>
                <div className="pt-3 border-t border-dashed border-slate-300 flex items-center justify-between gap-3">
                  <div className="space-y-1 text-[11px] text-slate-600">
                    <p className="font-bold text-[#0A192F] flex items-center gap-1">
                      <QrCode className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>إثبات استلام رسمي</span>
                    </p>
                    <p>يمنع تكرار الصرف إلا بمراجعة الكود</p>
                  </div>
                  <div className="p-1.5 rounded-xl border border-slate-200 bg-white shrink-0">
                    <QrCodeSvg value={qrPayload} size={74} />
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 no-print">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={downloadingReceipt}
                    onClick={async () => {
                      if (!receiptCanvasRef.current) return;
                      setDownloadingReceipt(true);
                      try {
                        const url = await toPng(receiptCanvasRef.current, { pixelRatio: 2, cacheBust: true });
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `إيصال_مذكرة_${recCode}.png`;
                        a.click();
                      } finally {
                        setDownloadingReceipt(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3 py-2 text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" /> PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] px-3 py-2 text-xs font-bold"
                  >
                    <Printer className="w-3.5 h-3.5" /> طباعة
                  </button>
                  {bkStu?.parentPhone && (
                    <a
                      href={buildWhatsAppUrl(bkStu.parentPhone, waMsg)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 text-emerald-700 px-3 py-2 text-xs font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> واتساب
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptBookletDist(null)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Per-student Account Statement Modal */}
      {statementStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-display font-bold">كشف حساب طالب</h3>
                <p className="text-xs text-slate-500">
                  {statementStudent.fullName} · {statementStudent.grade}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  <Printer className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setStatementStudent(null)}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-72 overflow-y-auto">
              {payments
                .filter((p) => p.studentId === statementStudent.id)
                .map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between tabular-nums">
                    <div>
                      <p className="font-semibold">شهر {p.monthKey} ({p.paymentDate})</p>
                      <p className="text-slate-400">{p.method}</p>
                    </div>
                    <div className="text-left">
                      <p className="text-emerald-700 dark:text-emerald-400 font-bold">مدفوع: {p.paidAmount} ج.م</p>
                      <p className="text-amber-600">متبقي: {p.remainingAmount} ج.م</p>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="حذف سجل الدفعة"
        message={`هل تريد حذف سجل الدفعة للطالب "${deleteTarget?.studentName}" بمبلغ ${deleteTarget?.paidAmount} ج.م؟`}
        confirmLabel="حذف الدفعة"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deletePaymentById(deleteTarget);
          notify('success', 'تم حذف الدفعة.');
          setDeleteTarget(null);
          await onRefresh();
        }}
      />

      <ConfirmModal
        open={Boolean(deleteExpenseTarget)}
        title="حذف المصروف"
        message={`هل تريد حذف المصروف "${deleteExpenseTarget?.title}" بقيمة ${deleteExpenseTarget?.amount} ج.م؟`}
        confirmLabel="حذف"
        danger
        onCancel={() => setDeleteExpenseTarget(null)}
        onConfirm={async () => {
          if (!deleteExpenseTarget) return;
          await deleteExpenseById(deleteExpenseTarget.id);
          notify('success', 'تم حذف المصروف.');
          setDeleteExpenseTarget(null);
          await onRefresh();
        }}
      />

      {previewReceiptImg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 no-print">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-display font-bold text-sm">
                  صورة إيصال التحويل — {previewReceiptImg.studentName}
                </h4>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {previewReceiptImg.method} · {previewReceiptImg.amount} ج.م · شهر {previewReceiptImg.monthKey}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceiptImg(null)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {previewReceiptImg.receiptImageDataUrl && (
              <img
                src={previewReceiptImg.receiptImageDataUrl}
                alt="إيصال التحويل"
                className="w-full max-h-[65vh] object-contain rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
              />
            )}
          </div>
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-sm text-red-600">
                رفض طلب التحويل — {rejectTarget.studentName}
              </h4>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (readOnlyDemo) return;
                  await rejectPaymentTransferRequest({
                    request: rejectTarget,
                    reviewerUid: currentUserUid,
                    reviewerName: currentUserName,
                    reason: rejectReason,
                  });
                  notify('info', 'تم رفض طلب التحويل وإبلاغ الطالب بالسبب.');
                  setRejectTarget(null);
                  await onRefresh();
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold"
              >
                تأكيد الرفض
              </button>
            </div>
          </div>
        </div>
      )}

      <SubscriptionRenewalReminderModal
        open={renewalModalOpen}
        onClose={() => setRenewalModalOpen(false)}
        students={students}
        payments={payments}
        teacherName={settings?.teacherName}
        notify={notify}
      />
    </div>
  );
};
