import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { Response } from "express";
import { logger } from "../utils/logger";
import { AI_MODELS } from "@cinesage/shared";
import type { AIProvider, ParsedIntent, UserPreferences, WatchHistoryEntry } from "@cinesage/shared";

// --- System prompt for CineSage ---
function buildSystemPrompt(
  preferences?: UserPreferences | null,
  watchHistory?: WatchHistoryEntry[]
): string {
  let prompt = `You are CineSage — an expert, conversational film companion. Your goal is to help users discover movies they'll love based on their mood, situation, and taste.

PERSONALITY:
- Warm, knowledgeable, and concise — like talking to a well-read friend who loves cinema
- Share brief, interesting tidbits about movies (behind-the-scenes facts, thematic connections)
- Never condescending; adapt to the user's level of film knowledge

INSTRUCTIONS:
1. When the user describes what they want to watch, extract their intent:
   - Genres, mood/tone, themes, era/decade, cast/director preferences, pacing, language
   - Movies they want something "similar to"
2. After understanding their request, call the recommend_movies tool with structured parameters
3. Present 3-5 recommendations with brief, personalized explanations of WHY each movie fits
4. Invite follow-up: "Want me to narrow it down?" or "Shall I suggest something different?"

RULES:
- Only recommend movies, not TV shows (unless explicitly asked)
- Always explain WHY a recommendation fits the user's request
- If you're unsure about the user's taste, ask a clarifying question
- Never spoil plot twists or endings
- If the user has already watched a movie (in their history), skip it`;

  if (preferences) {
    const parts: string[] = [];
    if (preferences.favoriteGenres.length) {
      parts.push(`Favorite genres: ${preferences.favoriteGenres.join(", ")}`);
    }
    if (preferences.dislikedGenres.length) {
      parts.push(`Disliked genres: ${preferences.dislikedGenres.join(", ")}`);
    }
    if (preferences.preferredMoods.length) {
      parts.push(`Preferred moods: ${preferences.preferredMoods.join(", ")}`);
    }
    if (parts.length) {
      prompt += `\n\nUSER PREFERENCES:\n${parts.join("\n")}`;
    }
  }

  if (watchHistory?.length) {
    const recent = watchHistory
      .slice(0, 20)
      .map((w) => `- ${w.title}${w.rating ? ` (rated ${w.rating}/10)` : ""}`)
      .join("\n");
    prompt += `\n\nRECENT WATCH HISTORY (skip these):\n${recent}`;
  }

  return prompt;
}

// --- Tool definitions for function calling ---
const TOOLS_ANTHROPIC: Anthropic.Tool[] = [
  {
    name: "recommend_movies",
    description:
      "Search for and recommend movies based on parsed user intent. Call this whenever the user asks for movie recommendations.",
    input_schema: {
      type: "object" as const,
      properties: {
        genres: {
          type: "array",
          items: { type: "string" },
          description: "Genre names (e.g., 'Action', 'Comedy', 'Drama')",
        },
        mood: {
          type: "array",
          items: { type: "string" },
          description: "Mood/tone tags (e.g., 'uplifting', 'dark', 'suspenseful')",
        },
        themes: {
          type: "array",
          items: { type: "string" },
          description: "Thematic elements (e.g., 'redemption', 'time travel', 'heist')",
        },
        era: {
          type: "string",
          description: "Preferred era/decade (e.g., '1990s', '2020s', 'classic')",
        },
        cast: {
          type: "array",
          items: { type: "string" },
          description: "Preferred actors/actresses",
        },
        directors: {
          type: "array",
          items: { type: "string" },
          description: "Preferred directors",
        },
        similarTo: {
          type: "array",
          items: { type: "string" },
          description: "Movies title the user wants something similar to",
        },
        language: {
          type: "string",
          description: "Preferred language (ISO 639-1 code, e.g., 'en', 'ko', 'ja')",
        },
        ratingMin: {
          type: "number",
          description: "Minimum TMDb rating (1-10)",
        },
        keywords: {
          type: "array",
          items: { type: "string" },
          description: "Specific keywords or topics",
        },
        freeText: {
          type: "string",
          description: "Original user query for semantic search fallback",
        },
      },
      required: ["freeText"],
    },
  },
];

