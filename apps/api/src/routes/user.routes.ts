import { Router, Response } from "express";
import { body, validationResult } from "express-validator";
import { authenticate, AuthRequest } from "../middleware/auth";
import { prisma } from "../utils/prisma";

export const userRouter = Router();

// --- GET /api/v1/users/me ---
userRouter.get("/me", authenticate, async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      createdAt: true,
    },
  });

  if (!user) {
    res.status(404).json({ success: false, error: "User not found" });
    return;
  }

  res.json({ success: true, data: user });
});

// --- GET /api/v1/users/me/preferences ---
userRouter.get("/me/preferences", authenticate, async (req: AuthRequest, res: Response) => {
  let preferences = await prisma.userPreference.findUnique({
    where: { userId: req.userId },
  });

  if (!preferences) {
    preferences = await prisma.userPreference.create({
      data: { userId: req.userId! },
    });
  }

  res.json({ success: true, data: preferences });
});

// --- PUT /api/v1/users/me/preferences ---
userRouter.put(
  "/me/preferences",
  authenticate,
  [
    body("favoriteGenres").optional().isArray(),
    body("dislikedGenres").optional().isArray(),
    body("preferredMoods").optional().isArray(),
    body("preferredLanguages").optional().isArray(),
  ],
  async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, error: errors.array()[0].msg });
      return;
    }

    const { favoriteGenres, dislikedGenres, preferredMoods, preferredLanguages } = req.body;

    const preferences = await prisma.userPreference.upsert({
      where: { userId: req.userId },
      create: {
        userId: req.userId!,
        favoriteGenres: favoriteGenres || [],
        dislikedGenres: dislikedGenres || [],
        preferredMoods: preferredMoods || [],
        preferredLanguages: preferredLanguages || ["en"],
      },
      update: {
        ...(favoriteGenres !== undefined && { favoriteGenres }),
        ...(dislikedGenres !== undefined && { dislikedGenres }),
        ...(preferredMoods !== undefined && { preferredMoods }),
        ...(preferredLanguages !== undefined && { preferredLanguages }),
      },
    });

    res.json({ success: true, data: preferences });
  }
);

// --- GET /api/v1/users/me/history ---
userRouter.get("/me/history", authenticate, async (req: AuthRequest, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    prisma.watchHistory.findMany({
      where: { userId: req.userId },
      orderBy: { watchedAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.watchHistory.count({ where: { userId: req.userId } }),
  ]);

  res.json({
    success: true,
    data: {
      items,
      page,
      totalPages: Math.ceil(total / limit),
      totalResults: total,
    },
  });
});

// --- POST /api/v1/users/me/history ---
userRouter.post(
  "/me/history",
  authenticate,
  [
    body("tmdbMovieId").isInt({ min: 1 }).withMessage("Valid TMDb movie ID required"),
    body("title").trim().isLength({ min: 1 }).withMessage("Title is required"),
    body("posterPath").optional({ nullable: true }).isString(),
    body("rating").optional({ nullable: true }).isInt({ min: 1, max: 10 }),
    body("feedback").optional({ nullable: true }).isString().isLength({ max: 1000 }),
  ],
  async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, error: errors.array()[0].msg });
      return;
    }

    const { tmdbMovieId, title, posterPath, rating, feedback } = req.body;

    const entry = await prisma.watchHistory.upsert({
      where: {
        userId_tmdbMovieId: {
          userId: req.userId!,
          tmdbMovieId,
        },
      },
      create: {
        userId: req.userId!,
        tmdbMovieId,
        title,
        posterPath: posterPath || null,
        rating: rating || null,
        feedback: feedback || null,
      },
      update: {
        rating: rating || undefined,
        feedback: feedback || undefined,
        watchedAt: new Date(),
      },
    });

    res.json({ success: true, data: entry });
  }
);

// --- DELETE /api/v1/users/me/history/:id ---
userRouter.delete("/me/history/:id", authenticate, async (req: AuthRequest, res: Response) => {
  const id = req.params.id as string;

  const entry = await prisma.watchHistory.findFirst({
    where: { id, userId: req.userId as string },
  });

  if (!entry) {
    res.status(404).json({ success: false, error: "Watch history entry not found" });
    return;
  }

  await prisma.watchHistory.delete({ where: { id: id as string } });
  res.json({ success: true, data: { deleted: true } });
});

// --- POST /api/v1/users/recommendations/:id/feedback ---
userRouter.post(
  "/recommendations/:id/feedback",
  authenticate,
  [
    body("accepted").isBoolean().withMessage("accepted must be a boolean"),
    body("rating").optional({ nullable: true }).isInt({ min: 1, max: 10 }),
  ],
  async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, error: errors.array()[0].msg });
      return;
    }

    const id = req.params.id as string;
    const { accepted, rating } = req.body;

    const recommendation = await prisma.recommendation.findUnique({
      where: { id },
      include: { message: { include: { conversation: true } } },
    });

    if (!recommendation || (recommendation as any).message.conversation.userId !== req.userId) {
      res.status(404).json({ success: false, error: "Recommendation not found" });
      return;
    }

    const updated = await prisma.recommendation.update({
      where: { id },
      data: { accepted, rating: rating || null },
    });

    res.json({ success: true, data: updated });
  }
);
