export type ModuleKey = "rentals" | "crm" | "finance" | "expenses" | "users" | "hr" | "cms" | "telegram";

export type PageKey = "overview" | "site" | "orders" | "fleet" | "rentals" | "crm" | "tasks" | "finance" | "expenses" | "hr" | "users" | "settings";

export type Zone = "Toshkent shahri" | "Toshkent viloyati" | "Boshqa viloyatlar";
export type BookingStatus = "Yangi" | "Tasdiqlangan" | "Ijarada" | "Yakunlangan" | "Bekor qilingan";
export type Channel = "Sayt" | "Telefon" | "Telegram" | "Ofis";
export type Stage = "Yangi" | "Aloqada" | "Kvalifikatsiya" | "Taklif" | "Bron" | "Yo‘qotildi";

type Stamped = { id: string; createdAt?: string; updatedAt?: string; demo?: boolean };

export type RentalCheck = { at: string; odometer?: number; fuel?: string; note?: string; by?: string; photos?: string[] };

export type Booking = Stamped & {
  customerId?: string;
  customer: string;
  phone: string;
  car: string;
  requestedCar?: string;
  modelId?: string;
  vehicleId?: string;
  startAt?: string;
  endAt?: string;
  zone?: Zone;
  pickup?: string;
  amount: number;
  deposit?: number;
  status: BookingStatus;
  channel: Channel;
  note?: string;
  cancelReason?: string;
  lastFollowUpAt?: string;
  handover?: RentalCheck;
  returned?: RentalCheck;
  grossAmount?: number;
  discount?: number;
  discountReason?: string;
  promoCode?: string;
  history?: { at: string; actor: string; text: string }[];
};

/** Internal make and model: what the rental team prices and tracks. */
export type Model = Stamped & {
  name: string;
  category: string;
  price: number;
  priceRegion?: number;
  priceOther?: number;
  currency?: "USD";
  deposit?: number;
  archived?: boolean;
};

/** A real car joined with its internal model. */
export type Car = Model & {
  modelId?: string;
  plate: string;
  color?: string;
  year?: number;
  trim?: string;
  note?: string;
  image?: string;
  state: "Bo‘sh" | "Servisda";
  serviceReason?: string;
  insuranceUntil?: string;
  inspectionUntil?: string;
  attorneyUntil?: string;
  tintUntil?: string;
  odometer?: number;
  serviceDueKm?: number;
};

/** A website card. Independent from the internal fleet except for the optional modelId link. */
export type SiteCar = Stamped & {
  name: string;
  category: string;
  price: number;
  priceRegion?: number;
  priceOther?: number;
  currency?: "USD";
  deposit?: number;
  image?: string;
  year?: number;
  transmission?: string;
  fuel?: string;
  seats?: number;
  description?: string;
  published?: boolean;
  order?: number;
  modelId?: string;
  slug: string;
  descriptionRu?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoTitleRu?: string;
  seoDescriptionRu?: string;
};

export type PublicCar = Omit<SiteCar, "modelId">;

export type Customer = Stamped & {
  type: "Jismoniy" | "Korporativ";
  name: string;
  phone: string;
  email?: string;
  company?: string;
  source: "Sayt" | "Telefon" | "Telegram" | "Tavsiya" | "Boshqa";
  stage: Stage;
  segment?: "Oddiy" | "VIP";
  note?: string;
  lostReason?: string;
  passport?: string;
  passportIssued?: string;
  birthDate?: string;
  address?: string;
  license?: string;
  blacklisted?: boolean;
  blacklistReason?: string;
  blacklistedBy?: string;
  blacklistedAt?: string;
};

export type Promo = Stamped & {
  code: string;
  kind: "percent" | "amount";
  value: number;
  validUntil?: string;
  maxUses?: number;
  used?: number;
  active?: boolean;
  note?: string;
};

export type Activity = Stamped & {
  customerId: string;
  kind: "Izoh" | "Qo‘ng‘iroq" | "Xabar" | "Uchrashuv" | "Vazifa";
  text: string;
  dueAt?: string;
  doneAt?: string;
  author: string;
};

