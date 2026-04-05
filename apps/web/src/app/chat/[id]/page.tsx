"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { useParams, useRouter } from "next/navigation";
import { ChatInterface } from "@/components/chat/ChatInterface";
import { getConversation } from "@/lib/api";

export default function ChatPage() {
  const { id } = useParams<{ id: string }>();
  const { data: session, status } = useSession();
  const router = useRouter();
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/auth/signin");
    }
  }, [status, router]);

  useEffect(() => {
    async function load() {
      const token = (session as any)?.apiToken;
      if (!token || !id) {
        if (status !== "loading") setLoading(false);
        return;
      }

      try {
        const data = await getConversation(id, token);
        const mapped = data.messages.map((m: any) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          recommendations: m.recommendations?.length
            ? m.recommendations
            : m.metadata?.recommendations || undefined,
        }));
        setMessages(mapped);
      } catch {
        // conversation may not exist
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [id, session]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-8 h-8 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return <ChatInterface conversationId={id} initialMessages={messages} />;
}
