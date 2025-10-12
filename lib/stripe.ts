import Stripe from "stripe";

let stripeClient: Stripe | null = null;

export function getStripeClient() {
  if (!stripeClient) {
    const apiKey = process.env.STRIPE_SECRET_KEY;
    if (!apiKey) {
      throw new Error("Stripe secret key is not configured");
    }
    stripeClient = new Stripe(apiKey, {
      apiVersion: "2024-06-20"
    });
  }
  return stripeClient;
}
