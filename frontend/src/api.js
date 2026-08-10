import { getLanguage } from "./i18n";

const API_URL = "http://127.0.0.1:8001";

export async function analyzeAdvisorImage(file, question) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("question", question || "");
  const response = await fetch(`${API_URL}/advisor/vision/analyze`, { method: "POST", body: formData });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not analyse this image"));
  return data;
}

export async function analyzeAdvisorGBP(file, question) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("question", question || "");
  const response = await fetch(`${API_URL}/advisor/vision/analyze-gbp`, { method: "POST", body: formData });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not analyse this listing"));
  return data;
}

export async function analyzeAdvisorProposal(file, question) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("question", question || "");
  const response = await fetch(`${API_URL}/advisor/vision/analyze-proposal`, { method: "POST", body: formData });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not analyse this proposal"));
  return data;
}

function extractErrorDetail(err, fallback) {
  const detail = err && err.detail;
  if (!detail) return fallback;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    const msgs = detail.map((d) => (d && d.msg) || JSON.stringify(d));
    return msgs.join("; ") || fallback;
  }
  return fallback;
}

// A 401 on any agency-authenticated call means the stored token is
// stale or expired, not that anything the caller did was wrong. Left
// unhandled, the app kept showing "Hi, {agencyName}" in the nav (a token
// was PRESENT) while every real request silently failed underneath it -
// the exact same class of bug already fixed once on the client side, now
// fixed centrally here so it only ever needs fixing once, for every
// agency-authenticated call at once, not page by page.
async function agencyAuthedFetch(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` },
  });
  if (response.status === 401) {
    localStorage.removeItem("access_token");
    localStorage.removeItem("agency_name");
    try {
      const { notifyAuthChanged } = await import("./agencyUtils");
      notifyAuthChanged();
    } catch {
      // agencyUtils not reachable for some reason - the token is still
      // cleared above, which is the part that actually matters.
    }
  }
  return response;
}

export class SessionExpiredError extends Error {
  constructor(message) {
    super(message);
    this.name = "SessionExpiredError";
  }
}

export async function getAgencies(params = {}) {
  const query = new URLSearchParams(params).toString();
  const url = query ? `${API_URL}/agencies?${query}` : `${API_URL}/agencies`;
  const response = await fetch(url);
  return response.json();
}

export async function getAgency(id) {
  const response = await fetch(`${API_URL}/agencies/${id}`);
  if (!response.ok) throw new Error("Failed to load agency");
  return response.json();
}

export async function transcribeAudio(blob) {
  const formData = new FormData();
  formData.append("file", blob, "recording.webm");
  // Sends the person's currently selected UI language so the backend's
  // Whisper transcription actually listens in the right language instead
  // of always assuming English - see routers/voice.py's `language` field.
  formData.append("language", getLanguage());
  const response = await fetch(`${API_URL}/voice/transcribe`, { method: "POST", body: formData });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not transcribe audio"));
  return data;
}

export async function askAgencyQuestion(agencyId, question, onChunk) {
  const response = await fetch(`${API_URL}/agencies/${agencyId}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(data, "Could not get an answer right now"));
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let full = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    const piece = decoder.decode(value, { stream: true });
    full += piece;
    if (onChunk) onChunk(piece, full);
  }
  return full;
}

export async function getRecentReviews(limit = 10) {
  const response = await fetch(`${API_URL}/reviews/recent?limit=${limit}`);
  return response.json();
}

