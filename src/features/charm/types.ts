export type Status = "pendente" | "confirmado" | "concluido" | "cancelado";
export type Color = "terracotta" | "sage" | "rose" | "gold" | "blue";
export type ServiceCategory = "cabelo" | "unhas" | "estética" | "maquiagem" | "outros";
export interface Client {
  id: string;
  name: string;
  phone: string;
  email: string;
  birthday: string;
  notes: string;
}
export interface Professional {
  id: string;
  name: string;
  specialty: string;
  phone: string;
  color: Color;
  commission: number;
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
export interface Salon {
  name: string;
  phone: string;
  address: string;
  tagline: string;
}
export interface CharmData {
  clients: Client[];
  professionals: Professional[];
  services: Service[];
  appointments: Appointment[];
  transactions: Transaction[];
  products: Product[];
  stockMovements: StockMovement[];
  salon: Salon;
}
export type EditorKind = "appointment" | "client" | "professional" | "service" | "transaction";
export interface EditorState {
  kind: EditorKind;
  id?: string;
  date?: string;
  time?: string;
  clientId?: string;
  professionalId?: string;
}
export type AppointmentSaveResult =
  | { kind: "conflict"; appointment: Appointment; clientName: string }
  | { kind: "error"; message: string }
  | null;
