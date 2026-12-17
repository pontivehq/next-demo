"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Approvals, useAccountClient } from "@/components/pontkit";

/**
 * `<Approvals>`, the signed-in user's approvals inbox (pontkit-core
 * docs/kit/approvals.md): the requests waiting for their decision, each
 * opened in place to approve or deny. It reads and decides through `/v1/me`
 * with a me token, so it needs `pontive:me:read` and `pontive:me:manage`,
 * which sign-in already asks for (components/providers.tsx).
 *
 * Deciding needs a sign-in from the last 15 minutes. When the session is
 * older, the open request fires `pont-approval-reauthenticate`, which bubbles
 * out of the inbox, and the kit leaves signing in again to the app: here, a
 * sign-out, which stays on the page because the auth endpoints are on this
 * origin, then /signin, which comes back to /approvals.
 */
export function ApprovalsInbox() {
  const client = useAccountClient();
  const router = useRouter();
  const inbox = useRef<HTMLDivElement>(null);
  const [reauthenticate, setReauthenticate] = useState(false);

  useEffect(() => {
    const el = inbox.current;
    if (!el) return;
    const ask = () => setReauthenticate(true);
    el.addEventListener("pont-approval-reauthenticate", ask);
    return () => el.removeEventListener("pont-approval-reauthenticate", ask);
  }, []);

  async function signInAgain() {
    try {
      await client?.signOut();
    } finally {
      router.push(`/signin?redirect_url=${encodeURIComponent("/approvals")}`);
    }
  }

  return (
    <>
      {reauthenticate ? (
        <div className="pv-card pv-session">
          <div className="pv-session__body">
            <h3>Sign in again to decide</h3>
            <p>
              Approving or denying needs a sign-in from the last 15 minutes.
              Sign in again and you come back here.
            </p>
            <button type="button" className="pv-btn pv-btn--primary" onClick={signInAgain}>
              Sign in again
            </button>
          </div>
        </div>
      ) : null}

      <div ref={inbox}>
        <Approvals />
      </div>
    </>
  );
}
