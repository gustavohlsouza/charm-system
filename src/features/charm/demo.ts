import type { CharmData, Appointment } from "./types";
import { localDay, parseDay } from "./logic";
export function createDemo(today = "2026-12-02"): CharmData {
  const date = parseDay(today);
  const offset = (n: number) => {
    const next = new Date(date);
    next.setDate(date.getDate() + n);
    return localDay(next);
  };
  const data: CharmData = {
    salon: {
      name: "Charm",
      phone: "(11) 0000-0000",
      address: "Rua das Camélias, 120 · São Paulo, SP",
      tagline: "Beleza com cuidado, todos os dias.",
    },
    clients: [
      {
        id: "c1",
        name: "Marina Oliveira",
        phone: "(11) 90000-1001",
        email: "marina@example.com",
        birthday: "1993-04-12",
        notes: "Prefere produtos sem perfume.",
      },
      {
        id: "c2",
        name: "Isabela Costa",
        phone: "(11) 90000-1002",
        email: "isabela@example.com",
        birthday: "1990-08-23",
        notes: "Gosta de tons naturais nas unhas.",
      },
      {
        id: "c3",
        name: "Camila Santos",
        phone: "(11) 90000-1003",
        email: "camila@example.com",
        birthday: "1988-12-14",
        notes: "",
      },
      {
        id: "c4",
        name: "Juliana Almeida",
        phone: "(11) 90000-1004",
        email: "juliana@example.com",
        birthday: "1995-01-05",
        notes: "Cliente desde março.",
      },
      {
        id: "c5",
        name: "Beatriz Lima",
        phone: "(11) 90000-1005",
        email: "beatriz@example.com",
        birthday: "1992-11-18",
        notes: "",
      },
      {
        id: "c6",
        name: "Fernanda Rocha",
        phone: "(11) 90000-1006",
        email: "fernanda@example.com",
        birthday: "1986-06-30",
        notes: "",
      },
      {
        id: "c7",
        name: "Ana Paula Martins",
        phone: "(11) 90000-1007",
        email: "ana@example.com",
        birthday: "1991-09-09",
        notes: "",
      },
      {
        id: "c8",
        name: "Larissa Ribeiro",
        phone: "(11) 90000-1008",
        email: "larissa@example.com",
        birthday: "1998-02-20",
        notes: "",
      },
    ],
    professionals: [
      {
        id: "p1",
        name: "Sofia Mendes",
        specialty: "Cabeleireira",
        phone: "(11) 90000-2001",
        color: "terracotta",
        commission: 35,
        active: true,
      },
      {
        id: "p2",
        name: "Luiza Ferreira",
        specialty: "Nail designer",
        phone: "(11) 90000-2002",
        color: "sage",
        commission: 40,
        active: true,
      },
      {
        id: "p3",
        name: "Helena Souza",
        specialty: "Esteticista",
        phone: "(11) 90000-2003",
        color: "rose",
        commission: 30,
        active: true,
      },
      {
        id: "p4",
        name: "Clara Nunes",
        specialty: "Maquiadora",
        phone: "(11) 90000-2004",
        color: "gold",
        commission: 35,
        active: true,
      },
    ],
    services: [
      {
        id: "s1",
        name: "Corte & escova",
        category: "cabelo",
        duration: 60,
        price: 150,
        color: "terracotta",
        active: true,
      },
      {
        id: "s2",
        name: "Manicure",
        category: "unhas",
        duration: 45,
        price: 55,
        color: "sage",
        active: true,
      },
      {
        id: "s3",
        name: "Coloração",
        category: "cabelo",
        duration: 120,
        price: 280,
        color: "terracotta",
        active: true,
      },
      {
        id: "s4",
        name: "Limpeza de pele",
        category: "estética",
        duration: 60,
        price: 180,
        color: "rose",
        active: true,
      },
      {
        id: "s5",
        name: "Design de sobrancelhas",
        category: "estética",
        duration: 30,
        price: 65,
        color: "rose",
        active: true,
      },
      {
        id: "s6",
        name: "Maquiagem social",
        category: "maquiagem",
        duration: 60,
        price: 220,
        color: "gold",
        active: true,
      },
      {
        id: "s7",
        name: "Pedicure",
        category: "unhas",
        duration: 45,
        price: 65,
        color: "sage",
        active: true,
      },
      {
        id: "s8",
        name: "Hidratação capilar",
        category: "cabelo",
        duration: 60,
        price: 120,
        color: "blue",
        active: true,
      },
    ],
    appointments: [],
    transactions: [],
  };
  const current: Appointment[] = [
    {
      id: "a1",
      clientId: "c1",
      serviceId: "s1",
      professionalId: "p1",
      date: today,
      time: "09:00",
      duration: 60,
      price: 150,
      status: "concluido",
      notes: "",
    },
    {
      id: "a2",
      clientId: "c2",
      serviceId: "s2",
      professionalId: "p2",
      date: today,
      time: "09:30",
      duration: 45,
      price: 55,
      status: "concluido",
      notes: "",
    },
    {
      id: "a3",
      clientId: "c3",
      serviceId: "s4",
      professionalId: "p3",
      date: today,
      time: "10:00",
      duration: 60,
      price: 180,
      status: "confirmado",
      notes: "",
    },
    {
      id: "a4",
      clientId: "c4",
      serviceId: "s3",
      professionalId: "p1",
      date: today,
      time: "10:30",
      duration: 120,
      price: 280,
      status: "confirmado",
      notes: "Tonalidade castanho natural.",
    },
    {
      id: "a5",
      clientId: "c5",
      serviceId: "s2",
      professionalId: "p2",
      date: today,
      time: "11:00",
      duration: 45,
      price: 55,
      status: "pendente",
      notes: "",
    },
    {
      id: "a6",
      clientId: "c6",
      serviceId: "s6",
      professionalId: "p4",
      date: today,
      time: "13:00",
      duration: 60,
      price: 220,
      status: "confirmado",
      notes: "",
    },
    {
      id: "a7",
      clientId: "c7",
      serviceId: "s8",
      professionalId: "p1",
      date: today,
      time: "14:00",
      duration: 60,
      price: 120,
      status: "confirmado",
      notes: "",
    },
    {
      id: "a8",
      clientId: "c8",
      serviceId: "s7",
      professionalId: "p2",
      date: today,
      time: "14:30",
      duration: 45,
      price: 65,
      status: "pendente",
      notes: "",
    },
  ];
  const history: Appointment[] = [];
  for (let i = 1; i <= 25; i++) {
    const service = data.services[i % data.services.length];
    if (!service) continue;
    history.push({
      id: `history-${i}`,
      clientId: `c${(i % 8) + 1}`,
      serviceId: service.id,
      professionalId:
        service.category === "unhas"
          ? "p2"
          : service.category === "estética"
            ? "p3"
            : service.category === "maquiagem"
              ? "p4"
              : "p1",
      date: offset(-Math.ceil(i / 2)),
      time: i % 2 ? "09:00" : "14:00",
      duration: service.duration,
      price: service.price,
      status: "concluido",
      notes: "",
    });
  }
  const future = current
    .slice(2, 6)
    .map((a, i) => ({
      ...a,
      id: `future-${i}`,
      date: offset(i < 2 ? 1 : 2),
      status: "confirmado" as const,
    }));
  data.appointments = [...history, ...current, ...future];
  data.transactions = [...history, ...current.filter((a) => a.status === "concluido")].map((a) => ({
    id: `income-${a.id}`,
    type: "entrada",
    description: `${data.services.find((s) => s.id === a.serviceId)?.name} · ${data.clients.find((c) => c.id === a.clientId)?.name}`,
    category: "Serviços",
    amount: a.price,
    date: a.date,
    payment: "Pix",
    appointmentId: a.id,
  }));
  data.transactions.push(
    {
      id: "e1",
      type: "despesa",
      description: "Reposição de produtos",
      category: "Produtos",
      amount: 320,
      date: today,
      payment: "Cartão de débito",
    },
    {
      id: "e2",
      type: "despesa",
      description: "Aluguel do salão",
      category: "Aluguel",
      amount: 1800,
      date: offset(-5),
      payment: "Transferência",
    },
    {
      id: "e3",
      type: "despesa",
      description: "Energia e água",
      category: "Contas",
      amount: 245,
      date: offset(-3),
      payment: "Pix",
    },
  );
  return data;
}