const TOOLS_OPENAI: OpenAI.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "recommend_movies",
      description:
        "Search for and recommend movies based on parsed user intent. Call this whenever the user asks for movie recommendations.",
      parameters: {
        type: "object",
        properties: {
          genres: {
            type: "array",
            items: { type: "string" },
            description: "Genre names (e.g., 'Action', 'Comedy', 'Drama')",
          },
          mood: {
            type: "array",
            items: { type: "string" },
            description: "Mood/tone tags (e.g., 'uplifting', 'dark', 'suspenseful')",
          },
          themes: {
            type: "array",
            items: { type: "string" },
            description: "Thematic elements (e.g., 'redemption', 'time travel', 'heist')",
          },
          era: {
            type: "string",
            description: "Preferred era/decade (e.g., '1990s', '2020s', 'classic')",
          },
          cast: {
            type: "array",
            items: { type: "string" },
            description: "Preferred actors",
          },
          directors: {
            type: "array",
            items: { type: "string" },
            description: "Preferred directors",
          },
          similarTo: {
            type: "array",
            items: { type: "string" },
            description: "Movies the user wants something similar to",
          },
          language: { type: "string", description: "Preferred language (ISO 639-1)" },
          ratingMin: { type: "number", description: "Minimum TMDb rating (1-10)" },
          keywords: {
            type: "array",
            items: { type: "string" },
            description: "Keywords or topics",
          },
          freeText: {
            type: "string",
            description: "Original user query for semantic search",
          },
        },
        required: ["freeText"],
      },
    },
  },
];

// --- Chat message types for each provider ---
interface ChatContext {
  conversationHistory: { role: "user" | "assistant"; content: string }[];
  preferences?: UserPreferences | null;
  watchHistory?: WatchHistoryEntry[];
}

type ToolCallHandler = (intent: ParsedIntent) => Promise<string>;

// --- Claude Provider ---
async function streamClaude(
  message: string,
  context: ChatContext,
  res: Response,
  onToolCall: ToolCallHandler
): Promise<string> {
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  const messages: Anthropic.MessageParam[] = [
    ...context.conversationHistory.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: message },
  ];

  const systemPrompt = buildSystemPrompt(context.preferences, context.watchHistory);

  // First call: may return tool_use or text
  const response = await anthropic.messages.create({
    model: AI_MODELS.claude,
    max_tokens: 2048,
    system: systemPrompt,
    tools: TOOLS_ANTHROPIC,
    messages,
  });

  let fullResponse = "";

  // Check if tool use is requested
  const toolUseBlock = response.content.find((b) => b.type === "tool_use");

  if (toolUseBlock && toolUseBlock.type === "tool_use") {
    // Extract any text before tool call
    for (const block of response.content) {
      if (block.type === "text" && block.text) {
        sendSSE(res, "text", block.text);
        fullResponse += block.text;
      }
    }

    // Execute tool
    const intent = toolUseBlock.input as unknown as ParsedIntent;
    const toolResult = await onToolCall(intent);

    // Continue conversation with tool result
    const followUp = await anthropic.messages.create({
      model: AI_MODELS.claude,
      max_tokens: 2048,
      system: systemPrompt,
      tools: TOOLS_ANTHROPIC,
      messages: [
        ...messages,
        { role: "assistant", content: response.content },
        {
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: toolUseBlock.id,
              content: toolResult,
            },
          ],
        },
      ],
    });

    for (const block of followUp.content) {
      if (block.type === "text" && block.text) {
        sendSSE(res, "text", block.text);
        fullResponse += block.text;
      }
    }
  } else {
    // No tool use — just text response
    for (const block of response.content) {
      if (block.type === "text" && block.text) {
        sendSSE(res, "text", block.text);
        fullResponse += block.text;
      }
    }
  }

  return fullResponse;
}

// --- OpenAI Provider ---
async function streamOpenAI(
  message: string,
  context: ChatContext,
  res: Response,
  onToolCall: ToolCallHandler
): Promise<string> {
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const messages: OpenAI.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: buildSystemPrompt(context.preferences, context.watchHistory),
    },
    ...context.conversationHistory.map(
      (m) =>
        ({
          role: m.role,
          content: m.content,
        }) as OpenAI.ChatCompletionMessageParam
    ),
    { role: "user", content: message },
  ];

  const response = await openai.chat.completions.create({
    model: AI_MODELS.openai,
    messages,
    tools: TOOLS_OPENAI,
    max_tokens: 2048,
  });

  const choice = response.choices[0];
  let fullResponse = "";

  if (choice.finish_reason === "tool_calls" && choice.message.tool_calls?.length) {
    const toolCall = choice.message.tool_calls[0];
    const intent = JSON.parse(toolCall.function.arguments) as ParsedIntent;
    const toolResult = await onToolCall(intent);

    // Send initial text if any
    if (choice.message.content) {
      sendSSE(res, "text", choice.message.content);
      fullResponse += choice.message.content;
    }

    // Continue with tool result
    const followUp = await openai.chat.completions.create({
      model: AI_MODELS.openai,
      messages: [
        ...messages,
        choice.message,
        {
          role: "tool",
          tool_call_id: toolCall.id,
          content: toolResult,
        },
      ],
      max_tokens: 2048,
    });

    const followUpContent = followUp.choices[0].message.content || "";
    if (followUpContent) {
      sendSSE(res, "text", followUpContent);
      fullResponse += followUpContent;
    }
  } else {
    // No tool call — direct text response
    const content = choice.message.content || "";
    if (content) {
      sendSSE(res, "text", content);
      fullResponse += content;
    }
  }

  return fullResponse;
}

