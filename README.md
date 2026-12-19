# Pontive Next.js demo

Pontive auth in a Next.js app on Vercel, with the auth endpoints proxied under
the app's own origin.

## What this demonstrates

A browser treats a cookie as first-party only when it comes from the origin the
page is on. An app talking to an auth server on another hostname is cross-site,
so the refresh cookie is a third-party cookie — blocked outright in Safari, and
withheld everywhere for a production instance, whose cookies are `SameSite=Lax`.
The symptom is a sign-in that appears to work and then reports *"no auth flow in
progress"* on the very next request.

The usual fix is a custom domain: a DNS record, a certificate, a verification
step. This app does it with a rewrite instead — the whole integration is three
lines:

```js
// next.config.mjs
import { authProxyRewrites } from "@pontive/nextjs/server";

export default {
  async rewrites() {
    return authProxyRewrites({ authHost: process.env.PONTIVE_AUTH_HOST });
  },
};
```

`/__pontive/auth/v1/*` and `/__pontive/oauth2/*` are now served from this app's own
origin, so every cookie the auth server sets is first-party. The SDK is pointed
at the path rather than the hostname:

```ts
<PontiveProvider env={{ domain: "/__pontive", appId, ... }}>
```

No DNS record, no certificate, no CDN configuration. A rewrite to an external
destination sends the destination's Host upstream, which is what the auth server
needs to resolve which instance it is answering as — so there is no header to
configure and nothing to get wrong.

## Server rendering, and why it is no longer a gotcha

This used to be the hard part. The React bindings declared their component
classes as `class SbProvider extends HTMLElement {}` at module scope, so
importing them on a server threw `ReferenceError: HTMLElement is not defined` —
and `"use client"` was no defence, because Next renders client components on the
server too. Every widget had to be wrapped in `next/dynamic` with `ssr: false`.

Those placeholder classes are gone. `@pontive/react` takes the element
types from `@pontive/pontkit-core` with `import type`, which erases at build,
so there is nothing left to evaluate on a server.

`components/pontkit.tsx` is therefore a plain re-export file now. It keeps
`"use client"` because these are custom elements driven by browser APIs and
there is nothing for a server to do with them beyond rendering the placeholder
they hydrate into — but that is a statement about where they belong, not a
workaround for a crash.

## Reading the session on the server

`/server` is a server component rendered as the signed-in user:

```ts
// lib/pontive.ts
export const pontive = () => pontiveAuth({
  issuer: `https://${process.env.PONTIVE_AUTH_HOST}`,
  clientId: process.env.NEXT_PUBLIC_PONTIVE_APP_ID!,
});