export async function submitReview(agencyId, review) {
  const response = await fetch(`${API_URL}/agencies/${agencyId}/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(review),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to submit review"));
  }
  return response.json();
}

export async function compareAgencies(ids) {
  const query = Array.isArray(ids) ? ids.join(",") : ids;
  const response = await fetch(`${API_URL}/agencies/compare?ids=${query}`);
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to load comparison"));
  }
  return response.json();
}

export async function loginAgency(email, password) {
  const response = await fetch(`${API_URL}/agencies/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return response.json();
}

export async function signupAgency(form) {
  const response = await fetch(`${API_URL}/agencies/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(form),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || "Signup failed. Please check your details.");
  return data;
}

export async function updateMyProfile(token, updates) {
  const response = await fetch(`${API_URL}/agencies/me/profile`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(updates),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to update profile"));
  }
  return response.json();
}

export async function getMyProfile(token) {
  const response = await agencyAuthedFetch(`${API_URL}/agencies/me/profile`, token);
  if (response.status === 401) throw new SessionExpiredError("Your session has expired - please log in again.");
  if (!response.ok) throw new Error("Failed to load profile");
  return response.json();
}

export async function getMyAnalytics(token) {
  const response = await agencyAuthedFetch(`${API_URL}/agencies/me/analytics`, token);
  if (response.status === 401) throw new SessionExpiredError("Your session has expired - please log in again.");
  if (!response.ok) throw new Error("Failed to load analytics");
  return response.json();
}

export async function getMyLeads(token) {
  const response = await agencyAuthedFetch(`${API_URL}/agencies/me/leads`, token);
  if (response.status === 401) throw new SessionExpiredError("Your session has expired - please log in again.");
  if (!response.ok) throw new Error("Failed to load leads");
  return response.json();
}

export async function updateLeadStatus(token, leadId, status) {
  const response = await fetch(`${API_URL}/leads/${leadId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to update lead status"));
  }
  return response.json();
}

export async function adminResetPassword(adminKey, agencyId, newPassword) {
  const response = await fetch(`${API_URL}/admin/agencies/${agencyId}/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-key": adminKey },
    body: JSON.stringify({ new_password: newPassword }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to reset password"));
  }
  return response.json();
}

export async function getPendingAgencies(adminKey) {
  const response = await fetch(`${API_URL}/admin/agencies/pending`, { headers: { "x-admin-key": adminKey } });
  if (!response.ok) throw new Error("Invalid admin key or request failed");
  return response.json();
}

export async function getPendingReviews(adminKey) {
  const response = await fetch(`${API_URL}/admin/reviews/pending`, { headers: { "x-admin-key": adminKey } });
  if (!response.ok) throw new Error("Invalid admin key or request failed");
  return response.json();
}

export async function approveAgencyAdmin(adminKey, agencyId) {
  const response = await fetch(`${API_URL}/admin/agencies/${agencyId}/approve`, { method: "POST", headers: { "x-admin-key": adminKey } });
  if (!response.ok) throw new Error("Failed to approve agency");
  return response.json();
}

export async function verifyReviewAdmin(adminKey, reviewId) {
  const response = await fetch(`${API_URL}/admin/reviews/${reviewId}/verify`, { method: "POST", headers: { "x-admin-key": adminKey } });
  if (!response.ok) throw new Error("Failed to verify review");
  return response.json();
}

export async function deleteReviewAdmin(adminKey, reviewId) {
  const response = await fetch(`${API_URL}/admin/reviews/${reviewId}`, { method: "DELETE", headers: { "x-admin-key": adminKey } });
  if (!response.ok) throw new Error("Failed to delete review");
  return response.json();
}

export async function createService(token, service) {
  const response = await fetch(`${API_URL}/services`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(service),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to add service"));
  }
  return response.json();
}

export async function updateService(token, serviceId, update) {
  const response = await fetch(`${API_URL}/services/${serviceId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(update),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to update service"));
  }
  return response.json();
}

export async function deleteService(token, serviceId) {
  const response = await fetch(`${API_URL}/services/${serviceId}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to delete service"));
  }
  return response.json();
}

export async function getCategoryRelevance(query) {
  if (!query || !query.trim()) return [];
  const response = await fetch(`${API_URL}/categories/similar?query=${encodeURIComponent(query)}`);
  if (!response.ok) return [];
  return response.json();
}

export async function getSimilarToService(serviceId, limit = 6) {
  const response = await fetch(`${API_URL}/services/${serviceId}/similar?limit=${limit}`);
  if (!response.ok) return [];
  return response.json();
}

export async function startAdvisorConversation(sessionToken) {
  const clientToken = localStorage.getItem("client_access_token");
  const headers = { "Content-Type": "application/json" };
  if (clientToken) headers.Authorization = `Bearer ${clientToken}`;
  const response = await fetch(`${API_URL}/advisor/conversations`, {
    method: "POST",
    headers,
    body: JSON.stringify({ session_token: sessionToken }),
  });
  if (!response.ok) throw new Error("Could not start the advisor session");
  return response.json();
}

export async function logAdvisorMessage(conversationId, role, stepKey, content) {
  const response = await fetch(`${API_URL}/advisor/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, step_key: stepKey, content }),
  });
  if (!response.ok) throw new Error("Could not save that message");
  return response.json();
}

