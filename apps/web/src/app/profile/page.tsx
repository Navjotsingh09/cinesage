"use client";

import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  User,
  Star,
  Clock,
  Film,
  Save,
  CheckCircle,
} from "lucide-react";
import { getPreferences, updatePreferences, getWatchHistory } from "@/lib/api";
import { GENRES, MOODS } from "@cinesage/shared";
import clsx from "clsx";

export default function ProfilePage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [tab, setTab] = useState<"preferences" | "history">("preferences");
  const [preferences, setPreferences] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [selectedGenres, setSelectedGenres] = useState<number[]>([]);
  const [selectedMoods, setSelectedMoods] = useState<string[]>([]);

  useEffect(() => {
    if (status === "unauthenticated") router.push("/auth/signin");
  }, [status, router]);

  useEffect(() => {
    async function load() {
      const token = (session as any)?.apiToken;
      if (!token) return;

      const [prefs, hist] = await Promise.all([
        getPreferences(token).catch(() => null),
        getWatchHistory(token).catch(() => ({ items: [] })),
      ]);

      if (prefs) {
        setPreferences(prefs);
        setSelectedGenres(prefs.favoriteGenres || []);
        setSelectedMoods(prefs.preferredMoods || []);
      }
      setHistory(hist.items || []);
    }
    load();
  }, [session]);

  async function handleSavePreferences() {
    const token = (session as any)?.apiToken;
    if (!token) return;
    setSaving(true);

    await updatePreferences(
      { favoriteGenres: selectedGenres, preferredMoods: selectedMoods },
      token
    ).catch(() => {});

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  function toggleGenre(id: number) {
    setSelectedGenres((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]
    );
  }

  function toggleMood(mood: string) {
    setSelectedMoods((prev) =>
      prev.includes(mood) ? prev.filter((m) => m !== mood) : [...prev, mood]
    );
  }

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const user = session?.user;

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Profile header */}
        <div className="flex items-center gap-4 mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-400/20 to-brand-600/20 flex items-center justify-center overflow-hidden border border-brand-500/10 shadow-lg shadow-brand-500/5">
            {user?.image ? (
              <Image
                src={user.image}
                alt={user.name || "User"}
                width={64}
                height={64}
                className="rounded-2xl"
              />
            ) : (
              <User className="w-8 h-8 text-brand-500" />
            )}
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{user?.name || "User"}</h1>
            <p className="text-sm text-[var(--muted)]">{user?.email}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 border-b border-[var(--border-subtle)]">
          {(["preferences", "history"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={clsx(
                "px-4 py-2.5 text-sm font-medium border-b-2 transition-all duration-200 -mb-px",
                tab === t
                  ? "border-brand-500 text-brand-500"
                  : "border-transparent text-[var(--muted)] hover:text-[var(--foreground)]"
              )}
            >
              {t === "preferences" ? "Preferences" : "Watch History"}
            </button>
          ))}
        </div>

        {/* Preferences tab */}
        {tab === "preferences" && (
          <div className="space-y-8">
            {/* Favorite genres */}
            <div>
              <h3 className="text-sm font-semibold mb-3">Favorite Genres</h3>
              <div className="flex flex-wrap gap-2">
                {Object.entries(GENRES).map(([id, name]) => (
                  <button
                    key={id}
                    onClick={() => toggleGenre(Number(id))}
                    className={clsx(
                      "px-3 py-1.5 rounded-lg text-sm transition-all duration-200",
                      selectedGenres.includes(Number(id))
                        ? "bg-brand-500/15 text-brand-500 border border-brand-500/30 font-medium"
                        : "bg-[var(--surface)] border border-[var(--border-subtle)] hover:border-brand-500/30 text-[var(--muted)] hover:text-[var(--foreground)]"
                    )}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>

            {/* Preferred moods */}
            <div>
              <h3 className="text-sm font-semibold mb-3">Preferred Moods</h3>
              <div className="flex flex-wrap gap-2">
                {MOODS.map((mood) => (
                  <button
                    key={mood}
                    onClick={() => toggleMood(mood)}
                    className={clsx(
                      "px-3 py-1.5 rounded-lg text-sm capitalize transition-all duration-200",
                      selectedMoods.includes(mood)
                        ? "bg-brand-500/15 text-brand-500 border border-brand-500/30 font-medium"
                        : "bg-[var(--surface)] border border-[var(--border-subtle)] hover:border-brand-500/30 text-[var(--muted)] hover:text-[var(--foreground)]"
                    )}
                  >
                    {mood}
                  </button>
                ))}
              </div>
            </div>

            {/* Save */}
            <div className="flex items-center gap-3">
              <button
                onClick={handleSavePreferences}
                disabled={saving}
                className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-white text-sm font-medium transition-all duration-200 disabled:opacity-50 shadow-lg shadow-brand-500/20"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save Preferences"}
              </button>
              {saved && (
                <span className="flex items-center gap-1 text-green-500 text-sm animate-fade-in">
                  <CheckCircle className="w-4 h-4" />
                  Saved!
                </span>
              )}
            </div>
          </div>
        )}

        {/* Watch history tab */}
        {tab === "history" && (
          <div className="space-y-3">
            {history.length === 0 ? (
              <div className="text-center py-12">
                <Clock className="w-12 h-12 text-[var(--muted)] mx-auto mb-3" />
                <p className="text-[var(--muted)]">No movies watched yet</p>
              </div>
            ) : (
              history.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center gap-4 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-brand-500/20 transition-all duration-200"
                >
                  <div className="w-12 h-16 rounded-lg bg-[var(--background)] overflow-hidden relative shrink-0">
                    {entry.posterPath ? (
                      <Image
                        src={`https://image.tmdb.org/t/p/w185${entry.posterPath}`}
                        alt={entry.title}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    ) : (
                      <div className="flex items-center justify-center h-full">
                        <Film className="w-5 h-5 text-[var(--muted)]" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{entry.title}</p>
                    <div className="flex items-center gap-3 mt-1">
                      {entry.rating && (
                        <div className="flex items-center gap-1">
                          <Star className="w-3 h-3 text-brand-400 fill-brand-400" />
                          <span className="text-xs">{entry.rating}/10</span>
                        </div>
                      )}
                      <span className="text-xs text-[var(--muted)]">
                        {new Date(entry.watchedAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Sign out */}
        <div className="mt-12 pt-6 border-t border-[var(--border-subtle)]">
          <button
            onClick={() => signOut({ callbackUrl: "/auth/signin" })}
            className="text-sm text-red-500/80 hover:text-red-500 transition-colors"
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
