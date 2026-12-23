import React from 'react';
import type { PosterIllustrationKey } from '../../types/poster';

export const GlobeIllustration: React.FC<{ className?: string }> = ({ className = 'w-24 h-24' }) => (
  <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
    <defs>
      <radialGradient id="globeSea" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stopColor="#7DD3FC" />
        <stop offset="55%" stopColor="#0284C7" />
        <stop offset="100%" stopColor="#082F49" />
      </radialGradient>
      <linearGradient id="globeLand" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#BEF264" />
        <stop offset="60%" stopColor="#65A30D" />
        <stop offset="100%" stopColor="#3F6212" />
      </linearGradient>
      <linearGradient id="goldMetal" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="50%" stopColor="#D97706" />
        <stop offset="100%" stopColor="#92400E" />
      </linearGradient>
    </defs>
    {/* Orbital glow */}
    <ellipse
      cx="60"
      cy="55"
      rx="52"
      ry="20"
      transform="rotate(-18 60 55)"
      fill="none"
      stroke="#BAE6FD"
      strokeWidth="2.5"
      strokeOpacity="0.65"
    />
    {/* Stand base */}
    <path d="M40 107 L80 107 L73 98 L47 98 Z" fill="url(#goldMetal)" />
    <rect x="57" y="92" width="6" height="8" fill="url(#goldMetal)" />
    <path d="M60 12 A42 42 0 0 1 60 94" fill="none" stroke="url(#goldMetal)" strokeWidth="4" strokeLinecap="round" />
    {/* Sphere */}
    <circle cx="60" cy="53" r="38" fill="url(#globeSea)" stroke="#E0F2FE" strokeWidth="1.5" />
    {/* Continents */}
    <path
      d="M42 26 C52 22 65 24 74 32 C79 37 76 47 68 48 C62 49 58 43 53 45 C47 47 45 56 38 54 C33 52 34 33 42 26 Z"
      fill="url(#globeLand)"
    />
    <path
      d="M55 52 C64 50 76 55 79 65 C81 74 71 84 62 82 C55 80 51 64 55 52 Z"
      fill="url(#globeLand)"
    />
    <path
      d="M28 48 C34 45 39 54 36 66 C33 74 26 70 25 60 C24 54 25 50 28 48 Z"
      fill="url(#globeLand)"
    />
    {/* Specular highlight */}
    <ellipse cx="45" cy="36" rx="13" ry="8" transform="rotate(-30 45 36)" fill="#FFFFFF" fillOpacity="0.28" />
  </svg>
);

export const CapAndBooksIllustration: React.FC<{ className?: string }> = ({ className = 'w-24 h-24' }) => (
  <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="capGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#1E293B" />
        <stop offset="100%" stopColor="#020617" />
      </linearGradient>
    </defs>
    {/* Bottom green book */}
    <rect x="18" y="88" width="84" height="16" rx="4" fill="#15803D" stroke="#052E16" strokeWidth="1.2" />
    <rect x="24" y="91" width="70" height="10" rx="2" fill="#F8FAFC" />
    <rect x="20" y="88" width="12" height="16" rx="3" fill="#166534" />
    {/* Middle red book */}
    <rect x="22" y="70" width="78" height="17" rx="4" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.2" />
    <rect x="28" y="73" width="64" height="11" rx="2" fill="#FFFBEB" />
    <rect x="22" y="70" width="13" height="17" rx="3" fill="#991B1B" />
    {/* Top navy book */}
    <rect x="20" y="52" width="80" height="17" rx="4" fill="#0F2E5C" stroke="#081C3A" strokeWidth="1.2" />
    <rect x="26" y="55" width="66" height="11" rx="2" fill="#F1F5F9" />
    <rect x="20" y="52" width="13" height="17" rx="3" fill="#081C3A" />
    <line x1="40" y1="60" x2="72" y2="60" stroke="#D4AF37" strokeWidth="2" />
    {/* Graduation Cap */}
    <path d="M32 39 L88 39 L83 52 L37 52 Z" fill="url(#capGrad)" />
    <polygon points="60,18 106,33 60,46 14,33" fill="url(#capGrad)" stroke="#D4AF37" strokeWidth="1.5" />
    <circle cx="60" cy="32" r="3.5" fill="#FBBF24" />
    <path d="M60 32 L92 40 L92 60" fill="none" stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" />
    <rect x="89" y="58" width="6" height="9" rx="2" fill="#D97706" />
  </svg>
);

