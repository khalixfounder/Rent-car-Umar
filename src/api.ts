import type { Collection, Company, Me, PublicCar, Store, User } from "./types";

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { credentials: "same-origin", headers: { "Content-Type": "application/json" }, ...init });
  } catch {
    throw new ApiError("Server bilan aloqa yo‘q. Internetni tekshiring.", 0, "NETWORK");
  }
  const body = await response.json().catch(() => null) as { data: T; error?: { code: string; message: string } } | null;
  if (!response.ok || !body) throw new ApiError(body?.error?.message ?? "Serverda xatolik yuz berdi.", response.status, body?.error?.code ?? "SERVER_ERROR");
  return body.data;
}

const post = <T>(path: string, body: unknown = {}, method = "POST") => request<T>(path, { method, body: JSON.stringify(body) });

export type PublicOrder = { name: string; phone: string; carId: string; startAt: string; endAt: string; zone: string; note?: string; website?: string; promo?: string };
export type TelegramSettings = { ready: boolean; hasToken: boolean; bot?: string; chats: string[]; digestHour: number; newOrders: boolean; digest: boolean; alerts: boolean; backups: boolean; lastError?: string; lastSentAt?: string };
export type SmsSettings = { ready: boolean; hasPassword: boolean; email?: string; from: string; onConfirm: boolean; reminder: boolean; confirmText: string; reminderText: string; lastError?: string };

export const api = {
  me: () => request<Me | null>("/api/me"),
  login: (phone: string, password: string) => post<Me>("/api/login", { phone, password }),
  logout: () => post<boolean>("/api/logout"),
  store: () => request<Partial<Store>>("/api/admin/store"),
  save: <T extends { id?: string }>(collection: Collection, item: T) => post<T & { id: string }>(`/api/admin/c/${collection}`, item),
  deleteCar: (id: string) => request<boolean>(`/api/admin/c/cars/${id}`, { method: "DELETE" }),
  deleteSiteCar: (id: string) => request<boolean>(`/api/admin/c/siteCars/${id}`, { method: "DELETE" }),
  deleteModel: (id: string) => request<boolean>(`/api/admin/c/models/${id}`, { method: "DELETE" }),
  createUser: (user: Partial<User> & { password: string }) => post<User>("/api/admin/users", user),
  updateUser: (id: string, patch: Partial<User> & { password?: string }) => post<User>(`/api/admin/users/${id}`, patch, "PATCH"),
  changePassword: (current: string, next: string) => post<boolean>("/api/me/password", { current, next }),
  forgotPassword: (phone: string) => post<boolean>("/api/password/forgot", { phone }),
  resetPassword: (phone: string, code: string, password: string) => post<boolean>("/api/password/reset", { phone, code, password }),
  mailSettings: () => request<{ user: string; to: string; ready: boolean }>("/api/admin/mail"),
  saveMail: (mail: { user: string; to: string; pass?: string }) => post<boolean>("/api/admin/mail", mail),
  testMail: () => post<boolean>("/api/admin/mail/test"),
  clearDemo: () => post<boolean>("/api/admin/demo/clear"),
  backups: () => request<{ count: number; last: string | null; keep: number }>("/api/admin/backups"),
  telegram: () => request<TelegramSettings>("/api/admin/telegram"),
  saveTelegram: (settings: Partial<TelegramSettings> & { token?: string }) => post<boolean>("/api/admin/telegram", settings),
  telegramChats: () => post<{ id: string; title: string }[]>("/api/admin/telegram/chats"),
  telegramTest: () => post<boolean>("/api/admin/telegram/test"),
  telegramDigest: () => post<boolean>("/api/admin/telegram/digest"),
  sms: () => request<SmsSettings>("/api/admin/sms"),
  saveSms: (settings: Partial<SmsSettings> & { password?: string }) => post<boolean>("/api/admin/sms", settings),
  smsTest: (phone: string) => post<boolean>("/api/admin/sms/test", { phone }),
  uploadPhoto: (data: string) => post<{ id: string }>("/api/admin/photos", { data }),
  checkPromo: (code: string) => post<{ code: string; kind: "percent" | "amount"; value: number }>("/api/public/promo", { code }),
  publicCars: () => request<PublicCar[]>("/api/public/cars"),
  publicCompany: () => request<Company | null>("/api/public/company"),
  publicOrder: (order: PublicOrder) => post<{ id: string }>("/api/public/orders", order),
};
