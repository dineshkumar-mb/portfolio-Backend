import { test } from "node:test";
import assert from "node:assert/strict";
import { newConversion, markConversion, conversionSummary } from "../routes/conversions.js";

test("counts a session once even after repeated clicks and a successful enquiry", () => {
  const visit = { visitorId: "v", sessionId: "a", utmSource: "LinkedIn", referrerDomain: "github.com" };
  visit.conversion = newConversion(visit, []);
  markConversion(visit.conversion, "resume_action", { action: "view" });
  markConversion(visit.conversion, "contact_form_failed", {});
  assert.equal(conversionSummary([visit])[0].converted, 0);
  for (let i=0; i<2; i++) markConversion(visit.conversion, "resume_action", { action: "download" });
  markConversion(visit.conversion, "contact_form_submitted", { status: "success" });
  const other = { sessionId: "b", referrerDomain: "www.linkedin.com", conversion: { resume: false } };
  assert.deepEqual(conversionSummary([visit, visit, other, { sessionId: "legacy" }]),
    [{ source: "LinkedIn", sessions: 2, resumes: 1, inquiries: 1, converted: 1 }]);
});

test("accepts only matching early actions and excludes unsuccessful submissions", () => {
  const visit = { visitorId: "v", sessionId: "a" };
  const early = { ...visit, event: "resume_action", properties: { action: "download" } };
  assert.deepEqual(newConversion(visit, [early]), { resume: true, inquiry: false });
  assert.deepEqual(newConversion(visit, [{ ...early, sessionId: "b" }, { ...early, visitorId: "w" },
    { ...visit, event: "contact_form_submitted", properties: { status: "failed" } }]),
    { resume: false, inquiry: false });
});
