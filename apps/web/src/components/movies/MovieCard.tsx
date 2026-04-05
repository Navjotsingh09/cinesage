"use client";

import { useState } from "react";
import Image from "next/image";
import {
  Star,
  Play,
  Plus,
  Check,
  ThumbsDown,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Film,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { addToWatchHistory } from "@/lib/api";
import { tmdbImageUrl, POSTER_SIZES } from "@cinesage/shared";
import type { MovieRecommendation } from "@cinesage/shared";
import clsx from "clsx";

interface MovieCardProps {
  recommendation: MovieRecommendation;
}

export function MovieCard({ recommendation: rec }: MovieCardProps) {
  const { data: session } = useSession();
  const [expanded, setExpanded] = useState(false);
  const [added, setAdded] = useState(false);
  const [rejected, setRejected] = useState(false);

  const posterUrl = tmdbImageUrl(rec.posterPath, POSTER_SIZES.medium);
  const year = rec.releaseDate?.slice(0, 4);

  async function handleAddToWatched() {
    const token = (session as any)?.apiToken;
    if (!token) return;

    try {
      await addToWatchHistory(
        {
          tmdbMovieId: rec.tmdbMovieId,
          title: rec.title,
          posterPath: rec.posterPath || undefined,
        },
        token
      );
      setAdded(true);
    } catch {
      // ignore
    }
  }

  if (rejected) return null;

  return (
    <div className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] overflow-hidden animate-slide-up hover:border-brand-500/20 transition-all duration-300 hover:shadow-[var(--card-shadow-hover)]">
      <div className="flex gap-3 p-3">
        {/* Poster */}
        <div className="w-24 h-36 rounded-lg overflow-hidden bg-[var(--background)] shrink-0 relative shadow-md">
          {posterUrl ? (
            <Image
              src={posterUrl}
              alt={rec.title}
              fill
              sizes="96px"
              className="object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[var(--muted)]">
              <Film className="w-8 h-8" />
            </div>
          )}
          {/* Rating badge overlay */}
          <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5 bg-black/70 backdrop-blur-sm rounded-md px-1.5 py-0.5">
            <Star className="w-2.5 h-2.5 text-brand-400 fill-brand-400" />
            <span className="text-[10px] font-bold text-white">{rec.voteAverage?.toFixed(1) ?? "–"}</span>
          </div>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0 flex flex-col">
          <h3 className="font-semibold text-sm leading-snug">{rec.title}</h3>
          <div className="flex items-center gap-2 mt-1">
            {year && <span className="text-xs text-[var(--muted)]">{year}</span>}
          </div>

          {/* Genres */}
          <div className="flex flex-wrap gap-1 mt-2">
            {(rec.genres ?? []).slice(0, 3).map((g) => (
              <span
                key={g.id}
                className="text-[10px] px-2 py-0.5 rounded-full bg-brand-500/10 text-brand-500 font-medium border border-brand-500/10"
              >
                {g.name}
              </span>
            ))}
          </div>

          {/* Reason */}
          <p className="text-xs text-[var(--muted)] mt-2 line-clamp-2 leading-relaxed">
            {rec.reason}
          </p>

          {/* Actions inline */}
          <div className="flex items-center gap-1.5 mt-auto pt-2">
            <button
              onClick={handleAddToWatched}
              disabled={added}
              className={clsx(
                "flex items-center gap-1 text-[11px] px-2.5 py-1.5 rounded-lg transition-all duration-200 font-medium",
                added
                  ? "bg-green-500/15 text-green-500 border border-green-500/20"
                  : "bg-brand-500/10 text-brand-500 hover:bg-brand-500/20 border border-brand-500/15"
              )}
            >
              {added ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              {added ? "Added" : "Watched"}
            </button>

            <button
              onClick={() => setRejected(true)}
              className="flex items-center gap-1 text-[11px] px-2 py-1.5 rounded-lg text-[var(--muted)] hover:bg-red-500/10 hover:text-red-500 transition-all duration-200"
            >
              <ThumbsDown className="w-3 h-3" />
            </button>

            <button
              onClick={() => setExpanded(!expanded)}
              className="ml-auto text-[11px] text-[var(--muted)] hover:text-[var(--foreground)] flex items-center gap-0.5 transition-colors"
            >
              {expanded ? (
                <>Less <ChevronUp className="w-3 h-3" /></>
              ) : (
                <>More <ChevronDown className="w-3 h-3" /></>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="px-3 pb-3 border-t border-[var(--border-subtle)] pt-3 space-y-2 animate-fade-in">
          <p className="text-xs text-[var(--foreground)] leading-relaxed">
            {rec.overview}
          </p>
          <a
            href={`https://www.themoviedb.org/movie/${rec.tmdbMovieId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-brand-500 hover:text-brand-400 transition-colors"
          >
            View on TMDb <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </div>
  );
}
