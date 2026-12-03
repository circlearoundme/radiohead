import { ContentPage } from "@/components/content-page";
import { getServerDict } from "@/i18n/server";


export const metadata = { title: "Terms — PrintHub" };

export default async function TermsPage() {
  const { dict } = await getServerDict();
  return (
    <ContentPage kicker={dict.content.legal.terms.kicker} title={dict.content.legal.terms.title}>
      <p>
        Payment is authorized at checkout but only captured when you approve
        the production proof — or automatically after the review window. If a
        job is re-quoted lower, only the new amount is captured and the rest is
        released.
      </p>
      <p>
        Orders can be canceled free of charge until the proof is approved.
        After approval the job enters production and cancellation is no longer
        possible.
      </p>
      <p>
        Color proofs: our prints are produced in CMYK without color-binding
        proof. Slight deviations from the screen display are technically
        unavoidable and are not a defect.
      </p>
      <h2 className="font-display text-xl font-bold text-foreground">Right of withdrawal</h2>
      <p>
        Consumers in the EU have a 14-day withdrawal right for distance
        sales. However, goods produced to your specification — custom-printed
        artwork, your own texts, images and chosen materials — are exempt from
        this right once production starts, provided you acknowledged this when
        ordering (our review step does exactly that). Standard, non-personalized
        products (e.g. unprinted sample stock) may be returned within 14 days of
        delivery.
      </p>
      <h2 className="font-display text-xl font-bold text-foreground">Prices and VAT</h2>
      <p>
        All prices include VAT at the rate shown in the order summary. Business
        customers can request a VAT invoice by providing their VAT ID at
        checkout. The final price is confirmed by the server before payment, and
        nothing is charged before you approve the proof.
      </p>
      <h2 className="font-display text-xl font-bold text-foreground">Dispute resolution</h2>
      <p>
        EU consumers can use the European Commission&apos;s Online Dispute
        Resolution platform. This text is a placeholder for legal review and
        must be checked by a qualified lawyer before the shop accepts real
        consumer orders.
      </p>
    </ContentPage>
  );
}
