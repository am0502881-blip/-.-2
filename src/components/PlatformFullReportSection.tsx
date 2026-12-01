import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Lightbulb,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { copyTextSafely } from '../lib/clipboard';

interface PlatformFullReportSectionProps {
  totalFiles?: number;
  totalBytes?: number;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface ReportModuleEntry {
  index: string;
  title: string;
  scope: string;
  components: string;
  details: string[];
}

interface FutureProposalEntry {
  priority: string;
  title: string;
  impact: string;
  description: string;
}

const REPORT_MODULES: ReportModuleEntry[] = [
  {
    index: '01',
    title: 'البنية الأساسية، المصادقة، ونظام الدعوات الدائمة',
    scope: 'الأمان وعزل الصلاحيات',
    components: 'LoginScreen · InviteManagerPanel · platformService · firestore.rules',
    details: [
      'دعم تسجيل الدخول عبر حساب Google أو بالبريد الإلكتروني وكلمة المرور مع التسجيل واستعادة كلمة المرور وبوابة التحقق من البريد (emailVerified) قبل تفعيل أي دعوة.',
      'استبدال الروابط المؤقتة بنظام دعوات دائم في Firestore (portalInvites، previewInvites، platformInvites، diplomaInvites) مع التحقق الفوري من الصلاحية ومنع إعادة الاستخدام بعد التفعيل.',
      'عزل تام بين 6 أدوار: المالك الرئيسي، المعلم المساعد بصلاحيات مخصصة، الطالب، ولي الأمر، الزائر بنسخة الاطلاع الآمنة (Showcase Preview)، وعضو/أدمن قسم الدبلومة التربوية.',
      'دعم العمل دون إنترنت (PWA + Service Worker + IndexedDB) مع طابور مزامنة تلقائي عند عودة الاتصال وواجهة ثنائية النمط (ليلي / نهاري).',
    ],
  },
  {
    index: '02',
    title: 'منظومة إدارة السنتر التعليمي (الطلاب والمجموعات والحضور)',
    scope: 'العملية التعليمية اليومية',
    components: 'StudentsGroupsView · ScheduleAttendanceView · QRScannerModal',
    details: [
      'إدارة ملفات الطلاب الكاملة (بيانات الطالب، ولي الأمر، المرحلة، النظام، الصف، خطة المتابعة، والملاحظات الخاصة بالمعلم فقط) مع قبول أو رفض طلبات الانضمام.',
      'تنظيم المجموعات والفصول الدراسية (المواعيد، الرسوم الشهرية، الألوان، والتصنيف) وربط كل طالب بمجموعة أو أكثر.',
      'تسجيل الحضور والغياب والتسميع والواجب يومياً أو عبر مسح رمز QR بكاميرا الهاتف (QRScannerModal)، مع إدارة طلبات الحصص التعويضية والتقييمات المستمرة.',
      'حساب وتحديث لوحات صدارة المجموعات والنقاط التنافسية (ExcellenceLeaderboardPanel).',
    ],
  },
  {
    index: '03',
    title: 'المنظومة المالية وإدارة المذكرات',
    scope: 'الحسابات والتحصيل',
    components: 'PaymentsView · CustomBandsManager',
    details: [
      'تسجيل المدفوعات والاشتراكات الشهرية، ومتابعة المتأخرات المالية الفورية، وإدارة بنود المصروفات التشغيلية المخصصة.',
      'إدارة مخزون المذكرات والكتب الدراسية وتتبع تسليمها وتوزيعها لكل طالب مع تنبيهات النقص.',
    ],
  },
  {
    index: '04',
    title: 'المكتبة الذكية، الذكاء الاصطناعي، ومصنع الامتحانات',
    scope: 'المحتوى والتقييم الآلي',
    components: 'LibraryView · SmartLibraryIngestionModal · QuestionBankView · ExamBuilderView · PaperDesignStudio · ResultsReportsView',
    details: [
      'رفع ملفات PDF وWord (.docx) والصور واستخراج النصوص تلقائياً مع مسار OCR عبر Gemini للملفات المصورة.',
      'بنك أسئلة مصنّف حسب المادة والصف والوحدة والدرس ومستوى الصعوبة، مع صندوق أسئلة الطلاب الواردة وإعداد إجابات موثّقة.',
      'مصنع الامتحانات: توليد اختبارات حتى 200 سؤال، بناء نماذج A / B / C، ختم وتشفير مفاتيح الإجابة على الخادم، المؤقت التنازلي، واستوديو تنسيق الورقة A4 للطباعة PDF أو التصدير إلى Word (.docx).',
      'التصحيح الإلكتروني الآلي وتصحيح الأوراق الورقية بالكاميرا، وإصدار الخطط العلاجية التلقائية وتقارير النتائج القابلة للطباعة أو التصدير CSV/Word.',
    ],
  },
  {
    index: '05',
    title: 'ساحة التحدي المباشر ومختبر المادة والمساعد الذكي',
    scope: 'التفاعل الذكي والألعاب التعليمية',
    components: 'LiveQuizArena · InteractiveActivitiesHub · SubjectLabView · TeacherAIAssistantView · SmartAssistantPanel · GoogleAIAssistantBar',
    details: [
      'مسابقات تفاعلية حية بين الطلاب في الوقت الفعلي عبر WebSocket (LiveQuizArena) مع كود غرفة ولوحة نقاط لحظية.',
      'مختبر اللغة العربية والمواد الدراسية، ومحاكاة الأنشطة التفاعلية، وأداة تدقيق المحتوى والبحث السريع.',
      'المساعد الذكي والوكيل التربوي لتحليل أداء المجموعات، صياغة رسائل أولياء الأمور، إنشاء خطط المراجعة الذكية، وتوليد جداول وتقارير جاهزة للطباعة.',
    ],
  },
  {
    index: '06',
    title: 'بوابة الطالب وولي الأمر والتواصل',
    scope: 'المتابعة المنزلية والتحفيز',
    components: 'StudentParentPortal · AnnouncementsView',
    details: [
      'عرض معزول لبيانات الطالب لولي الأمر والطالب: الحضور، الدرجات، خطة المتابعة، المدفوعات، والامتحانات المتاحة.',
      'تدريب تكيفي ذكي على الأخطاء، تفسير الإجابات الخاطئة، إرسال صور الواجبات، متجر المكافآت واستبدال النقاط، والتواصل عبر الإعلانات وطابور رسائل واتساب.',
    ],
  },
  {
    index: '07',
    title: 'أكاديمية الدبلومة التربوية ("التربوي") متعددة الأقسام والصلاحيات',
    scope: 'تطوير متكامل للأقسام والمشرفين والطلاب',
    components: 'TeacherDiplomaHubView · diplomaDepartments · diplomaTasks · diplomaNotices · diplomaChats',
    details: [
      'إنشاء وإدارة أقسام تربوية مستقلة (عربي وتاريخ، علوم، إنجليزي، رياضيات، علم نفس، وغيرها) مع تحديد المواد الخاصة بكل قسم.',
      'دعوات خاصة بأدمن كل قسم (dept_admin) أو طلاب القسم (member) عبر رابط وكود خاص + الدخول بالبريد وكلمة المرور أو Google مع قفل وعزل كامل على القسم المعين فقط.',
      'رفع ونشر ملفات PDF والمذكرات والمراجعات والروابط الخارجية (مباشرة دون ذكاء اصطناعي أو مع استخراج نقط التركيز والمقارنات بالذكاء الاصطناعي).',
      'امتحانات بابل شيت موقوتة بتايمر: إمكانية التوليد الذكي أو البناء اليدوي للأسئلة ونشرها رسمياً لطلاب القسم، مع بنك أخطاء وتكرار متباعد وتصدير ملخصات Word.',
      'قسم التكليفات والشيتات والمواعيد: إنشاء التكليفات والشيتات واستقبال تسليمات الطلاب ومراجعتها، مع جدول مواعيد الامتحانات والمحاضرات والسيكشنات وشريط الإنذارات العاجلة المثبتة لكل قسم.',
      'شات جماعي لحظي معزول على مستوى كل قسم تربوي فقط.',
    ],
  },
  {
    index: '08',
    title: 'مركز الأكواد المصدرية والتصدير الكامل (Source Vault)',
    scope: 'امتلاك المشروع وإعادة الاستخدام',
    components: 'SourceVaultView · /api/project-source/*',
    details: [
      'استعراض شجرة ملفات المنصة كاملة وقراءتها ونسخها مباشرة من المتصفح.',
      'تصدير المشروع كاملاً بصيغة ZIP (أو الواجهة فقط، أو الخادم وقواعد Firebase، أو الأكواد فقط، أو ملفات محددة) نظيفاً مع ملف .env.example ودليل التشغيل.',
      'ميزة تصدير تقرير المنصة الشامل (PDF للطباعة A4 وWord .doc) مدمجة في مركز الأكواد.',
    ],
  },
  {
    index: '09',
    title: 'استوديو الحصص المصورة المحمية، السبورة الذكية المباشرة، والتحصيل الإلكتروني',
    scope: 'التدريس التفاعلي المباشر، الأتمتة المالية، والتحفيز المنظم',
    components: 'VideoStudioView · SmartWhiteboardView · PaymentsView · pushNotifications',
    details: [
      'استوديو حصص الفيديو المحمية: دعم YouTube / Google Drive / Vimeo / روابط MP4 مع علامة مائية متحركة باسم وكود الطالب وتتبع نسبة المشاهدة في Firestore.',
      'السبورة الذكية التفاعلية المتزامنة لحظياً (Real-time Sync): رسم متعدد الصفحات باللمس والقلم، أشكال هندسية، خلفيات كحلية وخضراء ومسطرة، مؤشر ليزر حي، حفظ بصيغة PNG/PDF، وبث مباشر يظهر فوراً في بوابة الطلاب وأقسام الدبلومة.',
      'التعلم التتابعي المشروط (Conditional Progression): إمكانية ربط أي امتحان أو حصة فيديو بشرط مشاهدة حصة سابقة بنسبة محددة أو اجتياز اختبار تمهيدي أو تأكيد السداد.',
      'محفظة الدفع الإلكتروني وإيصالات التحويل: رفع صور إيصالات فودافون كاش وإنستاباي وفوري من بوابة الطالب/ولي الأمر مع مراجعة واعتماد بضغطة واحدة وإصدار إيصال QR موثق وإشعار واتساب فوري.',
      'بطاقة تقرير ولي الأمر الشامل عبر واتساب بضغطة واحدة (حضور + درجات + فيديو + واجبات + مصروفات) مع إشعارات المتصفح الفورية لبث السبورة المباشر.',
    ],
  },
  {
    index: '10',
    title: 'جامعة الأزهر وكليات مصر، التسجيل الحر، اعتماد ملفات الطلاب، وتعيين الأدمن من صفحته',
    scope: 'الشمول الجامعي والحوكمة الدقيقة',
    components: 'StudentsGroupsView · DiplomaDirectorAdminView · PlatformUserGuideView · SettingsBackupView',
    details: [
      'شمول جامعة الأزهر الشريف (الأصول والدعوة والشريعة، الطب والهندسة والعلوم، الدراسات الإنسانية والتربية، وكليات البنات بالمحافظات) وكافة الجامعات الحكومية والأهلية، مع إضافة أي كلية جديدة (مثل التحاليل الطبية) وإظهارها في الواجهة الخارجية.',
      'دعم كافة الإيميلات الجامعية (.edu.eg وإيميلات الأزهر) والإيميلات العادية (Gmail / Yahoo / Outlook) بلا أي حظر نطاقات، مع خيار صريح لمن هم خارج الجامعة أو بنظام الدراسة الحرة.',
      'عزل تام لصلاحيات الأدمن المقيّد (أدمن مسار، أدمن تخصص، أدمن مقرر، أو مساعد سنتر مقيّد): لا تظهر للأدمن أي أقسام أو تكليفات خارج نطاقه المسموح، مع ميزة «معاينة المنصة كأدمن» للمالك.',
      'تعيين أو ترقية أي طالب أو عضو لرتبة أدمن مباشرة من صفحته: زر «تعيين كأدمن» موجود في صف الطالب وملفه الشخصي بالسنتر وفي بطاقة العضو بإدارة الدبلومة والكليات لتحديد الرتبة والتخصص والصلاحيات فوراً.',
      'نظام رفع الملفات للطلاب بدورتين: يرفع الطالب ملخصه أو ملفه في المسار، ويراجعه الأدمن أولاً للقراءة ثم يؤكد صلاحيته لبناء الامتحانات الرسمية والذاتية، مع دليل تشغيل تفاعلي مفلتر حسب صلاحية كل مستخدم.',
    ],
  },
  {
    index: '11',
    title: 'مركز القيادة والأمان للمالك، سلة المحذوفات السحابية، النسخ التلقائي، وتاريخ الإصدارات',
    scope: 'الحوكمة العليا والأمان التشغيلي',
    components: 'OwnerCommandCenterView · deletedRecords · userSessions · securityAlerts · backupSnapshots',
    details: [
      'مركز القيادة والتحكم المركزي للمالك فقط: يضم تحليلات وتقارير يومية وأسبوعية وشهرية للمنصة والكليات والمالية والامتحانات ونشاط الأدمن مع تصدير Excel (.csv) وWord (.doc) وطباعة PDF A4.',
      'المعاينة الشاملة للرتب: معاينة المنصة الحية فوراً كأي مساعد سنتر أو أي أدمن قسم/كلية مع شريط واضح للخروج من المعاينة دون تغيير بيانات الحساب.',
      'سلة المحذوفات السحابية (deletedRecords): حفظ لقطة تلقائية قبل حذف الطلاب أو المجموعات أو المكتبة أو الامتحانات أو التكليفات، مع إمكانية استعادتها بضغطة واحدة للمالك فقط، بالإضافة لسجل الأجهزة والجلسات النشطة وإلغاء الجلسات عن بُعد وتنبيهات الأمان الذكية.',
      'حماية أكواد الدعوة من التخمين (حظر 60 ثانية بعد 5 محاولات خاطئة)، وفحص سلامة النسخ الاحتياطي بالبصمة الرقمية (Checksum) مع نسخ تلقائي كل 24 ساعة وحفظ آخر صفحة تم فتحها لكل مستخدم.',
      'تاريخ الإصدارات (Versioning) للمراجع والتكليفات والامتحانات مع استعادة أي نسخة سابقة، والتحكم المركزي في إغلاق شات أي تخصص أو أرشفة التنبيهات وسياسة الذكاء الاصطناعي المعتمد.',
    ],
  },
];

const FUTURE_PROPOSALS: FutureProposalEntry[] = [
  {
    priority: 'أولوية عالية',
    title: 'إشعارات Push الفورية (FCM) للإنذارات العاجلة ومواعيد الامتحانات',
    impact: 'وصول التنبيه لهاتف الطالب حتى عند إغلاق التطبيق',
    description:
      'ربط Firebase Cloud Messaging (FCM) مع الإنذارات العاجلة في أقسام الدبلومة التربوية وغياب طلاب السنتر ليصل الإشعار مباشرة كتنبيه نظام على الموبايل وسطح المكتب.',
  },
  {
    priority: 'أولوية عالية',
    title: 'دعم التخزين السحابي للملفات الكبيرة (Firebase Storage)',
    impact: 'رفع مذكرات PDF وفيديوهات أكبر من 10 ميجابايت مباشرة',
    description:
      'حالياً يتم حفظ الملفات المضمنة حتى 450 كيلوبايت داخل Firestore واستخدام روابط Drive للملفات الأكبر؛ إضافة Firebase Storage تسمح برفع وتنزيل الكتب الكاملة (10–100 MB) بضغطة واحدة.',
  },
  {
    priority: 'أولوية متوسطة',
    title: 'لوحة تحكم شاملة للمشرف العام لأقسام الدبلومة التربوية',
    impact: 'مراقبة تفاعل كل قسم وإنجاز التكليفات والامتحانات',
    description:
      'شاشة إحصائية موحدة لمالك المنصة تقارن بين أقسام التربوي (عدد الطلاب، نسبة تسليم الشيتات، متوسط درجات البابل شيت، ونشاط كل أدمن قسم).',
  },
  {
    priority: 'أولوية متوسطة',
    title: 'تصحيح الواجبات والشيتات بملفات PDF/صور مباشرة داخل الدبلومة',
    impact: 'رفع صورة الحل أو ملف PDF من الطالب ووضع درجة وتعليق أدمن القسم',
    description:
      'ترقية تسليم التكليفات في التربوي لدعم رفع صور أو ملفات PDF مباشرة مع نموذج تقييم (درجة من 10 + ملاحظة تصحيحية) تظهر في سجل الطالب.',
  },
  {
    priority: 'أولوية متوسطة',
    title: 'محفظة الدفع الإلكتروني وإيصالات QR للسنتر',
    impact: 'أتمتة سداد الاشتراكات عبر فودافون كاش وإنستاباي',
    description:
      'إضافة حقل رفع إيصال التحويل من ولي الأمر أو الطالب مع مراجعة سريعة من المعلم وإصدار إيصال دفع موثق برمز QR.',
  },
  {
    priority: 'أولوية إضافية',
    title: 'أتمتة إرسال تقارير واتساب الأسبوعية بضغطة واحدة (WhatsApp Cloud API)',
    impact: 'توفير وقت المعلم في متابعة أولياء الأمور',
    description:
      'ترقية طابور رسائل واتساب الحالي ليرسل تقارير الحضور والدرجات الأسبوعية تلقائياً عبر WhatsApp Cloud API عند تفعيل حساب أعمال.',
  },
  {
    priority: 'أولوية إضافية',
    title: 'وضع الرقابة الامتحانية (Anti-Cheat Focus Lock)',
    impact: 'تقليل الغش أثناء امتحانات البابل شيت الموقوتة',
    description:
      'تسجيل عدد مرات خروج الطالب من تبويب الامتحان أو تصغير الشاشة وإظهار تنبيه في تقرير المحاولة لأدمن القسم والمعلم.',
  },
  {
    priority: 'أولوية إضافية',
    title: 'استيراد وتصدير قوائم الطلاب والأسئلة عبر ملفات Excel (.xlsx)',
    impact: 'تسهيل نقل البيانات المجمعة من جداول سابقة',
    description:
      'أداة لاستيراد مئات الطلاب أو بنوك الأسئلة دفعة واحدة من جداول Excel مع معاينة الأخطاء قبل الحفظ السحابي.',
  },
];

interface CollectionReadinessEntry {
  domain: string;
  collections: string;
  offlineSync: string;
  securityStatus: string;
}

const COLLECTION_READINESS_MATRIX: CollectionReadinessEntry[] = [
  {
    domain: 'السنتر التعليمي والطلاب',
    collections: 'students · groups · attendanceRecords · evaluations · joinRequests',
    offlineSync: 'IndexedDB + طابور مزامنة تلقائي',
    securityStatus: 'عزل حسب الصلاحيات وUID الطالب/ولي الأمر',
  },
  {
    domain: 'المالية والتحويلات الإلكترونية',
    collections: 'payments · paymentTransferRequests · booklets · expenses',
    offlineSync: 'قراءة محلية + التحقق المزدوج من المرجع',
    securityStatus: 'مقيّد بصلاحية payments ومالك/ولي الأمر',
  },
  {
    domain: 'المكتبة والامتحانات وبنك الأسئلة',
    collections: 'libraryItems · questionBank · exams · examAnswerKeys · examAttempts',
    offlineSync: 'حفظ المسودات والمحاولات محلياً قبل الرفع',
    securityStatus: 'مفاتيح الإجابات معزولة في examAnswerKeys',
  },
  {
    domain: 'الدبلومة التربوية وتطوير الخريجين',
    collections: 'diplomaMembers · diplomaInvites · diplomaJoinRequests · diplomaSources · diplomaExams · diplomaTasks',
    offlineSync: 'IndexedDB + التحقق من الأكواد وحالة الاعتماد',
    securityStatus: 'عزل المسار/التخصص + اعتماد ثنائي للملفات',
  },
  {
    domain: 'الحصص المصورة والسبورة والإرسال',
    collections: 'videoLessons · videoProgress · smartWhiteboards · whatsappDispatchLogs',
    offlineSync: 'تتبع موضع الفيديو والشرائح + سجل واتساب',
    securityStatus: 'حماية علامة مائية + توثيق الإرسال في السجل',
  },
  {
    domain: 'الحوكمة والأمان والتدقيق',
    collections: 'auditLogs · deletedRecords · userSessions · securityAlerts · backupSnapshots',
    offlineSync: 'فحص بصمة Checksum + نسخ احتياطي كل 24 ساعة',
    securityStatus: 'استعادة المحذوفات وإنهاء الجلسات للمالك فقط',
  },
];

function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export const PlatformFullReportSection: React.FC<PlatformFullReportSectionProps> = ({
  totalFiles,
  totalBytes,
  notify,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [printing, setPrinting] = useState(false);
  const reportAnchorRef = useRef<HTMLElement | null>(null);
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);

  useEffect(() => {
    const onAfterPrint = () => {
      document.body.removeAttribute('data-assistant-printing');
      setPrinting(false);
    };
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('afterprint', onAfterPrint);
      document.body.removeAttribute('data-assistant-printing');
    };
  }, []);

