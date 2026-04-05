import Link from "next/link";
import { Clapperboard } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-4">
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-400/20 to-brand-600/20 flex items-center justify-center mb-6 border border-brand-500/10">
        <Clapperboard className="w-8 h-8 text-brand-500" />
      </div>
      <h2 className="text-2xl font-bold mb-2 tracking-tight">Page not found</h2>
      <p className="text-[var(--muted)] text-sm mb-6 max-w-md">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Link
        href="/"
        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-white text-sm font-medium transition-all duration-200 shadow-lg shadow-brand-500/20"
      >
        Go Home
      </Link>
    </div>
  );
}