export type PaymentKind = "Ijara to‘lovi" | "Qaytim" | "Depozit qabul" | "Depozit qaytim" | "Depozit ushlab qolish";
export type PaymentMethod = "Naqd" | "Bank o‘tkazma" | "Terminal" | "Boshqa";

export type Payment = Stamped & {
  bookingId: string;
  amount: number;
  kind: PaymentKind;
  method: PaymentMethod;
  reference: string;
  note?: string;
  createdBy: string;
  reversesId?: string;
};

export type Charge = Stamped & {
  bookingId: string;
  kind: "Jarima" | "Zarar" | "Kechikish" | "Yoqilg‘i" | "Boshqa";
  amount: number;
  reason: string;
  createdBy: string;
  voidReason?: string;
  voidedBy?: string;
};

export type Collateral = { type: string; note?: string; heldAt: string; heldBy: string; returnedAt?: string; returnedBy?: string };

export type Debt = Stamped & {
  bookingId: string;
  customerId?: string;
  dueAt?: string;
  consequence?: string;
  collateral?: Collateral;
};

export type Expense = Stamped & {
  date: string;
  category: string;
  supplier: string;
  amount: number;
  method: PaymentMethod;
  vehicleId?: string;
  receipt?: string;
  receiptReason?: string;
  note?: string;
  createdBy: string;
  status: "Loyiha" | "Tasdiqlangan" | "Rad etilgan";
  decidedBy?: string;
  decidedAt?: string;
  rejectReason?: string;
};

export type Employee = Stamped & {
  name: string;
  phone: string;
  email?: string;
  position: string;
  department: string;
  hiredAt: string;
  status: "Faol" | "Ta’tilda" | "Ishdan ketgan";
  leftAt?: string;
  manager?: string;
  emergency?: string;
  note?: string;
};

export type Leave = Stamped & {
  employeeId: string;
  type: "Ta’til" | "Kasallik" | "Shaxsiy sabab";
  from: string;
  to: string;
  reason?: string;
  status: "Kutilmoqda" | "Tasdiqlangan" | "Rad etilgan";
  decidedBy?: string;
  decidedAt?: string;
};

export type Modules = { id: "modules" } & Record<ModuleKey, boolean>;
export type Company = { id: "company"; name: string; phone: string; phone2: string; telegram: string; address: string; workHours: string; depositMinDays?: number; depositMaxDays?: number };
export type Loyalty = { id: "loyalty"; enabled: boolean; afterRentals: number; percent: number };
export type ContractSettings = { id: "contract"; legalName: string; inn: string; bank: string; account: string; mfo: string; director: string; city: string; terms: string };
export type Settings = Modules | Company | Loyalty | ContractSettings;

export type Role = "Direktor" | "Menejer" | "Operator" | "Hisobchi" | "HR" | "Xodim";
export type SectionKey = "orders" | "fleet" | "crm" | "finance" | "expenses" | "hr" | "site";
export type AccessLevel = "none" | "view" | "edit";
export type Sections = Record<SectionKey, AccessLevel>;

export type User = Stamped & { name: string; phone: string; role: Role; status: "Faol" | "Bloklangan"; lastLoginAt?: string; sections?: Sections };
export type Me = User & { read: string[]; write: string[]; sections: Sections };

export type AuditEntry = { id: string; at: string; actor: string; action: string; collection: string; itemId: string; detail: string };

export type Store = {
  siteCars: SiteCar[];
  promos: Promo[];
  models: Model[];
  cars: Car[];
  bookings: Booking[];
  customers: Customer[];
  activities: Activity[];
  payments: Payment[];
  charges: Charge[];
  debts: Debt[];
  expenses: Expense[];
  employees: Employee[];
  leaves: Leave[];
  settings: Settings[];
  users: User[];
  audit: AuditEntry[];
};

export type Collection = keyof Omit<Store, "users" | "audit">;
