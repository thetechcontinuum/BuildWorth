"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Bell, CheckCircle2, Lock, Mail, Sparkles, Zap, Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useWatchlist } from "@/context/WatchlistContext";

interface WatchItem {
  id: string;
  opportunityId: string;
  radarEnabled: boolean;
  alertCadence: string;
  minimumSeverity: string;
  minimumConfidenceDelta: number;
  opportunity: {
    id: string;
    title: string;
    slug: string;
    targetVertical: string;
    publicationQualityStatus: string;
    decisionRecommendation: string;
    evidenceConfidenceScore: number;
    opportunityScore: number;
    summary: string;
  };
  radarEvaluations: Array<{
    id: string;
    matched: boolean;
    reasonCodes: string[];
    founderFitDelta: number | null;
    currentFounderFit: number | null;
    changeEvent: {
      overallSeverity: string;
      createdAt: string;
      items: Array<{
        dimension: string;
        direction: string;
        severity: string;
        sanitizedSummary: string;
      }>;
    };
  }>;
}

interface NotificationPrefs {
  emailEnabled: boolean;
  weeklyDigestEnabled: boolean;
  dailyDigestEnabled: boolean;
  instantEnabled: boolean;
}

export default function WatchlistPage() {
  const { openAuthModal } = useAuth();
  const { refreshWatchlist } = useWatchlist();
  const [watches, setWatches] = useState<WatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [userTier, setUserTier] = useState<string>("FREE");
  const [error, setError] = useState<string | null>(null);

  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsSavedMsg, setPrefsSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchWatchlistAndPrefs();
  }, []);

  async function fetchWatchlistAndPrefs() {
    try {
      setLoading(true);
      const res = await fetch("/api/watchlist", { cache: "no-store" });
      if (res.status === 401) {
        setError("UNAUTHORIZED");
        return;
      }
      const data = await res.json();
      if (data.success) {
        setWatches(data.watches || []);
        setUserTier(data.userTier || "FREE");
      } else {
        setError(data.error || "Failed to load watchlist");
      }

      const prefRes = await fetch("/api/watchlist/notifications/preferences", { cache: "no-store" });
      if (prefRes.ok) {
        const prefData = await prefRes.json();
        if (prefData?.preferences) {
          setPrefs({
            emailEnabled: Boolean(prefData.preferences.emailEnabled),
            weeklyDigestEnabled: Boolean(prefData.preferences.weeklyDigestEnabled),
            dailyDigestEnabled: Boolean(prefData.preferences.dailyDigestEnabled),
            instantEnabled: Boolean(prefData.preferences.instantEnabled),
          });
        }
      }
    } catch (err: any) {
      setError(err?.message || "Network error loading watchlist");
    } finally {
      setLoading(false);
    }
  }

  async function handleRemoveWatch(id: string) {
    try {
      const res = await fetch(`/api/watchlist/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (res.ok) {
        setWatches((prev) => prev.filter((w) => w.id !== id));
        refreshWatchlist();
      }
    } catch (err) {
      console.error("Error removing watch:", err);
    }
  }

  async function updatePref(patch: Partial<NotificationPrefs>) {
    if (!prefs) return;
    const optimistic = { ...prefs, ...patch };
    setPrefs(optimistic);
    setPrefsSaving(true);
    setPrefsSavedMsg(null);
    try {
      const res = await fetch("/api/watchlist/notifications/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(optimistic),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.preferences) {
          setPrefs({
            emailEnabled: Boolean(data.preferences.emailEnabled),
            weeklyDigestEnabled: Boolean(data.preferences.weeklyDigestEnabled),
            dailyDigestEnabled: Boolean(data.preferences.dailyDigestEnabled),
            instantEnabled: Boolean(data.preferences.instantEnabled),
          });
        }
        setPrefsSavedMsg("Preferences saved");
        setTimeout(() => setPrefsSavedMsg(null), 2500);
      }
    } catch {
      // keep optimistic or reload on next visit
    } finally {
      setPrefsSaving(false);
    }
  }

  const isPro = userTier === "PRO" || userTier === "TEAM" || userTier === "ENTERPRISE";
  const watchLimit = isPro ? 50 : 3;

  return (
    <div className="max-w-6xl mx-auto py-4 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between border-b border-zinc-800 pb-6 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Opportunity Radar & Watchlist
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wider ${
                isPro
                  ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                  : "bg-zinc-800 text-zinc-300"
              }`}
            >
              {userTier} Plan
            </span>
          </div>
          <p className="text-zinc-400 text-sm mt-1">
            Deterministic change detection, verified signal alerts, and personalized digest delivery.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-md">
            Watching: <span className="font-semibold text-zinc-200">{watches.length}</span> /{" "}
            {watchLimit} slots
          </div>
          {!isPro && (
            <Link
              href="/pricing"
              className="text-xs bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-zinc-950 font-semibold px-3 py-1.5 rounded-md shadow-sm transition-all"
            >
              Upgrade to Pro (50 Watches)
            </Link>
          )}
        </div>
      </div>

      {error === "UNAUTHORIZED" ? (
        <div className="p-12 text-center bg-zinc-900/50 rounded-xl border border-zinc-800/80 max-w-lg mx-auto">
          <div className="w-12 h-12 rounded-full bg-zinc-800 text-zinc-400 mx-auto flex items-center justify-center mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="text-xl font-semibold text-white mb-2">
            Sign in to access your Watchlist & Digests
          </h2>
          <p className="text-zinc-400 text-sm mb-6">
            Track high-conviction venture opportunities, receive weekly or daily opportunity digests,
            and get notified when hypotheses turn Verified.
          </p>
          <button
            onClick={openAuthModal}
            className="inline-flex items-center justify-center px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            Sign In to Continue
          </button>
        </div>
      ) : loading ? (
        <div className="py-20 text-center text-zinc-500 text-sm">
          Scanning opportunity radar feeds...
        </div>
      ) : (
        <>
          {/* Notification & Digest Preferences Card */}
          {prefs && (
            <section className="p-5 rounded-2xl bg-zinc-900/70 border border-zinc-800 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-indigo-500/15 text-indigo-400 border border-indigo-500/25">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-bold text-white">
                        Radar Alerts & Digest Preferences
                      </h2>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-amber-500/15 text-amber-300 border border-amber-500/25">
                        PREFERENCES SAVED · EMAIL DISPATCH NOT YET ACTIVE
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Your choices are saved to your account, but automated email delivery and scheduled digest dispatch are not yet enabled in production.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  {prefsSaving && (
                    <span className="inline-flex items-center gap-1 text-zinc-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                    </span>
                  )}
                  {prefsSavedMsg && (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {prefsSavedMsg}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <label className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 flex items-start justify-between gap-3 cursor-pointer hover:border-zinc-700 transition-colors">
                  <div className="space-y-1">
                    <div className="font-semibold text-white flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Email Delivery</span>
                    </div>
                    <p className="text-zinc-400 text-[11px]">
                      Master switch for all radar emails and digests.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.emailEnabled}
                    onChange={(e) => updatePref({ emailEnabled: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-indigo-500 rounded cursor-pointer"
                  />
                </label>

                <label className="p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 flex items-start justify-between gap-3 cursor-pointer hover:border-zinc-700 transition-colors">
                  <div className="space-y-1">
                    <div className="font-semibold text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Weekly Digest</span>
                    </div>
                    <p className="text-zinc-400 text-[11px]">
                      Curated weekly roundup of top verified opportunities.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    disabled={!prefs.emailEnabled}
                    checked={prefs.weeklyDigestEnabled && prefs.emailEnabled}
                    onChange={(e) => updatePref({ weeklyDigestEnabled: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-emerald-500 rounded cursor-pointer disabled:opacity-40"
                  />
                </label>

                <label
                  className={`p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 flex items-start justify-between gap-3 ${
                    isPro ? "cursor-pointer hover:border-zinc-700" : "opacity-75"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-white flex items-center gap-1.5">
                      <span>Daily Digest</span>
                      {!isPro && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-500/15 text-amber-400 border border-amber-500/25">
                          PRO
                        </span>
                      )}
                    </div>
                    <p className="text-zinc-400 text-[11px]">
                      Every morning brief right after the 00:00 UTC run.
                    </p>
                  </div>
                  {isPro ? (
                    <input
                      type="checkbox"
                      disabled={!prefs.emailEnabled}
                      checked={prefs.dailyDigestEnabled && prefs.emailEnabled}
                      onChange={(e) => updatePref({ dailyDigestEnabled: e.target.checked })}
                      className="mt-1 h-4 w-4 accent-indigo-500 rounded cursor-pointer disabled:opacity-40"
                    />
                  ) : (
                    <Link href="/pricing" className="text-[11px] text-amber-400 hover:underline shrink-0">
                      Upgrade
                    </Link>
                  )}
                </label>

                <label
                  className={`p-3.5 rounded-xl bg-zinc-950/80 border border-zinc-800 flex items-start justify-between gap-3 ${
                    isPro ? "cursor-pointer hover:border-zinc-700" : "opacity-75"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-white flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      <span>Instant Alerts</span>
                      {!isPro && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-amber-500/15 text-amber-400 border border-amber-500/25">
                          PRO
                        </span>
                      )}
                    </div>
                    <p className="text-zinc-400 text-[11px]">
                      Immediate alert on critical score or evidence spikes.
                    </p>
                  </div>
                  {isPro ? (
                    <input
                      type="checkbox"
                      disabled={!prefs.emailEnabled}
                      checked={prefs.instantEnabled && prefs.emailEnabled}
                      onChange={(e) => updatePref({ instantEnabled: e.target.checked })}
                      className="mt-1 h-4 w-4 accent-amber-500 rounded cursor-pointer disabled:opacity-40"
                    />
                  ) : (
                    <Link href="/pricing" className="text-[11px] text-amber-400 hover:underline shrink-0">
                      Upgrade
                    </Link>
                  )}
                </label>
              </div>
            </section>
          )}

          {/* Watched Opportunities List */}
          {watches.length === 0 ? (
            <div className="p-12 text-center bg-zinc-900/40 rounded-xl border border-zinc-800/80 max-w-xl mx-auto">
              <div className="w-12 h-12 rounded-full bg-zinc-800/80 text-zinc-400 mx-auto flex items-center justify-center mb-4 text-xl">
                📡
              </div>
              <h2 className="text-lg font-semibold text-white mb-2">No Watched Opportunities Yet</h2>
              <p className="text-zinc-400 text-sm mb-6">
                Browse synthesized market opportunities and click <strong>Watch Radar</strong> to track
                evidence updates, confidence changes, and Founder Fit deltas here.
              </p>
              <Link
                href="/opportunities"
                className="inline-flex items-center justify-center px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors"
              >
                Explore Opportunities
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6">
              {watches.map((watch) => {
                const opp = watch.opportunity;
                const latestEval = watch.radarEvaluations?.[0];
                const changeEvent = latestEval?.changeEvent;
                const items = changeEvent?.items || [];

                return (
                  <div
                    key={watch.id}
                    className="bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-6 hover:border-zinc-700/80 transition-all shadow-sm"
                  >
                    <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-zinc-800 text-zinc-300">
                            {opp.targetVertical}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              opp.decisionRecommendation === "BUILD_CANDIDATE"
                                ? "bg-emerald-950 text-emerald-400 border border-emerald-800/40"
                                : "bg-blue-950 text-blue-400 border border-blue-800/40"
                            }`}
                          >
                            {opp.decisionRecommendation}
                          </span>
                          <span className="text-xs text-zinc-500">
                            Confidence:{" "}
                            <strong className="text-zinc-300">{opp.evidenceConfidenceScore}%</strong>
                          </span>
                        </div>

                        <h3 className="text-lg font-semibold text-white hover:text-indigo-400 transition-colors">
                          <Link href={`/opportunities/${opp.slug || opp.id}`}>{opp.title}</Link>
                        </h3>
                        <p className="text-zinc-400 text-sm mt-1 line-clamp-2">{opp.summary}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={`/opportunities/${opp.slug || opp.id}`}
                          className="text-xs text-indigo-400 hover:text-indigo-300 border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 rounded-md transition-colors"
                        >
                          Blueprint
                        </Link>
                        <button
                          onClick={() => handleRemoveWatch(watch.id)}
                          className="text-xs text-zinc-400 hover:text-rose-400 border border-zinc-800 hover:border-rose-900/50 bg-zinc-950 px-2.5 py-1.5 rounded-md transition-colors"
                        >
                          Unwatch
                        </button>
                      </div>
                    </div>

                    {/* Radar Timeline & Changes */}
                    <div className="mt-5 pt-4 border-t border-zinc-800/60">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Recent Radar Change Events
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          Cadence: {watch.alertCadence}
                        </span>
                      </div>

                      {items.length === 0 ? (
                        <div className="text-xs text-zinc-500 italic bg-zinc-950/40 p-3 rounded-lg border border-zinc-800/40">
                          No verified changes have been detected since you started watching this
                          opportunity.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {items.map((item, idx) => (
                            <div
                              key={idx}
                              className="text-xs bg-zinc-950/60 border border-zinc-800/80 p-3 rounded-lg flex items-start justify-between gap-4"
                            >
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    item.severity === "CRITICAL"
                                      ? "bg-rose-950 text-rose-400 border border-rose-800"
                                      : item.severity === "HIGH"
                                        ? "bg-amber-950 text-amber-400 border border-amber-800"
                                        : "bg-zinc-800 text-zinc-300"
                                  }`}
                                >
                                  {item.severity}
                                </span>
                                <span className="text-zinc-300 leading-relaxed">
                                  {item.sanitizedSummary}
                                </span>
                              </div>
                              <span className="text-[10px] text-zinc-500 font-mono shrink-0">
                                {item.dimension}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Personalized Founder Fit Impact */}
                      {latestEval && latestEval.currentFounderFit !== null && (
                        <div className="mt-3 bg-zinc-950/40 border border-zinc-800/40 p-2.5 rounded-lg flex items-center justify-between text-xs">
                          <span className="text-zinc-400">
                            Personalized Founder Fit:{" "}
                            <strong className="text-zinc-200">{latestEval.currentFounderFit}%</strong>
                          </span>
                          {latestEval.founderFitDelta !== null &&
                            latestEval.founderFitDelta !== 0 && (
                              <span
                                className={`font-semibold ${
                                  latestEval.founderFitDelta > 0 ? "text-emerald-400" : "text-rose-400"
                                }`}
                              >
                                {latestEval.founderFitDelta > 0
                                  ? `+${latestEval.founderFitDelta}`
                                  : latestEval.founderFitDelta}{" "}
                                pts
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
