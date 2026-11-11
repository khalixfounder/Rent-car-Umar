import content from "./seo-content.json";
import type { Lang } from "./routes";
import type { PublicCar, Zone } from "./types";

const uz = {
  nav: { fleet: "Avtopark", benefits: "Afzalliklar", terms: "Ijara shartlari", contact: "Aloqa" },
  chooseCar: "Avtomobil tanlash",
  openMenu: "Navigatsiyani ochish",
  homeLabel: "Umar Rent Car bosh sahifa",
  heroEyebrow: "PREMIUM AVTOMOBIL IJARASI",
  slogan: "Yo‘lingiz o‘zingizniki.",
  heroText: "Har bir safar uchun mos avtomobil. Ishonchli xizmat, shaffof narx va sizga qulay shartlar.",
  seeFleet: "Avtoparkni ko‘rish",
  noHidden: "Yashirin to‘lovlarsiz",
  heroTag: "Har safarda — ishonch.",
  planTitle: "Safaringizni rejalashtiring",
  planText: "Kerakli sanani tanlang — qolganiga yordam beramiz.",
  pickup: "Olib ketish sanasi",
  dropoff: "Qaytarish sanasi",
  findCar: "Avtomobil topish",
  fleetEyebrow: "BIZNING AVTOPARK",
  fleetTitle: "Har bir yo‘lga o‘z avtomobili.",
  fleetText: "Shahar ritmidan uzoq safargacha — o‘zingizga mosini tanlang.",
  seeTerms: "Narx va shartlarni ko‘rish",
  all: "Barchasi",
  cars: (count: number) => `${count} ta avtomobil`,
  loadError: "Avtomobillarni yuklab bo‘lmadi. Sahifani yangilang yoki bizga qo‘ng‘iroq qiling.",
  daily: "KUNLIK IJARA",
  perDay: "/ kun",
  inCity: "shaharda",
  depositAgreed: "Depozit kelishiladi",
  deposit: "Depozit",
  request: "So‘rov",
  requestFor: (name: string) => `${name} uchun so‘rov yuborish`,
  seats: (count: number) => `${count} o‘rin`,
  alt: (name: string) => `${name} ijarasi, Toshkent`,
  priceNote: "Narxlar bir kunlik ijara uchun. Boshqa viloyatlar uchun narx o‘zgarishi mumkin. Avtomobil mavjudligi va yakuniy shartlar operator tomonidan buyurtmani tasdiqlashda kelishiladi.",
  benefitsEyebrow: "UMAR RENT CAR FARQI",
  benefitsTitle: "Yaxshi safar xotirjamlikdan boshlanadi.",
  benefits: [
    ["Ochiq va aniq shartlar", "Narx va ijara shartlari bron tasdiqlanishidan oldin tushunarli ko‘rsatiladi."],
    ["Saranjom avtomobillar", "Har bir topshirish oldidan avtomobil tayyorgarligi va holati tekshiriladi."],
    ["Doim yoningizdamiz", "Savolingiz bo‘lsa, jamoamiz safar davomida yordam berishga tayyor."],
  ],
  stepsEyebrow: "3 ODDIY QADAM",
  stepsTitle: "Tanlang. Tasdiqlang. Yo‘lga chiqing.",
  stepsText: "Buyurtma berish oson. Mavjudlik va yakuniy shartlarni jamoamiz siz bilan tasdiqlaydi.",
  steps: [
    ["Avtomobil tanlang", "Katalogdan safaringizga mos model va sanani tanlang."],
    ["So‘rov yuboring", "Ism va telefon raqamingizni qoldiring. Tez orada bog‘lanamiz."],
    ["Kalitni oling", "Shartlar tasdiqlangach, avtomobilni kelishilgan joyda qabul qiling."],
  ],
  startOrder: "Buyurtmani boshlash",
  termsEyebrow: "IJARA HAQIDA",
  termsTitle: "Oldindan biling. Xotirjam safar qiling.",
  termsText: "Har bir ijara bo‘yicha yakuniy narx va shartlarni buyurtmadan oldin jamoamiz bilan tasdiqlang. So‘rov yuborish bron yoki to‘lovni avtomatik tasdiqlamaydi.",
  terms: [
    ["Kunlik narx", "Katalogda bir kunlik narx Toshkent shahri, Toshkent viloyati va boshqa viloyatlar uchun alohida ko‘rsatilgan. Yakuniy narxni operator tasdiqlaydi."],
    ["Mavjudlik", "Tanlangan avtomobil va sanalar bo‘yicha mavjudlik jamoa bilan alohida aniqlashtiriladi."],
    ["Depozit va xizmatlar", "Depozit, yetkazib berish, sug‘urta va boshqa qo‘shimcha xizmatlar narxi buyurtma tasdiqlanishidan oldin kelishiladi."],
    ["Buyurtma qanday beriladi?", "So‘rov qoldiring — xodimimiz siz bilan bog‘lanib, shartlarni tushuntiradi va bronni tasdiqlaydi."],
  ],
  leaveRequest: "So‘rov qoldirish",
  cabinet: "Kompaniya kabineti",
  rights: "Barcha huquqlar himoyalangan.",
  phone: "Telefon",
  address: "Manzil",
  hours: "Ish vaqti",
  openMap: "Xaritada ochish",
  backHome: "Bosh sahifaga qaytish",
  notFoundText: "Bu manzil mavjud emas yoki avtomobil saytdan olingan.",
  similar: "O‘xshash avtomobillar",
  pricesTitle: "Ijara narxlari",
  specsTitle: "Xususiyatlari",
  carH1: (name: string) => `${name} ijarasi Toshkentda`,
  modal: {
    eyebrow: "SO‘ROV YUBORISH", doneEyebrow: "SO‘ROV QABUL QILINDI", title: "Safaringizni boshlang.", doneTitle: "Rahmat!",
    text: "Ma’lumot qoldiring, jamoamiz siz bilan bog‘lanadi.", doneText: "Bu narx yoki mavjudlik tasdig‘i emas. Operator tez orada bog‘lanadi.",
    close: "Yopish", number: "Buyurtma raqami", name: "Ismingiz", namePlaceholder: "Masalan, Azizbek Karimov", phone: "Telefon raqamingiz", car: "Avtomobil", pickCar: "Avtomobil tanlang",
    start: "Olish sanasi", end: "Qaytarish sanasi", zone: "Qayerda foydalanasiz", dayPrice: "Kunlik narx", forDays: (days: number) => `${days} kun uchun`,
    privacy: "Ma’lumotlaringiz faqat so‘rovingiz bo‘yicha bog‘lanish uchun ishlatiladi.", sending: "Yuborilmoqda...", send: "So‘rov yuborish",
    errName: "Ismingizni kiriting.", errPhone: "Telefon raqamingizni tekshiring.", errCar: "Avtomobilni tanlang.", errDates: "Olish va qaytarish sanalarini tekshiring.", errSend: "So‘rovni yuborib bo‘lmadi. Qayta urinib ko‘ring.",
    promoAsk: "Promo-kodingiz bormi?", promo: "Promo-kod", promoApply: "Qo‘llash", promoOk: (label: string) => `Promo-kod qabul qilindi: ${label} chegirma`, promoBad: "Promo-kod topilmadi yoki muddati tugagan.", discount: "Chegirma", total: "To‘lanadi", promoLater: "Chegirma narx kelishilganda qo‘llanadi.",
  },
};

