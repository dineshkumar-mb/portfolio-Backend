import { newConversion, markConversion, conversionSummary } from "./conversions.js";
import express from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_PATH = path.join(__dirname, "..", "data", "analytics-store.json");
const ACTIVE_WINDOW_MS = 5 * 60 * 1000;
const MAX_RECENT_ITEMS = 500;

const defaultStore = () => ({
  totalVisits: 0,
  returningVisits: 0,
  uniqueVisitorIds: [],
  dailyVisits: {},
  sectionViews: {},
  sectionDwellTotalSec: {},
  eventCounts: {},
  deviceCounts: {},
  browserCounts: {},
  osCounts: {},
  referrerCounts: {},
  utmSourceCounts: {},
  countryCounts: {},
  pathCounts: {},
  engagementSamples: 0,
  totalActiveTimeSec: 0,
  totalMaxScrollDepth: 0,
  recentVisits: [],
  recentActivities: [],
});

const loadStore = () => {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      return { ...defaultStore(), ...JSON.parse(raw) };
    }
  } catch (err) {
    console.warn("Failed to load analytics store, starting fresh:", err.message);
  }
  return defaultStore();
};

const store = loadStore();
const activeSessions = new Map();
let saveTimer = null;

const scheduleSave = () => {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
    } catch (err) {
      console.error("Failed to persist analytics store:", err.message);
    }
  }, 500);
};

const incrementCount = (obj, key, delta = 1) => {
  if (!key) return;
  obj[key] = (obj[key] || 0) + delta;
};

const getTodayKey = () => new Date().toISOString().slice(0, 10);

const pruneActiveSessions = () => {
  const cutoff = Date.now() - ACTIVE_WINDOW_MS;
  for (const [sessionId, lastSeen] of activeSessions.entries()) {
    if (lastSeen < cutoff) activeSessions.delete(sessionId);
  }
};

const getPublicStats = () => {
  pruneActiveSessions();
  const today = getTodayKey();
  return {
    totalVisits: store.totalVisits,
    uniqueVisitors: store.uniqueVisitorIds.length,
    todayVisits: store.dailyVisits[today] || 0,
    activeVisitors: activeSessions.size,
  };
};

const router = express.Router();

// Public live visit summary (no PII)
router.get("/visits", (_req, res) => {
  res.json(getPublicStats());
});

// Record portfolio visit & visitor metadata
router.post("/visit", (req, res) => {
  const {
    visitorId,
    sessionId,
    isReturning,
    isNewSession,
    path: visitPath,
    metadata = {},
    timestamp,
  } = req.body || {};

  if (sessionId) {
    activeSessions.set(String(sessionId), Date.now());
  }

  if (isNewSession) {
    store.totalVisits += 1;
    if (isReturning) store.returningVisits += 1;

    incrementCount(store.dailyVisits, getTodayKey());
    incrementCount(store.deviceCounts, metadata.deviceType || "unknown");
    incrementCount(store.browserCounts, metadata.browser || "unknown");
    incrementCount(store.osCounts, metadata.os || "unknown");
    incrementCount(store.referrerCounts, metadata.referrerDomain || "direct");

    if (metadata.utm_source) {
      incrementCount(store.utmSourceCounts, metadata.utm_source);
    }

    const country =
      req.headers["x-vercel-ip-country"] ||
      req.headers["cf-ipcountry"] ||
      req.headers["x-country-code"] ||
      metadata.timezone ||
      "unknown";
    incrementCount(store.countryCounts, String(country));

    if (visitorId && !store.uniqueVisitorIds.includes(visitorId)) {
      store.uniqueVisitorIds.push(visitorId);
    }

    store.recentVisits.unshift({
      conversion: newConversion({ visitorId, sessionId }, store.recentActivities),
      visitorId,
      sessionId,
      isReturning: Boolean(isReturning),
      path: visitPath || "/",
      deviceType: metadata.deviceType || "unknown",
      browser: metadata.browser || "unknown",
      os: metadata.os || "unknown",
      viewport: metadata.viewport || null,
      referrerDomain: metadata.referrerDomain || "direct",
      utmSource: metadata.utm_source || null,
      utmMedium: metadata.utm_medium || null,
      utmCampaign: metadata.utm_campaign || null,
      timezone: metadata.timezone || null,
      country: String(country),
      timestamp: timestamp || new Date().toISOString(),
    });

    if (store.recentVisits.length > MAX_RECENT_ITEMS) {
      store.recentVisits.length = MAX_RECENT_ITEMS;
    }
  }

  if (visitPath) {
    incrementCount(store.pathCounts, visitPath);
  }

  scheduleSave();
  res.json({ success: true, ...getPublicStats() });
});

