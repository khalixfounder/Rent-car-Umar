import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "../api";
import type { Car, Collection, Company, Me, ModuleKey, Modules, PageKey, SectionKey, Store } from "../types";

const emptyStore: Store = { siteCars: [], promos: [], models: [], cars: [], bookings: [], customers: [], activities: [], payments: [], charges: [], debts: [], expenses: [], employees: [], leaves: [], settings: [], users: [], audit: [] };

const pageSection: Partial<Record<PageKey, SectionKey>> = {
  overview: "orders", orders: "orders", rentals: "orders", fleet: "fleet", site: "site", crm: "crm", tasks: "crm", finance: "finance", expenses: "expenses", hr: "hr",
};

export type Toast = { id: number; text: string; tone: "ok" | "error" | "live" };

type AdminContextValue = {
  me: Me;
  data: AdminData;
  live: boolean;
  loading: boolean;
  now: number;
  freshOrders: Set<string>;
  modules: Modules | undefined;
  company: Company | undefined;
  toasts: Toast[];
  page: PageKey;
  navigate: (page: PageKey) => void;
  can: (collection: Collection) => boolean;
  canSee: (page: PageKey) => boolean;
  save: <T extends { id?: string }>(collection: Collection, item: T) => Promise<T & { id: string }>;
  reload: () => Promise<void>;
  deleteCar: (id: string) => Promise<void>;
  deleteModel: (id: string) => Promise<void>;
  deleteSiteCar: (id: string) => Promise<void>;
  notify: (text: string, tone?: Toast["tone"]) => void;
  openOrder: (id: string) => void;
  openCustomer: (id: string) => void;
  createOrder: (customerId?: string) => void;
  orderId: string | null;
  customerId: string | null;
  orderForm: { customerId?: string } | null;
  assigning: { bookingId: string; confirm: boolean } | null;
  startAssign: (bookingId: string, confirm: boolean) => void;
  stopAssign: () => void;
  closeOrder: () => void;
  closeCustomer: () => void;
  closeOrderForm: () => void;
  logout: () => void;
};

const AdminContext = createContext<AdminContextValue | null>(null);

export type AdminData = Store & { units: Car[] };

export const useAdmin = () => {
  const value = useContext(AdminContext);
  if (!value) throw new Error("useAdmin must be used inside AdminProvider");
  return value;
};

const playChime = () => {
  try {
    const audio = new AudioContext();
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.frequency.setValueAtTime(880, audio.currentTime);
    oscillator.frequency.setValueAtTime(1175, audio.currentTime + 0.12);
    gain.gain.setValueAtTime(0.12, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.45);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.45);
  } catch {
    // Browsers may refuse sound before the first click; the visual alert still shows.
  }
};

