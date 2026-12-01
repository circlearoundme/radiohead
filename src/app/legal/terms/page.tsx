import { ContentPage } from "@/components/content-page";

export const metadata = { title: "Terms — PrintHub" };

export default function TermsPage() {
  return (
    <ContentPage kicker="Legal" title="Production and cancellation terms">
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
        unavoidable and are not a defect. Have the legal review replace this
        page with the final terms before going live.
      </p>
    </ContentPage>
  );
}
