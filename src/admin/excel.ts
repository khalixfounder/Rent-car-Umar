import type { Borders, Cell, Fill, Workbook, Worksheet } from "exceljs";
import { dayKey, formatDate } from "../lib";
import type { Tone } from "./ui";

/** How a column's values are stored and formatted in Excel. */
export type ColumnType = "text" | "money" | "usd" | "number" | "date" | "datetime" | "status" | "phone" | "section";

export type XColumn = { header: string; type?: ColumnType; total?: boolean; width?: number };
/** A cell can override the column format or carry a colour for status cells. */
export type XValue = string | number | null | undefined | { value: string | number | null | undefined; type?: ColumnType; tone?: Tone };
export type XSheet = { name: string; title: string; filters?: string[]; columns: XColumn[]; rows: XValue[][]; hideCount?: boolean };

const BRAND = "FFFFD60A";
const INK = "FF141412";
const MUTED = "FF6B6B64";
const LINE = "FFE4E2DA";
const ZEBRA = "FFFAFAF6";
const TOTAL_BG = "FFFFF6CC";

const tones: Record<Tone, { bg: string; ink: string }> = {
  gold: { bg: "FFFFF3C4", ink: "FF7A6200" },
  green: { bg: "FFE3F4EA", ink: "FF1F7A4D" },
  blue: { bg: "FFE4EEF8", ink: "FF2C6390" },
  red: { bg: "FFFBE6E3", ink: "FFB4382B" },
  gray: { bg: "FFEFEEEA", ink: "FF55554F" },
  dark: { bg: "FF141412", ink: "FFFFD60A" },
};

const formats: Partial<Record<ColumnType, string>> = {
  money: '#,##0 "so‘m";[Red]-#,##0 "so‘m";"—"',
  usd: '#,##0 "$";[Red]-#,##0 "$";"—"',
  number: "#,##0",
  date: "dd.mm.yyyy",
  datetime: "dd.mm.yyyy hh:mm",
};

const solid = (argb: string): Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });
const thin = (argb = LINE): Partial<Borders> => ({ top: { style: "thin", color: { argb } }, bottom: { style: "thin", color: { argb } }, left: { style: "thin", color: { argb } }, right: { style: "thin", color: { argb } } });

/** Excel has no time zones: write the wall-clock time the user saw in the cabinet. */
const excelDate = (value: string | number) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()));
};

const unpack = (value: XValue) => (value !== null && typeof value === "object" ? value : { value, type: undefined, tone: undefined });

const display = (value: XValue, type: ColumnType) => {
  const cell = unpack(value);
  if (cell.value === null || cell.value === undefined || cell.value === "") return "";
  const kind = cell.type ?? type;
  if (kind === "money" || kind === "usd" || kind === "number") return `${Math.round(Number(cell.value)).toLocaleString("ru-RU")} so‘m`;
  if (kind === "date") return "00.00.0000";
  if (kind === "datetime") return "00.00.0000 00:00";
  return String(cell.value);
};

function writeCell(target: Cell, value: XValue, column: XColumn) {
  const cell = unpack(value);
  const type = cell.type ?? column.type ?? "text";
  const raw = cell.value;
  if (raw === null || raw === undefined || raw === "") {
    target.value = type === "money" || type === "usd" || type === "number" || type === "date" || type === "datetime" ? null : "—";
    target.alignment = { horizontal: "center", vertical: "middle" };
    target.font = { color: { argb: MUTED }, size: 11, name: "Calibri" };
    return;
  }
  if (type === "date" || type === "datetime") {
    target.value = excelDate(raw);
    target.numFmt = formats[type]!;
    target.alignment = { horizontal: "center", vertical: "middle" };
    return;
  }
  if (type === "money" || type === "usd" || type === "number") {
    target.value = Number(raw);
    target.numFmt = formats[type]!;
    target.alignment = { horizontal: "right", vertical: "middle" };
    return;
  }
  target.value = String(raw);
  target.alignment = { horizontal: type === "status" ? "center" : "left", vertical: "middle", wrapText: true };
  const tone = cell.tone;
  if (type === "status" && tone) {
    target.fill = solid(tones[tone].bg);
    target.font = { bold: true, color: { argb: tones[tone].ink }, size: 11, name: "Calibri" };
  }
}

