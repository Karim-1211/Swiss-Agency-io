import { useEffect, useState } from "react";
import {
  getPendingAgencies,
  getPendingReviews,
  approveAgencyAdmin,
  verifyReviewAdmin,
  deleteReviewAdmin,
  adminResetPassword,
  getSynonyms,
  createSynonym,
  deleteSynonym,
} from "../api";

const CATEGORY_OPTIONS = [
  "Artificial Intelligence",
  "AI Automation",
  "AI Chatbot",
  "Appointment Automation",
  "Web Design",
  "Paid Ads",
  "SEO",
  "Social Media",
  "Email Marketing",
  "Lead Generation",
  "Content Marketing",
  "Branding & Design",
];

function SynonymTool({ adminKey }) {
  const [synonyms, setSynonyms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [term, setTerm] = useState("");
  const [category, setCategory] = useState(CATEGORY_OPTIONS[0]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getSynonyms()
      .then((data) => {
        setSynonyms(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function handleAdd(e) {
    e.preventDefault();
    setError("");
    if (!term.trim()) {
      setError("Enter a term or phrase.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createSynonym(adminKey, term.trim().toLowerCase(), category);
      setSynonyms((prev) => [...prev, created]);
      setTerm("");
    } catch (err) {
      setError(err.message || "Could not add synonym.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    try {
      await deleteSynonym(adminKey, id);
      setSynonyms((prev) => prev.filter((s) => s.id !== id));
    } catch {
      setError("Could not delete that synonym.");
    }
  }

  return (
    <section className="mb-10">
      <h2 className="text-lg font-semibold text-navy mb-1">Search synonyms</h2>
      <p className="text-slate text-sm mb-4">
        Phrases people actually type, mapped to a category - lets plain keyword search catch things
        a literal word match would miss (e.g. "more customers online" &#8594; SEO).
      </p>

      <form onSubmit={handleAdd} className="bg-white rounded-xl shadow-md p-5 flex flex-wrap items-end gap-3 mb-4">
        <div>
          <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1.5">Term or phrase</label>
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="e.g. more customers online"
            className="w-64 rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1.5">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
          >
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="bg-navy text-white text-xs font-semibold px-4 py-2.5 rounded-full transition-all duration-200 hover:bg-swiss-red disabled:opacity-50"
        >
          {submitting ? "Adding..." : "Add synonym"}
        </button>
      </form>
      {error ? <p className="text-swiss-red text-xs mb-3">{error}</p> : null}

      {loading ? (
        <p className="text-slate text-sm">Loading...</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {synonyms.map((s) => (
            <span
              key={s.id}
              className="inline-flex items-center gap-2 bg-white ring-1 ring-gray-200 rounded-full pl-3 pr-2 py-1.5 text-xs"
            >
              <span className="font-semibold text-navy">{s.term}</span>
              <span className="text-slate">&#8594; {s.category}</span>
              <button
                onClick={() => handleDelete(s.id)}
                className="text-slate hover:text-swiss-red transition-colors ml-1"
                title="Delete"
              >
                &#10005;
              </button>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function ResetPasswordTool({ adminKey }) {
  const [agencyId, setAgencyId] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setStatus(null);
    if (!agencyId || newPassword.length < 6) {
      setError("Enter an agency ID and a password of at least 6 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await adminResetPassword(adminKey, Number(agencyId), newPassword);
      setStatus("Password reset for " + result.agency_name + " (ID " + result.agency_id + "). Share it with them directly - it won't be shown again.");
      setNewPassword("");
    } catch (err) {
      setError(err.message || "Could not reset password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mb-10">
      <h2 className="text-lg font-semibold text-navy mb-1">Reset agency password</h2>
      <p className="text-slate text-sm mb-4">
        For agencies that contacted you via the Help/Contact page after losing access.
        Verify their identity first, then set a temporary password and relay it to them directly.
      </p>
      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-md p-5 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1.5">Agency ID</label>
          <input
            type="number"
            value={agencyId}
            onChange={(e) => setAgencyId(e.target.value)}
            placeholder="e.g. 17"
            className="w-28 rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-navy uppercase tracking-widest mb-1.5">New password</label>
          <input
            type="text"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Temporary password"
            className="w-56 rounded-lg border-2 border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="bg-navy text-white text-xs font-semibold px-4 py-2.5 rounded-full transition-all duration-200 hover:bg-swiss-red disabled:opacity-50"
        >
          {submitting ? "Resetting..." : "Reset password"}
        </button>
      </form>
      {error ? <p className="text-swiss-red text-xs mt-2">{error}</p> : null}
      {status ? <p className="text-cyan text-xs mt-2">{status}</p> : null}
    </section>
  );
}

function Admin() {
  const [adminKey, setAdminKey] = useState(sessionStorage.getItem("admin_key") || "");
  const [keyInput, setKeyInput] = useState("");
  const [pendingAgencies, setPendingAgencies] = useState([]);
  const [pendingReviews, setPendingReviews] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function loadQueues(key) {
    setLoading(true);
    setError("");
    Promise.all([getPendingAgencies(key), getPendingReviews(key)])
      .then(([agencies, reviews]) => {
        setPendingAgencies(agencies);
        setPendingReviews(reviews);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message || "Could not load queues. Check your admin key.");
        setAdminKey("");
        sessionStorage.removeItem("admin_key");
        setLoading(false);
      });
  }

  useEffect(() => {
    if (adminKey) loadQueues(adminKey);
  }, []);

  function handleKeySubmit(e) {
    e.preventDefault();
    if (!keyInput.trim()) return;
    sessionStorage.setItem("admin_key", keyInput.trim());
    setAdminKey(keyInput.trim());
    loadQueues(keyInput.trim());
  }

  async function handleApprove(agencyId) {
    await approveAgencyAdmin(adminKey, agencyId);
    setPendingAgencies((prev) => prev.filter((a) => a.id !== agencyId));
  }

  async function handleVerify(reviewId) {
    await verifyReviewAdmin(adminKey, reviewId);
    setPendingReviews((prev) => prev.filter((r) => r.id !== reviewId));
  }

  async function handleDelete(reviewId) {
    if (!window.confirm("Delete this review permanently?")) return;
    await deleteReviewAdmin(adminKey, reviewId);
    setPendingReviews((prev) => prev.filter((r) => r.id !== reviewId));
  }

  if (!adminKey) {
    return (
      <div className="max-w-sm mx-auto py-24 px-6">
        <div className="bg-white rounded-2xl shadow-xl p-8">
          <h1 className="text-lg font-semibold text-navy mb-1">Admin access</h1>
          <p className="text-slate text-sm mb-5">Enter your admin key to view pending items.</p>
          <form onSubmit={handleKeySubmit}>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Admin key"
              className="w-full rounded-xl border-2 border-gray-200 px-3.5 py-2.5 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
            />
            {error ? <p className="text-swiss-red text-xs mb-3">{error}</p> : null}
            <button
              type="submit"
              className="w-full bg-swiss-red text-white text-sm font-semibold px-5 py-2.5 rounded-full transition-all duration-200 hover:brightness-110"
            >
              Continue
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-12 px-6">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-2xl font-semibold text-navy">Admin queue</h1>
        <button
          onClick={() => {
            sessionStorage.removeItem("admin_key");
            setAdminKey("");
          }}
          className="text-xs font-semibold text-slate hover:text-swiss-red"
        >
          Clear admin key
        </button>
      </div>

      {loading ? <p className="text-slate mb-6">Loading...</p> : null}

      <ResetPasswordTool adminKey={adminKey} />

      <SynonymTool adminKey={adminKey} />

      <section className="mb-10">
        <h2 className="text-lg font-semibold text-navy mb-4">
          Pending agencies <span className="text-slate font-normal">({pendingAgencies.length})</span>
        </h2>
        {pendingAgencies.length === 0 ? (
          <p className="text-slate text-sm">Nothing waiting on approval.</p>
        ) : (
          <div className="space-y-3">
            {pendingAgencies.map((agency) => (
              <div
                key={agency.id}
                className="bg-white rounded-xl shadow-md p-5 flex items-center justify-between gap-4"
              >
                <div>
                  <p className="font-semibold text-navy">{agency.name}</p>
                  <p className="text-xs text-slate">
                    {agency.city}, {agency.canton} - {agency.email || "no email"}
                  </p>
                </div>
                <button
                  onClick={() => handleApprove(agency.id)}
                  className="bg-cyan text-white text-xs font-semibold px-4 py-2 rounded-full transition-all duration-200 hover:brightness-110 shrink-0"
                >
                  Approve
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-navy mb-4">
          Pending reviews <span className="text-slate font-normal">({pendingReviews.length})</span>
        </h2>
        {pendingReviews.length === 0 ? (
          <p className="text-slate text-sm">Nothing waiting on verification.</p>
        ) : (
          <div className="space-y-3">
            {pendingReviews.map((review) => (
              <div key={review.id} className="bg-white rounded-xl shadow-md p-5">
                <div className="flex items-start justify-between gap-4 mb-2">
                  <div>
                    <p className="font-semibold text-navy">{review.reviewer_name}</p>
                    <p className="text-xs text-slate">
                      for {review.agency_name}
                      {review.service_used ? " - " + review.service_used : ""} - {review.rating}/5
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => handleVerify(review.id)}
                      className="bg-cyan text-white text-xs font-semibold px-4 py-2 rounded-full transition-all duration-200 hover:brightness-110"
                    >
                      Verify
                    </button>
                    <button
                      onClick={() => handleDelete(review.id)}
                      className="bg-gray-100 text-slate text-xs font-semibold px-4 py-2 rounded-full transition-all duration-200 hover:bg-swiss-red hover:text-white"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <p className="text-sm text-navy/70 italic">&ldquo;{review.review_text}&rdquo;</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default Admin;