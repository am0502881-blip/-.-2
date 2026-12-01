import type {
  Announcement,
  AttendanceRecord,
  AuditLog,
  BookletDistribution,
  BookletInventoryItem,
  Evaluation,
  Exam,
  ExamAttempt,
  Group,
  GroupLeaderboardEntry,
  HomeworkSubmission,
  InteractiveActivity,
  JoinRequest,
  LibraryItem,
  LiveQuizSessionSummary,
  MakeupRequest,
  Payment,
  PaymentTransferRequest,
  PlatformExpense,
  PlatformInvite,
  PlatformSettings,
  PointReward,
  PreviewInvite,
  QuestionBankItem,
  RemedialAssignment,
  RewardRedemption,
  RewardStoreItem,
  ScheduleSlot,
  SmartWhiteboard,
  Student,
  StudentAchievementState,
  StudentPortalSnapshot,
  StudentQuestion,
  VideoLesson,
  VideoWatchProgress,
} from '../types';
import { DEFAULT_PLATFORM_SETTINGS } from './platformService';

export interface ShowcaseDataset {
  settings: PlatformSettings;
  groups: Group[];
  students: Student[];
  schedule: ScheduleSlot[];
  attendance: AttendanceRecord[];
  evaluations: Evaluation[];
  payments: Payment[];
  expenses: PlatformExpense[];
  libraryItems: LibraryItem[];
  questionBank: QuestionBankItem[];
  exams: Exam[];
  demoExamCorrectAnswers: Record<string, Record<string, string>>;
  attempts: ExamAttempt[];
  remedialAssignments: RemedialAssignment[];
  homeworkSubmissions: HomeworkSubmission[];
  joinRequests: JoinRequest[];
  announcements: Announcement[];
  auditLogs: AuditLog[];
  achievementsList: StudentAchievementState[];
  pointRewards: PointReward[];
  groupLeaderboard: GroupLeaderboardEntry[];
  rewardStoreItems: RewardStoreItem[];
  rewardRedemptions: RewardRedemption[];
  makeupRequests: MakeupRequest[];
  booklets: BookletInventoryItem[];
  bookletDistributions: BookletDistribution[];
  studentQuestions: StudentQuestion[];
  liveQuizSessions: LiveQuizSessionSummary[];
  activities: InteractiveActivity[];
  videoLessons: VideoLesson[];
  videoProgress: VideoWatchProgress[];
  whiteboards: SmartWhiteboard[];
  paymentTransferRequests: PaymentTransferRequest[];
  demoPortalSnapshot: StudentPortalSnapshot;
}

