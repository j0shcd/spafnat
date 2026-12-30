import { createContext, useEffect, useState } from "react";
import { DEFAULT_ASSOCIATION, parseAssociation, type Association } from "@/config/association";

export const AssociationContext = createContext<Association>(DEFAULT_ASSOCIATION);

export function usePublicAssociation() {
  const [association, setAssociation] = useState<Association>(DEFAULT_ASSOCIATION);

  useEffect(() => {
    let pending: AbortController | undefined;
    async function refresh() {
      pending?.abort();
      pending = new AbortController();
      const { signal } = pending;
      try {
        const response = await fetch("/api/association", { cache: "no-store", signal });
        if (!response.ok) return;
        const settings = parseAssociation(await response.json());
        if (settings && !signal.aborted) setAssociation(settings);
      } catch {
        // Keep the last valid settings or the bundled defaults until the next focus.
      }
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      pending?.abort();
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return association;
}