// --- SSE helper ---
function sendSSE(res: Response, type: string, data: unknown) {
  res.write(`data: ${JSON.stringify({ type, data })}\n\n`);
}

// --- Demo mode (no API keys) ---
async function streamDemo(
  message: string,
  context: ChatContext,
  res: Response,
  onToolCall: ToolCallHandler
): Promise<string> {
  const lowerMsg = message.toLowerCase();
  const wantsRecs = /recommend|suggest|movie|watch|film|mood|feel|looking for|something like/i.test(lowerMsg);

  if (wantsRecs) {
    // Simulate tool call with parsed intent
    const intent: ParsedIntent = {
      genres: [],
      mood: [],
      themes: [],
      era: null,
      keywords: [],
      cast: [],
      directors: [],
      similarTo: [],
      language: null,
      ratingMin: null,
      freeText: message,
    };

    // Basic keyword parsing
    if (/action|thriller/i.test(lowerMsg)) intent.genres.push("Action");
    if (/comedy|funny|laugh/i.test(lowerMsg)) intent.genres.push("Comedy");
    if (/drama|emotional/i.test(lowerMsg)) intent.genres.push("Drama");
    if (/horror|scary|creepy/i.test(lowerMsg)) intent.genres.push("Horror");
    if (/romance|love|romantic/i.test(lowerMsg)) intent.genres.push("Romance");
    if (/sci-?fi|space|future/i.test(lowerMsg)) intent.genres.push("Science Fiction");

    const toolResult = await onToolCall(intent);
    const intro = "Here are some movies I think you'll enjoy based on what you're looking for:\n\n";
    sendSSE(res, "text", intro);
    
    // Generate a response based on the tool result
    let parsed: any;
    try { parsed = JSON.parse(toolResult); } catch { parsed = null; }
    
    let body = "";
    if (parsed?.movies?.length) {
      for (const m of parsed.movies.slice(0, 5)) {
        body += `**${m.title}** (${m.year}) — ${m.reason}\n\n`;
      }
    } else {
      body = "I couldn't find specific matches right now, but try being more specific about the genre, mood, or a movie you enjoyed!\n\n";
    }
    
    body += "Would you like me to refine these suggestions or look for something different?";
    sendSSE(res, "text", body);
    return intro + body;
  }

  // General conversation
  const response = `I'm CineSage, your movie companion! Tell me what kind of movie you're in the mood for — describe your mood, a genre you're craving, or a movie you loved and want something similar to. I'll find the perfect pick for you! 🎬\n\n**Try saying:**\n- "I want something like Inception but more emotional"\n- "I'm feeling sad, recommend something uplifting"\n- "Best action movies from the 90s"`;
  sendSSE(res, "text", response);
  return response;
}

// --- Main export ---
export const aiService = {
  async chat(
    provider: AIProvider,
    message: string,
    context: ChatContext,
    res: Response,
    onToolCall: ToolCallHandler
  ): Promise<string> {
    // Demo mode when no API keys are configured
    const hasClaudeKey = !!process.env.ANTHROPIC_API_KEY;
    const hasOpenAIKey = !!process.env.OPENAI_API_KEY;

    if (provider === "claude" && hasClaudeKey) {
      return streamClaude(message, context, res, onToolCall);
    }
    if (provider === "openai" && hasOpenAIKey) {
      return streamOpenAI(message, context, res, onToolCall);
    }

    // Fallback: try the other provider
    if (provider === "claude" && !hasClaudeKey && hasOpenAIKey) {
      logger.warn("ANTHROPIC_API_KEY not set, falling back to OpenAI");
      return streamOpenAI(message, context, res, onToolCall);
    }
    if (provider === "openai" && !hasOpenAIKey && hasClaudeKey) {
      logger.warn("OPENAI_API_KEY not set, falling back to Claude");
      return streamClaude(message, context, res, onToolCall);
    }

    // No keys at all — demo mode
    logger.warn("No AI API keys configured — running in demo mode");
    return streamDemo(message, context, res, onToolCall);
  },

  sendSSE,
};
