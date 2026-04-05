import { Router, Response } from "express";
import { body, validationResult } from "express-validator";
import xss from "xss";
import { authenticate, AuthRequest } from "../middleware/auth";
import { aiService } from "../services/ai.service";
import { recommendationService } from "../services/recommendation.service";
import { prisma } from "../utils/prisma";
import { logger } from "../utils/logger";
import { AppError } from "../middleware/errorHandler";
import type { AIProvider, ParsedIntent, MovieRecommendation } from "@cinesage/shared";

export const chatRouter = Router();

// --- POST /api/v1/chat — Send message and get streamed AI response ---
chatRouter.post(
  "/",
  authenticate,
  [
    body("message").trim().isLength({ min: 1, max: 5000 }).withMessage("Message is required (1-5000 chars)"),
    body("provider").isIn(["claude", "openai"]).withMessage("Provider must be 'claude' or 'openai'"),
    body("conversationId").optional().isString(),
  ],
  async (req: AuthRequest, res: Response) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      res.status(400).json({ success: false, error: errors.array()[0].msg });
      return;
    }

    const userId = req.userId!;
    const { message: rawMessage, provider, conversationId } = req.body;
    const message = xss(rawMessage);

    try {
      // Get or create conversation
      let conversation;
      if (conversationId) {
        conversation = await prisma.conversation.findFirst({
          where: { id: conversationId, userId },
        });
        if (!conversation) {
          res.status(404).json({ success: false, error: "Conversation not found" });
          return;
        }
      } else {
        // Create new conversation with first message as title
        const title = message.length > 50 ? message.slice(0, 50) + "..." : message;
        conversation = await prisma.conversation.create({
          data: { userId, title, provider },
        });
      }

      // Save user message
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: "user",
          content: message,
        },
      });

      // Get conversation history
      const history = await prisma.message.findMany({
        where: { conversationId: conversation.id },
        orderBy: { createdAt: "asc" },
        take: 50, // Last 50 messages for context
      });

      // Get user preferences and watch history
      const [preferences, watchHistory] = await Promise.all([
        prisma.userPreference.findUnique({ where: { userId } }),
        prisma.watchHistory.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
      ]);

      // Setup SSE headers
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Conversation-Id": conversation.id,
      });

      // Track recommendations for this response
      let recommendations: MovieRecommendation[] = [];

      // Tool call handler — called when AI wants to recommend movies
      const handleToolCall = async (intent: ParsedIntent): Promise<string> => {
        try {
          recommendations = await recommendationService.getRecommendations(intent, userId);

          // Send recommendations as SSE event
          if (recommendations.length) {
            aiService.sendSSE(res, "recommendations", recommendations);
          }

          return recommendationService.formatForAI(recommendations);
        } catch (err) {
          logger.error(err, "Tool call failed");
          return JSON.stringify({ status: "error", message: "Failed to search movies. Apologize and ask the user to try again." });
        }
      };

      // Run AI chat with streaming
      const aiResponse = await aiService.chat(
        provider as AIProvider,
        message,
        {
          conversationHistory: history
            .filter((m) => m.role !== "system")
            .map((m) => ({
              role: m.role as "user" | "assistant",
              content: m.content,
            })),
          preferences: preferences
            ? {
                id: preferences.id,
                userId: preferences.userId,
                favoriteGenres: preferences.favoriteGenres,
                dislikedGenres: preferences.dislikedGenres,
                preferredMoods: preferences.preferredMoods,
                preferredLanguages: preferences.preferredLanguages,
              }
            : null,
          watchHistory: watchHistory.map((w) => ({
            id: w.id,
            userId: w.userId,
            tmdbMovieId: w.tmdbMovieId,
            title: w.title,
            posterPath: w.posterPath,
            rating: w.rating,
            feedback: w.feedback,
            watchedAt: w.watchedAt.toISOString(),
            createdAt: w.createdAt.toISOString(),
          })),
        },
        res,
        handleToolCall
      );

      // Save assistant message with recommendations metadata
      const savedMessage = await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: "assistant",
          content: aiResponse,
          metadata: recommendations.length
            ? { recommendations: recommendations.map((r) => ({ tmdbMovieId: r.tmdbMovieId, title: r.title })), provider }
            : { provider },
        },
      });

      // Save recommendations to DB
      if (recommendations.length) {
        await prisma.recommendation.createMany({
          data: recommendations.map((r) => ({
            messageId: savedMessage.id,
            tmdbMovieId: r.tmdbMovieId,
            title: r.title,
            reason: r.reason,
          })),
        });
      }

      // Update conversation timestamp
      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { updatedAt: new Date() },
      });

      // Send done event
      aiService.sendSSE(res, "done", null);
      res.end();
    } catch (err) {
      logger.error(err, "Chat error");
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: "Failed to process chat message" });
      } else {
        aiService.sendSSE(res, "error", "An error occurred while generating the response");
        res.end();
      }
    }
  }
);

// --- GET /api/v1/chat/conversations — List conversations ---
chatRouter.get("/conversations", authenticate, async (req: AuthRequest, res: Response) => {
  const userId = req.userId!;

  const conversations = await prisma.conversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: {
      id: true,
      title: true,
      provider: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { messages: true } },
    },
  });

  res.json({
    success: true,
    data: conversations.map((c) => ({
      ...c,
      messageCount: c._count.messages,
    })),
  });
});

// --- GET /api/v1/chat/conversations/:id — Get conversation with messages ---
chatRouter.get("/conversations/:id", authenticate, async (req: AuthRequest, res: Response) => {
  const userId = req.userId!;
  const id = req.params.id as string;

  const conversation = await prisma.conversation.findFirst({
    where: { id, userId },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        include: {
          recommendations: true,
        },
      },
    },
  });

  if (!conversation) {
    res.status(404).json({ success: false, error: "Conversation not found" });
    return;
  }

  res.json({ success: true, data: conversation });
});

// --- DELETE /api/v1/chat/conversations/:id --- Delete conversation ---
chatRouter.delete("/conversations/:id", authenticate, async (req: AuthRequest, res: Response) => {
  const userId = req.userId!;
  const id = req.params.id as string;

  const conversation = await prisma.conversation.findFirst({
    where: { id, userId },
  });

  if (!conversation) {
    res.status(404).json({ success: false, error: "Conversation not found" });
    return;
  }

  await prisma.conversation.delete({ where: { id: id as string } });
  res.json({ success: true, data: { deleted: true } });
});
