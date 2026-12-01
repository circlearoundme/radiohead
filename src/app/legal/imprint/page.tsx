import { ContentPage } from "@/components/content-page";

export const metadata = { title: "Imprint — PrintHub" };

export default function ImprintPage() {
  return (
    <ContentPage kicker="Legal" title="Imprint">
      <p>PrintHub GmbH (placeholder)</p>
      <p>
        Example Street 1<br />
        1010 Vienna, Austria<br />
        Email: hello@printhub.example
      </p>
      <p>
        Place the real company name, registered address, commercial register
        number, VAT ID and managing directors here before going live. Austrian
        law (ECG §5) requires this information on a reachable page.
      </p>
    </ContentPage>
  );
}
