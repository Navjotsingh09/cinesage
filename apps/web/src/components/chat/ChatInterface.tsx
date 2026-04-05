"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Send, Bot, User, Sparkles } from "lucide-react";
import { sendChatMessage } from "@/lib/api";
import { MovieCard } from "@/components/movies/MovieCard";
import { VoiceInput } from "@/components/chat/VoiceInput";
import type { AIProvider, MovieRecommendation } from "@cinesage/shared";
import clsx from "clsx";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  recommendations?: MovieRecommendation[];
  isStreaming?: boolean;
}

interface ChatInterfaceProps {
  conversationId?: string;
  initialMessages?: ChatMessage[];
}

export function ChatInterface({ conversationId, initialMessages = [] }: ChatInterfaceProps) {
  const { data: session } = useSession();
  const router = useRouter();

  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [provider, setProvider] = useState<AIProvider>("claude");
  const [currentConvId, setCurrentConvId] = useState(conversationId);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pendingVoiceRef = useRef<string | null>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-resize textarea
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 200) + "px";
  };

  const handleSend = useCallback(async (explicitMessage?: string) => {
    const message = (explicitMessage || input).trim();
    if (!message || isLoading) return;

    const token = (session as any)?.apiToken;
    if (!token) {
      router.push("/auth/signin");
      return;
    }

    setInput("");
    setIsLoading(true);

    if (inputRef.current) {
      inputRef.current.style.height = "auto";
    }

    // Add user message
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: message,
    };
    setMessages((prev) => [...prev, userMsg]);

    // Add empty assistant message (will be streamed into)
    const assistantId = `assistant-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      { id: assistantId, role: "assistant", content: "", isStreaming: true },
    ]);

    await sendChatMessage(
      message,
      provider,
      token,
      currentConvId,
      // onText
      (text) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: m.content + text } : m
          )
        );
      },
      // onRecommendations
      (recs) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, recommendations: recs } : m
          )
        );
      },
      // onDone
      (convId) => {
        setCurrentConvId(convId);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, isStreaming: false } : m
          )
        );
        setIsLoading(false);
        // Redirect to conversation URL if it's a new conversation
        if (!conversationId && convId) {
          router.replace(`/chat/${convId}`, { scroll: false });
        }
      },
      // onError
      (error) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: `Sorry, something went wrong: ${error}`, isStreaming: false }
              : m
          )
        );
        setIsLoading(false);
      }
    );
  }, [input, isLoading, session, provider, currentConvId, conversationId, router]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleVoiceResult = (transcript: string) => {
    setInput(transcript);
    // Auto-send voice input directly to avoid stale closure issues
    handleSend(transcript);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
        {messages.length === 0 && (
          <EmptyState onPromptClick={(prompt) => setInput(prompt)} />
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={clsx(
              "flex gap-3 animate-fade-in max-w-3xl mx-auto",
              msg.role === "user" ? "flex-row-reverse" : ""
            )}
          >
            {/* Avatar */}
            <div
              className={clsx(
                "w-8 h-8 rounded-xl flex items-center justify-center shrink-0",
                msg.role === "user"
                  ? "bg-brand-500/15 text-brand-500"
                  : "bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]"
              )}
            >
              {msg.role === "user" ? (
                <User className="w-4 h-4" />
              ) : (
                <Bot className="w-4 h-4" />
              )}
            </div>

            {/* Content */}
            <div
              className={clsx(
                "flex flex-col gap-3 max-w-[80%]",
                msg.role === "user" ? "items-end" : "items-start"
              )}
            >
              <div
                className={clsx(
                  "rounded-2xl px-4 py-3 text-sm leading-relaxed",
                  msg.role === "user"
                    ? "bg-gradient-to-br from-brand-500 to-brand-600 text-white rounded-br-sm shadow-lg shadow-brand-500/10"
                    : "bg-[var(--surface)] border border-[var(--border-subtle)] rounded-bl-sm",
                  msg.isStreaming && "streaming-cursor"
                )}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
              </div>

              {/* Recommendations */}
              {msg.recommendations && msg.recommendations.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                  {msg.recommendations.map((rec) => (
                    <MovieCard key={rec.tmdbMovieId} recommendation={rec} />
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--surface)]/80 backdrop-blur-md px-4 py-4">
        <div className="max-w-3xl mx-auto">
          {/* Provider toggle */}
          <div className="flex items-center gap-1.5 mb-2.5">
            <span className="text-[10px] font-semibold text-[var(--muted)] uppercase tracking-wider mr-1">Model</span>
            <button
              onClick={() => setProvider("claude")}
              className={clsx(
                "text-xs px-2.5 py-1 rounded-lg transition-all duration-200",
                provider === "claude"
                  ? "bg-brand-500/15 text-brand-500 font-medium border border-brand-500/20"
                  : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-hover)]"
              )}
            >
              Claude
            </button>
            <button
              onClick={() => setProvider("openai")}
              className={clsx(
                "text-xs px-2.5 py-1 rounded-lg transition-all duration-200",
                provider === "openai"
                  ? "bg-green-500/15 text-green-500 font-medium border border-green-500/20"
                  : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-hover)]"
              )}
            >
              GPT
            </button>
          </div>

          {/* Input row */}
          <div className="flex items-end gap-2">
            <VoiceInput onResult={handleVoiceResult} disabled={isLoading} />

            <div className="flex-1 relative">
              <textarea
                ref={inputRef}
                value={input}
                onChange={handleInputChange}
                onKeyDown={handleKeyDown}
                placeholder="Describe what you're in the mood to watch..."
                className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--background)] px-4 py-3 pr-12 text-sm outline-none focus:border-brand-500/50 focus:ring-2 focus:ring-brand-500/20 transition-all duration-200 max-h-[200px] placeholder:text-[var(--muted)]/60"
                rows={1}
                disabled={isLoading}
              />
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || isLoading}
                className={clsx(
                  "absolute right-2 bottom-2 p-2 rounded-lg transition-all duration-200",
                  input.trim() && !isLoading
                    ? "bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-lg shadow-brand-500/20 hover:shadow-brand-500/30"
                    : "text-[var(--muted)] cursor-not-allowed"
                )}
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ onPromptClick }: { onPromptClick: (prompt: string) => void }) {
  const prompts = [
    "I'm feeling cozy and want a heartwarming film",
    "Something like Inception but more emotional",
    "A tense thriller with a strong female lead",
    "A classic movie I probably haven't seen",
    "A foreign film that will blow my mind",
    "Something funny but also kind of deep",
  ];

  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-4">
      <div className="relative mb-8">
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand-400/20 to-brand-600/20 flex items-center justify-center border border-brand-500/10">
          <Sparkles className="w-9 h-9 text-brand-500" />
        </div>
        <div className="absolute -inset-4 bg-brand-500/5 rounded-3xl blur-2xl" />
      </div>
      <h2 className="text-3xl font-bold mb-3 tracking-tight">
        What are you in the mood for?
      </h2>
      <p className="text-[var(--muted)] text-sm mb-10 max-w-md leading-relaxed">
        Tell me about your mood, situation, or what kind of movie you&apos;d love to watch.
        I&apos;ll find the perfect film for you.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-lg w-full">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            onClick={() => onPromptClick(prompt)}
            className="group text-left text-sm px-4 py-3.5 rounded-xl border border-[var(--border-subtle)] hover:border-brand-500/30 hover:bg-brand-500/5 transition-all duration-200 text-[var(--muted)] hover:text-[var(--foreground)]"
          >
            <span className="opacity-80 group-hover:opacity-100 transition-opacity">{prompt}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
