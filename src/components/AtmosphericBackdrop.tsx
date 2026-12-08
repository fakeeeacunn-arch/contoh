export function AtmosphericBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Classic thin cartographic compass rose in the top-right corner */}
      <div className="absolute top-5 right-5 z-20 opacity-75 sm:top-7 sm:right-8">
        <svg viewBox="0 0 100 100" className="h-14 w-14 sm:h-18 sm:w-18">
          <circle
            cx="50"
            cy="50"
            r="38"
            fill="none"
            stroke="rgba(37, 27, 19, 0.3)"
            strokeWidth="0.9"
            strokeDasharray="2 3"
          />
          <circle
            cx="50"
            cy="50"
            r="27"
            fill="none"
            stroke="rgba(37, 27, 19, 0.22)"
            strokeWidth="0.8"
          />

          <polygon points="50,50 67,33 54,48" fill="rgba(37, 27, 19, 0.16)" />
          <polygon points="50,50 67,67 48,54" fill="rgba(37, 27, 19, 0.12)" />
          <polygon points="50,50 33,67 46,52" fill="rgba(37, 27, 19, 0.16)" />
          <polygon points="50,50 33,33 52,46" fill="rgba(37, 27, 19, 0.12)" />

          <polygon points="50,15 54.5,46 50,50 45.5,46" fill="rgba(154, 58, 34, 0.9)" />
          <polygon points="50,85 54.5,54 50,50 45.5,54" fill="rgba(37, 27, 19, 0.28)" />
          <polygon points="85,50 54,54.5 50,50 54,45.5" fill="rgba(37, 27, 19, 0.28)" />
          <polygon points="15,50 46,54.5 50,50 46,45.5" fill="rgba(37, 27, 19, 0.28)" />

          <circle cx="50" cy="50" r="2.6" fill="#e9dfc9" stroke="#9a3a22" strokeWidth="1.2" />

          <text
            x="50"
            y="10.5"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fill="#9a3a22"
            letterSpacing="0.8"
            fontFamily="Georgia, serif"
          >
            U
          </text>
          <text
            x="92"
            y="52.5"
            textAnchor="middle"
            fontSize="7"
            fontWeight="600"
            fill="rgba(37, 27, 19, 0.55)"
            fontFamily="Georgia, serif"
          >
            T
          </text>
          <text
            x="50"
            y="95"
            textAnchor="middle"
            fontSize="7"
            fontWeight="600"
            fill="rgba(37, 27, 19, 0.55)"
            fontFamily="Georgia, serif"
          >
            S
          </text>
          <text
            x="8"
            y="52.5"
            textAnchor="middle"
            fontSize="7"
            fontWeight="600"
            fill="rgba(37, 27, 19, 0.55)"
            fontFamily="Georgia, serif"
          >
            B
          </text>
        </svg>
      </div>
    </div>
  );
}
