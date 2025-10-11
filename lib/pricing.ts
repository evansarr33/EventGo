import type { EventAddon, EventRecord, EventTransport, PlanType, PricingBreakdown } from "./types";

export function computePricing(
  event: EventRecord,
  params: {
    plan: PlanType;
    transportKey?: string | null;
    addonKeys?: string[];
    qty: number;
  }
): PricingBreakdown {
  const transport = event.transports?.find((t) => t.key === params.transportKey);
  const addons = (params.addonKeys ?? [])
    .map((key) => event.addons?.find((addon) => addon.key === key))
    .filter((addon): addon is EventAddon => Boolean(addon));

  let perPerson = 0;
  if (params.plan === "event_only") {
    perPerson += event.base_price;
  } else if (params.plan === "transport_only") {
    perPerson += transport?.price ?? 0;
  } else if (params.plan === "pack") {
    perPerson += event.base_price + (transport?.price ?? 0);
  }

  for (const addon of addons) {
    perPerson += addon.price;
  }

  const total = perPerson * params.qty;
  return {
    perPerson,
    total
  };
}

export function seatsReserved(
  preRegistrations: Array<{
    qty: number;
    status: string;
  }>
) {
  return preRegistrations
    .filter((item) => ["pending", "invited_to_pay", "paid"].includes(item.status))
    .reduce((acc, item) => acc + item.qty, 0);
}

export function seatsConfirmed(preRegistrations: Array<{ qty: number; status: string }>) {
  return preRegistrations
    .filter((item) => item.status === "paid")
    .reduce((acc, item) => acc + item.qty, 0);
}