export function buildShowcaseDataset(invite: PreviewInvite | PlatformInvite): ShowcaseDataset {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const monthKey = todayStr.slice(0, 7);
  const created = now.toISOString();

  const settings: PlatformSettings = {
    ...DEFAULT_PLATFORM_SETTINGS,
    teacherName: invite.teacherName || DEFAULT_PLATFORM_SETTINGS.teacherName,
    heroTagline:
      invite.heroTagline ||
      'نموذج عرض تفاعلي شامل للمنصة التعليمية والإدارية — جميع بيانات الطلاب الحقيقية مخفية لحماية الخصوصية',
    teacherBio:
      invite.teacherBio ||
      'منصة متكاملة لإدارة الحصص، الامتحانات الإلكترونية والورقية، بنك الأسئلة، المكتبة التعليمية، والتواصل الذكي مع الطلاب وأولياء الأمور.',
    stages:
      Array.isArray(invite.stages) && invite.stages.length > 0
        ? invite.stages
        : DEFAULT_PLATFORM_SETTINGS.stages,
    subjects:
      Array.isArray(invite.subjects) && invite.subjects.length > 0
        ? invite.subjects
        : DEFAULT_PLATFORM_SETTINGS.subjects,
    systems:
      Array.isArray(invite.systems) && invite.systems.length > 0
        ? invite.systems
        : DEFAULT_PLATFORM_SETTINGS.systems,
    phones: ['01000000000'],
    updatedAt: created,
  };

  const groups: Group[] = [
    {
      id: 'demo_grp_1',
      name: 'مجموعة عرض ١ — الصف الأول الإعدادي (لغة عربية)',
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الأول الإعدادي',
      system: 'التربية والتعليم',
      subject: 'اللغة العربية',
      monthlyFee: 250,
      scheduleSummary: 'السبت والثلاثاء 04:00 م',
      color: '#0A192F',
      status: 'active',
      createdAt: created,
    },
    {
      id: 'demo_grp_2',
      name: 'مجموعة عرض ٢ — الصف الثاني الإعدادي (دراسات اجتماعية)',
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الثاني الإعدادي',
      system: 'التربية والتعليم',
      subject: 'الدراسات الاجتماعية',
      monthlyFee: 250,
      scheduleSummary: 'الأحد والأربعاء 05:30 م',
      color: '#C89B3C',
      status: 'active',
      createdAt: created,
    },
    {
      id: 'demo_grp_3',
      name: 'مجموعة عرض ٣ — المرحلة الثانوية (تاريخ)',
      stage: 'المرحلة الثانوية',
      grade: 'الصف الثالث الثانوي',
      system: 'الثانوية العامة',
      subject: 'التاريخ',
      monthlyFee: 350,
      scheduleSummary: 'الإثنين والخميس 07:00 م',
      color: '#1E3A8A',
      status: 'active',
      createdAt: created,
    },
  ];

  // Strictly anonymized showcase entries — zero real student PII
  const students: Student[] = [
    {
      id: 'demo_stu_1',
      fullName: 'طالب نموذجي ١ (حساب عرض)',
      studentPhone: '01000000001',
      parentName: 'ولي أمر نموذجي ١',
      parentPhone: '01000000001',
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الأول الإعدادي',
      system: 'التربية والتعليم',
      subjects: ['اللغة العربية', 'الدراسات الاجتماعية'],
      groupIds: ['demo_grp_1'],
      monthlyFee: 250,
      enrolledAt: todayStr,
      followUpPlan: 'نموذج متابعة أسبوعي في القواعد النحوية والفهم القرائي.',
      studentCode: 'DEMO-101',
      parentCode: 'DEMO-P101',
      isArchived: false,
      createdAt: created,
    },
    {
      id: 'demo_stu_2',
      fullName: 'طالب نموذجي ٢ (حساب عرض)',
      studentPhone: '01000000002',
      parentName: 'ولي أمر نموذجي ٢',
      parentPhone: '01000000002',
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الثاني الإعدادي',
      system: 'التربية والتعليم',
      subjects: ['الدراسات الاجتماعية'],
      groupIds: ['demo_grp_2'],
      monthlyFee: 250,
      enrolledAt: todayStr,
      studentCode: 'DEMO-102',
      parentCode: 'DEMO-P102',
      isArchived: false,
      createdAt: created,
    },
    {
      id: 'demo_stu_3',
      fullName: 'طالب نموذجي ٣ (حساب عرض)',
      studentPhone: '01000000003',
      parentName: 'ولي أمر نموذجي ٣',
      parentPhone: '01000000003',
      stage: 'المرحلة الثانوية',
      grade: 'الصف الثالث الثانوي',
      system: 'الثانوية العامة',
      subjects: ['التاريخ'],
      groupIds: ['demo_grp_3'],
      monthlyFee: 350,
      enrolledAt: todayStr,
      studentCode: 'DEMO-103',
      parentCode: 'DEMO-P103',
      isArchived: false,
      createdAt: created,
    },
  ];

  const schedule: ScheduleSlot[] = [
    {
      id: 'demo_slot_1',
      dayOfWeek: 'السبت',
      startTime: '16:00',
      endTime: '17:30',
      groupId: 'demo_grp_1',
      groupName: groups[0].name,
      subject: 'اللغة العربية',
      grade: 'الصف الأول الإعدادي',
      color: '#0A192F',
      createdAt: created,
    },
    {
      id: 'demo_slot_2',
      dayOfWeek: 'الأحد',
      startTime: '17:30',
      endTime: '19:00',
      groupId: 'demo_grp_2',
      groupName: groups[1].name,
      subject: 'الدراسات الاجتماعية',
      grade: 'الصف الثاني الإعدادي',
      color: '#C89B3C',
      createdAt: created,
    },
    {
      id: 'demo_slot_3',
      dayOfWeek: 'الإثنين',
      startTime: '19:00',
      endTime: '20:30',
      groupId: 'demo_grp_3',
      groupName: groups[2].name,
      subject: 'التاريخ',
      grade: 'الصف الثالث الثانوي',
      color: '#1E3A8A',
      createdAt: created,
    },
  ];

  const attendance: AttendanceRecord[] = [
    {
      id: 'demo_att_1',
      studentId: 'demo_stu_1',
      studentName: 'طالب نموذجي ١ (حساب عرض)',
      groupId: 'demo_grp_1',
      date: todayStr,
      lessonTitle: 'الجملة الاسمية وأنواع الخبر',
      status: 'present',
      earlyArrival: true,
      bonusPoints: 5,
      recitation: 'ممتاز',
      homework: 'مكتمل',
      performance: 10,
      createdAt: created,
    },
    {
      id: 'demo_att_2',
      studentId: 'demo_stu_2',
      studentName: 'طالب نموذجي ٢ (حساب عرض)',
      groupId: 'demo_grp_2',
      date: todayStr,
      lessonTitle: 'تضاريس الوطن العربي',
      status: 'present',
      recitation: 'جيد جداً',
      homework: 'مكتمل',
      performance: 9,
      createdAt: created,
    },
  ];

  const evaluations: Evaluation[] = [
    {
      id: 'demo_eval_1',
      studentId: 'demo_stu_1',
      studentName: 'طالب نموذجي ١ (حساب عرض)',
      date: todayStr,
      level: 'متفوق',
      participation: 95,
      recitationLevel: 92,
      homeworkPerformance: 96,
      quizScore: 94,
      strengths: 'تميّز ملحوظ في الإعراب واستخراج الفكر الرئيسية.',
      needsFollowUp: 'الاستمرار على حل تدريبات النحو التطبيقية.',
      parentVisibleNote: 'أداء رائع ومنتظم طوال الأسبوع (بيانات عرض).',
      createdAt: created,
    },
  ];

  const payments: Payment[] = [
    {
      id: 'demo_pay_1',
      studentId: 'demo_stu_1',
      studentName: 'طالب نموذجي ١ (حساب عرض)',
      monthKey,
      requiredAmount: 250,
      paidAmount: 250,
      remainingAmount: 0,
      status: 'paid',
      paymentDate: todayStr,
      method: 'نقدي (نموذج عرض)',
      createdAt: created,
    },
  ];

  const expenses: PlatformExpense[] = [
    {
      id: 'demo_exp_1',
      title: 'طباعة مذكرات نموذجية',
      category: 'طباعة ومذكرات',
      amount: 150,
      date: todayStr,
      monthKey,
      createdAt: created,
    },
  ];

  const libraryItems: LibraryItem[] = [
    {
      id: 'demo_lib_1',
      title: 'مذكرة نموذجية: أنواع الخبر وإعرابه',
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الأول الإعدادي',
      system: 'التربية والتعليم',
      subject: 'اللغة العربية',
      unit: 'الوحدة الأولى',
      lesson: 'أنواع الخبر',
      contentType: 'ملخص',
      folder: 'مذكرات العرض النموذجية',
      description: 'ملخص منظم بأمثلة وإعرابات نموذجية للتجربة والاطلاع.',
      extractedText:
        'ينقسم الخبر إلى ثلاثة أنواع:\n1) خبر مفرد: ما ليس جملة ولا شبه جملة مثل: العلمُ نورٌ.\n2) خبر جملة (اسمية أو فعلية) ويشترط وجود رابط يربطه بالمبتدأ.\n3) خبر شبه جملة (جار ومجرور أو ظرف).',
      sharedWithStudents: true,
      targetGroupIds: ['demo_grp_1'],
      createdAt: created,
    },
    {
      id: 'demo_lib_2',
      title: 'خرائط ومفاهيم: موقع مصر وأهميته الاستراتيجية',
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الثاني الإعدادي',
      system: 'التربية والتعليم',
      subject: 'الدراسات الاجتماعية',
      unit: 'جغرافية مصر والوطن العربي',
      lesson: 'الأهمية الاستراتيجية',
      contentType: 'شرح',
      folder: 'الخرائط والمفاهيم',
      description: 'شرح نموذجي للعرض والتجربة داخل المكتبة التعليمية.',
      extractedText:
        'تقع مصر في قلب العالم القديم وتتحكم في أهم الممرات الملاحية العالمية عبر قناة السويس والبحرين الأحمر والمتوسط.',
      sharedWithStudents: true,
      createdAt: created,
    },
  ];

  const questionBank: QuestionBankItem[] = [
    {
      id: 'demo_qb_1',
      prompt: 'في جملة "الصدقُ يهدي إلى البر"، ما نوع الخبر؟',
      type: 'اختر الإجابة الصحيحة',
      options: ['خبر مفرد', 'خبر جملة فعلية', 'خبر جملة اسمية', 'خبر شبه جملة'],
      correctAnswer: 'خبر جملة فعلية',
      explanation: 'الفعل "يهدي" جملة فعلية وقعت في محل رفع خبر للمبتدأ "الصدق".',
      grade: 'الصف الأول الإعدادي',
      subject: 'اللغة العربية',
      unit: 'الوحدة الأولى',
      lesson: 'أنواع الخبر',
      skill: 'التطبيق النحوي واللغوي',
      points: 2,
      difficulty: 'easy',
      usageCount: 3,
      isApproved: true,
      createdAt: created,
    },
    {
      id: 'demo_qb_2',
      prompt: 'يربط قناة السويس بين البحر الأحمر والبحر المتوسط.',
      type: 'صح وخطأ',
      options: ['صح', 'خطأ'],
      correctAnswer: 'صح',
      explanation: 'قناة السويس شريان ملاحي يربط البحرين الأحمر والمتوسط.',
      grade: 'الصف الثاني الإعدادي',
      subject: 'الدراسات الاجتماعية',
      unit: 'جغرافية مصر',
      lesson: 'الموقع الجغرافي',
      skill: 'الخرائط والمهارات الجغرافية',
      points: 2,
      difficulty: 'easy',
      usageCount: 2,
      isApproved: true,
      createdAt: created,
    },
  ];

  const exams: Exam[] = [
    {
      id: 'demo_exam_1',
      title: 'نموذج امتحان تفاعلي: قواعد النحو والفهم (للاطلاع)',
      examCategory: 'امتحان تدريبي',
      examPurpose: 'exam',
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الأول الإعدادي',
      system: 'التربية والتعليم',
      subject: 'اللغة العربية',
      unit: 'الوحدة الأولى',
      lesson: 'أنواع الخبر',
      totalMarks: 10,
      durationMinutes: 15,
      questionCount: 2,
      questions: [
        {
          id: 'demo_eq_1',
          type: 'اختر الإجابة الصحيحة',
          prompt: 'في جملة "أصبحَ المجتهدونَ متفوقينَ" — ما إعراب (متفوقينَ)؟',
          options: [
            'خبر أصبح منصوب بالياء',
            'اسم أصبح مرفوع بالواو',
            'فاعل مرفوع بالواو',
            'نعت منصوب بالفتحة',
          ],
          points: 5,
          difficulty: 'easy',
          lesson: 'الأفعال الناسخة',
          skill: 'التطبيق النحوي واللغوي',
        },
        {
          id: 'demo_eq_2',
          type: 'اختر الإجابة الصحيحة',
          prompt: 'في جملة "الصدقُ يهدي إلى البر"، ما نوع الخبر؟',
          options: ['خبر مفرد', 'خبر جملة فعلية', 'خبر جملة اسمية', 'خبر شبه جملة'],
          points: 5,
          difficulty: 'medium',
          lesson: 'أنواع الخبر',
          skill: 'الفهم والاستيعاب',
        },
      ],
      targetGroupIds: ['demo_grp_1'],
      showResultsAfterSubmit: true,
      showAnswersToStudents: true,
      published: true,
      createdAt: created,
    },
  ];

  const attempts: ExamAttempt[] = [
    {
      id: 'demo_attm_1',
      examId: 'demo_exam_1',
      examTitle: exams[0].title,
      studentId: 'demo_stu_1',
      studentName: 'طالب نموذجي ١ (حساب عرض)',
      studentUid: 'demo_uid_1',
      attemptNumber: 1,
      status: 'graded',
      answers: {
        demo_eq_1: 'خبر أصبح منصوب بالياء',
        demo_eq_2: 'خبر جملة فعلية',
      },
      objectiveScore: 10,
      totalScore: 10,
      maxScore: 10,
      teacherFeedback: 'ممتاز — إجابات دقيقة ومنظمة (عرض نموذجي).',
      startedAt: created,
      submittedAt: created,
    },
  ];

  const remedialAssignments: RemedialAssignment[] = [];
  const homeworkSubmissions: HomeworkSubmission[] = [];
  const joinRequests: JoinRequest[] = [];
  const announcements: Announcement[] = [
    {
      id: 'demo_ann_1',
      title: 'مرحباً بكم في جولة الاطلاع والتجربة للمنصة',
      body: 'هذه نسخة عرض تفاعلية كاملة لاستكشاف كافة إمكانيات المنصة التعليمية وإدارتها الذكية دون إظهار أي بيانات حقيقية للطلاب.',
      category: 'توجيهات',
      targetType: 'all',
      pinned: true,
      createdAt: created,
    },
  ];
  const auditLogs: AuditLog[] = [
    {
      id: 'demo_log_1',
      actorUid: 'showcase',
      action: 'وضع الاطلاع التجريبي',
      summary: 'تم فتح المنصة عبر رابط الدعوة للاطلاع مع إخفاء جميع بيانات الطلاب الحقيقية.',
      createdAt: created,
    },
  ];
  const achievementsList: StudentAchievementState[] = [
    {
      studentId: 'demo_stu_1',
      points: 240,
      weeklyGoalSessions: 5,
      weeklyCompletedSessions: 4,
      streakDays: 6,
      earnedBadges: [
        {
          id: 'b_demo_1',
          title: 'نجم الأسبوع النموذجي',
          description: 'إتمام 4 جلسات تدريب متتالية',
          earnedAt: created,
          category: 'consistency',
        },
      ],
      certificates: [
        {
          id: 'cert_demo_1',
          title: 'شهادة تميّز نموذجية في اللغة العربية',
          reason: 'الدرجة النهائية 10/10 في نموذج التدريب التفاعلي',
          subject: 'اللغة العربية',
          issuedAt: created,
        },
      ],
      savedLibraryIds: ['demo_lib_1'],
      completedActivityIds: [],
      updatedAt: created,
    },
  ];
  const pointRewards: PointReward[] = [];
  const groupLeaderboard: GroupLeaderboardEntry[] = [
    {
      groupId: 'demo_grp_1',
      groupName: groups[0].name,
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الأول الإعدادي',
      subject: 'اللغة العربية',
      color: '#0A192F',
      studentCount: 18,
      totalPoints: 2150,
      averagePoints: 119,
      earlyAttendanceCount: 15,
      fullScoreCount: 12,
      updatedAt: created,
    },
    {
      groupId: 'demo_grp_2',
      groupName: groups[1].name,
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الثاني الإعدادي',
      subject: 'الدراسات الاجتماعية',
      color: '#C89B3C',
      studentCount: 16,
      totalPoints: 1820,
      averagePoints: 114,
      earlyAttendanceCount: 12,
      fullScoreCount: 9,
      updatedAt: created,
    },
  ];
  const rewardStoreItems: RewardStoreItem[] = [
    {
      id: 'demo_rew_1',
      title: 'شهادة تقدير مطبوعة ومعتمدة',
      description: 'مكافأة تحفيزية نموذجية للمتفوقين',
      pointsCost: 150,
      category: 'certificate',
      stock: 10,
      active: true,
      createdAt: created,
    },
  ];
  const rewardRedemptions: RewardRedemption[] = [];
  const makeupRequests: MakeupRequest[] = [];
  const booklets: BookletInventoryItem[] = [];
  const bookletDistributions: BookletDistribution[] = [];
  const studentQuestions: StudentQuestion[] = [];
  const liveQuizSessions: LiveQuizSessionSummary[] = [];

  const demoPortalSnapshot: StudentPortalSnapshot = {
    studentId: 'demo_stu_1',
    fullName: 'طالب نموذجي ١ (عرض تجريبي)',
    stage: 'المرحلة الإعدادية',
    grade: 'الصف الأول الإعدادي',
    system: 'التربية والتعليم',
    subjects: ['اللغة العربية', 'الدراسات الاجتماعية'],
    groupIds: ['demo_grp_1'],
    monthlyFee: 250,
    totalPaid: 250,
    attendanceSummary: attendance.slice(0, 1),
    evaluationsSummary: evaluations,
    paymentsSummary: payments,
    examResultsSummary: [
      {
        examId: 'demo_exam_1',
        examTitle: exams[0].title,
        totalScore: 10,
        maxScore: 10,
        submittedAt: created,
        status: 'graded',
        teacherFeedback: 'أداء ممتاز ومنظم (نموذج عرض).',
      },
    ],
    lessonMastery: [
      { name: 'أنواع الخبر', correct: 9, total: 10, pct: 90 },
      { name: 'الأفعال الناسخة', correct: 8, total: 10, pct: 80 },
    ],
    skillMastery: [
      { name: 'التطبيق النحوي واللغوي', correct: 9, total: 10, pct: 90 },
      { name: 'الفهم والاستيعاب', correct: 8, total: 10, pct: 80 },
    ],
    followUpPlan: 'نموذج خطة متابعة ذكية لتطوير مهارات الإعراب والفهم.',
    teacherFeedback: 'طالب مجتهد ومنتظم (مثال توضيحي للاطلاع).',
    updatedAt: created,
  };

  const demoExamCorrectAnswers: Record<string, Record<string, string>> = {
    demo_exam_1: {
      demo_eq_1: 'خبر أصبح منصوب بالياء',
      demo_eq_2: 'خبر جملة فعلية',
    },
  };

  const activities: InteractiveActivity[] = [
    {
      id: 'demo_act_1',
      title: 'بطاقات المراجعة: أنواع الخبر',
      activityType: 'flashcards',
      subject: 'اللغة العربية',
      grade: 'الصف الأول الإعدادي',
      lesson: 'أنواع الخبر',
      pointsReward: 15,
      items: [
        { id: 'da_1', label: 'العلمُ نورٌ — نوع الخبر؟', answer: 'خبر مفرد' },
        { id: 'da_2', label: 'الصدقُ يهدي إلى البر — نوع الخبر؟', answer: 'خبر جملة فعلية' },
        { id: 'da_3', label: 'الكتابُ فوقَ المكتب — نوع الخبر؟', answer: 'خبر شبه جملة' },
      ],
      published: true,
      createdAt: created,
    },
  ];

  const videoLessons: VideoLesson[] = [
    {
      id: 'demo_vid_1',
      title: 'شرح أنواع الخبر بأسلوب تفاعلي (حصة نموذجية)',
      description: 'حصة شرح متكاملة مع سبورة ذكية مرفقة وتدريب تطبيقي على أنواع الخبر.',
      provider: 'youtube',
      videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      stage: 'المرحلة الإعدادية',
      grade: 'الصف الأول الإعدادي',
      system: 'التربية والتعليم',
      subject: 'اللغة العربية',
      unit: 'الجملة الاسمية',
      lesson: 'أنواع الخبر',
      durationMinutes: 22,
      minWatchPercentToComplete: 70,
      watermarkEnabled: true,
      whiteboardId: 'demo_wb_1',
      attachmentLibraryIds: ['demo_lib_1'],
      published: true,
      groupIds: ['demo_grp_1'],
      createdByUid: 'showcase',
      createdAt: created,
      updatedAt: created,
    },
  ];

  const videoProgress: VideoWatchProgress[] = [
    {
      id: 'demo_vid_1_demo_stu_1',
      videoId: 'demo_vid_1',
      studentId: 'demo_stu_1',
      uid: 'demo_uid_1',
      watchedSeconds: 1120,
      durationSeconds: 1320,
      percentWatched: 85,
      completed: true,
      lastWatchedAt: created,
      updatedAt: created,
    },
  ];

  const whiteboards: SmartWhiteboard[] = [
    {
      id: 'demo_wb_1',
      title: 'سبورة شرح أنواع الخبر وخريطة الإعراب',
      subject: 'اللغة العربية',
      grade: 'الصف الأول الإعدادي',
      stage: 'المرحلة الإعدادية',
      boardTheme: 'navy_chalk',
      pages: [
        {
          id: 'demo_pg_1',
          title: 'أنواع الخبر الثلاثة',
          strokes: [
            {
              id: 's_1',
              tool: 'text',
              color: '#FACC15',
              width: 3,
              x: 0.9,
              y: 0.12,
              text: 'أنواع الخبر في الجملة الاسمية',
              fontSize: 28,
            },
            {
              id: 's_2',
              tool: 'text',
              color: '#F8FAFC',
              width: 3,
              x: 0.88,
              y: 0.28,
              text: '١) خبر مفرد: ما ليس جملة ولا شبه جملة (العلمُ نورٌ)',
              fontSize: 20,
            },
            {
              id: 's_3',
              tool: 'text',
              color: '#34D399',
              width: 3,
              x: 0.88,
              y: 0.44,
              text: '٢) خبر جملة (اسمية أو فعلية) + رابط يعود على المبتدأ',
              fontSize: 20,
            },
            {
              id: 's_4',
              tool: 'text',
              color: '#60A5FA',
              width: 3,
              x: 0.88,
              y: 0.6,
              text: '٣) خبر شبه جملة (ظرف أو جار ومجرور)',
              fontSize: 20,
            },
          ],
        },
      ],
      currentPageIndex: 0,
      isLive: false,
      sharedWithStudents: true,
      createdByUid: 'showcase',
      createdByName: invite.teacherName || 'الأستاذ أحمد أبو',
      createdAt: created,
      updatedAt: created,
    },
  ];

  const paymentTransferRequests: PaymentTransferRequest[] = [
    {
      id: 'demo_trf_1',
      studentId: 'demo_stu_1',
      studentName: 'طالب نموذجي ١ (عرض تجريبي)',
      studentUid: 'demo_uid_1',
      monthKey,
      amount: 250,
      method: 'vodafone_cash',
      senderPhoneLast4: '8888',
      transactionRef: 'VF-784512',
      receiptCode: `REC-${monthKey.replace('-', '')}-101`,
      status: 'pending',
      createdAt: created,
      updatedAt: created,
    },
  ];

  return {
    settings,
    groups,
    students,
    schedule,
    attendance,
    evaluations,
    payments,
    expenses,
    libraryItems,
    questionBank,
    exams,
    demoExamCorrectAnswers,
    attempts,
    remedialAssignments,
    homeworkSubmissions,
    joinRequests,
    announcements,
    auditLogs,
    achievementsList,
    pointRewards,
    groupLeaderboard,
    rewardStoreItems,
    rewardRedemptions,
    makeupRequests,
    booklets,
    bookletDistributions,
    studentQuestions,
    liveQuizSessions,
    activities,
    videoLessons,
    videoProgress,
    whiteboards,
    paymentTransferRequests,
    demoPortalSnapshot,
  };
}