const ru: typeof uz = {
  nav: { fleet: "Автопарк", benefits: "Преимущества", terms: "Условия аренды", contact: "Контакты" },
  chooseCar: "Выбрать авто",
  openMenu: "Открыть меню",
  homeLabel: "Umar Rent Car главная страница",
  heroEyebrow: "ПРЕМИУМ АРЕНДА АВТОМОБИЛЕЙ",
  slogan: "Ваша дорога — ваш выбор.",
  heroText: "Подходящий автомобиль для каждой поездки. Надёжный сервис, прозрачные цены и удобные условия.",
  seeFleet: "Смотреть автопарк",
  noHidden: "Без скрытых платежей",
  heroTag: "Надёжность в каждой поездке.",
  planTitle: "Спланируйте поездку",
  planText: "Выберите даты, с остальным мы поможем.",
  pickup: "Дата получения",
  dropoff: "Дата возврата",
  findCar: "Найти автомобиль",
  fleetEyebrow: "НАШ АВТОПАРК",
  fleetTitle: "Для каждой дороги свой автомобиль.",
  fleetText: "От городских поездок до дальних маршрутов: выберите подходящий.",
  seeTerms: "Цены и условия",
  all: "Все",
  cars: (count: number) => `Автомобилей: ${count}`,
  loadError: "Не удалось загрузить автомобили. Обновите страницу или позвоните нам.",
  daily: "АРЕНДА ЗА СУТКИ",
  perDay: "/ сутки",
  inCity: "по городу",
  depositAgreed: "Депозит по договорённости",
  deposit: "Депозит",
  request: "Заявка",
  requestFor: (name: string) => `Отправить заявку на ${name}`,
  seats: (count: number) => `Мест: ${count}`,
  alt: (name: string) => `Аренда ${name} в Ташкенте`,
  priceNote: "Цены указаны за сутки аренды. Для других регионов цена может меняться. Наличие автомобиля и итоговые условия согласовываются оператором при подтверждении заявки.",
  benefitsEyebrow: "ПОЧЕМУ UMAR RENT CAR",
  benefitsTitle: "Хорошая поездка начинается со спокойствия.",
  benefits: [
    ["Открытые и понятные условия", "Цена и условия аренды понятно указываются до подтверждения брони."],
    ["Ухоженные автомобили", "Перед каждой выдачей проверяются готовность и состояние автомобиля."],
    ["Всегда на связи", "Если появятся вопросы, наша команда готова помочь во время поездки."],
  ],
  stepsEyebrow: "3 ПРОСТЫХ ШАГА",
  stepsTitle: "Выберите. Подтвердите. В путь.",
  stepsText: "Оформить заявку просто. Наличие и итоговые условия наша команда подтвердит вместе с вами.",
  steps: [
    ["Выберите автомобиль", "Подберите в каталоге модель и даты для вашей поездки."],
    ["Отправьте заявку", "Оставьте имя и номер телефона. Мы скоро свяжемся с вами."],
    ["Получите ключи", "После подтверждения условий заберите автомобиль в согласованном месте."],
  ],
  startOrder: "Оформить заявку",
  termsEyebrow: "ОБ АРЕНДЕ",
  termsTitle: "Знайте заранее. Езжайте спокойно.",
  termsText: "Итоговую цену и условия каждой аренды подтвердите с нашей командой до оформления. Отправка заявки не означает автоматическую бронь или оплату.",
  terms: [
    ["Цена за сутки", "В каталоге цена за сутки указана отдельно для Ташкента, Ташкентской области и других регионов. Итоговую цену подтверждает оператор."],
    ["Наличие", "Наличие выбранного автомобиля на нужные даты уточняется с нашей командой."],
    ["Депозит и услуги", "Депозит, доставка, страховка и другие дополнительные услуги согласовываются до подтверждения заявки."],
    ["Как оформить заявку?", "Оставьте заявку, сотрудник свяжется с вами, объяснит условия и подтвердит бронь."],
  ],
  leaveRequest: "Оставить заявку",
  cabinet: "Кабинет компании",
  rights: "Все права защищены.",
  phone: "Телефон",
  address: "Адрес",
  hours: "Время работы",
  openMap: "Открыть на карте",
  backHome: "На главную",
  notFoundText: "Такой страницы нет, или автомобиль снят с сайта.",
  similar: "Похожие автомобили",
  pricesTitle: "Цены аренды",
  specsTitle: "Характеристики",
  carH1: (name: string) => `Аренда ${name} в Ташкенте`,
  modal: {
    eyebrow: "ОТПРАВИТЬ ЗАЯВКУ", doneEyebrow: "ЗАЯВКА ПРИНЯТА", title: "Начните поездку.", doneTitle: "Спасибо!",
    text: "Оставьте данные, и наша команда свяжется с вами.", doneText: "Это не подтверждение цены или наличия. Оператор скоро свяжется с вами.",
    close: "Закрыть", number: "Номер заявки", name: "Ваше имя", namePlaceholder: "Например, Азизбек Каримов", phone: "Номер телефона", car: "Автомобиль", pickCar: "Выберите автомобиль",
    start: "Дата получения", end: "Дата возврата", zone: "Где будете ездить", dayPrice: "Цена за сутки", forDays: (days: number) => `За ${days} сут.`,
    privacy: "Ваши данные используются только для связи по заявке.", sending: "Отправляем...", send: "Отправить заявку",
    errName: "Введите имя.", errPhone: "Проверьте номер телефона.", errCar: "Выберите автомобиль.", errDates: "Проверьте даты получения и возврата.", errSend: "Не удалось отправить заявку. Попробуйте ещё раз.",
    promoAsk: "Есть промокод?", promo: "Промокод", promoApply: "Применить", promoOk: (label: string) => `Промокод принят: скидка ${label}`, promoBad: "Промокод не найден или срок действия истёк.", discount: "Скидка", total: "К оплате", promoLater: "Скидка будет применена при согласовании цены.",
  },
};

