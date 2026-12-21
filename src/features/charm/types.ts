export type Status = "pendente" | "confirmado" | "concluido" | "cancelado" | "faltou";
export type Color = "terracotta" | "sage" | "rose" | "gold" | "blue";
export type ServiceCategory = "cabelo" | "unhas" | "estética" | "maquiagem" | "outros";
export interface Client {
  id: string;
  name: string;
  phone: string;
  email: string;
  birthday: string;
  notes: string;
  allergies?: string;
  preferences?: string;
  colorFormula?: string;
}
export interface Professional {
  id: string;
  name: string;
  specialty: string;
  phone: string;
  color: Color;
  commission: number;
  commissionByService?: Record<string, number>;
  availability?: {
    days: number[];
    start: string;
    end: string;
    breakStart?: string;
    breakEnd?: string;
    blockedDates: string[];
    dateOverrides?: { date: string; start: string; end: string }[];
  };
  active: boolean;
}
export interface Service {
  id: string;
  name: string;
  category: ServiceCategory;
  duration: number;
  price: number;
  color: Color;
  active: boolean;
  productUsage?: CommandProductItem[];
}
export interface AppointmentPayment {
  method: string;
  amount: number;
}
export interface CommandProductItem {
  productId: string;
  quantity: number;
  unitPrice: number;
}
export interface CommandHistoryEntry {
  id: string;
  date: string;
  description: string;
}
export interface CashMovement {
  id: string;
  type: "entrada" | "saida";
  amount: number;
  note: string;
  time: string;
  appointmentId?: string;
}
export interface CashSession {
  id: string;
  openedAt: string;
  openingBalance: number;
  closedAt?: string;
  closingBalance?: number;
  status: "aberto" | "fechado";
  movements: CashMovement[];
}
export interface Appointment {
  id: string;
  clientId: string;
  serviceId: string;
  serviceIds?: string[];
  servicePrices?: number[];
  products?: CommandProductItem[];
  discount?: number;
  surcharge?: number;
  history?: CommandHistoryEntry[];
  stockProcessed?: boolean;
  serviceUsage?: CommandProductItem[];
  commissionAmount?: number;
  financialProcessed?: boolean;
  receiptIssuedAt?: string;
  payments?: AppointmentPayment[];
  professionalId: string;
  date: string;
  time: string;
  duration: number;
  price: number;
  status: Status;
  notes: string;
}
export interface Transaction {
  id: string;
  type: "entrada" | "despesa";
  description: string;
  category: string;
  amount: number;
  date: string;
  payment: string;
  appointmentId?: string;
  professionalId?: string;
  commissionPeriodStart?: string;
  commissionPeriodEnd?: string;
}
export interface CommissionPayment {
  id: string;
  professionalId: string;
  amount: number;
  date: string;
  periodStart: string;
  periodEnd: string;
  note: string;
}
export interface Product {
  id: string;
  name: string;
  category: string;
  quantity: number;
  minimum: number;
  cost: number;
  price: number;
}
export interface StockMovement {
  id: string;
  productId: string;
  type: "entrada" | "saida";
  quantity: number;
  date: string;
  reason: string;
}
export interface Supplier {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
}
export interface ProductPurchase {
  id: string;
  supplierId: string;
  productId: string;
  quantity: number;
  unitCost: number;
  total: number;
  date: string;
  payment: string;
}
export interface WaitingClient {
  id: string;
  clientId: string;
  serviceId: string;
  preferredDate: string;
  notes: string;
  createdAt: string;
}
export interface Salon {
  name: string;
  phone: string;
  address: string;
  tagline: string;
  serviceCatalogVersion?: number;
}
export interface CharmData {
  clients: Client[];
  professionals: Professional[];
  services: Service[];
  appointments: Appointment[];
  transactions: Transaction[];
  products: Product[];
  stockMovements: StockMovement[];
  cashSessions: CashSession[];
  suppliers: Supplier[];
  purchases: ProductPurchase[];
  commissionPayments: CommissionPayment[];
  auditLog: AuditEntry[];
  waitingList: WaitingClient[];
  salon: Salon;
}
export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  areas: string[];
  details?: import("./business-history").HistoryDetails;
}
export type EditorKind = "appointment" | "client" | "professional" | "service" | "transaction";
export interface EditorState {
  kind: EditorKind;
  id?: string;
  focusField?: "date";
  forceSingle?: boolean;
  date?: string;
  time?: string;
  clientId?: string;
  serviceId?: string;
  professionalId?: string;
}
export type AppointmentSaveResult =
  | { kind: "conflict"; appointment: Appointment; clientName: string }
  | { kind: "error"; message: string }
  | null;
