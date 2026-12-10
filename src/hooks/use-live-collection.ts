"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const DEFAULT_STALE_MS = 45_000;

/**
 * Client collection that stays fresh without hard reloads — without spamming the server.
 * - Seeds from SSR (instant first paint)
 * - Refetches only after mutations, or when tab becomes visible and data is stale
 * - Supports optimistic upsert/remove
 */
export function useLiveCollection<T extends { id: string }>(
  initialItems: T[],
  fetcher: () => Promise<T[] | null>,
  options?: { staleMs?: number },
) {
  const staleMs = options?.staleMs ?? DEFAULT_STALE_MS;
  const [items, setItems] = useState<T[]>(initialItems);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const lastFetchAt = useRef(Date.now());
  const inFlight = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async (force = false) => {
    if (!force && Date.now() - lastFetchAt.current < staleMs) return;
    if (inFlight.current) return inFlight.current;

    const run = (async () => {
      try {
        const next = await fetcherRef.current();
        if (next) {
          setItems(next);
          lastFetchAt.current = Date.now();
        }
      } catch {
        // Keep current UI if refresh fails.
      } finally {
        inFlight.current = null;
      }
    })();

    inFlight.current = run;
    return run;
  }, [staleMs]);

  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "visible") {
        void refresh(false);
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [refresh]);

  function upsert(item: T) {
    setItems((prev) => {
      const idx = prev.findIndex((row) => row.id === item.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = item;
        return next;
      }
      return [...prev, item];
    });
    lastFetchAt.current = Date.now();
  }

  function remove(id: string) {
    setItems((prev) => prev.filter((row) => row.id !== id));
    lastFetchAt.current = Date.now();
  }

  function replaceAll(next: T[]) {
    setItems(next);
    lastFetchAt.current = Date.now();
  }

  return {
    items,
    setItems,
    refresh: () => refresh(true),
    upsert,
    remove,
    replaceAll,
  };
}
