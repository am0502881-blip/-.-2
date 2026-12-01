import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  Layers,
  Library,
  PenTool,
  Printer,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import type { DiplomaAdminPermission, DiplomaMemberRole } from '../types';
import type { NavSection } from './DashboardView';
import { DIPLOMA_PERMISSION_LABELS, type DiplomaHubSection } from './diploma/diplomaTypes';

export interface PlatformUserGuideViewProps {
  mode: 'center' | 'diploma';
  isOwner: boolean;
  userName?: string;
  roleLabel?: string;
  isSectionPermitted?: (section: NavSection) => boolean;
  diplomaPermissions?: DiplomaAdminPermission[];
  memberRole?: 'owner' | DiplomaMemberRole;
  assignedTrackNames?: string[];
  assignedDepartmentNames?: string[];
  onNavigateCenter?: (section: NavSection, subAction?: string) => void;
  onNavigateDiploma?: (section: DiplomaHubSection) => void;
}

interface GuideModuleCard {
  id: string;
  title: string;
  subtitle: string;
  scope: 'center' | 'diploma' | 'both';
  category: 'إدارة' | 'تعليم' | 'محتوى' | 'جامعات' | 'حماية';
  icon: React.ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
  centerSection?: NavSection;
  centerSubAction?: string;
  diplomaPerm?: DiplomaAdminPermission;
  diplomaSection?: DiplomaHubSection;
  allowStudentDiploma?: boolean;
  howToUse: string[];
  howToBenefit: string[];
  howToAdd: string[];
  whatNotToAdd: string[];
}

