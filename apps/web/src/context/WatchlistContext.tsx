"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";

export interface WatchlistEntry {
  id: string;
  opportunityId: string;
  opportunity?: {
    id?: string;
    slug?: string;
    title?: string;
  };
}

interface WatchToggleResult {
  ok: boolean;
  watched: boolean;
  requiresAuth?: boolean;
  upgradeRequired?: boolean;
}

interface WatchlistContextType {
  watches: WatchlistEntry[];
  userTier: string | null;
  loading: boolean;
  getWatchEntry: (opportunityId?: string, opportunitySlug?: string) => WatchlistEntry | undefined;
  toggleWatch: (opportunityId?: string, opportunitySlug?: string) => Promise<WatchToggleResult>;
  refreshWatchlist: () => Promise<void>;
}

const WatchlistContext = createContext<WatchlistContextType | undefined>(undefined);

export function WatchlistProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [watches, setWatches] = useState<WatchlistEntry[]>([]);
  const [userTier, setUserTier] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshWatchlist = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/watchlist", { cache: "no-store" });
      if (res.status === 401) {
        setUserTier("ANONYMOUS");
        setWatches([]);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setUserTier(data.userTier || "FREE");
        setWatches(Array.isArray(data.watches) ? data.watches : []);
      }
    } catch {
      // Ignore network errors on background hydration
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshWatchlist();
  }, [user?.id, refreshWatchlist]);

  const getWatchEntry = useCallback(
    (opportunityId?: string, opportunitySlug?: string) => {
      return watches.find(
        (w) =>
          (opportunityId && w.opportunityId === opportunityId) ||
          (opportunitySlug &&
            (w.opportunity?.slug === opportunitySlug || w.opportunityId === opportunitySlug)),
      );
    },
    [watches],
  );

  const toggleWatch = useCallback(
    async (opportunityId?: string, opportunitySlug?: string): Promise<WatchToggleResult> => {
      if (userTier === "ANONYMOUS" || !userTier) {
        return { ok: false, watched: false, requiresAuth: true };
      }

      const existing = getWatchEntry(opportunityId, opportunitySlug);
      if (existing) {
        try {
          const res = await fetch(`/api/watchlist/${existing.id}`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
          });
          if (res.ok) {
            setWatches((prev) => prev.filter((w) => w.id !== existing.id));
            return { ok: true, watched: false };
          }
        } catch {
          return { ok: false, watched: true };
        }
        return { ok: false, watched: true };
      }

      try {
        const res = await fetch("/api/watchlist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            opportunityId: opportunityId || opportunitySlug,
            radarEnabled: true,
          }),
        });

        if (res.status === 401) {
          setUserTier("ANONYMOUS");
          return { ok: false, watched: false, requiresAuth: true };
        }
        if (res.status === 403) {
          const data = await res.json().catch(() => ({}));
          if (data.upgradeRequired) {
            return { ok: false, watched: false, upgradeRequired: true };
          }
          return { ok: false, watched: false };
        }
        if (res.ok) {
          const data = await res.json();
          const newWatch: WatchlistEntry = data.watch || {
            id: `temp-${Date.now()}`,
            opportunityId: opportunityId || opportunitySlug || "",
            opportunity: { slug: opportunitySlug },
          };
          setWatches((prev) => {
            if (prev.some((w) => w.id === newWatch.id)) return prev;
            return [newWatch, ...prev];
          });
          return { ok: true, watched: true };
        }
      } catch {
        return { ok: false, watched: false };
      }
      return { ok: false, watched: false };
    },
    [userTier, getWatchEntry],
  );

  return (
    <WatchlistContext.Provider
      value={{
        watches,
        userTier,
        loading,
        getWatchEntry,
        toggleWatch,
        refreshWatchlist,
      }}
    >
      {children}
    </WatchlistContext.Provider>
  );
}

export function useWatchlist() {
  const ctx = useContext(WatchlistContext);
  if (!ctx) {
    throw new Error("useWatchlist must be used within a WatchlistProvider");
  }
  return ctx;
}
