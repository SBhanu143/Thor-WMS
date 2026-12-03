import React from 'react';

interface ThunderHammerProps {
  size?: number;
  className?: string;
  animate?: boolean;
}

export const ThunderHammer: React.FC<ThunderHammerProps> = ({ size = 32, className = '', animate = false }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={animate ? { animation: 'hammerFloat 3.6s ease-in-out infinite' } : undefined}
      role="img"
      aria-label="THOR ARISE Hammer Emblem"
    >
      <defs>
        <linearGradient id="extTiHead" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a5abb8" />
          <stop offset="45%" stopColor="#262b38" />
          <stop offset="100%" stopColor="#090a0f" />
        </linearGradient>
        <linearGradient id="extGoldEnergy" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f3e5ab" />
          <stop offset="55%" stopColor="#d4b46a" />
          <stop offset="100%" stopColor="#a57f38" />
        </linearGradient>
      </defs>
      <g transform="rotate(-28 32 32)">
        <rect x="28.5" y="29" width="7" height="24" rx="2" fill="#151822" stroke="#64748b" strokeWidth="1" />
        <path d="M29 35 L35 39 M35 35 L29 39 M29 43 L35 47 M35 43 L29 47" stroke="url(#extGoldEnergy)" strokeWidth="1.15" />
        <polygon points="27,53 37,53 34,58 30,58" fill="#0f1118" stroke="#d4b46a" strokeWidth="1" />
        <polygon points="14,13 50,13 54,18 54,28 50,32 14,32 10,28 10,18" fill="url(#extTiHead)" stroke="#cbd5e1" strokeWidth="1.1" />
        <polygon points="18,16 46,16 48,19 48,26 46,29 18,29 16,26 16,19" fill="#07080b" stroke="#d4b46a" strokeWidth="0.9" />
        <path d="M23 19.5 L26 22.5 L23 25.5 M32 19 V26 M30 21.5 L34 19.5 M38 19.5 L41 25.5 M41 19.5 L38 25.5" stroke="url(#extGoldEnergy)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
};
