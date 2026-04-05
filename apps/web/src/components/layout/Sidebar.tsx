"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  MessageSquarePlus,
  MessagesSquare,
  Clapperboard,
  User,
  Settings,
  Sun,
  Moon,
  Menu,
  X,
  Trash2,
} from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { getConversations, deleteConversation } from "@/lib/api";
import clsx from "clsx";

interface ConversationItem {
  id: string;
  title: string;
  provider: string;
  updatedAt: string;
  messageCount: number;
}

export function Sidebar() {
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (session?.user) {
      loadConversations();
    }
  }, [session]);

  async function loadConversations() {
    try {
      const token = (session as any)?.apiToken;
      if (!token) return;
      const data = await getConversations(token);
      setConversations(data);
    } catch {
      // ignore — user may not have conversations yet
    }
  }

  async function handleDelete(id: string, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      const token = (session as any)?.apiToken;
      if (!token) return;
      await deleteConversation(id, token);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (pathname === `/chat/${id}`) {
        router.push("/");
      }
    } catch {
      // ignore
    }
  }

  const sidebarContent = (
    <>
      {/* Logo */}
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center shadow-lg shadow-brand-500/20">
          <Clapperboard className="w-5 h-5 text-white" />
        </div>
        <h1 className="text-lg font-bold tracking-tight">
          <span className="text-[var(--foreground)]">Cine</span>
          <span className="text-brand-500">Sage</span>
        </h1>
      </div>

      {/* New Chat */}
      <div className="px-3 pb-3">
        <Link
          href="/"
          className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-brand-500/10 hover:bg-brand-500/20 text-brand-500 transition-all duration-200 w-full border border-brand-500/20 hover:border-brand-500/40"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span className="text-sm font-medium">New Chat</span>
        </Link>
      </div>

      {/* Conversations */}
      <div className="flex-1 overflow-y-auto px-3 space-y-0.5">
        <p className="text-[10px] font-semibold text-[var(--muted)] uppercase tracking-[0.15em] px-3 py-2">
          Recent
        </p>
        {conversations.length === 0 ? (
          <p className="text-xs text-[var(--muted)] px-3 py-2">
            No conversations yet
          </p>
        ) : (
          conversations.map((conv) => (
            <Link
              key={conv.id}
              href={`/chat/${conv.id}`}
              className={clsx(
                "group flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all duration-200",
                pathname === `/chat/${conv.id}`
                  ? "bg-brand-500/10 text-brand-500"
                  : "hover:bg-[var(--surface-hover)] text-[var(--muted)] hover:text-[var(--foreground)]"
              )}
            >
              <MessagesSquare className="w-3.5 h-3.5 shrink-0 opacity-60" />
              <span className="truncate flex-1 text-[13px]">{conv.title}</span>
              <button
                onClick={(e) => handleDelete(conv.id, e)}
                className="opacity-0 group-hover:opacity-100 p-1 hover:text-red-500 transition-all"
                aria-label="Delete conversation"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </Link>
          ))
        )}
      </div>

      {/* Bottom nav */}
      <div className="border-t border-[var(--border)] p-3 space-y-0.5">
        <Link
          href="/profile"
          className={clsx(
            "flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-all duration-200",
            pathname === "/profile"
              ? "bg-brand-500/10 text-brand-500"
              : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-hover)]"
          )}
        >
          <User className="w-4 h-4" />
          <span>Profile</span>
        </Link>
        <Link
          href="/settings"
          className={clsx(
            "flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-all duration-200",
            pathname === "/settings"
              ? "bg-brand-500/10 text-brand-500"
              : "text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-hover)]"
          )}
        >
          <Settings className="w-4 h-4" />
          <span>Settings</span>
        </Link>
        <button
          onClick={toggleTheme}
          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[var(--muted)] hover:text-[var(--foreground)] hover:bg-[var(--surface-hover)] transition-all duration-200 w-full text-left"
        >
          {theme === "dark" ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
          <span>{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile toggle */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="lg:hidden fixed top-4 left-4 z-50 p-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-lg"
        aria-label="Toggle sidebar"
      >
        {isOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={clsx(
          "w-72 bg-[var(--surface)] border-r border-[var(--border)] flex flex-col h-full transition-transform z-40",
          "lg:translate-x-0 lg:relative lg:z-auto",
          isOpen ? "translate-x-0 fixed" : "-translate-x-full fixed lg:relative"
        )}
      >
        {sidebarContent}
      </aside>
    </>
  );
}
