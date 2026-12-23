import React from 'react';
import { CheckCircle2, Circle, Clock, Map } from 'lucide-react';

export interface RoadmapMilestone {
  id: string;
  title: string;
  pct: number; // >= 80 mastered (green), 1..79 active (gold), 0 upcoming (gray)
}

interface CurriculumRoadmapStripProps {
  milestones: RoadmapMilestone[];
  title?: string;
}

export const CurriculumRoadmapStrip: React.FC<CurriculumRoadmapStripProps> = ({
  milestones,
  title = 'خريطة شريط المنهج التفاعلي',
}) => {
  if (milestones.length === 0) return null;

  const masteredCount = milestones.filter((m) => m.pct >= 80).length;
  const overallPct = Math.round((masteredCount / milestones.length) * 100);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4 no-print">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Map className="w-4 h-4 text-[#C89B3C]" />
          <h3 className="text-sm font-black text-[#0A192F] dark:text-white">{title}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-500 tabular-nums">
          <span className="inline-flex items-center gap-1 text-emerald-600">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> أتقنه ({masteredCount})
          </span>
          <span className="inline-flex items-center gap-1 text-amber-600">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37]" /> جاري المذاكرة
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" /> قادم
          </span>
          <strong className="text-[#0A192F] dark:text-[#FDE68A]">{overallPct}% إتقان</strong>
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="flex items-start gap-0 min-w-max">
          {milestones.slice(0, 12).map((m, idx) => {
            const state = m.pct >= 80 ? 'done' : m.pct > 0 ? 'active' : 'upcoming';
            const isLast = idx === Math.min(milestones.length, 12) - 1;
            return (
              <div key={m.id} className="flex items-start">
                <div className="w-28 flex flex-col items-center text-center gap-1.5 px-1">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition ${
                      state === 'done'
                        ? 'bg-emerald-600 border-emerald-700 text-white shadow-sm'
                        : state === 'active'
                        ? 'bg-[#D4AF37] border-[#C89B3C] text-[#0A192F] shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-400'
                    }`}
                  >
                    {state === 'done' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : state === 'active' ? (
                      <Clock className="w-5 h-5" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </div>
                  <div className="text-[11px] font-bold text-[#0A192F] dark:text-slate-200 line-clamp-2 leading-snug">
                    {m.title}
                  </div>
                  <div
                    className={`text-[10.5px] font-black tabular-nums ${
                      state === 'done'
                        ? 'text-emerald-600'
                        : state === 'active'
                        ? 'text-amber-600'
                        : 'text-slate-400'
                    }`}
                  >
                    {m.pct > 0 ? `${m.pct}%` : 'قادم'}
                  </div>
                </div>
                {!isLast && (
                  <div
                    className={`w-8 h-1 rounded-full mt-[18px] -mx-2 shrink-0 ${
                      state === 'done'
                        ? 'bg-emerald-500'
                        : state === 'active'
                        ? 'bg-[#D4AF37]/70'
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
