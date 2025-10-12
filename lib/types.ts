export type EventStatus = "draft" | "published" | "confirmed" | "closed";
export type PreRegistrationStatus =
  | "pending"
  | "invited_to_pay"
  | "paid"
  | "cancelled";

export type PlanType = "event_only" | "transport_only" | "pack";

export interface EventTransport {
  id: string;
  event_id: string;
  key: "bus" | "train";
  label: string;
  price: number;
}

export interface PickupPoint {
  id: string;
  event_id: string;
  key: string;
  label: string;
}

export interface EventAddon {
  id: string;
  event_id: string;
  key: string;
  label: string;
  price: number;
}

export interface EventRecord {
  id: string;
  title: string;
  city: string;
  date: string;
  category: "Sport" | "Concert" | "City-Trip";
  image_url: string | null;
  description: string | null;
  min_to_confirm: number;
  max_seats: number;
  base_price: number;
  status: EventStatus;
  created_at: string;
  updated_at: string;
  transports?: EventTransport[];
  pickup_points?: PickupPoint[];
  addons?: EventAddon[];
  pre_registration_progress?: number;
  confirmed_seats?: number;
}

export interface PreRegistrationRecord {
  id: string;
  event_id: string;
  email: string;
  full_name: string | null;
  plan: PlanType;
  transport_key: string | null;
  pickup_key: string | null;
  qty: number;
  selected_addons: string[];
  estimated_total: number;
  status: PreRegistrationStatus;
  payment_intent_id: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  event?: EventRecord;
}

export interface PricingBreakdown {
  perPerson: number;
  total: number;
}

export interface PaymentInvitation {
  preRegistrationId: string;
  checkoutUrl: string;
  amount: number;
  email: string;
}
