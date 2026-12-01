export type PaymentResult =
  | { status: "paid"; providerRef: string }
  | { status: "pending"; checkoutUrl: string };

export interface PaymentGateway {
  createCheckout(order: {
    id: string;
    totalCents: number;
    currency: string;
  }): Promise<PaymentResult>;
}
