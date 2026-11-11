import type { ModuleKey, PageKey } from "./types";

export const contact = {
  phone: "+998981422444",
  phoneLabel: "+998 98 142 24 44",
  secondPhone: "+998974422444",
  secondPhoneLabel: "+998 97 442 24 44",
  telegram: "@Umar_rent_a_car",
  telegramUrl: "https://t.me/Umar_rent_a_car",
  address: "Toshkent shahri, Shayxontohur tumani, Sebzor 3",
};

export const moduleLabels: Record<ModuleKey, string> = {
  rentals: "Ijaralar",
  crm: "CRM va mijozlar",
  finance: "Moliya",
  expenses: "Qo‘shimcha xarajatlar",
  users: "Foydalanuvchilar",
  hr: "HR va xodimlar",
  cms: "Sayt kontenti",
  telegram: "Telegram bildirishnomalari",
};

export const pageLabels: Record<PageKey, string> = {
  overview: "Boshqaruv paneli",
  site: "Sayt avtomobillari",
  orders: "Buyurtmalar",
  fleet: "Avtopark",
  rentals: "Ijaralar",
  crm: "Mijozlar CRM",
  tasks: "Vazifalar",
  finance: "Moliya",
  expenses: "Xarajatlar",
  hr: "HR va xodimlar",
  users: "Foydalanuvchilar",
  settings: "Sozlamalar",
};
