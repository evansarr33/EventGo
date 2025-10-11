import { z } from "zod";

export const preRegistrationSchema = z
  .object({
  eventId: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  plan: z.enum(["event_only", "transport_only", "pack"]),
  transportKey: z.string().optional().nullable(),
  pickupKey: z.string().optional().nullable(),
  qty: z.number().int().positive().max(100),
  addons: z.array(z.string()).max(10),
  comment: z.string().max(500).optional().nullable(),
  captchaToken: z.string().optional().nullable(),
  consent: z.boolean().refine((value) => value, {
    message: "Le consentement est obligatoire"
  })
  })
  .refine((data) => {
    if (data.plan === "event_only") return true;
    return Boolean(data.transportKey);
  }, "Sélectionnez un transport pour ce plan");

export const eventFormSchema = z.object({
  title: z.string().min(3),
  city: z.string().min(2),
  date: z.string(),
  category: z.enum(["Sport", "Concert", "City-Trip"]),
  imageUrl: z.string().url().nullable(),
  description: z.string().nullable(),
  minToConfirm: z.number().int().positive(),
  maxSeats: z.number().int().positive(),
  basePrice: z.number().nonnegative(),
  status: z.enum(["draft", "published", "confirmed", "closed"]),
  transports: z
    .array(
      z.object({
        id: z.string().optional(),
        key: z.enum(["bus", "train"]),
        label: z.string().min(2),
        price: z.number().nonnegative()
      })
    )
    .max(2),
  pickupPoints: z.array(
    z.object({
      id: z.string().optional(),
      key: z.string().min(1),
      label: z.string().min(2)
    })
  ),
  addons: z.array(
    z.object({
      id: z.string().optional(),
      key: z.string().min(1),
      label: z.string().min(2),
      price: z.number().nonnegative()
    })
  )
});

export const confirmThresholdSchema = z.object({
  deadline: z.string().optional().nullable()
});
