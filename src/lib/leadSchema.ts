// Shared zod schemas — the single source of truth for lead validation.
// Imported by BOTH the client island (QuoteForm.tsx) and the server API routes,
// so this file MUST stay client-safe: zod only, no server-only imports, no env access.
import { z } from "zod";

const zip = z.string().regex(/^\d{5}$/, "Enter a 5-digit ZIP");

export const vehicleType = z.enum(["car", "suv", "truck", "boat"]);

export const shipmentSchema = z.object({
  originZip: zip,
  destinationZip: zip,
  vehicleType,
  shipDate: z.string().min(1, "Choose a date"),
});

export const contactSchema = z.object({
  fullName: z.string().min(2, "Enter your name"),
  email: z.string().email("Enter a valid email"),
  phone: z.string().min(7, "Enter a valid phone"),
});

export const leadSchema = shipmentSchema.merge(contactSchema);

export const postSchema = leadSchema.extend({
  pingId: z.string().min(1),
});

export type Shipment = z.infer<typeof shipmentSchema>;
export type Contact = z.infer<typeof contactSchema>;
export type Lead = z.infer<typeof leadSchema>;
export type LeadForm = z.infer<typeof leadSchema>;
