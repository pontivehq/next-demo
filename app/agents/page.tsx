import Link from "next/link";
import { headers } from "next/headers";

import { mcpResource } from "@/lib/mcp";

/**
 * How to connect Claude to /mcp. The connector URL is the API identifier the
 * endpoint accepts tokens for, worked out the way the endpoint works it out,
 * so the page always names the one that will verify.
 */
export default async function AgentsPage() {
  const url = mcpResource(await headers());

  return (
    <div className="pv-container pv-container--narrow pv-page">
      <div className="pv-page__head">
        <span className="pv-kicker">Approvals demo</span>
        <h1>Try it with Claude</h1>
        <p>
          This app is also an MCP server. Connect your own Claude to it: Claude
          can list your demo <Link href="/orders" className="pv-prose-link">orders</Link>{" "}
          freely, but a refund waits until you approve it.
        </p>
      </div>

      <ol className="pv-steps">
        <li className="pv-card pv-step">
          <h3>Add the connector</h3>
          <p>
            In claude.ai or Claude Desktop, open the connectors page
            (claude.ai/customize/connectors), choose Add, then Add custom
            connector, and paste the URL. Keep OAuth as the sign-in method.
          </p>
          <p>
            <code className="pv-code">{url}</code>
          </p>
          <p>In Claude Code, add it from a terminal, then run /mcp in Claude Code to sign in:</p>
          <div className="pv-codeblock">
            <pre>
              <code>claude mcp add --transport http pontive-demo {url}</code>
            </pre>
          </div>
        </li>

        <li className="pv-card pv-step">
          <h3>Sign in</h3>
          <p>
            Claude sends you to sign in. Use the account you use on this site,
            and allow Claude to see and refund your orders.
          </p>
        </li>

        <li className="pv-card pv-step">
          <h3>Ask &ldquo;list my orders&rdquo;</h3>
          <p>
            Claude calls <code className="pv-code">list_orders</code> and shows
            #1001, #1002 and #1003. Reading needs no approval.
          </p>
        </li>

        <li className="pv-card pv-step">
          <h3>Ask &ldquo;refund order 1002&rdquo;</h3>
          <p>
            Claude calls <code className="pv-code">refund_order</code>, and the
            refund waits for you: Claude answers with a link to the approval
            page, which reads &ldquo;Refund order #1002, $250.00&rdquo;. Approve
            it there, or in <Link href="/approvals" className="pv-prose-link">Approvals</Link>{" "}
            on this site.
          </p>
        </li>

        <li className="pv-card pv-step">
          <h3>Tell Claude you approved</h3>
          <p>
            Its next try goes through, and{" "}
            <Link href="/orders" className="pv-prose-link">Orders</Link> shows
            #1002 refunded. Asking again says it is already refunded.
          </p>
        </li>
      </ol>
    </div>
  );
}