function addSheet(book: Workbook, sheet: XSheet, meta: { author: string; at: Date; names: Set<string> }) {
  let name = sheet.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31);
  for (let n = 2; meta.names.has(name); n += 1) name = `${sheet.name.slice(0, 27)} (${n})`;
  meta.names.add(name);

  const cols = sheet.columns;
  const last = cols.length;
  const ws: Worksheet = book.addWorksheet(name, {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: last > 6 ? "landscape" : "portrait", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.25, footer: 0.25 } },
    headerFooter: { oddFooter: `&L&8Umar Rent Car&C&8${sheet.title}&R&8Sahifa &P / &N` },
  });
  ws.properties.defaultRowHeight = 20;
  ws.pageSetup.printTitlesRow = "5:5";

  // Brand band, report title and what the file contains
  const band = (row: number, height: number) => {
    ws.mergeCells(row, 1, row, last);
    ws.getRow(row).height = height;
    return ws.getCell(row, 1);
  };
  const brand = band(1, 34);
  brand.value = { richText: [{ text: "UR  ", font: { bold: true, size: 18, color: { argb: BRAND }, name: "Calibri" } }, { text: "UMAR RENT A CAR", font: { bold: true, size: 13, color: { argb: "FFFFFFFF" }, name: "Calibri" } }] };
  brand.fill = solid(INK);
  brand.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  for (let c = 1; c <= last; c += 1) ws.getCell(1, c).fill = solid(INK);

  const title = band(2, 28);
  title.value = sheet.title;
  title.font = { bold: true, size: 15, color: { argb: INK }, name: "Calibri" };
  title.alignment = { vertical: "bottom", horizontal: "left", indent: 1 };

  const info = band(3, 30);
  const stamp = `${formatDate(meta.at.toISOString())}, ${String(meta.at.getHours()).padStart(2, "0")}:${String(meta.at.getMinutes()).padStart(2, "0")}`;
  info.value = [...(sheet.filters ?? []), ...(sheet.hideCount ? [] : [`Yozuvlar: ${sheet.rows.length} ta`]), `Tuzildi: ${stamp}`, `Tuzgan: ${meta.author}`].join("   •   ");
  info.font = { size: 10, color: { argb: MUTED }, name: "Calibri" };
  info.alignment = { vertical: "top", horizontal: "left", indent: 1, wrapText: true };
  ws.getRow(4).height = 6;

  // Column headers
  const head = ws.getRow(5);
  head.height = 30;
  cols.forEach((column, index) => {
    const cell = head.getCell(index + 1);
    cell.value = column.header;
    cell.fill = solid(INK);
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11, name: "Calibri" };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    cell.border = { ...thin("FF33332F"), bottom: { style: "medium", color: { argb: BRAND } } };
  });

  // Data
  sheet.rows.forEach((values, rowIndex) => {
    const row = ws.getRow(6 + rowIndex);
    const first = unpack(values[0]);
    if (first.type === "section") {
      row.height = 24;
      cols.forEach((_, index) => {
        const cell = row.getCell(index + 1);
        cell.fill = solid(INK);
        cell.border = thin("FF33332F");
      });
      const cell = row.getCell(1);
      cell.value = String(first.value ?? "");
      cell.font = { bold: true, size: 11, color: { argb: BRAND }, name: "Calibri" };
      cell.alignment = { vertical: "middle", indent: 1 };
      return;
    }
    cols.forEach((column, index) => {
      const cell = row.getCell(index + 1);
      if (rowIndex % 2 === 1) cell.fill = solid(ZEBRA);
      cell.font = { size: 11, color: { argb: INK }, name: "Calibri" };
      cell.border = thin();
      writeCell(cell, values[index], column);
    });
  });

  // Totals: live SUM formulas, so edits in Excel stay correct
  const end = 5 + sheet.rows.length;
  if (sheet.rows.length && cols.some((column) => column.total)) {
    const row = ws.getRow(end + 1);
    row.height = 24;
    cols.forEach((column, index) => {
      const cell = row.getCell(index + 1);
      cell.fill = solid(TOTAL_BG);
      cell.border = { ...thin(), top: { style: "medium", color: { argb: INK } } };
      cell.font = { bold: true, size: 11, color: { argb: INK }, name: "Calibri" };
      if (index === 0) {
        cell.value = "JAMI";
        cell.alignment = { horizontal: "left", vertical: "middle", indent: 1 };
      } else if (column.total) {
        const letter = ws.getColumn(index + 1).letter;
        const result = sheet.rows.reduce((sum, values) => sum + (Number(unpack(values[index]).value) || 0), 0);
        cell.value = { formula: `SUBTOTAL(9,${letter}6:${letter}${end})`, result };
        cell.numFmt = formats[column.type ?? "number"] ?? formats.number!;
        cell.alignment = { horizontal: "right", vertical: "middle" };
      }
    });
  }

  if (sheet.rows.length) ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: end, column: last } };
  else {
    ws.mergeCells(6, 1, 6, last);
    const cell = ws.getCell(6, 1);
    cell.value = "Tanlangan filtr bo‘yicha yozuv yo‘q";
    cell.font = { italic: true, color: { argb: MUTED }, name: "Calibri" };
    cell.alignment = { horizontal: "center" };
  }

  // Widths follow the content, within readable limits
  cols.forEach((column, index) => {
    const longest = Math.max(column.header.length * 0.9 + 4, ...sheet.rows.slice(0, 500).map((values) => display(values[index], column.type ?? "text").length + 3));
    ws.getColumn(index + 1).width = column.width ?? Math.min(46, Math.max(10, Math.ceil(longest)));
  });
}