// app/server/page.tsx
const session = await pontive().auth();
```

No client secret, so the SDK runs in browser mode: the widgets sign the user
in and are the only thing that refreshes. Through the `/__pontive` proxy the auth
server keeps an HttpOnly access-token cookie on this origin; `auth()` verifies
it, and `proxy.ts` sends a signed-in page load whose token has lapsed through
the auth server's session handshake and straight back. The server never spends
the refresh token, so refresh-token rotation never sees it spent twice.

`PONTIVE_AUTH_HOST` is read at runtime for this, not only at build.

## Billing

`/billing` shows the kit's billing widgets (beta: they need the instance's
`billing` capability). It lists the billing accounts the signed-in user may
see through the kit's account client (`useAccountClient()`,
`listBillingAccounts()`), offers the current organization's, in a b2c instance
the user's own one-member organization, and any other account billing lists,
and shows:

- `<Checkout>` when that account has no plan, offering the packages in
  `NEXT_PUBLIC_PONTIVE_BILLING_PACKAGES`, with `success-url` and `cancel-url`
  on this origin;
- `<BillingPortal>` when it has one: change package, pay invoices, manage
  payment methods.

An owner of an organization that billing suspended for non-payment opens its
portal with `subject` set to the organization, either from the list (billing
marks it `recovery`) or by its id under "Recover a suspended organization",
and sees only the recovery actions.

The instance has to allow it: the app's Allowed scopes include
`pontive:billing:read` and `pontive:billing:pay` (requested at sign-in in
`components/providers.tsx`), refresh tokens are on (the widgets' management
token comes from a refresh), and the deployed origin is registered on the app.
`/billing` sets the Content Security Policy pontkit-core's
`docs/kit/checkout.md` publishes (`next.config.mjs`).

## Pricing

`/pricing` shows the instance's public plans with `<PricingTable>`, signed in
or out (beta, like the billing widgets). It reads
`GET NEXT_PUBLIC_PONTIVE_API_BASE_URL/v1/billing/packages/public` for
`NEXT_PUBLIC_PONTIVE_INSTANCE_ID` with no credential, inside the app's
`<PontiveProvider>`, so it wears the instance's theme. Each plan's button links to
`/billing?plan={package}&frequency={frequency}`.

`<Checkout>` has no attribute that preselects a plan: it chooses the first
package and frequency of its session, in the order `packages` gives them. So
`/billing` with `?plan=` narrows `packages` to that plan, the chosen frequency
first and the plan's other frequencies from
`NEXT_PUBLIC_PONTIVE_BILLING_PACKAGES` after it. Signed out, its sign-in link
carries the query as `redirect_url`, which `<PontiveProvider>` follows once the user
signs in. `/pricing` sets the policy pontkit-core's `docs/kit/pricing-table.md`
publishes: the billing page's, without Stripe.

## The account widgets and /v1/me

The account menu, account settings and the organization switcher read and
change the signed-in user through `/v1/me` on the auth domain (through
`/__pontive`), and every `/v1/me` route takes a me token, never the app's own
access token (pontive-spec api-route-review D48). The instance has to allow
it: the app's Allowed scopes include `offline_access`, `pontive:me:read` and
`pontive:me:manage` (requested at sign-in in `components/providers.tsx`), and
refresh tokens are on (the me token comes from a refresh). An app that does not
allow a scope the sign-in asks for refuses the sign-in.

## Approvals with Claude (MCP)

This app is also an MCP server, at `/mcp`, that a user connects their own
Claude to: claude.ai, Claude Desktop or Claude Code. `/agents` walks through it.
It shows Pontive's approval rules: Claude lists the user's demo orders freely,
and a refund waits until the user approves it.

- `/mcp` (`app/mcp/route.ts`) is stateless Streamable HTTP: every POST gets a
  new `McpServer` and transport from `@modelcontextprotocol/sdk`.
  `@pontive/server/resource-server` verifies the bearer token for the API
  identifier, and a call without one gets a 401 whose `WWW-Authenticate` names
  `/.well-known/oauth-protected-resource/mcp`, served by the SDK's route
  handlers.
- The tools (`lib/mcp.ts`) are registered on a server wrapped with
  `withToolScopes`, which holds each one to its scope:

  | Tool | Scope | Hint |
  |---|---|---|
  | `list_orders` | `orders:read` | read-only |
  | `refund_order` | `orders:refund` | destructive; takes `order_id` and an optional `reason` |

- The approval rule lives on the instance. When it gates `orders:refund` for
  third-party clients, the token lists that scope in `approval_scopes`, and
  `withToolScopes` asks Pontive before `refund_order` runs, with the summary
  "Refund order #1002, $250.00". Until the user approves, the call is answered
  with a tool error naming the approval page. The user approves there, or in
  the inbox on `/approvals` (`<Approvals>`), and Claude's next call with the
  same arguments goes through. The SDK would rather send the page by URL-mode
  elicitation, but only to a client whose `initialize` declared it, and a
  stateless endpoint's per-request server never sees `initialize` beside a
  tool call: here the tool error is how the link reaches the user.
- `/orders` shows the same orders, read with the server session's user id.
  They live in the pod's memory (`lib/orders.ts`), so the demo runs one
  replica, and they start over on a restart or a deploy.
- `proxy.ts` leaves `/mcp` and `/.well-known` alone, so a bearer call is never
  sent into the session handshake.

The instance needs an API whose identifier is the connector URL
(`https://next.demos.pontive-dev.com/mcp`), with the scopes `orders:read` and
`orders:refund`, third-party clients on, and an approval rule on
`orders:refund`. The server reads these at runtime, never at build:

