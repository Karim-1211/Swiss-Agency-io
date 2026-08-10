export function IconSpark(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M12 2L13.6 9.2L21 12L13.6 14.8L12 22L10.4 14.8L3 12L10.4 9.2L12 2Z" fill="currentColor" />
    </svg>
  );
}
export function IconChat(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M4 4.5H20V16.5H8.5L4 20.5V4.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <circle cx="9" cy="10.5" r="1.1" fill="currentColor" />
      <circle cx="12" cy="10.5" r="1.1" fill="currentColor" />
      <circle cx="15" cy="10.5" r="1.1" fill="currentColor" />
    </svg>
  );
}
export function IconBolt(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M13 2L4.5 14H11L9.5 22L19.5 9H13L13 2Z" fill="currentColor" />
    </svg>
  );
}
export function IconRobot(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <rect x="5" y="8.5" width="14" height="11" rx="3" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="9.5" cy="14" r="1.2" fill="currentColor" />
      <circle cx="14.5" cy="14" r="1.2" fill="currentColor" />
      <path d="M12 8.5V5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="12" cy="4.3" r="1.1" fill="currentColor" />
      <path d="M2.5 12.5H5M19 12.5H21.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
export function IconSeo(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="10.5" cy="10.5" r="6" stroke="currentColor" strokeWidth="1.8" />
      <path d="M15 15L20.5 20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7.2 11.3L9.2 8.3L11 10.2L13.3 6.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
export function IconSocial(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="6" cy="12" r="2.3" fill="currentColor" />
      <circle cx="18" cy="6" r="2.3" fill="currentColor" />
      <circle cx="18" cy="18" r="2.3" fill="currentColor" />
      <path d="M8.1 10.8L15.9 7.2M8.1 13.2L15.9 16.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
export function IconTarget(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="4.5" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" />
    </svg>
  );
}
export function IconStarShape(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <path d="M12 3L14.5 9.2L21 9.8L16 14L17.5 20.5L12 17L6.5 20.5L8 14L3 9.8L9.5 9.2L12 3Z" fill="currentColor" />
    </svg>
  );
}
export function IconBars(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" {...props}>
      <rect x="4" y="12" width="4" height="8" rx="1" fill="currentColor" />
      <rect x="10" y="7" width="4" height="13" rx="1" fill="currentColor" />
      <rect x="16" y="3" width="4" height="17" rx="1" fill="currentColor" />
    </svg>
  );
}

export function FloatingIconStyles() {
  return (
    <style>{`
      @keyframes swiss-float {
        0%, 100% { transform: translateY(0px) rotate(0deg); }
        50% { transform: translateY(-16px) rotate(5deg); }
      }
      .swiss-float {
        animation-name: swiss-float;
        animation-timing-function: ease-in-out;
        animation-iteration-count: infinite;
      }
    `}</style>
  );
}

export function FloatingIcon({ Icon, top, left, size, tint, duration, delay }) {
  return (
    <div
      className="absolute hidden sm:flex items-center justify-center rounded-2xl swiss-float pointer-events-none"
      style={{
        top,
        left,
        width: size,
        height: size,
        background: "linear-gradient(145deg, rgba(255,255,255,0.14), rgba(255,255,255,0.04))",
        border: "1px solid rgba(255,255,255,0.16)",
        boxShadow: "0 12px 30px -6px " + tint + "55, inset 0 1px 0 rgba(255,255,255,0.2)",
        animationDuration: duration,
        animationDelay: delay,
        backdropFilter: "blur(2px)",
      }}
    >
      <Icon style={{ color: tint, width: size * 0.5, height: size * 0.5 }} />
    </div>
  );
}