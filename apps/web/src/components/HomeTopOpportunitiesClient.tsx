"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  RotateCw,
  Sparkles,
  Clock,
  DollarSign,
  TrendingUp,
  HelpCircle,
} from "lucide-react";
import { ScoreBadge, ConfidenceMeter } from "@buildworth/ui";
import { formatMoneyRange } from "@buildworth/shared";
import { StoredOpportunity } from "@/lib/opportunity-store";
import { WatchOpportunityButton } from "@/components/WatchOpportunityButton";

function pickOpportunityOfTheDay(list: StoredOpportunity[]): StoredOpportunity | null {
  if (list.length === 0) return null;
  const verified = list.filter((o) => o.publicationQualityStatus === "VERIFIED");
  const pool = verified.length > 0 ? verified : list;
  const ranked = [...pool].sort(
    (a, b) => b.opportunityScore + b.confidenceScore - (a.opportunityScore + a.confidenceScore),
  );
  const topPool = ranked.slice(0, Math.min(ranked.length, 7));
  const daySeed = Math.floor(Date.now() / (1000 * 60 * 60 * 24));
  return topPool[daySeed % topPool.length] || topPool[0] || null;
}

export function HomeTopOpportunitiesClient() {
  const [opportunities, setOpportunities] = useState<StoredOpportunity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOpportunities = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/opportunities", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Failed to load opportunities (HTTP ${res.status})`);
      }
      const data = await res.json();
      if (!data.success && data.error) {
        throw new Error(data.error);
      }
      setOpportunities(data.opportunities || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load verified opportunities");
      setOpportunities([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOpportunities();
  }, []);

  const opportunityOfTheDay = useMemo(
    () => pickOpportunityOfTheDay(opportunities),
    [opportunities],
  );

  const gridOpportunities = useMemo(() => {
    if (!opportunityOfTheDay) return opportunities.slice(0, 4);
    return opportunities.filter((o) => o.slug !== opportunityOfTheDay.slug).slice(0, 4);
  }, [opportunities, opportunityOfTheDay]);

  const todayLabel = new Date().toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const spotlightBriefDate = opportunityOfTheDay
    ? new Date(
        opportunityOfTheDay.briefCreationDate || opportunityOfTheDay.publishedAt,
      ).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const spotlightSourceDate = opportunityOfTheDay?.sourcePublicationDate
    ? new Date(opportunityOfTheDay.sourcePublicationDate).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  return (
    <section className="space-y-8">
      {/* Opportunity of the Day Spotlight */}
      {!loading && !error && opportunityOfTheDay && (
        <div className="p-6 rounded-2xl bg-gradient-to-br from-indigo-950/50 via-zinc-900/90 to-zinc-950 border border-indigo-500/30 shadow-xl space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                <Sparkles className="w-3.5 h-3.5" /> Daily Spotlight · {todayLabel}
              </span>
              {spotlightBriefDate && (
                <span className="text-[11px] font-mono text-zinc-400 bg-zinc-900/90 border border-zinc-800 px-2 py-0.5 rounded">
                  Published: {spotlightBriefDate}
                  {spotlightSourceDate ? ` · Source: ${spotlightSourceDate}` : ""}
                </span>
              )}
              <span className="text-xs font-mono text-zinc-300 bg-zinc-800/80 px-2 py-0.5 rounded">
                {opportunityOfTheDay.industry}
              </span>
            </div>
            <ScoreBadge score={opportunityOfTheDay.opportunityScore} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div className="lg:col-span-2 space-y-3">
              <h2 className="text-2xl font-bold text-white tracking-tight leading-snug">
                <Link
                  href={`/opportunities/${opportunityOfTheDay.slug}`}
                  className="hover:text-indigo-400 transition-colors"
                >
                  {opportunityOfTheDay.title}
                </Link>
              </h2>
              {(() => {
                const bodyText = opportunityOfTheDay.problemStatement || opportunityOfTheDay.summary;
                const isDuplicate =
                  bodyText?.trim().toLowerCase() === opportunityOfTheDay.title.trim().toLowerCase();
                return !isDuplicate && bodyText ? (
                  <p className="text-sm text-zinc-300 leading-relaxed">{bodyText}</p>
                ) : null;
              })()}

              {opportunityOfTheDay.proposedProduct && (
                <div className="p-3 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-xs text-zinc-300">
                  <span className="text-indigo-400 font-semibold">Proposed Wedge:</span>{" "}
                  {opportunityOfTheDay.proposedProduct}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-zinc-300">
                <div>
                  <span className="text-zinc-500">Buyer:</span>{" "}
                  <strong className="text-white">
                    {opportunityOfTheDay.buyer.replace("[Assumption] Inferred Buyer: ", "")}
                  </strong>
                </div>
                <div className="inline-flex items-center gap-1 font-mono">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{formatMoneyRange(opportunityOfTheDay.costRange)} MVP</span>
                </div>
                <div className="inline-flex items-center gap-1 font-mono">
                  <Clock className="w-3.5 h-3.5 text-indigo-400" />
                  <span>
                    {opportunityOfTheDay.timeToMvpWeeks.min}–{opportunityOfTheDay.timeToMvpWeeks.max} wks
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-4">
              <ConfidenceMeter confidence={opportunityOfTheDay.confidenceScore} />
              <div className="text-xs text-zinc-400 space-y-1">
                <div className="flex items-center gap-1.5 text-emerald-400 font-mono text-[11px]">
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>
                    {opportunityOfTheDay.signalsCount} cited market signal
                    {opportunityOfTheDay.signalsCount === 1 ? "" : "s"}
                  </span>
                </div>
                {opportunityOfTheDay.recommendedExperiment && (
                  <p className="line-clamp-2 text-zinc-400">
                    <strong className="text-zinc-300">First test:</strong>{" "}
                    {opportunityOfTheDay.recommendedExperiment}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <Link
                  href={`/opportunities/${opportunityOfTheDay.slug}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition-colors"
                >
                  Open Blueprint <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <WatchOpportunityButton opportunitySlug={opportunityOfTheDay.slug} size="md" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Latest Startup Opportunity Briefs
          </h2>
          <p className="text-sm text-zinc-400">
            Scannable, evidence-backed briefs synthesized from real practitioner pain points.
          </p>
        </div>
        <Link
          href="/opportunities"
          className="text-sm font-medium text-indigo-400 hover:text-indigo-300 flex items-center gap-1"
        >
          View full feed ({opportunities.length}) <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="p-5 rounded-xl bg-zinc-900/40 border border-zinc-800/60 animate-pulse space-y-4"
            >
              <div className="flex justify-between items-center">
                <div className="h-4 bg-zinc-800 rounded w-1/3" />
                <div className="h-6 bg-zinc-800 rounded w-12" />
              </div>
              <div className="h-6 bg-zinc-800 rounded w-3/4" />
              <div className="h-10 bg-zinc-800/60 rounded w-full" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="p-8 text-center rounded-xl bg-red-950/20 border border-red-900/40 space-y-3">
          <div className="inline-flex p-3 rounded-full bg-red-900/30 text-red-400 mb-1">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-white">Failed to Load Opportunity Briefs</h3>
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
      ) : gridOpportunities.length === 0 ? (
        <div className="p-8 text-center rounded-xl bg-zinc-900/40 border border-zinc-800 space-y-3">
          <div className="inline-flex p-3 rounded-full bg-zinc-800/50 text-zinc-400 mb-1">
            <ShieldCheck className="w-6 h-6 text-zinc-500" />
          </div>
          <h3 className="text-base font-semibold text-white">No Opportunities Published Yet</h3>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            Continuous intelligence pipeline monitoring active. Fresh opportunity briefs appear here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {gridOpportunities.map((op) => {
            const isVerified = op.publicationQualityStatus === "VERIFIED";
            return (
              <div
                key={op.slug}
                className="p-5 rounded-xl bg-zinc-900/60 border border-zinc-800 hover:border-zinc-700 transition-all flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono text-zinc-300 bg-zinc-800/80 px-2 py-0.5 rounded">
                        {op.industry}
                      </span>
                      {isVerified ? (
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 inline-flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> VERIFIED
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 inline-flex items-center gap-1">
                          <HelpCircle className="w-3 h-3" /> HYPOTHESIS
                        </span>
                      )}
                    </div>
                    <ScoreBadge score={op.opportunityScore} />
                  </div>

                  <h3 className="text-base font-bold text-white leading-snug">
                    <Link
                      href={`/opportunities/${op.slug}`}
                      className="hover:text-indigo-400 transition-colors"
                    >
                      {op.title}
                    </Link>
                  </h3>

                  <p className="text-xs text-zinc-300 leading-relaxed line-clamp-2">
                    {op.problemStatement || op.summary}
                  </p>

                  {/* Compact Key Metrics */}
                  <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800/80 text-[11px]">
                    <div className="min-w-0">
                      <span className="text-zinc-500 block">Buyer</span>
                      <strong className="text-zinc-200 truncate block">
                        {op.buyer.replace("[Assumption] Inferred Buyer: ", "")}
                      </strong>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Est. MVP</span>
                      <strong className="text-zinc-200 font-mono">
                        {formatMoneyRange(op.costRange)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Time to MVP</span>
                      <strong className="text-zinc-200 font-mono">
                        {op.timeToMvpWeeks.min}–{op.timeToMvpWeeks.max} wks
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-zinc-800/70">
                  <ConfidenceMeter confidence={op.confidenceScore} />
                  <div className="flex items-center justify-between gap-2">
                    <WatchOpportunityButton opportunitySlug={op.slug} size="sm" />
                    <Link
                      href={`/opportunities/${op.slug}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300"
                    >
                      Read Blueprint <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