| Variable | |
|---|---|
| `PONTIVE_SECRET_KEY` | A secret key holding `sys:authz:check`, which the approval gate asks Pontive with. A secret: the server's environment only. Without it a refund that needs approval is refused as `approval_unavailable`. |
| `PONTIVE_MCP_API_ID` | The API's `api_…` id, which the gate is checked on. Without it the same refusal. |
| `PONTIVE_MCP_RESOURCE` | Optional: the API identifier. Default: the request's origin, from `X-Forwarded-Proto` and `Host`, plus `/mcp`. |

The issuer is `PONTIVE_AUTH_HOST`, and the authz host is found beside
`NEXT_PUBLIC_PONTIVE_API_BASE_URL`; the app has both already.

## Running it

```bash
npm install
npm run dev
```

Two things have to be true of the instance this app points at, or sign-in fails
with a 403 before anything interesting happens:

1. **The origin must be registered on the app.** `https://localhost:3000` for
   local development — `npm run dev` serves HTTPS (`--experimental-https`), and
   `http://` would be a different origin — and the deployed URL for Vercel.
   Without it auth-api answers `{"error":{"code":"permission_denied","message":"origin
   is not allowed for this app"}}`.
2. **A `localhost` origin must not be blocked at the edge.** The dev
   deployment's WAF currently refuses any flow-start whose `origin_url` has a
   `localhost` or `127.0.0.1` host, with a CloudFront "Request blocked" page
   rather than a JSON error. Local sign-in cannot work until that rule carries an
   exclusion for `/auth/v1/authflows/*`.

Neither applies to a deployed Vercel URL, which is a real `https` origin.

## Deploying to Vercel

Import the repo; the defaults are correct and no `vercel.json` is needed —
`next.config.mjs` rewrites are honoured as-is. Set these in the project's
environment variables:

| Variable | Value | Reaches the browser |
|---|---|---|
| `PONTIVE_AUTH_HOST` | the auth server's hostname | no — build-time only |
| `NEXT_PUBLIC_PONTIVE_AUTH_DOMAIN` | `/__pontive` | yes |
| `NEXT_PUBLIC_PONTIVE_APP_ID` | the app id | yes |
| `NEXT_PUBLIC_PONTIVE_API_BASE_URL` | the management gateway, e.g. `https://api.us.pontive.com`; the SDK calls it from the browser with the user's bearer token | yes |
| `NEXT_PUBLIC_PONTIVE_INSTANCE_ID` | the instance whose public plans `/pricing` shows (`ins_...`) | yes |
| `NEXT_PUBLIC_PONTIVE_BILLING_PACKAGES` | what `<Checkout>` offers on `/billing`, e.g. `demo_starter:monthly,annual demo_growth:monthly,annual` | yes |

Then register the deployment's URL as an allowed origin on the app. That one
registration governs both surfaces: the auth server's CORS allowlist, and the
management gateway's per-app origin check on every call `<AccountSettings>`
makes with the user's token.

`PONTIVE_AUTH_HOST` is deliberately not `NEXT_PUBLIC_` — the browser never needs the
auth server's real hostname, and keeping it out of the bundle is what makes the
proxy path the only one the app knows about.

## Verifying the proxy

Against a running instance, these two say whether the rewrite and the Host are
both right:

```bash
curl -ik https://localhost:3000/__pontive/auth/v1/apps/$APP_ID/branding.css   # 200 text/css
curl -ik -X POST https://localhost:3000/__pontive/oauth2/token                # 400 grant_type is required
```

A 200 stylesheet means the instance resolved, which only happens if the auth
server received its own hostname as Host. HTML back instead means the rewrite
did not match and Next served the app itself.
