import { z } from "zod";
import type { CharmData } from "./types";
const color = z.enum(["terracotta", "sage", "rose", "gold", "blue"]);
const id = z.string().min(1);
const schema = z.object({
  clients: z.array(
    z.object({
      id,
      name: z.string(),
      phone: z.string(),
      email: z.string(),
      birthday: z.string(),
      notes: z.string(),
      allergies: z.string().optional(),
      preferences: z.string().optional(),
      colorFormula: z.string().optional(),
    }),
  ),
  professionals: z.array(
    z.object({
      id,
      name: z.string(),
      specialty: z.string(),
      phone: z.string(),
      color,
      commission: z.number().min(0).max(100),
      commissionByService: z.record(z.string(), z.number().min(0).max(100)).optional(),
      availability: z
        .object({
          days: z.array(z.number().int().min(0).max(6)),
          start: z.string(),
          end: z.string(),
          breakStart: z.string().optional(),
          breakEnd: z.string().optional(),
          blockedDates: z.array(z.string()),
          dateOverrides: z
            .array(z.object({ date: z.string(), start: z.string(), end: z.string() }))
            .optional(),
        })
        .optional(),
      active: z.boolean(),
    }),
  ),
  services: z.array(
    z.object({
      id,
      name: z.string(),
      category: z.enum(["cabelo", "unhas", "estética", "maquiagem", "outros"]),
      duration: z.number().positive(),
      price: z.number().nonnegative(),
      color,
      active: z.boolean(),
      productUsage: z
        .array(
          z.object({
            productId: id,
            quantity: z.number().positive(),
            unitPrice: z.number().nonnegative(),
          }),
        )
        .optional(),
    }),
  ),
  appointments: z.array(
    z.object({
      id,
      clientId: id,
      professionalId: id,
      serviceId: id,
      serviceIds: z.array(id).optional(),
      servicePrices: z.array(z.number().nonnegative()).optional(),
      products: z
        .array(
          z.object({
            productId: id,
            quantity: z.number().positive(),
            unitPrice: z.number().nonnegative(),
          }),
        )
        .optional(),
      discount: z.number().nonnegative().optional(),
      surcharge: z.number().nonnegative().optional(),
      history: z.array(z.object({ id, date: z.string(), description: z.string() })).optional(),
      stockProcessed: z.boolean().optional(),
      serviceUsage: z
        .array(
          z.object({
            productId: id,
            quantity: z.number().positive(),
            unitPrice: z.number().nonnegative(),
          }),
        )
        .optional(),
      commissionAmount: z.number().nonnegative().optional(),
      financialProcessed: z.boolean().optional(),
      receiptIssuedAt: z.string().optional(),
      payments: z
        .array(z.object({ method: z.string(), amount: z.number().nonnegative() }))
        .optional(),
      date: z.string(),
      time: z.string(),
      duration: z.number().positive(),
      price: z.number().nonnegative(),
      status: z.enum(["pendente", "confirmado", "concluido", "cancelado", "faltou"]),
      notes: z.string(),
    }),
  ),
  transactions: z.array(
    z.object({
      id,
      type: z.enum(["entrada", "despesa"]),
      description: z.string(),
      category: z.string(),
      amount: z.number().positive(),
      date: z.string(),
      payment: z.string(),
      appointmentId: z.string().optional(),
      professionalId: z.string().optional(),
      commissionPeriodStart: z.string().optional(),
      commissionPeriodEnd: z.string().optional(),
    }),
  ),
  products: z
    .array(
      z.object({
        id,
        name: z.string(),
        category: z.string(),
        quantity: z.number().nonnegative(),
        minimum: z.number().nonnegative(),
        cost: z.number().nonnegative(),
        price: z.number().nonnegative(),
      }),
    )
    .default([]),
  stockMovements: z
    .array(
      z.object({
        id,
        productId: id,
        type: z.enum(["entrada", "saida"]),
        quantity: z.number().positive(),
        date: z.string(),
        reason: z.string(),
      }),
    )
    .default([]),
  cashSessions: z
    .array(
      z.object({
        id,
        openedAt: z.string(),
        openingBalance: z.number().nonnegative(),
        closedAt: z.string().optional(),
        closingBalance: z.number().nonnegative().optional(),
        status: z.enum(["aberto", "fechado"]),
        movements: z.array(
          z.object({
            id,
            type: z.enum(["entrada", "saida"]),
            amount: z.number().positive(),
            note: z.string(),
            time: z.string(),
            appointmentId: id.optional(),
          }),
        ),
      }),
    )
    .default([]),
  suppliers: z
    .array(
      z.object({ id, name: z.string(), phone: z.string(), email: z.string(), notes: z.string() }),
    )
    .default([]),
  purchases: z
    .array(
      z.object({
        id,
        supplierId: id,
        productId: id,
        quantity: z.number().positive(),
        unitCost: z.number().nonnegative(),
        total: z.number().nonnegative(),
        date: z.string(),
        payment: z.string(),
      }),
    )
    .default([]),
  commissionPayments: z
    .array(
      z.object({
        id,
        professionalId: id,
        amount: z.number().positive(),
        date: z.string(),
        periodStart: z.string(),
        periodEnd: z.string(),
        note: z.string(),
      }),
    )
    .default([]),
  auditLog: z
    .array(
      z.object({
        id,
        at: z.string(),
        actor: z.string(),
        action: z.string(),
        areas: z.array(z.string()),
        details: z.object({
          role: z.string(), area: z.string(), operation: z.enum(["created", "updated", "removed"]),
          subject: z.string(), reference: z.string().optional(),
          changes: z.array(z.object({ field: z.string(), before: z.string(), after: z.string() })),
        }).optional(),
      }),
    )
    .default([]),
  waitingList: z
    .array(
      z.object({
        id,
        clientId: id,
        serviceId: id,
        preferredDate: z.string(),
        notes: z.string(),
        createdAt: z.string(),
      }),
    )
    .default([]),
  salon: z.object({
    name: z.string(),
    phone: z.string(),
    address: z.string(),
    tagline: z.string(),
    serviceCatalogVersion: z.number().int().nonnegative().optional(),
  }),
});
export function parseCharmData(value: unknown): CharmData {
  return schema.parse(value) as CharmData;
}
export interface DataRepository {
  read(): CharmData | null;
  write(data: CharmData): void;
}
// All browser persistence is behind this interface so a remote adapter can replace it later.
export const localRepository: DataRepository = {
  read() {
    const raw = localStorage.getItem("charm-data-v1");
    if (!raw) return null;
    return schema.parse(JSON.parse(raw)) as CharmData;
  },
  write(data) {
    localStorage.setItem("charm-data-v1", JSON.stringify(data));
  },
};
