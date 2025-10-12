export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      events: {
        Row: {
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
          status: "draft" | "published" | "confirmed" | "closed";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          city?: string;
          date: string;
          category: "Sport" | "Concert" | "City-Trip";
          image_url?: string | null;
          description?: string | null;
          min_to_confirm: number;
          max_seats: number;
          base_price: number;
          status?: "draft" | "published" | "confirmed" | "closed";
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["events"]["Insert"]>;
      };
      event_transports: {
        Row: {
          id: string;
          event_id: string;
          key: string;
          label: string;
          price: number;
        };
        Insert: {
          id?: string;
          event_id: string;
          key: string;
          label: string;
          price: number;
        };
        Update: Partial<Database["public"]["Tables"]["event_transports"]["Insert"]>;
      };
      pickup_points: {
        Row: {
          id: string;
          event_id: string;
          key: string;
          label: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          key: string;
          label: string;
        };
        Update: Partial<Database["public"]["Tables"]["pickup_points"]["Insert"]>;
      };
      event_addons: {
        Row: {
          id: string;
          event_id: string;
          key: string;
          label: string;
          price: number;
        };
        Insert: {
          id?: string;
          event_id: string;
          key: string;
          label: string;
          price: number;
        };
        Update: Partial<Database["public"]["Tables"]["event_addons"]["Insert"]>;
      };
      pre_registrations: {
        Row: {
          id: string;
          event_id: string;
          email: string;
          full_name: string | null;
          plan: "event_only" | "transport_only" | "pack";
          transport_key: string | null;
          pickup_key: string | null;
          qty: number;
          selected_addons: Json;
          estimated_total: number;
          status: "pending" | "invited_to_pay" | "paid" | "cancelled";
          payment_intent_id: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          email: string;
          full_name?: string | null;
          plan: "event_only" | "transport_only" | "pack";
          transport_key?: string | null;
          pickup_key?: string | null;
          qty: number;
          selected_addons?: Json;
          estimated_total?: number;
          status?: "pending" | "invited_to_pay" | "paid" | "cancelled";
          payment_intent_id?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["pre_registrations"]["Insert"]>;
      };
    };
    Views: never;
    Functions: never;
    Enums: never;
  };
}