// Record screen engagement & user interaction activity
router.post("/activity", (req, res) => {
  const {
    visitorId,
    sessionId,
    event,
    path: eventPath,
    properties = {},
    timestamp,
  } = req.body || {};

  if (sessionId) {
    activeSessions.set(String(sessionId), Date.now());
  }

  if (event) {
    incrementCount(store.eventCounts, event);
  }

  if (sessionId && (event === "resume_action" || event === "contact_form_submitted")) {
    const visit = store.recentVisits.find(v => v.sessionId === sessionId && v.visitorId === visitorId);
    markConversion(visit?.conversion, event, properties);
  }

  if (event === "section_viewed" && properties.section_id) {
    incrementCount(store.sectionViews, properties.section_id);
  }

  if (event === "portfolio_screen_engagement") {
    if (typeof properties.activeTimeSeconds === "number" && properties.activeTimeSeconds > 0) {
      store.engagementSamples += 1;
      store.totalActiveTimeSec += properties.activeTimeSeconds;
      if (typeof properties.maxScrollDepth === "number") {
        store.totalMaxScrollDepth += properties.maxScrollDepth;
      }
    }

    if (properties.sectionDwellSeconds && typeof properties.sectionDwellSeconds === "object") {
      Object.entries(properties.sectionDwellSeconds).forEach(([sectionId, sec]) => {
        if (typeof sec === "number" && sec > 0) {
          incrementCount(store.sectionDwellTotalSec, sectionId, Number(sec.toFixed(1)));
        }
      });
    }
  }

  store.recentActivities.unshift({
    visitorId,
    sessionId,
    event: event || "unknown",
    path: eventPath || "/",
    properties,
    timestamp: timestamp || new Date().toISOString(),
  });

  if (store.recentActivities.length > MAX_RECENT_ITEMS) {
    store.recentActivities.length = MAX_RECENT_ITEMS;
  }

  scheduleSave();
  res.json({ success: true });
});

const isValidAdminKey = (provided, expected) => {
  if (typeof provided !== "string" || typeof expected !== "string") return false;
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

// Protected engagement insights endpoint (admin key required)
router.get("/engagement", (req, res) => {
  const adminKey = process.env.ANALYTICS_ADMIN_KEY;
  if (!adminKey) {
    return res.status(503).json({
      error: "Admin analytics key is not configured on the server (set ANALYTICS_ADMIN_KEY).",
    });
  }

  const providedKey = req.headers["x-analytics-key"];
  if (!isValidAdminKey(providedKey, adminKey)) {
    return res.status(401).json({ error: "Invalid admin key." });
  }

  const samples = store.engagementSamples || 0;
  res.json({
    ...getPublicStats(),
    returningVisits: store.returningVisits,
    avgActiveTimeSeconds: samples ? Number((store.totalActiveTimeSec / samples).toFixed(1)) : 0,
    avgMaxScrollDepth: samples ? Math.round(store.totalMaxScrollDepth / samples) : 0,
    sectionViews: store.sectionViews,
    sectionDwellTotalSec: store.sectionDwellTotalSec,
    eventCounts: store.eventCounts,
    deviceCounts: store.deviceCounts,
    browserCounts: store.browserCounts,
    osCounts: store.osCounts,
    referrerCounts: store.referrerCounts,
    utmSourceCounts: store.utmSourceCounts,
    countryCounts: store.countryCounts,
    pathCounts: store.pathCounts,
    dailyVisits: store.dailyVisits,
    conversionSources: conversionSummary(store.recentVisits),
    conversionWindow: MAX_RECENT_ITEMS,
    recentVisits: store.recentVisits.slice(0, 50),
    recentActivities: store.recentActivities.slice(0, 100),
  });
});

export default router;
