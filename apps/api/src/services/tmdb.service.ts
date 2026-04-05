import axios, { AxiosInstance } from "axios";
import Bottleneck from "bottleneck";
import NodeCache from "node-cache";
import { prisma } from "../utils/prisma";
import { logger } from "../utils/logger";
import {
  TMDB_API_BASE,
  CACHE_TTL,
  TMDB_RATE_LIMIT,
  GENRES,
} from "@cinesage/shared";
import type {
  Movie,
  MovieDetails,
  Genre,
  DiscoverFilters,
  PaginatedResponse,
} from "@cinesage/shared";

const cache = new NodeCache({ stdTTL: CACHE_TTL.movieDetails, checkperiod: 120 });

const limiter = new Bottleneck({
  maxConcurrent: TMDB_RATE_LIMIT.maxConcurrent,
  minTime: TMDB_RATE_LIMIT.minTime,
});

class TMDbService {
  private client: AxiosInstance;
  private isDemo: boolean;

  constructor() {
    const token = process.env.TMDB_ACCESS_TOKEN;
    this.isDemo = !token || token === "demo";

    if (this.isDemo) {
      logger.warn("TMDB_ACCESS_TOKEN not set or is 'demo' — using demo movie data");
    }

    this.client = axios.create({
      baseURL: TMDB_API_BASE,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      timeout: 10_000,
    });
  }

