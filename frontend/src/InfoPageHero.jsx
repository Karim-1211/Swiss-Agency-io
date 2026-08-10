function InfoPageHero({ eyebrow, title, subtitle }) {
  return (
    <section className="relative bg-gradient-to-b from-navy to-navy-surface px-6 pt-16 pb-20 overflow-hidden">
      <div className="absolute top-10 right-10 w-72 h-72 rounded-full bg-cyan/20 blur-[100px] pointer-events-none"></div>
      <div className="absolute bottom-0 left-10 w-64 h-64 rounded-full bg-gold/20 blur-[100px] pointer-events-none"></div>
      <div className="max-w-2xl mx-auto text-center relative z-10">
        <p className="text-cyan text-xs font-semibold tracking-widest uppercase mb-3">{eyebrow}</p>
        <h1 className="text-3xl sm:text-4xl font-semibold text-warm-white mb-3">{title}</h1>
        {subtitle ? <p className="text-sm" style={{ color: "#c3cad3" }}>{subtitle}</p> : null}
      </div>
    </section>
  );
}

export default InfoPageHero;