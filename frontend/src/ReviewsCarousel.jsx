import { useEffect, useState } from "react";
import ReviewCard from "./ReviewCard";

function ReviewsCarousel({ reviews, background = "white" }) {
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!selected) return undefined;
    function handleKey(e) {
      if (e.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [selected]);

  if (!reviews || reviews.length === 0) return null;

  // Loop needs the track duplicated so translateX(-50%) is seamless.
  // Too few reviews would make a visibly short, jarring loop, so pad the
  // set up before duplicating if there's not much to show.
  const padded = reviews.length >= 3 ? reviews : [...reviews, ...reviews, ...reviews];
  const track = [...padded, ...padded];
  const duration = Math.max(18, padded.length * 6) + "s";

  const edgeClasses =
    background === "gray-50"
      ? { left: "from-gray-50 to-transparent", right: "from-gray-50 to-transparent" }
      : { left: "from-white to-transparent", right: "from-white to-transparent" };

  return (
    <div className="relative">
      <style>{`
        @keyframes swiss-reviews-marquee {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }
        .swiss-reviews-track {
          animation: swiss-reviews-marquee ${duration} linear infinite;
        }
        .swiss-reviews-track:hover {
          animation-play-state: paused;
        }
      `}</style>

      <div className="overflow-hidden relative">
        <div className={"absolute inset-y-0 left-0 w-12 bg-gradient-to-r z-10 pointer-events-none " + edgeClasses.left}></div>
        <div className={"absolute inset-y-0 right-0 w-12 bg-gradient-to-l z-10 pointer-events-none " + edgeClasses.right}></div>

        <div className="flex gap-5 w-max swiss-reviews-track">
          {track.map((review, i) => (
            <button
              key={review.id + "-" + i}
              type="button"
              onClick={() => setSelected(review)}
              className="w-80 shrink-0 min-h-[340px] text-left cursor-pointer transition-transform duration-200 hover:-translate-y-1"
            >
              <ReviewCard review={review} compact />
            </button>
          ))}
        </div>
      </div>

      {selected ? (
        <div
          className="fixed inset-0 bg-navy/60 backdrop-blur-sm z-50 flex items-center justify-center p-6"
          onClick={() => setSelected(null)}
        >
          <div className="max-w-md w-full max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="relative">
              <button
                onClick={() => setSelected(null)}
                aria-label="Close"
                className="absolute -top-3 -right-3 z-10 w-8 h-8 rounded-full bg-white shadow-lg ring-1 ring-black/5 flex items-center justify-center text-navy hover:bg-gray-50"
              >
                &#10005;
              </button>
              <ReviewCard review={selected} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default ReviewsCarousel;