export async function finalizeAdvisorConversation(conversationId, answers) {
  const response = await fetch(`${API_URL}/advisor/conversations/${conversationId}/finalize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(answers),
  });
  if (!response.ok) throw new Error("Could not compute your assessment");
  return response.json();
}

export async function getAdvisorConversation(conversationId) {
  const response = await fetch(`${API_URL}/advisor/conversations/${conversationId}`);
  if (!response.ok) throw new Error("Could not load that conversation");
  return response.json();
}

export async function selectAgency(conversationId, agencyId) {
  const response = await fetch(`${API_URL}/advisor/conversations/${conversationId}/select-agency`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agency_id: agencyId }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to select agency"));
  }
  return response.json();
}

export async function draftProposal(conversationId, payload) {
  const response = await fetch(`${API_URL}/advisor/conversations/${conversationId}/draft-proposal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to draft proposal"));
  }
  return response.json();
}

export async function finalizeProposal(conversationId, payload) {
  const response = await fetch(`${API_URL}/advisor/conversations/${conversationId}/finalize-proposal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to send proposal"));
  }
  return response.json();
}

export async function getSynonyms() {
  const response = await fetch(`${API_URL}/synonyms`);
  if (!response.ok) return [];
  return response.json();
}

export async function createSynonym(adminKey, term, category) {
  const response = await fetch(`${API_URL}/admin/synonyms`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-admin-key": adminKey },
    body: JSON.stringify({ term, category }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to add synonym"));
  }
  return response.json();
}

export async function deleteSynonym(adminKey, synonymId) {
  const response = await fetch(`${API_URL}/admin/synonyms/${synonymId}`, { method: "DELETE", headers: { "x-admin-key": adminKey } });
  if (!response.ok) throw new Error("Failed to delete synonym");
  return response.json();
}

export async function getSimilarServices(query, limit = 6) {
  if (!query || !query.trim()) return [];
  const response = await fetch(`${API_URL}/services/similar?query=${encodeURIComponent(query)}&limit=${limit}`);
  if (!response.ok) return [];
  return response.json();
}

export async function getServices() {
  const response = await fetch(`${API_URL}/services`);
  if (!response.ok) throw new Error("Failed to load services");
  return response.json();
}

export async function getQuizQuestions() {
  const response = await fetch(`${API_URL}/quiz/questions`);
  return response.json();
}

export async function submitQuiz(selectedOptionIds, details = {}) {
  const response = await fetch(`${API_URL}/quiz/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      selected_option_ids: selectedOptionIds,
      business_type: details.business_type || null,
      budget_range: details.budget_range || null,
      timeline: details.timeline || null,
      canton: details.canton || null,
    }),
  });
  return response.json();
}

export async function createLead(lead) {
  const headers = { "Content-Type": "application/json" };
  const clientToken = localStorage.getItem("client_access_token");
  if (clientToken) headers.Authorization = `Bearer ${clientToken}`;
  const response = await fetch(`${API_URL}/leads`, { method: "POST", headers, body: JSON.stringify(lead) });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to send request"));
  }
  return response.json();
}

export async function createMultiAgencyLead(token, payload) {
  const response = await fetch(`${API_URL}/leads/multi`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to send your request"));
  }
  return response.json();
}