  // --- Demo movie data ---
  private getDemoMovies(): Movie[] {
    return [
      { id: 27205, tmdbId: 27205, title: "Inception", overview: "A thief who steals corporate secrets through dream-sharing technology is given the inverse task of planting an idea into the mind of a C.E.O.", posterPath: "/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg", backdropPath: "/s3TBrRGB1iav7gFOCNx3H31MoES.jpg", releaseDate: "2010-07-16", voteAverage: 8.4, voteCount: 35000, genres: [{ id: 28, name: "Action" }, { id: 878, name: "Science Fiction" }, { id: 12, name: "Adventure" }], runtime: 148, tagline: "Your mind is the scene of the crime" },
      { id: 550, tmdbId: 550, title: "Fight Club", overview: "An insomniac office worker and a devil-may-care soap maker form an underground fight club that evolves into much more.", posterPath: "/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg", backdropPath: "/hZkgoQYus5dXo3H8T7CYV25UmID.jpg", releaseDate: "1999-10-15", voteAverage: 8.4, voteCount: 28000, genres: [{ id: 18, name: "Drama" }], runtime: 139, tagline: "Mischief. Mayhem. Soap." },
      { id: 680, tmdbId: 680, title: "Pulp Fiction", overview: "The lives of two mob hitmen, a boxer, a gangster and his wife intertwine in four tales of violence and redemption.", posterPath: "/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg", backdropPath: "/suaEOtk1N1sgg2MTM7oZd2cfVp3.jpg", releaseDate: "1994-09-10", voteAverage: 8.5, voteCount: 27000, genres: [{ id: 53, name: "Thriller" }, { id: 80, name: "Crime" }], runtime: 154, tagline: "You won't know the facts until you've seen the fiction." },
      { id: 155, tmdbId: 155, title: "The Dark Knight", overview: "When the menace known as the Joker wreaks havoc on Gotham, Batman must accept one of the greatest psychological and physical tests of his ability to fight injustice.", posterPath: "/qJ2tW6WMUDux911Z3R9z9OGIEuh.jpg", backdropPath: "/hkBaDkMWbLaf8B1lsWsKX7Ew3Xq.jpg", releaseDate: "2008-07-18", voteAverage: 8.5, voteCount: 32000, genres: [{ id: 18, name: "Drama" }, { id: 28, name: "Action" }, { id: 80, name: "Crime" }, { id: 53, name: "Thriller" }], runtime: 152, tagline: "Why So Serious?" },
      { id: 278, tmdbId: 278, title: "The Shawshank Redemption", overview: "Imprisoned in the 1940s for the double murder of his wife and her lover, Andy Dufresne begins to secretly amass the wealth required to purchase his freedom.", posterPath: "/9cjIGRQL0HISIOhRaqN4JnK1S61.jpg", backdropPath: "/kXfqcdQKsToO0OUXHcrrNCHDBzO.jpg", releaseDate: "1994-09-23", voteAverage: 8.7, voteCount: 26000, genres: [{ id: 18, name: "Drama" }, { id: 80, name: "Crime" }], runtime: 142, tagline: "Fear can hold you prisoner. Hope can set you free." },
      { id: 13, tmdbId: 13, title: "Forrest Gump", overview: "A man with a low IQ has accomplished great things in his life and been present during significant historic events — in each case, far exceeding what anyone imagined he could do.", posterPath: "/arw2vcBveWOVZr6pxd9XTd1TdQa.jpg", backdropPath: "/3h1JZGDhZ8nzxdgvkxha0qBqi05.jpg", releaseDate: "1994-06-23", voteAverage: 8.5, voteCount: 27000, genres: [{ id: 35, name: "Comedy" }, { id: 18, name: "Drama" }, { id: 10749, name: "Romance" }], runtime: 142, tagline: "Life is like a box of chocolates." },
      { id: 238, tmdbId: 238, title: "The Godfather", overview: "The aging patriarch of an organized crime dynasty transfers control to his son, who expands and tightens his grip on the family empire.", posterPath: "/3bhkrj58Vtu7enYsRolD1fZdja1.jpg", backdropPath: "/tmU7GeKVybMWFButWEGl2M4GeiP.jpg", releaseDate: "1972-03-14", voteAverage: 8.7, voteCount: 20000, genres: [{ id: 18, name: "Drama" }, { id: 80, name: "Crime" }], runtime: 175, tagline: "An offer you can't refuse." },
      { id: 424, tmdbId: 424, title: "Schindler's List", overview: "The true story of how businessman Oskar Schindler saved over a thousand Jewish lives during the Holocaust.", posterPath: "/sF1U4EUQS8YHUYjNl3pMGNIQyr0.jpg", backdropPath: "/loRmRzQXZC0lJ3cVXERFDmNeVEM.jpg", releaseDate: "1993-12-15", voteAverage: 8.6, voteCount: 15000, genres: [{ id: 18, name: "Drama" }, { id: 36, name: "History" }, { id: 10752, name: "War" }], runtime: 195, tagline: "Whoever saves one life, saves the world entire." },
      { id: 157336, tmdbId: 157336, title: "Interstellar", overview: "A team of explorers travel through a wormhole in space in an attempt to ensure humanity's survival.", posterPath: "/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg", backdropPath: "/xJHokMbljvjADYdit5fK5VQsXEG.jpg", releaseDate: "2014-11-07", voteAverage: 8.4, voteCount: 34000, genres: [{ id: 12, name: "Adventure" }, { id: 18, name: "Drama" }, { id: 878, name: "Science Fiction" }], runtime: 169, tagline: "Mankind was born on Earth. It was never meant to die here." },
      { id: 497, tmdbId: 497, title: "The Green Mile", overview: "A death row guard discovers that one of his inmates has a mysterious gift that makes him question everything.", posterPath: "/8VG8fDNiy50H4FedGwdSVUPoaJe.jpg", backdropPath: "/l6hQWH9eDksNJNiXWYRkWqikOdu.jpg", releaseDate: "1999-12-10", voteAverage: 8.5, voteCount: 17000, genres: [{ id: 14, name: "Fantasy" }, { id: 18, name: "Drama" }, { id: 80, name: "Crime" }], runtime: 189, tagline: "Miracles do happen." },
    ];
  }

  // --- Genre list ---
  async getGenres(): Promise<Genre[]> {
    const cacheKey = "genres";
    const cached = cache.get<Genre[]>(cacheKey);
    if (cached) return cached;

    if (this.isDemo) {
      const genres: Genre[] = Object.entries(GENRES).map(([id, name]) => ({ id: Number(id), name: name as string }));
      cache.set(cacheKey, genres, CACHE_TTL.genres);
      return genres;
    }

    const { data } = await this.throttledGet("/genre/movie/list");
    const genres: Genre[] = data.genres;
    cache.set(cacheKey, genres, CACHE_TTL.genres);
    return genres;
  }

