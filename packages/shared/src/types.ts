// ============================================
// CineSage Shared Types
// ============================================

// --- AI Provider ---
export type AIProvider = "claude" | "openai";

// --- User ---
export interface UserProfile {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  createdAt: string;
}

export interface UserPreferences {
  id: string;
  userId: string;
  favoriteGenres: number[];
  dislikedGenres: number[];
  preferredMoods: string[];
  preferredLanguages: string[];
}

// --- Conversation & Messages ---
export interface Conversation {
  id: string;
  userId: string;
  title: string;
  provider: AIProvider;
  createdAt: string;
  updatedAt: string;
}

export type MessageRole = "user" | "assistant" | "system";

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  metadata: MessageMetadata | null;
  createdAt: string;
}

export interface MessageMetadata {
  recommendations?: MovieRecommendation[];
  tokensUsed?: number;
  provider?: AIProvider;
}

// --- Movie ---
export interface Movie {
  id: number;
  tmdbId: number;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string;
  voteAverage: number;
  voteCount: number;
  genres: Genre[];
  runtime: number | null;
  tagline: string | null;
}

export interface MovieDetails extends Movie {
  credits: {
    cast: CastMember[];
    crew: CrewMember[];
  };
  keywords: Keyword[];
  videos: Video[];
  watchProviders: WatchProvidersByRegion;
  similar: Movie[];
  recommendations: Movie[];
}

export interface Genre {
  id: number;
  name: string;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
  order: number;
}

export interface CrewMember {
  id: number;
  name: string;
  job: string;
  department: string;
  profilePath: string | null;
}

export interface Keyword {
  id: number;
  name: string;
}

export interface Video {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
}

export interface WatchProvider {
  providerId: number;
  providerName: string;
  logoPath: string;
}

export interface WatchProvidersByRegion {
  [region: string]: {
    link: string;
    flatrate?: WatchProvider[];
    rent?: WatchProvider[];
    buy?: WatchProvider[];
  };
}

// --- Recommendation ---
export interface MovieRecommendation {
  id: string;
  tmdbMovieId: number;
  title: string;
  posterPath: string | null;
  voteAverage: number;
  releaseDate: string;
  genres: Genre[];
  reason: string;
  overview: string;
}

export interface RecommendationFeedback {
  recommendationId: string;
  accepted: boolean;
  rating?: number;
}

// --- Watch History ---
export interface WatchHistoryEntry {
  id: string;
  userId: string;
  tmdbMovieId: number;
  title: string;
  posterPath: string | null;
  rating: number | null;
  feedback: string | null;
  watchedAt: string;
  createdAt: string;
}

// --- Chat API ---
export interface ChatRequest {
  conversationId?: string;
  message: string;
  provider: AIProvider;
}

export interface ChatStreamEvent {
  type: "text" | "recommendations" | "done" | "error";
  data: string | MovieRecommendation[] | null;
}

// --- TMDb Discover Filters ---
export interface DiscoverFilters {
  genres?: number[];
  yearFrom?: number;
  yearTo?: number;
  ratingMin?: number;
  ratingMax?: number;
  sortBy?: string;
  withKeywords?: string;
  withCast?: string;
  language?: string;
  page?: number;
}

// --- AI Intent (parsed from user message) ---
export interface ParsedIntent {
  genres: string[];
  mood: string[];
  themes: string[];
  era: string | null;
  cast: string[];
  directors: string[];
  similarTo: string[];
  language: string | null;
  ratingMin: number | null;
  keywords: string[];
  freeText: string;
}

// --- API Responses ---
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  totalPages: number;
  totalResults: number;
}
