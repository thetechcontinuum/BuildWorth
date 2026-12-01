"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  Search,
  Filter,
  ArrowRight,
  ShieldCheck,
  HelpCircle,
  Sparkles,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  RotateCw,
  LayoutList,
  LayoutGrid,
  Scale,
  X,
  Bell,
  Clock,
  DollarSign,
  TrendingUp,
  EyeOff,
  StickyNote,
} from "lucide-react";
import { ScoreBadge, ConfidenceMeter } from "@buildworth/ui";
import { StoredOpportunity } from "@/lib/opportunity-store";
import { WatchOpportunityButton } from "@/components/WatchOpportunityButton";
import { DiscoveryFeedSection } from "@/components/DiscoveryFeedSection";
import { useAuth } from "@/context/AuthContext";

type PersonalStatus = "EXPLORING" | "VALIDATING" | "SKIPPED";
type QuickPreset = "NONE" | "QUICK_BUILD" | "LOW_BUDGET" | "HIGH_CONFIDENCE" | "NEW_WEEK" | "PIPELINE";

interface PersonalMeta {
  status?: PersonalStatus;
  note?: string;
  updatedAt?: string;
}

const LAST_VISIT_KEY_PREFIX = "buildworth_last_visit_at";
const PERSONAL_META_KEY_PREFIX = "buildworth_opportunity_personal_meta_v1";
const VIEW_MODE_KEY = "buildworth_feed_view_mode";

function getScopedStorageKey(prefix: string, userId?: string): string {
  return `${prefix}:${userId ? `user:${userId}` : "anon"}`;
}

