"use client";

import { PontiveProvider } from "./pontkit";

/**
 * `domain` is a PATH, not a hostname — `/__pontive`, which `next.config.mjs`
 * rewrites onto the auth server. That is the whole point of the integration:
 * the browser only ever talks to this app's own origin, so the cookies the auth
 * server sets are first-party and survive `SameSite=Lax`.
 *
 * Every value here is public. The auth server's real hostname is `PONTIVE_AUTH_HOST`,
 * which is read in next.config.mjs at build time and never shipped to the
 * browser. The SDK is not passed: `<PontiveProvider>` injects `Auth` from
 * `@pontive/oidc-client` itself.
 *
 * `apiBaseUrl` is the management API the account widgets call for organization
 * routes; it must be absolute, since the auth proxy forwards the auth domain's
 * routes, not the API host's. The user's own `/v1/me` is the auth domain's and
 * goes through `/__pontive` with a me token.
 */
/**
 * `scope` is what sign-in asks for, and it replaces the default
 * `openid email profile`, so those stay listed.
 *
 * `offline_access pontive:me:read pontive:me:manage` let the account widgets
 * (the account menu, account settings, the organization switcher) draw a me
 * token, which every `/v1/me` route on the auth domain takes (pontive-spec
 * api-route-review D48): the app must allow all three and have refresh tokens
 * on, or the sign-in is refused. The app's own access token is refused there.
 *
 * The three `pontive:org:member:*`
 * scopes let `<MemberManagement>` on /members draw a management-API token
 * (pontive-spec 41): the app must be allowed them ("Organization member
 * management for end users" on the app), refresh tokens must be on, and the
 * user's organization roles still decide what each person can do. They never
 * ride on the app's own access token, so the server routes here never see them.
 *
 * `pontive:billing:read` and `pontive:billing:pay` do the same for
 * `<Checkout>` and `<BillingPortal>` on /billing (billing-svc
 * docs/m17-design.md, P70): the app must be allowed them, and the same refresh
 * gives their management token. They are not cut by roles: billing decides
 * each route for the Customer it resolves.
 */
const SCOPE = [
  "openid email profile offline_access",
  "pontive:me:read pontive:me:manage",
  "pontive:org:member:read pontive:org:member:manage pontive:org:member:invite",
  "pontive:billing:read pontive:billing:pay",
].join(" ");

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <PontiveProvider
      domain={process.env.NEXT_PUBLIC_PONTIVE_AUTH_DOMAIN!}
      appId={process.env.NEXT_PUBLIC_PONTIVE_APP_ID!}
      apiBaseUrl={process.env.NEXT_PUBLIC_PONTIVE_API_BASE_URL!}
      signinUrl="/signin"
      signupUrl="/signup"
      signinRedirectUrl="/"
      scope={SCOPE}
    >
      {children}
    </PontiveProvider>
  );
}
