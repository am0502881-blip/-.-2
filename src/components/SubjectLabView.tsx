import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Database,
  FilePlus2,
  Globe,
  MapPin,
  Printer,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { copyTextSafely, formatUserError, safeParseJsonResponse } from '../lib/clipboard';
import { makeId, saveInteractiveActivity, saveQuestionBankItem } from '../services/platformService';
import type { ArabicLabResult, InteractiveActivity, QuestionItem } from '../types';

interface MapPinDraft {
  id: string;
  label: string;
  answer: string;
  hint?: string;
  xPct: number;
  yPct: number;
}

interface SubjectLabViewProps {
  grades: string[];
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onExportQuestionsToBuilder?: (payload: {
    title: string;
    subject: string;
    grade: string;
    questions: QuestionItem[];
    answerKey: Array<{ id: string; type: string; correctAnswer: string; explanation?: string; points: number }>;
  }) => void;
  onRefresh?: () => Promise<void> | void;
}

export const SubjectLabView: React.FC<SubjectLabViewProps> = ({
  grades,
  onNotify,
  onExportQuestionsToBuilder,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<'arabic' | 'maps'>('arabic');

  // Arabic Lab State
  const [arabicParagraph, setArabicParagraph] = useState('');
  const [arabicGrade, setArabicGrade] = useState(grades[3] || 'الصف الأول الإعدادي');
  const [arabicLoading, setArabicLoading] = useState(false);
  const [arabicResult, setArabicResult] = useState<ArabicLabResult | null>(null);
  const [copiedVocalized, setCopiedVocalized] = useState(false);
  const [savedQIds, setSavedQIds] = useState<Record<string, boolean>>({});

  // Blank Map Builder State
  const [mapRegion, setMapRegion] = useState<'egypt' | 'arab_world' | 'ancient_world'>('egypt');
  const [mapTitle, setMapTitle] = useState('خريطة مصر الصماء — المعالم الجغرافية والتاريخية');
  const [mapGrade, setMapGrade] = useState(grades[0] || 'الصف الرابع الابتدائي');
  const [mapSubject, setMapSubject] = useState<'الدراسات الاجتماعية' | 'التاريخ'>('الدراسات الاجتماعية');
  const [customMapDataUrl, setCustomMapDataUrl] = useState('');
  const [pins, setPins] = useState<MapPinDraft[]>([
    { id: 'pin_1', label: 'رقم 1 على الخريطة', answer: 'دلتا النيل', hint: 'الشمال عند مصب النهر', xPct: 50, yPct: 22 },
    { id: 'pin_2', label: 'رقم 2 على الخريطة', answer: 'البحر الأحمر', hint: 'شرق مصر', xPct: 74, yPct: 52 },
  ]);
  const [savingMap, setSavingMap] = useState(false);
  const mapBoxRef = useRef<HTMLDivElement>(null);

  const handleAnalyzeArabic = async () => {
    if (arabicParagraph.trim().length < 15) {
      onNotify('يرجى لصق فقرة نحوية لا تقل عن 15 حرفاً.', 'error');
      return;
    }
    setArabicLoading(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/arabic-lab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          paragraph: arabicParagraph.trim(),
          grade: arabicGrade,
          questionCount: 5,
        }),
      });
      const data = await safeParseJsonResponse<ArabicLabResult & { error?: string }>(resp);
      if (!resp.ok) throw new Error(data.error || 'تعذر تحليل الفقرة.');
      setArabicResult(data);
      setSavedQIds({});
      onNotify('تم تشكيل الفقرة وإعداد جدول الإعراب والاستخراجات والأسئلة!', 'success');
    } catch (err) {
      onNotify(formatUserError(err, 'فشل التحليل النحوي.'), 'error');
    } finally {
      setArabicLoading(false);
    }
  };

  const handleCopyVocalized = async () => {
    if (!arabicResult?.vocalizedText) return;
    const copied = await copyTextSafely(arabicResult.vocalizedText);
    if (copied) {
      setCopiedVocalized(true);
      setTimeout(() => setCopiedVocalized(false), 1800);
    } else {
      onNotify('تعذر النسخ التلقائي في المتصفح — يمكنك تحديد النص ونسخه يدوياً.', 'info');
    }
  };

  const handleSpeakArabic = (text: string) => {
    if (!('speechSynthesis' in window)) {
      onNotify('المتصفح لا يدعم القراءة الصوتية المباشرة.', 'info');
      return;
    }
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'ar-EG';
    utt.rate = 0.95;
    window.speechSynthesis.speak(utt);
  };

  const handleSaveArabicQuestionToBank = async (q: ArabicLabResult['questions'][number]) => {
    try {
      await saveQuestionBankItem({
        id: makeId('qb'),
        type: q.type as QuestionItem['type'],
        grade: arabicGrade,
        subject: 'اللغة العربية',
        unit: 'النحو والتطبيقات',
        lesson: 'تطبيق نحوي',
        skill: q.skill || 'النحو والإعراب',
        difficulty: q.difficulty || 'medium',
        prompt: q.prompt,
        options: q.options || [],
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        points: q.points || 1,
        createdAt: new Date().toISOString(),
      });
      setSavedQIds((prev) => ({ ...prev, [q.id]: true }));
      onNotify('تم حفظ السؤال في بنك الأسئلة!', 'success');
      if (onRefresh) await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر الحفظ.', 'error');
    }
  };

  const handleExportArabicQuestions = () => {
    if (!arabicResult || !onExportQuestionsToBuilder) return;
    onExportQuestionsToBuilder({
      title: `تطبيق نحوي وإعراب — ${arabicGrade}`,
      subject: 'اللغة العربية',
      grade: arabicGrade,
      questions: arabicResult.questions.map((q) => ({
        id: q.id,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        points: q.points || 1,
        difficulty: q.difficulty || 'medium',
        skill: q.skill || 'النحو والإعراب',
      })),
      answerKey: arabicResult.questions.map((q) => ({
        id: q.id,
        type: q.type,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation,
        points: q.points || 1,
      })),
    });
  };

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!mapBoxRef.current) return;
    const rect = mapBoxRef.current.getBoundingClientRect();
    const xPct = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const yPct = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    const nextNum = pins.length + 1;
    setPins((prev) => [
      ...prev,
      {
        id: makeId('pin'),
        label: `رقم ${nextNum} على الخريطة`,
        answer: '',
        hint: '',
        xPct: Math.max(4, Math.min(96, xPct)),
        yPct: Math.max(4, Math.min(96, yPct)),
      },
    ]);
  };

  const handleUploadCustomMap = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomMapDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublishMapActivity = async () => {
    const validPins = pins.filter((p) => p.answer.trim());
    if (validPins.length === 0) {
      onNotify('يرجى تحديد نقطة واحدة على الخريطة مع كتابة اسم المعلم الجغرافي.', 'error');
      return;
    }
    setSavingMap(true);
    try {
      const act: InteractiveActivity = {
        id: makeId('act'),
        title: mapTitle.trim() || 'نشاط خريطة صماء تفاعلي',
        activityType: 'map_pin',
        subject: mapSubject,
        grade: mapGrade,
        unit: 'تدريب الخرائط الصماء',
        lesson: mapRegion === 'egypt' ? 'خريطة مصر' : mapRegion === 'arab_world' ? 'الوطن العربي' : 'العالم القديم',
        pointsReward: Math.max(10, validPins.length * 5),
        mapRegion,
        items: validPins.map((p, idx) => ({
          id: p.id,
          label: `نقطة (${idx + 1})`,
          answer: p.answer.trim(),
          hint: p.hint?.trim() || '',
          xPct: p.xPct,
          yPct: p.yPct,
        })),
        published: true,
        createdAt: new Date().toISOString(),
      };
      await saveInteractiveActivity(act);
      onNotify('تم نشر نشاط الخريطة الصماء التفاعلي للطلاب بنجاح!', 'success');
      if (onRefresh) await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذر نشر نشاط الخريطة.', 'error');
    } finally {
      setSavingMap(false);
    }
  };

  const renderBuiltInMapSvg = () => {
    if (mapRegion === 'egypt') {
      return (
        <svg viewBox="0 0 400 340" className="w-full h-full select-none pointer-events-none">
          <rect width="400" height="340" fill="#EFF6FF" />
          {/* Mediterranean */}
          <path d="M0,0 L400,0 L400,62 C330,72 280,55 215,62 C155,70 90,55 0,72 Z" fill="#BFDBFE" />
          {/* Egypt Polygon */}
          <path
            d="M45,75 L155,66 L215,58 L255,68 L280,108 L295,122 L338,245 L350,295 L85,295 L65,205 L48,135 Z"
            fill="#FEF3C7"
            stroke="#92400E"
            strokeWidth="2.5"
          />
          {/* Sinai */}
          <path d="M255,68 L302,60 L318,125 L292,158 L272,112 Z" fill="#FDE68A" stroke="#92400E" strokeWidth="2" />
          {/* Red Sea */}
          <path d="M276,105 L295,152 L365,320 L400,320 L400,85 L312,92 Z" fill="#BFDBFE" />
          {/* Nile & Delta */}
          <path d="M205,295 C215,245 232,190 218,125 L198,64 M218,125 L246,66" fill="none" stroke="#2563EB" strokeWidth="3.5" />
          <text x="195" y="34" fontSize="11" fill="#1E40AF" fontWeight="bold">البحر المتوسط</text>
          <text x="322" y="195" fontSize="11" fill="#1E40AF" fontWeight="bold">البحر الأحمر</text>
        </svg>
      );
    }
    if (mapRegion === 'arab_world') {
      return (
        <svg viewBox="0 0 480 300" className="w-full h-full select-none pointer-events-none">
          <rect width="480" height="300" fill="#EFF6FF" />
          {/* North Africa Arab Wing */}
          <path
            d="M35,85 L125,75 L235,98 L270,115 L268,215 L180,238 L95,210 L42,165 Z"
            fill="#FEF3C7"
            stroke="#92400E"
            strokeWidth="2.2"
          />
          {/* Arabian Peninsula & Levant */}
          <path
            d="M276,82 L338,75 L370,110 L435,155 L415,218 L325,222 L285,155 Z"
            fill="#FDE68A"
            stroke="#92400E"
            strokeWidth="2.2"
          />
          <text x="150" y="46" fontSize="11" fill="#1E40AF" fontWeight="bold">البحر المتوسط</text>
          <text x="275" y="180" fontSize="10" fill="#1E40AF" fontWeight="bold">البحر الأحمر</text>
          <text x="380" y="255" fontSize="10" fill="#1E40AF" fontWeight="bold">بحر العرب</text>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 480 300" className="w-full h-full select-none pointer-events-none">
        <rect width="480" height="300" fill="#EFF6FF" />
        <path d="M55,65 L195,55 L220,110 L90,120 Z" fill="#E2E8F0" stroke="#475569" strokeWidth="1.8" />
        <path d="M70,135 L215,130 L240,245 L110,255 Z" fill="#FEF3C7" stroke="#92400E" strokeWidth="2" />
        <path d="M225,58 L415,65 L425,180 L255,175 Z" fill="#FDE68A" stroke="#92400E" strokeWidth="2" />
        <text x="120" y="92" fontSize="10" fill="#334155" fontWeight="bold">أوروبا</text>
        <text x="145" y="195" fontSize="11" fill="#92400E" fontWeight="bold">أفريقيا</text>
        <text x="320" y="120" fontSize="11" fill="#92400E" fontWeight="bold">آسيا</text>
      </svg>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubTab('arabic')}
          className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 border transition ${
            subTab === 'arabic'
              ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          مختبر اللغة العربية (تشكيل وإعراب واستخراج)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('maps')}
          className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-2 border transition ${
            subTab === 'maps'
              ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <Globe className="w-4 h-4" />
          مختبر الخرائط الصماء والتاريخ (الدراسات والتاريخ)
        </button>
      </div>

      {subTab === 'arabic' ? (
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-[#0A192F] dark:text-white">
                  مختبر التشكيل الكامل والإعراب التلقائي
                </h3>
                <p className="text-xs font-bold text-slate-500">
                  الصق أي قطعة نحوية ليقوم الذكاء الاصطناعي بضبطها بالشكل وإعراب كلماتها وتوليد استخراجات وأسئلة امتحان
                </p>
              </div>
              <select
                value={arabicGrade}
                onChange={(e) => setArabicGrade(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-black"
              >
                {grades.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>

            <textarea
              rows={4}
              value={arabicParagraph}
              onChange={(e) => setArabicParagraph(e.target.value)}
              placeholder="مثال: إن العمل الجاد طريق التقدم والرقي، ويسعى المخلصون في بناء الوطن مخلصين، فحافظوا يا أبنائي على نهضة مصر الحبيبة..."
              className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-[#0A192F] dark:text-white leading-loose"
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAnalyzeArabic}
                disabled={arabicLoading}
                className="px-6 py-3 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black text-sm hover:bg-[#13294B] disabled:opacity-60 flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                {arabicLoading ? 'جارٍ الضبط بالشكل والإعراب...' : 'تشكيل وإعراب واستخراج بالذكاء الاصطناعي'}
              </button>
            </div>
          </div>

          {arabicResult && (
            <div className="space-y-5">
              {/* Vocalized Text */}
              <div className="bg-amber-50/70 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-800 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-black text-[#0A192F] dark:text-amber-200">الفقرة مضبوطة بالشكل الكامل</h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleSpeakArabic(arabicResult.vocalizedText)}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-amber-300 text-xs font-black text-[#0A192F] dark:text-white flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      قراءة صوتية
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyVocalized}
                      className="px-3 py-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black flex items-center gap-1.5"
                    >
                      {copiedVocalized ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedVocalized ? 'تم النسخ' : 'نسخ النص المشكول'}
                    </button>
                  </div>
                </div>
                <p className="text-base font-bold text-[#0A192F] dark:text-white leading-loose bg-white dark:bg-slate-900 p-4 rounded-xl border border-amber-100 dark:border-slate-800">
                  {arabicResult.vocalizedText}
                </p>
              </div>

              {/* I'rab Table + Estekhrag */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-sm font-black text-[#0A192F] dark:text-white">جدول الإعراب التفصيلي</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 font-black">
                          <th className="py-2 px-2">الكلمة</th>
                          <th className="py-2 px-2">الإعراب النموذجي</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {arabicResult.irabWords.map((row, idx) => (
                          <tr key={idx}>
                            <td className="py-2.5 px-2 font-black text-[#0A192F] dark:text-[#D4AF37] whitespace-nowrap">
                              {row.word}
                            </td>
                            <td className="py-2.5 px-2 font-bold text-slate-700 dark:text-slate-300 leading-relaxed">
                              {row.irab}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                  <h4 className="text-sm font-black text-[#0A192F] dark:text-white">الاستخراجات النحوية</h4>
                  <div className="space-y-2.5">
                    {arabicResult.estekhrag.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-[#C89B3C]">{item.category}</span>
                          <span className="text-xs font-black text-[#0A192F] dark:text-white bg-white dark:bg-slate-900 px-2.5 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                            {item.extracted}
                          </span>
                        </div>
                        <p className="text-[11px] font-bold text-slate-600 dark:text-slate-400">{item.explanation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Generated Nahw Questions */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-black text-[#0A192F] dark:text-white">
                    أسئلة نحوية مقترحة على القطعة ({arabicResult.questions.length})
                  </h4>
                  {onExportQuestionsToBuilder && (
                    <button
                      type="button"
                      onClick={handleExportArabicQuestions}
                      className="px-4 py-2 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black flex items-center gap-1.5"
                    >
                      <FilePlus2 className="w-4 h-4" />
                      نقل إلى مصنع الامتحانات
                    </button>
                  )}
                </div>
                <div className="space-y-2.5">
                  {arabicResult.questions.map((q, idx) => (
                    <div
                      key={q.id}
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-xs font-black text-[#0A192F] dark:text-white">
                          {idx + 1}. {q.prompt}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          الإجابة: {q.correctAnswer} — {q.explanation}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(savedQIds[q.id])}
                        onClick={() => handleSaveArabicQuestionToBank(q)}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-600 text-[11px] font-black text-[#0A192F] dark:text-white hover:bg-white dark:hover:bg-slate-800 disabled:opacity-50 shrink-0 flex items-center gap-1"
                      >
                        <Database className="w-3.5 h-3.5" />
                        {savedQIds[q.id] ? 'تم الحفظ ✓' : 'حفظ بالبنك'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Interactive Map Canvas */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-black text-[#0A192F] dark:text-white">
                  منشئ الخرائط الصماء التفاعلي
                </h3>
                <p className="text-xs font-bold text-slate-500">
                  انقر في أي مكان على الخريطة لإضافة نقطة مرقّمة ثم اكتب المدلول الجغرافي لها
                </p>
              </div>
              <label className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                رفع صورة خريطة خاصة
                <input type="file" accept="image/*" onChange={handleUploadCustomMap} className="hidden" />
              </label>
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                { id: 'egypt', label: 'خريطة مصر الصماء' },
                { id: 'arab_world', label: 'خريطة الوطن العربي' },
                { id: 'ancient_world', label: 'العالم القديم' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setCustomMapDataUrl('');
                    setMapRegion(m.id as 'egypt' | 'arab_world' | 'ancient_world');
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black border ${
                    !customMapDataUrl && mapRegion === m.id
                      ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div
              ref={mapBoxRef}
              onClick={handleMapClick}
              className="relative w-full aspect-[4/3] rounded-2xl border-2 border-dashed border-[#C89B3C]/60 overflow-hidden cursor-crosshair bg-sky-50"
            >
              {customMapDataUrl ? (
                <img src={customMapDataUrl} alt="خريطة" className="w-full h-full object-contain pointer-events-none" />
              ) : (
                renderBuiltInMapSvg()
              )}

              {pins.map((pin, idx) => (
                <div
                  key={pin.id}
                  style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                >
                  <div className="w-7 h-7 rounded-full bg-rose-600 text-white border-2 border-white shadow-lg flex items-center justify-center text-xs font-black tabular-nums">
                    {idx + 1}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Map Pins & Publish Sidebar */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-black text-slate-600 dark:text-slate-300 mb-1">عنوان التدريب</label>
                <input
                  type="text"
                  value={mapTitle}
                  onChange={(e) => setMapTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={mapSubject}
                  onChange={(e) => setMapSubject(e.target.value as 'الدراسات الاجتماعية' | 'التاريخ')}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  <option value="الدراسات الاجتماعية">الدراسات الاجتماعية</option>
                  <option value="التاريخ">التاريخ</option>
                </select>
                <select
                  value={mapGrade}
                  onChange={(e) => setMapGrade(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  {grades.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              <div className="text-xs font-black text-[#0A192F] dark:text-white flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-rose-600" />
                النقاط المحددة على الخريطة ({pins.length})
              </div>
              {pins.map((pin, idx) => (
                <div
                  key={pin.id}
                  className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-rose-600 tabular-nums">نقطة #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => setPins((prev) => prev.filter((p) => p.id !== pin.id))}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={pin.answer}
                    onChange={(e) =>
                      setPins((prev) => prev.map((p) => (p.id === pin.id ? { ...p, answer: e.target.value } : p)))
                    }
                    placeholder="الإجابة الصحيحة (مثال: السد العالي)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold"
                  />
                  <input
                    type="text"
                    value={pin.hint || ''}
                    onChange={(e) =>
                      setPins((prev) => prev.map((p) => (p.id === pin.id ? { ...p, hint: e.target.value } : p)))
                    }
                    placeholder="تلميح اختياري للطالب"
                    className="w-full px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={handlePublishMapActivity}
                disabled={savingMap}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black text-xs hover:bg-[#13294B] disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                {savingMap ? 'جارٍ النشر...' : 'نشر للطلاب كنشاط خريطة تفاعلي'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                طباعة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
