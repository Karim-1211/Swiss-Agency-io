import { getCategoryColor } from "./agencyUtils";

function StarRow({ rating }) {
  const full = Math.round(rating);
  return (
    <span style={{ color: "#C8A45D", letterSpacing: "1px" }}>
      {"\u2605".repeat(full)}
      <span style={{ opacity: 0.25 }}>{"\u2605".repeat(5 - full)}</span>
    </span>
  );
}

function ReviewCard({ review, compact }) {
  const categoryColor = getCategoryColor(review.service_used);

  return (
    <div className="relative bg-white rounded-2xl ring-1 ring-black/5 shadow-[0_20px_45px_-25px_rgba(8,21,37,0.35)] p-6 overflow-hidden h-full flex flex-col">
      <div
        className="absolute top-0 left-0 right-0 h-1"
        style={{ background: "linear-gradient(90deg, #E32636, #C8A45D, #36BFFA)" }}
      ></div>

      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <p className="font-semibold text-navy truncate">{review.reviewer_name}</p>
          <div className="flex items-center flex-wrap gap-1.5 mt-1">
            {review.reviewer_company ? (
              <span
                className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap"
                style={{ color: "#a5813f", backgroundColor: "rgba(200,164,93,0.14)" }}
              >
                {review.reviewer_company}
              </span>
            ) : null}
            {review.verified ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-gold px-2 py-0.5 rounded-full whitespace-nowrap">
                &#10003; Verified
              </span>
            ) : null}
          </div>
        </div>
        <div className="shrink-0">
          <StarRow rating={review.rating} />
        </div>
      </div>

      {review.service_used ? (
        <span
          className="inline-block self-start text-[11px] font-semibold px-2.5 py-1 rounded-full mb-3 mt-2 whitespace-nowrap"
          style={{ color: categoryColor, backgroundColor: categoryColor + "1A" }}
        >
          Hired for: {review.service_used}
        </span>
      ) : null}

      {review.project_description ? (
        <div className="mb-3">
          <p className="text-[10px] font-bold text-slate uppercase tracking-widest mb-1">Project</p>
          <p className={"text-sm text-navy/80" + (compact ? " line-clamp-2" : "")}>
            {review.project_description}
          </p>
        </div>
      ) : null}

      <p className={"text-sm text-navy/70 italic mb-4" + (compact ? " line-clamp-3" : "")}>
        &ldquo;{review.review_text}&rdquo;
      </p>

      {review.result_metric ? (
        <div className="mt-auto flex items-center gap-2 bg-cyan/10 text-cyan text-sm font-semibold px-3 py-2.5 rounded-xl">
          <span aria-hidden="true">&#8599;</span>
          <span className={compact ? "line-clamp-1" : ""}>{review.result_metric}</span>
        </div>
      ) : null}

      {compact ? (
        <p className="text-[11px] font-semibold text-swiss-red mt-3">Click to read full review &#8594;</p>
      ) : null}
    </div>
  );
}

export default ReviewCard;