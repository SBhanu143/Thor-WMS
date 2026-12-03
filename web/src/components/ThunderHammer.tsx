import React, { useState, useId } from 'react';
import './ThunderHammer.css';

interface ThunderHammerProps {
  size?: number;
  className?: string;
  interactive?: boolean;
  onActivate?: () => void;
}

export const ThunderHammer: React.FC<ThunderHammerProps> = ({
  size = 200,
  className = '',
  interactive = false,
  onActivate,
}) => {
  const [surging, setSurging] = useState(false);
  const uid = useId().replace(/:/g, '');

  const handleClick = () => {
    if (!interactive && !onActivate) return;
    setSurging(true);
    setTimeout(() => setSurging(false), 650);
    onActivate?.();
  };

  return (
    <div
      className={`thunder-hammer-container ${interactive ? 'interactive' : ''} ${surging ? 'surging' : ''} ${className}`}
      style={{ width: size, height: size }}
      onClick={handleClick}
      role="img"
      aria-label="THOR ARISE Hammer Emblem"
    >
      <svg
        viewBox="0 0 120 120"
        xmlns="http://www.w3.org/2000/svg"
        className="thunder-hammer-svg"
        width="100%"
        height="100%"
      >
        <defs>
          <linearGradient id={`ti-head-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="35%" stopColor="#2b3040" />
            <stop offset="72%" stopColor="#161923" />
            <stop offset="100%" stopColor="#090a0f" />
          </linearGradient>

          <linearGradient id={`ti-core-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0d0f17" />
            <stop offset="100%" stopColor="#06070b" />
          </linearGradient>

          <linearGradient id={`grip-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0e1017" />
            <stop offset="50%" stopColor="#2d3142" />
            <stop offset="100%" stopColor="#090a0f" />
          </linearGradient>

          <linearGradient id={`gold-plasma-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f3e5ab" />
            <stop offset="50%" stopColor="#d4af37" />
            <stop offset="100%" stopColor="#ea580c" />
          </linearGradient>

          <linearGradient id={`violet-plasma-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#a855f7" />
            <stop offset="55%" stopColor="#d4af37" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>

          <filter id={`forge-glow-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <ellipse
          cx="60"
          cy="108"
          rx="32"
          ry="5"
          fill="rgba(212, 175, 55, 0.22)"
          className="hammer-shadow"
        />

        <g transform="rotate(-28 60 60)">
          {/* Outer Lightning Arcs */}
          <path
            d="M14 34 L6 26 L16 23 L11 15 M106 34 L114 26 L104 23 L109 15"
            fill="none"
            stroke={`url(#violet-plasma-${uid})`}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#forge-glow-${uid})`}
            className="lightning-arc arc-1"
          />
          <path
            d="M18 52 L11 59 L19 63 M102 52 L109 59 L101 63"
            fill="none"
            stroke="#d4af37"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#forge-glow-${uid})`}
            className="lightning-arc arc-2"
          />
          <path
            d="M49 62 Q43 74 53 84 M71 62 Q77 74 67 84"
            fill="none"
            stroke="#8b5cf6"
            strokeWidth="1.4"
            strokeLinecap="round"
            filter={`url(#forge-glow-${uid})`}
            className="lightning-arc arc-3"
          />

          {/* Handle Shaft */}
          <rect
            x="54"
            y="53"
            width="12"
            height="43"
            rx="3"
            fill={`url(#grip-grad-${uid})`}
            stroke="#64748b"
            strokeWidth="1.2"
          />

          {/* Neck Collar */}
          <polygon
            points="48,51 72,51 67,58 53,58"
            fill="#1c202d"
            stroke="#d4af37"
            strokeWidth="1.1"
          />

          {/* Cross-Wrapped Grip Energy Veins */}
          <path
            d="M55 62 L65 68 M65 62 L55 68 M55 73 L65 79 M65 73 L55 79 M55 84 L65 90 M65 84 L55 90"
            stroke={`url(#gold-plasma-${uid})`}
            strokeWidth="1.3"
            strokeLinecap="round"
            filter={`url(#forge-glow-${uid})`}
            className="energy-crack"
          />

          {/* Metallic Handle Rings */}
          <rect x="52.5" y="69" width="15" height="2.6" rx="1" fill="#d4af37" />
          <rect x="52.5" y="92" width="15" height="3" rx="1" fill="#cbd5e1" />

          {/* Pommel Guard & Royal Crystal */}
          <polygon
            points="50,95 70,95 65,105 55,105"
            fill="#10121a"
            stroke="#d4af37"
            strokeWidth="1.1"
          />
          <polygon
            points="60,97 64,101 60,105 56,101"
            fill="#a855f7"
            filter={`url(#forge-glow-${uid})`}
            className="pommel-glow"
          />

          {/* Top Titanium Crown */}
          <polygon
            points="44,16 76,16 80,21 40,21"
            fill="#cbd5e1"
            stroke="#475569"
            strokeWidth="0.9"
          />

          {/* Strike Caps */}
          <polygon
            points="16,26 24,22 24,52 16,48"
            fill="#272b3a"
            stroke="#d4af37"
            strokeWidth="1.1"
          />
          <polygon
            points="104,26 96,22 96,52 104,48"
            fill="#161923"
            stroke="#d4af37"
            strokeWidth="1.1"
          />

          {/* Main Chamfered Hammer Head */}
          <polygon
            points="24,20 96,20 100,25 100,49 96,53 24,53 20,49 20,25"
            fill={`url(#ti-head-${uid})`}
            stroke="#cbd5e1"
            strokeWidth="1.3"
          />

          {/* Recessed Obsidian Core Panel */}
          <polygon
            points="29,24 91,24 94,28 94,45 91,49 29,49 26,45 26,28"
            fill={`url(#ti-core-${uid})`}
            stroke="#d4af37"
            strokeWidth="0.95"
            strokeOpacity="0.9"
          />

          {/* Etched Molten Gold Runes */}
          <g
            stroke={`url(#gold-plasma-${uid})`}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            filter={`url(#forge-glow-${uid})`}
          >
            <path d="M38 30 L44 34 L38 38 L44 43" />
            <path d="M60 28 V45 M54 34 L60 28 L66 34" />
            <path d="M76 30 L82 43 M82 30 L76 43" />
          </g>

          <path
            d="M19 31 V43 M101 31 V43"
            stroke="#10b981"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0.9"
          />
        </g>
      </svg>
    </div>
  );
};
