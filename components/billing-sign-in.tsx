"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

/**
 * The billing page's sign-in link, which comes back to /billing with its query
 * kept, so a plan chosen on /pricing is still chosen after signing in.
 *
 * `<PontiveProvider>` sends a user who signs in on /signin to the query's
 * `redirect_url`, on this origin only (pontkit-core docs/kit/provider.md,
 * What the provider does, 4). Suspense in the page, because this reads the
 * query.
 */
export function BillingSignInLink() {
  const params = useSearchParams();
  const query = params.toString();
  const back = query ? `/billing?${query}` : "/billing";

  return (
    <Link
      href={`/signin?redirect_url=${encodeURIComponent(back)}`}
      className="pv-btn pv-btn--primary"
    >
      Sign in
    </Link>
  );
}
