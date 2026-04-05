import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import morgan from "morgan";
import { rateLimit } from "express-rate-limit";
import { chatRouter } from "./routes/chat.routes";
import { movieRouter } from "./routes/movie.routes";
import { userRouter } from "./routes/user.routes";
import { errorHandler } from "./middleware/errorHandler";
import { logger } from "./utils/logger";

const app = express();
const PORT = process.env.API_PORT || 4000;

// --- Security middleware ---
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "https://image.tmdb.org"],
      },
    },
  })
);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:3000",
    credentials: true,
  })
);

// --- Rate limiting ---
const limiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000,
  max: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: "Too many requests, please try again later." },
});
app.use(limiter);

// --- Body parsing & compression ---
app.use(compression());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// --- Logging ---
app.use(morgan("combined"));

// --- Health check ---
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "cinesage-api", timestamp: new Date().toISOString() });
});

// --- API routes ---
app.use("/api/v1/chat", chatRouter);
app.use("/api/v1/movies", movieRouter);
app.use("/api/v1/users", userRouter);

// --- Error handler (must be last) ---
app.use(errorHandler);

// --- Start server (skip on Vercel — serverless adapter handles it) ---
if (!process.env.VERCEL) {
  const server = app.listen(PORT, () => {
    logger.info(`CineSage API running on port ${PORT}`);
  });
  server.on('error', (err: any) => {
    logger.error(`Failed to start server: ${err.message}`);
  });
}

export { app };
export default app;
