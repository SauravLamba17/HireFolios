"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const POLL_MS = 5000;

/**
 * Keeps a server-rendered page live: listens to /api/live (Server-Sent Events, tenant-scoped pings) and
 * re-renders on each change. While the stream is down it polls every 5 s; EventSource reconnects by itself.
 */
export function LiveRefresh({ quiet = false }: { quiet?: boolean }) {
  const router = useRouter();
  const [live, setLive] = useState(false);
  const [down, setDown] = useState(false); // the server did not answer (not just "not connected yet")
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const refresh = () => {
      if (pending.current) return;
      pending.current = setTimeout(() => {
        pending.current = null;
        router.refresh();
      }, 250); // several changes in a burst → one refresh
    };
    const es = new EventSource("/api/live");
    es.addEventListener("ready", () => {
      setLive(true);
      setDown(false);
      refresh(); // catch up on anything missed while disconnected
    });
    es.addEventListener("change", refresh);
    es.onerror = () => setLive(false);
    // QA-021: refresh only when the server answers. A refresh that fails makes the browser load the page itself, and
    // while the server is down that is Chrome's "This site can't be reached" (on the lobby TV, in front of candidates).
    const poll = setInterval(() => {
      if (es.readyState === EventSource.OPEN) return;
      fetch("/api/health", { cache: "no-store" })
        .then(() => {
          setDown(false); // any answer (even 503) means the server is reachable again
          router.refresh();
        })
        .catch(() => setDown(true));
    }, POLL_MS);
    return () => {
      es.close();
      clearInterval(poll);
      if (pending.current) clearTimeout(pending.current);
    };
  }, [router]);

  if (quiet)
    return down ? (
      <span role="status" className="fixed right-4 bottom-4 rounded-lg bg-amber-100 px-4 py-2 text-xl text-amber-950 shadow" data-testid="reconnecting">
        Reconnecting…
      </span>
    ) : null;
  return (
    <span role="status" className={`inline-flex items-center gap-2 text-sm ${live ? "text-green-800" : "text-amber-800"}`}>
      <span aria-hidden="true" className={`size-2.5 rounded-full ${live ? "bg-green-600" : "bg-amber-500"}`} />
      {live ? "Live" : down ? "Reconnecting… the server is not answering" : "Reconnecting… updating every 5 s"}
    </span>
  );
}
