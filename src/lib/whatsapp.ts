const DIGIT_ARABIC_INDIC_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

export function normalizePhoneDigits(rawPhone?: string): string {
  const mapped = String(rawPhone || '').replace(/[٠-٩۰-۹]/g, (ch) => DIGIT_ARABIC_INDIC_MAP[ch] ?? ch);
  return mapped.replace(/\D+/g, '');
}

export function normalizeEgyptPhoneForWhatsApp(rawPhone: string): string {
  let digits = normalizePhoneDigits(rawPhone);
  if (!digits) return '';
  if (digits.startsWith('0020')) digits = digits.slice(2);
  if (digits.startsWith('200') && digits.length >= 13) digits = `20${digits.slice(3)}`;
  if (digits.startsWith('20')) return digits;
  if (digits.startsWith('0')) return `20${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith('1')) return `20${digits}`;
  return digits;
}

export function isValidWhatsAppPhone(rawPhone?: string): boolean {
  if (!rawPhone) return false;
  return normalizeEgyptPhoneForWhatsApp(rawPhone).length >= 10;
}

export function isRealWhatsAppPhone(rawPhone?: string): boolean {
  const normalized = normalizeEgyptPhoneForWhatsApp(rawPhone || '');
  if (!normalized || normalized.length < 10 || normalized.length > 15) return false;
  // Reject all identical digits or obvious dummy sequential patterns
  if (/^(\d)\1{7,}$/.test(normalized)) return false;
  const localBody = normalized.startsWith('20') ? normalized.slice(2) : normalized;
  if (/^(\d)\1{6,}$/.test(localBody)) return false;
  if (/^(10|11|12|15)(0{8}|1{8}|2{8}|3{8}|4{8}|5{8}|6{8}|7{8}|8{8}|9{8})$/.test(localBody)) {
    return false;
  }
  if (/^(0123456789|1234567890|1012345678|1112345678|1212345678)/.test(localBody)) {
    return false;
  }
  // Strict check for Egyptian mobile numbers: 20 + 1[0125] + 8 digits (12 digits total)
  if (normalized.startsWith('20')) {
    return /^201[0125]\d{8}$/.test(normalized);
  }
  return normalized.length >= 10 && normalized.length <= 15;
}

export function formatWhatsAppPhoneValidationError(rawPhone?: string): string | null {
  const digits = normalizePhoneDigits(rawPhone);
  if (!digits) return 'يرجى إدخال رقم الواتساب الفعلي للطالب.';
  if (digits.length < 10) return 'رقم الواتساب ناقص — يجب أن يتكون الرقم المصري من 11 رقماً (مثال: 010xxxxxxxx).';
  const normalized = normalizeEgyptPhoneForWhatsApp(rawPhone || '');
  if (normalized.startsWith('20') && !/^201[0125]\d{8}$/.test(normalized)) {
    return 'تأكد من صحة رقم الموبايل المصري (يبدأ بـ 010 أو 011 أو 012 أو 015 ويتكون من 11 رقماً).';
  }
  if (!isRealWhatsAppPhone(rawPhone)) {
    return 'الرقم المدخل يبدو غير حقيقي أو مكرراً — أدخل رقم واتساب فعلياً لاستلام الكود والرابط.';
  }
  return null;
}

export function getTeacherSenderWhatsAppPhone(settings?: { phones?: string[] } | null): string {
  const candidate = settings?.phones?.find((p) => isValidWhatsAppPhone(p));
  return candidate?.trim() || '01069128848';
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeEgyptPhoneForWhatsApp(phone);
  if (!normalized) return '';
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildAbsenceWhatsAppMessage(params: {
  parentName?: string;
  studentName: string;
  groupName?: string;
  date: string;
  consecutiveCount?: number;
  scheduleSummary?: string;
}) {
  const greeting = params.parentName ? `السلام عليكم أ/ ${params.parentName}` : 'السلام عليكم ورحمة الله وبركاته';
  const streakLine =
    params.consecutiveCount && params.consecutiveCount >= 2
      ? `نحيط سيادتكم علماً بأن الطالب/ة (${params.studentName}) قد تغيب عن ${params.consecutiveCount} حصص متتالية`
      : `نحيط سيادتكم علماً بغياب الطالب/ة (${params.studentName}) عن حصة اليوم (${params.date})`;
  return [
    `${greeting}،`,
    `تحية طيبة من منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜.`,
    `${streakLine}${params.groupName ? ` في مجموعة "${params.groupName}"` : ''}.`,
    params.scheduleSummary ? `موعد المجموعة بالجدول: ${params.scheduleSummary}.` : '',
    `نرجو المتابعة والتواصل للاطمئنان وضمان عدم فوات أي جزء من المنهج.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildExamResultWhatsAppMessage(params: {
  parentName?: string;
  studentName: string;
  examTitle: string;
  score: number;
  maxScore: number;
  feedback?: string;
}) {
  const pct = params.maxScore > 0 ? Math.round((params.score / params.maxScore) * 100) : 0;
  const greeting = params.parentName ? `السلام عليكم أ/ ${params.parentName}` : 'السلام عليكم ورحمة الله وبركاته';
  return [
    `${greeting}،`,
    `تقرير نتيجة اختبار من منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜:`,
    `الطالب/ة: ${params.studentName}`,
    `الاختبار: ${params.examTitle}`,
    `الدرجة: ${params.score} من ${params.maxScore} (${pct}%)`,
    params.feedback ? `ملاحظة المعلم: ${params.feedback}` : '',
    `يمكنكم مراجعة التفاصيل الكاملة من بوابة ولي الأمر.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildPaymentReminderWhatsAppMessage(params: {
  parentName?: string;
  studentName: string;
  monthKey: string;
  amount: number;
}) {
  const greeting = params.parentName ? `السلام عليكم أ/ ${params.parentName}` : 'السلام عليكم ورحمة الله وبركاته';
  return [
    `${greeting}،`,
    `تذكير ودي من منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 بخصوص الاشتراك الشهري للطالب/ة: ${params.studentName}`,
    `الشهر: ${params.monthKey}`,
    `المبلغ المستحق / المتبقي: ${params.amount} ج.م`,
    `شكراً لتعاونكم الدائم معنا.`,
  ].join('\n');
}

export function buildPortalInviteWhatsAppMessage(params: {
  studentName: string;
  role: 'student' | 'parent';
  phone: string;
  code: string;
  portalUrl?: string;
  directLink?: string;
  senderPhone?: string;
}) {
  const roleLabel = params.role === 'parent' ? 'بوابة ولي الأمر' : 'بوابة الطالب الذكية';
  const mainOrigin =
    params.portalUrl ||
    (params.directLink && params.directLink.includes('/?')
      ? params.directLink.split('/?')[0]
      : params.directLink) ||
    '';
  return [
    `السلام عليكم ورحمة الله وبركاته ✨`,
    `مرحباً بكم في منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 التعليمية`,
    `تم اعتماد وتجهيز ${roleLabel} للطالب/ة: *${params.studentName}*`,
    params.phone ? `• رقم الواتساب المسجل: ${params.phone}` : '',
    params.senderPhone ? `• واتساب الأستاذ الرسمي: ${params.senderPhone}` : '',
    ``,
    `🔑 *كود التسجيل والدخول الخاص بك:*`,
    `${params.code}`,
    params.directLink ? `\n🔗 *رابط الدخول المباشر:*\n${params.directLink}` : '',
    ``,
    `━━━━━━━━━━━━━━━`,
    `📌 *شرح طريقة التسجيل والدخول (بطريقتين):*`,
    ``,
    `1️⃣ *الدخول عن طريق الرابط المباشر (الأسرع):*`,
    params.directLink
      ? `• اضغط على رابط الدخول المباشر أعلاه.`
      : mainOrigin
      ? `• افتح رابط المنصة: ${mainOrigin}`
      : `• افتح رابط المنصة المرسل إليك.`,
    `• سجّل الدخول بحساب Google (أو البريد الإلكتروني وكلمة المرور).`,
    `• ستفتح صفحتك الشخصية مباشرة تلقائياً دون الحاجة لكتابة الكود يدوياً.`,
    ``,
    `2️⃣ *الدخول عن طريق الكود الخاص:*`,
    mainOrigin ? `• افتح المنصة: ${mainOrigin}` : `• افتح رابط المنصة.`,
    `• سجّل الدخول بحساب Google أو بالبريد الإلكتروني.`,
    params.role === 'parent'
      ? `• اختر «بالهاتف + الكود»، وأدخل رقم الهاتف (${params.phone}) وكود التفعيل (${params.code}) ثم اضغط «دخول مباشر إلى صفحتي».`
      : `• اختر «دخول سريع بالكود فقط»، واكتب كودك (${params.code}) ثم اضغط «دخول مباشر إلى صفحتي».`,
    ``,
    `بالتوفيق والتفوق الدائم 🌟`,
  ]
    .filter((line) => line !== undefined && line !== null)
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export function buildDiplomaInviteWhatsAppMessage(params: {
  fullName: string;
  role?: 'member' | 'dept_admin' | 'track_admin' | 'course_admin';
  adminAccessMode?: 'scoped' | 'full_diploma_director';
  trackName?: string;
  departmentName?: string;
  cohortName?: string;
  phone?: string;
  senderPhone?: string;
  code: string;
  directLink: string;
  platformUrl?: string;
}): string {
  const roleLabel =
    params.role && params.role !== 'member' && params.adminAccessMode === 'full_diploma_director'
      ? 'مدير الدبلوم التربوي (صلاحيات كاملة داخل الدبلومة التربوية فقط)'
      : params.role === 'track_admin'
      ? 'مسؤول مسار'
      : params.role === 'dept_admin'
      ? 'مسؤول تخصص'
      : params.role === 'course_admin'
      ? 'مسؤول مقرر'
      : 'طالب الدبلومة التربوية';

  const trackAndDept = [params.trackName, params.departmentName].filter(Boolean).join(' — ');
  const mainOrigin =
    params.platformUrl ||
    (params.directLink.includes('/?') ? params.directLink.split('/?')[0] : params.directLink);

  return [
    `السلام عليكم ورحمة الله وبركاته 🌟`,
    `مرحباً أ/ ${params.fullName} في منظومة *الدبلومة التربوية* — منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 🎓`,
    ``,
    `✅ تم قبول تسجيلك وتفعيل حسابك كـ (*${roleLabel}*):`,
    trackAndDept ? `• المسار والتخصص: ${trackAndDept}` : '',
    params.cohortName ? `• الدفعة: ${params.cohortName}` : '',
    params.phone ? `• رقم الواتساب المسجل للاستقبال: ${params.phone}` : '',
    params.senderPhone ? `• واتساب الأستاذ للإرسال والاستفسار: ${params.senderPhone}` : '',
    ``,
    `🔑 *كود التسجيل الخاص بك:*`,
    `${params.code}`,
    ``,
    `🔗 *رابط التسجيل والدخول المباشر:*`,
    `${params.directLink}`,
    ``,
    `━━━━━━━━━━━━━━━`,
    `📌 *شرح طريقة التسجيل والدخول (بطريقتين):*`,
    ``,
    `1️⃣ *الدخول عن طريق الرابط المباشر (الأسرع):*`,
    `• اضغط على رابط الدخول المباشر أعلاه.`,
    `• سجّل الدخول بحساب Google (أو بالبريد الإلكتروني وكلمة المرور).`,
    `• ستفتح لك صفحتك في الدبلومة التربوية وتخصصك فوراً تلقائياً.`,
    ``,
    `2️⃣ *الدخول عن طريق الكود الخاص:*`,
    `• افتح رابط المنصة: ${mainOrigin}`,
    `• سجّل الدخول بحسابك ثم اختر تبويب «دعوة زميل الدبلومة».`,
    `• اكتب كود التسجيل (${params.code}) واضغط «انضمام إلى ركن الدبلومة التربوية».`,
    ``,
    `مع تمنياتنا بالتوفيق والتفوق الدائم 🌸`,
  ]
    .filter((line) => line !== undefined && line !== null)
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n');
}

export function buildDiplomaNeedsInfoWhatsAppMessage(params: {
  fullName: string;
  trackName?: string;
  departmentName?: string;
  adminNotes?: string;
  platformUrl?: string;
}): string {
  const trackAndDept = [params.trackName, params.departmentName].filter(Boolean).join(' — ');
  return [
    `السلام عليكم أ/ ${params.fullName} 👋`,
    `بخصوص طلب التحاقك بمنظومة *الدبلومة التربوية* — منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜${trackAndDept ? ` (${trackAndDept})` : ''}:`,
    `يرجى استكمال البيانات التالية حتى نتمكن من قبول طلبك وإصدار كود التفعيل الخاص بك فوراً:`,
    params.adminNotes ? `📝 *ملاحظة الإدارة:* ${params.adminNotes}` : '📝 يرجى تأكيد التخصص والدفعة أو المقررات المطلوبة.',
    params.platformUrl ? `رابط الدخول لتعديل الطلب: ${params.platformUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildDiplomaTopStudentWhatsAppMessage(params: {
  fullName: string;
  rank: number;
  departmentName?: string;
  points: number;
  avgScorePct?: number;
  badgeTitle?: string;
  platformUrl?: string;
}): string {
  const rankLabel =
    params.rank === 1 ? 'المركز الأول 🏆' : params.rank === 2 ? 'المركز الثاني 🥈' : params.rank === 3 ? 'المركز الثالث 🥉' : `المركز #${params.rank}`;
  return [
    `السلام عليكم ورحمة الله وبركاته 🌟`,
    `تهنئة قلبية خاصة من منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 — منظومة *الدبلومة التربوية* 🎓`,
    ``,
    `نتقدم بخالص التهنئة إلى أ/ *${params.fullName}* لحصوله على *${rankLabel}*`,
    params.departmentName ? `• التخصص: ${params.departmentName}` : '',
    `• إجمالي النقاط: ${params.points} نقطة`,
    typeof params.avgScorePct === 'number' ? `• متوسط النتائج: ${params.avgScorePct}%` : '',
    params.badgeTitle ? `• اللقب الممنوح: ${params.badgeTitle}` : '',
    ``,
    `تم توثيق التميز في لوحة الشرف وشهادات التقدير بالمنصة.`,
    params.platformUrl ? `رابط المنصة: ${params.platformUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildDiplomaExamAlertWhatsAppMessage(params: {
  examTitle: string;
  courseName: string;
  departmentName?: string;
  durationMinutes: number;
  questionsCount: number;
  openAt?: string;
  closeAt?: string;
  platformUrl?: string;
}): string {
  return [
    `السلام عليكم ورحمة الله وبركاته 📢`,
    `تنبيه *امتحان رسمي موقوت* — منظومة *الدبلومة التربوية* (منصة 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜)`,
    ``,
    `📝 *الامتحان:* ${params.examTitle}`,
    `📚 *المادة:* ${params.courseName}${params.departmentName ? ` — قسم (${params.departmentName})` : ''}`,
    `⏱️ *المدة المتاحة:* ${params.durationMinutes} دقيقة (${params.questionsCount} سؤال)`,
    params.openAt ? `🟢 يبدأ في: ${new Date(params.openAt).toLocaleString('ar-EG')}` : '',
    params.closeAt ? `🔴 يغلق في: ${new Date(params.closeAt).toLocaleString('ar-EG')}` : '',
    ``,
    `يرجى الدخول الآن إلى قسم «الامتحانات وبنك الأسئلة» قبل انتهاء الموعد المحدد.`,
    params.platformUrl ? `رابط الدخول المباشر: ${params.platformUrl}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildUnifiedParentReportMessage(params: {
  parentName?: string;
  studentName: string;
  grade: string;
  subjects: string[];
  attendancePresent: number;
  attendanceTotal: number;
  attendancePct: number;
  examAveragePct: number;
  examCount: number;
  homeworkSubmittedCount: number;
  videoCompletedCount?: number;
  videoTotalCount?: number;
  excellencePoints: number;
  totalPaid: number;
  monthlyFee: number;
  followUpPlan?: string;
  senderPhone?: string;
}): string {
  const greeting = params.parentName ? `السلام عليكم أ/ ${params.parentName}` : 'السلام عليكم ورحمة الله وبركاته';
  const remaining = Math.max(0, params.monthlyFee - params.totalPaid);
  return [
    `${greeting} 🌟`,
    `*التقرير الأكاديمي والمالي الشامل — منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜*`,
    ``,
    `👤 *الطالب/ة:* ${params.studentName}`,
    `🎓 *الصف الدراسي:* ${params.grade}`,
    params.subjects.length > 0 ? `📚 *المواد:* ${params.subjects.join(' · ')}` : '',
    `━━━━━━━━━━━━━━━`,
    `✅ *الانتظام والحضور:* ${params.attendancePresent} من ${params.attendanceTotal} حصة (${params.attendancePct}%)`,
    `📝 *متوسط الامتحانات:* ${params.examAveragePct}% (عدد ${params.examCount} اختبار)`,
    `📓 *الواجبات المنجزة:* ${params.homeworkSubmittedCount} واجب`,
    typeof params.videoTotalCount === 'number' && params.videoTotalCount > 0
      ? `🎬 *حصص الفيديو المكتملة:* ${params.videoCompletedCount || 0} من ${params.videoTotalCount}`
      : '',
    `⭐ *نقاط التميز:* ${params.excellencePoints} نقطة`,
    `💳 *الموقف المالي:* المدفوع ${params.totalPaid} ج.م / الاشتراك ${params.monthlyFee} ج.م${remaining > 0 ? ` (متبقي ${remaining} ج.م)` : ' (خالص ✅)'}`,
    params.followUpPlan ? `━━━━━━━━━━━━━━━\n📌 *خطة المتابعة:* ${params.followUpPlan}` : '',
    ``,
    params.senderPhone ? `للتواصل مع المعلم: ${params.senderPhone}` : '',
    `شكراً لثقتكم وحرصكم الدائم على تفوق أبنائنا 🌸`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildTransferReceiptConfirmationWhatsAppMessage(params: {
  parentName?: string;
  studentName: string;
  amount: number;
  monthKey: string;
  methodLabel: string;
  receiptCode: string;
}): string {
  const greeting = params.parentName ? `السلام عليكم أ/ ${params.parentName}` : 'السلام عليكم ورحمة الله وبركاته';
  return [
    `${greeting} ✅`,
    `تم تأكيد استلام التحويل المالي بنجاح وإصدار إيصال إلكتروني معتمد من منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜:`,
    `• الطالب/ة: ${params.studentName}`,
    `• شهر الاشتراك: ${params.monthKey}`,
    `• المبلغ المستلم: ${params.amount} ج.م`,
    `• وسيلة الدفع: ${params.methodLabel}`,
    `• كود الإيصال المرجعي: ${params.receiptCode}`,
    ``,
    `يمكنكم تحميل وطباعة الإيصال الإلكتروني في أي وقت من بوابة الطالب/ولي الأمر.`,
  ].join('\n');
}
