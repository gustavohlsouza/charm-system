import { z } from "zod";
import type { CharmData } from "./types";
const color = z.enum(["terracotta", "sage", "rose", "gold", "blue"]);
const id = z.string().min(1);
const schema = z.object({
  management: z.object({
    purchaseOrders: z.array(z.object({ id, supplierId: id, productId: id, quantity: z.number().positive(),
      unitCost: z.number().nonnegative(), date: z.string(), expectedDate: z.string(),
      status: z.enum(["aberto","recebido","cancelado"]), receivedAt: z.string().optional() })).optional(),
    commissionClosings: z.array(z.object({ id, start: z.string(), end: z.string(), closedAt: z.string(),
      actor: z.string(), balances: z.record(z.string(), z.number()) })).optional(),
    loyalty: z.object({
      pointsPerTenReais: z.number().nonnegative(), cashbackPercent: z.number().min(0).max(100),
      pointsForVoucher: z.number().int().positive(), voucherValue: z.number().positive(),
      awards: z.array(z.object({ id, clientId: id, kind: z.enum(["cashback","pontos"]),
        amount: z.number().positive(), points: z.number().nonnegative(), date: z.string(), saleId: id,
        appointmentId: id.optional() })),
    }).optional(),
    commerce: z.object({
      sales: z.array(z.object({ id, clientId: id, kind: z.enum(["pacote", "vale"]),
        label: z.string(), serviceId: id.optional(), units: z.number().positive(),
        amount: z.number().positive(), date: z.string(), expiresAt: z.string().optional() })),
      uses: z.array(z.object({ id, saleId: id, appointmentId: id, units: z.number().positive(),
        amount: z.number().positive(), date: z.string() })),
      rewards: z.array(z.object({ id, clientId: id, visits: z.number().int().positive(),
        reason: z.string().min(1), date: z.string() })),
    }).optional(),
    monthlyGoal: z.number().nonnegative(),
    professionalGoals: z.record(z.string(), z.number().nonnegative()),
    weeklyGoal: z.number().nonnegative().optional(),
    professionalWeeklyGoals: z.record(z.string(), z.number().nonnegative()).optional(),
    reconciliations: z.array(z.object({ id, date: z.string(), method: z.string(),
      expected: z.number().nonnegative(), actual: z.number().nonnegative(), reference: z.string(),
      actor: z.string(), createdAt: z.string() })).optional(),
    discountApprovalPercent: z.number().min(0).max(100).optional(),
    tasks: z.array(z.object({ id, title: z.string(), professionalId: z.string(), dueDate: z.string(),
      status: z.enum(["aberta","concluida"]), notes: z.string(), completedAt: z.string().optional() })).optional(),
    plans: z.array(z.object({
      id, type: z.enum(["pagar", "receber"]), description: z.string(), amount: z.number().positive(),
      dueDate: z.string(), status: z.enum(["aberto", "quitado"]), settledAt: z.string().optional(),
      category: z.enum(["fixa", "variavel"]).optional(), repeatMonthly: z.boolean().optional(),
    })),
    closings: z.array(z.object({
      id, date: z.string(), savedAt: z.string(), actor: z.string(),
      income: z.number(), expenses: z.number(), commissions: z.number(), pending: z.number(),
      discounts: z.number(), completed: z.number(), payments: z.record(z.string(), z.number()),
      countedPayments: z.record(z.string(), z.number().nonnegative()).optional(),
    })),
  }).optional(),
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
      photoUrl: z.string().url().optional(),
      photoConsent: z.boolean().optional(),
      marketingConsent: z.boolean().optional(),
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
      serviceIds: z.array(z.string()).optional(),
      priceByService: z.record(z.string(), z.number().nonnegative()).optional(),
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
      returnDays: z.number().int().positive().optional(),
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
      commissionSplit: z.array(z.object({ professionalId: id, percent: z.number().min(0).max(100) })).optional(),
      requests: z.array(z.object({ id, kind: z.enum(["desconto","estorno"]), amount: z.number().positive(),
        reason: z.string().min(1), status: z.enum(["pendente","aprovado","recusado"]), requestedBy: z.string(),
        requestedAt: z.string(), reviewedBy: z.string().optional(), reviewedAt: z.string().optional(),
        commissionAdjustment: z.number().nonnegative().optional() })).optional(),
      commissionLines: z.array(z.object({
        serviceId: id, serviceName: z.string(), baseValue: z.number().nonnegative(),
        adjustedValue: z.number().nonnegative(), rate: z.number().min(0).max(100), commission: z.number().nonnegative(),
      })).optional(),
      discountReason: z.string().optional(),
      financialProcessed: z.boolean().optional(),
      visitStage: z.enum(["aguardando", "atendimento", "pagamento"]).optional(),
      visitStageAt: z.string().optional(),
      startedAt: z.string().optional(),
      endedAt: z.string().optional(),
      resourceIds: z.array(id).optional(),
      seriesId: id.optional(),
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
        operatorId: id.optional(),
        operatorName: z.string().optional(),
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
  professionalBonuses: z.array(z.object({
    id, professionalId: id, date: z.string(), amount: z.number().positive(),
    reason: z.string().trim().min(1).max(240), createdAt: z.string(),
  })).default([]),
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
    resources: z.array(z.object({ id, name: z.string().min(1), active: z.boolean() })).optional(),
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
