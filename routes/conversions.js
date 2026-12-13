// Attribute to the landing source for the session, never to a later page or CTA.
export function newConversion(visit, recentActivities) {
  if (!visit.sessionId) return null;
  const result = { resume: false, inquiry: false };
  // An action can arrive before the initial visit request on a cold start.
  for (const activity of recentActivities) {
    if (activity.sessionId === visit.sessionId && activity.visitorId === visit.visitorId)
      markConversion(result, activity.event, activity.properties);
  }
  return result;
}

export function markConversion(result, event, properties) {
  if (!result) return;
  if (event === "resume_action" && properties?.action === "download") result.resume = true;
  if (event === "contact_form_submitted" && properties?.status === "success") result.inquiry = true;
}

function sourceOf(visit) {
  const clean = value => typeof value === "string" ? value.trim().toLowerCase().slice(0, 100) : "";
  const source = clean(visit.utmSource) || clean(visit.referrerDomain) || "direct";
  if (/^(.*\.)?(linkedin\.com|lnkd\.in|linkedin)$/.test(source)) return "LinkedIn";
  if (/^(.*\.)?github(\.com)?$/.test(source)) return "GitHub";
  return source.replace(/^www\./, "");
}

export function conversionSummary(visits) {
  const seen = new Set();
  const sources = new Map();
  for (const visit of visits) {
    // Older records have no conversion flags. Exclude them from the denominator.
    if (!visit.conversion || !visit.sessionId || seen.has(visit.sessionId)) continue;
    seen.add(visit.sessionId);
    const source = sourceOf(visit);
    const row = sources.get(source) || { source, sessions: 0, resumes: 0, inquiries: 0, converted: 0 };
    row.sessions++;
    if (visit.conversion.resume) row.resumes++;
    if (visit.conversion.inquiry) row.inquiries++;
    if (visit.conversion.resume || visit.conversion.inquiry) row.converted++;
    sources.set(source, row);
  }
  return [...sources.values()].sort((a,b) => b.converted - a.converted || b.sessions - a.sessions);
}
