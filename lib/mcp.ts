import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { createResourceServer, type ApiScope, type ResourceServer } from "@pontive/server/resource-server";
import { principalOf, withToolScopes } from "@pontive/server/resource-server/mcp";
import * as z from "zod";

import { findOrder, formatAmount, listOrders, normalizeOrderId, refundOrder, type Order } from "@/lib/orders";

/**
 * The MCP server on `/mcp`: the approvals demo.
 *
 * A user connects their own Claude to it. `list_orders` answers for any token
 * holding `orders:read`. `refund_order` needs `orders:refund`, and when the
 * instance's approval rule gates that scope for the calling client, Pontive
 * puts it in the token's `approval_scopes`: `withToolScopes` then asks Pontive
 * before the handler runs, and answers with a tool error naming the approval
 * page until the user approves. Claude's next call goes through.
 */

/**
 * The API's scopes and the tool each one covers. The API registered in Pontive
 * must have these scope keys, and the tool names are what `tools/call` sends.
 */
export const ORDER_SCOPES: ApiScope[] = [
  {
    key: "orders:read",
    description: "See your demo orders",
    tools: [{ name: "list_orders", title: "List orders", read_only: true }],
  },
  {
    key: "orders:refund",
    description: "Refund your demo orders",
    tools: [{ name: "refund_order", title: "Refund an order", destructive: true }],
  },
];

/** Anything with request headers: a `Request`'s, or `headers()` in a server component. */
interface HeaderSource {
  get(name: string): string | null;
}

/**
 * The API identifier tokens for `/mcp` must carry. `PONTIVE_MCP_RESOURCE` when
 * set; otherwise this app's public origin plus `/mcp`. The app runs behind a
 * load balancer that ends TLS, so the scheme is the one X-Forwarded-Proto
 * names, and the host is the Host header the load balancer passes on.
 */
export function mcpResource(headers: HeaderSource): string {
  const configured = process.env.PONTIVE_MCP_RESOURCE?.trim();
  if (configured) return configured;

  const forwarded = headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  const proto = forwarded === "http" || forwarded === "https" ? forwarded : "https";
  const host = headers.get("host") ?? "localhost";
  return new URL("/mcp", `${proto}://${host}`).href;
}

// One resource server per identifier, so the signing keys it fetches are
// cached across requests. A handful at most: without PONTIVE_MCP_RESOURCE the
// identifier comes from the Host header, which the caller chooses.
const MAX_SERVERS = 4;
const servers = new Map<string, ResourceServer>();

/**
 * The resource server for `resource`. Everything is read from the environment
 * when the first request needs it, never while the app builds:
 *
 * - `PONTIVE_AUTH_HOST`: the issuer tokens come from, the instance's auth host.
 * - `PONTIVE_SECRET_KEY`: the credential the approval gate asks Pontive with
 *   (`sys:authz:check`). Without it a gated call is refused as
 *   `approval_unavailable`: letting it through would make the rule optional.
 * - `PONTIVE_MCP_API_ID`: the registered API's `api_…` id, which the gate is
 *   checked on.
 * - `NEXT_PUBLIC_PONTIVE_API_BASE_URL`: the management API, beside which the
 *   SDK finds the authz host.
 */
export function resourceServer(resource: string): ResourceServer {
  const existing = servers.get(resource);
  if (existing) return existing;

  const authHost = process.env.PONTIVE_AUTH_HOST?.trim();
  if (!authHost) throw new Error("PONTIVE_AUTH_HOST is not set: /mcp has no issuer to accept tokens from");

  const secretKey = process.env.PONTIVE_SECRET_KEY?.trim();
  const apiId = process.env.PONTIVE_MCP_API_ID?.trim();
  const managementUrl = process.env.NEXT_PUBLIC_PONTIVE_API_BASE_URL?.trim();

  const rs = createResourceServer({
    issuer: `https://${authHost}`,
    resource,
    scopes: ORDER_SCOPES,
    resourceName: "Pontive Next.js demo orders",
    ...(secretKey
      ? {
          approvals: {
            credential: secretKey,
            ...(managementUrl ? { managementUrl } : {}),
            ...(apiId ? { apiId } : {}),
            summary: {
              refund_order: ({ arguments: args, principal }) => refundSummary(principal.sub, args.order_id),
            },
          },
        }
      : {}),
  });

  if (servers.size >= MAX_SERVERS) servers.delete(servers.keys().next().value!);
  servers.set(resource, rs);
  return rs;
}

/** What the approver reads: "Refund order #1002, $250.00". */
function refundSummary(userId: string, orderId: unknown): string {
  const order = findOrder(userId, orderId);
  return order
    ? `Refund order #${order.id}, ${formatAmount(order.amountCents)}`
    : `Refund order #${normalizeOrderId(orderId)}`;
}

/**
 * The user the call is for: the token's subject. For a token an agent holds
 * for a user that is the user, and the agent's narrower authority is what the
 * scope and approval gates in `withToolScopes` hold it to.
 */
function userOf(info: AuthInfo | undefined): string {
  const principal = principalOf(info);
  if (!principal) throw new Error("no verified Pontive principal on this call");
  return principal.sub;
}

function describe(order: Order): string {
  const line = `#${order.id} ${order.item}, ${formatAmount(order.amountCents)}`;
  if (order.status !== "refunded") return `${line}: paid`;
  return `${line}: refunded ${order.refundedAt}${order.refundReason ? `, reason: ${order.refundReason}` : ""}`;
}

const text = (value: string, isError = false) => ({
  content: [{ type: "text" as const, text: value }],
  ...(isError ? { isError: true } : {}),
});

/**
 * A fresh MCP server with the two tools, for one request: the endpoint is
 * stateless. Wrapped before the tools are registered, which is what holds
 * each handler to its scope and its approval gate.
 */
export function ordersMcpServer(rs: ResourceServer): McpServer {
  const server = withToolScopes(new McpServer({ name: "pontive-next-demo", version: "1.0.0" }), rs);

  server.registerTool(
    "list_orders",
    {
      title: "List orders",
      description: "List the signed-in user's demo orders: number, item, amount, and whether each is paid or refunded.",
      annotations: { readOnlyHint: true },
    },
    async (extra) => text(listOrders(userOf(extra.authInfo)).map(describe).join("\n")),
  );

  server.registerTool(
    "refund_order",
    {
      title: "Refund an order",
      description:
        "Refund one of the signed-in user's demo orders. The refund may need the user's approval first: the " +
        "result then names a link where they approve it, which they can also do on the demo app's Approvals page. " +
        "Show them the link; once they have approved, call this tool again with exactly the same arguments.",
      inputSchema: {
        order_id: z.string().describe('The order number, for example "1002".'),
        reason: z.string().max(200).optional().describe("Why the order is refunded."),
      },
      annotations: { destructiveHint: true },
    },
    async ({ order_id, reason }, extra) => {
      const result = refundOrder(userOf(extra.authInfo), order_id, reason);
      switch (result.outcome) {
        case "not_found":
          return text(`There is no order #${result.orderId}. list_orders shows the user's orders.`, true);
        case "already_refunded":
          return text(`Order #${result.order.id} is already refunded, since ${result.order.refundedAt}. Nothing changed.`);
        case "refunded":
          return text(`Refunded order #${result.order.id}, ${result.order.item}, ${formatAmount(result.order.amountCents)}.`);
      }
    },
  );

  return server;
}