export async function revealLeadContact(token, leadId) {
  const response = await fetch(`${API_URL}/leads/${leadId}/reveal-contact`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(extractErrorDetail(err, "Failed to share your contact info"));
  }
  return response.json();
}

// Client-side-only - doesn't delete the lead or affect the agency's own
// dashboard, just removes it from this client's own "My requests" view.
// Reversible: setHidden(false) brings it back.
export async function setLeadHidden(token, leadId, hidden) {
  const response = await fetch(`${API_URL}/leads/${leadId}/${hidden ? "hide" : "unhide"}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorDetail(data, hidden ? "Could not hide this request" : "Could not unhide this request"));
  }
  return data;
}

export async function signupClient(form) {
  const response = await fetch(`${API_URL}/clients/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(form),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || "Signup failed. Please check your details.");
  return data;
}

export async function loginClient(email, password) {
  const response = await fetch(`${API_URL}/clients/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  return response.json();
}

export async function getMyClientProfile(token) {
  const response = await fetch(`${API_URL}/clients/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Failed to load profile");
  return response.json();
}

export async function getMyClientLeads(token) {
  const response = await fetch(`${API_URL}/clients/me/leads`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Failed to load your requests");
  return response.json();
}

export async function getMySavedAgencies(token) {
  const response = await fetch(`${API_URL}/clients/me/saved`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Failed to load saved agencies");
  return response.json();
}

export async function saveAgencyServer(token, agencyId) {
  const response = await fetch(`${API_URL}/clients/me/saved/${agencyId}`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Failed to save agency");
  return response.json();
}

export async function unsaveAgencyServer(token, agencyId) {
  const response = await fetch(`${API_URL}/clients/me/saved/${agencyId}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Failed to unsave agency");
  return response.json();
}

export async function analyseAgencyWebsite(token, websiteUrl) {
  const response = await fetch(`${API_URL}/agencies/me/profile-imports`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ website_url: websiteUrl }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not analyse the website"));
  return data;
}

export async function regenerateAgencyProfileField(token, importId, payload) {
  const response = await fetch(`${API_URL}/agencies/me/profile-imports/${importId}/regenerate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not regenerate this field"));
  return data;
}

export async function uploadAgencyEvidence(token, file) {
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch(`${API_URL}/agencies/me/upload-evidence`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not upload this file"));
  return data;
}

export async function selfCheckAgencyWebsite(token, file) {
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch(`${API_URL}/agencies/me/self-check`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not analyse this screenshot"));
  return data;
}

export async function extractAgencyContentFromScreenshot(token, file) {
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch(`${API_URL}/agencies/me/profile-imports/extract-content`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not analyse this file"));
  return data;
}

export async function applyAgencyProfileDraft(token, importId, payload) {
  const response = await fetch(`${API_URL}/agencies/me/profile-imports/${importId}/apply`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not apply the profile draft"));
  return data;
}

// ─────────────────────────────────────────
// PROJECT MARKETPLACE (Phase 1)
// ─────────────────────────────────────────

export async function extractProjectFromText(text) {
  const response = await fetch(`${API_URL}/projects/extract-text`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language: getLanguage() }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not build your brief right now"));
  return data;
}

export async function extractProjectFromFile(file, description) {
  const formData = new FormData();
  formData.append("file", file);
  if (description && description.trim()) formData.append("description", description.trim());
  formData.append("language", getLanguage());
  const response = await fetch(`${API_URL}/projects/extract-file`, { method: "POST", body: formData });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not read this file"));
  return data;
}

export async function publishProject(token, payload) {
  const response = await fetch(`${API_URL}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not publish your project"));
  return data;
}

export async function listProjects({ category, canton, limit, offset } = {}) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (canton) params.set("canton", canton);
  if (limit) params.set("limit", limit);
  if (offset) params.set("offset", offset);
  const response = await fetch(`${API_URL}/projects?${params.toString()}`);
  if (!response.ok) throw new Error("Failed to load projects");
  return response.json();
}

export async function getProject(id) {
  const response = await fetch(`${API_URL}/projects/${id}`);
  if (!response.ok) throw new Error("Project not found");
  return response.json();
}

export async function getMyProjects(token) {
  const response = await fetch(`${API_URL}/projects/me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Failed to load your projects");
  return response.json();
}

export async function updateProjectStatus(token, id, status) {
  const response = await fetch(`${API_URL}/projects/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not update this project"));
  return data;
}

// ─────────────────────────────────────────
// PROJECT PROPOSALS (Phase 2)
// ─────────────────────────────────────────

// category/budgetRange/sort are new filter/sort options for the agency's
// own matched-projects board - sort defaults to "match" (the existing
// deterministic ranking), or "newest" to browse by recency instead.
export async function listMatchedProjects(token, { limit, offset, category, budgetRange, sort } = {}) {
  const params = new URLSearchParams();
  if (limit) params.set("limit", limit);
  if (offset) params.set("offset", offset);
  if (category) params.set("category", category);
  if (budgetRange) params.set("budget_range", budgetRange);
  if (sort) params.set("sort", sort);
  const response = await agencyAuthedFetch(`${API_URL}/projects/matched?${params.toString()}`, token);
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) throw new SessionExpiredError("Your session has expired - please log in again.");
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not load matched projects"));
  return data;
}

export async function draftProjectProposal(token, projectId) {
  const response = await agencyAuthedFetch(`${API_URL}/projects/${projectId}/proposals/draft?language=${getLanguage()}`, token, { method: "POST" });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) throw new SessionExpiredError("Your session has expired - please log in again.");
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not draft a proposal right now"));
  return data;
}

// Uploads a real sample-work file (image or PDF) for a proposal - a
// standalone step so the agency can see it attached before deciding to
// submit, same UX shape as every other upload-then-review flow already
// used across this project (case study evidence, project attachments).
export async function uploadSampleWork(token, file) {
  const formData = new FormData();
  formData.append("file", file);
  const response = await agencyAuthedFetch(`${API_URL}/projects/proposals/sample-work`, token, { method: "POST", body: formData });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) throw new SessionExpiredError("Your session has expired - please log in again.");
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not upload this file"));
  return data;
}

export async function submitProjectProposal(token, projectId, payload) {
  const response = await agencyAuthedFetch(`${API_URL}/projects/${projectId}/proposals`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) throw new SessionExpiredError("Your session has expired - please log in again.");
  if (!response.ok) throw new Error(extractErrorDetail(data, "Could not submit your proposal"));
  return data;
}

export async function getMyProposalForProject(token, projectId) {
  const response = await agencyAuthedFetch(`${API_URL}/projects/${projectId}/my-proposal`, token);
  if (response.status === 401) throw new SessionExpiredError("Your session has expired - please log in again.");
  if (!response.ok) throw new Error("Could not check your proposal status");
  return response.json();
}

export async function listMyProposals(token) {
  const response = await agencyAuthedFetch(`${API_URL}/projects/proposals/mine`, token);
  if (response.status === 401) throw new SessionExpiredError("Your session has expired - please log in again.");
  if (!response.ok) throw new Error("Could not load your proposals");
  return response.json();
}

export async function listProposalsForProject(token, projectId) {
  const response = await fetch(`${API_URL}/projects/${projectId}/proposals`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error("Could not load proposals for this project");
  return response.json();
}

// Phase 3, move 1 - the actual decision action. Accepting one proposal
// automatically declines every other open one on the same project, and
// the project itself moves to "awarded" server-side.
export async function acceptProposal(token, projectId, proposalId) {
  const response = await fetch(`${API_URL}/projects/${projectId}/proposals/${proposalId}/accept`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorDetail(data, "Could not accept this proposal"));
  }
  return data;
}

// Phase 3, move 3 - reads 2-3 selected proposals side by side and
// returns AI-surfaced notes per proposal (never a ranking).
export async function compareProposals(token, projectId, proposalIds) {
  const response = await fetch(`${API_URL}/projects/${projectId}/proposals/compare`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ proposal_ids: proposalIds }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(extractErrorDetail(data, "Could not compare these proposals"));
  }
  return data;
}