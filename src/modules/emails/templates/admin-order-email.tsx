import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Text,
} from "@react-email/components";
import { formatNumber } from "@/i18n/format";

export function AdminOrderPlacedEmail({
  orderId,
  productName,
  quantity,
  totalFormatted,
  buyerEmail,
}: {
  orderId: string;
  productName: string;
  quantity: number;
  totalFormatted: string;
  buyerEmail: string | null;
}) {
  return (
    <Html>
      <Head />
      <Preview>New order {orderId.slice(0, 8)}</Preview>
      <Body style={{ backgroundColor: "#faf9f5", margin: 0, padding: 24 }}>
        <Container
          style={{
            background: "#ffffff",
            border: "1px solid #e7e3d9",
            padding: "32px 40px",
            maxWidth: 480,
          }}
        >
          <Heading style={{ fontSize: 24, margin: "0 0 16px" }}>
            New order placed
          </Heading>
          <Text style={{ color: "#6e6a60", fontSize: 15, margin: "0 0 8px" }}>
            {productName} × {formatNumber(quantity, "en")} · {totalFormatted}
          </Text>
          <Text style={{ color: "#6e6a60", fontSize: 15, margin: "0 0 8px" }}>
            Order {orderId.slice(0, 8)} · customer:{" "}
            {buyerEmail ?? "unknown"}
          </Text>
          <Text style={{ color: "#6e6a60", fontSize: 13 }}>
            The order is awaiting payment in the admin panel. This is an
            internal notification for the PrintHub team.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
