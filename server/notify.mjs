import { appendFileSync } from "node:fs";

/** Telegram Bot API and Eskiz SMS. Both can be redirected to a file for tests. */

const TELEGRAM_API = process.env.TELEGRAM_API || "https://api.telegram.org";
const ESKIZ_API = process.env.ESKIZ_API || "https://notify.eskiz.uz/api";

const capture = (file, entry) => appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);

export class NotifyError extends Error {}

async function telegramCall(token, method, payload) {
  const response = await fetch(`${TELEGRAM_API}/bot${token}/${method}`, payload instanceof FormData
    ? { method: "POST", body: payload, signal: AbortSignal.timeout(20_000) }
    : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(15_000) });
  const body = await response.json().catch(() => null);
  if (!body?.ok) throw new NotifyError(body?.description || `Telegram javob bermadi (${response.status})`);
  return body.result;
}

export async function telegramCheck(token) {
  if (process.env.TELEGRAM_CAPTURE) return { username: "test_bot" };
  return telegramCall(token, "getMe", {});
}

/** Chats that wrote to the bot recently, so the owner does not have to look up chat IDs. */
export async function telegramChats(token) {
  if (process.env.TELEGRAM_CAPTURE) return [];
  const updates = await telegramCall(token, "getUpdates", { limit: 100 });
  const chats = new Map();
  for (const update of updates) {
    const chat = (update.message ?? update.channel_post ?? update.my_chat_member ?? update.edited_message)?.chat;
    if (chat) chats.set(String(chat.id), { id: String(chat.id), title: chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(" ") || chat.username || String(chat.id) });
  }
  return [...chats.values()];
}

export async function telegramSend(config, text) {
  if (!config?.token || !config.chats?.length) return false;
  if (process.env.TELEGRAM_CAPTURE) {
    for (const chat of config.chats) capture(process.env.TELEGRAM_CAPTURE, { kind: "message", chat, text });
    return true;
  }
  const failures = [];
  for (const chat of config.chats) {
    try {
      await telegramCall(config.token, "sendMessage", { chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true });
    } catch (error) {
      failures.push(`${chat}: ${error.message}`);
    }
  }
  if (failures.length === config.chats.length) throw new NotifyError(failures.join("; "));
  return true;
}

export async function telegramDocument(config, name, content, caption) {
  if (!config?.token || !config.chats?.length) return false;
  if (process.env.TELEGRAM_CAPTURE) {
    for (const chat of config.chats) capture(process.env.TELEGRAM_CAPTURE, { kind: "document", chat, name, size: content.length, caption });
    return true;
  }
  for (const chat of config.chats) {
    const form = new FormData();
    form.set("chat_id", chat);
    form.set("caption", caption);
    form.set("document", new Blob([content], { type: "application/json" }), name);
    await telegramCall(config.token, "sendDocument", form);
  }
  return true;
}

/** Uzbek mobile number in the 998XXXXXXXXX form Eskiz expects. */
export const smsPhone = (phone) => {
  const digits = String(phone ?? "").replace(/\D/g, "");
  const local = digits.slice(-9);
  return local.length === 9 ? `998${local}` : null;
};

async function eskizToken(config, fresh = false) {
  const age = Date.now() - (config.tokenAt ?? 0);
  if (!fresh && config.token && age < 25 * 86_400_000) return config.token;
  const form = new FormData();
  form.set("email", config.email);
  form.set("password", config.password);
  const response = await fetch(`${ESKIZ_API}/auth/login`, { method: "POST", body: form, signal: AbortSignal.timeout(15_000) });
  const body = await response.json().catch(() => null);
  const token = body?.data?.token;
  if (!response.ok || !token) throw new NotifyError(body?.message || "Eskiz login yoki parol noto‘g‘ri");
  config.token = token;
  config.tokenAt = Date.now();
  return token;
}

export async function smsSend(config, phone, message) {
  const to = smsPhone(phone);
  if (!to) throw new NotifyError("Telefon raqami noto‘g‘ri");
  if (process.env.SMS_CAPTURE) {
    capture(process.env.SMS_CAPTURE, { to, message, from: config?.from || "4546" });
    return true;
  }
  if (!config?.email || !config.password) throw new NotifyError("SMS sozlanmagan");
  const send = async (token) => {
    const form = new FormData();
    form.set("mobile_phone", to);
    form.set("message", message);
    form.set("from", config.from || "4546");
    return fetch(`${ESKIZ_API}/message/sms/send`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(15_000) });
  };
  let response = await send(await eskizToken(config));
  if (response.status === 401) response = await send(await eskizToken(config, true));
  const body = await response.json().catch(() => null);
  if (!response.ok || (body?.status && !["waiting", "success", "ok"].includes(String(body.status).toLowerCase()))) {
    throw new NotifyError(body?.message || `SMS yuborilmadi (${response.status})`);
  }
  return true;
}

/** Fills {placeholders} in a template. Unknown ones are left as they are. */
export const fillTemplate = (template, values) => String(template ?? "").replace(/\{(\w+)\}/g, (all, key) => (values[key] ?? all));