const fileSafe = (text: string) => text.replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

/** Builds a styled .xlsx in the browser and starts the download. */
export async function downloadExcel(file: string, sheets: XSheet[], author: string) {
  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const at = new Date();
  book.creator = "Umar Rent Car";
  book.company = "UMAR RENT A CAR MCHJ";
  book.created = at;
  book.calcProperties.fullCalcOnLoad = true;
  const names = new Set<string>();
  sheets.forEach((sheet) => addSheet(book, sheet, { author, at, names }));
  const buffer = await book.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `UmarRentCar-${fileSafe(file)}-${dayKey(at)}.xlsx`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** "Davr: ..." text for the info line. */
export const periodLabel = (range: { from: string; to: string }, field = "Davr") => {
  if (!range.from && !range.to) return `${field}: barcha davr`;
  const show = (key: string) => key.split("-").reverse().join(".");
  return `${field}: ${range.from ? show(range.from) : "boshidan"} – ${range.to ? show(range.to) : "bugungacha"}`;
};

/** Only the filters the user actually changed. */
export const activeFilters = (pairs: [label: string, value: string, all: string][]) =>
  pairs.filter(([, value, all]) => value && value !== all).map(([label, value]) => `${label}: ${value}`);

let running = false;

/** Download with a toast; ignores repeat clicks while the file is being built. */
export async function saveExcel(file: string, sheets: XSheet[], author: string, notify: (text: string, tone?: "ok" | "error") => void, done: string) {
  if (running) return;
  running = true;
  try {
    await downloadExcel(file, sheets, author);
    notify(done);
  } catch {
    notify("Excel faylni tayyorlab bo‘lmadi. Qayta urinib ko‘ring.", "error");
  } finally {
    running = false;
  }
}
