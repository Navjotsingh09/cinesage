// ============================================
// CineSage Shared Constants
// ============================================

export const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";
export const TMDB_API_BASE = "https://api.themoviedb.org/3";

// TMDb image sizes
export const POSTER_SIZES = {
  small: "w185",
  medium: "w342",
  large: "w500",
  original: "original",
} as const;

export const BACKDROP_SIZES = {
  small: "w300",
  medium: "w780",
  large: "w1280",
  original: "original",
} as const;

export const PROFILE_SIZES = {
  small: "w45",
  medium: "w185",
  large: "h632",
  original: "original",
} as const;

// TMDb genre ID mapping
export const GENRES: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
};

export const GENRE_IDS: Record<string, number> = Object.fromEntries(
  Object.entries(GENRES).map(([id, name]) => [name.toLowerCase(), Number(id)])
);

// Mood tags for enrichment
export const MOODS = [
  "uplifting",
  "dark",
  "thought-provoking",
  "feel-good",
  "intense",
  "relaxing",
  "nostalgic",
  "suspenseful",
  "heartwarming",
  "melancholic",
  "adventurous",
  "romantic",
  "mind-bending",
  "inspiring",
  "eerie",
  "humorous",
  "gritty",
  "whimsical",
  "emotional",
  "cerebral",
] as const;

export type Mood = (typeof MOODS)[number];

// AI provider models
export const AI_MODELS = {
  claude: "claude-sonnet-4-20250514",
  openai: "gpt-4o",
} as const;

// Rate limits
export const TMDB_RATE_LIMIT = {
  maxConcurrent: 4,
  minTime: 250, // 4 req/sec = 250ms between requests
} as const;

// Cache TTLs (in seconds)
export const CACHE_TTL = {
  movieDetails: 86400, // 24 hours
  genres: 604800, // 7 days
  trending: 3600, // 1 hour
  search: 1800, // 30 minutes
  watchProviders: 86400, // 24 hours
} as const;

// Pagination defaults
export const PAGINATION = {
  defaultPage: 1,
  defaultPageSize: 20,
  maxPageSize: 100,
} as const;

// Helper to build TMDb image URL
export function tmdbImageUrl(
  path: string | null,
  size: string = POSTER_SIZES.medium
): string | null {
  if (!path) return null;
  return `${TMDB_IMAGE_BASE}/${size}${path}`;
}
