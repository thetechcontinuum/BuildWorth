"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ScoreBadge, ConfidenceMeter } from "@buildworth/ui";
import { formatMoneyRange } from "@buildworth/shared";
import { ArrowLeft, ArrowRight, Plus, X, ShieldCheck, HelpCircle, Sparkles } from "lucide-react";
import { StoredOpportunity } from "@/lib/opportunity-store";

export function CompareClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [opportunities, setOpportunities] = useState<StoredOpportunity[]>([]);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch("/api/opportunities", { cache: "no-store" });
        const data = await res.json();
        const list: StoredOpportunity[] = Array.isArray(data.opportunities)
          ? data.opportunities
          : [];
        if (!active) return;
        setOpportunities(list);

        const paramSlugs = (searchParams.get("slugs") || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

        const validParamSlugs = paramSlugs.filter((s) => list.some((o) => o.slug === s));
        if (validParamSlugs.length > 0) {
          setSelectedSlugs(validParamSlugs.slice(0, 3));
        } else {
          setSelectedSlugs(list.slice(0, 2).map((o) => o.slug));
        }
      } catch {
        if (active) setOpportunities([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [searchParams]);

  const selectedOpps = useMemo(() => {
    return selectedSlugs
      .map((s) => opportunities.find((o) => o.slug === s))
      .filter((o): o is StoredOpportunity => Boolean(o));
  }, [selectedSlugs, opportunities]);

  const updateSlugs = (next: string[]) => {
    setSelectedSlugs(next);
    const qs = next.length > 0 ? `?slugs=${encodeURIComponent(next.join(","))}` : "";
    router.replace(`/compare${qs}`, { scroll: false });
  };

  const handleSwapSlot = (index: number, newSlug: string) => {
    const next = [...selectedSlugs];
    next[index] = newSlug;
    updateSlugs(next);
  };

  const handleAddSlot = () => {
    if (selectedSlugs.length >= 3) return;
    const nextAvailable = opportunities.find((o) => !selectedSlugs.includes(o.slug));
    if (nextAvailable) {
      updateSlugs([...selectedSlugs, nextAvailable.slug]);
    }
  };

  const handleRemoveSlot = (index: number) => {
    if (selectedSlugs.length <= 1) return;
    updateSlugs(selectedSlugs.filter((_, idx) => idx !== index));
  };

  const bestScore = Math.max(...selectedOpps.map((o) => o.opportunityScore), 0);
  const bestConfidence = Math.max(...selectedOpps.map((o) => o.confidenceScore), 0);
  const lowestCost = Math.min(...selectedOpps.map((o) => o.costRange.minMinor), Infinity);
  const fastestMvp = Math.min(...selectedOpps.map((o) => o.timeToMvpWeeks.min), Infinity);

  return (
    <div className="space-y-8 max-w-6xl mx-auto py-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <Link
          href="/opportunities"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Opportunity Feed
        </Link>

        {selectedSlugs.length < 3 && opportunities.length > selectedSlugs.length && (
          <button
            onClick={handleAddSlot}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-medium text-zinc-200 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-indigo-400" />
            <span>Add 3rd Opportunity</span>
          </button>
        )}
      </div>

      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Compare Opportunities
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Side-by-side evaluation of market appeal, evidence confidence, MVP economics, and fastest validation path.
        </p>
      </div>

      {loading ? (
        <div className="p-12 text-center rounded-2xl bg-zinc-900/40 border border-zinc-800 text-sm text-zinc-400">
          Loading live opportunities for comparison...
        </div>
      ) : selectedOpps.length === 0 ? (
        <div className="p-12 text-center rounded-2xl bg-zinc-900/40 border border-zinc-800 space-y-3">
          <p className="text-sm text-zinc-400">No published opportunities available to compare yet.</p>
          <Link
            href="/opportunities"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold"
          >
            Browse Opportunities <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="border border-zinc-800 rounded-2xl overflow-x-auto bg-zinc-900/40">
          <table className="w-full text-left text-sm min-w-[680px]">
            <thead className="bg-zinc-950 border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="p-4 w-48 align-top text-xs font-mono uppercase tracking-wider text-zinc-500">
                  Attribute
                </th>
                {selectedOpps.map((op, idx) => (
                  <th key={`${op.slug}-${idx}`} className="p-4 align-top">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={op.slug}
                          onChange={(e) => handleSwapSlot(idx, e.target.value)}
                          className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-indigo-500"
                        >
                          {opportunities.map((opt) => (
                            <option key={opt.slug} value={opt.slug}>
                              {opt.title}
                            </option>
                          ))}
                        </select>
                        {selectedOpps.length > 1 && (
                          <button
                            onClick={() => handleRemoveSlot(idx)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-colors shrink-0"
                            title="Remove from comparison"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <Link
                        href={`/opportunities/${op.slug}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-400 hover:text-indigo-300"
                      >
                        Open Full Blueprint <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 text-zinc-300 text-xs sm:text-sm">
              <tr>
                <td className="p-4 font-medium text-zinc-400">Verification Status</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4">
                    {op.publicationQualityStatus === "VERIFIED" ? (
                      <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded">
                        <ShieldCheck className="w-3.5 h-3.5" /> Verified ({op.signalsCount} signals)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-mono text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
                        <HelpCircle className="w-3.5 h-3.5" /> Early Hypothesis ({op.signalsCount} signals)
                      </span>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-zinc-400">Opportunity Score</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4">
                    <div className="flex items-center gap-2">
                      <ScoreBadge score={op.opportunityScore} />
                      {selectedOpps.length > 1 && op.opportunityScore === bestScore && (
                        <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5">
                          <Sparkles className="w-2.5 h-2.5" /> Top
                        </span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-zinc-400">Evidence Confidence</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4">
                    <div className="max-w-[200px] space-y-1">
                      <ConfidenceMeter confidence={op.confidenceScore} />
                      {selectedOpps.length > 1 && op.confidenceScore === bestConfidence && (
                        <span className="text-[10px] font-mono text-emerald-400">Highest confidence</span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-zinc-400">Industry Vertical</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4 font-mono text-xs text-zinc-200">
                    {op.industry}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-zinc-400">Economic Buyer</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4 font-semibold text-white">
                    {op.buyer.replace("[Assumption] Inferred Buyer: ", "")}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-zinc-400">Est. MVP Build Cost</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4 font-mono">
                    <span
                      className={
                        selectedOpps.length > 1 && op.costRange.minMinor === lowestCost
                          ? "text-emerald-400 font-semibold"
                          : "text-zinc-200"
                      }
                    >
                      {formatMoneyRange(op.costRange)}
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-zinc-400">Time to MVP</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4 font-mono">
                    <span
                      className={
                        selectedOpps.length > 1 && op.timeToMvpWeeks.min === fastestMvp
                          ? "text-emerald-400 font-semibold"
                          : "text-zinc-200"
                      }
                    >
                      {op.timeToMvpWeeks.min}–{op.timeToMvpWeeks.max} weeks
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-zinc-400">Proposed Product</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4 text-xs text-zinc-300 leading-relaxed">
                    {op.proposedProduct || op.narrowMvpScope?.[0] || op.summary}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-zinc-400">Next Validation Step</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4 text-xs text-amber-300/90 leading-relaxed">
                    {op.recommendedExperiment || "Interview 5 target buyers to validate willingness to pay."}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-4 font-medium text-zinc-400">Primary Risk / Gap</td>
                {selectedOpps.map((op) => (
                  <td key={op.slug} className="p-4 text-xs text-zinc-400 leading-relaxed">
                    {op.majorRisks?.[0] || "Direct buyer willingness-to-pay validation required."}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
