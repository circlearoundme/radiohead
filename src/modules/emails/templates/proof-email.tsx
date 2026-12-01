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

export function ProofEmail({
  orderId,
  productName,
  approveUrl,
}: {
  orderId: string;
  productName: string;
  approveUrl: string;
}) {
  return (
    <Html>
      <Head />
      <Preview>Your proof is ready to approve</Preview>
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
            Proof ready for {productName}
          </Heading>
          <Text style={{ color: "#6e6a60", fontSize: 15, margin: "0 0 8px" }}>
            Order {orderId.slice(0, 8)} is authorized on your card but nothing
            has been charged yet. Review the proof and approve it when it looks
            right.
          </Text>
          <Section style={{ margin: "24px 0" }}>
            <Button
              href={approveUrl}
              style={{
                background: "#ff6a00",
                color: "#ffffff",
                padding: "12px 20px",
                borderRadius: 0,
                textDecoration: "none",
                fontSize: 15,
              }}
            >
              Review and approve the proof
            </Button>
          </Section>
          <Text style={{ color: "#6e6a60", fontSize: 13 }}>
            Approving captures the held payment. If you do not respond within a
            few days, the proof is auto-approved. This is a transactional
            email about your order; you never get marketing from us.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export function ConfirmationEmail({
  orderId,
  productName,
}: {
  orderId: string;
  productName: string;
}) {
  return (
    <Html>
      <Head />
      <Preview>Proof approved, production starting</Preview>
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
            Proof approved
          </Heading>
          <Text style={{ color: "#6e6a60", fontSize: 15, margin: "0 0 8px" }}>
            Thank you. The payment for order {orderId.slice(0, 8)} was captured
            and {productName} goes into production. You can follow the status
            in your account.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
