import { Router, Request, Response } from "express";
import { query, validationResult } from "express-validator";
import { tmdbService } from "../services/tmdb.service";
import { optionalAuth, AuthRequest } from "../middleware/auth";

export const movieRouter = Router();

// --- GET /api/v1/movies/search?q=...&page=1 ---
movieRouter.get(
  "/search",
  optionalAuth,
  [
    query("q").trim().isLength({ min: 1, max: 200 }).withMessage("Search query is required"),
    query("page").optional().isInt({ min: 1, max: 500 }).toInt(),
  ],
  async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, error: errors.array()[0].msg });
      return;
    }

    const { q, page } = req.query;
    const result = await tmdbService.searchMovies(q as string, Number(page) || 1);
    res.json({ success: true, data: result });
  }
);

// --- GET /api/v1/movies/trending?time_window=week ---
movieRouter.get("/trending", optionalAuth, async (req: Request, res: Response) => {
  const timeWindow = (req.query.time_window as "day" | "week") || "week";
  const result = await tmdbService.getTrending(timeWindow);
  res.json({ success: true, data: result });
});

// --- GET /api/v1/movies/discover ---
movieRouter.get(
  "/discover",
  optionalAuth,
  [
    query("genres").optional().isString(),
    query("yearFrom").optional().isInt({ min: 1900, max: 2030 }).toInt(),
    query("yearTo").optional().isInt({ min: 1900, max: 2030 }).toInt(),
    query("ratingMin").optional().isFloat({ min: 0, max: 10 }).toFloat(),
    query("sortBy").optional().isString(),
    query("page").optional().isInt({ min: 1, max: 500 }).toInt(),
  ],
  async (req: Request, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, error: errors.array()[0].msg });
      return;
    }

    const { genres, yearFrom, yearTo, ratingMin, sortBy, page } = req.query;

    const result = await tmdbService.discoverMovies({
      genres: genres ? (genres as string).split(",").map(Number).filter(Boolean) : undefined,
      yearFrom: yearFrom as unknown as number,
      yearTo: yearTo as unknown as number,
      ratingMin: ratingMin as unknown as number,
      sortBy: sortBy as string,
      page: Number(page) || 1,
    });

    res.json({ success: true, data: result });
  }
);

// --- GET /api/v1/movies/genres/list ---
movieRouter.get("/genres/list", optionalAuth, async (_req: Request, res: Response) => {
  const genres = await tmdbService.getGenres();
  res.json({ success: true, data: genres });
});

// --- GET /api/v1/movies/:tmdbId ---
movieRouter.get("/:tmdbId", optionalAuth, async (req: Request, res: Response) => {
  const tmdbId = parseInt(req.params.tmdbId as string, 10);
  if (isNaN(tmdbId) || tmdbId <= 0) {
    res.status(400).json({ success: false, error: "Invalid movie ID" });
    return;
  }

  try {
    const details = await tmdbService.getMovieDetails(tmdbId);
    res.json({ success: true, data: details });
  } catch (err: any) {
    if (err.response?.status === 404) {
      res.status(404).json({ success: false, error: "Movie not found" });
      return;
    }
    throw err;
  }
});

// --- GET /api/v1/movies/:tmdbId/similar ---
movieRouter.get("/:tmdbId/similar", optionalAuth, async (req: Request, res: Response) => {
  const tmdbId = parseInt(req.params.tmdbId as string, 10);
  if (isNaN(tmdbId) || tmdbId <= 0) {
    res.status(400).json({ success: false, error: "Invalid movie ID" });
    return;
  }

  const result = await tmdbService.getSimilar(tmdbId);
  res.json({ success: true, data: result });
});
