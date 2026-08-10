import { Link } from "react-router-dom";

function Footer() {
  return (
    <footer className="bg-navy px-6 py-14">
      <div className="max-w-5xl mx-auto grid gap-10 sm:grid-cols-4">
        <div>
          <p className="text-warm-white font-semibold text-lg mb-2">
            SwissAgency<span className="text-swiss-red">.io</span>
          </p>
          <p className="text-sm" style={{ color: "#aab4c2" }}>
            The matching platform connecting Swiss businesses with vetted digital marketing agencies.
          </p>
        </div>

        <div>
          <p className="text-warm-white text-xs font-semibold tracking-widest uppercase mb-4">About</p>
          <ul className="space-y-2 text-sm">
            <li><Link to="/why-swissagency" className="hover:text-white transition" style={{ color: "#aab4c2" }}>Why SwissAgency</Link></li>
            <li><Link to="/how-it-works" className="hover:text-white transition" style={{ color: "#aab4c2" }}>How it works</Link></li>
            <li><Link to="/help" className="hover:text-white transition" style={{ color: "#aab4c2" }}>Help center</Link></li>
          </ul>
        </div>

        <div>
          <p className="text-warm-white text-xs font-semibold tracking-widest uppercase mb-4">For businesses</p>
          <ul className="space-y-2 text-sm">
            <li><Link to="/agencies" className="hover:text-white transition" style={{ color: "#aab4c2" }}>Find agencies</Link></li>
            <li><Link to="/#quiz" className="hover:text-white transition" style={{ color: "#aab4c2" }}>Take the quiz</Link></li>
            <li><Link to="/write-a-review" className="hover:text-white transition" style={{ color: "#aab4c2" }}>Write a review</Link></li>
          </ul>
        </div>

        <div>
          <p className="text-warm-white text-xs font-semibold tracking-widest uppercase mb-4">For agencies</p>
          <ul className="space-y-2 text-sm">
            <li><Link to="/signup" className="hover:text-white transition" style={{ color: "#aab4c2" }}>Get listed</Link></li>
            <li><Link to="/login" className="hover:text-white transition" style={{ color: "#aab4c2" }}>Agency login</Link></li>
            <li><Link to="/contact" className="hover:text-white transition" style={{ color: "#aab4c2" }}>Contact us</Link></li>
          </ul>
        </div>
      </div>

      <div className="max-w-5xl mx-auto border-t border-white/10 mt-10 pt-6">
        <p className="text-xs" style={{ color: "#7c8896" }}>Copyright SwissAgency.io 2026. All rights reserved.</p>
      </div>
    </footer>
  );
}

export default Footer;