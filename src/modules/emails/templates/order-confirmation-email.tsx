import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

export function OrderConfirmationEmail({
  orderId,
  productName,
  totalFormatted,
  trackUrl,
}: {
  orderId: string;
  productName: string;
  totalFormatted: string;
  trackUrl: string;
}) {
  return (
    <Html>
      <Head />
      <Preview>Order confirmed — {productName}</Preview>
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
            Order confirmed<span style={{ color: "#ff6a00" }}>.</span>
          </Heading>
          <Text style={{ color: "#6e6a60", fontSize: 15, margin: "0 0 8px" }}>
            Thanks for your order. {productName} ({orderId.slice(0, 8)}) is
            booked for a total of {totalFormatted}, including VAT.
          </Text>
          <Text style={{ color: "#6e6a60", fontSize: 15, margin: "0 0 24px" }}>
            Your card has been authorized but nothing is charged yet. We will
            upload a production proof for your approval, and only when you
            approve does the payment go through.
          </Text>
          <Section>
            <Button
              href={trackUrl}
              style={{
                background: "#14120e",
                color: "#faf9f5",
                padding: "12px 24px",
                fontSize: 15,
                fontWeight: 600,
                borderRadius: 0,
              }}
            >
              Track your order
            </Button>
          </Section>
          <Text style={{ color: "#9b968a", fontSize: 13, margin: "24px 0 0" }}>
            PrintHub · transactional email, no marketing.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
