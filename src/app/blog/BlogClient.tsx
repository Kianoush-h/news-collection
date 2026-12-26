"use client";

import React, { useSyncExternalStore, useState } from "react";
import Link from "next/link";
import { useLiveData } from "@/hooks/useLiveData";
import ShareButton from "@/components/ShareButton";
import { articlesAll as articles } from "@/lib/articles";
import Breadcrumbs from "@/components/Breadcrumbs";

// Cached snapshot — getClientTime MUST return the same value across calls
// until the store actually changes, otherwise useSyncExternalStore loops forever.
let cachedNow = typeof window !== "undefined" ? Date.now() : 0;

const subscribeClock = (cb: () => void) => {
  const id = setInterval(() => {
    cachedNow = Date.now();
    cb();
  }, 1000);
  return () => clearInterval(id);
};
const getClientTime = () => cachedNow;
const getServerTime = () => 0;

interface BlogPost {
  id: string;
  time: string;
  category: "breaking" | "analysis" | "update" | "markets" | "diplomacy";
  title: string;
  body: string;
  source?: string;
  url?: string;
}

interface NewsResponse {
  blog: BlogPost[];
}

export type BlogInitial = NewsResponse | null;

export default function BlogPage({ initial }: { initial?: BlogInitial } = {}) {
  const { data, loading, refresh, lastUpdated } = useLiveData<NewsResponse>("/api/news", 180000, initial ?? null);
  const posts = data?.blog ?? [];
  const [shown, setShown] = useState(40);

  // Tick once a second so relative timestamps and the countdown re-render
  // without calling Date.now() during render (impure).
  const now = useSyncExternalStore(subscribeClock, getClientTime, getServerTime);

  const categoryStyle = (cat: string) => {
    switch (cat) {
      case "breaking": return "bg-accent-red/15 text-accent-red";
      case "analysis": return "bg-accent-purple/15 text-accent-purple";
      case "markets": return "bg-accent-green/15 text-accent-green";
      case "diplomacy": return "bg-accent-blue/15 text-accent-blue";
      default: return "bg-accent-cyan/15 text-accent-cyan";
    }
  };

  const formatTime = (iso: string) => {
    if (now === 0) return "";
    const d = new Date(iso);
    const diff = Math.floor((now - d.getTime()) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} hr ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  const formatCountdown = () => {
    if (!lastUpdated || now === 0) return "—";
    const elapsed = Math.floor((now - lastUpdated.getTime()) / 1000);
    const remaining = Math.max(0, 180 - elapsed);
    const m = Math.floor(remaining / 60);
    const s = remaining % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  return (
    <div className="space-y-6 animate-slide-in">
      <Breadcrumbs items={[{ name: "Headlines", href: "/blog" }]} />
      {/* Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            <span className="gradient-text-red">Live Headlines</span> — Iran-US Conflict
          </h1>
          <p className="text-muted text-sm mt-1">
            Headlines from global outlets on the conflict, the Strait and the markets; links go to the publisher
          </p>
        </div>
        <ShareButton
          title="Crisis Watch Live Headlines — Iran-US Conflict"
          variant="pill"
        />
      </div>

      {/* Auto-update banner */}
      <div className="glass-card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-2 h-2 rounded-full bg-accent-red animate-pulse-live flex-shrink-0" />
          <span className="text-sm font-semibold">Auto-Updating</span>
          <span className="text-xs text-muted hidden sm:inline">Refreshes every 3 minutes</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted">Next refresh in</span>
          <span className="font-mono text-sm text-accent-amber font-bold tabular-nums">
            {formatCountdown()}
          </span>
          <button
            onClick={refresh}
            className="text-xs bg-white/[0.05] hover:bg-white/[0.1] border border-card-border rounded-lg px-3 py-1.5 text-muted hover:text-foreground transition-all"
          >
            Refresh now
          </button>
        </div>
      </div>

      {/* Featured evergreen articles */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold tracking-wide">
            Featured Explainers
          </h2>
          <span className="text-xs text-muted uppercase tracking-widest">
            Updated regularly
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {articles.map((a) => (
            <Link
              key={a.slug}
              href={`/blog/${a.slug}`}
              className="glass-card p-4 hover:border-accent-blue/40 transition-colors group"
            >
              <div className="flex items-center gap-2 mb-2 text-xs text-muted uppercase tracking-widest">
                <span className="text-accent-blue font-semibold">
                  {a.category}
                </span>
                <span>·</span>
                <span>{a.readingTime}</span>
              </div>
              <h3 className="text-sm font-bold leading-snug mb-2 group-hover:text-accent-blue transition-colors">
                {a.title}
              </h3>
              <p className="text-xs text-muted line-clamp-3 leading-relaxed">
                {a.description}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Articles count */}
      <div className="text-xs text-muted">
        {loading && posts.length === 0 ? "Loading articles..." : `${posts.length} articles from global sources`}
      </div>

      {/* Blog Posts */}
      <div className="space-y-4">
        {loading && posts.length === 0 && (
          <div className="glass-card p-8 text-center text-muted">
            <div className="w-5 h-5 border-2 border-accent-red/30 border-t-accent-red rounded-full animate-spin mx-auto mb-3" />
            Fetching live articles from GDELT...
          </div>
        )}
        {posts.slice(0, shown).map((post) => (
          <React.Fragment key={post.id}>
          <article
            className="glass-card overflow-hidden"
          >
            <div className="p-5">
              {/* Meta row */}
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <span className="text-xs font-mono text-muted tabular-nums">
                  {formatTime(post.time)}
                </span>
                <span className="w-1 h-1 rounded-full bg-card-border" />
                <span className={`text-xs px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${categoryStyle(post.category)}`}>
                  {post.category}
                </span>
                {post.source && (
                  <>
                    <span className="w-1 h-1 rounded-full bg-card-border" />
                    <span className="text-xs font-semibold text-accent-blue">
                      {post.source}
                    </span>
                  </>
                )}
              </div>

              {/* Title */}
              <h3 className="text-base font-bold leading-snug mb-2">
                {post.url ? (
                  <a href={post.url} target="_blank" rel={/news\.google\.com/.test(post.url) ? "noopener noreferrer nofollow" : "noopener noreferrer"} className="hover:text-accent-blue transition-colors">
                    {post.title}
                  </a>
                ) : (
                  post.title
                )}
              </h3>

              {/* Body */}
              <p className="text-sm text-foreground/70 leading-relaxed">
                {post.body}
              </p>

            </div>
          </article>
          </React.Fragment>
        ))}
        {posts.length > shown && (
          <button type="button" onClick={() => setShown((n) => n + 40)} className="w-full glass-card py-3 text-sm font-semibold hover:text-accent-blue transition-colors">
            Show {Math.min(40, posts.length - shown)} more of {posts.length} headlines
          </button>
        )}
      </div>
    </div>
  );
}
