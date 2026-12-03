import { ContentPage } from "@/components/content-page";
import { getServerDict } from "@/i18n/server";


export const metadata = { title: "Privacy — PrintHub" };

export default async function PrivacyPage() {
  const { dict } = await getServerDict();
  return (
    <ContentPage kicker={dict.content.legal.privacy.kicker} title={dict.content.legal.privacy.title}>
      <p>
        We process only the data needed to produce and ship your order: contact
        data, the artwork you upload, and payment references from Stripe.
      </p>
      <p>
        Authentication runs on Supabase, payments on Stripe, and transactional
        email on Resend. We never send marketing email. Order files stay in a
        private bucket and are only reachable through short-lived signed links.
      </p>
      <h2 className="font-display text-xl font-bold text-foreground">Cookies</h2>
      <p>
        Only functional cookies are used: the <code>locale</code> cookie
        remembers your language, and Supabase sets session cookies when you
        sign in. There are no tracking or advertising cookies and no third-party
        analytics.
      </p>
      <p>
        You can request export or deletion of your data at any time via
        privacy@printhub.example. This text is a placeholder for legal review
        and must be checked by a qualified lawyer before the shop accepts real
        consumer orders.
      </p>
    </ContentPage>
  );
}
