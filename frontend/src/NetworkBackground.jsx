function NetworkBackground({ opacity = 1 }) {
  return (
    <>
      <style>{`
        @keyframes swiss-twinkle {
          0%, 100% { opacity: 0.25; }
          50% { opacity: 1; }
        }
        .swiss-twinkle-a { animation: swiss-twinkle 3.6s ease-in-out infinite; }
        .swiss-twinkle-b { animation: swiss-twinkle 4.4s ease-in-out infinite 1s; }
        .swiss-twinkle-c { animation: swiss-twinkle 5.2s ease-in-out infinite 2s; }
      `}</style>
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        preserveAspectRatio="none"
        style={{ opacity }}
      >
        <defs>
          <pattern id="swiss-network" width="200" height="200" patternUnits="userSpaceOnUse">
            <circle cx="20" cy="30" r="2" fill="#36BFFA" className="swiss-twinkle-a" />
            <circle cx="110" cy="55" r="2" fill="#C8A45D" className="swiss-twinkle-b" />
            <circle cx="170" cy="140" r="2" fill="#36BFFA" className="swiss-twinkle-c" />
            <circle cx="55" cy="165" r="2" fill="#C8A45D" className="swiss-twinkle-a" />
            <circle cx="140" cy="15" r="1.4" fill="#ffffff" className="swiss-twinkle-b" />
            <circle cx="5" cy="115" r="1.4" fill="#ffffff" className="swiss-twinkle-c" />
            <line x1="20" y1="30" x2="110" y2="55" stroke="#36BFFA" strokeWidth="0.6" opacity="0.4" />
            <line x1="110" y1="55" x2="170" y2="140" stroke="#C8A45D" strokeWidth="0.6" opacity="0.35" />
            <line x1="170" y1="140" x2="55" y2="165" stroke="#36BFFA" strokeWidth="0.6" opacity="0.35" />
            <line x1="55" y1="165" x2="20" y2="30" stroke="#C8A45D" strokeWidth="0.6" opacity="0.3" />
            <line x1="110" y1="55" x2="140" y2="15" stroke="#ffffff" strokeWidth="0.5" opacity="0.25" />
            <line x1="20" y1="30" x2="5" y2="115" stroke="#ffffff" strokeWidth="0.5" opacity="0.2" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#swiss-network)" />
      </svg>
    </>
  );
}

export default NetworkBackground;