export const LaurelPageBadge: React.FC<{ pageNumber: number | string; subLabel?: string }> = ({
  pageNumber,
  subLabel,
}) => (
  <div className="relative inline-flex items-center justify-center w-16 h-16 shrink-0">
    <svg viewBox="0 0 80 80" className="w-full h-full drop-shadow-md" aria-hidden="true">
      <defs>
        <linearGradient id="sealGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      {/* Left & Right Laurel Wreath */}
      <path
        d="M16 56 C7 45 7 25 22 14 C18 24 18 42 25 53 Z"
        fill="url(#sealGold)"
      />
      <path
        d="M64 56 C73 45 73 25 58 14 C62 24 62 42 55 53 Z"
        fill="url(#sealGold)"
      />
      <circle cx="40" cy="40" r="24" fill="#FFFBEB" stroke="url(#sealGold)" strokeWidth="4.5" />
      <circle cx="40" cy="40" r="20" fill="none" stroke="#081C3A" strokeWidth="1" strokeDasharray="3 2" />
    </svg>
    <div className="absolute inset-0 flex flex-col items-center justify-center leading-none text-[#081C3A] font-display">
      {subLabel && <span className="text-[7px] font-bold text-[#92400E] mb-0.5">{subLabel}</span>}
      <span className="text-lg font-black tabular-nums">{pageNumber}</span>
    </div>
  </div>
);

export const LandmarksSkylineSvg: React.FC<{ className?: string }> = ({
  className = 'w-full h-28',
}) => (
  <svg viewBox="0 0 820 130" className={className} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="hillGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#4ADE80" />
        <stop offset="100%" stopColor="#15803D" />
      </linearGradient>
      <linearGradient id="pyrGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="50%" stopColor="#D97706" />
        <stop offset="100%" stopColor="#92400E" />
      </linearGradient>
      <radialGradient id="bookGlow" cx="50%" cy="65%" r="55%">
        <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
        <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
      </radialGradient>
    </defs>

    {/* Glow behind book */}
    <ellipse cx="410" cy="95" rx="180" ry="65" fill="url(#bookGlow)" />

    {/* Colosseum (Left) */}
    <g transform="translate(26, 48)">
      <path d="M5 55 L5 20 Q5 10 25 10 L95 10 Q105 18 105 55 Z" fill="#FDE68A" stroke="#92400E" strokeWidth="1.5" />
      <rect x="14" y="22" width="12" height="14" rx="6" fill="#78350F" />
      <rect x="34" y="22" width="12" height="14" rx="6" fill="#78350F" />
      <rect x="54" y="22" width="12" height="14" rx="6" fill="#78350F" />
      <rect x="74" y="22" width="12" height="14" rx="6" fill="#78350F" />
      <rect x="14" y="40" width="12" height="14" rx="6" fill="#78350F" />
      <rect x="34" y="40" width="12" height="14" rx="6" fill="#78350F" />
      <rect x="54" y="40" width="12" height="14" rx="6" fill="#78350F" />
      <rect x="74" y="40" width="12" height="14" rx="6" fill="#78350F" />
    </g>

    {/* Eiffel Tower */}
    <g transform="translate(155, 10)" stroke="#334155" strokeWidth="2.2" fill="none">
      <path d="M25 0 L19 35 L10 85 M25 0 L31 35 L40 85" strokeLinecap="round" />
      <line x1="16" y1="45" x2="34" y2="45" />
      <line x1="12" y1="62" x2="38" y2="62" />
      <path d="M16 85 Q25 68 34 85" />
    </g>

    {/* Pyramids of Giza (Right) */}
    <g transform="translate(625, 32)">
      <polygon points="85,12 20,76 150,76" fill="url(#pyrGrad)" stroke="#78350F" strokeWidth="1.5" />
      <polygon points="85,12 85,76 150,76" fill="#92400E" fillOpacity="0.45" />
      <polygon points="35,34 0,76 72,76" fill="url(#pyrGrad)" stroke="#78350F" strokeWidth="1.2" />
      <polygon points="150,42 115,76 185,76" fill="url(#pyrGrad)" stroke="#78350F" strokeWidth="1.2" />
    </g>

    {/* Rolling Green Landscape */}
    <path d="M0 100 Q200 72 410 92 T820 90 L820 130 L0 130 Z" fill="url(#hillGrad)" />

    {/* Open Illuminated Book Center */}
    <g transform="translate(275, 70)">
      <path d="M10 38 L135 46 L260 38 L245 48 L135 55 L25 48 Z" fill="#081C3A" />
      <path d="M16 34 C55 20 105 22 135 38 L135 44 C100 32 55 32 16 40 Z" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.2" />
      <path d="M254 34 C215 20 165 22 135 38 L135 44 C170 32 215 32 254 40 Z" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.2" />
      <line x1="42" y1="30" x2="112" y2="33" stroke="#94A3B8" strokeWidth="1.4" />
      <line x1="48" y1="35" x2="115" y2="37" stroke="#94A3B8" strokeWidth="1.4" />
      <line x1="158" y1="33" x2="228" y2="30" stroke="#94A3B8" strokeWidth="1.4" />
      <line x1="155" y1="37" x2="222" y2="35" stroke="#94A3B8" strokeWidth="1.4" />
    </g>
  </svg>
);

