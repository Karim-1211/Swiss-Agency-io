const SPOKES = [
  { angle: -60, len: 90, color: "#36BFFA" },
  { angle: -20, len: 110, color: "#C8A45D" },
  { angle: 20, len: 95, color: "#E32636" },
  { angle: 60, len: 105, color: "#36BFFA" },
  { angle: 130, len: 90, color: "#C8A45D" },
  { angle: 175, len: 100, color: "#E32636" },
  { angle: -130, len: 95, color: "#C8A45D" },
];

function polar(cx, cy, angleDeg, len) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + Math.cos(rad) * len, y: cy + Math.sin(rad) * len };
}

function NeuralGlowBackground({ cx = 260, cy = 260, opacity = 1 }) {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" style={{ opacity }}>
      <style>{`
        @keyframes swiss-hub-pulse {
          0%, 100% { opacity: 0.6; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.08); }
        }
        .swiss-hub-core {
          animation: swiss-hub-pulse 3s ease-in-out infinite;
          transform-origin: center;
        }
        @keyframes swiss-spoke-pulse {
          0%, 100% { opacity: 0.25; }
          50% { opacity: 0.7; }
        }
        .swiss-spoke {
          animation: swiss-spoke-pulse 2.6s ease-in-out infinite;
        }
      `}</style>

      <svg viewBox="0 0 520 520" className="absolute right-0 top-1/2 -translate-y-1/2 w-[520px] h-[520px] max-w-none">
        <defs>
          <radialGradient id="swiss-hub-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#36BFFA" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#36BFFA" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx={cx} cy={cy} r="70" fill="url(#swiss-hub-glow)" />

        {SPOKES.map((spoke, i) => {
          const end = polar(cx, cy, spoke.angle, spoke.len);
          return (
            <g key={i} className="swiss-spoke" style={{ animationDelay: i * 0.35 + "s" }}>
              <line x1={cx} y1={cy} x2={end.x} y2={end.y} stroke={spoke.color} strokeWidth="1" />
              <circle cx={end.x} cy={end.y} r="3" fill={spoke.color} />
            </g>
          );
        })}

        <circle cx={cx} cy={cy} r="16" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.35)" strokeWidth="1" className="swiss-hub-core" />
        <circle cx={cx} cy={cy} r="6" fill="#ffffff" opacity="0.8" />
      </svg>
    </div>
  );
}

export default NeuralGlowBackground;