  // --- Search movies ---
  async searchMovies(query: string, page = 1): Promise<PaginatedResponse<Movie>> {
    const cacheKey = `search:${query}:${page}`;
    const cached = cache.get<PaginatedResponse<Movie>>(cacheKey);
    if (cached) return cached;

    if (this.isDemo) {
      const q = query.toLowerCase();
      const filtered = this.getDemoMovies().filter(
        (m) => m.title.toLowerCase().includes(q) || m.overview.toLowerCase().includes(q)
      );
      return { items: filtered, page: 1, totalPages: 1, totalResults: filtered.length };
    }

    const { data } = await this.throttledGet("/search/movie", {
      query,
      page,
      include_adult: false,
    });

    const result = this.mapPaginatedResponse(data);
    cache.set(cacheKey, result, CACHE_TTL.search);
    return result;
  }

  // --- Discover movies with filters ---
  async discoverMovies(filters: DiscoverFilters): Promise<PaginatedResponse<Movie>> {
    if (this.isDemo) {
      let movies = this.getDemoMovies();
      if (filters.genres?.length) {
        movies = movies.filter((m) =>
          m.genres.some((g) => filters.genres!.includes(g.id))
        );
      }
      if (filters.ratingMin) {
        movies = movies.filter((m) => m.voteAverage >= filters.ratingMin!);
      }
      if (!movies.length) movies = this.getDemoMovies().slice(0, 5);
      return { items: movies, page: 1, totalPages: 1, totalResults: movies.length };
    }

    const params: Record<string, unknown> = {
      page: filters.page || 1,
      sort_by: filters.sortBy || "popularity.desc",
      include_adult: false,
      "vote_count.gte": 50,
    };

    if (filters.genres?.length) params.with_genres = filters.genres.join(",");
    if (filters.yearFrom) params["primary_release_date.gte"] = `${filters.yearFrom}-01-01`;
    if (filters.yearTo) params["primary_release_date.lte"] = `${filters.yearTo}-12-31`;
    if (filters.ratingMin) params["vote_average.gte"] = filters.ratingMin;
    if (filters.ratingMax) params["vote_average.lte"] = filters.ratingMax;
    if (filters.withKeywords) params.with_keywords = filters.withKeywords;
    if (filters.withCast) params.with_cast = filters.withCast;
    if (filters.language) params.with_original_language = filters.language;

    const cacheKey = `discover:${JSON.stringify(params)}`;
    const cached = cache.get<PaginatedResponse<Movie>>(cacheKey);
    if (cached) return cached;

    const { data } = await this.throttledGet("/discover/movie", params);
    const result = this.mapPaginatedResponse(data);
    cache.set(cacheKey, result, CACHE_TTL.search);
    return result;
  }

  // --- Movie details (with append_to_response) ---
  async getMovieDetails(tmdbId: number): Promise<MovieDetails> {
    const cacheKey = `movie:${tmdbId}`;
    const cached = cache.get<MovieDetails>(cacheKey);
    if (cached) return cached;

    // Check DB cache
    const dbCached = await prisma.movieCache.findUnique({ where: { tmdbId } });
    if (dbCached && this.isCacheFresh(dbCached.cachedAt, CACHE_TTL.movieDetails)) {
      const details = dbCached.metadata as unknown as MovieDetails;
      if (details?.credits) {
        cache.set(cacheKey, details);
        return details;
      }
    }

    if (this.isDemo) {
      const movie = this.getDemoMovies().find((m) => m.tmdbId === tmdbId);
      if (!movie) throw new Error("Movie not found");
      const details: MovieDetails = {
        ...movie,
        credits: { cast: [], crew: [] },
        keywords: [],
        videos: [],
        watchProviders: {},
        similar: this.getDemoMovies().filter((m) => m.tmdbId !== tmdbId).slice(0, 5),
        recommendations: this.getDemoMovies().filter((m) => m.tmdbId !== tmdbId).slice(0, 5),
      };
      cache.set(cacheKey, details);
      return details;
    }

    const { data } = await this.throttledGet(`/movie/${tmdbId}`, {
      append_to_response: "credits,keywords,videos,watch/providers,similar,recommendations",
    });

    const details = this.mapMovieDetails(data);
    cache.set(cacheKey, details);

    // Persist to DB cache
    await prisma.movieCache.upsert({
      where: { tmdbId },
      create: {
        tmdbId,
        title: details.title,
        overview: details.overview,
        genres: details.genres as any,
        keywords: details.keywords as any,
        releaseDate: details.releaseDate,
        voteAverage: details.voteAverage,
        voteCount: details.voteCount,
        runtime: details.runtime,
        posterPath: details.posterPath,
        backdropPath: details.backdropPath,
        metadata: details as any,
      },
      update: {
        title: details.title,
        overview: details.overview,
        genres: details.genres as any,
        keywords: details.keywords as any,
        voteAverage: details.voteAverage,
        voteCount: details.voteCount,
        posterPath: details.posterPath,
        backdropPath: details.backdropPath,
        metadata: details as any,
        cachedAt: new Date(),
      },
    });

    return details;
  }

