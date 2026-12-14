import type { RankTierId } from '../domain/studyLogic';

interface RankEmblemProps {
  tierId: RankTierId;
  accentColor: string;
  secondaryColor: string;
  division?: 'I' | 'II' | 'III' | null;
  size?: 'sm' | 'md' | 'lg';
}

export function RankEmblem({
  tierId,
  accentColor,
  secondaryColor,
  division,
  size = 'md',
}: RankEmblemProps) {
  const dim =
    size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-20 h-20' : 'w-12 h-12';
  const isLegendary = tierId === 'grandmaster' || tierId === 'apex';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${dim}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-full h-full">
        {/* Outer shield or prestige octagon */}
        {isLegendary ? (
          <>
            <polygon
              points="32,4 54,14 60,34 48,54 32,60 16,54 4,34 10,14"
              fill={accentColor}
              stroke={secondaryColor}
              strokeWidth="2.5"
            />
            <polygon
              points="32,10 49,18 54,34 44,49 32,54 20,49 10,34 15,18"
              fill="none"
              stroke={secondaryColor}
              strokeWidth="1.2"
              opacity="0.7"
            />
          </>
        ) : (
          <path
            d="M32 6 L54 14 V32 C54 45.5 44.5 54 32 58 C19.5 54 10 45.5 10 32 V14 Z"
            fill={accentColor}
            stroke={secondaryColor}
            strokeWidth="2.2"
          />
        )}

        {/* Inner crest geometry per tier */}
        {tierId === 'bronze' && (
          <circle
            cx="32"
            cy="31"
            r="9"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            opacity="0.9"
          />
        )}

        {tierId === 'silver' && (
          <polygon
            points="32,19 42,31 32,43 22,31"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            opacity="0.95"
          />
        )}

        {tierId === 'gold' && (
          <polygon
            points="32,17 36,26 46,27 38,34 40,44 32,39 24,44 26,34 18,27 28,26"
            fill={secondaryColor}
            stroke="#FFFFFF"
            strokeWidth="1.5"
          />
        )}

        {tierId === 'platinum' && (
          <>
            <polygon
              points="32,16 45,28 32,46 19,28"
              fill={secondaryColor}
              opacity="0.35"
            />
            <polygon
              points="32,18 43,29 32,44 21,29"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
          </>
        )}

        {tierId === 'diamond' && (
          <>
            <polygon
              points="23,21 41,21 47,29 32,47 17,29"
              fill={secondaryColor}
              opacity="0.35"
              stroke="#FFFFFF"
              strokeWidth="1.8"
            />
            <line
              x1="17"
              y1="29"
              x2="47"
              y2="29"
              stroke="#FFFFFF"
              strokeWidth="1.4"
            />
          </>
        )}

        {tierId === 'heroic' && (
          <>
            <path
              d="M21 39 L26 21 L32 28 L38 21 L43 39 Z"
              fill={secondaryColor}
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </>
        )}

        {tierId === 'grandmaster' && (
          <>
            <path
              d="M19 39 L22 22 L29 29 L32 18 L35 29 L42 22 L45 39 Z"
              fill={secondaryColor}
              stroke="#FFF7E2"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <circle cx="32" cy="45" r="2.3" fill="#FFF7E2" />
          </>
        )}

        {tierId === 'apex' && (
          <>
            <path
              d="M17 38 L21 19 L28 27 L32 14 L36 27 L43 19 L47 38 Z"
              fill={secondaryColor}
              stroke="#FFFFFF"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <polygon points="32,40 36,45 32,50 28,45" fill="#FFFFFF" />
          </>
        )}

        {/* Division numeral pill at bottom inside shield for divided tiers */}
        {division && (
          <>
            <rect
              x="21"
              y="44"
              width="22"
              height="11"
              rx="3"
              fill="#141923"
              opacity="0.88"
            />
            <text
              x="32"
              y="52"
              textAnchor="middle"
              fontSize="8"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              fill="#FFFFFF"
            >
              {division}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
