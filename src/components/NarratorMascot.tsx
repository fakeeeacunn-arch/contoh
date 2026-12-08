import type { CSSProperties } from 'react';

interface NarratorMascotProps {
  visible: boolean;
  talking: boolean;
  amplitude?: number;
  pointingAngle?: number | null;
  lookX?: number;
  lookY?: number;
  size?: 'md' | 'lg';
}

function clampGaze(val: number): number {
  return Math.max(-1, Math.min(1, Number.isFinite(val) ? val : 0));
}

export function NarratorMascot({
  visible,
  talking,
  amplitude = 0,
  pointingAngle = null,
  lookX = 0,
  lookY = 0,
  size = 'md',
}: NarratorMascotProps) {
  const amp = talking ? Math.min(1, Math.max(0, amplitude)) : 0;
  const mouthDrop = 59.5 + amp * 4.2;
  const mouthWidthOffset = amp * 1.3;
  const auraScale = talking ? 0.94 + amp * 0.44 : 0.85;
  const auraOpacity = talking ? 0.24 + amp * 0.76 : 0;
  const showPointer = pointingAngle !== null && Number.isFinite(pointingAngle);

  const lx = clampGaze(lookX);
  const ly = clampGaze(lookY);

  // Expressive chibi voice reactions: lifted eyebrows, sparkling eyes, brighter rosy cheeks
  const eyebrowLift = -amp * 3.1;
  const eyebrowBounce = amp * 5.5;
  const blushOpacity = 0.42 + amp * 0.44;
  const blushScale = 1 + amp * 0.14;
  const sparkleScale = talking ? 0.85 + amp * 0.55 : 0.45;
  const sparkleOpacity = talking ? 0.55 + amp * 0.45 : 0.25;
  const headCheerY = -amp * 1.6;

  // 2.5D head-turn parallax layers (left, right, up, down)
  const headShiftX = lx * 1.7;
  const headShiftY = ly * 1.3 + headCheerY;
  const blangkonShiftX = lx * 2.7;
  const blangkonShiftY = ly * 1.9 + headCheerY * 1.1;
  // Playfully tilted Central Javanese blangkon (-7.5 deg base tilt!)
  const blangkonTilt = -7.5 + lx * 4.2 + amp * 1.4;
  const mondolanShiftX = -lx * 4.4;
  const faceShiftX = lx * 5.1;
  const faceShiftY = ly * 3.9 + headCheerY * 0.85;
  const pupilShiftX = lx * 1.9;
  const pupilShiftY = ly * 1.5;

  const sizeClass =
    size === 'lg' ? 'h-24 w-24 sm:h-28 sm:w-28' : 'h-16 w-16 sm:h-[74px] sm:w-[74px]';

  return (
    <div
      className={`pointer-events-none relative shrink-0 transition-[opacity,transform] duration-500 ${sizeClass} ${
        visible ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
      }`}
      style={{ '--talk-amp': amp.toFixed(3) } as CSSProperties}
      aria-hidden="true"
    >
      <div className="animate-float-bob relative h-full w-full">
        {/* Amplitude-reactive golden aura */}
        <div
          className="absolute -inset-3.5 rounded-full transition-[transform,opacity] duration-75 ease-out"
          style={{
            opacity: auraOpacity,
            transform: `scale(${auraScale.toFixed(3)})`,
            background:
              'radial-gradient(circle, rgba(154,58,34,0.65) 0%, rgba(95,122,116,0.18) 46%, transparent 72%)',
          }}
        />
        <svg
          className="block h-full w-full overflow-visible drop-shadow-[0_4px_10px_rgba(37,27,19,0.28)]"
          viewBox="0 0 100 108"
        >
          <defs>
            <linearGradient id="beskapGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3b2a1c" />
              <stop offset="100%" stopColor="#1c130c" />
            </linearGradient>
            <linearGradient id="blangkonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#945a37" />
              <stop offset="100%" stopColor="#4e2b18" />
            </linearGradient>
            <radialGradient id="joniSkinGrad" cx="38%" cy="32%">
              <stop offset="0%" stopColor="#ffe5cc" />
              <stop offset="100%" stopColor="#f0ba8e" />
            </radialGradient>
          </defs>

          {/* Animated directional beskap arm pointing at the active district */}
          {showPointer && (
            <g
              transform={`translate(50, 76) rotate(${pointingAngle.toFixed(1)})`}
              style={{ transition: 'transform 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
            >
              <g className="animate-point-nudge">
                <line
                  x1="56"
                  y1="0"
                  x2="78"
                  y2="0"
                  stroke="#9a3a22"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray="3 4"
                  opacity="0.72"
                />
                <path
                  d="M 23 -5 L 47 -4.2 L 47 4.2 L 23 5 Z"
                  fill="url(#beskapGrad)"
                  stroke="#251b13"
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                />
                <line x1="45" y1="-4.2" x2="45" y2="4.2" stroke="#9a3a22" strokeWidth="2" />
                <path
                  d="M 47 -3.4 L 54 -2.8 C 57.5 -2.4 58.5 -0.8 58.5 0 C 58.5 0.8 57.5 2.4 54 2.8 L 47 3.4 Z"
                  fill="#fbd1a7"
                  stroke="#251b13"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <circle cx="58.5" cy="0" r="3" fill="#9a3a22" stroke="#251b13" strokeWidth="1.4" />
              </g>
            </g>
          )}

          {/* Compact Chibi Javanese Dark Beskap Torso with Gold Collar & Buttons */}
          <g
            style={{
              transform: `translate(${(lx * 0.9).toFixed(2)}px, ${(ly * 0.6).toFixed(2)}px)`,
              transition: 'transform 0.16s ease-out',
            }}
          >
            <path
              d="M 25 94 Q 50 100 75 94 L 73 101 Q 50 106 27 101 Z"
              fill="#7c4a2d"
              stroke="#9a3a22"
              strokeWidth="1.2"
            />
            <path
              d="M 23 95 C 23 78 32 71 50 71 C 68 71 77 78 77 95 Q 50 100 23 95 Z"
              fill="url(#beskapGrad)"
              stroke="#9a3a22"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M 41 72 L 54 79 L 54 96"
              fill="none"
              stroke="rgba(154, 58, 34, 0.75)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M 38 70.5 Q 50 75.5 62 70.5 L 60 76 Q 50 80.5 40 76 Z"
              fill="#1c130c"
              stroke="#9a3a22"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <circle cx="50" cy="81" r="1.7" fill="#9a3a22" />
            <circle cx="50" cy="87" r="1.7" fill="#9a3a22" />
            <circle cx="50" cy="93" r="1.7" fill="#9a3a22" />
          </g>

          {/* Back Mondolan (playful round blangkon knot, parallax-opposite) */}
          <g
            style={{
              transform: `translate(${mondolanShiftX.toFixed(2)}px, ${(ly * 1.4).toFixed(2)}px)`,
              transition: 'transform 0.15s ease-out',
            }}
          >
            <ellipse
              cx={52 - lx * 14}
              cy={33}
              rx={8}
              ry={7}
              fill="#5c341d"
              stroke="#9a3a22"
              strokeWidth="1.5"
              opacity={Math.abs(lx) > 0.18 ? 0.94 : 0.55}
            />
          </g>

          {/* Cute Chibi Ears */}
          <g
            style={{
              transform: `translate(${(-lx * 1.4).toFixed(2)}px, ${(ly * 0.9 + headCheerY * 0.7).toFixed(2)}px)`,
              transition: 'transform 0.15s ease-out',
            }}
          >
            <circle cx="20.5" cy="48" r="5.3" fill="#f0ba8e" stroke="#251b13" strokeWidth="2" />
            <circle cx="79.5" cy="48" r="5.3" fill="#f0ba8e" stroke="#251b13" strokeWidth="2" />
          </g>

          {/* Plump Chibi Head Base */}
          <g
            style={{
              transform: `translate(${headShiftX.toFixed(2)}px, ${headShiftY.toFixed(2)}px)`,
              transition: 'transform 0.14s ease-out',
            }}
          >
            <ellipse
              cx="50"
              cy="46.5"
              rx="28.5"
              ry="26.5"
              fill="url(#joniSkinGrad)"
              stroke="#9a3a22"
              strokeWidth="2.6"
            />
          </g>

          {/* Expressive Cuter Face Features (2.5D Parallax Left/Right/Up/Down) */}
          <g
            style={{
              transform: `translate(${faceShiftX.toFixed(2)}px, ${faceShiftY.toFixed(2)}px)`,
              transition: 'transform 0.13s ease-out',
            }}
          >
            {/* Bright Rosy Chibi Cheeks + Blush Lines when talking */}
            <g
              transform={`translate(32.5, 53.5) scale(${blushScale.toFixed(2)}) translate(-32.5, -53.5)`}
              opacity={blushOpacity.toFixed(2)}
            >
              <ellipse cx="32.5" cy="53.5" rx="5.8" ry="3.8" fill="#b4644a" />
              <line x1="30.5" y1="54.8" x2="32" y2="52.4" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" opacity="0.65" />
              <line x1="33.2" y1="54.8" x2="34.7" y2="52.4" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" opacity="0.65" />
            </g>
            <g
              transform={`translate(67.5, 53.5) scale(${blushScale.toFixed(2)}) translate(-67.5, -53.5)`}
              opacity={blushOpacity.toFixed(2)}
            >
              <ellipse cx="67.5" cy="53.5" rx="5.8" ry="3.8" fill="#b4644a" />
              <line x1="65.3" y1="54.8" x2="66.8" y2="52.4" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" opacity="0.65" />
              <line x1="68" y1="54.8" x2="69.5" y2="52.4" stroke="#ffffff" strokeWidth="0.9" strokeLinecap="round" opacity="0.65" />
            </g>

            {/* Voice-Reactive Expressive Eyebrows */}
            <g
              style={{
                transform: `translateY(${eyebrowLift.toFixed(2)}px)`,
                transition: 'transform 0.08s ease-out',
              }}
            >
              <path
                d="M 33.5 38.2 Q 39 35 44.5 37.8"
                fill="none"
                stroke="#3d2112"
                strokeWidth="2.3"
                strokeLinecap="round"
                transform={`rotate(${(-eyebrowBounce).toFixed(1)} 39 37)`}
              />
              <path
                d="M 55.5 37.8 Q 61 35 66.5 38.2"
                fill="none"
                stroke="#3d2112"
                strokeWidth="2.3"
                strokeLinecap="round"
                transform={`rotate(${eyebrowBounce.toFixed(1)} 61 37)`}
              />
            </g>

            {/* Large Sparkling Eyes with Pupils & Voice-Reactive Star Glint */}
            <g className="animate-blink">
              <ellipse cx="39" cy="46.2" rx="5.2" ry="5.9" fill="#ffffff" />
              <ellipse cx="61" cy="46.2" rx="5.2" ry="5.9" fill="#ffffff" />
              <g
                style={{
                  transform: `translate(${pupilShiftX.toFixed(2)}px, ${pupilShiftY.toFixed(2)}px)`,
                  transition: 'transform 0.09s ease-out',
                }}
              >
                <circle cx="39" cy="46.6" r="3.4" fill="#251b13" />
                <circle cx="61" cy="46.6" r="3.4" fill="#251b13" />
                {/* Main big anime-style eye highlight */}
                <circle cx="40.3" cy="44.9" r="1.4" fill="#ffffff" />
                <circle cx="62.3" cy="44.9" r="1.4" fill="#ffffff" />
                {/* Secondary lower sparkle dot */}
                <circle cx="37.6" cy="48.2" r="0.7" fill="#8a7458" />
                <circle cx="59.6" cy="48.2" r="0.7" fill="#8a7458" />
                {/* Voice-reactive star twinkle inside eyes when Joni speaks */}
                <g opacity={sparkleOpacity.toFixed(2)}>
                  <path
                    d="M 39 42.6 L 39.6 44.2 L 41.2 44.8 L 39.6 45.4 L 39 47 L 38.4 45.4 L 36.8 44.8 L 38.4 44.2 Z"
                    fill="#efe4cd"
                    transform={`translate(39, 44.8) scale(${(sparkleScale * 0.62).toFixed(2)}) translate(-39, -44.8)`}
                  />
                  <path
                    d="M 61 42.6 L 61.6 44.2 L 63.2 44.8 L 61.6 45.4 L 61 47 L 60.4 45.4 L 58.8 44.8 L 60.4 44.2 Z"
                    fill="#efe4cd"
                    transform={`translate(61, 44.8) scale(${(sparkleScale * 0.62).toFixed(2)}) translate(-61, -44.8)`}
                  />
                </g>
              </g>
            </g>

            {/* Cute tiny button nose */}
            <path
              d="M 48.8 50.8 Q 50 52.8 51.4 51.6"
              fill="none"
              stroke="#c98b5b"
              strokeWidth="1.6"
              strokeLinecap="round"
            />

            {/* Expressive Mouth synced to talkAnim & real-time audio amplitude */}
            <path
              className={talking && amp > 0.04 ? 'animate-talk' : ''}
              d={`M ${(42.2 - mouthWidthOffset).toFixed(2)} 56.2 Q 50 ${mouthDrop.toFixed(2)} ${(57.8 + mouthWidthOffset).toFixed(2)} 56.2${
                amp > 0.14 ? ' Q 50 55.2 ' + (42.2 - mouthWidthOffset).toFixed(2) + ' 56.2 Z' : ''
              }`}
              fill={amp > 0.14 ? '#251b13' : 'none'}
              stroke="#251b13"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Playfully Tilted Central Javanese Blangkon */}
          <g
            style={{
              transform: `translate(${blangkonShiftX.toFixed(2)}px, ${blangkonShiftY.toFixed(2)}px) rotate(${blangkonTilt.toFixed(2)}deg)`,
              transformOrigin: '50px 35px',
              transition: 'transform 0.14s ease-out',
            }}
          >
            <path
              d="M 20.5 35.5 C 19.5 16 33 9.5 50 9.5 C 67 9.5 80.5 16 79.5 35.5 Q 50 28 20.5 35.5 Z"
              fill="url(#blangkonGrad)"
              stroke="#9a3a22"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path
              d="M 35 21.5 L 39 17.5 L 43 21.5 L 39 25.5 Z M 46 19 L 50 15 L 54 19 L 50 23 Z M 57 21.5 L 61 17.5 L 65 21.5 L 61 25.5 Z"
              fill="rgba(154, 58, 34, 0.32)"
            />
            <path
              d="M 20.5 34.5 Q 50 26.5 79.5 34.5 L 78.2 39.2 Q 50 32 21.8 39.2 Z"
              fill="#63361e"
              stroke="#9a3a22"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M 25 33 Q 50 27.2 75 33"
              fill="none"
              stroke="rgba(154, 58, 34, 0.55)"
              strokeWidth="1"
            />
            <circle cx="50" cy="30.8" r="2.4" fill="#9a3a22" stroke="#4e2b18" strokeWidth="0.9" />
          </g>

          <text x="84" y="17" fontSize="12" textAnchor="middle" fill="#9a3a22">
            ✦
          </text>
          <text x="16" y="22" fontSize="9.5" textAnchor="middle" fill="#8a7458" opacity="0.78">
            ✦
          </text>
        </svg>
      </div>
    </div>
  );
}
