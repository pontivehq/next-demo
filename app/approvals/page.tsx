import Link from "next/link";
import { SignedIn, SignedOut } from "@/components/pontkit";
import { ApprovalsInbox } from "@/components/approvals-inbox";

export default function ApprovalsPage() {
  return (
    <div className="pv-container pv-page">
      <div className="pv-page__head">
        <span className="pv-kicker">Approvals</span>
        <h1>Approvals</h1>
        <p>
          Requests waiting for your decision: a client such as Claude asked to
          do something an approval rule says a person must approve first.
          Review one to approve or deny it. Once you approve, the client&apos;s
          next try goes through.
        </p>
      </div>

      <SignedIn>
        <ApprovalsInbox />
      </SignedIn>

      <SignedOut>
        <div className="pv-empty">
          <h3>Nothing to show yet</h3>
          <p>Sign in to see the requests waiting for your approval.</p>
          <Link
            href={`/signin?redirect_url=${encodeURIComponent("/approvals")}`}
            className="pv-btn pv-btn--primary"
          >
            Sign in
          </Link>
        </div>
      </SignedOut>
    </div>
  );
}
