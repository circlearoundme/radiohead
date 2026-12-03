import { ContentPage } from "@/components/content-page";
import { getServerDict } from "@/i18n/server";


export const metadata = { title: "Imprint — PrintHub" };

export default async function ImprintPage() {
  const { dict } = await getServerDict();
  return (
    <ContentPage kicker={dict.content.legal.imprint.kicker} title={dict.content.legal.imprint.title}>
      <p>PrintHub GmbH (placeholder)</p>
      <p>
        Example Street 1<br />
        1010 Vienna, Austria<br />
        Email: hello@printhub.example
      </p>
      <p>
        VAT ID: LT000000000 (placeholder)<br />
        Company code: 000000000 (placeholder)<br />
        Managing director: (placeholder)
      </p>
      <p>
        Place the real company name, registered address, company code, VAT ID
        and managing director here before going live. Lithuanian law requires
        this information on a reachable page for e-commerce sellers, along with
        the supervising authority and any trade-association memberships.
      </p>
    </ContentPage>
  );
}
