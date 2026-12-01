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
      <p>
        You can request export or deletion of your data at any time via
        privacy@printhub.example. Have the legal review replace this page with
        the final policy before going live.
      </p>
    </ContentPage>
  );
}
