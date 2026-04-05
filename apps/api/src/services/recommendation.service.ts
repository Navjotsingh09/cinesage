import { tmdbService } from "./tmdb.service";
import { pineconeService } from "./pinecone.service";
import { prisma } from "../utils/prisma";
import { logger } from "../utils/logger";
import { GENRE_IDS } from "@cinesage/shared";
import type { ParsedIntent, MovieRecommendation, Movie, DiscoverFilters } from "@cinesage/shared";

class RecommendationService {
  /**
   * Main entry point: given a parsed intent from the AI, find matching movies
   * using multiple strategies and return deduplicated, ranked results.
   */
  async getRecommendations(
    intent: ParsedIntent,
    userId?: string
  ): Promise<MovieRecommendation[]> {
    const watchedIds = userId ? await this.getWatchedMovieIds(userId) : new Set<number>();

    // Run strategies in parallel
    const [discoverResults, semanticResults, similarResults] = await Promise.allSettled([
      this.discoverByFilters(intent),
      this.semanticSearch(intent),
      this.findSimilarMovies(intent),
    ]);

    // Collect all movie IDs with scores
    const movieScores = new Map<number, { score: number; sources: string[] }>();

    const addResults = (movies: { tmdbId: number; score: number }[], source: string) => {
      for (const m of movies) {
        if (watchedIds.has(m.tmdbId)) continue;
        const existing = movieScores.get(m.tmdbId);
        if (existing) {
          existing.score += m.score;
          existing.sources.push(source);
        } else {
          movieScores.set(m.tmdbId, { score: m.score, sources: [source] });
        }
      }
    };

    if (discoverResults.status === "fulfilled") {
      addResults(
        discoverResults.value.map((m, i) => ({
          tmdbId: m.tmdbId,
          score: 10 - i * 0.5, // Position-based scoring
        })),
        "discover"
      );
    }

    if (semanticResults.status === "fulfilled") {
      addResults(
        semanticResults.value.map((m) => ({
          tmdbId: m.tmdbId,
          score: m.score * 10,
        })),
        "semantic"
      );
    }

    if (similarResults.status === "fulfilled") {
      addResults(
        similarResults.value.map((m, i) => ({
          tmdbId: m.tmdbId,
          score: 8 - i * 0.5,
        })),
        "similar"
      );
    }

    // Sort by combined score, take top 8
    const topMovieIds = [...movieScores.entries()]
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, 8)
      .map(([id]) => id);

    // Fetch full details for top picks
    const recommendations: MovieRecommendation[] = [];

    for (const tmdbId of topMovieIds) {
      try {
        const details = await tmdbService.getMovieDetails(tmdbId);
        recommendations.push({
          id: `rec-${tmdbId}-${Date.now()}`,
          tmdbMovieId: tmdbId,
          title: details.title,
          posterPath: details.posterPath,
          voteAverage: details.voteAverage,
          releaseDate: details.releaseDate,
          genres: details.genres,
          overview: details.overview,
          reason: this.generateReason(details, intent, movieScores.get(tmdbId)!.sources),
        });
      } catch (err) {
        logger.warn({ tmdbId, err }, "Failed to fetch movie details for recommendation");
      }
    }

