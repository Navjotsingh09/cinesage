import type { ChatStreamEvent, MovieRecommendation } from "@cinesage/shared";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

async function fetchAPI<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `API error: ${res.status}`);
  }

  const body = await res.json();
  return body.data;
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

// --- Chat ---
export async function sendChatMessage(
  message: string,
  provider: "claude" | "openai",
  token: string,
  conversationId?: string,
  onText?: (text: string) => void,
  onRecommendations?: (recs: MovieRecommendation[]) => void,
  onDone?: (conversationId: string) => void,
  onError?: (error: string) => void
) {
  const res = await fetch(`${API_URL}/api/v1/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message, provider, conversationId }),
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    onError?.(body.error || "Failed to send message");
    return;
  }

  const convId = res.headers.get("X-Conversation-Id") || conversationId || "";
  const reader = res.body?.getReader();
  if (!reader) return;

  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      try {
        const event: ChatStreamEvent = JSON.parse(line.slice(6));
        switch (event.type) {
          case "text":
            onText?.(event.data as string);
            break;
          case "recommendations":
            onRecommendations?.(event.data as MovieRecommendation[]);
            break;
          case "done":
            onDone?.(convId);
            break;
          case "error":
            onError?.(event.data as string);
            break;
        }
      } catch {
        // skip malformed events
      }
    }
  }
}

// --- Conversations ---
export function getConversations(token: string) {
  return fetchAPI<any[]>("/api/v1/chat/conversations", {
    headers: authHeaders(token),
  });
}

export function getConversation(id: string, token: string) {
  return fetchAPI<any>(`/api/v1/chat/conversations/${encodeURIComponent(id)}`, {
    headers: authHeaders(token),
  });
}

export function deleteConversation(id: string, token: string) {
  return fetchAPI<any>(`/api/v1/chat/conversations/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
}

// --- Movies ---
export function searchMovies(query: string, page = 1) {
  return fetchAPI<any>(
    `/api/v1/movies/search?q=${encodeURIComponent(query)}&page=${page}`
  );
}

export function getTrending(timeWindow: "day" | "week" = "week") {
  return fetchAPI<any>(`/api/v1/movies/trending?time_window=${timeWindow}`);
}

export function getMovieDetails(tmdbId: number) {
  return fetchAPI<any>(`/api/v1/movies/${tmdbId}`);
}

// --- User ---
export function getUserProfile(token: string) {
  return fetchAPI<any>("/api/v1/users/me", {
    headers: authHeaders(token),
  });
}

export function getPreferences(token: string) {
  return fetchAPI<any>("/api/v1/users/me/preferences", {
    headers: authHeaders(token),
  });
}

export function updatePreferences(prefs: any, token: string) {
  return fetchAPI<any>("/api/v1/users/me/preferences", {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify(prefs),
  });
}

export function getWatchHistory(token: string, page = 1) {
  return fetchAPI<any>(`/api/v1/users/me/history?page=${page}`, {
    headers: authHeaders(token),
  });
}

export function addToWatchHistory(
  movie: { tmdbMovieId: number; title: string; posterPath?: string; rating?: number; feedback?: string },
  token: string
) {
  return fetchAPI<any>("/api/v1/users/me/history", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(movie),
  });
}

export function submitRecommendationFeedback(
  recommendationId: string,
  accepted: boolean,
  token: string,
  rating?: number
) {
  return fetchAPI<any>(
    `/api/v1/users/recommendations/${encodeURIComponent(recommendationId)}/feedback`,
    {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify({ accepted, rating }),
    }
  );
}