export function AdminProvider({ me, page, navigate, onLogout, children }: { me: Me; page: PageKey; navigate: (page: PageKey) => void; onLogout: () => void; children: ReactNode }) {
  const [data, setData] = useState<Store>(emptyStore);
  const [loading, setLoading] = useState(true);
  const [live, setLive] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [freshOrders, setFreshOrders] = useState<Set<string>>(new Set());
  const [orderId, setOrderId] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [orderForm, setOrderForm] = useState<{ customerId?: string } | null>(null);
  const [assigning, setAssigning] = useState<{ bookingId: string; confirm: boolean } | null>(null);
  const knownOrders = useRef<Set<string>>(new Set());
  const lastSignal = useRef(0);

  const notify = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { id, text, tone }]);
    window.setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), tone === "live" ? 7000 : 3600);
  }, []);

  const reload = useCallback(async () => {
    try {
      const fresh = await api.store();
      setData({ ...emptyStore, ...fresh });
      knownOrders.current = new Set((fresh.bookings ?? []).map((booking) => booking.id));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onLogout();
      else notify(error instanceof Error ? error.message : "Ma’lumotlarni yuklab bo‘lmadi.", "error");
    } finally {
      setLoading(false);
    }
  }, [notify, onLogout]);

  const announce = useCallback((order: Store["bookings"][number]) => {
    knownOrders.current.add(order.id);
    if (order.channel !== "Sayt") return;
    playChime();
    notify(`Yangi buyurtma ${order.id}: ${order.customer}, ${order.car}`, "live");
    setFreshOrders((current) => new Set(current).add(order.id));
    window.setTimeout(() => setFreshOrders((current) => {
      const next = new Set(current);
      next.delete(order.id);
      return next;
    }), 12_000);
  }, [notify]);

  useEffect(() => { void reload(); }, [reload]);

  // Some proxies buffer the event stream; fall back to polling when it goes quiet
  useEffect(() => {
    const timer = window.setInterval(async () => {
      if (document.hidden || Date.now() - lastSignal.current < 40_000) return;
      try {
        const fresh = await api.store();
        (fresh.bookings ?? []).filter((order) => !knownOrders.current.has(order.id)).forEach(announce);
        setData({ ...emptyStore, ...fresh });
        setLive(true);
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) onLogout();
        else setLive(false);
      }
    }, 8_000);
    return () => window.clearInterval(timer);
  }, [announce, onLogout]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const events = new EventSource("/api/admin/events");
    let wasOffline = false;
    events.addEventListener("ping", () => { lastSignal.current = Date.now(); });
    events.onopen = () => {
      setLive(true);
      if (wasOffline) void reload();
      wasOffline = false;
    };
    events.onerror = () => {
      setLive(false);
      wasOffline = true;
    };
    events.onmessage = (event) => {
      lastSignal.current = Date.now();
      const { collection, item, removed } = JSON.parse(event.data as string) as { collection: Collection; item: { id: string }; removed?: string };
      if (removed) {
        setData((current) => ({ ...current, [collection]: (current[collection] as { id: string }[]).filter((entry) => entry.id !== removed) }));
        return;
      }
      setData((current) => {
        const list = current[collection] as { id: string }[];
        const exists = list.some((entry) => entry.id === item.id);
        return { ...current, [collection]: exists ? list.map((entry) => (entry.id === item.id ? item : entry)) : [item, ...list] };
      });
      if (collection === "bookings" && !knownOrders.current.has(item.id)) announce(item as Store["bookings"][number]);
    };
    return () => events.close();
  }, [announce, reload]);

  const save = useCallback(async <T extends { id?: string }>(collection: Collection, item: T) => {
    const saved = await api.save(collection, item);
    if (collection === "bookings") knownOrders.current.add(saved.id);
    setData((current) => {
      const list = current[collection] as { id: string }[];
      const exists = list.some((entry) => entry.id === saved.id);
      return { ...current, [collection]: exists ? list.map((entry) => (entry.id === saved.id ? saved : entry)) : [saved, ...list] };
    });
    return saved;
  }, []);

  const deleteCar = useCallback(async (id: string) => {
    await api.deleteCar(id);
    setData((current) => ({ ...current, cars: current.cars.filter((car) => car.id !== id) }));
  }, []);

  const deleteModel = useCallback(async (id: string) => {
    await api.deleteModel(id);
    setData((current) => ({ ...current, models: current.models.filter((model) => model.id !== id) }));
  }, []);

  const deleteSiteCar = useCallback(async (id: string) => {
    await api.deleteSiteCar(id);
    setData((current) => ({ ...current, siteCars: current.siteCars.filter((card) => card.id !== id) }));
  }, []);

  const joined = useMemo<AdminData>(() => {
    const cars = data.cars.map((unit) => {
      const model = data.models.find((item) => item.id === unit.modelId);
      return model ? { ...model, ...unit, name: model.name } : unit;
    });
    return { ...data, cars, units: data.cars };
  }, [data]);

  const modules = data.settings.find((item) => item.id === "modules") as Modules | undefined;
  const company = data.settings.find((item) => item.id === "company") as Company | undefined;

  const value = useMemo<AdminContextValue>(() => {
    const can = (collection: Collection) => me.write.includes(collection);
    const canSee = (target: PageKey) => {
      const moduleOff = (target in (modules ?? {})) && modules?.[target as ModuleKey] === false;
      if (moduleOff || (target === "tasks" && modules?.crm === false)) return false;
      if (target === "users") return me.role === "Direktor";
      const section = pageSection[target];
      return !section || me.sections[section] !== "none";
    };
    return {
      me, data: joined, live, loading, now, freshOrders, modules, company, toasts, page, navigate, can, canSee, save, reload, deleteCar, deleteModel, deleteSiteCar, notify,
      orderId, customerId, orderForm, assigning,
      startAssign: (bookingId, confirm) => {
        setOrderId(null);
        setAssigning({ bookingId, confirm });
        navigate("fleet");
      },
      stopAssign: () => {
        const bookingId = assigning?.bookingId;
        setAssigning(null);
        navigate("orders");
        if (bookingId) setOrderId(bookingId);
      },
      openOrder: setOrderId,
      openCustomer: setCustomerId,
      createOrder: (id) => setOrderForm({ customerId: id }),
      closeOrder: () => setOrderId(null),
      closeCustomer: () => setCustomerId(null),
      closeOrderForm: () => setOrderForm(null),
      logout: onLogout,
    };
  }, [me, joined, live, loading, now, freshOrders, modules, company, toasts, page, navigate, save, reload, deleteCar, deleteModel, deleteSiteCar, notify, orderId, customerId, orderForm, assigning, onLogout]);

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}
