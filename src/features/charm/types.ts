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
  photoUrl?: string;
  photoConsent?: boolean;
  marketingConsent?: boolean;
}
export interface Professional {
  id: string;
  name: string;
  specialty: string;
  phone: string;
  color: Color;
  commission: number;
  commissionByService?: Record<string, number>;
  serviceIds?: string[];
  priceByService?: Record<string, number>;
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
  returnDays?: number;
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
  operatorId?: string;
  operatorName?: string;
  movements: CashMovement[];
}
export interface CommissionLine {
  serviceId: string;
  serviceName: string;
  baseValue: number;
  adjustedValue: number;
  rate: number;
  commission: number;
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
  commissionLines?: CommissionLine[];
  commissionSplit?: { professionalId: string; percent: number }[];
  requests?: CommandRequest[];
  discountReason?: string;
  financialProcessed?: boolean;
  receiptIssuedAt?: string;
  visitStage?: "aguardando" | "atendimento" | "pagamento";
  visitStageAt?: string;
  startedAt?: string;
  endedAt?: string;
  resourceIds?: string[];
  seriesId?: string;
  payments?: AppointmentPayment[];
  professionalId: string;
  date: string;
  time: string;
  duration: number;
  price: number;
  status: Status;
  notes: string;
}
export interface CommandRequest {
  id: string;
  kind: "desconto" | "estorno";
  amount: number;
  reason: string;
  status: "pendente" | "aprovado" | "recusado";
  requestedBy: string;
  requestedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  commissionAdjustment?: number;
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
export interface ProfessionalBonus {
  id: string;
  professionalId: string;
  date: string;
  amount: number;
  reason: string;
  createdAt: string;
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
  resources?: SalonResource[];
}
export interface SalonResource { id: string; name: string; active: boolean }
export interface PurchaseOrder {
  id: string; supplierId: string; productId: string; quantity: number; unitCost: number;
  date: string; expectedDate: string; status: "aberto" | "recebido" | "cancelado"; receivedAt?: string;
}
export interface CommissionClosing {
  id: string; start: string; end: string; closedAt: string; actor: string;
  balances: Record<string, number>;
}
export interface ManagementPlan {
  id: string;
  type: "pagar" | "receber";
  description: string;
  amount: number;
  dueDate: string;
  status: "aberto" | "quitado";
  settledAt?: string;
  category?: "fixa" | "variavel";
  repeatMonthly?: boolean;
}
export interface DailyClosing {
  id: string;
  date: string;
  savedAt: string;
  actor: string;
  income: number;
  expenses: number;
  commissions: number;
  pending: number;
  discounts: number;
  completed: number;
  payments: Record<string, number>;
  countedPayments?: Record<string, number>;
}
export interface ManagementData {
  purchaseOrders?: PurchaseOrder[];
  commissionClosings?: CommissionClosing[];
  loyalty?: LoyaltyProgram;
  monthlyGoal: number;
  professionalGoals: Record<string, number>;
  weeklyGoal?: number;
  professionalWeeklyGoals?: Record<string, number>;
  plans: ManagementPlan[];
  closings: DailyClosing[];
  commerce?: CommerceData;
  reconciliations?: PaymentReconciliation[];
  discountApprovalPercent?: number;
  tasks?: SalonTask[];
}
export interface LoyaltyProgram {
  pointsPerTenReais: number;
  cashbackPercent: number;
  pointsForVoucher: number;
  voucherValue: number;
  awards: LoyaltyAward[];
}
export interface LoyaltyAward {
  id: string;
  clientId: string;
  kind: "cashback" | "pontos";
  amount: number;
  points: number;
  date: string;
  saleId: string;
  appointmentId?: string;
}
export interface SalonTask {
  id: string;
  title: string;
  professionalId: string;
  dueDate: string;
  status: "aberta" | "concluida";
  notes: string;
  completedAt?: string;
}
export interface PaymentReconciliation {
  id: string;
  date: string;
  method: string;
  expected: number;
  actual: number;
  reference: string;
  actor: string;
  createdAt: string;
}
export interface PrepaidSale {
  id: string;
  clientId: string;
  kind: "pacote" | "vale";
  label: string;
  serviceId?: string;
  units: number;
  amount: number;
  date: string;
  expiresAt?: string;
}
export interface CreditUse {
  id: string;
  saleId: string;
  appointmentId: string;
  units: number;
  amount: number;
  date: string;
}
export interface LoyaltyReward {
  id: string;
  clientId: string;
  visits: number;
  reason: string;
  date: string;
}
export interface CommerceData {
  sales: PrepaidSale[];
  uses: CreditUse[];
  rewards: LoyaltyReward[];
}
export interface CharmData {
  management?: ManagementData;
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
  professionalBonuses?: ProfessionalBonus[];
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
  appointmentView?: "booking" | "command" | "payment";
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