    return recommendations;
  }

  // --- Strategy 1: TMDb Discover API with filters ---
  private async discoverByFilters(intent: ParsedIntent): Promise<Movie[]> {
    const filters: DiscoverFilters = {
      sortBy: "vote_average.desc",
      ratingMin: intent.ratingMin || 6.0,
      page: 1,
    };

    // Map genre names to IDs
    if (intent.genres.length) {
      filters.genres = intent.genres
        .map((g) => GENRE_IDS[g.toLowerCase()])
        .filter(Boolean);
    }

    // Map era to year range
    if (intent.era) {
      const eraMatch = intent.era.match(/(\d{4})/);
      if (eraMatch) {
        const decade = parseInt(eraMatch[1]);
        filters.yearFrom = decade;
        filters.yearTo = decade + 9;
      } else if (intent.era.toLowerCase() === "classic") {
        filters.yearTo = 1975;
      } else if (intent.era.toLowerCase() === "modern") {
        filters.yearFrom = 2010;
      }
    }

    if (intent.language) {
      filters.language = intent.language;
    }

    const result = await tmdbService.discoverMovies(filters);
    return result.items.slice(0, 10);
  }

  // --- Strategy 2: Pinecone semantic search ---
  private async semanticSearch(
    intent: ParsedIntent
  ): Promise<{ tmdbId: number; score: number }[]> {
    // Build a natural language query from intent
    const queryParts: string[] = [];
    if (intent.freeText) queryParts.push(intent.freeText);
    if (intent.mood.length) queryParts.push(`Mood: ${intent.mood.join(", ")}`);
    if (intent.themes.length) queryParts.push(`Themes: ${intent.themes.join(", ")}`);
    if (intent.genres.length) queryParts.push(`Genres: ${intent.genres.join(", ")}`);

    const query = queryParts.join(". ");
    if (!query) return [];

    const results = await pineconeService.querySimilar(query, 10);
    return results.map((r) => ({ tmdbId: r.tmdbId, score: r.score }));
  }

  // --- Strategy 3: TMDb Similar/Recommendations for "something like X" ---
  private async findSimilarMovies(intent: ParsedIntent): Promise<Movie[]> {
    if (!intent.similarTo.length) return [];

    const allSimilar: Movie[] = [];

    for (const movieTitle of intent.similarTo.slice(0, 3)) {
      // Search for the movie to get its ID
      const searchResult = await tmdbService.searchMovies(movieTitle, 1);
      if (!searchResult.items.length) continue;

      const movieId = searchResult.items[0].tmdbId;
      const similar = await tmdbService.getSimilar(movieId);
      allSimilar.push(...similar.items.slice(0, 5));
    }

    return allSimilar;
  }

  // --- Get user's watched movie IDs ---
  private async getWatchedMovieIds(userId: string): Promise<Set<number>> {
    const history = await prisma.watchHistory.findMany({
      where: { userId },
      select: { tmdbMovieId: true },
    });
    return new Set(history.map((h) => h.tmdbMovieId));
  }

  // --- Generate human-readable reason ---
  private generateReason(
    movie: any,
    intent: ParsedIntent,
    sources: string[]
  ): string {
    const parts: string[] = [];

    // Match genres
    const matchedGenres = movie.genres
      ?.filter((g: any) =>
        intent.genres.some((ig) => ig.toLowerCase() === g.name.toLowerCase())
      )
      .map((g: any) => g.name);

    if (matchedGenres?.length) {
      parts.push(`Matches your ${matchedGenres.join("/")} preference`);
    }

    if (intent.mood.length) {
      parts.push(`Fits the ${intent.mood.slice(0, 2).join(", ")} mood you're looking for`);
    }

    if (sources.includes("semantic")) {
      parts.push("Thematically similar to what you described");
    }

    if (sources.includes("similar")) {
      parts.push(`Similar to ${intent.similarTo.join(", ")}`);
    }

    if (movie.voteAverage >= 7.5) {
      parts.push(`Highly rated (${movie.voteAverage}/10)`);
    }

    return parts.join(". ") || "Recommended based on your request";
  }

  /**
   * Build a tool result string from recommendations for the AI to present.
   */
  formatForAI(recommendations: MovieRecommendation[]): string {
    if (!recommendations.length) {
      return JSON.stringify({
        status: "no_results",
        message: "No matching movies found. Ask the user to refine their request.",
      });
    }

    return JSON.stringify({
      status: "success",
      movies: recommendations.map((r) => ({
        title: r.title,
        year: r.releaseDate?.slice(0, 4),
        rating: r.voteAverage,
        genres: r.genres.map((g) => g.name),
        overview: r.overview.slice(0, 200),
        reason: r.reason,
      })),
      instruction:
        "Present these recommendations conversationally. For each movie, explain WHY it fits what the user asked for. Be enthusiastic but genuine. End by asking if they'd like different suggestions or more details about any movie.",
    });
  }
}

export const recommendationService = new RecommendationService();