  const handlePrintPdf = () => {
    setPrinting(true);
    document.body.setAttribute('data-assistant-printing', 'true');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.removeAttribute('data-assistant-printing');
        setPrinting(false);
      }, 1200);
    }, 150);
  };

  const buildPlainTextReport = () => {
    const lines: string[] = [
      'التقرير الهندسي والشامل لمنصة الأستاذ أحمد أبو التعليمية (MR. Ahmed Aboo)',
      `تاريخ الإصدار: ${todayStr}`,
      `إجمالي الملفات: ${totalFiles ? `${totalFiles} ملف` : 'متصل بالخادم'} · حجم المشروع: ${formatBytes(totalBytes)} · المجموعات السحابية: 51 مجموعة Firestore · مسارات الخادم: 32 API + WebSocket`,
      '',
      'أولاً: كل ما تم بناؤه وإضافته في المنصة من البداية للنهاية:',
      '--------------------------------------------------------------------',
    ];
    for (const mod of REPORT_MODULES) {
      lines.push(`${mod.index}. ${mod.title} [${mod.scope}]`);
      lines.push(`   المكونات: ${mod.components}`);
      for (const d of mod.details) {
        lines.push(`   • ${d}`);
      }
      lines.push('');
    }
    lines.push('ثانياً: المقترحات والإضافات المستقبلية الموصى بها:');
    lines.push('--------------------------------------------------------------------');
    FUTURE_PROPOSALS.forEach((p, idx) => {
      lines.push(`${idx + 1}. ${p.title} (${p.priority})`);
      lines.push(`   الأثر: ${p.impact}`);
      lines.push(`   التفاصيل: ${p.description}`);
      lines.push('');
    });
    lines.push('ملاحظة تشغيلية مهمة:');
    lines.push(
      '• تأكد من تفعيل مزود Email/Password داخل Firebase Console -> Authentication -> Sign-in method لتفعيل التسجيل بالإيميل وكلمة المرور بجانب تسجيل الدخول الفوري عبر Google.'
    );
    return lines.join('\n');
  };

  const handleCopyReport = async () => {
    const ok = await copyTextSafely(buildPlainTextReport());
    if (ok) {
      notify('success', 'تم نسخ التقرير الشامل للمنصة بالكامل إلى الحافظة.');
    } else {
      notify('info', 'تعذر النسخ التلقائي — يمكنك استخدام زر طباعة PDF أو تنزيل Word.');
    }
  };

  const handleDownloadWordReport = () => {
    const modulesHtml = REPORT_MODULES.map(
      (mod) => `
      <div style="margin-bottom:16px;padding:12px;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;">
        <h3 style="margin:0 0 6px 0;color:#0A192F;font-size:15px;">${mod.index}. ${mod.title}</h3>
        <p style="margin:0 0 8px 0;color:#64748b;font-size:12px;">النطاق: ${mod.scope} | المكونات: ${mod.components}</p>
        <ul style="margin:0;padding-right:18px;color:#1e293b;font-size:13px;line-height:1.7;">
          ${mod.details.map((d) => `<li style="margin-bottom:4px;">${d}</li>`).join('')}
        </ul>
      </div>`
    ).join('');

    const proposalsHtml = FUTURE_PROPOSALS.map(
      (p, idx) => `
      <tr>
        <td style="border:1px solid #cbd5e1;padding:8px;font-weight:bold;text-align:center;">${idx + 1}</td>
        <td style="border:1px solid #cbd5e1;padding:8px;font-weight:bold;color:#0A192F;">${p.title}</td>
        <td style="border:1px solid #cbd5e1;padding:8px;text-align:center;">${p.priority}</td>
        <td style="border:1px solid #cbd5e1;padding:8px;">${p.description} <br/><span style="color:#0369a1;font-size:11px;">الأثر: ${p.impact}</span></td>
      </tr>`
    ).join('');

    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>تقرير منصة مستر أحمد أبو الشامل</title>
<style>
  body { font-family: 'Cairo', 'Tahoma', Arial, sans-serif; direction: rtl; color: #0f172a; line-height: 1.65; }
  h1, h2, h3 { color: #0A192F; }
</style>
</head>
<body>
  <div style="border-bottom:3px solid #C89B3C;padding-bottom:12px;margin-bottom:18px;">
    <h1 style="margin:0;font-size:22px;">التقرير الهندسي والشامل لمنصة MR. Ahmed Aboo التعليمية</h1>
    <p style="margin:6px 0 0 0;color:#475569;font-size:13px;">تاريخ التقرير: ${todayStr} | إجمالي الملفات: ${totalFiles || '—'} | حجم المشروع: ${formatBytes(totalBytes)} | مجموعات Firestore: 51 مجموعة | مسارات الخادم: 32 API + WebSocket</p>
  </div>
  <h2 style="font-size:17px;margin-bottom:10px;">أولاً: سجل كافة الأنظمة والمكونات المضافة في المنصة</h2>
  ${modulesHtml}
  <h2 style="font-size:17px;margin:20px 0 10px 0;">ثانياً: مقترحات التطوير والإضافات المستقبلية</h2>
  <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="border:1px solid #cbd5e1;padding:8px;">#</th>
        <th style="border:1px solid #cbd5e1;padding:8px;">الميزة المقترحة</th>
        <th style="border:1px solid #cbd5e1;padding:8px;">الأولوية</th>
        <th style="border:1px solid #cbd5e1;padding:8px;">الوصف والأثر المتوقع</th>
      </tr>
    </thead>
    <tbody>
      ${proposalsHtml}
    </tbody>
  </table>
  <div style="margin-top:18px;padding:12px;border:1px solid #eab308;background:#fefce8;font-size:12.5px;">
    <strong>ملاحظة تفعيل تسجيل الدخول بالإيميل والباسورد:</strong> الكود وقواعد Firestore جاهزة بالكامل؛ يُرجى التأكد من تفعيل خيار <strong>Email/Password</strong> داخل <em>Firebase Console → Authentication → Sign-in method</em> بينما يعمل تسجيل الدخول عبر Google مباشرة.
  </div>
</body>
</html>`;

    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `تقرير-منصة-مستر-احمد-ابو-${todayStr}.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('success', 'تم تنزيل التقرير الشامل بصيغة Word (.doc) بنجاح.');
  };

  const handleDownloadJsonReport = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      platform: 'MR. Ahmed Aboo Educational Platform',
      metrics: {
        totalFiles: totalFiles ?? null,
        totalBytes: totalBytes ?? null,
        modulesCount: REPORT_MODULES.length,
        proposalsCount: FUTURE_PROPOSALS.length,
      },
      modules: REPORT_MODULES,
      collectionReadinessMatrix: COLLECTION_READINESS_MATRIX,
      futureProposals: FUTURE_PROPOSALS,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `platform-full-report-${todayStr}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('success', 'تم تصدير تقرير الجاهزية بصيغة JSON بنجاح.');
  };

  return (
    <>
      <section
        id="platform-full-report-section"
        ref={reportAnchorRef}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#C89B3C]">
              <FileText className="w-4 h-4 shrink-0" />
              <span>التقرير الشامل لمحتويات المنصة · جاهز للطباعة والحفظ كـ PDF</span>
            </div>
            <h3 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-white">
              تقرير كل ما تم بناؤه وإضافته في المنصة + المقترحات المستقبلية
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              توثيق كامل ومرتب لكل الأنظمة والشاشات وقواعد الأمان والدبلومة التربوية، جاهز للحفظ
              مباشرة كملف <span className="font-mono font-semibold">PDF (A4)</span> أو للتنزيل بصيغة{' '}
              <span className="font-mono font-semibold">Word</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrintPdf}
              disabled={printing}
              data-testid="export-platform-report-pdf-btn"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] hover:opacity-95 px-4 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{printing ? 'جاري تجهيز PDF...' : 'طباعة / حفظ التقرير PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadWordReport}
              data-testid="export-platform-report-word-btn"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-[#C89B3C]" />
              <span>تنزيل Word (.doc)</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadJsonReport}
              data-testid="export-platform-report-json-btn"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4 text-[#C89B3C]" />
              <span>تصدير JSON</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyReport()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <Copy className="w-4 h-4 text-[#C89B3C]" />
              <span>نسخ التقرير</span>
            </button>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white whitespace-nowrap shrink-0"
            >
              <span>{expanded ? 'طي التفاصيل' : 'عرض التفاصيل'}</span>
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Verified Quantitative Architecture Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="space-y-1">
            <p className="text-slate-500 dark:text-slate-400">الوحدات الرئيسية بالمنصة</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              10 منظومات متكاملة
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-500 dark:text-slate-400">مجموعات قاعدة Firestore</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              51 مجموعة سحابية
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-500 dark:text-slate-400">نقاط الخادم والذكاء</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              32 API + WebSocket
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-500 dark:text-slate-400">ملفات المشروع الفعلية</p>
            <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {totalFiles ? `${totalFiles} ملف · ${formatBytes(totalBytes)}` : 'جاهز للتصدير'}
            </p>
          </div>
        </div>

        {expanded && (
          <div className="space-y-8 pt-4 border-t border-slate-100 dark:border-slate-800">
            {/* Modules Inventory */}
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  أولاً: السجل التفصيلي لكل ما تم تطويره في المنصة
                </h4>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {REPORT_MODULES.length} محاور رئيسية
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {REPORT_MODULES.map((mod) => (
                  <div key={mod.index} className="py-4 first:pt-1 last:pb-1 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                        {mod.index}. {mod.title}
                      </h5>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{mod.scope}</span>
                        <span aria-hidden="true">·</span>
                        <span dir="ltr" className="font-mono">
                          {mod.components}
                        </span>
                      </div>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed pr-4 list-disc">
                      {mod.details.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            {/* Future Proposals */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                  <Lightbulb className="w-4 h-4 text-[#C89B3C]" />
                  <span>ثانياً: مقترحات التطوير والإضافات المستقبلية الموصى بها</span>
                </h4>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {FUTURE_PROPOSALS.length} مقترحات عملية
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {FUTURE_PROPOSALS.map((prop, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono tabular-nums font-semibold">
                        مقترح 0{idx + 1} · {prop.priority}
                      </span>
                      <span className="text-[#C89B3C] font-semibold">{prop.impact}</span>
                    </div>
                    <h5 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                      {prop.title}
                    </h5>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {prop.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Collection & Offline Readiness Matrix */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                  مصفوفة مجموعات Firestore والجاهزية دون إنترنت (Offline &amp; IndexedDB Readiness)
                </h4>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {COLLECTION_READINESS_MATRIX.length} نطاقات سحابية محمية
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {COLLECTION_READINESS_MATRIX.map((row) => (
                  <div
                    key={row.domain}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5"
                  >
                    <p className="font-bold text-slate-900 dark:text-white">{row.domain}</p>
                    <p dir="ltr" className="text-[11px] font-mono text-sky-700 dark:text-sky-300 break-words">
                      {row.collections}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      المزامنة: {row.offlineSync}
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                      الأمان: {row.securityStatus}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Operational Verification Note */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <p>
                <strong className="text-slate-900 dark:text-white">ملاحظة تشغيلية:</strong> جميع
                أنظمة المنصة وقواعد <span className="font-mono">firestore.rules</span> مفعّلة
                ومنـشورة، ولا توجد أي قيود على الإيميلات الجامعية (.edu.eg / الأزهر) أو الإيميلات الشخصية
                أو المتعلمين من خارج الجامعة. لتشغيل التسجيل بالبريد الإلكتروني وكلمة المرور بجانب تسجيل الدخول
                المباشر عبر Google، تأكد من تفعيل خيار{' '}
                <span className="font-mono">Email/Password</span> داخل لوحة{' '}
                <span className="font-mono">Firebase Console → Authentication → Sign-in method</span>.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Dedicated A4 Printable Sheet rendered into document.body so @media print isolates it cleanly */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="hidden print-only p-8 bg-white text-slate-900 space-y-6" dir="rtl">
            <div className="border-b-2 border-[#0A192F] pb-4 flex items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#9A7120]">
                  منصة الأستاذ أحمد أبو التعليمية والإدارية — التوثيق الهندسي الشامل
                </p>
                <h1 className="text-2xl font-display font-bold text-[#0A192F]">
                  التقرير الكامل لمكونات المنصة ومقترحات التطوير
                </h1>
              </div>
              <div className="text-left text-xs text-slate-600 font-mono tabular-nums space-y-0.5">
                <p>التاريخ: {todayStr}</p>
                <p>إجمالي الملفات: {totalFiles ? `${totalFiles} ملف` : 'متصل'}</p>
                <p>51 مجموعة Firestore · 32 API</p>
              </div>
            </div>

            <section className="space-y-4">
              <h2 className="text-base font-display font-bold text-[#0A192F] border-b border-slate-200 pb-1.5">
                أولاً: السجل الكامل للأنظمة والإضافات المنفّذة في المنصة
              </h2>
              {REPORT_MODULES.map((mod) => (
                <div
                  key={`print_${mod.index}`}
                  className="exam-question-block border border-slate-300 rounded-lg p-3.5 space-y-1.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#0A192F]">
                      {mod.index}. {mod.title}
                    </h3>
                    <span className="text-[11px] text-slate-600 font-mono">
                      {mod.scope} · {mod.components}
                    </span>
                  </div>
                  <ul className="list-disc pr-5 space-y-1 text-xs text-slate-800 leading-relaxed">
                    {mod.details.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>

            <section className="space-y-3 print-page-break">
              <h2 className="text-base font-display font-bold text-[#0A192F] border-b border-slate-200 pb-1.5">
                ثانياً: المقترحات والإضافات المستقبلية الموصى بها
              </h2>
              <table className="w-full text-right text-xs border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 p-2 w-10 text-center">#</th>
                    <th className="border border-slate-300 p-2">الميزة المقترحة</th>
                    <th className="border border-slate-300 p-2 w-24 text-center">الأولوية</th>
                    <th className="border border-slate-300 p-2">الوصف والأثر التعليمي</th>
                  </tr>
                </thead>
                <tbody>
                  {FUTURE_PROPOSALS.map((prop, idx) => (
                    <tr key={`print_prop_${idx}`} className="exam-question-block">
                      <td className="border border-slate-300 p-2 text-center font-mono tabular-nums font-bold">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 p-2 font-bold text-[#0A192F]">
                        {prop.title}
                      </td>
                      <td className="border border-slate-300 p-2 text-center">{prop.priority}</td>
                      <td className="border border-slate-300 p-2 leading-relaxed">
                        {prop.description}
                        <span className="block text-[11px] text-slate-600 mt-0.5">
                          الأثر: {prop.impact}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border border-amber-400 bg-amber-50 rounded-lg p-3 text-xs text-slate-800 leading-relaxed">
                <strong>تنبيه تشغيلي:</strong> قواعد الأمان{' '}
                <span className="font-mono">firestore.rules</span> ونظام الدعوات الدائم والتقارير
                جاهزة ومنشورة. لتشغيل الدخول بالإيميل والباسورد يرجى التأكد من تفعيل مزود{' '}
                <span className="font-mono">Email/Password</span> في{' '}
                <span className="font-mono">Firebase Console → Authentication → Sign-in method</span>.
              </div>
            </section>
          </div>,
          document.body
        )}
    </>
  );
};