function formatRelativeDate(dateInput?: string): string {
  if (!dateInput) return "Recently";
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return "Recently";
  const diffHours = Math.floor((Date.now() - ts) / (1000 * 60 * 60));
  if (diffHours < 1) return "Just now";
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getUniqueSourcesCount(op: StoredOpportunity): number {
  if (!op.evidenceLinks || op.evidenceLinks.length === 0) return 0;
  const set = new Set<string>();
  for (const link of op.evidenceLinks) {
    const sig = link.signal as any;
    const key = sig?.independenceKey || sig?.sourceName || link.normalizedSignalId || link.id;
    if (key) set.add(String(key));
  }
  return set.size;
}

function getRecentSignalsCount(op: StoredOpportunity, days = 7): number {
  if (!op.evidenceLinks || op.evidenceLinks.length === 0) return 0;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  let count = 0;
  for (const link of op.evidenceLinks) {
    const sig = link.signal as any;
    const dt = sig?.publishedAt || (link as any).createdAt;
    if (dt && new Date(dt).getTime() >= cutoff) count++;
  }
  return count;
}

function formatMoneyCompact(minorCents: number): string {
  const dollars = minorCents / 100;
  if (dollars >= 1000) {
    return `$${(dollars / 1000).toFixed(dollars % 1000 === 0 ? 0 : 1)}k`;
  }
  return `$${dollars.toFixed(0)}`;
}

export function OpportunityFeedClient() {
  const { user, openAuthModal } = useAuth();
  const [activeTab, setActiveTab] = useState<"OPPORTUNITIES" | "DISCOVERY">("OPPORTUNITIES");
  const [opportunities, setOpportunities] = useState<StoredOpportunity[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndustry, setSelectedIndustry] = useState<string>("ALL");
  const [minScore, setMinScore] = useState<number>(0);
  const [minConfidence, setMinConfidence] = useState<number>(0);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "VERIFIED" | "HYPOTHESIS">("ALL");
  const [quickPreset, setQuickPreset] = useState<QuickPreset>("NONE");
  const [sortBy, setSortBy] = useState<string>("DATE");
  const [viewMode, setViewMode] = useState<"COMPACT" | "DETAILED">("COMPACT");
  const [showSkipped, setShowSkipped] = useState(false);

  // Expandable sections per card
  const [expandedBriefSlug, setExpandedBriefSlug] = useState<string | null>(null);
  const [expandedScoreSlug, setExpandedScoreSlug] = useState<string | null>(null);

  // Compare selection (up to 3)
  const [compareSlugs, setCompareSlugs] = useState<string[]>([]);

  // Retention: "What's new since last visit"
  const [lastVisitAt, setLastVisitAt] = useState<number | null>(null);
  const [onlyUnseen, setOnlyUnseen] = useState(false);
  const [dismissedDeltaBanner, setDismissedDeltaBanner] = useState(false);

  // Lightweight personal pipeline (status + note)
  const [personalMeta, setPersonalMeta] = useState<Record<string, PersonalMeta>>({});
  const [editingNoteSlug, setEditingNoteSlug] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  // Digest quick subscribe state
  const [digestEnabled, setDigestEnabled] = useState<boolean | null>(null);
  const [digestSaving, setDigestSaving] = useState(false);

  const scopedLastVisitKey = getScopedStorageKey(LAST_VISIT_KEY_PREFIX, user?.id);
  const scopedPersonalMetaKey = getScopedStorageKey(PERSONAL_META_KEY_PREFIX, user?.id);

  useEffect(() => {
    try {
      const savedView = localStorage.getItem(VIEW_MODE_KEY);
      if (savedView === "COMPACT" || savedView === "DETAILED") {
        setViewMode(savedView);
      }
      const rawMeta = localStorage.getItem(scopedPersonalMetaKey);
      if (rawMeta) {
        setPersonalMeta(JSON.parse(rawMeta));
      } else {
        setPersonalMeta({});
      }
      const prevVisit = localStorage.getItem(scopedLastVisitKey);
      if (prevVisit) {
        const parsed = Number(prevVisit);
        if (!Number.isNaN(parsed)) setLastVisitAt(parsed);
      } else {
        // First-time visitor for this user scope: treat last 48h as fresh drop
        setLastVisitAt(Date.now() - 48 * 60 * 60 * 1000);
      }
      setDismissedDeltaBanner(false);
      setOnlyUnseen(false);
    } catch {
      setPersonalMeta({});
    }

    const handleBeforeUnload = () => {
      try {
        localStorage.setItem(scopedLastVisitKey, String(Date.now()));
      } catch {}
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [scopedLastVisitKey, scopedPersonalMetaKey]);

  useEffect(() => {
    if (!user) {
      setDigestEnabled(null);
      return;
    }
    fetch("/api/watchlist/notifications/preferences", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.preferences) {
          setDigestEnabled(
            Boolean(
              data.preferences.emailEnabled &&
                (data.preferences.weeklyDigestEnabled || data.preferences.dailyDigestEnabled),
            ),
          );
        }
      })
      .catch(() => {});
  }, [user]);

  const fetchOpportunities = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/opportunities", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Failed to load opportunities (HTTP ${res.status})`);
      }
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Failed to load opportunities");
      }
      setOpportunities(Array.isArray(data.opportunities) ? data.opportunities : []);
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred while fetching opportunities.");
      setOpportunities([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOpportunities();
  }, []);

  const persistPersonalMeta = (next: Record<string, PersonalMeta>) => {
    setPersonalMeta(next);
    try {
      localStorage.setItem(scopedPersonalMetaKey, JSON.stringify(next));
    } catch {}
  };

  const setOpportunityStatus = (slug: string, status?: PersonalStatus) => {
    const current = personalMeta[slug] || {};
    const nextStatus = current.status === status ? undefined : status;
    const next = {
      ...personalMeta,
      [slug]: { ...current, status: nextStatus, updatedAt: new Date().toISOString() },
    };
    persistPersonalMeta(next);
  };

  const saveOpportunityNote = (slug: string) => {
    const current = personalMeta[slug] || {};
    const next = {
      ...personalMeta,
      [slug]: { ...current, note: noteDraft.trim() || undefined, updatedAt: new Date().toISOString() },
    };
    persistPersonalMeta(next);
    setEditingNoteSlug(null);
    setNoteDraft("");
  };

  const toggleCompare = (slug: string) => {
    setCompareSlugs((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug);
      if (prev.length >= 3) return [...prev.slice(1), slug];
      return [...prev, slug];
    });
  };

  const handleToggleWeeklyDigest = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    setDigestSaving(true);
    try {
      const nextVal = !digestEnabled;
      const res = await fetch("/api/watchlist/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          emailEnabled: nextVal,
          weeklyDigestEnabled: nextVal,
        }),
      });
      if (res.ok) {
        setDigestEnabled(nextVal);
      }
    } catch {
      // ignore
    } finally {
      setDigestSaving(false);
    }
  };

  const handleMarkAllSeen = () => {
    const now = Date.now();
    setLastVisitAt(now);
    setOnlyUnseen(false);
    setDismissedDeltaBanner(true);
    try {
      localStorage.setItem(scopedLastVisitKey, String(now));
    } catch {}
  };

  const unseenCount = useMemo(() => {
    if (!lastVisitAt) return 0;
    return opportunities.filter((op) => {
      const ts = new Date(op.briefCreationDate || op.publishedAt).getTime();
      return ts > lastVisitAt;
    }).length;
  }, [opportunities, lastVisitAt]);

  const skippedCount = useMemo(() => {
    return opportunities.filter((op) => personalMeta[op.slug]?.status === "SKIPPED").length;
  }, [opportunities, personalMeta]);

  const pipelineCount = useMemo(() => {
    return opportunities.filter((op) => {
      const st = personalMeta[op.slug]?.status;
      return st === "EXPLORING" || st === "VALIDATING";
    }).length;
  }, [opportunities, personalMeta]);

  // Compute personalized "Best Match" score using evidence quality, build speed, and user's active pipeline industries
  const preferredIndustries = useMemo(() => {
    const set = new Set<string>();
    for (const op of opportunities) {
      const st = personalMeta[op.slug]?.status;
      if (st === "EXPLORING" || st === "VALIDATING") {
        set.add(op.industry);
      }
    }
    return set;
  }, [opportunities, personalMeta]);

  const getMatchScore = (op: StoredOpportunity): number => {
    let score = op.opportunityScore * 0.55 + op.confidenceScore * 0.35;
    if (op.publicationQualityStatus === "VERIFIED") score += 6;
    if (op.timeToMvpWeeks.max <= 6) score += 4;
    if (preferredIndustries.has(op.industry)) score += 8;
    return Math.min(99, Math.round(score));
  };

  const filteredAndSortedOpportunities = useMemo(() => {
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return opportunities
      .filter((op) => {
        const meta = personalMeta[op.slug];
        if (!showSkipped && meta?.status === "SKIPPED") {
          return false;
        }
        if (onlyUnseen && lastVisitAt) {
          const ts = new Date(op.briefCreationDate || op.publishedAt).getTime();
          if (ts <= lastVisitAt) return false;
        }
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const haystack = `${op.title} ${op.summary} ${op.problemStatement || ""} ${op.buyer} ${op.industry}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        if (selectedIndustry !== "ALL" && op.industry !== selectedIndustry) {
          return false;
        }
        if (op.opportunityScore < minScore) return false;
        if (op.confidenceScore < minConfidence) return false;
        if (statusFilter === "VERIFIED" && op.publicationQualityStatus !== "VERIFIED") return false;
        if (statusFilter === "HYPOTHESIS" && op.publicationQualityStatus === "VERIFIED") return false;

        if (quickPreset === "QUICK_BUILD" && op.timeToMvpWeeks.max > 4) return false;
        if (quickPreset === "LOW_BUDGET" && op.costRange.minMinor > 500000) return false;
        if (quickPreset === "HIGH_CONFIDENCE" && op.confidenceScore < 75) return false;
        if (quickPreset === "NEW_WEEK") {
          const ts = new Date(op.briefCreationDate || op.publishedAt).getTime();
          if (ts < weekAgo) return false;
        }
        if (quickPreset === "PIPELINE") {
          if (meta?.status !== "EXPLORING" && meta?.status !== "VALIDATING") return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "BEST_MATCH") return getMatchScore(b) - getMatchScore(a);
        if (sortBy === "DATE") {
          const timeA = new Date(a.sourcePublicationDate || a.publishedAt).getTime();
          const timeB = new Date(b.sourcePublicationDate || b.publishedAt).getTime();
          return timeB - timeA;
        }
        if (sortBy === "SCORE") return b.opportunityScore - a.opportunityScore;
        if (sortBy === "CONFIDENCE") return b.confidenceScore - a.confidenceScore;
        if (sortBy === "COST") return a.costRange.minMinor - b.costRange.minMinor;
        if (sortBy === "SIGNALS") return b.signalsCount - a.signalsCount;
        return 0;
      });
  }, [
    opportunities,
    personalMeta,
    showSkipped,
    onlyUnseen,
    lastVisitAt,
    searchQuery,
    selectedIndustry,
    minScore,
    minConfidence,
    statusFilter,
    quickPreset,
    sortBy,
    preferredIndustries,
  ]);

  const industries = useMemo(() => {
    const base = new Set<string>(["ALL"]);
    for (const op of opportunities) {
      if (op.industry) base.add(op.industry);
    }
    return Array.from(base);
  }, [opportunities]);

  const handleSetViewMode = (mode: "COMPACT" | "DETAILED") => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {}
  };

  const resetAllFilters = () => {
    setSearchQuery("");
    setSelectedIndustry("ALL");
    setMinScore(0);
    setMinConfidence(0);
    setStatusFilter("ALL");
    setQuickPreset("NONE");
    setOnlyUnseen(false);
  };

  return (
    <div className="space-y-5 pb-20">
      {/* 1. Retention Banner: What's New Since Last Visit + 1-Click Weekly Digest */}
      <div className="p-4 rounded-xl bg-gradient-to-r from-indigo-950/60 via-zinc-900/90 to-zinc-900/80 border border-indigo-500/25 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2 rounded-lg bg-indigo-500/15 text-indigo-400 border border-indigo-500/25 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-white">
                {unseenCount > 0 && !dismissedDeltaBanner
                  ? `${unseenCount} new opportunit${unseenCount === 1 ? "y" : "ies"} since your last visit`
                  : "Daily Intelligence Pipeline Active"}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Updated Daily 00:00 UTC
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              {unseenCount > 0 && !dismissedDeltaBanner
                ? "Fresh market pain points and updated evidence scores are ready for review."
                : "Get notified when high-confidence briefs drop or watched hypotheses turn Verified."}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {unseenCount > 0 && !dismissedDeltaBanner && (
            <>
              <button
                onClick={() => setOnlyUnseen(!onlyUnseen)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  onlyUnseen
                    ? "bg-indigo-600 text-white border-indigo-500"
                    : "bg-indigo-500/10 text-indigo-300 border-indigo-500/30 hover:bg-indigo-500/20"
                }`}
              >
                {onlyUnseen ? "Showing New Only" : `Filter ${unseenCount} New`}
              </button>
              <button
                onClick={handleMarkAllSeen}
                className="px-2.5 py-1.5 rounded-lg text-xs text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                title="Mark current feed as seen"
              >
                Mark seen
              </button>
            </>
          )}

          <button
            onClick={handleToggleWeeklyDigest}
            disabled={digestSaving}
            title="Saves your weekly digest preference to your account. Automated email delivery is not yet active in production."
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              digestEnabled
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                : "bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border-zinc-700"
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              {digestEnabled ? "Digest Pref Saved (Email Soon)" : "Save Digest Preference"}
            </span>
          </button>
        </div>
      </div>

      {/* 2. Feed Mode Switcher */}
      <div className="flex items-center justify-between border-b border-zinc-800 gap-4 flex-wrap">
        <div className="flex text-sm font-medium">
          <button
            onClick={() => setActiveTab("OPPORTUNITIES")}
            className={`pb-3 px-4 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === "OPPORTUNITIES"
                ? "border-indigo-500 text-white"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Opportunity Feed</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              {opportunities.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab("DISCOVERY")}
            className={`pb-3 px-4 border-b-2 transition-all flex items-center gap-2 ${
              activeTab === "DISCOVERY"
                ? "border-amber-500 text-white"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>New Ideas to Explore</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20">
              Early Signals
            </span>
          </button>
        </div>

        {/* Compact / Detailed View Switcher */}
        {activeTab === "OPPORTUNITIES" && (
          <div className="flex items-center gap-1 pb-2">
            <span className="text-[11px] text-zinc-500 mr-1 hidden sm:inline">View:</span>
            <button
              onClick={() => handleSetViewMode("COMPACT")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                viewMode === "COMPACT"
                  ? "bg-zinc-800 text-white border border-zinc-700"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
              title="Clean scannable cards"
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>Compact</span>
            </button>
            <button
              onClick={() => handleSetViewMode("DETAILED")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                viewMode === "DETAILED"
                  ? "bg-zinc-800 text-white border border-zinc-700"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
              title="Full brief details inline"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Detailed</span>
            </button>
          </div>
        )}
      </div>

      {activeTab === "DISCOVERY" ? (
        <DiscoveryFeedSection />
      ) : (
        <>
          {/* 3. Goal-Based Quick Presets */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              { id: "NONE", label: "All Opportunities" },
              { id: "QUICK_BUILD", label: "⚡ Quick Build (≤ 4 wks)" },
              { id: "LOW_BUDGET", label: "💰 Low Budget (≤ $5k)" },
              { id: "HIGH_CONFIDENCE", label: "🛡️ High Confidence (75%+)" },
              { id: "NEW_WEEK", label: "✨ New This Week" },
              { id: "PIPELINE", label: `📌 My Pipeline (${pipelineCount})` },
            ].map((chip) => (
              <button
                key={chip.id}
                onClick={() => setQuickPreset(quickPreset === chip.id ? "NONE" : (chip.id as QuickPreset))}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-all ${
                  quickPreset === chip.id
                    ? "bg-indigo-600 text-white border-indigo-500 shadow-sm"
                    : "bg-zinc-900/80 text-zinc-300 border-zinc-800 hover:border-zinc-700 hover:text-white"
                }`}
              >
                {chip.label}
              </button>
            ))}

            {skippedCount > 0 && (
              <button
                onClick={() => setShowSkipped(!showSkipped)}
                className={`ml-auto px-2.5 py-1.5 rounded-full text-xs whitespace-nowrap border transition-colors flex items-center gap-1 ${
                  showSkipped
                    ? "bg-zinc-800 text-zinc-200 border-zinc-700"
                    : "bg-zinc-950 text-zinc-500 border-zinc-800/80 hover:text-zinc-300"
                }`}
              >
                <EyeOff className="w-3 h-3" />
                <span>{showSkipped ? "Hide skipped" : `Skipped (${skippedCount})`}</span>
              </button>
            )}
          </div>

          {/* 4. Search and Filters Bar */}
          <div className="p-4 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-3.5">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search opportunities by keyword, buyer, industry, or problem..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs text-zinc-400 whitespace-nowrap">Sort:</label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="DATE">Newest First</option>
                  <option value="BEST_MATCH">Best Match for You</option>
                  <option value="SCORE">Opportunity Score</option>
                  <option value="CONFIDENCE">Evidence Confidence</option>
                  <option value="SIGNALS">Most Signals</option>
                  <option value="COST">Lowest MVP Cost</option>
                </select>
              </div>
            </div>

            {/* Filters Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-zinc-800/80 text-xs">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 max-w-full">
                <button
                  onClick={() => setStatusFilter("ALL")}
                  className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap transition-colors ${
                    statusFilter === "ALL"
                      ? "bg-indigo-600 text-white font-medium"
                      : "bg-zinc-950 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                  }`}
                >
                  All ({opportunities.length})
                </button>
                <button
                  onClick={() => setStatusFilter("VERIFIED")}
                  className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap transition-colors ${
                    statusFilter === "VERIFIED"
                      ? "bg-emerald-600 text-white font-medium"
                      : "bg-zinc-950 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                  }`}
                >
                  Verified ({opportunities.filter((o) => o.publicationQualityStatus === "VERIFIED").length})
                </button>
                <button
                  onClick={() => setStatusFilter("HYPOTHESIS")}
                  className={`px-2.5 py-1 rounded-md text-xs whitespace-nowrap transition-colors ${
                    statusFilter === "HYPOTHESIS"
                      ? "bg-amber-600 text-white font-medium"
                      : "bg-zinc-950 text-zinc-400 hover:text-zinc-200 border border-zinc-800"
                  }`}
                >
                  Early Hypotheses ({opportunities.filter((o) => o.publicationQualityStatus !== "VERIFIED").length})
                </button>

                <span className="text-zinc-700 mx-1">|</span>
                <Filter className="w-3.5 h-3.5 text-zinc-500 mr-0.5 shrink-0" />
                <select
                  value={selectedIndustry}
                  onChange={(e) => setSelectedIndustry(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2.5 py-1 text-xs text-zinc-200 focus:outline-none focus:border-indigo-500"
                >
                  {industries.map((ind) => (
                    <option key={ind} value={ind}>
                      {ind === "ALL" ? "All Verticals" : ind}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-400">Score:</span>
                  <select
                    value={minScore}
                    onChange={(e) => setMinScore(Number(e.target.value))}
                    className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-xs text-zinc-200"
                  >
                    <option value={0}>All</option>
                    <option value={70}>70+</option>
                    <option value={80}>80+</option>
                    <option value={85}>85+</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-400">Confidence:</span>
                  <select
                    value={minConfidence}
                    onChange={(e) => setMinConfidence(Number(e.target.value))}
                    className="bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-xs text-zinc-200"
                  >
                    <option value={0}>All</option>
                    <option value={60}>60%+</option>
                    <option value={75}>75%+</option>
                    <option value={85}>85%+</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Result Count */}
          {!loading && !error && opportunities.length > 0 && (
            <div className="flex items-center justify-between text-xs text-zinc-500 px-1">
              <span>
                Showing <strong className="text-zinc-200">{filteredAndSortedOpportunities.length}</strong> of{" "}
                {opportunities.length} opportunities
              </span>
              {(searchQuery || selectedIndustry !== "ALL" || minScore > 0 || minConfidence > 0 || statusFilter !== "ALL" || quickPreset !== "NONE" || onlyUnseen) && (
                <button onClick={resetAllFilters} className="text-indigo-400 hover:underline">
                  Reset all filters
                </button>
              )}
            </div>
          )}

          {/* 5. Opportunity Cards List */}
          <div className="space-y-4">
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="p-5 rounded-xl bg-zinc-900/40 border border-zinc-800/60 animate-pulse space-y-3"
                  >
                    <div className="flex justify-between items-center">
                      <div className="h-4 bg-zinc-800 rounded w-1/3" />
                      <div className="h-6 bg-zinc-800 rounded w-16" />
                    </div>
                    <div className="h-6 bg-zinc-800 rounded w-2/3" />
                    <div className="h-10 bg-zinc-800/60 rounded w-full" />
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="p-12 text-center rounded-xl bg-red-950/20 border border-red-900/40 space-y-3">
                <div className="inline-flex p-3 rounded-full bg-red-900/30 text-red-400 mb-1">
                  <AlertCircle className="w-6 h-6" />
                </div>
                <h3 className="text-base font-semibold text-white">Failed to Load Verified Opportunities</h3>
                <p className="text-sm text-red-300/80 max-w-md mx-auto">{error}</p>
                <div className="pt-2">
                  <button
                    onClick={fetchOpportunities}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-200 hover:text-white hover:border-zinc-600 transition-all"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              </div>
            ) : filteredAndSortedOpportunities.length === 0 ? (
              <div className="p-12 text-center rounded-xl bg-zinc-900/40 border border-zinc-800 space-y-3">
                <div className="inline-flex p-3 rounded-full bg-zinc-800/50 text-zinc-400 mb-1">
                  <ShieldCheck className="w-6 h-6 text-zinc-500" />
                </div>
                <h3 className="text-base font-semibold text-white">
                  {opportunities.length === 0
                    ? "No Opportunity Briefs Published Yet"
                    : "No Opportunities Match Selected Filters"}
                </h3>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  {opportunities.length === 0
                    ? "Market signals are continuously monitored. Fresh briefs appear here automatically with explicit verification status."
                    : "Try resetting your filters or quick presets to view available opportunities."}
                </p>
                {opportunities.length > 0 && (
                  <button
                    onClick={resetAllFilters}
                    className="text-xs text-indigo-400 hover:underline pt-1 block mx-auto"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            ) : (
              filteredAndSortedOpportunities.map((op) => {
                const isBriefExpanded = viewMode === "DETAILED" || expandedBriefSlug === op.slug;
                const isScoreExpanded = expandedScoreSlug === op.slug;
                const isVerified = op.publicationQualityStatus === "VERIFIED";
                const uniqueSources = getUniqueSourcesCount(op);
                const recentSignals = getRecentSignalsCount(op, 7);
                const briefTs = new Date(op.briefCreationDate || op.publishedAt).getTime();
                const isUnseen = Boolean(lastVisitAt && briefTs > lastVisitAt && !dismissedDeltaBanner);
                const isCompared = compareSlugs.includes(op.slug);
                const meta = personalMeta[op.slug] || {};
                const matchScore = sortBy === "BEST_MATCH" ? getMatchScore(op) : null;

                const dateTooltip = `Source: ${new Date(op.sourcePublicationDate || op.publishedAt).toLocaleDateString()} • Discovered: ${new Date(op.firstDiscoveryDate || op.publishedAt).toLocaleDateString()} • Brief: ${new Date(op.briefCreationDate || op.publishedAt).toLocaleDateString()}`;

                return (
                  <div
                    key={op.slug}
                    className={`p-5 rounded-xl bg-zinc-900/60 border transition-all space-y-4 ${
                      isCompared
                        ? "border-indigo-500/60 bg-indigo-950/10"
                        : isUnseen
                        ? "border-indigo-500/30 hover:border-indigo-500/50"
                        : "border-zinc-800 hover:border-zinc-700"
                    }`}
                  >
                    {/* Top Meta Row */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-mono text-zinc-300 bg-zinc-800/90 px-2 py-0.5 rounded">
                          {op.industry}
                        </span>

                        {isVerified ? (
                          <span className="text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded font-mono inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" />
                            Verified • {op.signalsCount} signal{op.signalsCount === 1 ? "" : "s"}
                            {uniqueSources > 0 ? ` (${uniqueSources} source${uniqueSources === 1 ? "" : "s"})` : ""}
                          </span>
                        ) : (
                          <span className="text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded font-mono inline-flex items-center gap-1">
                            <HelpCircle className="w-3 h-3" />
                            Early Hypothesis
                            {op.signalsCount > 0 ? ` • ${op.signalsCount} signal${op.signalsCount === 1 ? "" : "s"}` : ""}
                          </span>
                        )}

                        {isUnseen && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 inline-flex items-center gap-1">
                            <Sparkles className="w-2.5 h-2.5" /> NEW
                          </span>
                        )}

                        {recentSignals > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 inline-flex items-center gap-1">
                            <TrendingUp className="w-2.5 h-2.5" /> +{recentSignals} this week
                          </span>
                        )}

                        {matchScore !== null && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-purple-500/15 text-purple-300 border border-purple-500/30">
                            {matchScore}% Match
                          </span>
                        )}
                      </div>

                      <span
                        title={dateTooltip}
                        className="text-[11px] font-mono text-zinc-500 cursor-help"
                      >
                        {formatRelativeDate(op.briefCreationDate || op.publishedAt)}
                      </span>
                    </div>

                    {/* Core Content + Right Score Column */}
                    <div className="flex flex-col md:flex-row justify-between gap-5">
                      <div className="space-y-3 flex-1 min-w-0">
                        <Link href={`/opportunities/${op.slug}`} className="group block">
                          <h2 className="text-lg font-bold text-white group-hover:text-indigo-400 transition-colors leading-snug">
                            {op.title}
                          </h2>
                        </Link>

                        <p className={`text-sm text-zinc-300 leading-relaxed ${viewMode === "COMPACT" && !isBriefExpanded ? "line-clamp-2" : ""}`}>
                          {op.problemStatement || op.summary}
                        </p>

                        {/* Scannable Key Metrics Strip */}
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs pt-1">
                          <div className="flex items-center gap-1.5 text-zinc-300">
                            <span className="text-zinc-500">Buyer:</span>
                            <strong className="text-zinc-100 font-medium">
                              {op.buyer.replace("[Assumption] Inferred Buyer: ", "")}
                            </strong>
                          </div>
                          <div className="flex items-center gap-1 text-zinc-300 font-mono">
                            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                            <span>
                              {formatMoneyCompact(op.costRange.minMinor)}–{formatMoneyCompact(op.costRange.maxMinor)} MVP
                            </span>
                          </div>
                          <div className="flex items-center gap-1 text-zinc-300 font-mono">
                            <Clock className="w-3.5 h-3.5 text-indigo-400" />
                            <span>
                              {op.timeToMvpWeeks.min}–{op.timeToMvpWeeks.max} wks
                            </span>
                          </div>
                        </div>

                        {/* Personal Note Preview (if saved) */}
                        {meta.note && editingNoteSlug !== op.slug && (
                          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-indigo-950/30 border border-indigo-500/20 text-xs text-indigo-200">
                            <StickyNote className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                            <span>{meta.note}</span>
                            <button
                              onClick={() => {
                                setEditingNoteSlug(op.slug);
                                setNoteDraft(meta.note || "");
                              }}
                              className="text-[10px] text-indigo-400 hover:underline ml-1"
                            >
                              Edit
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Right Score & Confidence Column */}
                      <div className="w-full md:w-56 flex flex-col justify-between gap-3 shrink-0 border-t md:border-t-0 md:border-l border-zinc-800/80 pt-3 md:pt-0 md:pl-5">
                        <div className="flex items-center md:flex-col md:items-end justify-between gap-2">
                          <ScoreBadge score={op.opportunityScore} />
                          <div className="w-36 md:w-full">
                            <ConfidenceMeter confidence={op.confidenceScore} />
                          </div>
                        </div>

                        <div className="flex items-center gap-2 justify-end flex-wrap">
                          <Link
                            href={`/opportunities/${op.slug}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 rounded-lg transition-colors shadow-sm"
                          >
                            Open Blueprint <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>

                    {/* Action & Personal Pipeline Footer Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-800/70 text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <WatchOpportunityButton opportunitySlug={op.slug} size="sm" />

                        <button
                          onClick={() => toggleCompare(op.slug)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs transition-colors ${
                            isCompared
                              ? "bg-indigo-500/20 border-indigo-500/40 text-indigo-300"
                              : "bg-zinc-950 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700"
                          }`}
                        >
                          <Scale className="w-3.5 h-3.5" />
                          <span>{isCompared ? "Comparing" : "Compare"}</span>
                        </button>

                        {/* Personal Status Pills */}
                        <div className="flex items-center gap-1 ml-1">
                          <button
                            onClick={() => setOpportunityStatus(op.slug, "EXPLORING")}
                            className={`px-2 py-1 rounded-md text-[11px] border transition-colors ${
                              meta.status === "EXPLORING"
                                ? "bg-sky-500/20 text-sky-300 border-sky-500/40 font-medium"
                                : "bg-zinc-950 text-zinc-500 border-zinc-800/80 hover:text-zinc-300"
                            }`}
                            title="Mark as Exploring"
                          >
                            Exploring
                          </button>
                          <button
                            onClick={() => setOpportunityStatus(op.slug, "VALIDATING")}
                            className={`px-2 py-1 rounded-md text-[11px] border transition-colors ${
                              meta.status === "VALIDATING"
                                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-medium"
                                : "bg-zinc-950 text-zinc-500 border-zinc-800/80 hover:text-zinc-300"
                            }`}
                            title="Mark as Ready to Validate"
                          >
                            Validating
                          </button>
                          <button
                            onClick={() => setOpportunityStatus(op.slug, "SKIPPED")}
                            className={`p-1 rounded-md text-[11px] border transition-colors ${
                              meta.status === "SKIPPED"
                                ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
                                : "bg-zinc-950 text-zinc-500 border-zinc-800/80 hover:text-rose-300"
                            }`}
                            title={meta.status === "SKIPPED" ? "Restore opportunity" : "Skip / Hide from feed"}
                          >
                            <EyeOff className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              if (editingNoteSlug === op.slug) {
                                setEditingNoteSlug(null);
                              } else {
                                setEditingNoteSlug(op.slug);
                                setNoteDraft(meta.note || "");
                              }
                            }}
                            className="p-1 rounded-md bg-zinc-950 text-zinc-500 border border-zinc-800/80 hover:text-indigo-300 transition-colors"
                            title="Add personal note"
                          >
                            <StickyNote className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        {viewMode === "COMPACT" && (
                          <button
                            onClick={() =>
                              setExpandedBriefSlug(expandedBriefSlug === op.slug ? null : op.slug)
                            }
                            className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200 transition-colors"
                          >
                            {isBriefExpanded ? (
                              <>
                                Hide brief <ChevronUp className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              <>
                                Quick brief <ChevronDown className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        )}
                        <button
                          onClick={() =>
                            setExpandedScoreSlug(isScoreExpanded ? null : op.slug)
                          }
                          className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200 transition-colors"
                        >
                          {isScoreExpanded ? (
                            <>
                              Hide score <ChevronUp className="w-3.5 h-3.5" />
                            </>
                          ) : (
                            <>
                              Why score? <ChevronDown className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Inline Personal Note Editor */}
                    {editingNoteSlug === op.slug && (
                      <div className="flex items-center gap-2 p-2.5 rounded-lg bg-zinc-950 border border-indigo-500/30">
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveOpportunityNote(op.slug);
                          }}
                          placeholder="Jot down your angle, potential customer, or validation idea..."
                          className="flex-1 bg-transparent text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none"
                          autoFocus
                        />
                        <button
                          onClick={() => saveOpportunityNote(op.slug)}
                          className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingNoteSlug(null)}
                          className="px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {/* Progressive Disclosure: Quick Brief */}
                    {isBriefExpanded && (
                      <div className="space-y-3 pt-2 border-t border-zinc-800/60">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-xs">
                          <div className="space-y-1.5">
                            <div className="text-zinc-400">
                              <span className="text-indigo-400 font-semibold">Proposed Product:</span>{" "}
                              <span className="text-zinc-200">
                                {op.proposedProduct || op.narrowMvpScope?.[0] || "Targeted workflow automation service"}
                              </span>
                            </div>
                            <div className="text-zinc-400">
                              <span className="text-zinc-300 font-semibold">Existing Alternatives:</span>{" "}
                              <span>
                                {op.existingCompetitors && op.existingCompetitors.length > 0
                                  ? op.existingCompetitors.slice(0, 2).join("; ")
                                  : op.competitors && op.competitors.length > 0
                                  ? op.competitors.map((c) => c.name).slice(0, 2).join("; ")
                                  : op.existingWorkflow || "Manual scripts and ad-hoc engineering workarounds"}
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-zinc-400">
                              <span className="text-emerald-400 font-semibold">Commercial Indicator:</span>{" "}
                              <span>
                                {op.evidenceOfDemand?.[0] ||
                                  op.evidenceOfWillingnessToPay?.[0] ||
                                  `Backed by ${op.signalsCount} cited problem signal(s); direct budget commitment requires buyer validation.`}
                              </span>
                            </div>
                            {op.recommendedExperiment && (
                              <div className="text-zinc-400">
                                <span className="text-amber-400 font-semibold">Next Validation Step:</span>{" "}
                                <span>{op.recommendedExperiment}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {((op.majorAssumptions && op.majorAssumptions.length > 0) ||
                          (op.majorRisks && op.majorRisks.length > 0)) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-400">
                            {op.majorAssumptions && op.majorAssumptions.length > 0 && (
                              <div className="p-2.5 rounded bg-amber-950/15 border border-amber-500/20">
                                <span className="text-amber-400 font-semibold block mb-0.5">
                                  Key Assumption:
                                </span>
                                <span className="text-zinc-300">{op.majorAssumptions[0]}</span>
                              </div>
                            )}
                            {op.majorRisks && op.majorRisks.length > 0 && (
                              <div className="p-2.5 rounded bg-zinc-950/60 border border-zinc-800">
                                <span className="text-zinc-300 font-semibold block mb-0.5">
                                  Evidence Gap:
                                </span>
                                <span className="text-zinc-400">{op.majorRisks[0]}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {op.evidenceLinks && op.evidenceLinks.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="text-[11px] font-mono text-zinc-500 uppercase tracking-wider block">
                              Cited Source Evidence ({op.evidenceLinks.length}):
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {op.evidenceLinks.slice(0, 4).map((link, lIdx) => {
                                const sig = link.signal as any;
                                const targetUrl = sig?.canonicalUrl;
                                const sourceLabel = sig?.sourceName || "Source";
                                const pubDate = sig?.publishedAt
                                  ? new Date(sig.publishedAt).toISOString().split("T")[0]
                                  : "";
                                const excerptSnippet =
                                  sig?.sourceTitle || sig?.sanitizedExcerpt || link.claimSnippet || "Evidence link";
                                return targetUrl ? (
                                  <a
                                    key={lIdx}
                                    href={targetUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-zinc-950/80 border border-zinc-800 hover:border-indigo-500/50 text-[11px] text-zinc-300 hover:text-indigo-300 transition-colors font-mono"
                                    title={excerptSnippet}
                                  >
                                    <span className="text-indigo-400 font-semibold">
                                      {sourceLabel}
                                      {pubDate ? ` (${pubDate})` : ""}:
                                    </span>
                                    <span className="truncate max-w-[180px] sm:max-w-[240px]">
                                      {excerptSnippet}
                                    </span>
                                    <ArrowRight className="w-3 h-3 text-zinc-500 shrink-0" />
                                  </a>
                                ) : null;
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Expandable Score Breakdown */}
                    {isScoreExpanded && (
                      <div className="p-4 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-3 text-xs">
                        <div className="font-semibold text-white flex items-center justify-between">
                          <span>9-Dimension Rubric Breakdown (Score: {op.opportunityScore}/100)</span>
                          <span className="text-zinc-500 font-mono">Rubric v2.0.0</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                          {op.dimensionBreakdown.map((dim, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-lg bg-zinc-900/60 border border-zinc-800/80 space-y-1"
                            >
                              <div className="flex justify-between font-medium">
                                <span className="text-zinc-300">{dim.name}</span>
                                <span className="text-indigo-400 font-mono">
                                  {dim.score}/{dim.maxScore}
                                </span>
                              </div>
                              <p className="text-[11px] text-zinc-400">
                                {dim.isAssumption ? (
                                  <span className="text-amber-400/90 font-medium">[Assumption] </span>
                                ) : null}
                                {dim.explanation}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}

      {/* Floating Compare Tray */}
      {compareSlugs.length > 0 && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-2xl w-[calc(100%-2rem)] p-3.5 rounded-2xl bg-zinc-900/95 backdrop-blur-md border border-indigo-500/40 shadow-2xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-indigo-500/20 text-indigo-400 shrink-0">
              <Scale className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white">
                {compareSlugs.length} of 3 selected for comparison
              </div>
              <div className="text-[11px] text-zinc-400 truncate">
                {compareSlugs
                  .map((s) => opportunities.find((o) => o.slug === s)?.title || s)
                  .join(" vs. ")}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setCompareSlugs([])}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              title="Clear comparison"
            >
              <X className="w-4 h-4" />
            </button>
            <Link
              href={`/compare?slugs=${encodeURIComponent(compareSlugs.join(","))}`}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                compareSlugs.length >= 2
                  ? "bg-indigo-600 hover:bg-indigo-500 text-white"
                  : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
              }`}
            >
              <span>Compare Now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