const GUIDE_MODULES: GuideModuleCard[] = [
  {
    id: 'guide_dashboard_students',
    title: 'إدارة الطلاب والمجموعات والسنتر التعليمي',
    subtitle: 'السجل الموحد للطالب، التسكين التلقائي في المجموعات، الكود الشخصي والواتساب',
    scope: 'center',
    category: 'إدارة',
    icon: Users,
    centerSection: 'students',
    howToUse: [
      'افتح قسم «الطلاب» ثم استعرض الجدول أو ابحث بالاسم أو رقم الهاتف أو الكود.',
      'من صف أي طالب يمكنك فتح «بطاقة الطالب»، تسجيل حضور أو دفع، أو إرسال كود الدخول عبر الواتساب بضغطة واحدة.',
      'لمتابعة طلبات التسجيل الجديدة، ادخل تبويب «الطلاب الجدد» واضغط قبول لإصدار الكود تلقائياً.',
    ],
    howToBenefit: [
      'يضمن وجود سجل واحد فقط لكل طالب دون تكرار حتى لو غيّر مساره أو مادته.',
      'يرسل للطالب رسالة واتساب جاهزة تشمل الكود + الرابط المباشر + شرح خطوات الدخول.',
    ],
    howToAdd: [
      'عند إضافة طالب: أدخل الاسم الحقيقي، رقم واتساب صحيح يبدأ بـ 010/011/012/015، واختر المرحلة والصف والمادة.',
      'إذا أردت نقل الطالب لمسار أو مجموعة أخرى استخدم زر «تغيير المسار/المجموعة» المخصص للمالك فقط.',
    ],
    whatNotToAdd: [
      'لا تكرر إضافة نفس الطالب بسجل جديد — عدّل بياناته من بطاقته الحالية.',
      'لا تكتب أرقام هواتف وهمية مثل 0000 أو أقل من 11 رقماً حتى يعمل إرسال الواتساب فوراً.',
      'لا تحذف طالباً له سجل مدفوعات إلا بعد التأكد أو تصدير نسخة احتياطية.',
    ],
  },
  {
    id: 'guide_divisions',
    title: 'الأقسام الذكية، جامعة الأزهر وكليات مصر، والواجهة الخارجية',
    subtitle: 'إضافة أي كلية (مثل التحاليل، الطب، كليات الأزهر) ونشرها بره في صفحة الدخول',
    scope: 'center',
    category: 'جامعات',
    icon: Layers,
    ownerOnly: true,
    centerSection: 'settings',
    centerSubAction: 'divisions_matrix',
    howToUse: [
      'افتح الإعدادات ← «الأقسام ومصفوفة الميزات» لإنشاء قسم ذكي أو إضافة كلية جديدة.',
      'حدّد لكل قسم أو كلية الميزات المفعّلة والمعطلة من المصفوفة، وفعل خيار «إظهار في الواجهة الخارجية» ليظهر للزوار.',
      'انسخ رابط التسجيل المباشر الخاص بالكلية أو القسم وأرسله للطلاب ليدخلوا مباشرة إلى استمارة تخصصهم.',
    ],
    howToBenefit: [
      'كل قسم أو كلية جديدة ترث تلقائياً 100% من أدوات المنصة (فيديو، سبورة، مكتبة، امتحانات، شهادات) دون بناء من الصفر.',
      'تشمل المنصة جميع فروع وكليات جامعة الأزهر الشريف وكل الكليات الحكومية والأهلية المصرية، بالإضافة لخيار «خارج الجامعة / دراسة حرة» لأي متعلم غير مقيد بكلية.',
    ],
    howToAdd: [
      'اختر تصنيف الجامعة (الأزهر / حكومي / أهلي / دبلومة)، اكتب اسم الكلية بدقة، واربطها بالمسار أو القسم المناسب.',
      'فعّل زر «ظاهر في الواجهة الخارجية» فقط للكليات والأقسام التي تستقبل طلاباً جدداً الآن.',
    ],
    whatNotToAdd: [
      'لا تنشئ قسماً مكرراً لنفس الصف أو الكلية بنفس الاسم حتى لا يتشتت الطلاب عند التسجيل.',
      'لا تضف جامعات غير مصرية أو أسماء غير رسمية في سجل الجامعات.',
    ],
  },
  {
    id: 'guide_video_whiteboard',
    title: 'استوديو حصص الفيديو والسبورة الذكية والبث المباشر',
    subtitle: 'رفع المحاضرات بحماية علامة مائية، والرسم والشرح الحي على السبورة مع ربط الاختبار',
    scope: 'both',
    category: 'محتوى',
    icon: Video,
    centerSection: 'video_studio',
    diplomaPerm: 'sources',
    diplomaSection: 'videos_whiteboard',
    allowStudentDiploma: true,
    howToUse: [
      'من تبويب «استوديو حصص الفيديو»: أنشئ حصة وأضف رابط الفيديو (YouTube أو Drive أو Vimeo أو رابط مباشر).',
      'من «السبورة الذكية»: افتح لوحة رسم حية، فعّل «البث المباشر»، واكتب بالأنواع المختلفة للأقلام والأشكال على الشرائح.',
      'يمكن للطالب تشغيل الحصة ومشاهدة السبورة ومتابعة البث من داخل حسابه مع ظهور علامة مائية باسمه.',
    ],
    howToBenefit: [
      'اربط كل حصة فيديو بالسبورة الذكية وبالامتحان الخاص بها ليتحقق الطالب من فهمه بعد المشاهدة مباشرة.',
      'تتبع نسبة مشاهدة كل طالب وتكرار دخوله تلقائياً.',
    ],
    howToAdd: [
      'اختر القسم/التخصص والمقرر بدقة، واجعل عنوان الحصة واضحاً مع وصف مختصر لأهداف الدرس.',
      'اضبط حالة النشر على «منشور» بعد مراجعة الروابط والتأكد من عملها.',
    ],
    whatNotToAdd: [
      'لا تنشر روابط خاصة غير متاحة للعرض أو روابط مخالفة لحقوق الملكية.',
      'لا تنشئ حصة بدون تحديد التخصص أو المرحلة وإلا قد تظهر في مسار غير مقصود.',
    ],
  },
  {
    id: 'guide_diploma_student_upload',
    title: 'المكتبات، رفع ملفات الطلاب، ونظام الاعتماد المرحلتين',
    subtitle: 'كيف يرفع الطالب ملفاته، وكيف يراجعها الأدمن للقراءة ثم يؤكد صلاحيتها للامتحانات',
    scope: 'diploma',
    category: 'محتوى',
    icon: FileCheck2,
    diplomaPerm: 'sources',
    diplomaSection: 'libraries',
    allowStudentDiploma: true,
    howToUse: [
      'الطالب: يضغط «رفع ملف أو ملخص للمسار» داخل المكتبة، ويرفق PDF أو Word أو نصاً أو رابطاً.',
      'الأدمن/المالك: يظهر له الملف فوراً في «طابور مراجعة ملفات الطلاب» باللون الذهبي أعلى المكتبة.',
      'يختار الأدمن أحد 3 قرارات: (1) اعتماد للقراءة فقط داخل المسار، (2) اعتماد للقراءة + التأكيد عليه في الامتحانات، أو (3) رفض مع ذكر السبب.',
    ],
    howToBenefit: [
      'يشارك الطلاب ملخصاتهم وملفاتهم الميدانية بأمان كامل دون تعريض مصنع الامتحانات لأي بيانات غير دقيقة.',
      'الأدمن يملك السيطرة الكاملة: يمكنه إتاحة ملف للمذاكرة ومنع بناء امتحانات منه، أو تفعيل «صالح للامتحانات ✓» لاحقاً.',
    ],
    howToAdd: [
      'أدخل عنواناً دقيقاً يعبر عن المحتوى، وحدّد المقرر والمجلد الفرعي (مثل: ملخص الفصل الثاني).',
      'انتظر استخراج النص الآلي من PDF أو Word حتى تصبح نقاط المراجعة وبناء الأسئلة جاهزة عند الاعتماد.',
    ],
    whatNotToAdd: [
      'لا ترفع ملفات فارغة أو صوراً مشوشة لا يُقرأ نصها ولا تكتب فيها شرحاً.',
      'لا تفعل خيار «معتمد للامتحانات» على ملخص طالب قبل مراجعة صحة معلوماته العلمية 100%.',
      'لا ترفع ملفات خاصة بمسار آخر داخل مسار غير مسارك.',
    ],
  },
  {
    id: 'guide_diploma_exams',
    title: 'مصنع الامتحانات، البابل شيت، وبنك الأسئلة المعتمد',
    subtitle: 'توليد امتحانات رسمية وتدريبات ذاتية فقط من المصادر المؤكدة للامتحانات',
    scope: 'both',
    category: 'تعليم',
    icon: Sparkles,
    centerSection: 'exams',
    diplomaPerm: 'exams',
    diplomaSection: 'exams',
    allowStudentDiploma: true,
    howToUse: [
      'اختر المقرر والقسم، ثم حدد المصادر المؤكدة (التي تحمل شارة: صالح للامتحانات ✓) أو أسئلة من البنك.',
      'حدّد عدد الأسئلة، الزمن بالدقائق، ونماذج الأسئلة (A/B/C أو بابل شيت)، ثم انشر الامتحان أو صدّره PDF / Word.',
      'في التربوي: يمكن للطالب توليد «تدريب ذاتي خاص» لنفسه من الملفات المعتمدة للامتحانات فقط.',
    ],
    howToBenefit: [
      'يستثني النظام تلقائياً أي ملف ما زال قيد المراجعة أو تم اعتماده للقراءة فقط، لضمان دقة الامتحانات الرسمية.',
      'تُحفظ الإجابات النموذجية بشكل آمن وتظهر للطالب خطة علاجية لأخطائه بعد التسليم.',
    ],
    howToAdd: [
      'تحقق أولاً أن المصدر يحمل حالة «معتمد للامتحانات» ويحتوي على نص مستخرج واضح.',
      'راجع نص السؤال والإجابة النموذجية ووزّع الدرجات قبل تفعيل النشر للطلاب.',
    ],
    whatNotToAdd: [
      'لا تعتمد أسئلة غير مراجعة في امتحانات الدرجات الرسمية.',
      'لا تفتح الامتحان للجميع قبل تحديد القسم والمسار المستهدف.',
    ],
  },
  {
    id: 'guide_diploma_tasks',
    title: 'التكليفات والشيتات (دورة التأكيد والاستلام)',
    subtitle: 'نشر شيتات وأبحاث المسار واستلامها وتصحيحها بإثبات استلام رسمي',
    scope: 'diploma',
    category: 'تعليم',
    icon: PenTool,
    diplomaPerm: 'tasks',
    diplomaSection: 'tasks',
    allowStudentDiploma: true,
    howToUse: [
      'الأدمن ينشر التكليف ويحدد نطاقه (تخصص محدد أو مسارات معينة) والدرجة العظمى وآخر موعد.',
      'الطالب يسلّم الحل، وتبدأ حالته بـ «تم التسليم — بانتظار تأكيد الاستلام».',
      'يراجع الأدمن الملف ويضغط «تأكيد الاستلام» ثم «اعتماد وإكمال» بالدرجة أو «طلب تعديل».',
    ],
    howToBenefit: [
      'لا يتحول التكليف إلى مستلَم إلا بتأكيد صريح من الأدمن المختص بالمسار، مما يمنع تضارب التسليمات.',
    ],
    howToAdd: [
      'اختر «تخصص محدد» عند نشر شيت لقسم معين (مثل اللغة العربية) حتى لا يظهر لباقي الأقسام.',
    ],
    whatNotToAdd: [
      'لا تنشر تكليفاً تخصصياً بصفة «مشترك للجميع» إذا كان يخص شعبة واحدة فقط.',
    ],
  },
  {
    id: 'guide_scoped_admins',
    title: 'نظام الأدمن المقيّد وعزل الصلاحيات والمسارات',
    subtitle: 'كل أدمن يرى قسمه وصلاحياته فقط دون أي إزعاج من أقسام المنصة الأخرى',
    scope: 'both',
    category: 'حماية',
    icon: ShieldCheck,
    ownerOnly: false,
    centerSection: 'settings',
    centerSubAction: 'assistants',
    diplomaPerm: 'students_manage',
    diplomaSection: 'director_admin',
    howToUse: [
      'لتعيين أي طالب أو عضو مضاف لديك كأدمن فوراً: افتح صفحته من جدول الطلاب (اضغط «تعيين كأدمن» في صفه أو داخل ملفه الشخصي)، أو من تبويب «الأعضاء وتعيين الأدمن والأكواد» داخل الدبلومة واضغط «تعيين كأدمن» في بطاقته.',
      'حدد للمرشح الرتبة (أدمن تخصص / أدمن مسار / أدمن مقرر / مساعد سنتر) واختر القسم أو الكلية والصلاحيات المسموحة فقط.',
      'عند دخول الأدمن المقيّد، تُخفى تلقائياً كل التبويبات والبيانات التي لم يُمنح صلاحيتها، ويمكن للمالك تجربة لوحته بزر «معاينة».',
    ],
    howToBenefit: [
      'أدمن التربوي في اللغة العربية يركز 100% على طلاب ومحتوى اللغة العربية دون ظهور أي بيانات مالية أو أقسام سنتر أو تكليفات مسارات أخرى.',
    ],
    howToAdd: [
      'للمالك فقط: يمكنك تعيين الأدمن مباشرة من صفحة الطالب/العضو الموجود، أو بإصدار كود دعوة جديد لأدمن مع تحديد التخصص الدقيق والمهام المطلوبة فقط.',
    ],
    whatNotToAdd: [
      'لا تمنح صلاحية «المدير العام» أو كل الصلاحيات التسع لمشرف مادة واحدة إلا عند الضرورة.',
      'لا تعطِ صلاحية التربوي لمساعد سنتر عادي إلا إذا كنت تريده فعلاً داخل الدبلومة التربوية.',
    ],
  },
  {
    id: 'guide_payments_attendance',
    title: 'الحضور والجدول والتحويلات المالية (السنتر)',
    subtitle: 'تسجيل الغياب، تنبيهات الغياب المتكرر، ومراجعة تحويلات فودافون كاش وإنستاباي',
    scope: 'center',
    category: 'إدارة',
    icon: GraduationCap,
    centerSection: 'payments',
    howToUse: [
      'سجل الحضور بالحصص يومياً من «الحضور والغياب» ليُحسب التقييم وتنبيه الغياب تلقائياً.',
      'راجع إيصالات الدفع في «مراجعة تحويلات فودافون وإنستاباي» واضغط اعتماد أو رفض مع السبب.',
    ],
    howToBenefit: [
      'يربط الغياب والمالية بملف ولي الأمر مباشرة دون أوراق متفرقة.',
    ],
    howToAdd: [
      'تأكد من اختيار المجموعة والشهر الصحيحين عند تسجيل أي دفعة مالية أو مصروف.',
    ],
    whatNotToAdd: [
      'لا تعتمد تحويلاً مالياً قبل مطابقة المبلغ ورقم العملية مع كشفك الفعلي.',
    ],
  },
  {
    id: 'guide_settings_backup',
    title: 'الإعدادات والنسخ الاحتياطي وسجل التدقيق',
    subtitle: 'تصدير نسخة احتياطية JSON لكل المنصة أو للدبلومة فقط واستعادتها بأمان',
    scope: 'center',
    category: 'حماية',
    icon: Library,
    centerSection: 'settings',
    centerSubAction: 'backup',
    howToUse: [
      'اختر نطاق النسخة الاحتياطية (الكل أو الدبلومة أو الطلاب أو الامتحانات) واضغط تنزيل JSON.',
      'راقب جميع التغييرات الحساسة من سجل المراجعة والتدقيق لتحديد من نفذ أي عملية ومتى.',
    ],
    howToBenefit: [
      'يحفظ بياناتك بالكامل محلياً وعلى السحابة مع فحص سلامة أي ملف قبل الاستعادة.',
    ],
    howToAdd: [
      'احتفظ بنسخة أسبوعية على جهازك خاصة قبل بداية كل فصل دراسي أو ترحيل دفعة.',
    ],
    whatNotToAdd: [
      'لا تستعد ملف نسخة احتياطية غير موثوق أو منسوخ بشكل ناقص.',
    ],
  },
  {
    id: 'guide_owner_command_center',
    title: 'مركز القيادة والأمان المركزي (للمالك فقط)',
    subtitle: 'التقارير المصدّرة، المعاينة الشاملة للرتب، سلة المحذوفات السحابية، والأجهزة النشطة',
    scope: 'center',
    category: 'حماية',
    icon: ShieldCheck,
    ownerOnly: true,
    centerSection: 'command_center',
    howToUse: [
      'افتح «مركز القيادة والأمان» من القائمة الجانبية لاستعراض التقارير اليومية والأسبوعية والشهرية وتصديرها إلى Excel أو Word أو PDF.',
      'من تبويب «المعاينة الشاملة»: اختر أي مساعد سنتر أو أدمن كلية لمعاينة المنصة بصلاحياته الحية ثم اخرج بضغطة واحدة.',
      'من تبويب «الأمان والأجهزة وسلة المحذوفات»: راجع التنبيهات الحساسة، أنهِ جلسة أي جهاز عن بُعد، أو استعِد أي سجل حُذف بالخطأ.',
    ],
    howToBenefit: [
      'يضمن عدم ضياع أي بيانات محذوفة عن طريق الخطأ ويكتشف فوراً أي تعديل حساس في الصلاحيات أو النسخ الاحتياطي.',
      'يتحقق تلقائياً من سلامة النسخ الاحتياطي كل 24 ساعة ويتيح إيقاف الشات لأي قسم أو حصر الذكاء الاصطناعي في المكتبة المعتمدة.',
    ],
    howToAdd: [
      'فعّل النسخ الاحتياطي التلقائي وراجع تبويب الأمان أسبوعياً للتأكد من الأجهزة المصرح لها بالدخول.',
    ],
    whatNotToAdd: [
      'لا تنفذ حذفاً نهائياً من سلة المحذوفات السحابية إلا بعد التأكد التام من عدم الحاجة لاستعادة السجل.',
    ],
  },
  {
    id: 'guide_revisions_and_community_lock',
    title: 'تاريخ الإصدارات، أرشفة التنبيهات، وإدارة شات التخصصات',
    subtitle: 'الاحتفاظ بنسخ التعديلات السابقة للمراجع والتكليفات وتنظيم مجتمعات النقاش',
    scope: 'diploma',
    category: 'محتوى',
    icon: FileCheck2,
    diplomaPerm: 'sources',
    diplomaSection: 'libraries',
    allowStudentDiploma: false,
    howToUse: [
      'على بطاقة أي مرجع أو تكليف معدّل، اضغط على شارة الإصدار (مثل v2) لمشاهدة من عدّل ومتى واستعادة نسخة سابقة عند الحاجة.',
      'في لوحة التنبيهات داخل «مجتمع التربوي»، استخدم أيقونة الأرشفة لإخفاء التنبيهات المنتهية مع إمكانية عرض المؤرشف لاحقاً.',
    ],
    howToBenefit: [
      'يحمي المراجع والتكليفات الرسمية من التعديل غير المقصود ويتيح الرجوع لأي صياغة سابقة في ثوانٍ.',
    ],
    howToAdd: [
      'اكتب تعديلات واضحة عند تحديث أي شيت أو مرجع ليظهر تسلسل الإصدارات بشكل مفهوم للأدمن الآخرين.',
    ],
    whatNotToAdd: [
      'لا تحذف التنبيهات المهمة التي قد تحتاج للرجوع إليها في تقارير التزام الطلاب — استخدم الأرشفة بدلاً من الحذف.',
    ],
  },
];