export const dictionary = { uz, ru };

const categoryRu: Record<string, string> = { Ekonom: "Эконом", Biznes: "Бизнес", Krossover: "Кроссовер", Premium: "Премиум" };
const factsRu: Record<string, string> = { Avtomat: "Автомат", Mexanika: "Механика", Benzin: "Бензин", "Gaz / metan": "Газ / метан", Gibrid: "Гибрид", Elektr: "Электро" };

export const categoryLabel = (lang: Lang, category: string) => (lang === "ru" ? categoryRu[category] ?? category : category);
export const factLabel = (lang: Lang, value?: string) => (value && lang === "ru" ? factsRu[value] ?? value : value);

const zoneOrder: Zone[] = ["Toshkent shahri", "Toshkent viloyati", "Boshqa viloyatlar"];
export const zoneLabel = (lang: Lang, zone: Zone) => content[lang].zones[zoneOrder.indexOf(zone)];

const spaced = (value: number) => new Intl.NumberFormat("uz-UZ").format(value).replace(/,/g, " ");
export const moneyIn = (lang: Lang, amount: number) => `${spaced(amount)} ${content[lang].som}`;
export const priceIn = (lang: Lang, car: Pick<PublicCar, "currency">, amount?: number) => {
  if (amount === undefined) return content[lang].agreed;
  return car.currency === "USD" ? `$${amount}` : moneyIn(lang, amount);
};
export const bareAmount = (car: Pick<PublicCar, "currency" | "price">) => (car.currency === "USD" ? `$${car.price}` : spaced(car.price));

export const carFacts = (lang: Lang, car: PublicCar) =>
  [car.year, factLabel(lang, car.transmission), factLabel(lang, car.fuel), car.seats ? dictionary[lang].seats(car.seats) : ""].filter(Boolean).join(" · ");

export const faqFor = (lang: Lang, min: number, max: number) =>
  content[lang].faq.map((item) => ({ q: item.q, a: item.a.replace("{min}", String(min)).replace("{max}", String(max)) }));

export const seoText = content;
