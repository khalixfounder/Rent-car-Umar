const DAY = 86_400_000;

const cars = [
  ["car-cobalt", "Chevrolet Cobalt", "Ekonom", 400_000, 450_000, 550_000, "cobalt"],
  ["car-gentra", "Chevrolet Gentra (tanirovkasiz)", "Ekonom", 400_000, 450_000, 550_000, "gentra"],
  ["car-gentra-tinted", "Chevrolet Gentra (tanirovkali)", "Ekonom", 450_000, 500_000, 600_000, "gentra"],
  ["car-tracker-2", "Chevrolet Tracker-2", "Krossover", 600_000, 650_000, 800_000, "tracker-2"],
  ["car-captiva", "Chevrolet Captiva", "Krossover", 800_000, 850_000, 1_000_000, "captiva"],
  ["car-k5", "Kia K5", "Biznes", 1_000_000, 1_100_000, 1_300_000, "kia-k5"],
  ["car-malibu-2", "Chevrolet Malibu 2", "Biznes", 1_000_000, 1_100_000, 1_300_000, "malibu-2"],
  ["car-byd-song-plus", "BYD Song Plus", "Krossover", 1_000_000, 1_100_000, 1_300_000, "byd-song-plus"],
  ["car-dongfeng-008", "Dongfeng 008", "Premium", 1_300_000, 1_400_000, 1_600_000, "dongfeng-008"],
  ["car-tahoe-rst", "Chevrolet Tahoe RST", "Premium", 200, undefined, undefined, "tahoe-rst"],
].map(([id, name, category, price, priceRegion, priceOther, image]) => ({
  id, name, plate: "", category, price, priceRegion, priceOther, state: "Bo‘sh", image: `/Images/cars/${image}.jpg`,
  ...(id === "car-byd-song-plus" ? { deposit: 3_000_000, fuel: "Gibrid" } : {}),
  ...(id === "car-tahoe-rst" ? { deposit: 5_000_000, currency: "USD" } : {}),
}));

export function createSeed(now = Date.now()) {
  const at = (days, hour = 10) => {
    const date = new Date(now + days * DAY);
    date.setHours(hour, 0, 0, 0);
    return date.toISOString();
  };
  const person = (id, name, phone, source, stage, createdDays) => ({
    id, type: "Jismoniy", name, phone, source, stage, createdAt: at(createdDays), updatedAt: at(createdDays), demo: true,
  });
  const customers = [
    person("demo-c1", "Azizbek Karimov", "+998 90 123 45 67", "Sayt", "Bron", -12),
    person("demo-c2", "Madina Alimova", "+998 93 456 78 90", "Sayt", "Yangi", 0),
    person("demo-c3", "Javohir Raximov", "+998 97 321 65 43", "Telefon", "Bron", -6),
    person("demo-c4", "Sardor Ismoilov", "+998 99 555 11 22", "Telegram", "Aloqada", -3),
  ];
  const order = (id, customer, car, start, end, zone, amount, status, channel, createdDays) => ({
    id, customerId: customer.id, customer: customer.name, phone: customer.phone, car: car.name, vehicleId: car.id,
    startAt: at(start), endAt: at(end), zone, amount, deposit: 1_000_000, status, channel,
    createdAt: at(createdDays), updatedAt: at(createdDays), history: [{ at: at(createdDays), actor: "Tizim", text: "Buyurtma yaratildi" }], demo: true,
  });
  const byId = (id) => cars.find((car) => car.id === id);
  const bookings = [
    order("UR-2404", customers[1], byId("car-cobalt"), 2, 4, "Toshkent shahri", 800_000, "Yangi", "Sayt", 0),
    order("UR-2403", customers[0], byId("car-captiva"), 3, 6, "Toshkent shahri", 2_400_000, "Tasdiqlangan", "Sayt", -1),
    order("UR-2402", customers[2], byId("car-malibu-2"), -2, 3, "Toshkent viloyati", 5_500_000, "Ijarada", "Telefon", -4),
    order("UR-2401", customers[0], byId("car-k5"), -10, -7, "Toshkent shahri", 3_000_000, "Yakunlangan", "Sayt", -12),
  ];
  const payment = (id, bookingId, amount, kind, method, days) => ({
    id, bookingId, amount, kind, method, reference: `DEMO-${id.slice(-1)}`, createdAt: at(days, 12), createdBy: "Tizim", demo: true,
  });
  return {
    cars,
    customers,
    bookings,
    activities: [{ id: "demo-a1", customerId: "demo-c4", kind: "Vazifa", text: "Tahoe narxi bo‘yicha qayta qo‘ng‘iroq qilish", dueAt: at(-1), author: "Tizim", createdAt: at(-3), demo: true }],
    payments: [
      payment("demo-p1", "UR-2401", 3_000_000, "Ijara to‘lovi", "Naqd", -10),
      payment("demo-p2", "UR-2402", 2_500_000, "Ijara to‘lovi", "Terminal", -2),
      payment("demo-p3", "UR-2402", 1_000_000, "Depozit qabul", "Naqd", -2),
    ],
    expenses: [{ id: "demo-e1", date: at(-1), category: "Avto ekspluatatsiya", supplier: "Avtoyuvish", amount: 120_000, method: "Naqd", vehicleId: "car-malibu-2", receipt: "DEMO-114", createdBy: "Tizim", createdAt: at(-1), status: "Loyiha", demo: true }],
    employees: [],
    leaves: [],
    settings: [
      { id: "modules", rentals: true, crm: true, finance: true, expenses: true, users: true, hr: true, cms: false, telegram: false },
      { id: "company", name: "UMAR RENT A CAR MCHJ", phone: "+998 98 142 24 44", phone2: "+998 97 442 24 44", telegram: "@Umar_rent_a_car", address: "Toshkent shahri, Shayxontohur tumani, Sebzor 3", workHours: "" },
    ],
  };
}
