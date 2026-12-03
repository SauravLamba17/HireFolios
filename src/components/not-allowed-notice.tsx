"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** QA-040: a page this role can't use redirects here with ?notAllowed=1; say so instead of a silent jump. */
export function NotAllowedNotice() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  if (params.get("notAllowed") !== "1") return null;
  return (
    <p role="alert" className="alert-error mb-6 flex flex-wrap items-center justify-between gap-3" data-testid="not-allowed">
      <span>That page is not part of your role, so you were brought to your start page. Ask your admin if you need it.</span>
      <button type="button" className="btn btn-secondary h-10" onClick={() => router.replace(path)}>
        Dismiss
      </button>
    </p>
  );
}
