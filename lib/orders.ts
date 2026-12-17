/**
 * The demo's orders: an in-memory store per user id, seeded with three orders
 * the first time a user is seen. `/orders` reads it with the server session's
 * user id, and the MCP tools on `/mcp` with the token's subject, which is the
 * same `user_…` id.
 *
 * The demo runs as one pod, and this state lives in that pod's memory: it
 * resets on every restart or deploy, which is fine for a demo. With more than
 * one replica a refund made on one pod would not show on another, which is why
 * the deployment keeps a single replica.
 *
 * The map hangs off `globalThis` rather than a module variable because Next
 * compiles route handlers and server components separately, and a module they
 * both import can be loaded once for each: the refund `/mcp` makes would then
 * never reach the copy `/orders` reads.
 */

export type OrderStatus = "paid" | "refunded";

export interface Order {
  /** The order number, without the `#`. */
  id: string;
  item: string;
  /** US cents. */
  amountCents: number;
  status: OrderStatus;
  /** RFC 3339, once refunded. */
  refundedAt?: string;
  refundReason?: string;
}

const SEED: readonly Omit<Order, "status">[] = [
  { id: "1001", item: "Starter plan", amountCents: 4_900 },
  { id: "1002", item: "Annual upgrade", amountCents: 25_000 },
  { id: "1003", item: "Team seats", amountCents: 120_000 },
];

const STORE_KEY = Symbol.for("pontive-next-demo.orders");

type Store = Map<string, Order[]>;

function store(): Store {
  const holder = globalThis as typeof globalThis & { [STORE_KEY]?: Store };
  return (holder[STORE_KEY] ??= new Map());
}

/** The user's orders, seeded on first use. */
export function listOrders(userId: string): Order[] {
  const orders = store();
  let mine = orders.get(userId);
  if (!mine) {
    mine = SEED.map((order) => ({ ...order, status: "paid" }));
    orders.set(userId, mine);
  }
  return mine.map((order) => ({ ...order }));
}

/** `"#1002"`, `" 1002 "` and `"1002"` all name order 1002. */
export function normalizeOrderId(value: unknown): string {
  return String(value ?? "")
    .trim()
    .replace(/^#/, "");
}

export function findOrder(userId: string, orderId: unknown): Order | undefined {
  const id = normalizeOrderId(orderId);
  return listOrders(userId).find((order) => order.id === id);
}

export type RefundResult =
  | { outcome: "refunded"; order: Order }
  | { outcome: "already_refunded"; order: Order }
  | { outcome: "not_found"; orderId: string };

/** Marks the order refunded, with the time and the reason. Refunding twice changes nothing. */
export function refundOrder(userId: string, orderId: unknown, reason?: string): RefundResult {
  const id = normalizeOrderId(orderId);
  listOrders(userId);
  const order = store()
    .get(userId)!
    .find((o) => o.id === id);

  if (!order) return { outcome: "not_found", orderId: id };
  if (order.status === "refunded") return { outcome: "already_refunded", order: { ...order } };

  order.status = "refunded";
  order.refundedAt = new Date().toISOString();
  const why = reason?.trim();
  if (why) order.refundReason = why;
  return { outcome: "refunded", order: { ...order } };
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** `$1,200.00`. */
export function formatAmount(cents: number): string {
  return usd.format(cents / 100);
}