  // --- Trending movies ---
  async getTrending(timeWindow: "day" | "week" = "week"): Promise<PaginatedResponse<Movie>> {
    const cacheKey = `trending:${timeWindow}`;
    const cached = cache.get<PaginatedResponse<Movie>>(cacheKey);
    if (cached) return cached;

    if (this.isDemo) {
      const movies = this.getDemoMovies();
      return { items: movies, page: 1, totalPages: 1, totalResults: movies.length };
    }

    const { data } = await this.throttledGet(`/trending/movie/${timeWindow}`);
    const result = this.mapPaginatedResponse(data);
    cache.set(cacheKey, result, CACHE_TTL.trending);
    return result;
  }

  // --- Similar movies ---
  async getSimilar(tmdbId: number, page = 1): Promise<PaginatedResponse<Movie>> {
    const cacheKey = `similar:${tmdbId}:${page}`;
    const cached = cache.get<PaginatedResponse<Movie>>(cacheKey);
    if (cached) return cached;

    if (this.isDemo) {
      const movies = this.getDemoMovies().filter((m) => m.tmdbId !== tmdbId).slice(0, 5);
      return { items: movies, page: 1, totalPages: 1, totalResults: movies.length };
    }

    const { data } = await this.throttledGet(`/movie/${tmdbId}/similar`, { page });
    const result = this.mapPaginatedResponse(data);
    cache.set(cacheKey, result, CACHE_TTL.search);
    return result;
  }

  // --- Throttled GET ---
  private throttledGet(url: string, params?: Record<string, unknown>) {
    return limiter.schedule(() => this.client.get(url, { params }));
  }

  // --- Mappers ---
  private mapPaginatedResponse(data: any): PaginatedResponse<Movie> {
    return {
      items: data.results.map(this.mapMovie),
      page: data.page,
      totalPages: data.total_pages,
      totalResults: data.total_results,
    };
  }

  private mapMovie(m: any): Movie {
    return {
      id: m.id,
      tmdbId: m.id,
      title: m.title,
      overview: m.overview || "",
      posterPath: m.poster_path,
      backdropPath: m.backdrop_path,
      releaseDate: m.release_date || "",
      voteAverage: m.vote_average || 0,
      voteCount: m.vote_count || 0,
      genres: (m.genres || []).map((g: any) => ({ id: g.id, name: g.name })),
      runtime: m.runtime || null,
      tagline: m.tagline || null,
    };
  }

  private mapMovieDetails(data: any): MovieDetails {
    const base = this.mapMovie(data);
    return {
      ...base,
      credits: {
        cast: (data.credits?.cast || []).slice(0, 20).map((c: any) => ({
          id: c.id,
          name: c.name,
          character: c.character,
          profilePath: c.profile_path,
          order: c.order,
        })),
        crew: (data.credits?.crew || [])
          .filter((c: any) => ["Director", "Producer", "Screenplay", "Writer"].includes(c.job))
          .map((c: any) => ({
            id: c.id,
            name: c.name,
            job: c.job,
            department: c.department,
            profilePath: c.profile_path,
          })),
      },
      keywords: (data.keywords?.keywords || []).map((k: any) => ({
        id: k.id,
        name: k.name,
      })),
      videos: (data.videos?.results || [])
        .filter((v: any) => v.site === "YouTube")
        .slice(0, 5)
        .map((v: any) => ({
          id: v.id,
          key: v.key,
          name: v.name,
          site: v.site,
          type: v.type,
        })),
      watchProviders: data["watch/providers"]?.results || {},
      similar: (data.similar?.results || []).slice(0, 10).map(this.mapMovie),
      recommendations: (data.recommendations?.results || []).slice(0, 10).map(this.mapMovie),
    };
  }

  private isCacheFresh(cachedAt: Date, ttlSeconds: number): boolean {
    return Date.now() - cachedAt.getTime() < ttlSeconds * 1000;
  }
}

export const tmdbService = new TMDbService();
