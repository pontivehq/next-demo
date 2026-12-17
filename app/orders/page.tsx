import Link from "next/link";

import { formatAmount, listOrders, type Order } from "@/lib/orders";
import { pontive } from "@/lib/pontive";

// Read per request: the signed-in user's orders, as they are now.
export const dynamic = "force-dynamic";

const when = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

function Status({ order }: { order: Order }) {
  if (order.status === "paid") {
    return (
      <span className="pv-status pv-status--on">
        <span className="pv-status__dot" aria-hidden="true" />
        Paid
      </span>
    );
  }

  return (
    <>
      <span className="pv-status">
        <span className="pv-status__dot" aria-hidden="true" />
        Refunded
      </span>
      <span className="pv-table__detail">
        {order.refundedAt ? `${when.format(new Date(order.refundedAt))} UTC` : null}
        {order.refundReason ? `: ${order.refundReason}` : null}
      </span>
    </>
  );
}

export default async function OrdersPage() {
  const session = await pontive().auth();

  return (
    <div className="pv-container pv-page">
      <div className="pv-page__head">
        <span className="pv-kicker">Approvals demo</span>
        <h1>Orders</h1>
        <p>
          Your demo orders. Claude can list them whenever it likes, but a
          refund waits until you approve it.
        </p>
      </div>

      {session ? (
        <>
          <div className="pv-card pv-orders">
            <table className="pv-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Item</th>
                  <th scope="col" className="pv-table__num">
                    Amount
                  </th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {listOrders(session.user.id).map((order) => (
                  <tr key={order.id}>
                    <td>
                      <code className="pv-code">#{order.id}</code>
                    </td>
                    <td>{order.item}</td>
                    <td className="pv-table__num">{formatAmount(order.amountCents)}</td>
                    <td>
                      <Status order={order} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="pv-orders__hint">
            Ask Claude to list or refund them: <Link href="/agents">Try it with Claude</Link>.
            They live in the demo server&apos;s memory, and start over when it restarts.
          </p>
        </>
      ) : (
        <div className="pv-empty">
          <h3>No session on the server</h3>
          <p>Sign in to see your orders. Everyone starts with the same three.</p>
          <Link href={`/signin?redirect_url=${encodeURIComponent("/orders")}`} className="pv-btn pv-btn--primary">
            Sign in
          </Link>
        </div>
      )}
    </div>
  );
}
