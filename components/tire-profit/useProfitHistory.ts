"use client";

import { useEffect, useMemo, useState } from "react";
import { applyAdditions, type AddedFile } from "@/lib/tire-profit/Services/integrate";
import type { ProfitHistory } from "@/lib/tire-profit/Models/daily";

export function useProfitHistory(additions: AddedFile[] = []) {
  const [history, setHistory] = useState<ProfitHistory | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancel = false;
    setLoading(true);
    fetch("/api/tire-profit/history", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load archives.");
        if (!cancel) setHistory(body);
      })
      .catch((err) => {
        if (!cancel) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const view = useMemo(() => (history ? applyAdditions(history, additions) : null), [history, additions]);
  return { view, error, loading };
}