export const TopicSceneSvg: React.FC<{
  scene: PosterIllustrationKey;
  className?: string;
}> = ({ scene, className = 'w-full h-full' }) => {
  switch (scene) {
    case 'mountains':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="skyMtn" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#BAE6FD" />
            </linearGradient>
          </defs>
          <rect width="180" height="110" fill="url(#skyMtn)" />
          <polygon points="10,110 62,25 114,110" fill="#334155" />
          <polygon points="62,25 82,58 70,56 62,64 53,53 43,57" fill="#F8FAFC" />
          <polygon points="68,110 120,16 175,110" fill="#1E293B" />
          <polygon points="120,16 142,50 129,48 120,58 109,46 98,51" fill="#FFFFFF" />
          <path d="M0 95 Q90 82 180 96 L180 110 L0 110 Z" fill="#15803D" />
        </svg>
      );
    case 'plateau':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#FDE68A" />
          <circle cx="145" cy="24" r="14" fill="#F59E0B" />
          <path d="M0 78 Q90 68 180 80 L180 110 L0 110 Z" fill="#D97706" />
          <path d="M32 76 L46 38 L124 38 L138 76 Z" fill="#B45309" stroke="#78350F" strokeWidth="1.5" />
          <rect x="46" y="38" width="78" height="7" fill="#F59E0B" />
          <path d="M18 96 Q90 88 165 98 L180 110 L0 110 Z" fill="#FBBF24" />
        </svg>
      );
    case 'river':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#7DD3FC" />
          <path d="M0 44 Q90 36 180 46 L180 110 L0 110 Z" fill="#4ADE80" />
          <path d="M118 42 C96 58 128 72 80 84 C45 93 65 103 42 110 L96 110 C115 96 105 84 134 72 C156 62 135 50 144 42 Z" fill="#0284C7" />
          <circle cx="28" cy="54" r="12" fill="#15803D" />
          <circle cx="42" cy="58" r="10" fill="#166534" />
          <circle cx="152" cy="58" r="11" fill="#15803D" />
        </svg>
      );
    case 'map':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#38BDF8" />
          <path d="M22 25 Q45 14 68 28 Q75 45 55 58 Q35 64 24 44 Z" fill="#FACC15" stroke="#854D0E" strokeWidth="1.2" />
          <path d="M74 22 Q115 12 152 28 Q162 56 136 70 Q112 74 96 56 Q72 50 74 22 Z" fill="#4ADE80" stroke="#166534" strokeWidth="1.2" />
          <path d="M78 58 Q104 54 106 84 Q90 98 76 80 Z" fill="#FB923C" stroke="#9A3412" strokeWidth="1.2" />
          <path d="M138 74 Q158 70 160 88 Q144 96 135 84 Z" fill="#A3E635" stroke="#3F6212" strokeWidth="1.2" />
          <line x1="0" y1="55" x2="180" y2="55" stroke="#FFFFFF" strokeDasharray="4 4" strokeOpacity="0.6" />
          <line x1="90" y1="0" x2="90" y2="110" stroke="#FFFFFF" strokeDasharray="4 4" strokeOpacity="0.6" />
        </svg>
      );
    case 'mine':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#BAE6FD" />
          <path d="M0 110 L40 42 L105 32 L180 110 Z" fill="#78350F" />
          <polygon points="55,110 86,58 118,110" fill="#475569" />
          <polygon points="105,110 135,72 168,110" fill="#334155" />
          {/* Dump truck silhouette */}
          <rect x="26" y="72" width="44" height="22" rx="4" fill="#F59E0B" />
          <rect x="70" y="78" width="18" height="16" rx="3" fill="#D97706" />
          <circle cx="38" cy="96" r="7" fill="#0F172A" />
          <circle cx="76" cy="96" r="7" fill="#0F172A" />
          {/* Gold nugget shimmer */}
          <polygon points="122,42 134,35 142,46 128,52" fill="#FACC15" />
        </svg>
      );
    case 'energy':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#7DD3FC" />
          <path d="M0 80 Q90 68 180 78 L180 110 L0 110 Z" fill="#22C55E" />
          {/* Wind turbine */}
          <line x1="40" y1="36" x2="40" y2="85" stroke="#F8FAFC" strokeWidth="3.5" />
          <circle cx="40" cy="36" r="4" fill="#0F172A" />
          <path d="M40 36 L25 14 M40 36 L62 42 M40 36 L30 58" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          {/* Solar panel */}
          <polygon points="108,86 158,74 166,94 116,104" fill="#0F2E5C" stroke="#E2E8F0" strokeWidth="2" />
          {/* Oil barrel */}
          <rect x="74" y="68" width="22" height="30" rx="3" fill="#1E293B" stroke="#F59E0B" strokeWidth="1.5" />
          <line x1="74" y1="78" x2="96" y2="78" stroke="#F59E0B" strokeWidth="2" />
        </svg>
      );
    case 'population':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#FEF3C7" />
          <rect x="14" y="50" width="24" height="60" fill="#94A3B8" />
          <rect x="44" y="34" width="28" height="76" fill="#64748B" />
          <rect x="122" y="42" width="26" height="68" fill="#475569" />
          {/* People */}
          {[56, 78, 100, 122].map((cx, i) => (
            <g key={cx} transform={`translate(${cx}, ${66 + (i % 2) * 4})`}>
              <circle cx="0" cy="0" r="8" fill={i % 2 === 0 ? '#0F2E5C' : '#B91C1C'} />
              <path d="M-11 28 C-11 14 11 14 11 28 Z" fill={i % 2 === 0 ? '#1D4ED8' : '#DC2626'} />
            </g>
          ))}
        </svg>
      );
    case 'climate':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="90" height="110" fill="#FDE68A" />
          <rect x="90" width="90" height="110" fill="#BAE6FD" />
          <circle cx="44" cy="36" r="18" fill="#F59E0B" />
          <path d="M112 52 Q125 32 142 44 Q158 38 162 56 Z" fill="#FFFFFF" />
          <line x1="122" y1="62" x2="118" y2="76" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="138" y1="62" x2="134" y2="76" stroke="#0284C7" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="83" y="20" width="14" height="70" rx="7" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2" />
          <circle cx="90" cy="80" r="6" fill="#DC2626" />
          <rect x="88" y="42" width="4" height="36" fill="#DC2626" />
        </svg>
      );
    case 'water':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#E0F2FE" />
          <path d="M0 15 Q90 35 180 15 L180 110 L0 110 Z" fill="#0369A1" fillOpacity="0.2" />
          <path d="M90 16 C115 48 122 68 112 85 C102 98 78 98 68 85 C58 68 65 48 90 16 Z" fill="#0284C7" stroke="#BAE6FD" strokeWidth="2" />
          <ellipse cx="82" cy="54" rx="5" ry="12" transform="rotate(-15 82 54)" fill="#FFFFFF" fillOpacity="0.5" />
          <path d="M25 95 Q90 85 155 95" stroke="#0369A1" strokeWidth="3" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'history_scroll':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#FEF3C7" />
          <rect x="24" y="22" width="96" height="66" rx="6" fill="#FDE68A" stroke="#B45309" strokeWidth="2" />
          <line x1="38" y1="38" x2="104" y2="38" stroke="#92400E" strokeWidth="2.5" />
          <line x1="38" y1="50" x2="104" y2="50" stroke="#92400E" strokeWidth="2.5" />
          <line x1="38" y1="62" x2="90" y2="62" stroke="#92400E" strokeWidth="2.5" />
          <circle cx="136" cy="64" r="24" fill="#FFFBEB" stroke="#B45309" strokeWidth="4" />
          <polygon points="136,45 141,64 136,83 131,64" fill="#DC2626" />
        </svg>
      );
    case 'exam_quill':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#EFF6FF" />
          <rect x="26" y="16" width="84" height="80" rx="5" fill="#FFFFFF" stroke="#1E3A8A" strokeWidth="2" />
          <line x1="40" y1="34" x2="96" y2="34" stroke="#CBD5E1" strokeWidth="3" />
          <line x1="40" y1="48" x2="96" y2="48" stroke="#CBD5E1" strokeWidth="3" />
          <line x1="40" y1="62" x2="86" y2="62" stroke="#CBD5E1" strokeWidth="3" />
          <path d="M44 76 L52 84 L66 68" fill="none" stroke="#16A34A" strokeWidth="4" strokeLinecap="round" />
          <path d="M112 88 L148 22 C154 20 156 32 138 56 Z" fill="#FBBF24" stroke="#92400E" strokeWidth="1.5" />
        </svg>
      );
    case 'atom':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#EEF2FF" />
          <ellipse cx="90" cy="55" rx="52" ry="20" transform="rotate(30 90 55)" fill="none" stroke="#4F46E5" strokeWidth="3" />
          <ellipse cx="90" cy="55" rx="52" ry="20" transform="rotate(-30 90 55)" fill="none" stroke="#0EA5E9" strokeWidth="3" />
          <ellipse cx="90" cy="55" rx="52" ry="20" transform="rotate(90 90 55)" fill="none" stroke="#D97706" strokeWidth="3" />
          <circle cx="90" cy="55" r="10" fill="#0F2E5C" />
        </svg>
      );
    case 'classroom':
      return (
        <svg viewBox="0 0 180 110" className={className} aria-hidden="true">
          <rect width="180" height="110" fill="#E0F2FE" />
          <rect x="22" y="16" width="136" height="66" rx="6" fill="#064E3B" stroke="#D97706" strokeWidth="4" />
          <line x1="42" y1="36" x2="138" y2="36" stroke="#A7F3D0" strokeWidth="2.5" />
          <line x1="56" y1="52" x2="124" y2="52" stroke="#FDE68A" strokeWidth="2.5" />
          <rect x="52" y="88" width="76" height="10" rx="3" fill="#92400E" />
        </svg>
      );
    case 'landmarks':
      return <LandmarksSkylineSvg className={className} />;
    case 'globe':
      return <GlobeIllustration className={className} />;
    case 'books':
    default:
      return <CapAndBooksIllustration className={className} />;
  }
};
