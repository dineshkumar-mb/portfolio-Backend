import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { Resend } from "resend";
import analyticsRoutes from "./routes/analyticsRoutes.js";

dotenv.config();

const app = express();

// --- CORS Configuration ---
const allowedOrigins = [
  "*",
  "https://dineshkumar-mb-devportfolio.vercel.app",
  "https://portfolio-five-chi-11.vercel.app",
  "https://dineshkumarfsdportfolio.netlify.app",
  "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000"
];

if (process.env.FRONTEND_ORIGIN) {
  const envOrigins = process.env.FRONTEND_ORIGIN.split(",").map(o => o.trim().replace(/\/$/, ""));
  allowedOrigins.push(...envOrigins);
}

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);
      const normalizedOrigin = origin.replace(/\/$/, "");
      if (allowedOrigins.includes("*") || allowedOrigins.includes(normalizedOrigin)) {
        callback(null, true);
      } else {
        console.warn(`⚠️ CORS blocked origin: ${origin}`);
        callback(new Error("Not allowed by CORS"));
      }
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-analytics-key"],
    credentials: true,
  })
);

app.options("*", cors());
app.use(express.json({ limit: "1mb" }));

// --- Request Logging ---
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// --- Portfolio Visits & Engagement Analytics ---
app.use("/api/analytics", analyticsRoutes);

// --- Resend Setup ---
const resend = new Resend(process.env.RESEND_API_KEY);

// ✅ Contact API (POST)
app.post("/send", async (req, res) => {
  const { name, email, message } = req.body ?? {};

  if (!name || !email || !message) {
    return res.status(400).json({
      success: false,
      error: "Missing required fields: name, email, and message are all required."
    });
  }

  try {
    console.log(`📧 Attempting to send email via Resend from ${email}...`);

    const { data, error } = await resend.emails.send({
      from: 'onboarding@resend.dev', // Resend testing domain
      to: process.env.RECEIVER_EMAIL || process.env.EMAIL_USER, // Must be your verified Resend email
      replyTo: email,
      subject: `Portfolio Contact - Message from ${name}`,
      text: `New message from your portfolio website:\n\nName: ${name}\nEmail: ${email}\n\nMessage:\n${message}`,
    });

    if (error) {
      console.error("❌ Resend API Error:", error);
      return res.status(502).json({
        success: false,
        error: "Failed to send email. " + error.message
      });
    }

    console.log("✅ Email sent successfully via Resend");
    return res.status(200).json({ success: true, message: "Message sent successfully!" });
  } catch (error) {
    console.error("❌ Unexpected Email Error:", error);

    return res.status(502).json({
      success: false,
      error: "Failed to send email. Please try again later."
    });
  }
});

// Root route for health checks
app.get("/", (req, res) => {
  res.status(200).send("Portfolio Backend is running and healthy! ✔");
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server listening on http://localhost:${PORT}`);
  console.log(`🌐 Allowed Origins: ${allowedOrigins.join(", ")}`);
});
