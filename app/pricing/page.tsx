import { PricingTable } from "@/components/pontkit";

/**
 * The instance's public plans, signed in or out (billing-svc P130).
 *
 * `<PricingTable>` reads `GET {api}/v1/billing/packages/public` with the
 * instance in `X-Pontive-Instance-ID` and no credential, so it needs no
 * sign-in. It sits in the app's `<PontiveProvider>` like every other widget, which
 * gives it the instance's theme and words. Its Content Security Policy is in
 * next.config.mjs.
 *
 * Each plan's button is a link to /billing with the plan's key and the
 * frequency shown, where checkout opens with that plan chosen. Signed out,
 * /billing asks for a sign-in first and comes back with the query kept.
 */
const INSTANCE_ID = process.env.NEXT_PUBLIC_PONTIVE_INSTANCE_ID ?? "";
const API_BASE_URL = process.env.NEXT_PUBLIC_PONTIVE_API_BASE_URL ?? "";
const CTA_HREF = "/billing?plan={package}&frequency={frequency}";

export default function PricingPage() {
  return (
    <div className="pv-container pv-page">
      <div className="pv-page__head">
        <span className="pv-kicker">Pricing</span>
        <h1>Pricing</h1>
        <p>
          The plans this instance offers, read from its public catalog with no
          sign-in. Choose one to buy it on the Billing page.
        </p>
      </div>

      {INSTANCE_ID ? (
        <PricingTable
          instanceId={INSTANCE_ID}
          apiBaseUrl={API_BASE_URL || undefined}
          region={API_BASE_URL ? undefined : "us"}
          ctaHref={CTA_HREF}
        />
      ) : (
        <div className="pv-empty">
          <h3>No plans to show</h3>
          <p>
            This build sets no{" "}
            <code className="pv-code">NEXT_PUBLIC_PONTIVE_INSTANCE_ID</code>,
            so the pricing table does not know whose plans to show.
          </p>
        </div>
      )}
    </div>
  );
}
