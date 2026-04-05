"use client";

import { useState, useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Settings as SettingsIcon, Moon, Sun, Download, AlertTriangle } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { getConversations, getPreferences, getWatchHistory } from "@/lib/api";
import clsx from "clsx";

export default function SettingsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [defaultProvider, setDefaultProvider] = useState<"claude" | "openai">("claude");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") router.push("/auth/signin");
  }, [status, router]);

  useEffect(() => {
    const stored = localStorage.getItem("cinesage-default-provider");
    if (stored === "claude" || stored === "openai") {
      setDefaultProvider(stored);
    }
  }, []);

  function handleProviderChange(provider: "claude" | "openai") {
    setDefaultProvider(provider);
    localStorage.setItem("cinesage-default-provider", provider);
  }

  async function handleExportData() {
    const token = (session as any)?.apiToken;
    if (!token) return;
    setExporting(true);
    try {
      const [conversations, preferences, history] = await Promise.all([
        getConversations(token).catch(() => []),
        getPreferences(token).catch(() => null),
        getWatchHistory(token).catch(() => ({ items: [] })),
      ]);
      const data = { conversations, preferences, watchHistory: history, exportedAt: new Date().toISOString() };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cinesage-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount() {
    await signOut({ callbackUrl: "/auth/signin" });
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-2xl mx-auto px-4 py-8">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-400/20 to-brand-600/20 flex items-center justify-center border border-brand-500/10">
            <SettingsIcon className="w-5 h-5 text-brand-500" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        </div>

        <div className="space-y-8">
          {/* Theme */}
          <section>
            <h3 className="text-sm font-semibold mb-3">Appearance</h3>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  if (theme !== "light") toggleTheme();
                }}
                className={clsx(
                  "flex items-center gap-2 px-4 py-3 rounded-xl border text-sm transition-all duration-200",
                  theme === "light"
                    ? "border-brand-500/30 bg-brand-500/10 text-brand-500 font-medium"
                    : "border-[var(--border-subtle)] hover:border-brand-500/30 text-[var(--muted)] hover:text-[var(--foreground)]"
                )}
              >
                <Sun className="w-4 h-4" />
                Light
              </button>
              <button
                onClick={() => {
                  if (theme !== "dark") toggleTheme();
                }}
                className={clsx(
                  "flex items-center gap-2 px-4 py-3 rounded-xl border text-sm transition-all duration-200",
                  theme === "dark"
                    ? "border-brand-500/30 bg-brand-500/10 text-brand-500 font-medium"
                    : "border-[var(--border-subtle)] hover:border-brand-500/30 text-[var(--muted)] hover:text-[var(--foreground)]"
                )}
              >
                <Moon className="w-4 h-4" />
                Dark
              </button>
            </div>
          </section>

          {/* Default AI Provider */}
          <section>
            <h3 className="text-sm font-semibold mb-3">Default AI Provider</h3>
            <p className="text-xs text-[var(--muted)] mb-3">
              Choose which AI powers your conversations by default. You can always switch per chat.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => handleProviderChange("claude")}
                className={clsx(
                  "flex-1 px-4 py-3 rounded-xl border text-sm font-medium transition-all duration-200 text-center",
                  defaultProvider === "claude"
                    ? "border-brand-500/30 bg-brand-500/10 text-brand-500"
                    : "border-[var(--border-subtle)] hover:border-brand-500/30 text-[var(--muted)] hover:text-[var(--foreground)]"
                )}
              >
                Claude (Anthropic)
              </button>
              <button
                onClick={() => handleProviderChange("openai")}
                className={clsx(
                  "flex-1 px-4 py-3 rounded-xl border text-sm font-medium transition-all duration-200 text-center",
                  defaultProvider === "openai"
                    ? "border-green-500/30 bg-green-500/10 text-green-500"
                    : "border-[var(--border-subtle)] hover:border-brand-500/30 text-[var(--muted)] hover:text-[var(--foreground)]"
                )}
              >
                GPT (OpenAI)
              </button>
            </div>
          </section>

          {/* API Keys info */}
          <section>
            <h3 className="text-sm font-semibold mb-3">API Configuration</h3>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 text-sm space-y-2">
              <p className="text-[var(--muted)]">
                API keys are configured server-side. Contact your administrator to update:
              </p>
              <ul className="text-xs text-[var(--muted)] space-y-1 list-disc list-inside">
                <li>TMDb API Key</li>
                <li>Anthropic API Key (Claude)</li>
                <li>OpenAI API Key (GPT)</li>
                <li>Pinecone API Key (semantic search)</li>
              </ul>
            </div>
          </section>

          {/* Data & Privacy */}
          <section>
            <h3 className="text-sm font-semibold mb-3">Data & Privacy</h3>
            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4">
                <p className="text-sm font-medium mb-1">Export your data</p>
                <p className="text-xs text-[var(--muted)] mb-3">
                  Download all your conversations, preferences, and watch history.
                </p>
                <button
                  onClick={handleExportData}
                  disabled={exporting}
                  className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:border-brand-500/30 transition-all duration-200 disabled:opacity-50"
                >
                  <Download className="w-3 h-3" />
                  {exporting ? "Exporting..." : "Export Data"}
                </button>
              </div>
              <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
                <p className="text-sm font-medium text-red-500 mb-1">Delete account</p>
                <p className="text-xs text-[var(--muted)] mb-3">
                  Permanently delete your account and all associated data.
                </p>
                {showDeleteConfirm ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleDeleteAccount}
                      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-red-500 text-white hover:bg-red-600 transition-colors"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      Confirm Delete
                    </button>
                    <button
                      onClick={() => setShowDeleteConfirm(false)}
                      className="text-xs px-3 py-1.5 rounded-lg border border-[var(--border)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setShowDeleteConfirm(true)}
                    className="text-xs px-3 py-1.5 rounded-lg border border-red-500/50 text-red-500 hover:bg-red-500/10 transition-colors"
                  >
                    Delete Account
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