export const PlatformUserGuideView: React.FC<PlatformUserGuideViewProps> = ({
  mode,
  isOwner,
  userName = 'المستخدم',
  roleLabel,
  isSectionPermitted,
  diplomaPermissions = [],
  memberRole = 'member',
  assignedTrackNames = [],
  assignedDepartmentNames = [],
  onNavigateCenter,
  onNavigateDiploma,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GuideModuleCard['category']>('all');
  const [previewRoleMode, setPreviewRoleMode] = useState<
    'actual' | 'owner' | 'restricted_admin' | 'student' | 'parent'
  >('actual');

  const isCardPermitted = (card: GuideModuleCard): boolean => {
    if (previewRoleMode === 'owner') return true;
    if (previewRoleMode === 'restricted_admin') {
      if (card.ownerOnly) return false;
      if (mode === 'diploma') {
        if (card.scope === 'center') return false;
        return card.diplomaPerm ? ['sources', 'exams', 'tasks'].includes(card.diplomaPerm) : true;
      }
      return card.scope !== 'diploma' || !card.ownerOnly;
    }
    if (previewRoleMode === 'student') {
      if (card.ownerOnly) return false;
      if (mode === 'diploma') return Boolean(card.allowStudentDiploma);
      return ['guide_video_whiteboard', 'guide_diploma_exams', 'guide_payments_attendance'].includes(card.id);
    }
    if (previewRoleMode === 'parent') {
      if (card.ownerOnly) return false;
      return ['guide_dashboard_students', 'guide_payments_attendance', 'guide_diploma_exams'].includes(card.id);
    }

    if (isOwner) return true;
    if (card.ownerOnly) return false;

    if (mode === 'center') {
      if (card.scope === 'diploma') {
        return isSectionPermitted ? isSectionPermitted('teacher_diploma') : false;
      }
      if (card.centerSection && isSectionPermitted) {
        return isSectionPermitted(card.centerSection);
      }
      return true;
    }

    // mode === 'diploma'
    if (card.scope === 'center') return false;
    if (memberRole === 'member') {
      return Boolean(card.allowStudentDiploma);
    }
    if (card.diplomaPerm) {
      return diplomaPermissions.includes(card.diplomaPerm);
    }
    return true;
  };

  const permittedModules = useMemo(
    () => GUIDE_MODULES.filter((c) => isCardPermitted(c)),
    [mode, isOwner, isSectionPermitted, diplomaPermissions, memberRole, previewRoleMode]
  );

  const visibleModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return permittedModules
      .filter((m) => (categoryFilter === 'all' ? true : m.category === categoryFilter))
      .filter((m) => {
        if (!q) return true;
        const haystack = [
          m.title,
          m.subtitle,
          ...m.howToUse,
          ...m.howToBenefit,
          ...m.howToAdd,
          ...m.whatNotToAdd,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
  }, [permittedModules, categoryFilter, searchQuery]);

  const handleExportGuideDoc = () => {
    const htmlSections = visibleModules
      .map(
        (m, idx) => `
      <div style="margin-bottom:22px;padding:16px;border:1px solid #cbd5e1;border-radius:10px;">
        <h2 style="color:#0A192F;margin:0 0 6px 0;">${idx + 1}. ${m.title}</h2>
        <p style="color:#475569;margin:0 0 12px 0;font-size:13px;">${m.subtitle}</p>
        <p style="color:#0f766e;font-weight:bold;margin:8px 0 4px 0;">أولاً: إزاي أستخدمه؟</p>
        <ul>${m.howToUse.map((x) => `<li>${x}</li>`).join('')}</ul>
        <p style="color:#1d4ed8;font-weight:bold;margin:8px 0 4px 0;">ثانياً: إزاي أستفيد منه؟</p>
        <ul>${m.howToBenefit.map((x) => `<li>${x}</li>`).join('')}</ul>
        <p style="color:#b45309;font-weight:bold;margin:8px 0 4px 0;">ثالثاً: إزاي أضيف فيه صح؟</p>
        <ul>${m.howToAdd.map((x) => `<li>${x}</li>`).join('')}</ul>
        <p style="color:#be123c;font-weight:bold;margin:8px 0 4px 0;">رابعاً: إزاي ما أضيفش فيه؟ (ممنوعات مهمة)</p>
        <ul>${m.whatNotToAdd.map((x) => `<li>${x}</li>`).join('')}</ul>
      </div>`
      )
      .join('\n');

    const docHtml = `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="utf-8" />
<title>دليل تشغيل واستخدام المنصة الشامل</title>
<style>
  body { font-family: 'Cairo', 'Segoe UI', Arial, sans-serif; direction: rtl; color: #0f172a; line-height: 1.75; padding: 28px; }
  h1 { color: #0A192F; border-bottom: 3px solid #C89B3C; padding-bottom: 8px; }
  ul { margin-top: 4px; margin-bottom: 8px; padding-right: 22px; }
  li { margin-bottom: 4px; font-size: 13px; }
</style>
</head>
<body>
  <h1>دليل تشغيل واستخدام المنصة الشامل — ${isOwner ? 'نسخة المدير العام (المالك)' : `نسخة مخصّصة لـ ${userName}`}</h1>
  <p><strong>تاريخ التصدير:</strong> ${new Date().toLocaleDateString('ar-EG')} · <strong>عدد الأقسام المشمولة حسب الصلاحية:</strong> ${visibleModules.length}</p>
  ${htmlSections}
</body>
</html>`;

    const blob = new Blob(['\uFEFF' + docHtml], {
      type: 'application/msword;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `دليل-تشغيل-المنصة-${isOwner ? 'الشامل' : 'المخصص'}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div dir="rtl" className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-[#C89B3C]/50 bg-gradient-to-l from-[#0A192F] to-[#102A43] text-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#D4AF37]">
              <BookOpen className="w-4 h-4" />
              <span>دليل التشغيل والتدريب العملي المخصّص حسب صلاحياتك</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-white">
              كيف تستخدم المنصة وتستفيد من كل جزء فيها بأعلى كفاءة؟
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              هذا الملف التفاعلي يشرح لك كل جزء متاح في حسابك عبر 4 نقاط عملية واضحة:{' '}
              <strong className="text-[#D4AF37]">إزاي أستخدمه · إزاي أستفيد منه · إزاي أضيف فيه صح · إزاي ما أضيفش فيه</strong>.
              {!isOwner && ' (تظهر لك فقط الأقسام المسموح لك بها لحمايتك من التشتيت.)'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={handleExportGuideDoc}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#b58a2f] text-[#0A192F] px-4 py-2.5 text-xs font-bold transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>تنزيل الدليل ملف Word</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/15 text-white px-4 py-2.5 text-xs font-bold transition-colors"
            >
              <Printer className="w-4 h-4 text-[#D4AF37]" />
              <span>طباعة / PDF</span>
            </button>
          </div>
        </div>

        {/* Role & Scope Summary Box */}
        <div className="rounded-xl bg-white/10 border border-white/15 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-[#D4AF37]">
              {previewRoleMode === 'actual'
                ? `الحساب الحالي: ${userName} (${roleLabel || (isOwner ? 'مالك المنصة — صلاحيات كاملة' : memberRole === 'member' ? 'طالب' : 'أدمن مقيّد النطاق')})`
                : previewRoleMode === 'owner'
                ? 'وضع معاينة الدليل: المالك (صلاحيات كاملة)'
                : previewRoleMode === 'restricted_admin'
                ? 'وضع معاينة الدليل: أدمن مقيّد (تخصص ومحتوى محدد)'
                : previewRoleMode === 'student'
                ? 'وضع معاينة الدليل: الطالب'
                : 'وضع معاينة الدليل: ولي الأمر'}
            </span>
            {assignedTrackNames.length > 0 && previewRoleMode === 'actual' && (
              <span className="text-slate-200">· المسار: {assignedTrackNames.join('، ')}</span>
            )}
            {assignedDepartmentNames.length > 0 && previewRoleMode === 'actual' && (
              <span className="text-slate-200">· التخصص: {assignedDepartmentNames.join('، ')}</span>
            )}
          </div>
          {!isOwner && diplomaPermissions.length > 0 && previewRoleMode === 'actual' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {diplomaPermissions.map((p) => (
                <span key={p} className="rounded-md bg-[#C89B3C]/20 border border-[#C89B3C]/40 px-2 py-0.5 text-[10px] font-bold text-[#D4AF37]">
                  ✓ {DIPLOMA_PERMISSION_LABELS[p]}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Interactive Role Preview Switcher */}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] no-print">
          <span className="text-slate-300 font-semibold">معاينة ما يراه كل دور في الدليل:</span>
          {(
            [
              { id: 'actual', label: 'حسب حسابي الفعلي' },
              { id: 'owner', label: 'معاينة المالك' },
              { id: 'restricted_admin', label: 'معاينة الأدمن المقيّد' },
              { id: 'student', label: 'معاينة الطالب' },
              { id: 'parent', label: 'معاينة ولي الأمر' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPreviewRoleMode(opt.id)}
              className={`rounded-lg px-2.5 py-1 font-bold border transition-colors ${
                previewRoleMode === opt.id
                  ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C]'
                  : 'border-white/25 bg-white/5 text-white hover:bg-white/15'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث في شرح أي جزء (الأزهر، التحاليل، الواتساب، رفع ملف، الامتحانات، الصلاحيات...)"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-9 pl-3 py-2 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(['all', 'إدارة', 'تعليم', 'محتوى', 'جامعات', 'حماية'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-xl px-3 py-1.5 font-bold border transition-colors ${
                categoryFilter === cat
                  ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                  : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {cat === 'all' ? `الكل (${permittedModules.length})` : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Guide Cards Grid */}
      {visibleModules.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
          لا توجد بنود شرح مطابقة للبحث في نطاق صلاحياتك الحالية.
        </div>
      ) : (
        <div className="space-y-5">
          {visibleModules.map((mod, index) => {
            const Icon = mod.icon;
            const canOpenDirectly =
              (mode === 'center' && mod.centerSection && onNavigateCenter) ||
              (mode === 'diploma' && mod.diplomaSection && onNavigateDiploma);

            return (
              <section
                key={mod.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 sm:p-6 space-y-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                          القسم {index + 1} · {mod.category}
                        </span>
                        {mod.ownerOnly && (
                          <span className="rounded bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                            للمالك فقط
                          </span>
                        )}
                      </div>
                      <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white mt-0.5">
                        {mod.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{mod.subtitle}</p>
                    </div>
                  </div>

                  {canOpenDirectly && (
                    <button
                      type="button"
                      onClick={() => {
                        if (mode === 'center' && mod.centerSection && onNavigateCenter) {
                          onNavigateCenter(mod.centerSection, mod.centerSubAction);
                        } else if (mode === 'diploma' && mod.diplomaSection && onNavigateDiploma) {
                          onNavigateDiploma(mod.diplomaSection);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold hover:bg-[#13294b] shrink-0 no-print"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>فتح هذا القسم الآن</span>
                    </button>
                  )}
                </div>

                {/* 4 Practical Columns */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/15 p-4 space-y-2">
                    <h4 className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <Compass className="w-4 h-4 shrink-0" />
                      <span>1. إزاي أستخدمه؟ (خطوات العمل)</span>
                    </h4>
                    <ul className="space-y-1.5 list-disc pr-4 text-slate-700 dark:text-slate-200">
                      {mod.howToUse.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-sky-200 dark:border-sky-900/50 bg-sky-50/50 dark:bg-sky-950/15 p-4 space-y-2">
                    <h4 className="font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>2. إزاي أستفيد منه؟ (القيمة المضافة)</span>
                    </h4>
                    <ul className="space-y-1.5 list-disc pr-4 text-slate-700 dark:text-slate-200">
                      {mod.howToBenefit.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/15 p-4 space-y-2">
                    <h4 className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>3. إزاي أضيف فيه صح؟ (أفضل طريقة)</span>
                    </h4>
                    <ul className="space-y-1.5 list-disc pr-4 text-slate-700 dark:text-slate-200">
                      {mod.howToAdd.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/15 p-4 space-y-2">
                    <h4 className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>4. إزاي ما أضيفش فيه؟ (ممنوعات وتحذيرات)</span>
                    </h4>
                    <ul className="space-y-1.5 list-disc pr-4 text-slate-700 dark:text-slate-200">
                      {mod.whatNotToAdd.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
