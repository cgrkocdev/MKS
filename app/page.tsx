"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import mksLogo from "../public/mks-logo-clean.png";
import Reports, { reportTitles, type ReportPage } from "./reports";
import { formatDate, TurkishDateInput } from "./date";
import {
  ArrowRight,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleUserRound,
  FileSpreadsheet,
  Eye,
  EyeOff,
  Landmark,
  LockKeyhole,
  LogOut,
  Menu,
  Plus,
  Printer,
  Search,
  Trash2,
  UserRound,
  X,
  ShieldCheck,
  Zap,
  BarChart3,
  Bell,
  Filter,
  Clock3,
  Settings,
} from "lucide-react";
type Page =
  "home" | "cash-in" | "transfer" | "currency" | "cash-out" | "planning" | "settings-users" | "settings-partners" | "settings-donations" | "settings-expenses" | "settings-personnel" | "settings-payroll" | ReportPage;
export type Row = {
  performedBy?: string;
  kind?: "cash-in" | "cash-out" | "transfer" | "currency";
  movementType?: string;
  recordDate?: string;
  rate?: number;
  id: number;
  date: string;
  movement: string;
  payment: string;
  account: string;
  amount: number;
  currency: string;
  note: string;
  targetPayment?: string;
  targetAmount?: number;
  targetCurrency?: string;
  planId?: number;
  debtName?: string;
};
export type Plan = {
  lastPaidDate?: string;
  entryDate?: string;
  salary?: string;
  id: number;
  company: string;
  type: string;
  planType?: string;
  group: string;
  invoiceDate: string;
  due: string;
  year: string;
  month: string;
  amount: number;
  paid: number;
  currency: string;
  payment: string;
  order: string;
  installments?: number;
  description?: string;
  donationGap?: number;
  unitPrice?: number;
  quantity?: number;
  account?: string;
};

function mergeConcurrentChanges<T>(
  baseline: T[],
  local: T[],
  remote: T[],
  keyOf: (item: T) => string,
) {
  const baselineByKey = new Map(baseline.map((item) => [keyOf(item), item]));
  const localByKey = new Map(local.map((item) => [keyOf(item), item]));
  const deletedKeys = new Set(
    baseline.filter((item) => !localByKey.has(keyOf(item))).map(keyOf),
  );
  const localChanges = local.filter((item) => {
    const baselineItem = baselineByKey.get(keyOf(item));
    return !baselineItem || JSON.stringify(baselineItem) !== JSON.stringify(item);
  });
  const changedKeys = new Set(localChanges.map(keyOf));
  return [
    ...localChanges,
    ...remote.filter((item) => !deletedKeys.has(keyOf(item)) && !changedKeys.has(keyOf(item))),
  ];
}
type PlanInput = Omit<Plan, "id" | "paid" | "payment">;
export type PaymentUnit = {
  id: number;
  scope: "Kampüs" | "Genel" | "ÇBY" | "Proje";
  group: string;
  name: string;
  branch: string;
  country: string;
  region: string;
  phone: string;
  status: "AKTİF" | "PASİF";
  contactName?: string;
  accountInfo?: string;
  title?: string;
  monthlySalary?: number;
  tcNumber?: string;
  sgkNumber?: string;
  iban?: string;
  hireDate?: string;
  workDays?: number;
  sgkEmployeeRate?: number;
  unemploymentEmployeeRate?: number;
  incomeTaxRate?: number;
  stampTaxRate?: number;
  sgkEmployerRate?: number;
  unemploymentEmployerRate?: number;
};
const today = new Date().toLocaleDateString("sv-SE"),
  branch = "YEDİRENK DERNEĞİ (GENEL MERKEZ)";
const months = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"];
let lastNumericId = Date.now() * 1000;
const createNumericId = () => {
  lastNumericId = Math.max(Date.now() * 1000, lastNumericId + 1);
  return lastNumericId;
};
const isValidIsoDate = (value?: string) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(`${value}T00:00:00`);
  return parsed.getFullYear() === year && parsed.getMonth() + 1 === month && parsed.getDate() === day;
};
const accountTypes = ["NAKİT", "BANKA", "ÇEK", "SENET", "KREDİ KARTI"];
const accountCurrencyLabels: Record<string, string> = {
  TRY: "TL",
  USD: "Dolar",
  EUR: "Euro",
};
const accounts = ["TRY", "USD", "EUR"].flatMap((currency) =>
  accountTypes.map((type) => ({
    name: `${accountCurrencyLabels[currency]} ${type === "NAKİT" ? "Nakit Kasa" : type === "BANKA" ? "Banka Hesabı" : type}`,
    type,
    currency,
    opening: 0,
    reserved: 0,
  })),
);
const legacyAccountNames: Record<string, string> = {
  "Merkez Nakit Kasa": "TL Nakit Kasa",
  "Ziraat Bankası • 1025": "TL Banka Hesabı",
  "Vakıf Katılım • 2048": "TL Banka Hesabı",
  "Dolar Nakit Kasa": "Dolar Nakit Kasa",
  "Euro Nakit Kasa": "Euro Nakit Kasa",
};
const normalizeAccountName = (name?: string) => name ? legacyAccountNames[name] ?? name : "";
const movementTypes = [
  "--Seçiniz--",
  "YEDİRENK",
  "SERMAYE",
  "EMANET",
  "SERBEST BAĞIŞ",
];
const paymentTypes = [
  "--Seçiniz--",
  "NAKİT",
  "BANKA",
  "ÇEK",
  "SENET",
  "KREDİ KARTI",
];
const currencyTypes = ["TRY", "DOLAR", "EURO"];
const currencyCode = (currency: string) =>
  ({ TL: "TRY", DOLAR: "USD", EURO: "EUR" })[currency] ?? currency;
const getAccountBalance = (rows: Row[], accountName: string, currency: string) =>
  rows.reduce((balance, row) => {
    if (row.movement === "VİRMAN") {
      const source = normalizeAccountName(row.account);
      const targetCurrency = currencyCode(row.targetCurrency ?? "");
      const targetType = row.targetPayment ?? "NAKİT";
      const target = accounts.find((item) => item.currency === targetCurrency && item.type === targetType)?.name;
      if (source === accountName && currencyCode(row.currency) === currency) balance -= row.amount;
      if (target === accountName && targetCurrency === currency) balance += row.targetAmount ?? 0;
      return balance;
    }
    if (normalizeAccountName(row.account) !== accountName || currencyCode(row.currency) !== currency) return balance;
    return balance + (row.movement === "ÇIKIŞ" ? -row.amount : row.amount);
  }, 0);
const isSterling = (currency?: string) =>
  currency === "GBP" || currency === "STERLİN";
const fmt = (n: number, c = "TRY") =>
  new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: currencyCode(c),
  }).format(n);
function totalsByCurrency<T>(
  items: T[],
  amount: (item: T) => number,
  currency: (item: T) => string,
) {
  const totals = new Map<string, number>();
  items.forEach((item) => {
    const code = currencyCode(currency(item));
    totals.set(code, (totals.get(code) ?? 0) + amount(item));
  });
  return Array.from(totals, ([code, total]) => fmt(total, code)).join(" / ") || fmt(0);
}
const planStatus = (amount: number, paid: number) =>
  amount > 0 && paid >= amount ? "ÖDENDİ" : paid > 0 ? "KISMİ" : "ÖDENMEDİ";
const partnerCatalog: Array<{
  name: string;
  country: string;
  region: string;
  contactName: string;
  phone: string;
  accountInfo: string;
  status: PaymentUnit["status"];
}> = [
  { name: "BERR GLOBAL ULUSLARARASI ORGANİZASYON VE DANIŞMANLIK HİZMETLERİ LTD.ŞTİ.", country: "UGANDA", region: "KAMPALA-1", contactName: "SELİM NAZİK", phone: "5419092377", accountInfo: "Hesap Sahibi: BERR GLOBAL ULUSLARARASI ORGANİZASYON VE DANIŞMANLIK HİZMETLERİ LİMİTED ŞİRKETİ\nKUVEYTTÜRK KATILIM BANKASI A.Ş. FINDIKZADE ŞUBESİ, ŞUBE KODU: 67, SWIFT: KTEFTRIS\nTL IBAN: TR91 0020 5000 0974 6363 9000 01 - Hesap No: 97463639-1\nUSD IBAN: TR10 0020 5000 0974 6363 9001 01 - Hesap No: 97463639-101\nEUR IBAN: TR80 0020 5000 0974 6363 9001 02 - Hesap No: 97463639-102", status: "AKTİF" },
  { name: "CHASM-E-OMID CHARETY ORGANIZATION", country: "AFGANİSTAN", region: "KABİL-1", contactName: "SAYED NEMATULLAH SADAT", phone: "93791919180", accountInfo: "Hesap Sahibi: SAYED NEMATULLAH SADAT\nKUVEYTTÜRK KATILIM BANKASI\nTL IBAN: TR940020500009792824900001\nUSD IBAN: TR830020500009792824900102", status: "AKTİF" },
  { name: "MAWLANA ABDUR RASHID SAMAJ KALLAYAN SANGSTHA", country: "BANGLADEŞ", region: "DAKKA-1", contactName: "NEAMAT ULLAH", phone: "5070246857", accountInfo: "Hesap Sahibi: MAWLANA ABDUR RASHID SOMAJ KOLYAN SONGSTHA\nJANATA BANK PLC, Chauddagram Branch, Cumilla South\nŞube Kodu: 00859\nHesap Numarası: 0100126827681\nSWIFT: JANBBDDH", status: "AKTİF" },
  { name: "DAMAL RELIEF AND DEVELOPMENT ORGANIZATION", country: "SOMALİ", region: "MOGADİŞU-1", contactName: "ISMAIL ALI MOHAMUD", phone: "252612106611", accountInfo: "Hesap Sahibi: DAMAL RELIEF AND DEVELOPMENT ORG\nZİRAAT KATILIM BANKASI SOMALİ, SWIFT: ZKBASOSM\nTL IBAN: SO450014102019000265002\nUSD IBAN: SO720014102019000265001\nEUR IBAN: SO180014102019000265003", status: "AKTİF" },
  { name: "HABITAT FOUNDATION", country: "SOMALİ", region: "MOGADİŞU-1", contactName: "YUSUF HASSAN ADOW", phone: "252615016925", accountInfo: "Hesap Sahibi: HABITAT FOUNDATION\nZİRAAT KATILIM BANKASI SOMALİ, SWIFT: ZKBASOSM\nHesap Numarası: 0102-840-211110-09000068-000\nUSD IBAN: SO770014102019000068001", status: "AKTİF" },
  { name: "GÜZEL ESER İNSANİ YARDIM DERNEĞİ", country: "YEMEN", region: "SANA-1", contactName: "HALİL BUZKAN", phone: "5345822767", accountInfo: "Hesap Sahibi: GÜZEL ESER İNSANİ YARDIM DERNEĞİ\nVAKIF KATILIM BANKASI AVCILAR ŞUBESİ, SWIFT: VAKFTRISXXX\nTL IBAN: TR02 0021 0000 0003 3290 3000 01\nUSD IBAN: TR18 0021 0000 0003 3290 3001 01\nEUR IBAN: TR88 0021 0000 0003 3290 3001 02", status: "AKTİF" },
  { name: "HABEŞİSTAN KALKINMA VE İŞBİRLİĞİ DERNEĞİ", country: "ETİYOPYA", region: "ADDİS ABABA-1", contactName: "IBRAIM HUSSEIN IBRAHIM", phone: "5528031286", accountInfo: "Hesap Sahibi: HABEŞİSTAN KALKINMA VE İŞBİRLİĞİ DERNEĞİ\nTL IBAN: TR51 0020 3000 0213 8856 0000 06\nUSD IBAN: TR78 0020 3000 0213 8856 0000 05", status: "AKTİF" },
  { name: "KOULİNA YARDIMLAŞMA VE DAYANIŞMA DERNEĞİ (KEDEV)", country: "ÇAD", region: "ENCEMİNE-1", contactName: "BECHIR HISSEINE OUTMANE", phone: "00235951242 42", accountInfo: "Hesap Sahibi: KOULLINA POUR LENTRAIDE ET LE DEVELOPPEMENT\nUnited Bank for Africa (UBA), Banka Kodu: 60008, Şube Kodu: 05702\nHesap Numarası: 70203100159\nSWIFT: UNAFTDND\nUSD Muhabir Banka: CITIBANK New York, Hesap: 36327611, SWIFT: CITIUS33XXX\nEUR Muhabir Banka: NATIXIS Paris, IBAN: FR7630007999990644608100014EUR, SWIFT: NATXFRPPXXX", status: "AKTİF" },
  { name: "IHA ULUSLARARASI İNSAN DERNEĞİ", country: "TANZANYA", region: "DARÜSSELAM-1", contactName: "ABDULAZİZ GÜVEN", phone: "5547323944", accountInfo: "Hesap Sahibi: IHA ULUSLARARASI İNSAN DERNEĞİ\nALBARAKA TÜRK KATILIM BANKASI MASLAK ŞUBESİ, SWIFT: BTFHTRISXXX\nTL IBAN: TR02 0020 3000 0903 5226 0000 01\nUSD IBAN: TR72 0020 3000 0903 5226 0000 02\nEUR IBAN: TR45 0020 3000 0903 5226 0000 03", status: "AKTİF" },
  { name: "AL - KHIDMATHUL UMMAH FOUNDATION", country: "SRİ LANKA", region: "COLOMBO", contactName: "MOHAMED FATHIH GAZZALY", phone: "94774464626", accountInfo: "Hesap Sahibi: AL - KHIDMATHUL UMMAH FOUNDATION\nHATTON NATIONAL BANK, WELLAWATTE COLOMBO\nHesap Numarası: 009010482213\nSWIFT: HBLILKLX", status: "AKTİF" },
  { name: "LAİTH RELİEF OFFİCE", country: "FİLİSTİN", region: "GAZZE-1", contactName: "OSAMA HAMDİ ALKAHLOUT", phone: "", accountInfo: "", status: "AKTİF" },
  { name: "SENABİL İNSANİ YARDIM DERNEĞİ", country: "FİLİSTİN", region: "GAZZE-1", contactName: "MUHARREM GÜNEŞ", phone: "90 2129458989", accountInfo: "", status: "AKTİF" },
];
const partnerNames = partnerCatalog.map((partner) => partner.name);
export const planningGroupTypes: Record<string, string[]> = {
  PARTNER: partnerNames,
  "CARİ": [
    "KİRA",
    "AİDAT",
    "MUHASEBE",
    "BANKA MASRAFLARI",
    "VERGİ VE HARÇLAR",
    "SİGORTA",
    "SSK",
    "KARGO VE KURYE",
    "DİĞER CARİ GİDER",
    "ELEKTRİK",
    "SU",
    "DOĞALGAZ",
    "İNTERNET",
    "TELEFON",
    "MOBİL HAT",
    "YAKIT",
    "DİĞER FATURA",
    "OFİS MALZEMESİ",
    "TEMİZLİK MALZEMESİ",
    "GIDA",
    "DEMİRBAŞ",
    "TEKNOLOJİ",
    "MOBİLYA",
    "BAKIM / ONARIM",
    "DİĞER ALIŞVERİŞ",
  ],
  PERSONEL: [
    "MAAŞ",
    "SGK PRİMİ",
    "YOL",
    "YEMEK",
    "AVANS",
    "PRİM / İKRAMİYE",
    "TEŞVİK",
    "HUZUR HAKKI",
    "TAZMİNAT",
    "DİĞER PERSONEL GİDERİ",
  ],
};
export const planningGroups = Object.keys(planningGroupTypes);
const normalizePlanningGroup = (group: string) =>
  group === "CARİ_FİRMA" ? "CARİ_FİRMA" : group === "PARTNER" ? "PARTNER" : group === "PERSONEL" || group === "PERSONEL GİDERLERİ" ? "PERSONEL" : "CARİ";
const normalizePlan = (plan: Plan): Plan => ({ ...plan, type: normalizePlanningGroup(plan.type) });
export const partnerPlanTypeGroups: Record<string, string[]> = {
  AYNİ: ["BATTANİYE", "BEBEK MAMASI", "BEYAZ EŞYA", "ÇOCUK VE HASTA BEZİ", "ELMA", "GIDA KOLİSİ", "GİYİM", "HİJYEN PAKETİ", "HURMA", "KÖMÜR / YAKACAK", "MERMER", "ODUN", "PATATES", "SOBA", "TEMİZLİK ÜRÜNLERİ", "UN"],
  BURS: ["BURS"],
  "DOĞAL AFET": ["DOĞAL AFET"],
  "FİDYE - FİTRE - YEMİN KEFARETİ": ["FİDYE", "FİTRE", "YEMİN KEFARETİ"],
  "GENEL BAĞIŞ": ["GENEL BAĞIŞ", "EKMEK BAĞIŞ"],
  "GAZZE YARDIMLARI": [
    "KIŞLIK BATTANİYE",
    "KUBBE ÇADIR",
    "BRANDA",
    "KIŞLIK YETİM GİYİM",
    "YETİM GİYİM",
    "YETİM HAMİLİĞİ",
    "SU TANKERİ",
    "EKMEK DAĞITIMI",
    "GIDA KOLİSİ",
    "SEBZE KOLİSİ",
    "TOPLU YEMEK DAĞITIMI",
    "UN DAĞITIMI",
    "AMELİYAT PROJESİ",
    "BEBEK MAMASI YARDIMI",
    "EĞİTİM ÇADIRI",
    "GENEL BAĞIŞ",
    "GAZZE ZEKÂT",
  ],
  "GIDA KOLİSİ": ["GIDA KOLİSİ"],
  "MISIR'DAKİ GAZZELİ AİLELER": ["GIDA KOLİSİ", "HİJYEN PAKETİ", "ÇOCUK ŞENLİĞİ", "ZEKAT DESTEĞİ"],
  İFTAR: ["İFTAR"],
  "KARDEŞ AİLE": ["KARDEŞ AİLE"],
  "KATARAKT AMELİYATI": ["KATARAKT AMELİYATI"],
  KUMBARA: ["KUMBARA"],
  "KUR'AN-I KERİM": ["KUR'AN-I KERİM"],
  PROMOSYON: ["PROMOSYON"],
  "YURTİÇİ YARDIMLAR": ["YURTİÇİ YARDIMLAR", "GENEL BAĞIŞ", "FATURA DESTEĞİ", "ZİMEM DEFTERİ", "NAKDİ YARDIM", "YETİM HAMİLİĞİ", "YETİM GİYİM", "GIDA KOLİSİ", "AKÜLÜ TEKERLEKLİ SANDALYE", "DERDİN DERDİMDİR"],
  "TOPLU YEMEK": ["TOPLU YEMEK"],
  YETİM: ["YETİM"],
  "YETİM GİYİM": ["YETİM GİYİM"],
  ZEKAT: ["ZEKAT"],
  "BAMBU EV": ["BAMBU EV"],
  GAZZE: ["TANKER SU", "EKMEK DAĞITIMI", "GIDA KOLİSİ", "SEBZE KOLİSİ", "TOPLU YEMEK DAĞITIMI", "UN DAĞITIMI", "AMELİYAT PROJESİ", "BEBEK MAMASI YARDIMI", "EĞİTİM ÇADIRI", "KUBBE ÇADIR", "BRANDA"],
  KURBAN: ["ADAK", "AKİKA", "NAFİLE", "ADAK / AKİKA / NAFİLE"],
  "SU KUYUSU": ["TULUMBALI", "12 MUSLUKLU"],
  SAĞLIK: ["KATARAKT AMELİYATI"],
  "KALICI ESER": ["MEDRESE İNŞAATI", "CAMİ İNŞAATI", "MESCİD İNŞAATI"],
};
const partnerPlanTypes = Object.keys(partnerPlanTypeGroups);
const partnerTaxonomyFromUnits = (units: PaymentUnit[]): Record<string, string[]> => {
  const savedTypes = units.filter((unit) => unit.group === "BAĞIŞ_TÜRÜ");
  if (!savedTypes.length) return units.some((unit) => unit.group === "BAĞIŞ_AYARLARI") ? {} : partnerPlanTypeGroups;
  const configured = savedTypes.filter((unit) => unit.status === "AKTİF");
  return Object.fromEntries(configured.map((unit) => {
    try {
      const groups = JSON.parse(unit.accountInfo ?? "[]");
      return [unit.name, Array.isArray(groups) ? Array.from(new Set(groups.map(String).filter(Boolean))) : [unit.name]];
    } catch {
      return [unit.name, [unit.name]];
    }
  }));
};
const inferPartnerPlanType = (group: string) =>
  partnerPlanTypes.find((type) => partnerPlanTypeGroups[type].includes(group)) ?? "GENEL BAĞIŞ";
const legacyPartnerGroups: Record<string, { planType: string; group: string }> = {
  ÇEŞMELİ: { planType: "GAZZE YARDIMLARI", group: "GIDA KOLİSİ" },
  TULUMBA: { planType: "GAZZE YARDIMLARI", group: "SU TANKERİ" },
  "NAFİLE KURBAN": { planType: "GENEL BAĞIŞ", group: "GENEL BAĞIŞ" },
  "CAMİ İNŞAATI": { planType: "GENEL BAĞIŞ", group: "GENEL BAĞIŞ" },
  "SU KUYUSU": { planType: "GAZZE YARDIMLARI", group: "SU TANKERİ" },
};
const planningTypeNames = Object.values(planningGroupTypes).flat();
const currentExpenseNames = (units: PaymentUnit[]) => Array.from(new Set(units
  .filter((unit) => unit.group === "CARİ" && unit.status === "AKTİF")
  .map((unit) => unit.name)))
  .sort((a, b) => a.localeCompare(b, "tr-TR"));
const currentCompanyNames = (units: PaymentUnit[]) => Array.from(new Set(units
  .filter((unit) => unit.group === "CARİ_FİRMA" && unit.status === "AKTİF")
  .map((unit) => unit.name)))
  .sort((a, b) => a.localeCompare(b, "tr-TR"));
const partnerNameAliases: Record<string, string> = {
    "BERR GLOBAL": "BERR GLOBAL ULUSLARARASI ORGANİZASYON VE DANIŞMANLIK HİZMETLERİ LTD.ŞTİ.",
    "BERR GLOBAL UGANDA": "BERR GLOBAL ULUSLARARASI ORGANİZASYON VE DANIŞMANLIK HİZMETLERİ LTD.ŞTİ.",
    "CHASM-E-OMİD": "CHASM-E-OMID CHARETY ORGANIZATION",
    "CHASHM-E-OMID CHARITY ORGANIZATION": "CHASM-E-OMID CHARETY ORGANIZATION",
    "MEWLANA": "MAWLANA ABDUR RASHID SAMAJ KALLAYAN SANGSTHA",
    "DAMAL": "DAMAL RELIEF AND DEVELOPMENT ORGANIZATION",
    "GÜZEL ESER": "GÜZEL ESER İNSANİ YARDIM DERNEĞİ",
    "HAKİD": "HABEŞİSTAN KALKINMA VE İŞBİRLİĞİ DERNEĞİ",
    "KEDEV": "KOULİNA YARDIMLAŞMA VE DAYANIŞMA DERNEĞİ (KEDEV)",
    "İNSAN DERNEĞİ": "IHA ULUSLARARASI İNSAN DERNEĞİ",
    "SENABİL": "SENABİL İNSANİ YARDIM DERNEĞİ",
};
const normalizePartnerName = (name: string) => partnerNameAliases[name] ?? name;
const plansSeed: Plan[] = [
  {
    id: 1,
    company: "BERR GLOBAL ULUSLARARASI ORGANİZASYON VE DANIŞMANLIK HİZMETLERİ LTD.ŞTİ.",
    type: "PARTNER",
    planType: "GAZZE YARDIMLARI",
    group: "GIDA KOLİSİ",
    invoiceDate: "2026-07-31",
    due: "2026-07-31",
    year: "2026",
    month: "TEMMUZ",
    amount: 2750,
    paid: 2750,
    currency: "USD",
    payment: "ÖDENDİ",
    order: "VERİLDİ",
  },
  {
    id: 2,
    company: "BERR GLOBAL ULUSLARARASI ORGANİZASYON VE DANIŞMANLIK HİZMETLERİ LTD.ŞTİ.",
    type: "PARTNER",
    planType: "GAZZE YARDIMLARI",
    group: "SU TANKERİ",
    invoiceDate: "2026-07-31",
    due: "2026-07-31",
    year: "2026",
    month: "TEMMUZ",
    amount: 1750,
    paid: 1750,
    currency: "USD",
    payment: "ÖDENDİ",
    order: "VERİLDİ",
  },
  {
    id: 3,
    company: "BERR GLOBAL ULUSLARARASI ORGANİZASYON VE DANIŞMANLIK HİZMETLERİ LTD.ŞTİ.",
    type: "PARTNER",
    planType: "GENEL BAĞIŞ",
    group: "GENEL BAĞIŞ",
    invoiceDate: "2026-06-30",
    due: "2026-06-30",
    year: "2026",
    month: "HAZİRAN",
    amount: 9636,
    paid: 9636,
    currency: "USD",
    payment: "ÖDENDİ",
    order: "VERİLDİ",
  },
  {
    id: 4,
    company: "CHASM-E-OMID CHARETY ORGANIZATION",
    type: "PARTNER",
    planType: "GENEL BAĞIŞ",
    group: "GENEL BAĞIŞ",
    invoiceDate: "2026-09-15",
    due: "2026-09-30",
    year: "2026",
    month: "EYLÜL",
    amount: 25000,
    paid: 0,
    currency: "USD",
    payment: "ÖDENMEDİ",
    order: "BEKLİYOR",
  },
  {
    id: 2026102701,
    company: "BERR GLOBAL ULUSLARARASI ORGANİZASYON VE DANIŞMANLIK HİZMETLERİ LTD.ŞTİ.",
    type: "PARTNER",
    planType: "GAZZE YARDIMLARI",
    group: "SU TANKERİ",
    invoiceDate: "2026-10-27",
    entryDate: "2026-10-27",
    due: "2026-11-15",
    year: "2026",
    month: "KASIM",
    unitPrice: 250,
    quantity: 10,
    amount: 2500,
    paid: 0,
    currency: "TRY",
    payment: "ÖDENMEDİ",
    order: "BEKLİYOR",
    description: "Örnek partner ödeme planı: 250 TL × 10 adet",
    account: "TL Nakit Kasa",
  },
  ...[
    [2026102702, "FİTRE - FİDYE - YEMİN KEFARETİ", "FİDYE", 300, 4],
    [2026102703, "FİTRE - FİDYE - YEMİN KEFARETİ", "FİTRE", 150, 8],
    [2026102704, "GAZZE YARDIMLARI", "GIDA KOLİSİ", 500, 6],
    [2026102705, "GENEL BAĞIŞ", "GENEL BAĞIŞ", 100, 10],
    [2026102706, "İFTAR", "İFTAR", 250, 10],
    [2026102707, "KUMBARA", "KUMBARA", 1000, 1],
    [2026102708, "KUR'AN-I KERİM", "KUR'AN-I KERİM", 350, 5],
    [2026102709, "YETİM GİYİM", "YETİM GİYİM", 750, 3],
    [2026102710, "YURTİÇİ YARDIMLAR", "NAKDİ YARDIM", 400, 5],
  ].map(([id, planType, group, unitPrice, quantity]) => ({
    id: Number(id),
    company: "BERR GLOBAL ULUSLARARASI ORGANİZASYON VE DANIŞMANLIK HİZMETLERİ LTD.ŞTİ.",
    type: "PARTNER",
    planType: String(planType),
    group: String(group),
    invoiceDate: "2026-10-27",
    entryDate: "2026-10-27",
    due: "2026-11-30",
    year: "2026",
    month: "KASIM",
    unitPrice: Number(unitPrice),
    quantity: Number(quantity),
    amount: Number(unitPrice) * Number(quantity),
    paid: 0,
    currency: "TRY",
    payment: "ÖDENMEDİ",
    order: "BEKLİYOR",
    description: `Örnek ${planType} / ${group} planı`,
    account: "TL Nakit Kasa",
  })),
];
const testPlanFixtures: Plan[] = Array.from({ length: 20 }, (_, index) => {
  const planType = partnerPlanTypes[index % partnerPlanTypes.length];
  const groupOptions = partnerPlanTypeGroups[planType];
  const quantity = (index % 5) + 1;
  const unitPrice = 500 + index * 25;
  const day = String((index % 20) + 1).padStart(2, "0");
  return {
    id: 2026102801 + index,
    company: partnerNames[index % partnerNames.length],
    type: "PARTNER",
    planType,
    group: groupOptions[index % groupOptions.length],
    invoiceDate: `2026-10-${day}`,
    entryDate: `2026-10-${day}`,
    due: `2026-11-${day}`,
    year: "2026",
    month: "KASIM",
    unitPrice,
    quantity,
    amount: unitPrice * quantity,
    paid: 500,
    lastPaidDate: `2026-10-${day}`,
    currency: "TRY",
    payment: unitPrice * quantity === 500 ? "ÖDENDİ" : "KISMİ",
    order: "BEKLİYOR",
    description: `Kalıcı test planı ${index + 1}`,
    account: "TL Nakit Kasa",
  };
});
plansSeed.push(...testPlanFixtures);
const foreignPlanFixtures: Plan[] = Array.from({ length: 20 }, (_, index) => {
  const currency = index < 10 ? "USD" : "EUR";
  const planType = partnerPlanTypes[index % partnerPlanTypes.length];
  const groupOptions = partnerPlanTypeGroups[planType];
  const quantity = (index % 4) + 1;
  const unitPrice = 200 + index * 10;
  const day = String((index % 20) + 1).padStart(2, "0");
  return {
    id: 2026110101 + index,
    company: partnerNames[index % partnerNames.length],
    type: "PARTNER",
    planType,
    group: groupOptions[index % groupOptions.length],
    invoiceDate: `2026-11-${day}`,
    entryDate: `2026-11-${day}`,
    due: `2026-12-${day}`,
    year: "2026",
    month: "ARALIK",
    unitPrice,
    quantity,
    amount: unitPrice * quantity,
    paid: 100,
    lastPaidDate: `2026-11-${day}`,
    currency,
    payment: unitPrice * quantity === 100 ? "ÖDENDİ" : "KISMİ",
    order: "BEKLİYOR",
    description: `Kalıcı ${currency} test planı ${index + 1}`,
    account: currency === "USD" ? "Dolar Nakit Kasa" : "Euro Nakit Kasa",
  };
});
plansSeed.push(...foreignPlanFixtures);
const testCashInFixtures: Row[] = Array.from({ length: 20 }, (_, index) => {
  const day = String((index % 20) + 1).padStart(2, "0");
  return {
    id: 2026102901 + index,
    kind: "cash-in",
    date: `2026-10-${day}`,
    recordDate: `2026-10-${day}`,
    movement: "GİRİŞ",
    movementType: index % 2 === 0 ? "SERMAYE" : "SERBEST BAĞIŞ",
    payment: index % 2 === 0 ? "NAKİT" : "BANKA",
    account: index % 2 === 0 ? "TL Nakit Kasa" : "TL Banka Hesabı",
    amount: 5000 + index * 100,
    currency: "TRY",
    debtName: `Test kasa girişi ${index + 1}`,
    note: `Kalıcı test kasa giriş kaydı ${index + 1}`,
  };
});
const testCashOutFixtures: Row[] = testPlanFixtures.map((plan, index) => ({
  id: 2026103001 + index,
  kind: "cash-out",
  planId: plan.id,
  date: plan.lastPaidDate ?? plan.invoiceDate,
  recordDate: plan.lastPaidDate ?? plan.invoiceDate,
  movement: "ÇIKIŞ",
  movementType: "PARTNER ÖDEMESİ",
  payment: "NAKİT",
  account: "TL Nakit Kasa",
  amount: 500,
  currency: "TRY",
  note: `Kalıcı test plan ödemesi ${index + 1}`,
}));
const testVirmanFixtures: Row[] = Array.from({ length: 20 }, (_, index) => {
  const day = String((index % 20) + 1).padStart(2, "0");
  return {
    id: 2026103101 + index,
    kind: "currency",
    date: `2026-10-${day}`,
    recordDate: `2026-10-${day}`,
    movement: "VİRMAN",
    movementType: "VİRMAN",
    payment: "BANKA",
    account: "TL Banka Hesabı",
    amount: 100 + index * 10,
    currency: "TRY",
    targetPayment: "NAKİT",
    targetAmount: 100 + index * 10,
    targetCurrency: "TRY",
    rate: 1,
    note: `Kalıcı test banka-kasa virmanı ${index + 1}`,
  };
});
const foreignCashInFixtures: Row[] = foreignPlanFixtures.map((plan, index) => ({
  id: 2026110201 + index,
  kind: "cash-in",
  date: plan.invoiceDate,
  recordDate: plan.invoiceDate,
  movement: "GİRİŞ",
  movementType: "SERMAYE",
  payment: "NAKİT",
  account: plan.currency === "USD" ? "Dolar Nakit Kasa" : "Euro Nakit Kasa",
  amount: 3000 + index * 100,
  currency: plan.currency,
  debtName: `${plan.currency} test kasa girişi ${index + 1}`,
  note: `Kalıcı ${plan.currency} test kasa giriş kaydı ${index + 1}`,
}));
const foreignCashOutFixtures: Row[] = foreignPlanFixtures.map((plan, index) => ({
  id: 2026110301 + index,
  kind: "cash-out",
  planId: plan.id,
  date: plan.lastPaidDate ?? plan.invoiceDate,
  recordDate: plan.lastPaidDate ?? plan.invoiceDate,
  movement: "ÇIKIŞ",
  movementType: "PARTNER ÖDEMESİ",
  payment: "NAKİT",
  account: plan.currency === "USD" ? "Dolar Nakit Kasa" : "Euro Nakit Kasa",
  amount: 100,
  currency: plan.currency,
  note: `Kalıcı ${plan.currency} test plan ödemesi ${index + 1}`,
}));
const foreignVirmanFixtures: Row[] = Array.from({ length: 20 }, (_, index) => {
  const targetCurrency = index % 2 === 0 ? "USD" : "EUR";
  const targetAmount = 30 + index;
  return {
    id: 2026110401 + index,
    kind: "currency",
    date: `2026-11-${String((index % 20) + 1).padStart(2, "0")}`,
    recordDate: `2026-11-${String((index % 20) + 1).padStart(2, "0")}`,
    movement: "VİRMAN",
    movementType: "VİRMAN",
    payment: "BANKA",
    account: "TL Banka Hesabı",
    amount: 1000,
    currency: "TRY",
    targetPayment: "NAKİT",
    targetAmount,
    targetCurrency,
    rate: targetAmount / 1000,
    note: `Kalıcı TL-${targetCurrency} test virmanı ${index + 1}`,
  };
});
const foreignAccountCashInFixtures: Row[] = ["USD", "EUR"].flatMap((currency, currencyIndex) =>
  accountTypes.map((payment, accountIndex) => ({
    id: 2026110601 + currencyIndex * accountTypes.length + accountIndex,
    kind: "cash-in" as const,
    date: `2026-11-${String(21 + accountIndex).padStart(2, "0")}`,
    recordDate: `2026-11-${String(21 + accountIndex).padStart(2, "0")}`,
    movement: "GİRİŞ",
    movementType: "SERMAYE",
    payment,
    account: accounts.find((item) => item.currency === currency && item.type === payment)?.name ?? "",
    amount: 5000 + currencyIndex * 1000 + accountIndex * 500,
    currency,
    debtName: `${currency} ${payment} kasa görünüm testi`,
    note: `${currency} ${payment} kasası için kalıcı örnek bakiye`,
  })),
);
const accountTransferScenarios = [
  ["USD", "BANKA", "USD", "NAKİT", 400, 1],
  ["USD", "NAKİT", "USD", "BANKA", 250, 1],
  ["EUR", "BANKA", "EUR", "NAKİT", 400, 1],
  ["EUR", "NAKİT", "EUR", "BANKA", 250, 1],
  ["USD", "ÇEK", "EUR", "ÇEK", 300, 0.92],
  ["EUR", "SENET", "USD", "SENET", 300, 1.08],
  ["TRY", "BANKA", "USD", "BANKA", 3300, 0.03],
  ["TRY", "NAKİT", "EUR", "NAKİT", 3600, 0.028],
  ["USD", "KREDİ KARTI", "TRY", "KREDİ KARTI", 100, 33],
  ["EUR", "KREDİ KARTI", "TRY", "BANKA", 100, 36],
] as const;
const accountTransferFixtures: Row[] = accountTransferScenarios.map(([currency, payment, targetCurrency, targetPayment, amount, rate], index) => ({
  id: 2026110701 + index,
  kind: "currency",
  date: `2026-11-${String(11 + index).padStart(2, "0")}`,
  recordDate: `2026-11-${String(11 + index).padStart(2, "0")}`,
  movement: "VİRMAN",
  movementType: "VİRMAN",
  payment,
  account: accounts.find((item) => item.currency === currency && item.type === payment)?.name ?? "",
  amount,
  currency,
  targetPayment,
  targetAmount: Math.round(amount * rate * 100) / 100,
  targetCurrency,
  rate,
  note: `${currency} ${payment} → ${targetCurrency} ${targetPayment} hesap geçişi testi`,
}));
const legacyPlanPaymentFixtures: Row[] = plansSeed
  .filter((plan) => [1, 2, 3].includes(plan.id) && plan.paid > 0)
  .map((plan, index) => ({
    id: 2026110501 + index,
    kind: "cash-out",
    planId: plan.id,
    date: plan.lastPaidDate ?? plan.invoiceDate,
    recordDate: plan.lastPaidDate ?? plan.invoiceDate,
    movement: "ÇIKIŞ",
    movementType: "PARTNER ÖDEMESİ",
    payment: "NAKİT",
    account: "Dolar Nakit Kasa",
    amount: plan.paid,
    currency: "USD",
    note: `Eski plan ödeme mutabakatı: ${plan.company} / ${plan.group}`,
  }));
const rowsSeed: Row[] = [
  ...testCashInFixtures,
  ...testCashOutFixtures,
  ...testVirmanFixtures,
  ...foreignCashInFixtures,
  ...foreignCashOutFixtures,
  ...foreignVirmanFixtures,
  ...foreignAccountCashInFixtures,
  ...accountTransferFixtures,
  ...legacyPlanPaymentFixtures,
];
const partnerUnitsSeed: PaymentUnit[] = partnerCatalog.map((partner, index) => ({
  id: 101 + index,
  scope: "Genel",
  group: "PARTNER",
  name: partner.name,
  branch,
  country: partner.country,
  region: partner.region,
  phone: partner.phone,
  contactName: partner.contactName,
  accountInfo: partner.accountInfo,
  status: partner.status,
}));
const expenseUnitsSeed: PaymentUnit[] = planningGroups
  .filter((group) => group !== "PARTNER" && group !== "PERSONEL")
  .flatMap((group, groupIndex) =>
    planningGroupTypes[group].map((name, typeIndex) => ({
      id: 1000 + groupIndex * 100 + typeIndex,
      scope: "Genel",
      group,
      name,
      branch,
      country: "",
      region: "",
      phone: "",
      status: "AKTİF" as PaymentUnit["status"],
    })),
  );
const donationTypeUnitsSeed: PaymentUnit[] = Object.entries(partnerPlanTypeGroups).map(([name, groups], index) => ({
  id: 5000 + index,
  scope: "Genel",
  group: "BAĞIŞ_TÜRÜ",
  name,
  branch,
  country: "",
  region: "",
  phone: "",
  accountInfo: JSON.stringify(groups),
  status: "AKTİF",
}));
const donationSettingsMarker: PaymentUnit = { id: 5999, scope: "Genel", group: "BAĞIŞ_AYARLARI", name: "YAPILANDIRILDI", branch, country: "", region: "", phone: "", status: "AKTİF" };
const paymentUnitsSeed: PaymentUnit[] = [...partnerUnitsSeed, ...expenseUnitsSeed, ...donationTypeUnitsSeed, donationSettingsMarker];
const completePaymentUnits = (saved: unknown): PaymentUnit[] => {
  const savedUnits = Array.isArray(saved) ? saved as PaymentUnit[] : [];
  if (!savedUnits.length) return paymentUnitsSeed;
  const normalized = savedUnits
    .map((unit) => ({ ...unit, group: ["BAĞIŞ_TÜRÜ", "BAĞIŞ_AYARLARI", "CARİ_FİRMA"].includes(unit.group) ? unit.group : normalizePlanningGroup(unit.group) }))
    .filter((unit) => unit?.name)
    .filter((unit) => unit.group !== "PERSONEL" || !planningGroupTypes.PERSONEL.includes(unit.name))
    .filter((unit, index, allUnits) => allUnits.findIndex((item) => item.group === unit.group && item.name === unit.name) === index);
  return normalized.some((unit) => unit.group === "BAĞIŞ_AYARLARI") ? normalized : [...normalized, ...donationTypeUnitsSeed, donationSettingsMarker];
};

export default function Home() {
  const [page, setPage] = useState<Page>("home"),
    [open, setOpen] = useState<"in" | "reports" | "settings" | null>(null),
    [rows, setRows] = useState<Row[]>([]),
    [plans, setPlans] = useState<Plan[]>([]),
    [units, setUnits] = useState<PaymentUnit[]>(paymentUnitsSeed),
    [paying, setPaying] = useState<{ plan: Plan; correction: boolean } | null>(null),
    [notice, setNotice] = useState(""),
    [mobile, setMobile] = useState(false),
    [authenticated, setAuthenticated] = useState(false),
    [currentUser, setCurrentUser] = useState(""),
    [currentRole, setCurrentRole] = useState<"admin" | "user">("user"),
    [authReady, setAuthReady] = useState(false),
    [dataReady, setDataReady] = useState(false),
    [dataRevision, setDataRevision] = useState(0),
    [navigating, setNavigating] = useState(false),
    [notificationsOpen, setNotificationsOpen] = useState(false),
    [notificationsSeen, setNotificationsSeen] = useState(false);
  const revisionRef = useRef(0);
  const remoteSignatureRef = useRef("__loading__");
  const latestStateRef = useRef({ rows, plans, units });
  const savingRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const navigationTimerRef = useRef<number | null>(null);
  latestStateRef.current = { rows, plans, units };
  useEffect(() => {
    const restoreSession = async () => {
      try {
        const response = await fetch("/api/auth", { cache: "no-store" });
        const result = await response.json() as { authenticated?: boolean; username?: string; role?: "admin" | "user" };
        setAuthenticated(Boolean(result.authenticated));
        setCurrentUser(result.username ?? "");
        setCurrentRole(result.role ?? "user");
      } catch {
        setAuthenticated(false);
      } finally {
        setAuthReady(true);
      }
    };
    void restoreSession();
  }, []);
  useEffect(() => {
    let stopped = false;
    const clearObsoleteBrowserCaches = async () => {
      try {
        if ("serviceWorker" in navigator) {
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(registrations.map((registration) => registration.unregister()));
        }
        if ("caches" in window) {
          const cacheNames = await caches.keys();
          await Promise.all(cacheNames.map((cacheName) => caches.delete(cacheName)));
        }
      } catch { /* Eski tarayıcılarda normal akış devam eder. */ }
    };
    const checkVersion = async () => {
      try {
        const response = await fetch(`/api/version?t=${Date.now()}`, { cache: "no-store" });
        if (!response.ok || stopped) return;
        const { version } = await response.json() as { version?: string };
        const loadedVersion = document.documentElement.dataset.buildVersion;
        if (version && loadedVersion && version !== "local" && loadedVersion !== "local" && version !== loadedVersion) {
          const url = new URL(window.location.href);
          url.searchParams.set("_v", version.slice(0, 12));
          window.location.replace(url.toString());
        }
      } catch { /* Ağ yoksa mevcut sürüm çalışmaya devam eder. */ }
    };
    void clearObsoleteBrowserCaches();
    void checkVersion();
    const timer = window.setInterval(checkVersion, 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void checkVersion(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  useEffect(() => {
    // Legacy tarayıcı verileri artık finansal kaynak olarak kullanılmıyor.
    if (remoteSignatureRef.current !== "__legacy__") return;
    try {
      const needsTestFixtures = localStorage.getItem("mks-test-fixtures-v1") !== "done";
      const needsForeignFixtures = localStorage.getItem("mks-test-fixtures-v2") !== "done";
      const needsAuditFixtures = localStorage.getItem("mks-test-fixtures-v3") !== "done";
      const needsAccountFixtures = localStorage.getItem("mks-test-fixtures-v4") !== "done";
      const snapshot = JSON.parse(localStorage.getItem("mks-finance-snapshot") ?? "null") as { rows?: Row[]; plans?: Plan[] } | null;
      const savedRows = snapshot?.rows ? JSON.stringify(snapshot.rows) : localStorage.getItem("mks-cash-rows");
      const savedPlans = snapshot?.plans ? JSON.stringify(snapshot.plans) : localStorage.getItem("mks-payment-plans");
      if (savedRows) {
        const storedRows = JSON.parse(savedRows) as Row[];
        const normalizedRows = storedRows
          .filter((row) => !isSterling(row.currency) && !isSterling(row.targetCurrency))
          .map((row) => ({
            ...row,
            account: normalizeAccountName(row.account),
            payment: normalizeAccountName(row.payment),
            targetPayment: row.targetPayment ? normalizeAccountName(row.targetPayment) : row.targetPayment,
          }));
        const pendingRowFixtures = rowsSeed.filter((fixture) =>
          (needsTestFixtures && fixture.id >= 2026102901 && fixture.id <= 2026103120)
          || (needsForeignFixtures && fixture.id >= 2026110201 && fixture.id <= 2026110503)
          || (needsAuditFixtures && fixture.id >= 2026110501 && fixture.id <= 2026110503)
          || (needsAccountFixtures && fixture.id >= 2026110601 && fixture.id <= 2026110710));
        setRows(needsTestFixtures || needsForeignFixtures || needsAuditFixtures || needsAccountFixtures
          ? [
              ...pendingRowFixtures.filter((fixture) => !normalizedRows.some((row) => row.id === fixture.id)),
              ...normalizedRows,
            ]
          : normalizedRows);
      }
      if (savedPlans) {
        const storedPlans = JSON.parse(savedPlans) as Plan[];
        const storedPaymentRows = savedRows ? JSON.parse(savedRows) as Row[] : [];
        const normalizedPlans = storedPlans.map((plan) => {
            const amount = Math.max(0, Number(plan.amount) || 0);
            const paid = Math.min(amount, Math.max(0, Number(plan.paid) || 0));
            const transactionDate = storedPaymentRows
              .filter((row) => row.planId === plan.id && isValidIsoDate(row.date))
              .map((row) => row.date)
              .sort()
              .at(-1);
            const inferredPaymentDate = paid > 0
              ? transactionDate
                ?? (isValidIsoDate(plan.lastPaidDate) ? plan.lastPaidDate : undefined)
                ?? (isValidIsoDate(plan.invoiceDate) ? plan.invoiceDate : undefined)
                ?? (isValidIsoDate(plan.due) ? plan.due : undefined)
              : undefined;
            const isPartnerPlan = partnerNames.includes(normalizePartnerName(plan.company)) || plan.type === "PARTNER";
            const legacyGroup = isPartnerPlan ? legacyPartnerGroups[plan.group] : undefined;
            const normalizedPlanType = isPartnerPlan
              ? legacyGroup?.planType ?? plan.planType ?? inferPartnerPlanType(plan.group)
              : plan.planType ?? plan.company;
            return {
              ...plan,
              company: normalizePartnerName(plan.company),
              account: normalizeAccountName(plan.account),
              type: partnerNames.includes(normalizePartnerName(plan.company))
                ? "PARTNER"
                : plan.type,
              planType: normalizedPlanType,
              group: legacyGroup?.group ?? plan.group,
              amount,
              paid,
              lastPaidDate: inferredPaymentDate,
              payment: planStatus(amount, paid),
            };
          }).filter(
            (plan) =>
              planningTypeNames.includes(plan.company) && !isSterling(plan.currency),
          );
        const fixturePlans = plansSeed.filter((plan) =>
          (needsTestFixtures && plan.id >= 2026102701 && plan.id <= 2026102820)
          || (needsForeignFixtures && plan.id >= 2026110101 && plan.id <= 2026110120));
        setPlans(
          needsTestFixtures || needsForeignFixtures
            ? [
                ...fixturePlans.filter((fixture) => !normalizedPlans.some((plan) => plan.id === fixture.id)),
                ...normalizedPlans,
              ]
            : normalizedPlans,
        );
      }
      localStorage.setItem("mks-test-fixtures-v1", "done");
      localStorage.setItem("mks-test-fixtures-v2", "done");
      localStorage.setItem("mks-test-fixtures-v3", "done");
      localStorage.setItem("mks-test-fixtures-v4", "done");
    } catch {
      localStorage.removeItem("mks-cash-rows");
      localStorage.removeItem("mks-payment-plans");
      localStorage.removeItem("mks-finance-snapshot");
    } finally {
      setDataReady(true);
    }
  }, []);
  useEffect(() => {
    // Merkezi veritabanına geçişten sonra localStorage'a finansal veri yazma.
    if (remoteSignatureRef.current !== "__legacy__") return;
    if (!dataReady) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.removeItem("mks-cash-rows");
        localStorage.removeItem("mks-payment-plans");
        localStorage.setItem("mks-finance-snapshot", JSON.stringify({ rows, plans }));
      } catch {
        setNotice("Kayıt alanı doldu. Verilerin kaybolmaması için CSV yedeği alın ve eski kayıtları arşivleyin.");
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [rows, plans, dataReady]);
  useEffect(() => {
    if (!authReady || !authenticated) return;
    let stopped = false;
    const applyRemote = (state: { revision: number; rows: Row[]; plans: Plan[]; units: PaymentUnit[] }) => {
      const sharedUnits = state.units.length ? completePaymentUnits(state.units) : paymentUnitsSeed;
      const snapshot = { rows: state.rows, plans: state.plans.map(normalizePlan), units: sharedUnits };
      revisionRef.current = state.revision;
      setDataRevision(state.revision);
      remoteSignatureRef.current = JSON.stringify(snapshot);
      latestStateRef.current = snapshot;
      setRows(snapshot.rows);
      setPlans(snapshot.plans);
      setUnits(snapshot.units);
    };
    const loadRemote = async (force = false) => {
      const requestSignature = JSON.stringify(latestStateRef.current);
      const expectedRemoteSignature = remoteSignatureRef.current;
      try {
        const response = await fetch(`/api/state?t=${Date.now()}`, { cache: "no-store" });
        if (!response.ok) throw new Error("Ortak veriler alınamadı.");
        const state = await response.json() as { revision: number; rows: Row[]; plans: Plan[]; units: PaymentUnit[] };
        if (stopped) return;
        const currentSignature = JSON.stringify(latestStateRef.current);
        const localChangedDuringRequest = currentSignature !== requestSignature;
        const requestStartedClean = expectedRemoteSignature === "__loading__" || requestSignature === expectedRemoteSignature;
        if (!force && (savingRef.current || localChangedDuringRequest || !requestStartedClean)) return;
        applyRemote(state);
        setDataReady(true);
        ["mks-finance-snapshot", "mks-cash-rows", "mks-payment-plans", "mks-payment-units"].forEach((key) => localStorage.removeItem(key));
      } catch {
        if (!stopped) setNotice("Merkezi veritabanına ulaşılamadı. Bağlantıyı kontrol edin.");
      }
    };
    void loadRemote(true);
    const timer = window.setInterval(() => {
      const currentSignature = JSON.stringify(latestStateRef.current);
      if (!savingRef.current && (remoteSignatureRef.current === "__loading__" || currentSignature === remoteSignatureRef.current)) void loadRemote();
    }, 2000);
    const onVisible = () => {
      if (document.visibilityState === "visible" && !savingRef.current) void loadRemote();
    };
    const onFocus = () => { if (!savingRef.current) void loadRemote(); };
    const onOnline = () => { if (!savingRef.current) void loadRemote(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
    };
  }, [authReady, authenticated]);
  useEffect(() => {
    if (!dataReady) return;
    const persist = async () => {
      if (savingRef.current) return;
      const snapshot = latestStateRef.current;
      const signature = JSON.stringify(snapshot);
      if (signature === remoteSignatureRef.current) return;
      savingRef.current = true;
      try {
        const response = await fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision: revisionRef.current, ...snapshot }),
        });
        if (response.status === 409) {
          const latest = await fetch(`/api/state?t=${Date.now()}`, { cache: "no-store" });
          if (!latest.ok) throw new Error();
          const state = await latest.json() as { revision: number; rows: Row[]; plans: Plan[]; units: PaymentUnit[] };
          const sharedUnits = state.units.length ? completePaymentUnits(state.units) : paymentUnitsSeed;
          const remote = { rows: state.rows, plans: state.plans.map(normalizePlan), units: sharedUnits };
          const baseline = JSON.parse(remoteSignatureRef.current) as { rows: Row[]; plans: Plan[]; units: PaymentUnit[] };
          const merged = {
            rows: mergeConcurrentChanges(baseline.rows, snapshot.rows, remote.rows, (row) => String(row.id)),
            plans: mergeConcurrentChanges(baseline.plans, snapshot.plans, remote.plans, (plan) => String(plan.id)),
            units: mergeConcurrentChanges(baseline.units, snapshot.units, remote.units, (unit) => `${unit.group}:${unit.name}`),
          };
          revisionRef.current = state.revision;
          setDataRevision(state.revision);
          remoteSignatureRef.current = JSON.stringify(remote);
          latestStateRef.current = merged;
          setRows(merged.rows);
          setPlans(merged.plans);
          setUnits(merged.units);
          setNotice("Başka bir bilgisayardaki değişikliklerle kayıt birleştirildi ve yeniden kaydediliyor.");
          return;
        }
        if (!response.ok) throw new Error();
        const result = await response.json() as { revision: number };
        revisionRef.current = result.revision;
        setDataRevision(result.revision);
        remoteSignatureRef.current = signature;
      } catch {
        setNotice("Değişiklik merkezi veritabanına kaydedilemedi. Bağlantıyı kontrol edin.");
      } finally {
        savingRef.current = false;
        if (JSON.stringify(latestStateRef.current) !== remoteSignatureRef.current) {
          saveTimerRef.current = window.setTimeout(() => void persist(), 500);
        }
      }
    };
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => void persist(), 300);
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [rows, plans, units, dataReady]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  const go = (p: Page) => {
    if (p === page) { setMobile(false); return; }
    setNavigating(true);
    setPage(p);
    setMobile(false);
    if (navigationTimerRef.current) window.clearTimeout(navigationTimerRef.current);
    navigationTimerRef.current = window.setTimeout(() => setNavigating(false), 360);
  };
  useEffect(() => () => {
    if (navigationTimerRef.current) window.clearTimeout(navigationTimerRef.current);
  }, []);
  if (!authReady) return <MksLoader message="Güvenli oturum hazırlanıyor" />;
  if (!authenticated)
    return (
      <Login
        onLogin={async (username, password, remember) => {
          const response = await fetch("/api/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password, remember }),
          });
          if (response.ok) {
            const result = await response.json() as { username?: string; role?: "admin" | "user" };
            setDataReady(false);
            setAuthenticated(true);
            setCurrentUser(result.username ?? username);
            setCurrentRole(result.role ?? "user");
          }
          return response.ok;
        }}
      />
    );
  if (!dataReady) return <MksLoader message="Finansal veriler yükleniyor" />;
  const notificationLimit = new Date(`${today}T00:00:00`);
  notificationLimit.setDate(notificationLimit.getDate() + 7);
  const notificationLimitIso = notificationLimit.toLocaleDateString("sv-SE");
  const dueNotifications = plans
    .filter((plan) => plan.amount - plan.paid > 0 && isValidIsoDate(plan.due) && plan.due >= today && plan.due <= notificationLimitIso)
    .sort((a, b) => a.due.localeCompare(b.due));
  return (
    <div className="shell">
      {navigating ? <MksLoader compact message="Ekran hazırlanıyor" /> : null}
      {mobile && <button className="menu-backdrop" aria-label="Menüyü kapat" onClick={() => setMobile(false)} />}
      <aside className={mobile ? "side show" : "side"}>
        <div className="side-brand" onClick={() => go("home")}>
          <div className="brand-logo-frame">
            <Image src={mksLogo} alt="MKS" priority />
          </div>
          <div>
            <small>Güvenli finansal çözümler</small>
          </div>
          <button
            aria-label="Menüyü kapat"
            onClick={(e) => {
              e.stopPropagation();
              setMobile(false);
            }}
          >
            <X />
          </button>
        </div>
        <nav>
          <Nav
            text="GENEL KASA"
            active={page === "home"}
            open={false}
            expandable={false}
            click={() => go("home")}
            icon={<Landmark />}
          />
          <Nav
            text="KASA GİRİŞ"
            active={["cash-in", "transfer", "currency"].includes(page)}
            open={open === "in"}
            click={() => setOpen(open === "in" ? null : "in")}
            icon={<Banknote />}
          />
          {open === "in" && (
            <div className="sub">
              <Sub
                text="Kasa Giriş"
                on={page === "cash-in"}
                click={() => go("cash-in")}
              />
              <Sub
                text="Kasa Virman"
                on={page === "currency"}
                click={() => go("currency")}
              />
            </div>
          )}
          <Nav
            text="KASA ÇIKIŞ"
            active={page === "cash-out"}
            open={false}
            expandable={false}
            click={() => go("cash-out")}
            icon={<Banknote />}
          />
          <Nav text="RAPORLAR" active={page in reportTitles} open={open === "reports"} click={() => setOpen(open === "reports" ? null : "reports")} icon={<FileSpreadsheet />} />
          {open === "reports" && <div className="sub">{Object.entries(reportTitles).map(([key, label]) => <Sub key={key} text={label} on={page === key} click={() => go(key as ReportPage)} />)}</div>}
          <Nav
            text="PLANLAMA"
            active={page === "planning"}
            open={false}
            expandable={false}
            click={() => go("planning")}
            icon={<CalendarDays />}
          />
          {currentRole === "admin" ? <>
            <Nav
              text="AYARLAR"
              active={page.startsWith("settings-")}
              open={open === "settings"}
              click={() => setOpen(open === "settings" ? null : "settings")}
              icon={<Settings />}
            />
            {open === "settings" && <div className="sub">
              <Sub text="Kullanıcı Yönetimi" on={page === "settings-users"} click={() => go("settings-users")} />
              <Sub text="Partner Yönetimi" on={page === "settings-partners"} click={() => go("settings-partners")} />
              <Sub text="Bağış Türleri ve Grupları" on={page === "settings-donations"} click={() => go("settings-donations")} />
              <Sub text="Cari Gider Kalemleri" on={page === "settings-expenses"} click={() => go("settings-expenses")} />
              <Sub text="Personel Yönetimi" on={page === "settings-personnel"} click={() => go("settings-personnel")} />
              <Sub text="Bordro İşlemleri" on={page === "settings-payroll"} click={() => go("settings-payroll")} />
            </div>}
          </> : null}
        </nav>
        <div className="year">
          <small>ÇALIŞMA DÖNEMİ</small>
          <b>MKS 2026</b>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="hamb"
            aria-label="Menüyü aç"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>
          <label className="top-search">
            <Search />
            <input aria-label="Menüde ara" placeholder="Firma, fatura, ödeme planı veya müşteri ara..." />
          </label>
          <div className="crumb">
            KASA <span>›</span> {title(page)}
          </div>
          <div className="profile">
            <span className="profile-avatar">{(currentUser || "MKS").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toLocaleUpperCase("tr-TR")}</span>
            <div>
              {currentUser || "MKS KULLANICISI"} <small>{branch}</small>
            </div>
            <div className="notification-center">
              <button
                className={`notification-trigger ${dueNotifications.length && !notificationsSeen ? "unread" : ""}`}
                type="button"
                aria-label={`Bildirimler${dueNotifications.length ? `, ${dueNotifications.length} ödeme uyarısı` : ""}`}
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((current) => !current)}
              >
                <Bell />
                {dueNotifications.length ? <span>{dueNotifications.length}</span> : null}
              </button>
              {notificationsOpen ? <div className="notification-panel">
                <div className="notification-panel-title">
                  <div><strong>Bildirimler</strong><small>7 gün içinde vadesi gelen ödemeler</small></div>
                  <div className="notification-panel-actions">
                    {dueNotifications.length && !notificationsSeen ? <button className="notification-mark-read" type="button" onClick={() => setNotificationsSeen(true)}>Okundu olarak işaretle</button> : null}
                    <button type="button" aria-label="Bildirimleri kapat" onClick={() => setNotificationsOpen(false)}><X /></button>
                  </div>
                </div>
                <div className="notification-list">
                  {dueNotifications.length ? dueNotifications.map((plan) => <button
                    type="button"
                    className="notification-item"
                    key={plan.id}
                    onClick={() => { setNotificationsOpen(false); go("cash-out"); }}
                  >
                    <span><Clock3 /></span>
                    <div><strong>{plan.company}</strong><small>{plan.planType ?? plan.group} · {plan.group}</small><b>{fmt(Math.max(0, plan.amount - plan.paid), currencyCode(plan.currency))} · {formatDate(plan.due)}</b></div>
                  </button>) : <div className="notification-empty"><CheckCircle2 /><span>Önümüzdeki 7 gün içinde vadesi gelen ödeme yok.</span></div>}
                </div>
              </div> : null}
            </div>
            <CircleUserRound />
            <button
              className="logout"
              title="Çıkış yap"
              aria-label="Çıkış yap"
              onClick={async () => {
                await fetch("/api/auth", { method: "DELETE" });
                setAuthenticated(false);
                setCurrentUser("");
              }}
            >
              <LogOut />
            </button>
          </div>
        </header>
        {dueNotifications.length && !notificationsSeen ? <button
          type="button"
          className="global-notification-reminder"
          onClick={() => setNotificationsOpen(true)}
        ><Bell /><strong>Bildirim kutunuzu kontrol edin</strong><span>7 gün içinde vadesi gelen {dueNotifications.length} ödeme bulunuyor.</span></button> : null}
        <div className="workspace">
          {page in reportTitles ? (
            <Reports key={`${page}:${dataRevision}`} type={page as ReportPage} rows={rows} plans={plans} units={units} />
          ) : page === "home" ? (
            <Summary rows={rows} />
          ) : page === "planning" ? (
            <Planning plans={plans} setPlans={setPlans} units={units} setUnits={setUnits} openPay={(plan) => setPaying({ plan, correction: false })} />
          ) : page.startsWith("settings-") ? (
            <UserSettings view={page as "settings-users" | "settings-partners" | "settings-donations" | "settings-expenses" | "settings-personnel" | "settings-payroll"} units={units} setUnits={setUnits} plans={plans} setPlans={setPlans} rows={rows} />
          ) : page === "cash-out" ? (
            <CashOut
              plans={plans}
              rows={rows}
              units={units}
              openPay={(plan, correction = false) => setPaying({ plan, correction })}
              deletePlan={(plan) => {
                if (!window.confirm(`${plan.company} kaydı ve bu kayda bağlı ödeme hareketleri silinsin mi?`)) return;
                setPlans(plans.filter((item) => item.id !== plan.id));
                setRows(rows.filter((row) => row.planId !== plan.id));
                setNotice(`${plan.company} ödeme planı silindi.`);
              }}
            />
          ) : (
            <CashPage key={page} type={page as "cash-in" | "transfer" | "currency"} rows={rows} setRows={setRows} currentUser={currentUser} />
          )}
        </div>
        <footer>MKS Ön Muhasebe ©2026</footer>
      </main>
      {paying && (
        <Payment
          plan={paying.plan}
          correction={paying.correction}
          transactions={rows.filter((row) => row.planId === paying.plan.id)}
          rows={rows}
          units={units}
          currentUser={currentUser}
          close={() => setPaying(null)}
          pay={(amount, account, note, planType, paymentGroup, paymentDate) => {
            const activePlan = paying.plan;
            const updatedCompany = activePlan.company;
            const updatedGroup = activePlan.type === "PERSONEL" ? activePlan.group : paymentGroup;
            if (paying.correction) {
              const correctedPaid = Math.min(amount, activePlan.amount);
              if (correctedPaid <= 0) return;
              setPlans(plans.map((plan) => plan.id === activePlan.id ? {
                ...plan,
                planType,
                company: updatedCompany,
                group: updatedGroup,
                paid: correctedPaid,
                account,
                lastPaidDate: paymentDate,
                payment: planStatus(plan.amount, correctedPaid),
              } : plan));
              setRows([
                {
                  id: createNumericId(),
                  date: paymentDate,
                  recordDate: today,
                  movement: "ÇIKIŞ",
                  payment: accounts.find((item) => item.name === account)?.type ?? "NAKİT",
                  account,
                  amount: correctedPaid,
                  currency: activePlan.currency,
                  note: `${updatedCompany} - ${note || updatedGroup} (güncellendi)`,
                  planId: activePlan.id,
                },
                ...rows.filter((row) => row.planId !== activePlan.id),
              ]);
              setNotice(`${fmt(correctedPaid, activePlan.currency)} tutarındaki ödeme güncellendi.`);
              setPaying(null);
              return;
            }
            const remaining = Math.max(0, activePlan.amount - activePlan.paid);
            const paidAmount = Math.min(amount, remaining);
            if (paidAmount <= 0) return;
            setPlans(
              plans.map((p) =>
                p.id === activePlan.id
                  ? {
                      ...p,
                      planType,
                      company: updatedCompany,
                      group: updatedGroup,
                      paid: p.paid + paidAmount,
                      account,
                      lastPaidDate: paymentDate,
                      payment: planStatus(p.amount, p.paid + paidAmount),
                    }
                  : p,
              ),
            );
            setRows([
              {
                id: createNumericId(),
                date: paymentDate,
                recordDate: today,
                movement: "ÇIKIŞ",
                payment: accounts.find((item) => item.name === account)?.type ?? "NAKİT",
                account,
                amount: paidAmount,
                currency: activePlan.currency,
                note: `${updatedCompany} - ${note || updatedGroup}`,
                planId: activePlan.id,
              },
              ...rows,
            ]);
            setNotice(
              `${fmt(paidAmount, activePlan.currency)} ödeme kaydedildi ve ${account} hesabından düşüldü.`,
            );
            setPaying(null);
          }}
        />
      )}
      {notice ? (
        <div className="success-toast" role="status" aria-live="polite">
          <CheckCircle2 />
          <span>{notice}</span>
          <button aria-label="Bildirimi kapat" onClick={() => setNotice("")}>
            <X />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function MksLoader({ message, compact = false }: { message: string; compact?: boolean }) {
  return <div className={compact ? "mks-loader mks-loader-overlay" : "mks-loader"} role="status" aria-live="polite" aria-label={message}>
    <div className="mks-loader-glow" aria-hidden="true" />
    <div className="mks-loader-card">
      <div className="mks-loader-logo"><Image src={mksLogo} alt="MKS" priority={!compact} /></div>
      <div className="mks-loader-orbit" aria-hidden="true"><i /><i /><i /></div>
      <strong>{message}</strong>
      <span>Güvenli finansal çözümler</span>
      <div className="mks-loader-progress" aria-hidden="true"><b /></div>
    </div>
  </div>;
}

function Login({ onLogin }: { onLogin: (username: string, password: string, remember: boolean) => Promise<boolean> }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const accepted = await onLogin(username, password, remember);
      if (accepted) {
        setError("");
        return;
      }
    } catch {
      setError("Giriş servisine ulaşılamadı.");
      return;
    }
    setError("Kullanıcı adı veya şifre hatalı.");
  };
  return (
    <main className="login-page">
      <section className="login-presentation">
        <div className="login-brand">
          <span className="login-logo-frame">
            <Image src={mksLogo} alt="MKS" priority />
          </span>
          <div>
            <small>Muhasebe Kontrol Sistemi</small>
          </div>
        </div>
        <div className="login-message">
          <span className="secure-chip" aria-hidden="true" />
          <h1>
            Finansal
            <br />
            kontrol, daha<br /><em>aydınlık yarınlar.</em>
          </h1>
          <p>
            Tüm finansal süreçlerinizi tek platformda yönetin, kontrolü elinizde tutun, geleceğe güvenle ilerleyin.
          </p>
        </div>
        <div className="login-features">
          <div><BarChart3 /><p><b>Tek Platform</b><small>Muhasebe süreçlerinizin tamamı tek ekranda.</small></p></div>
          <div><ShieldCheck /><p><b>Düzenli Veri</b><small>Finansal kayıtlarınız bir arada.</small></p></div>
          <div><Zap /><p><b>Daha Verimli Süreçler</b><small>Zamandan tasarruf edin, odağınızı büyümeye ayırın.</small></p></div>
        </div>
        <blockquote>“ Veriyi kontrol eden,<br /> geleceği şekillendirir. ”</blockquote>
      </section>
      <section className="login-form-side">
        <form className="login-card" onSubmit={submit}>
          <div className="mobile-login-brand">
            <Image src={mksLogo} alt="MKS" priority />
            <small>Muhasebe Kontrol Sistemi</small>
          </div>
          <span className="welcome">Güvenli<br />Sürdürülebilir<br />Kontrollü</span>
          <h2>Hesabınıza Hoş Geldiniz</h2>
          <p>Muhasebe süreçlerinizi güvenle yönetin.</p>
          <label className="login-field">
            <span>Kullanıcı adı</span>
            <div>
              <UserRound />
              <input
                autoFocus
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Kullanıcı adı veya e-posta"
              />
            </div>
          </label>
          <label className="login-field">
            <span>Şifre</span>
            <div>
              <LockKeyhole />
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Şifreniz"
              />
              <button
                type="button"
                aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          <div className="login-options">
            <label>
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />{" "}
              Beni hatırla
            </label>
            <button type="button" onClick={() => setError("Şifre sıfırlama için kurum yöneticinizle iletişime geçin. Demo giriş bilgileri aşağıda yer alıyor.")}>Şifremi unuttum</button>
          </div>
          {error ? <div className="login-error">{error}</div> : null}
          <button className="login-submit" type="submit">
            Giriş Yap <ArrowRight />
          </button>
          <div className="login-divider">veya</div>
          <button type="button" className="sso-button" onClick={() => setError("Kurumsal SSO bağlantısı henüz yapılandırılmadı. Kullanıcı adı ve şifrenizle giriş yapabilirsiniz.")}>SSO ile Giriş Yap</button>
          <p className="login-contact">Hesabınız yok mu? <button type="button" onClick={() => setError("Hesap açılması için kurum yöneticinizle iletişime geçin.")}>Yetkili ile iletişime geçin.</button></p>
          <details className="demo-info"><summary>Demo giriş bilgileri</summary>
            <b>Demo giriş bilgileri</b>
            <span>
              Kullanıcı adı: <strong>admin</strong>
            </span>
            <span>
              Şifre: <strong>MKS2026</strong>
            </span>
          </details>
          <div className="login-security">
            <ShieldCheck /> MKS · Muhasebe Kontrol Sistemi
          </div>
        </form>
      </section>
      <div className="login-bottom">MKS 2026 <span>Muhasebe Kontrol Sistemi</span></div>
    </main>
  );
}
function Nav({
  text,
  icon,
  active,
  open,
  expandable = true,
  click,
}: {
  text: string;
  icon: React.ReactNode;
  active: boolean;
  open: boolean;
  expandable?: boolean;
  click: () => void;
}) {
  return (
    <button className={"nav-main " + (active ? "active" : "")} onClick={click}>
      {icon}
      <span>{text}</span>
      {expandable ? <ChevronDown className={open ? "turn" : ""} /> : null}
    </button>
  );
}
function Sub({
  text,
  on,
  click,
}: {
  text: string;
  on: boolean;
  click: () => void;
}) {
  return (
    <button className={on ? "on" : ""} onClick={click}>
      <ArrowRight />
      {text}
    </button>
  );
}
function title(p: Page) {
  return (
    {
      home: "GENEL KASA",
      "cash-in": "KASA GİRİŞ",
      transfer: "KASA VİRMAN",
      currency: "KASA VİRMAN",
      "cash-out": "KASA ÇIKIŞ",
      planning: "FİRMA ÖDEME PLANLAMA",
      "settings-users": "KULLANICI YÖNETİMİ",
      "settings-partners": "PARTNER YÖNETİMİ",
      "settings-donations": "BAĞIŞ TÜRLERİ VE GRUPLARI",
      "settings-expenses": "CARİ GİDER KALEMLERİ",
      "settings-personnel": "PERSONEL YÖNETİMİ",
      "settings-payroll": "BORDRO İŞLEMLERİ",
      ...reportTitles,
    } as const
  )[p];
}
function Summary({ rows }: { rows: Row[] }) {
  const [chartCurrency, setChartCurrency] = useState("TRY");
  const tableData = (currency: string) => {
    const summaryPaymentTypes = ["NAKİT", "BANKA", "ÇEK", "SENET", "KREDİ KARTI"];
    const category = (payment: string) =>
      summaryPaymentTypes.includes(payment) ? payment : "NAKİT";
    return summaryPaymentTypes.map((paymentType) => {
      const matchingAccounts = accounts.filter((account) => {
        const accountType = account.type === "BANKA" ? "BANKA" : "NAKİT";
        return account.currency === currency && accountType === paymentType;
      });
      const accountNames = new Set(
        matchingAccounts.map((account) => account.name),
      );
      const opening = matchingAccounts.reduce(
        (total, account) => total + account.opening,
        0,
      );
      const matchingRows = rows.filter(
        (row) =>
          currencyCode(row.currency) === currency &&
          row.movement !== "VİRMAN" &&
          category(row.payment) === paymentType,
      );
      const transactionIncome = matchingRows
        .filter((row) => row.movement !== "ÇIKIŞ")
        .reduce((total, row) => total + row.amount, 0);
      const expense = matchingRows
        .filter((row) => row.movement === "ÇIKIŞ")
        .reduce((total, row) => total + row.amount, 0);
      const transferIncome = rows
        .filter(
          (row) =>
            row.movement === "VİRMAN" &&
            currencyCode(row.targetCurrency ?? "") === currency &&
            category(row.targetPayment ?? "NAKİT") === paymentType,
        )
        .reduce((total, row) => total + (row.targetAmount ?? 0), 0);
      const transferExpense = rows
        .filter(
          (row) =>
            row.movement === "VİRMAN" &&
            currencyCode(row.currency) === currency &&
            category(row.payment) === paymentType,
        )
        .reduce((total, row) => total + row.amount, 0);
      const income = opening + transactionIncome + transferIncome;
      const totalExpense = expense + transferExpense;
      return {
        paymentType,
        income,
        expense: totalExpense,
        balance: income - totalExpense,
      };
    });
  };
  const currencySummaries = ["TRY", "USD", "EUR"].map((currency) => {
    const data = tableData(currency);
    const totals = data.reduce(
      (result, item) => ({
        income: result.income + item.income,
        expense: result.expense + item.expense,
        balance: result.balance + item.balance,
      }),
      { income: 0, expense: 0, balance: 0 },
    );
    const availableBalance = data
      .filter((item) => item.paymentType === "NAKİT" || item.paymentType === "BANKA")
      .reduce((total, item) => total + item.balance, 0);
    return { currency, data, totals, availableBalance };
  });
  const selectedSummary = currencySummaries.find(
    (summary) => summary.currency === chartCurrency,
  ) ?? currencySummaries[0];
  const chartColors = ["#10b981", "#2563eb", "#f59e0b", "#8b5cf6", "#ec4899"];
  const distributionTotal = selectedSummary.data.reduce(
    (total, item) => total + Math.max(0, item.balance),
    0,
  );
  let distributionOffset = 0;
  const distributionGradient = distributionTotal > 0
    ? `conic-gradient(${selectedSummary.data.map((item, index) => {
        const start = distributionOffset;
        distributionOffset += Math.max(0, item.balance) / distributionTotal * 100;
        return `${chartColors[index]} ${start}% ${distributionOffset}%`;
      }).join(", ")})`
    : chartCurrency === "EUR" ? "#2563eb" : "#e5e7eb";
  const monthLabels = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
  let runningBalance = 0;
  const monthlyFlow = monthLabels.map((month, index) => {
    const monthCode = String(index + 1).padStart(2, "0");
    const monthRows = rows.filter((row) => row.date.slice(0, 7) === `${today.slice(0, 4)}-${monthCode}`);
    let income = 0;
    let expense = 0;
    monthRows.forEach((row) => {
      if (row.movement === "VİRMAN") {
        if (currencyCode(row.targetCurrency ?? "") === chartCurrency) income += row.targetAmount ?? 0;
        if (currencyCode(row.currency) === chartCurrency) expense += row.amount;
      } else if (currencyCode(row.currency) === chartCurrency) {
        if (row.movement === "ÇIKIŞ") expense += row.amount;
        else income += row.amount;
      }
    });
    runningBalance += income - expense;
    return { month, income, expense, balance: runningBalance };
  });
  const trendValues = monthlyFlow.flatMap((item) => [item.income, item.expense, item.balance]);
  const trendMin = Math.min(0, ...trendValues);
  const trendMax = Math.max(1, ...trendValues);
  const trendRange = trendMax - trendMin || 1;
  const trendPoints = (key: "income" | "expense" | "balance") =>
    monthlyFlow.map((item, index) => {
      const x = 60 + index * 80;
      const y = 190 - (item[key] - trendMin) / trendRange * 145;
      return `${x},${y}`;
    }).join(" ");
  const trendY = (value: number) => 190 - (value - trendMin) / trendRange * 145;
  const axisTicks = Array.from({ length: 5 }, (_, index) => trendMax - trendRange / 4 * index);
  const yearlyIncome = monthlyFlow.reduce((sum, item) => sum + item.income, 0);
  const yearlyExpense = monthlyFlow.reduce((sum, item) => sum + item.expense, 0);
  const highestIncomeMonth = monthlyFlow.reduce((best, item) => item.income > best.income ? item : best, monthlyFlow[0]);
  const highestExpenseMonth = monthlyFlow.reduce((best, item) => item.expense > best.expense ? item : best, monthlyFlow[0]);
  const cashBalance = selectedSummary.data.find((item) => item.paymentType === "NAKİT")?.balance ?? 0;
  const cashRatio = selectedSummary.totals.balance > 0
    ? Math.max(0, Math.round(cashBalance / selectedSummary.totals.balance * 100))
    : 0;
  return (
    <section className="general-cash-panel">
      <div className="general-cash-title">
        <div>
          <span>FİNANSAL DURUM</span>
          <h2>Genel Kasa Durumu</h2>
          <p>TL ve döviz hesaplarının gelir, gider ve kalan bakiye özeti</p>
        </div>
        <small>Son güncelleme: {formatDate(today)}</small>
      </div>
      <div className="all-cash-overview">
        <div className="all-cash-overview-heading">
          <div>
            <span>TÜM KASALAR</span>
            <h3>Kasa Toplamları</h3>
          </div>
          <small>Kullanılabilir tutar, nakit ve banka bakiyelerinin toplamıdır.</small>
        </div>
        <div className="all-cash-table-wrap">
          <table className="all-cash-table">
            <thead>
              <tr>
                <th>KASA</th>
                <th>PARA BİRİMİ</th>
                <th>TOPLAM TUTAR</th>
                <th>KULLANILABİLİR TUTAR</th>
              </tr>
            </thead>
            <tbody>
              {currencySummaries.map(({ currency, totals, availableBalance }) => (
                <tr key={currency}>
                  <td>
                    <span className={`cash-currency-icon currency-${currency.toLowerCase()}`}>
                      {{ TRY: "₺", USD: "$", EUR: "€" }[currency]}
                    </span>
                    <b>{{ TRY: "Türk Lirası Kasası", USD: "Dolar Kasası", EUR: "Euro Kasası" }[currency]}</b>
                  </td>
                  <td><span className="cash-currency-code">{currency}</span></td>
                  <td>{fmt(totals.balance, currency)}</td>
                  <td><strong>{fmt(availableBalance, currency)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="summary-card general-cash-summary">
        {currencySummaries.map(({ currency, data, totals, availableBalance }) => (
            <div className="summary-block" key={currency}>
              <div className="currency-heading">
                <span>{{ TRY: "₺", USD: "$", EUR: "€" }[currency]}</span>
                <div><b>{{ TRY: "Türk Lirası Kasası", USD: "Dolar Kasası", EUR: "Euro Kasası" }[currency]}</b><small>{currency}</small></div>
              </div>
              <table className="summary">
                <thead>
                  <tr>
                    <th>ÖDEME TÜRÜ</th>
                    <th>GELİR</th>
                    <th>GİDER</th>
                    <th>KALAN</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((item) => (
                    <tr key={item.paymentType}>
                      <td>{item.paymentType}</td>
                      <td>{fmt(item.income, currency)}</td>
                      <td>{fmt(item.expense, currency)}</td>
                      <td>{fmt(item.balance, currency)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="summary-totals">
                  <tr>
                    <td>GENEL TOPLAM</td>
                    <td>{fmt(totals.income, currency)}</td>
                    <td>{fmt(totals.expense, currency)}</td>
                    <td>{fmt(totals.balance, currency)}</td>
                  </tr>
                  <tr className="available-total">
                    <td colSpan={3}>KULLANILABİLİR BAKİYE (NAKİT + BANKA)</td>
                    <td>{fmt(availableBalance, currency)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
        ))}
        <div className="summary-block cash-insight-card">
          <div className="chart-heading">
            <span><BarChart3 /></span>
            <div>
              <b>Kasa Dağılımı</b>
              <small>Eldeki bakiyenin ödeme türlerine dağılımı</small>
            </div>
          </div>
          <div className="chart-currency-tabs">
            {["TRY", "USD", "EUR"].map((currency) => (
              <button key={currency} className={chartCurrency === currency ? "active" : ""} onClick={() => setChartCurrency(currency)}>{currency}</button>
            ))}
          </div>
          <div className="donut-layout">
            <div className="donut-chart" style={{ background: distributionGradient }}>
              <div><small>ELDEKİ</small><strong>{fmt(selectedSummary.totals.balance, chartCurrency)}</strong></div>
            </div>
            <div className="donut-details">
              {selectedSummary.data.map((item, index) => (
                <div key={item.paymentType}>
                  <i style={{ background: chartColors[index] }} />
                  <span>{item.paymentType}<small>{distributionTotal > 0 ? `%${Math.round(Math.max(0, item.balance) / distributionTotal * 100)}` : "%0"}</small></span>
                  <strong>{fmt(item.balance, chartCurrency)}</strong>
                </div>
              ))}
            </div>
          </div>
          <div className="chart-kpis">
            <div><small>TOPLAM ALINAN</small><strong>{fmt(selectedSummary.totals.income, chartCurrency)}</strong></div>
            <div><small>TOPLAM VERİLEN</small><strong>{fmt(selectedSummary.totals.expense, chartCurrency)}</strong></div>
            <div><small>KULLANILABİLİR</small><strong>{fmt(selectedSummary.availableBalance, chartCurrency)}</strong></div>
          </div>
        </div>
        <div className="summary-block cash-trend-chart">
          <div className="trend-header">
            <div><b>{chartCurrency} Aylık Finansal Hareket</b><small>{today.slice(0, 4)} yılı gelir, gider ve net bakiye eğilimi</small></div>
            <div className="trend-legend"><span className="income">Gelir</span><span className="expense">Gider</span><span className="balance">Net bakiye</span></div>
          </div>
          <svg viewBox="0 0 1000 225" role="img" aria-label={`${chartCurrency} aylık gelir gider ve bakiye grafiği`}>
            {[45, 81, 117, 153, 189].map((y, index) => <g key={y}><line x1="58" y1={y} x2="950" y2={y} className="grid-line" /><text x="52" y={y + 3} textAnchor="end" className="axis-value">{Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 }).format(axisTicks[index])}</text></g>)}
            <polyline points={trendPoints("income")} className="trend-income" />
            <polyline points={trendPoints("expense")} className="trend-expense" />
            <polyline points={trendPoints("balance")} className="trend-balance" />
            {monthlyFlow.flatMap((item, index) => ([
              <circle key={`income-${item.month}`} cx={60 + index * 80} cy={trendY(item.income)} r="4" className="trend-dot income-dot"><title>{`${item.month} gelir: ${fmt(item.income, chartCurrency)}`}</title></circle>,
              <circle key={`expense-${item.month}`} cx={60 + index * 80} cy={trendY(item.expense)} r="4" className="trend-dot expense-dot"><title>{`${item.month} gider: ${fmt(item.expense, chartCurrency)}`}</title></circle>,
              <circle key={`balance-${item.month}`} cx={60 + index * 80} cy={trendY(item.balance)} r="4" className="trend-dot balance-dot"><title>{`${item.month} net: ${fmt(item.balance, chartCurrency)}`}</title></circle>,
            ]))}
            {monthlyFlow.map((item, index) => <text key={item.month} x={60 + index * 80} y="216" textAnchor="middle">{item.month}</text>)}
          </svg>
          <div className="trend-summary">
            <span>Yıllık gelir <b>{fmt(yearlyIncome, chartCurrency)}</b></span>
            <span>Yıllık gider <b>{fmt(yearlyExpense, chartCurrency)}</b></span>
            <span>Net hareket <b>{fmt(runningBalance, chartCurrency)}</b></span>
          </div>
          <div className="financial-insights">
            <div><small>EN YÜKSEK GELİR AYI</small><b>{highestIncomeMonth.month}</b><strong>{fmt(highestIncomeMonth.income, chartCurrency)}</strong></div>
            <div><small>EN YÜKSEK GİDER AYI</small><b>{highestExpenseMonth.month}</b><strong>{fmt(highestExpenseMonth.expense, chartCurrency)}</strong></div>
            <div><small>NAKİT ORANI</small><b>%{cashRatio}</b><strong>Toplam bakiyedeki payı</strong></div>
            <div className={runningBalance >= 0 ? "positive" : "negative"}><small>YILLIK DURUM</small><b>{runningBalance >= 0 ? "KÂR" : "ZARAR"}</b><strong>{fmt(runningBalance, chartCurrency)}</strong></div>
          </div>
        </div>
      </div>
    </section>
  );
}

const cashOutCategory = (group: string) => group === "PARTNER" ? "PARTNER" : group === "PERSONEL" ? "PERSONEL" : "CARİ";

function CashOut({ plans, rows, units, openPay, deletePlan }: { plans: Plan[]; rows: Row[]; units: PaymentUnit[]; openPay: (plan: Plan, correction?: boolean) => void; deletePlan: (plan: Plan) => void }) {
  const configuredPartnerTaxonomy = partnerTaxonomyFromUnits(units);
  const [advancedSearch, setAdvancedSearch] = useState("");
  const emptyQuery = {
    group: "TÜMÜ",
    country: "TÜMÜ",
    planType: "TÜMÜ",
    subgroup: "TÜMÜ",
    company: "TÜMÜ",
    year: "TÜMÜ",
    month: "TÜMÜ",
    currency: "TÜMÜ",
    status: "TÜMÜ",
    entryStartDate: "",
    entryEndDate: "",
  };
  const [query, setQuery] = useState(emptyQuery);
  const availableGroups = ["PARTNER", "CARİ", "PERSONEL"];
  const categoryPlans = plans.filter((plan) => query.group === "TÜMÜ" || cashOutCategory(plan.type) === query.group);
  const countryOptions = Array.from(new Set([
    ...units.filter((unit) => cashOutCategory(unit.group) === "PARTNER").map((unit) => unit.country),
  ].filter(Boolean))).sort((a, b) => a.localeCompare(b, "tr-TR"));
  const groupCompanies = Array.from(new Set([
    ...units
      .filter((unit) => (query.group === "TÜMÜ" || cashOutCategory(unit.group) === query.group) && unit.group !== "CARİ" && (query.country === "TÜMÜ" || unit.country === query.country))
      .map((unit) => unit.name),
    ...plans
      .filter((plan) => {
        const unit = units.find((item) => item.name === plan.company && item.group === (plan.type === "CARİ" ? "CARİ_FİRMA" : plan.type));
        return (query.group === "TÜMÜ" || cashOutCategory(plan.type) === query.group) && (query.country === "TÜMÜ" || unit?.country === query.country);
      })
      .map((plan) => plan.company),
  ])).sort((a, b) => a.localeCompare(b, "tr-TR"));
  const activityPlans = categoryPlans.filter((plan) => query.company === "TÜMÜ" || plan.company === query.company);
  const queryPlanTypes = Array.from(new Set([
    ...(query.group === "PARTNER" ? Object.keys(configuredPartnerTaxonomy) : []),
    ...activityPlans.map((plan) => plan.planType ?? (plan.type === "PARTNER" ? inferPartnerPlanType(plan.group) : plan.company)),
  ]));
  const querySubgroups = query.group === "PARTNER" && query.planType !== "TÜMÜ"
    ? configuredPartnerTaxonomy[query.planType] ?? []
    : Array.from(new Set(activityPlans
    .filter((plan) => query.planType === "TÜMÜ" || (plan.planType ?? (plan.type === "PARTNER" ? inferPartnerPlanType(plan.group) : plan.company)) === query.planType)
    .map((plan) => plan.group)));
  const options = (values: string[]) => ["TÜMÜ", ...Array.from(new Set(values.filter(Boolean))).sort()];
  const updateQuery = (key: keyof typeof emptyQuery, value: string) => setQuery((current) => ({ ...current, [key]: value }));
  const normalizeSearchText = (value: unknown) => String(value ?? "")
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  const searchTerms = normalizeSearchText(advancedSearch).split(/\s+/).filter(Boolean);
  const visible = plans.filter((plan) => {
    const status = planStatus(plan.amount, plan.paid);
    const searchableText = normalizeSearchText([
      plan.type,
      plan.company,
      plan.group,
      plan.account,
      plan.entryDate,
      plan.invoiceDate,
      plan.due,
      plan.year,
      plan.month,
      plan.currency,
      plan.amount,
      plan.paid,
      Math.max(0, plan.amount - plan.paid),
      status,
      plan.description,
    ].join(" "));
    const unit = units.find((item) => item.name === plan.company && item.group === (plan.type === "CARİ" ? "CARİ_FİRMA" : plan.type));
    return (query.group === "TÜMÜ" || cashOutCategory(plan.type) === query.group)
      && (query.country === "TÜMÜ" || unit?.country === query.country)
      && (query.planType === "TÜMÜ" || (plan.planType ?? (plan.type === "PARTNER" ? inferPartnerPlanType(plan.group) : plan.company)) === query.planType)
      && (query.subgroup === "TÜMÜ" || plan.group === query.subgroup)
      && (query.company === "TÜMÜ" || plan.company === query.company)
      && (query.year === "TÜMÜ" || plan.year === query.year)
      && (query.month === "TÜMÜ" || plan.month === query.month)
      && (query.currency === "TÜMÜ" || currencyCode(plan.currency) === query.currency)
      && (query.status === "TÜMÜ" || (query.status === "ÖDENMEDİ" ? status !== "ÖDENDİ" : status === query.status))
      && (!query.entryStartDate || (plan.entryDate ?? plan.invoiceDate) >= query.entryStartDate)
      && (!query.entryEndDate || (plan.entryDate ?? plan.invoiceDate) <= query.entryEndDate)
      && searchTerms.every((term) => searchableText.includes(term));
  }).sort((a, b) => b.due.localeCompare(a.due));
  const currencyVisible = visible;
  const oneWeekLater = new Date(`${today}T00:00:00`);
  oneWeekLater.setDate(oneWeekLater.getDate() + 7);
  const oneWeekLaterIso = oneWeekLater.toLocaleDateString("sv-SE");
  const dueSoonPlans = plans.filter((plan) =>
    plan.amount - plan.paid > 0 && isValidIsoDate(plan.due) && plan.due >= today && plan.due <= oneWeekLaterIso,
  );
  return (
    <section className="cash-out-panel">
      <div className="cash-out-heading">
        <div><span>KASA ÇIKIŞ</span><h2>Ödeme Planı Sorgulama</h2><p>Ödeme yapılacak firmaları ve planları tablo alanlarına göre sorgulayın.</p></div>
        <div className="cash-out-result-badge"><Search /><span>{currencyVisible.length} sonuç</span></div>
      </div>
      <div className="cash-out-query-card">
        <div className="cash-out-query-title"><Filter /><div><b>Sorgu Kriterleri</b><small>Bir veya birden fazla alan seçebilirsiniz.</small></div></div>
        <div className="cash-out-filters">
          <Field l="ŞUBE"><div className="fixed-value">{branch}</div></Field>
          <Field l="GRUP ADI">
            <Select
              v={query.group}
              set={(value) => setQuery((current) => ({ ...current, group: value, country: "TÜMÜ", planType: "TÜMÜ", subgroup: "TÜMÜ", company: "TÜMÜ" }))}
              o={["TÜMÜ", ...availableGroups]}
            />
          </Field>
          <Field l="ÜLKE">
            <Select
              v={query.country}
              set={(value) => setQuery((current) => ({
                ...current,
                group: value === "TÜMÜ" ? current.group : "PARTNER",
                country: value,
                company: "TÜMÜ",
                planType: "TÜMÜ",
                subgroup: "TÜMÜ",
              }))}
              o={["TÜMÜ", ...countryOptions]}
            />
          </Field>
          <Field l="FİRMA ADI">
            <Select
              v={query.company}
              set={(value) => setQuery((current) => ({ ...current, company: value, planType: "TÜMÜ", subgroup: "TÜMÜ" }))}
              o={query.group === "TÜMÜ" ? ["GRUP ADI SEÇİNİZ"] : query.group === "PARTNER" && query.country === "TÜMÜ" ? ["ÜLKE SEÇİNİZ"] : ["TÜMÜ", ...groupCompanies]}
              disabled={query.group === "TÜMÜ" || (query.group === "PARTNER" && query.country === "TÜMÜ")}
            />
          </Field>
          <Field l="PLANLANAN TÜR">
            <Select
              v={query.planType}
              set={(value) => setQuery((current) => ({ ...current, planType: value, subgroup: "TÜMÜ" }))}
              o={["TÜMÜ", ...queryPlanTypes]}
              disabled={query.company === "TÜMÜ"}
            />
          </Field>
          <Field l="PLANLANAN GRUP">
            <Select v={query.subgroup} set={(value) => updateQuery("subgroup", value)} o={["TÜMÜ", ...querySubgroups]} disabled={query.planType === "TÜMÜ"} />
          </Field>
          <Field l="YIL"><Select v={query.year} set={(value) => updateQuery("year", value)} o={options(plans.map((plan) => plan.year))} /></Field>
          <Field l="AY"><Select v={query.month} set={(value) => updateQuery("month", value)} o={options(plans.map((plan) => plan.month))} /></Field>
          <Field l="PARA BİRİMİ"><Select v={query.currency} set={(value) => updateQuery("currency", value)} o={["TÜMÜ", "TRY", "USD", "EUR"]} /></Field>
          <Field l="ÖDEME DURUMU"><Select v={query.status} set={(value) => updateQuery("status", value)} o={["TÜMÜ", "ÖDENMEDİ", "ÖDENDİ"]} /></Field>
          <Field l="TARİH BAŞLANGIÇ"><TurkishDateInput value={query.entryStartDate} setValue={(value) => updateQuery("entryStartDate", value)} /></Field>
          <Field l="TARİH BİTİŞ"><TurkishDateInput value={query.entryEndDate} setValue={(value) => updateQuery("entryEndDate", value)} /></Field>
        </div>
        <div className="cash-out-query-actions">
          <label className="cash-out-advanced-input">
            <Search />
            <input
              value={advancedSearch}
              onChange={(event) => setAdvancedSearch(event.target.value)}
              placeholder="Örn. Eylül CHASM-E-OMİD"
              aria-label="Gelişmiş arama"
            />
          </label>
          <button className="cash-out-clear" onClick={() => { setQuery({ ...emptyQuery }); setAdvancedSearch(""); }}>Filtreleri Temizle</button>
        </div>
      </div>
      {dueSoonPlans.length ? <div className="cash-out-due-warning" role="alert">
        <Clock3 />
        <div>
          <strong>Yaklaşan ödemeler</strong>
          <span>Son ödeme tarihine 7 gün veya daha az kalan {dueSoonPlans.length} plan var: {dueSoonPlans.slice(0, 4).map((plan) => plan.company).join(", ")}{dueSoonPlans.length > 4 ? ` ve ${dueSoonPlans.length - 4} kayıt daha` : ""}.</span>
        </div>
      </div> : null}
      <div className="cash-out-table-wrap">
        <table className="cash-out-table">
          <thead><tr>{["İşlem", "Planlanan Grup", "Firma / Partner", "Planlanan Tür", "Grup", "Kasa / Hesap", "Para Birimi", "Giriş Tarihi", "Son Ödeme Tarihi", "Ödenen Tarih", "Yıl", "Ay", "Planlanan Tutar", "Ödenen", "Kalan", "Durum"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{currencyVisible.length ? currencyVisible.map((plan) => {
            const remaining = Math.max(0, Math.round((plan.amount - plan.paid) * 100) / 100);
            const paid = planStatus(plan.amount, plan.paid) === "ÖDENDİ";
            const transactionDate = rows
              .filter((row) => row.planId === plan.id && isValidIsoDate(row.date))
              .map((row) => row.date)
              .sort()
              .at(-1);
            const lastPayment = plan.paid > 0
              ? transactionDate
                ?? (isValidIsoDate(plan.lastPaidDate) ? plan.lastPaidDate : undefined)
                ?? (isValidIsoDate(plan.invoiceDate) ? plan.invoiceDate : undefined)
                ?? (isValidIsoDate(plan.due) ? plan.due : undefined)
              : undefined;
            return <tr key={plan.id}>
              <td><div className="cash-out-row-actions">
                <button className={`cash-out-pay${paid ? " update" : ""}`} title={paid ? "Tamamlanan ödemeyi güncelle" : "Ödeme formunu aç"} onClick={() => openPay(plan, paid)}>{paid ? "Güncelle" : "Ödeme Yap »"}</button>
                <button className="cash-out-delete" title="Ödeme planını ve bağlı hareketleri sil" onClick={() => deletePlan(plan)}>Sil</button>
              </div></td>
              <td>{plan.type}</td><td>{plan.company}</td><td>{plan.planType ?? (plan.type === "PARTNER" ? inferPartnerPlanType(plan.group) : plan.company)}</td><td>{plan.group}</td><td>{plan.account || "—"}</td><td>{currencyCode(plan.currency)}</td><td>{formatDate(plan.entryDate ?? plan.invoiceDate)}</td>
              <td>{formatDate(plan.due)}</td><td>{formatDate(lastPayment) || "—"}</td><td>{plan.year}</td><td>{plan.month}</td>
              <td>{fmt(plan.amount, plan.currency)}</td><td>{fmt(plan.paid, plan.currency)}</td><td>{fmt(remaining, plan.currency)}</td>
              <td><span className={paid ? "payment-state paid" : "payment-state pending"}>{planStatus(plan.amount, plan.paid)}</span></td>
            </tr>;
          }) : <tr><td colSpan={16} className="none">Sorgu kriterlerine uygun ödeme planı bulunamadı.</td></tr>}</tbody>
          {currencyVisible.length ? <tfoot><tr className="table-total"><td colSpan={12}>TOPLAM</td><td>{totalsByCurrency(currencyVisible, (plan) => plan.amount, (plan) => plan.currency)}</td><td>{totalsByCurrency(currencyVisible, (plan) => plan.paid, (plan) => plan.currency)}</td><td>{totalsByCurrency(currencyVisible, (plan) => Math.max(0, plan.amount - plan.paid), (plan) => plan.currency)}</td><td /></tr></tfoot> : null}
        </table>
      </div>
      <small className="cash-out-count">{currencyVisible.length} ödeme planı gösteriliyor</small>
    </section>
  );
}

function CashPage({
  type,
  rows,
  setRows,
  currentUser,
}: {
  type: Exclude<Page, "home" | "planning" | "settings-users" | "settings-partners" | "settings-donations" | "settings-expenses" | "settings-personnel" | "settings-payroll" | ReportPage>;
  rows: Row[];
  setRows: (r: Row[]) => void;
  currentUser: string;
}) {
  const isIn = type === "cash-in",
    virman = type === "transfer" || type === "currency";
  const [f, setF] = useState({
      date: today,
      movement: "--Seçiniz--",
      payment: "--Seçiniz--",
      account: "Merkez Nakit Kasa",
      received: "TL Banka Hesabı",
      sent: "TL Nakit Kasa",
      rate: "1",
      amount: "",
      paid: "",
      currency: type === "currency" ? "TRY" : "TRY",
      targetCurrency: type === "currency" ? "TRY" : "EURO",
      debtName: "",
      note: "",
    }),
    u = (k: string, v: string) => setF((current) => {
      const next = { ...current, [k]: v };
      if (type === "currency" && (k === "rate" || k === "amount")) {
        next.paid = next.rate && next.amount
          ? String(Math.round(Number(next.rate) * Number(next.amount) * 100) / 100)
          : "";
      }
      return next;
    });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formError, setFormError] = useState("");
  const [rateStatus, setRateStatus] = useState("");
  const [rateLoading, setRateLoading] = useState(false);
  const currencyTargets: Record<string, string[]> = {
    TRY: currencyTypes,
    DOLAR: currencyTypes,
    EURO: currencyTypes,
  };
  const toFormCurrency = (currency?: string) => ({ USD: "DOLAR", EUR: "EURO" })[currency ?? ""] ?? currency ?? "TRY";
  const targetCurrencyOptions = currencyTargets[toFormCurrency(f.currency)] ?? ["DOLAR", "EURO"];
  const sourceAccountOptions = accounts
    .filter((account) => account.currency === currencyCode(f.currency))
    .map((account) => account.name);
  const targetAccountOptions = accounts
    .filter((account) => account.currency === currencyCode(f.targetCurrency))
    .map((account) => account.name);
  const loadCurrentRate = useCallback(async (from: string, to: string) => {
    if (type !== "currency") return;
    if (currencyCode(from) === currencyCode(to)) {
      setF((current) => ({
        ...current,
        rate: "1",
        paid: current.amount ? current.amount : "",
      }));
      setRateStatus("Aynı para birimi virmanı — kur 1,00");
      return;
    }
    setRateLoading(true);
    setRateStatus("TCMB güncel kuru alınıyor…");
    try {
      const response = await fetch(`/api/exchange-rate?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { cache: "no-store" });
      const data = await response.json() as { rate?: number; source?: string; date?: string; error?: string };
      if (!response.ok || !data.rate) throw new Error(data.error || "Güncel kur alınamadı.");
      setF((current) => ({
        ...current,
        rate: String(data.rate),
        paid: current.amount
          ? String(Math.round(data.rate! * Number(current.amount) * 100) / 100)
          : "",
      }));
      setRateStatus(`${data.source} güncel kuru (${formatDate(data.date)})`);
    } catch (error) {
      setRateStatus(error instanceof Error ? error.message : "Güncel kur alınamadı; kuru elle girebilirsiniz.");
    } finally {
      setRateLoading(false);
    }
  }, [type]);
  useEffect(() => {
    if (type !== "currency") return;
    void loadCurrentRate(f.currency, f.targetCurrency);
  }, [type, f.currency, f.targetCurrency, loadCurrentRate]);
  const automaticCashInAccount = () => {
    const currency = currencyCode(f.currency);
    if (f.payment === "BANKA") {
      return accounts.find((account) => account.currency === currency && account.type === "BANKA")?.name
        ?? `${currency} Banka Hesabı`;
    }
    if (f.payment === "NAKİT" || f.payment === "--Seçiniz--") {
      return accounts.find((account) => account.currency === currency && account.type === "NAKİT")?.name
        ?? `${currency} Nakit Kasa`;
    }
    return `${f.payment} ${currency} Hesabı`;
  };
  const sameCurrencyTransfer = currencyCode(f.currency) === currencyCode(f.targetCurrency);
  const currencyDescription = sameCurrencyTransfer
    ? `${f.amount || "0"} ${f.currency}, ${f.sent} hesabından ${f.received} hesabına aktarılmıştır.`
    : `1 ${f.currency} = ${f.rate || "0"} ${f.targetCurrency} kurundan ${f.amount || "0"} ${f.currency}, ${f.paid || "0"} ${f.targetCurrency} para birimine çevrilmiştir.`;
  const add = () => {
    const amount = Number(type === "currency" ? f.amount : virman ? f.paid || f.amount : f.amount);
    const missingPayment = virman
      ? f.sent === "--Seçiniz--" || f.received === "--Seçiniz--"
      : f.payment === "--Seçiniz--";
    if (!virman && f.movement === "--Seçiniz--") {
      setFormError("Lütfen hareket türünü seçin.");
      return;
    }
    if (missingPayment) {
      setFormError(
        virman
          ? "Gönderen ve alan kasa/hesabı seçin."
          : "Lütfen ödeme türünü seçin.",
      );
      return;
    }
    if (type === "currency" && Number(f.rate) <= 0) {
      setFormError("Döviz kuru sıfırdan büyük olmalıdır.");
      return;
    }
    if (type === "currency" && Number(f.amount) <= 0) {
      setFormError("Alınan tutar sıfırdan büyük olmalıdır.");
      return;
    }
    if (!f.date) {
      setFormError("İşlem tarihini seçin.");
      return;
    }
    if (virman && f.sent === f.received) {
      setFormError("Gönderen ve alan kasa/hesap farklı olmalıdır.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Tutar sıfırdan büyük olmalıdır.");
      return;
    }
    setFormError("");
    setRows([
        {
          id: editingId ?? createNumericId(),
          performedBy: rows.find((row) => row.id === editingId)?.performedBy ?? currentUser,
          kind: type,
          movementType: f.movement,
          recordDate: rows.find((row) => row.id === editingId)?.recordDate ?? today,
          rate: type === "currency" ? Number(f.rate) : undefined,
          date: f.date,
          movement: isIn ? f.movement : virman ? "VİRMAN" : "ÇIKIŞ",
          payment: virman
            ? accounts.find((account) => account.name === f.sent)?.type ?? "NAKİT"
            : f.payment === "--Seçiniz--"
              ? "NAKİT"
              : f.payment,
          account: isIn ? automaticCashInAccount() : virman ? f.sent : f.account,
          amount,
          currency: f.currency,
          debtName: isIn ? f.debtName.trim() : undefined,
          note:
            type === "currency"
              ? currencyDescription
              : f.note || title(type),
          ...(virman
            ? {
                targetPayment: accounts.find((account) => account.name === f.received)?.type ?? "NAKİT",
                targetAmount: type === "currency" ? Number(f.paid) : amount,
                targetCurrency: type === "currency" ? f.targetCurrency : f.currency,
              }
            : {}),
        },
        ...rows.filter((row) => row.id !== editingId),
      ]);
    setEditingId(null);
    setF((current) => ({ ...current, amount: "", paid: "", debtName: "", note: "" }));
  };
  const shown = rows.filter((r) => {
    const kind = r.kind ?? (r.movement === "ÇIKIŞ" ? "cash-out" : r.movement === "VİRMAN"
      ? (r.targetCurrency && r.targetCurrency !== r.currency ? "currency" : "transfer") : "cash-in");
    return kind === type;
  });
  const edit = (row: Row) => {
    setEditingId(row.id);
    setF({ date: row.date, movement: row.movementType ?? row.movement,
      payment: row.payment, account: row.account,
      received: accounts.find((account) => account.currency === currencyCode(row.targetCurrency ?? row.currency) && account.type === row.targetPayment)?.name ?? "--Seçiniz--",
      sent: normalizeAccountName(row.account), rate: String(row.rate ?? (row.targetAmount ? row.targetAmount / row.amount : 1)),
      amount: String(row.amount), paid: String(type === "currency" ? row.targetAmount ?? 0 : row.amount),
      currency: toFormCurrency(row.currency),
      targetCurrency: type === "currency" ? toFormCurrency(row.targetCurrency ?? "EURO") : "EURO", debtName: row.debtName ?? "", note: row.note });
    document.querySelector(".entry")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <>
      <div className="form-list">
        <section className="entry">
          <Fixed hideBranch={isIn} currentUser={currentUser} />
          {virman ? (
            <>
              <Field l="İŞLEM TARİHİ">
                <TurkishDateInput value={f.date} setValue={(value) => u("date", value)} />
              </Field>
              <Field l="GÖNDEREN KASA / HESAP">
                <Select
                  v={f.sent}
                  set={(v) => u("sent", v)}
                  o={["--Seçiniz--", ...sourceAccountOptions]}
                />
              </Field>
              <Field l="ALAN KASA / HESAP">
                <Select
                  v={f.received}
                  set={(v) => u("received", v)}
                  o={["--Seçiniz--", ...targetAccountOptions]}
                />
              </Field>
              {type === "currency" && (
                <>
                  <div className="dual">
                    <Field l="GÖNDEREN PARA BİRİMİ">
                      <Select
                        v={f.currency}
                        set={(v) => {
                          const sourceOptions = accounts.filter((account) => account.currency === currencyCode(v));
                          const targetOptions = accounts.filter((account) => account.currency === currencyCode(v));
                          setF((current) => ({
                            ...current,
                            currency: v,
                            targetCurrency: v,
                            sent: sourceOptions[0]?.name ?? "--Seçiniz--",
                            received: targetOptions[1]?.name ?? targetOptions[0]?.name ?? "--Seçiniz--",
                            rate: "1",
                            paid: current.amount,
                          }));
                        }}
                        o={currencyTypes}
                      />
                    </Field>
                    <b>⇄</b>
                    <Field l="ALAN PARA BİRİMİ">
                      <Select
                        key={`target-${f.currency}`}
                        v={f.targetCurrency}
                        set={(v) => {
                          const targetOptions = accounts.filter((account) => account.currency === currencyCode(v));
                          setF((current) => ({
                            ...current,
                            targetCurrency: v,
                            received: targetOptions.find((account) => account.name !== current.sent)?.name ?? targetOptions[0]?.name ?? "--Seçiniz--",
                            rate: currencyCode(current.currency) === currencyCode(v) ? "1" : "",
                            paid: currencyCode(current.currency) === currencyCode(v) ? current.amount : "",
                          }));
                        }}
                        o={targetCurrencyOptions}
                      />
                      <div className="currency-target-options">
                        {targetCurrencyOptions.map((currency) => (
                          <button
                            type="button"
                            className={f.targetCurrency === currency ? "active" : ""}
                            key={currency}
                            onClick={() => {
                              const targetOptions = accounts.filter((account) => account.currency === currencyCode(currency));
                              setF((current) => ({
                                ...current,
                                targetCurrency: currency,
                                received: targetOptions.find((account) => account.name !== current.sent)?.name ?? targetOptions[0]?.name ?? "--Seçiniz--",
                                rate: currencyCode(current.currency) === currencyCode(currency) ? "1" : "",
                                paid: currencyCode(current.currency) === currencyCode(currency) ? current.amount : "",
                              }));
                            }}
                          >
                            {currency}
                          </button>
                        ))}
                      </div>
                    </Field>
                  </div>
                  <Field l="GÜNCEL / MANUEL KUR">
                    <div className="rate-input-row">
                      <input
                        type="number"
                        step="0.000001"
                        value={f.rate}
                        onChange={(e) => { u("rate", e.target.value); setRateStatus("Kur elle girildi."); }}
                        readOnly={currencyCode(f.currency) === currencyCode(f.targetCurrency)}
                      />
                      <button type="button" onClick={() => void loadCurrentRate(f.currency, f.targetCurrency)} disabled={rateLoading || currencyCode(f.currency) === currencyCode(f.targetCurrency)}>{rateLoading ? "Alınıyor…" : "Güncel Kuru Getir"}</button>
                    </div>
                    {rateStatus ? <small className="rate-status">{rateStatus}</small> : null}
                  </Field>
                  <Field l="GÖNDERİLEN TUTAR">
                    <input
                      type="number"
                      value={f.amount}
                      onChange={(e) => u("amount", e.target.value)}
                    />
                  </Field>
                </>
              )}
              <Field l={type === "currency" ? "ALINAN TUTAR" : "GÖNDERİLEN TUTAR"}>
                <input
                  type="number"
                  value={f.paid}
                  onChange={(e) => type === "currency" ? undefined : u("paid", e.target.value)}
                  readOnly={type === "currency"}
                />
              </Field>
            </>
          ) : (
            <>
              <Field l="İŞLEM TARİHİ">
                <TurkishDateInput value={f.date} setValue={(value) => u("date", value)} />
              </Field>
              <Field l="HAREKET TÜRÜ">
                <Select
                  v={f.movement}
                  set={(v) => u("movement", v)}
                  o={movementTypes}
                />
              </Field>
              <Field l="ÖDEME TÜRÜ">
                <Select
                  v={f.payment}
                  set={(v) => u("payment", v)}
                  o={paymentTypes}
                />
              </Field>
              <Field l="TUTAR">
                <input
                  type="number"
                  value={f.amount}
                  onChange={(e) => u("amount", e.target.value)}
                />
              </Field>
              {isIn ? (
                <Field l="BORCUN ADI">
                  <input
                    value={f.debtName}
                    onChange={(event) => u("debtName", event.target.value)}
                    placeholder="Borcun adını girin"
                  />
                </Field>
              ) : null}
            </>
          )}
          {type !== "currency" ? (
            <Field l="PARA BİRİMİ">
              <Select
                v={f.currency}
                set={(v) => u("currency", v)}
                o={currencyTypes}
              />
            </Field>
          ) : null}
          <Field l="AÇIKLAMA">
            <textarea
              value={type === "currency" ? currencyDescription : f.note}
              onChange={(e) => u("note", e.target.value)}
              readOnly={type === "currency"}
              aria-label={
                type === "currency"
                  ? "Otomatik oluşturulan açıklama"
                  : "Açıklama"
              }
            />
          </Field>
          {formError ? (
            <div className="form-error" role="alert">
              {formError}
            </div>
          ) : null}
          <button className="add" onClick={add}>
            {editingId === null ? "Ekle" : "Değişiklikleri Kaydet"}
          </button>
          {editingId !== null && <button onClick={() => setEditingId(null)}>Düzenlemeyi iptal et</button>}
        </section>
        <List
          title={
            type === "transfer"
              ? "ÖDEME TÜRÜ KASA VİRMAN LİSTESİ"
              : type === "currency"
                ? "KASA VİRMAN LİSTESİ"
                : isIn
                  ? "KASA GİRİŞ LİSTESİ"
                  : "KASA ÇIKIŞ LİSTESİ"
          }
          rows={shown}
          all={rows}
          setRows={setRows}
          onEdit={edit}
          type={type}
        />
      </div>
    </>
  );
}

function CashPosition({ rows }: { rows: Row[] }) {
  const balances = accounts.map((account) => {
    const balance = account.opening + getAccountBalance(rows, account.name, account.currency);
    const liquid = account.type === "NAKİT" || account.type === "BANKA";
    return { ...account, balance, usable: liquid ? balance - account.reserved : 0 };
  });
  const tryAccounts = balances.filter((account) => account.currency === "TRY");
  const total = tryAccounts.reduce((sum, account) => sum + account.balance, 0);
  const reserved = tryAccounts.reduce(
    (sum, account) => sum + account.reserved,
    0,
  );
  const available = tryAccounts.reduce((sum, account) => sum + account.usable, 0);
  return (
    <section className="cash-position">
      <div className="cash-position-title">
        <div>
          <h2>KASA VE HESAP DURUMU</h2>
          <p>Nakit kasalar, açık banka hesapları ve kullanılabilir bakiyeler</p>
        </div>
        <span>Son güncelleme: 02.09.2026</span>
      </div>
      <div className="balance-cards">
        <div>
          <small>TOPLAM KASA</small>
          <strong>{fmt(total)}</strong>
          <em>Tüm TL hesapları</em>
        </div>
        <div className="waiting">
          <small>ÖDEME BEKLİYOR</small>
          <strong>{fmt(reserved)}</strong>
          <em>Planlara ayrılan tutar</em>
        </div>
        <div className="blocked">
          <small>KULLANILAMAYAN</small>
          <strong>{fmt(reserved)}</strong>
          <em>Bloke / ayrılmış bakiye</em>
        </div>
        <div className="available">
          <small>KULLANILABİLİR KASA</small>
          <strong>{fmt(available)}</strong>
          <em>Serbest kullanılabilir bakiye</em>
        </div>
      </div>
      <div className="scroll">
        <table className="account-table">
          <thead>
            <tr>
              <th>KASA / HESAP</th>
              <th>HESAP TÜRÜ</th>
              <th>PARA BİRİMİ</th>
              <th>TOPLAM BAKİYE</th>
              <th>ÖDEME BEKLEYEN</th>
              <th>KULLANILAMAYAN</th>
              <th>KULLANILABİLİR</th>
              <th>DURUM</th>
            </tr>
          </thead>
          <tbody>
            {balances.map((account) => (
              <tr key={account.name}>
                <td>
                  <b>{account.name}</b>
                </td>
                <td>{account.type}</td>
                <td>{account.currency}</td>
                <td>{fmt(account.balance, account.currency)}</td>
                <td className="reserved">
                  {fmt(account.reserved, account.currency)}
                </td>
                <td>{fmt(account.reserved, account.currency)}</td>
                <td className="usable">
                  {fmt(account.usable, account.currency)}
                </td>
                <td>
                  <span className="open-account">AÇIK</span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="table-total">
              <td colSpan={3}>TOPLAM</td>
              <td>{totalsByCurrency(balances, (account) => account.balance, (account) => account.currency)}</td>
              <td>{totalsByCurrency(balances, (account) => account.reserved, (account) => account.currency)}</td>
              <td>{totalsByCurrency(balances, (account) => account.reserved, (account) => account.currency)}</td>
              <td>{totalsByCurrency(balances, (account) => account.usable, (account) => account.currency)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
function Fixed({ hideBranch = false, currentUser }: { hideBranch?: boolean; currentUser: string }) {
  return (
    <>
      {!hideBranch ? (
        <Field l="ŞUBE">
          <Select v={branch} set={() => {}} o={[branch]} />
        </Field>
      ) : null}
      <Field l="İŞLEM YAPAN">
        <input value={currentUser || "—"} readOnly />
      </Field>
      <Field l="YIL">
        <input value={today.slice(0, 4)} readOnly />
      </Field>
      <Field l="KAYIT TARİHİ">
        <input value={formatDate(today)} readOnly />
      </Field>
    </>
  );
}
function List({
  title,
  rows,
  all,
  setRows,
  onEdit,
  type,
}: {
  title: string;
  rows: Row[];
  all: Row[];
  setRows: (r: Row[]) => void;
  onEdit: (row: Row) => void;
  type: string;
}) {
  const [q, setQ] = useState("");
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(1);
  const emptyFilters = {
    year: "--Seçiniz--",
    month: "--Seçiniz--",
    recordStart: "",
    recordEnd: "",
    transactionStart: "",
    transactionEnd: "",
    movement: "--Seçiniz--",
    payment: "--Seçiniz--",
    currency: "--Seçiniz--",
  };
  const [filters, setFilters] = useState(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState(emptyFilters);
  const setFilter = (key: keyof typeof filters, value: string) =>
    setFilters((current) => ({ ...current, [key]: value }));
  const monthNumber: Record<string, string> = {
    OCAK: "01",
    ŞUBAT: "02",
    MART: "03",
    NİSAN: "04",
    MAYIS: "05",
    HAZİRAN: "06",
    TEMMUZ: "07",
    AĞUSTOS: "08",
    EYLÜL: "09",
    EKİM: "10",
    KASIM: "11",
    ARALIK: "12",
  };
  const shown = rows.filter((row) => {
    const searchable = `${row.debtName ?? ""} ${row.note} ${row.payment} ${row.movement} ${row.account} ${row.currency}`.toLowerCase();
    if (!searchable.includes(q.toLowerCase())) return false;
    if (appliedFilters.year !== "--Seçiniz--" && !row.date.startsWith(appliedFilters.year)) return false;
    if (
      appliedFilters.month !== "--Seçiniz--" &&
      row.date.slice(5, 7) !== monthNumber[appliedFilters.month]
    ) return false;
    const recordDate = row.recordDate ?? today;
    if (appliedFilters.recordStart && recordDate < appliedFilters.recordStart) return false;
    if (appliedFilters.recordEnd && recordDate > appliedFilters.recordEnd) return false;
    if (appliedFilters.transactionStart && row.date < appliedFilters.transactionStart) return false;
    if (appliedFilters.transactionEnd && row.date > appliedFilters.transactionEnd) return false;
    if (appliedFilters.movement !== "--Seçiniz--" && (row.movementType ?? row.movement) !== appliedFilters.movement) return false;
    if (appliedFilters.payment !== "--Seçiniz--" && row.payment !== appliedFilters.payment && row.targetPayment !== appliedFilters.payment) return false;
    if (appliedFilters.currency !== "--Seçiniz--" && currencyCode(row.currency) !== appliedFilters.currency) return false;
    return true;
  });
  const currencyRows = shown;
  return (
    <section className="list">
      <h2>{title}</h2>
      <div className="query">
        <h3>Sorgulama</h3>
        <div className="query-grid">
          <Field l="ŞUBE">
            <div className="fixed-value">{branch}</div>
          </Field>
          <Field l="YILLIK">
            <Select
              v={filters.year}
              set={(value) => setFilter("year", value)}
              o={["--Seçiniz--", "2025", "2026", "2027"]}
            />
          </Field>
          <Field l="AYLIK">
            <Select
              v={filters.month}
              set={(value) => setFilter("month", value)}
              o={["--Seçiniz--", ...Object.keys(monthNumber)]}
            />
          </Field>
          <Field l="KAYIT TARİHİ BAŞLANGIÇ">
            <TurkishDateInput value={filters.recordStart} setValue={(value) => setFilter("recordStart", value)} />
          </Field>
          <Field l="KAYIT TARİHİ BİTİŞ">
            <TurkishDateInput value={filters.recordEnd} setValue={(value) => setFilter("recordEnd", value)} />
          </Field>
          <Field l="İŞLEM TARİHİ BAŞLANGIÇ">
            <TurkishDateInput value={filters.transactionStart} setValue={(value) => setFilter("transactionStart", value)} />
          </Field>
          <Field l="İŞLEM TARİHİ BİTİŞ">
            <TurkishDateInput value={filters.transactionEnd} setValue={(value) => setFilter("transactionEnd", value)} />
          </Field>
          {type !== "transfer" && <Field l="HAREKET TÜRÜ">
            <Select
              v={filters.movement}
              set={(value) => setFilter("movement", value)}
              o={type === "currency" ? ["--Seçiniz--", "VİRMAN"] : movementTypes}
            />
          </Field>}
          <Field l="ÖDEME TÜRÜ">
            <Select
              v={filters.payment}
              set={(value) => setFilter("payment", value)}
              o={paymentTypes}
            />
          </Field>
          <Field l="PARA BİRİMİ">
            <Select
              v={filters.currency}
              set={(value) => setFilter("currency", value)}
              o={["--Seçiniz--", "TRY", "USD", "EUR"]}
            />
          </Field>
          <button
            className="search"
            type="button"
            onClick={() => setAppliedFilters({ ...filters })}
          >
            Sorgula
          </button>
        </div>
      </div>
      <Tools q={q} setQ={(value) => { setQ(value); setPage(1); }} pageSize={pageSize} setPageSize={(value) => { setPageSize(value); setPage(1); }} rows={currencyRows} />
      <div className="scroll">
        <table className="records">
          <thead>
            <tr>
              <th>GÜNCELLE</th>
              <th>SİL</th>
              <th>İŞLEM TARİHİ</th>
              {type !== "cash-in" ? <th>ŞUBE</th> : null}
              <th>HAREKET TÜRÜ</th>
              <th>ÖDEME TÜRÜ</th>
              {type !== "cash-in" ? <th>{type === "currency" ? "ALINAN TUTAR / BİRİM" : type === "transfer" ? "ALAN ÖDEME TÜRÜ" : "KASA / BANKA HESABI"}</th> : null}
              <th>TUTAR</th>
              <th>PARA BİRİMİ</th>
              <th>KAYIT TARİHİ</th>
              {type === "cash-in" ? <th>BORCUN ADI</th> : null}
              <th>AÇIKLAMA</th>
            </tr>
          </thead>
          <tbody>
            {currencyRows.length ? (
              currencyRows.slice((Math.min(page, Math.max(1, Math.ceil(currencyRows.length / pageSize))) - 1) * pageSize, Math.min(page, Math.max(1, Math.ceil(currencyRows.length / pageSize))) * pageSize).map((r) => (
                <tr key={r.id}>
                  <td>
                    <button className="mini blue" onClick={() => onEdit(r)}>Güncelle</button>
                  </td>
                  <td>
                    <button
                      className="mini red"
                      onClick={() => setRows(all.filter((x) => x.id !== r.id))}
                    >
                      Sil
                    </button>
                  </td>
                  <td>{formatDate(r.date)}</td>
                  {type !== "cash-in" ? <td>{branch}</td> : null}
                  <td>{r.movementType && r.movementType !== "--Seçiniz--" ? r.movementType : r.movement}</td>
                  <td>
                    {type === "currency"
                      ? `${normalizeAccountName(r.account)} → ${accounts.find((account) => account.currency === currencyCode(r.targetCurrency ?? r.currency) && account.type === r.targetPayment)?.name ?? r.targetPayment ?? "—"}`
                      : r.payment}
                  </td>
                  {type !== "cash-in" ? <td>{type === "currency" ? `${r.targetAmount} ${r.targetCurrency}` : type === "transfer" ? r.targetPayment : r.account}</td> : null}
                  <td>{r.amount.toFixed(2)}</td>
                  <td>{r.currency}</td>
                  <td>{formatDate(r.recordDate ?? today)}</td>
                  {type === "cash-in" ? <td>{r.debtName || "—"}</td> : null}
                  <td>{r.note}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={type === "cash-in" ? 10 : 11} className="none">
                  Tablo boş
                  <br />
                  <small>Gösterilecek hiç kayıt yok.</small>
                </td>
              </tr>
            )}
          </tbody>
          {currencyRows.length ? (
            <tfoot>
              <tr className="table-total">
                <td colSpan={type === "cash-in" ? 5 : 7}>TOPLAM</td>
                <td>{totalsByCurrency(currencyRows, (row) => row.amount, (row) => row.currency)}</td>
                <td colSpan={type === "cash-in" ? 4 : 3} />
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      <div className="pager">
        <button disabled={page <= 1} onClick={() => setPage(Math.max(1, page - 1))}>Önceki</button>
        <b>{Math.min(page, Math.max(1, Math.ceil(currencyRows.length / pageSize)))} / {Math.max(1, Math.ceil(currencyRows.length / pageSize))}</b>
        <button disabled={page >= Math.ceil(currencyRows.length / pageSize)} onClick={() => setPage(page + 1)}>Sonraki</button>
      </div>
    </section>
  );
}
function Tools({ q, setQ, pageSize, setPageSize, rows }: { q: string; setQ: (v: string) => void; pageSize: number; setPageSize: (value: number) => void; rows: Row[] }) {
  const [message, setMessage] = useState("");
  const data = [["İşlem Tarihi", "Şube", "Hareket Türü", "Gönderen Ödeme", "Alan Ödeme", "Hesap", "Tutar", "Para Birimi", "Alınan Tutar", "Alınan Para Birimi", "Kayıt Tarihi", "Borcun Adı", "Açıklama"], ...rows.map((row) => [formatDate(row.date), branch, row.movementType ?? row.movement, row.payment, row.targetPayment ?? "", row.account, row.amount, row.currency, row.targetAmount ?? "", row.targetCurrency ?? "", formatDate(row.recordDate ?? today), row.debtName ?? "", row.note])];
  const copy = async () => {
    try { await navigator.clipboard.writeText(data.map((row) => row.join("\t")).join("\n")); setMessage("Kayıtlar kopyalandı."); }
    catch { setMessage("Tarayıcı panoya erişim izni vermedi."); }
  };
  const download = () => {
    const csv = "\uFEFF" + data.map((row) => row.map((value) => {
      const text = String(value);
      return '"' + (/^[=+@-]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
    }).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "mks-kasa-kayitlari.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage("Excel uyumlu CSV indirildi.");
  };
  return (
    <div className="tools">
      <select aria-label="Sayfa başına kayıt" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>{[10, 25, 50, 100].map((size) => <option key={size} value={size}>Göster ({size}) Kayıt</option>)}</select>
      <button onClick={copy}>Kopyala</button>
      <button onClick={download}>
        <FileSpreadsheet /> Excel
      </button>
      <button onClick={() => window.print()}>
        <Printer /> Yazdır
      </button>
      <label>
        Arama: <input value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      {message && <small role="status">{message}</small>}
    </div>
  );
}

function Planning({
  plans,
  setPlans,
  units,
  setUnits,
  openPay,
}: {
  plans: Plan[];
  setPlans: (p: Plan[]) => void;
  units: PaymentUnit[];
  setUnits: (units: PaymentUnit[]) => void;
  openPay: (p: Plan) => void;
}) {
  const partnerPlanTypeGroups = partnerTaxonomyFromUnits(units);
  const partnerPlanTypes = Object.keys(partnerPlanTypeGroups);
  const [planShow, setPlanShow] = useState(false);
  const [unitShow, setUnitShow] = useState(false);
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [editingUnit, setEditingUnit] = useState<PaymentUnit | null>(null);
  const [planCompany, setPlanCompany] = useState<string | null>(null);
  const [plannedGroup, setPlannedGroup] = useState("PARTNER");
  const [plannedType, setPlannedType] = useState("TÜMÜ");
  const [unitStatus, setUnitStatus] = useState("TÜMÜ");
  const [unitSearch, setUnitSearch] = useState("");
  const [firm, setFirm] = useState(partnerNames[0] ?? "");
  const [cariCompany, setCariCompany] = useState("");
  const [yearFilter, setYearFilter] = useState("--Seçiniz--");
  const [monthFilter, setMonthFilter] = useState("--Seçiniz--");
  const [currencyFilter, setCurrencyFilter] = useState("--Seçiniz--");
  const [orderFilter, setOrderFilter] = useState("--Seçiniz--");
  const [planTypeFilter, setPlanTypeFilter] = useState("--Seçiniz--");
  const [subgroupFilter, setSubgroupFilter] = useState("--Seçiniz--");
  const [selectedPlans, setSelectedPlans] = useState<number[]>([]);
  const [deleteError, setDeleteError] = useState("");
  const [showPlanArchive, setShowPlanArchive] = useState(false);
  const partnerCompanies = Array.from(new Set(units
    .filter((unit) => unit.group === "PARTNER" && unit.status === "AKTİF")
    .map((unit) => unit.name)))
    .sort((a, b) => a.localeCompare(b, "tr-TR"));
  const companies = plannedGroup === "PERSONEL"
    ? Array.from(new Set(units.filter((unit) => unit.group === "PERSONEL").map((unit) => unit.name))).sort((a, b) => a.localeCompare(b, "tr-TR"))
    : plannedGroup === "CARİ"
      ? currentExpenseNames(units)
      : plannedGroup === "PARTNER" ? partnerCompanies : planningGroupTypes[plannedGroup] ?? [];
  const cariCompanies = currentCompanyNames(units);
  const visibleUnits = units.filter(
    (unit) =>
      unit.group === plannedGroup &&
      (plannedType === "TÜMÜ" || unit.name === plannedType) &&
      (unitStatus === "TÜMÜ" || unit.status === unitStatus) &&
      `${unit.name} ${unit.country} ${unit.region}`
        .toLocaleLowerCase("tr-TR")
        .includes(unitSearch.toLocaleLowerCase("tr-TR")),
  );
  const visiblePlanRecords = plans
    .filter((plan) => plan.type === plannedGroup)
    .filter((plan) => plannedGroup === "CARİ"
      ? (plannedType === "TÜMÜ" || (plan.planType ?? plan.group) === plannedType) && (!cariCompany || plan.company === cariCompany)
      : plannedType === "TÜMÜ" || plan.company === plannedType)
    .filter((plan) => `${plan.company} ${plan.planType ?? ""} ${plan.group} ${plan.amount} ${plan.description ?? ""}`
      .toLocaleLowerCase("tr-TR")
      .includes(unitSearch.toLocaleLowerCase("tr-TR")))
    .sort((a, b) => (b.entryDate ?? b.invoiceDate).localeCompare(a.entryDate ?? a.invoiceDate) || b.id - a.id);
  const filtered = plans.filter(
    (plan) =>
      plan.company === (plannedGroup === "CARİ" ? cariCompany : firm) &&
      (planTypeFilter === "--Seçiniz--" || (plan.planType ?? (plan.type === "PARTNER" ? inferPartnerPlanType(plan.group) : plan.company)) === planTypeFilter) &&
      (subgroupFilter === "--Seçiniz--" || plan.group === subgroupFilter) &&
      (yearFilter === "--Seçiniz--" || plan.year === yearFilter) &&
      (monthFilter === "--Seçiniz--" || plan.month === monthFilter) &&
      (currencyFilter === "--Seçiniz--" || currencyCode(plan.currency) === currencyFilter) &&
      (orderFilter === "--Seçiniz--" || plan.order === orderFilter),
  );
  const savePlan = (data: PlanInput) => {
    if (editingPlan) {
      setPlans(
        plans.map((plan) => {
          if (plan.id !== editingPlan.id) return plan;
          const paid = Math.min(plan.paid, data.amount);
          return {
            ...plan,
            ...data,
            paid,
            payment: planStatus(data.amount, paid),
          };
        }),
      );
      setEditingPlan(null);
    } else {
      setPlans([
        {
          id: createNumericId(),
          paid: 0,
          payment: "ÖDENMEDİ",
          ...data,
        },
        ...plans,
      ]);
    }
    setPlanShow(false);
  };
  return (
    <>
      <div className="planning-hero"><div><span>Kasa › Firma Ödeme Planlama</span><h1>Firma ve ödeme planları</h1><p>Ödeme birimlerini yönetin, plan oluşturun ve gerçekleşen ödemeleri kolayca izleyin.</p></div></div>
      <section className="planning-top">
        <div className="section-heading">
          <span>ÖDEME YÖNETİMİ</span>
          <h2>Firma ve ödeme planları</h2>
          <p>
            Ödeme birimlerini yönetin, plan oluşturun ve gerçekleşen ödemeleri
            izleyin.
          </p>
        </div>
        <div className="planning-master">
          <div className="plan-select">
            <div className="filter-heading"><h3><Filter /> Filtrele</h3><button onClick={() => { setUnitStatus("TÜMÜ"); setPlannedGroup("PARTNER"); setPlannedType("TÜMÜ"); setFirm(partnerCompanies[0] ?? ""); setUnitSearch(""); }}>Filtreleri Temizle</button></div>
            <Field l="ŞUBE (KAMPÜS) SORGU">
              <Select v={branch} set={() => {}} o={[branch]} />
            </Field>
            <Field l="DURUMU">
              <Select
                v={unitStatus}
                set={setUnitStatus}
                o={["TÜMÜ", "AKTİF", "PASİF"]}
              />
            </Field>
            <Field l="PLANLANAN GRUP">
              <Select
                v={plannedGroup}
                set={(group) => {
                  setPlannedGroup(group);
                  setPlannedType("TÜMÜ");
                  const nextNames = group === "PERSONEL"
                    ? units.filter((unit) => unit.group === "PERSONEL").map((unit) => unit.name)
                    : group === "CARİ" ? currentExpenseNames(units) : group === "PARTNER" ? partnerCompanies : planningGroupTypes[group] ?? [];
                  setFirm(nextNames[0] ?? "");
                  if (group === "CARİ") setCariCompany(cariCompanies[0] ?? "");
                  setPlanTypeFilter("--Seçiniz--");
                  setSubgroupFilter("--Seçiniz--");
                  setSelectedPlans([]);
                }}
                o={planningGroups}
              />
            </Field>
            {plannedGroup === "CARİ" ? <Field l="FİRMA">
              <Select v={cariCompany} set={setCariCompany} o={cariCompanies.length ? cariCompanies : ["AYARLARDAN FİRMA EKLEYİN"]} disabled={!cariCompanies.length} />
            </Field> : null}
            <Field l={plannedGroup === "PARTNER" ? "FİRMA / PARTNER" : plannedGroup === "PERSONEL" ? "PERSONEL" : "GİDER KALEMİ"}>
              <Select
                v={plannedType}
                set={(value) => {
                  setPlannedType(value);
                  if (value !== "TÜMÜ") setFirm(value);
                }}
                o={["TÜMÜ", ...companies]}
              />
            </Field>
            <button
              className="add"
              onClick={() => {
                setEditingUnit(null);
                setUnitShow(true);
              }}
            >
              <Plus /> Yeni Kayıt
            </button>
            <button
              className="plan-archive-toggle"
              type="button"
              onClick={() => setShowPlanArchive((visible) => !visible)}
            >
              {showPlanArchive ? "Borç Planlarını Gizle" : `Borç Planlarını Göster (${plans.length})`}
            </button>
          </div>
          <div className="unit-list">
            <div className="unit-list-head">
              <label>
                Arama:{" "}
                <input
                  value={unitSearch}
                  onChange={(event) => setUnitSearch(event.target.value)}
                />
              </label>
            </div>
            <div className="scroll">
              <table className="records unit-table">
                <thead>
                  <tr>
                    <th>SİL</th>
                    <th>GÜNCELLE</th>
                    <th>ÖDEME PLANLA</th>
                    <th>PLANLANAN GRUP</th>
                    <th>PLANLANAN TÜR</th>
                    <th>GRUP</th>
                    <th>ŞUBE ADI</th>
                    <th>FİRMA ADI</th>
                    <th>FİYAT</th>
                    <th>KAYIT TARİHİ</th>
                    <th>DURUMU</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePlanRecords.length ? (
                    visiblePlanRecords.map((plan) => {
                      const unit = units.find((item) => item.group === (plan.type === "CARİ" ? "CARİ_FİRMA" : plan.type) && item.name === plan.company);
                      const paid = planStatus(plan.amount, plan.paid) === "ÖDENDİ";
                      return <tr key={plan.id}>
                        <td>
                          <button
                            className="mini red"
                            disabled={plan.paid > 0}
                            title={plan.paid > 0 ? "Ödeme hareketi bulunan plan kasa çıkışından silinmelidir." : "Borç planını sil"}
                            onClick={() => setPlans(plans.filter((item) => item.id !== plan.id))}
                          >
                            Sil
                          </button>
                        </td>
                        <td>
                          <button
                            className="mini blue"
                            onClick={() => {
                              setEditingPlan(plan);
                              setPlanCompany(plan.company);
                              setPlanShow(true);
                            }}
                          >
                            Güncelle
                          </button>
                        </td>
                        <td>
                          <button
                            className="mini plan-unit"
                            disabled={paid || plan.amount <= 0}
                            onClick={() => openPay(plan)}
                          >
                            {paid ? "Ödendi" : "Ödeme Yap"}
                          </button>
                        </td>
                        <td>{plan.type}</td>
                        <td>{plan.planType ?? (plan.type === "PARTNER" ? inferPartnerPlanType(plan.group) : plan.company)}</td>
                        <td>{plan.group}</td>
                        <td>{unit?.branch ?? branch}</td>
                        <td>{plan.company}</td>
                        <td>{fmt(plan.amount, plan.currency)}</td>
                        <td>{formatDate(plan.entryDate ?? plan.invoiceDate)}</td>
                        <td>
                          <span className="active-status">{unit?.status ?? "AKTİF"}</span>
                        </td>
                      </tr>;
                    })
                  ) : (
                    <tr>
                      <td colSpan={11} className="none">
                        Bu gruba ait kayıt bulunamadı.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <small className="unit-count">
              {visiblePlanRecords.length} kayıt gösteriliyor.
            </small>
          </div>
        </div>
      </section>
      <section className="plan-list" hidden={!showPlanArchive}>
        <div className="plan-actions">
          <button
            className="delete"
            disabled={!selectedPlans.length}
            onClick={() => {
              const unpaidPlans = plans.filter(
                (plan) => selectedPlans.includes(plan.id) && plan.paid <= 0,
              );
              if (unpaidPlans.length) {
                setDeleteError(
                  `Ödeme yapılmamış ${unpaidPlans.length} plan silinemez. Önce ödeme kaydı oluşturun.`,
                );
                return;
              }
              setDeleteError("");
              setPlans(
                plans.filter((plan) => !selectedPlans.includes(plan.id)),
              );
              setSelectedPlans([]);
            }}
          >
            <Trash2 /> Seçilenleri Sil
          </button>
          <button
            className="add"
            onClick={() => {
              setEditingPlan(null);
              setPlanCompany(plannedGroup === "CARİ" ? cariCompany : firm);
              setPlanShow(true);
            }}
          >
            <Plus /> BORÇ PLANI
          </button>
          <Field l="PLANLAMA YAPILAN FİRMA">
            <Select
              v={plannedGroup === "CARİ" ? cariCompany : firm}
              set={plannedGroup === "CARİ" ? setCariCompany : setFirm}
              o={plannedGroup === "CARİ" ? cariCompanies : companies}
            />
          </Field>
          <Field l="PLANLANAN TÜR">
            <Select
              v={planTypeFilter}
              set={(value) => { setPlanTypeFilter(value); setSubgroupFilter("--Seçiniz--"); }}
              o={["--Seçiniz--", ...(plannedGroup === "PARTNER" ? partnerPlanTypes : plannedGroup === "PERSONEL" ? planningGroupTypes.PERSONEL : companies)]}
            />
          </Field>
          <Field l="GRUP">
            <Select
              v={subgroupFilter}
              set={setSubgroupFilter}
              o={["--Seçiniz--", ...(plannedGroup === "PARTNER" && planTypeFilter !== "--Seçiniz--"
                ? (partnerPlanTypeGroups[planTypeFilter] ?? [])
                : Array.from(new Set(plans.filter((plan) => plan.company === firm).map((plan) => plan.group))))]}
            />
          </Field>
          <Field l="YIL">
            <Select
              v={yearFilter}
              set={setYearFilter}
              o={["--Seçiniz--", "2026"]}
            />
          </Field>
          <Field l="AY">
            <Select
              v={monthFilter}
              set={setMonthFilter}
              o={["--Seçiniz--", "OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"]}
            />
          </Field>
          <Field l="PARA BİRİMİ">
            <Select
              v={currencyFilter}
              set={(currency) => {
                setCurrencyFilter(currency);
                setSelectedPlans([]);
              }}
              o={["--Seçiniz--", "TRY", "USD", "EUR"]}
            />
          </Field>
          <Field l="SİPARİŞ / PLAN DURUMU">
            <Select
              v={orderFilter}
              set={setOrderFilter}
              o={["--Seçiniz--", "VERİLDİ", "VERİLMEDİ"]}
            />
          </Field>
        </div>
        {deleteError ? <div className="form-error" role="alert">{deleteError}</div> : null}
        <div className="scroll">
          <table className="records plan-table">
            <thead>
              <tr>
                <th>
                  <input
                    aria-label="Tümünü seç"
                    type="checkbox"
                    checked={
                      filtered.length > 0 &&
                      filtered.every((plan) => selectedPlans.includes(plan.id))
                    }
                    onChange={(event) =>
                      setSelectedPlans(
                        event.target.checked
                          ? Array.from(
                              new Set([
                                ...selectedPlans,
                                ...filtered.map((plan) => plan.id),
                              ]),
                            )
                          : selectedPlans.filter(
                              (id) => !filtered.some((plan) => plan.id === id),
                            ),
                      )
                    }
                  />
                </th>
                <th>BÖLÜM</th>
                <th>PLANLANAN GRUP</th>
                <th>PLANLANAN TÜR</th>
                <th>GRUP</th>
                <th>FİRMA / PARTNER</th>
                <th>KASA / HESAP</th>
                <th>GİRİŞ TARİHİ</th>
                <th>SON ÖDEME TARİHİ</th>
                <th>YILLAR</th>
                <th>FATURA AY</th>
                <th>AYLIK TUTAR</th>
                <th>ÖDENEN TUTAR</th>
                <th>KALAN TUTAR</th>
                <th>ÖDEME</th>
                <th>SİPARİŞ</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td>
                    <input
                      aria-label={`${p.company} planını seç`}
                      type="checkbox"
                      checked={selectedPlans.includes(p.id)}
                      onChange={(event) =>
                        setSelectedPlans(
                          event.target.checked
                            ? [...selectedPlans, p.id]
                            : selectedPlans.filter((id) => id !== p.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      className="mini blue"
                      onClick={() => {
                        setEditingPlan(p);
                        setPlanShow(true);
                      }}
                    >
                      Değiştir
                    </button>{" "}
                    <button
                      className="mini orange"
                      disabled={p.amount <= 0 || p.amount - p.paid <= 0}
                      title={
                        p.amount > 0 && p.amount - p.paid <= 0
                          ? "Bu planın ödemesi tamamlandı"
                          : p.amount <= 0
                            ? "Ödeme yapabilmek için plan tutarını güncelleyin"
                            : `${fmt(p.amount - p.paid, p.currency)} ödeme bekliyor`
                      }
                      onClick={() => {
                        if (p.amount > 0 && p.amount - p.paid > 0) openPay(p);
                      }}
                    >
                      {p.amount > 0 && p.amount - p.paid <= 0
                        ? "Ödendi"
                        : p.amount <= 0
                          ? "Tutar Gir"
                          : "Ödeme"}
                    </button>
                  </td>
                  <td>{p.type}</td>
                  <td>{p.planType ?? (p.type === "PARTNER" ? inferPartnerPlanType(p.group) : p.company)}</td>
                  <td>{p.group}</td>
                  <td>{p.company}</td>
                  <td>{p.account || "—"}</td>
                  <td>{formatDate(p.entryDate ?? p.invoiceDate)}</td>
                  <td>{formatDate(p.due)}</td>
                  <td>{p.year}</td>
                  <td>{p.month}</td>
                  <td>{p.amount.toFixed(2)}</td>
                  <td>{p.paid.toFixed(2)}</td>
                  <td>{Math.max(0, p.amount - p.paid).toFixed(2)}</td>
                  <td className="status">{planStatus(p.amount, p.paid)}</td>
                  <td
                    className={`status order-status ${
                      p.order === "VERİLDİ"
                        ? "order-given"
                        : p.order === "VERİLMEDİ"
                          ? "order-not-given"
                          : "order-pending"
                    }`}
                  >
                    {p.order}
                  </td>
                </tr>
              ))}
            </tbody>
            {filtered.length ? (
              <tfoot>
                <tr className="table-total">
                  <td colSpan={11}>TOPLAM</td>
                  <td>{totalsByCurrency(filtered, (plan) => plan.amount, (plan) => plan.currency)}</td>
                  <td>{totalsByCurrency(filtered, (plan) => plan.paid, (plan) => plan.currency)}</td>
                  <td>{totalsByCurrency(filtered, (plan) => Math.max(0, plan.amount - plan.paid), (plan) => plan.currency)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            ) : null}
          </table>
        </div>
      </section>
      {planShow && (
        <PlanModal
          units={units}
          companies={plannedGroup === "CARİ" ? cariCompanies : companies}
          partnerCompanies={partnerCompanies}
          expenseTypes={currentExpenseNames(units)}
          initial={editingPlan ?? undefined}
          defaultCompany={planCompany ?? (plannedGroup === "CARİ" ? cariCompany : firm)}
          defaultPaymentGroup={plannedGroup}
          close={() => {
            setPlanShow(false);
            setEditingPlan(null);
            setPlanCompany(null);
          }}
          save={savePlan}
        />
      )}
      {unitShow && (
        <PaymentUnitModal
          defaultGroup={plannedGroup}
          defaultName={plannedGroup === "CARİ" ? cariCompany : plannedType !== "TÜMÜ" ? plannedType : firm}
          defaultPlanType={plannedGroup === "CARİ" && plannedType !== "TÜMÜ" ? plannedType : undefined}
          defaultScope="Kampüs"
          initial={editingUnit ?? undefined}
          initialPlan={editingUnit
            ? plans
                .filter((plan) => plan.company === editingUnit.name && plan.type === editingUnit.group)
                .sort((a, b) => (b.entryDate ?? b.invoiceDate).localeCompare(a.entryDate ?? a.invoiceDate))[0]
            : undefined}
          units={units}
          plans={plans}
          close={() => {
            setUnitShow(false);
            setEditingUnit(null);
          }}
          save={(unit, plan, planId) => {
            const storedUnit = unit.group === "CARİ" ? { ...unit, group: "CARİ_FİRMA" } : unit;
            if (editingUnit) {
              setUnits(
                units.map((item) =>
                  item.id === editingUnit.id
                    ? { ...storedUnit, id: editingUnit.id }
                    : item,
                ),
              );
            } else if (!units.some((item) => item.group === storedUnit.group && item.name === storedUnit.name)) {
              setUnits([{ ...storedUnit, id: createNumericId() }, ...units]);
            }
            if (plan) {
              const planEntries = Array.isArray(plan) ? plan : [plan];
              const nextPlans = [...plans];
              planEntries.forEach((entry, index) => {
                const existingIndex = nextPlans.findIndex((item) =>
                  (index === 0 && planId ? item.id === planId : false)
                  || (entry.type === "PERSONEL" && item.company === entry.company && item.type === entry.type && item.planType === entry.planType && item.year === entry.year && item.month === entry.month),
                );
                if (existingIndex >= 0) {
                  const existing = nextPlans[existingIndex];
                  const paid = Math.min(existing.paid, entry.amount);
                  nextPlans[existingIndex] = { ...existing, ...entry, paid, payment: planStatus(entry.amount, paid) };
                } else {
                  nextPlans.unshift({ id: createNumericId(), paid: 0, payment: "ÖDENMEDİ", ...entry });
                }
              });
              setPlans(nextPlans);
              setShowPlanArchive(true);
            }
            setFirm(unit.name);
            if (unit.group === "CARİ") setCariCompany(unit.name);
            setPlannedGroup(unit.group);
            setUnitShow(false);
            setEditingUnit(null);
          }}
        />
      )}
    </>
  );
}

function PaymentUnitModal({
  close,
  save,
  defaultGroup,
  defaultName,
  defaultPlanType,
  defaultScope,
  initial,
  initialPlan,
  units,
  plans,
}: {
  close: () => void;
  save: (unit: Omit<PaymentUnit, "id">, plan?: PlanInput | PlanInput[], planId?: number) => void;
  defaultGroup: string;
  defaultName: string;
  defaultPlanType?: string;
  defaultScope: PaymentUnit["scope"];
  initial?: PaymentUnit;
  initialPlan?: Plan;
  units: PaymentUnit[];
  plans: Plan[];
}) {
  const partnerPlanTypeGroups = partnerTaxonomyFromUnits(units);
  const partnerPlanTypes = Object.keys(partnerPlanTypeGroups);
  const partnerOptions = units
    .filter((unit) => unit.group === "PARTNER" && (unit.status === "AKTİF" || unit.name === initial?.name))
    .sort((a, b) => a.name.localeCompare(b.name, "tr-TR"));
  const partnerCountries = Array.from(new Set(partnerOptions.map((partner) => partner.country).filter(Boolean)))
    .sort((a, b) => a.localeCompare(b, "tr-TR"));
  const defaultPartner = partnerOptions.find((partner) => partner.name === defaultName);
  const defaultPersonnelYear = initialPlan?.year ?? String(new Date().getFullYear());
  const defaultPersonnelMonth = initialPlan?.month ?? months[new Date().getMonth()];
  const defaultPersonnelType = initialPlan?.planType ?? planningGroupTypes.PERSONEL[0];
  const defaultPersonnelMonthIndex = months.indexOf(defaultPersonnelMonth);
  const defaultPersonnelDue = defaultPersonnelMonthIndex >= 0
    ? new Date(Number(defaultPersonnelYear), defaultPersonnelMonthIndex + 1, 0).toLocaleDateString("sv-SE")
    : today;
  const defaultPersonnelPlan = defaultGroup === "PERSONEL" ? plans.find((plan) =>
    plan.type === "PERSONEL" && plan.company === defaultName && plan.planType === defaultPersonnelType && plan.year === defaultPersonnelYear && plan.month === defaultPersonnelMonth,
  ) : undefined;
  const startingPlan = initialPlan ?? defaultPersonnelPlan;
  const defaultPersonnelUnit = units.find((unit) => unit.group === "PERSONEL" && unit.name === defaultName);
  const [form, setForm] = useState<Omit<PaymentUnit, "id">>({
    group: initial?.group ?? defaultGroup,
    scope: "Proje",
    name: initial?.name ?? defaultName ?? "--Seçiniz--",
    branch: initial?.branch ?? branch,
    country: initial?.country ?? defaultPartner?.country ?? (defaultGroup === "PARTNER" ? "--Seçiniz--" : ""),
    region: initial?.region ?? defaultPartner?.region ?? (defaultGroup === "PARTNER" ? "--Seçiniz--" : ""),
    phone: initial?.phone ?? "",
    status: initial?.status ?? "AKTİF",
  });
  const [planForm, setPlanForm] = useState({
    amount: startingPlan ? String(startingPlan.amount) : defaultGroup === "PERSONEL" && defaultPersonnelUnit?.monthlySalary ? String(defaultPersonnelUnit.monthlySalary) : "",
    quantity: startingPlan?.quantity ?? 1,
    planType: startingPlan?.planType ?? (form.group === "PARTNER" ? partnerPlanTypes[0] : form.group === "PERSONEL" ? planningGroupTypes.PERSONEL[0] : defaultPlanType ?? currentExpenseNames(units)[0] ?? ""),
    group: startingPlan?.group ?? (form.group === "PARTNER" ? partnerPlanTypeGroups[partnerPlanTypes[0]][0] : form.group === "PERSONEL" ? planningGroupTypes.PERSONEL[0] : defaultPlanType ?? currentExpenseNames(units)[0] ?? ""),
    currency: form.group === "PERSONEL" ? "TRY" : startingPlan?.currency ?? "TRY",
    invoiceDate: startingPlan?.invoiceDate ?? today,
    entryDate: startingPlan?.entryDate ?? startingPlan?.invoiceDate ?? today,
    due: startingPlan?.due ?? (defaultGroup === "PERSONEL" ? defaultPersonnelDue : today),
    order: startingPlan?.order === "VERİLDİ" ? "VERİLDİ" : "VERİLMEDİ",
    description: startingPlan?.description ?? "",
    account: startingPlan?.account ?? "",
    year: startingPlan?.year ?? String(new Date().getFullYear()),
    month: startingPlan?.month ?? months[new Date().getMonth()],
    durationMonths: 1,
  });
  const [error, setError] = useState("");
  const hasCountrySelection = partnerCountries.includes(form.country);
  const countryPartners = hasCountrySelection
    ? partnerOptions.filter((partner) => partner.country === form.country)
    : partnerOptions;
  const countryRegions = Array.from(
    new Set(countryPartners.map((partner) => partner.region)),
  );
  const personnelOptions = Array.from(new Set(units
    .filter((unit) => unit.group === "PERSONEL" && (unit.status === "AKTİF" || unit.name === initial?.name))
    .map((unit) => unit.name)))
    .sort((a, b) => a.localeCompare(b, "tr-TR"));
  const expenseOptions = currentExpenseNames(units);
  const companyOptions = currentCompanyNames(units);
  const namesForGroup = (group: string) => group === "CARİ" ? companyOptions : group === "PARTNER" ? partnerOptions.map((partner) => partner.name) : planningGroupTypes[group] ?? [];
  const personnelYears = Array.from(new Set([
    String(new Date().getFullYear() - 1),
    String(new Date().getFullYear()),
    String(new Date().getFullYear() + 1),
    ...plans.filter((plan) => plan.type === "PERSONEL").map((plan) => plan.year),
  ])).sort();
  const findPersonnelPlan = (name: string, planType: string, year: string, month: string) => plans.find((plan) =>
    plan.type === "PERSONEL" && plan.company === name && plan.planType === planType && plan.year === year && plan.month === month,
  );
  const monthEnd = (year: string, month: string) => {
    const index = months.indexOf(month);
    if (index < 0) return today;
    return new Date(Number(year), index + 1, 0).toLocaleDateString("sv-SE");
  };
  const loadPersonnelPeriod = (name: string, planType: string, year: string, month: string) => {
    const existing = findPersonnelPlan(name, planType, year, month);
    const person = units.find((unit) => unit.group === "PERSONEL" && unit.name === name);
    setPlanForm((current) => ({
      ...current,
      planType,
      group: planType,
      year,
      month,
      durationMonths: 1,
      quantity: existing?.quantity ?? 1,
      amount: existing ? String(existing.unitPrice ?? existing.amount) : planType === "MAAŞ" && person?.monthlySalary ? String(person.monthlySalary) : "",
      due: existing?.due ?? monthEnd(year, month),
      description: existing?.description ?? `${month} ${year} ${planType.toLocaleLowerCase("tr-TR")} planı`,
      account: existing?.account ?? "",
      currency: "TRY",
    }));
  };
  const selectedPersonnelPlan = form.group === "PERSONEL"
    ? findPersonnelPlan(form.name, planForm.planType, planForm.year, planForm.month)
    : undefined;
  const submit = () => {
    if (!form.name.trim() || form.name === "--Seçiniz--" || (form.group !== "PERSONEL" && !namesForGroup(form.group).includes(form.name))) {
      setError(form.group === "PERSONEL" ? "Mevcut personellerden birini seçiniz." : form.group === "CARİ" ? "Ayarlarda tanımlı bir firma seçiniz." : "Planlanan türü seçiniz.");
      return;
    }
    if (form.group === "CARİ" && !expenseOptions.includes(planForm.planType)) {
      setError("Gider kalemini seçiniz.");
      return;
    }
    const amount = Number(planForm.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Planlanan ödeme tutarını giriniz.");
      return;
    }
    const quantity = Number(planForm.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      setError("Adet alanına 1 veya daha büyük bir tam sayı giriniz.");
      return;
    }
    if (form.group === "PARTNER" && (!partnerPlanTypes.includes(planForm.planType) || !(partnerPlanTypeGroups[planForm.planType] ?? []).includes(planForm.group))) {
      setError("Planlanan türü ve bu türe ait grubu seçiniz.");
      return;
    }
    if (!planForm.due) {
      setError("Kayıt tarihini seçiniz.");
      return;
    }
    if (form.group === "PERSONEL" && (!Number.isInteger(Number(planForm.durationMonths)) || Number(planForm.durationMonths) < 1 || Number(planForm.durationMonths) > 60)) {
      setError("Kaç ay alanına 1 ile 60 arasında tam sayı giriniz.");
      return;
    }
    const date = new Date(`${planForm.due}T00:00:00`);
    const sourcePlan = form.group === "PERSONEL" ? selectedPersonnelPlan : initialPlan;
    const basePlan: PlanInput = {
      company: form.name,
      type: form.group,
      planType: form.group === "PARTNER" ? planForm.planType : form.group === "PERSONEL" ? planForm.planType : planForm.planType,
      group: form.group === "PARTNER" ? planForm.group : form.group === "PERSONEL" ? planForm.planType : planForm.planType,
      invoiceDate: planForm.due,
      entryDate: planForm.due,
      due: planForm.due,
      year: form.group === "PERSONEL" ? planForm.year : String(date.getFullYear()),
      month: form.group === "PERSONEL" ? planForm.month : months[date.getMonth()],
      amount,
      unitPrice: amount / quantity,
      quantity,
      currency: form.group === "PERSONEL" ? "TRY" : planForm.currency,
      order: form.group === "PARTNER" ? planForm.order : "",
      installments: form.group === "PERSONEL" ? Number(planForm.durationMonths) : 1,
      description: planForm.description,
      donationGap: 0,
      account: sourcePlan?.account ?? "",
    };
    const personnelPlans: PlanInput[] = form.group === "PERSONEL"
      ? Array.from({ length: Number(planForm.durationMonths) }, (_, offset) => {
          const startMonth = months.indexOf(planForm.month);
          const period = new Date(Number(planForm.year), startMonth + offset, 1);
          const year = String(period.getFullYear());
          const month = months[period.getMonth()];
          const existing = findPersonnelPlan(form.name, planForm.planType, year, month);
          return {
            ...basePlan,
            invoiceDate: existing?.invoiceDate ?? today,
            entryDate: existing?.entryDate ?? today,
            due: offset === 0 ? planForm.due : existing?.due ?? monthEnd(year, month),
            year,
            month,
            description: offset === 0 && planForm.description ? planForm.description : existing?.description ?? `${month} ${year} ${planForm.planType.toLocaleLowerCase("tr-TR")} planı`,
            account: existing?.account ?? "",
          };
        })
      : [basePlan];
    save({ ...form, scope: "Proje" }, personnelPlans, sourcePlan?.id);
  };
  return (
    <Modal title={initial ? "KAYIT GÜNCELLEME FORMU" : "YENİ KAYIT"} close={close}>
      <div className="company-modal-grid">
        <Field l="ŞUBE (KAMPÜS)">
          <Select v={branch} set={() => {}} o={[branch]} />
        </Field>
        <Field l="PLANLANAN GRUP">
          <Select
            v={form.group}
            set={(group) => {
              setForm({
                ...form,
                group,
                name: group === "PERSONEL" ? "--Seçiniz--" : namesForGroup(group)[0] ?? "",
                country: group === "PARTNER" ? "--Seçiniz--" : "",
                region: group === "PARTNER" ? "--Seçiniz--" : "",
              });
              setPlanForm({
                ...planForm,
                planType: group === "PARTNER" ? partnerPlanTypes[0] : group === "PERSONEL" ? planningGroupTypes.PERSONEL[0] : expenseOptions[0] ?? "",
                group: group === "PARTNER" ? partnerPlanTypeGroups[partnerPlanTypes[0]][0] : group === "PERSONEL" ? planningGroupTypes.PERSONEL[0] : expenseOptions[0] ?? "",
                currency: group === "PERSONEL" ? "TRY" : planForm.currency,
              });
            }}
            o={planningGroups}
          />
        </Field>
        {form.group === "PARTNER" ? <Field l="GİDEN ÜLKE (İSTEĞE BAĞLI)">
          <Select
            v={form.country}
            set={(country) => {
              const matches = partnerOptions.filter((partner) => partner.country === country);
              setForm({
                ...form,
                country,
                name: matches[0]?.name ?? "",
                region: matches[0]?.region ?? "--Seçiniz--",
                status: matches[0]?.status ?? "AKTİF",
              });
            }}
            o={["--Seçiniz--", ...partnerCountries]}
          />
        </Field> : null}
        {form.group === "PARTNER" ? <Field l="GİDEN BÖLGE (İSTEĞE BAĞLI)">
          <Select
            v={form.region}
            set={(region) => setForm({ ...form, region })}
            o={["--Seçiniz--", ...countryRegions]}
          />
        </Field> : null}
        <Field l={form.group === "PARTNER" ? "FİRMA - (PARTNER) ADI" : form.group === "PERSONEL" ? "PERSONEL ADI" : "FİRMA ADI"}>
          {form.group === "PERSONEL" ? <Select
            v={form.name || "--Seçiniz--"}
            set={(name) => {
              setForm({ ...form, name });
              if (name !== "--Seçiniz--") loadPersonnelPeriod(name, planForm.planType, planForm.year, planForm.month);
            }}
            o={["--Seçiniz--", ...personnelOptions]}
          /> : <Select
            v={form.name}
            set={(name) => {
              const partner = countryPartners.find((item) => item.name === name);
              setForm({
                ...form,
                name,
                country: partner?.country ?? form.country,
                region: partner?.region ?? form.region,
                status: partner?.status ?? form.status,
              });
            }}
            o={form.group === "PARTNER"
              ? ["--Seçiniz--", ...countryPartners.map((partner) => partner.name)]
              : namesForGroup(form.group)}
          />}
        </Field>
        {form.group === "CARİ" ? <Field l="GİDER KALEMİ">
          <Select
            v={planForm.planType}
            set={(planType) => setPlanForm({ ...planForm, planType, group: planType })}
            o={expenseOptions}
          />
        </Field> : null}
        {form.group === "PARTNER" ? <Field l="PLANLANAN TÜR">
          <Select
            v={planForm.planType}
            set={(planType) => setPlanForm({ ...planForm, planType, group: partnerPlanTypeGroups[planType]?.[0] ?? "" })}
            o={partnerPlanTypes}
          />
        </Field> : null}
        {form.group === "PARTNER" ? <Field l="GRUP">
          <Select
            v={planForm.group}
            set={(group) => setPlanForm({ ...planForm, group })}
            o={partnerPlanTypeGroups[planForm.planType] ?? []}
          />
        </Field> : null}
        {form.group === "PERSONEL" ? <Field l="PLANLANAN TÜR">
          <Select
            v={planForm.planType}
            set={(planType) => loadPersonnelPeriod(form.name, planType, planForm.year, planForm.month)}
            o={planningGroupTypes.PERSONEL}
          />
        </Field> : null}
        {form.group === "PERSONEL" ? <Field l="YIL">
          <Select
            v={planForm.year}
            set={(year) => loadPersonnelPeriod(form.name, planForm.planType, year, planForm.month)}
            o={personnelYears}
          />
        </Field> : null}
        {form.group === "PERSONEL" ? <Field l="AY">
          <Select
            v={planForm.month}
            set={(month) => loadPersonnelPeriod(form.name, planForm.planType, planForm.year, month)}
            o={months}
          />
        </Field> : null}
        {form.group === "PERSONEL" ? <Field l="KAÇ AY">
          <input
            type="number"
            min={1}
            max={60}
            step={1}
            value={planForm.durationMonths}
            onChange={(event) => setPlanForm({ ...planForm, durationMonths: Math.max(1, Math.min(60, Math.trunc(Number(event.target.value) || 1))) })}
          />
        </Field> : null}
        <>
          {form.group !== "PERSONEL" ? <Field l="ADET">
            <input
              type="number"
              min={1}
              step={1}
              value={planForm.quantity}
              onChange={(event) => setPlanForm({ ...planForm, quantity: Math.max(1, Math.trunc(Number(event.target.value) || 1)) })}
            />
          </Field> : null}
          <Field l="PLANLANAN TUTAR">
            <input
              type="number"
              min={0}
              step="0.01"
              value={planForm.amount}
              onChange={(event) => setPlanForm({ ...planForm, amount: event.target.value })}
              placeholder="Tutar giriniz"
            />
          </Field>
          <Field l="PARA BİRİMİ">
            <Select
              v={form.group === "PERSONEL" ? "TRY" : planForm.currency}
              set={(currency) => setPlanForm({ ...planForm, currency })}
              o={form.group === "PERSONEL" ? ["TRY"] : ["TRY", "USD", "EUR"]}
            />
          </Field>
          <Field l="KAYIT TARİHİ">
            <TurkishDateInput
              value={planForm.due}
              setValue={(due) => setPlanForm({ ...planForm, due })}
            />
          </Field>
          {form.group === "PARTNER" ? <Field l="SİPARİŞ / PLAN DURUMU">
            <Select
              v={planForm.order}
              set={(order) => setPlanForm({ ...planForm, order })}
              o={["VERİLMEDİ", "VERİLDİ"]}
            />
          </Field> : null}
          <Field l="AÇIKLAMA">
            <input
              value={planForm.description}
              onChange={(event) => setPlanForm({ ...planForm, description: event.target.value })}
              placeholder="Ödeme planı açıklaması"
            />
          </Field>
        </>
      </div>
      {form.group === "PERSONEL" && selectedPersonnelPlan ? <div className="settings-message" role="status">
        {planForm.month} {planForm.year} dönemine ait mevcut {planForm.planType.toLocaleLowerCase("tr-TR")} planı yüklendi. Tutar, tarih veya açıklamayı değiştirip güncelleyebilirsiniz.
      </div> : null}
      {form.group === "PERSONEL" && planForm.durationMonths > 1 ? <div className="settings-message" role="status">
        {planForm.month} {planForm.year} döneminden başlayarak {planForm.durationMonths} aylık plan oluşturulacak; mevcut aylar varsa güncellenecek.
      </div> : null}
      {form.group === "PARTNER" ? <fieldset className="company-status">
        <legend>AKTİF DURUMU</legend>
        <label>
          <input
            type="radio"
            name="company-status"
            checked={form.status === "AKTİF"}
            onChange={() => setForm({ ...form, status: "AKTİF" })}
          />{" "}
          AKTİF
        </label>
        <label>
          <input
            type="radio"
            name="company-status"
            checked={form.status === "PASİF"}
            onChange={() => setForm({ ...form, status: "PASİF" })}
          />{" "}
          PASİF
        </label>
      </fieldset> : null}
      {error ? <div className="company-error">{error}</div> : null}
      <button className="add company-save" onClick={submit}>
        {initial || selectedPersonnelPlan ? "Kaydı Güncelle" : "Kaydı ve Borç Planını Kaydet"}
      </button>
    </Modal>
  );
}

function PlanModal({
  units,
  close,
  save,
  companies,
  partnerCompanies,
  expenseTypes,
  initial,
  defaultCompany,
  defaultPaymentGroup,
}: {
  units: PaymentUnit[];
  close: () => void;
  save: (p: PlanInput) => void;
  companies: string[];
  partnerCompanies: string[];
  expenseTypes: string[];
  initial?: Plan;
  defaultCompany: string;
  defaultPaymentGroup: string;
}) {
  const partnerPlanTypeGroups = partnerTaxonomyFromUnits(units);
  const partnerPlanTypes = Object.keys(partnerPlanTypeGroups);
  const inferConfiguredPlanType = (group: string) => partnerPlanTypes.find((type) => partnerPlanTypeGroups[type].includes(group)) ?? partnerPlanTypes[0] ?? "";
  const initialPlanningGroup =
    initial?.type && planningGroups.includes(initial.type)
      ? initial.type
      : partnerCompanies.includes(initial?.company ?? "")
        ? "PARTNER"
        : defaultPaymentGroup;
  const availableTypes = initialPlanningGroup === "PARTNER" ? partnerCompanies : companies;
  const [f, setF] = useState({
    company: availableTypes.includes(initial?.company ?? "")
      ? initial!.company
      : availableTypes.includes(defaultCompany)
        ? defaultCompany
        : availableTypes[0] ?? "",
    type: initialPlanningGroup,
    planType: initial?.planType ?? (initialPlanningGroup === "PARTNER" ? inferConfiguredPlanType(initial?.group ?? "") : initialPlanningGroup === "PERSONEL" ? planningGroupTypes.PERSONEL[0] : expenseTypes[0] ?? ""),
    group: initial?.group ?? (initialPlanningGroup === "PERSONEL" ? planningGroupTypes.PERSONEL[0] : initialPlanningGroup === "CARİ" ? expenseTypes[0] ?? "" : "GENEL"),
    invoiceDate: initial?.invoiceDate ?? today,
    entryDate: initial?.entryDate ?? initial?.invoiceDate ?? today,
    due: initial?.due ?? today,
    year: initial?.year ?? "2026",
    month: initial?.month ?? "EYLÜL",
    amount: initial ? String(initial.amount) : "",
    currency: initialPlanningGroup === "PERSONEL" ? "TRY" : initial?.currency ?? "USD",
    order: initial?.order === "VERİLDİ" ? "VERİLDİ" : "VERİLMEDİ",
    installments: initial?.installments ?? 1,
    description: initial?.description ?? "",
    donationGap: initial?.donationGap ? String(initial.donationGap) : "",
    account: initial?.account ?? "",
  });
  const [error, setError] = useState("");
  const submitPlan = () => {
    const amount = Number(f.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Plan tutarı 0 olamaz. Ödenecek gerçek tutarı giriniz.");
      return;
    }
    if (f.type === "PARTNER" && (!partnerPlanTypes.includes(f.planType) || !(partnerPlanTypeGroups[f.planType] ?? []).includes(f.group))) {
      setError("Planlanan türü ve bu türe ait grubu seçiniz.");
      return;
    }
    if (!f.due) {
      setError("Kayıt tarihini seçiniz.");
      return;
    }
    setError("");
    save({
      ...f,
      amount,
      invoiceDate: f.due,
      entryDate: f.due,
      unitPrice: amount,
      quantity: 1,
      currency: f.type === "PERSONEL" ? "TRY" : f.currency,
      group: f.type === "PERSONEL" ? f.planType : f.group,
      donationGap: f.type === "PARTNER" ? Number(f.donationGap) || 0 : 0,
      order: f.type === "PARTNER" ? f.order : "",
    });
  };
  return (
    <Modal title="BORÇ PLANI" close={close}>
      <div className="modal-grid">
        <Field l="PLANLANAN GRUP">
          <Select
            v={f.type}
            set={(group) =>
              setF({
                ...f,
                type: group,
                company: group === "PARTNER" ? partnerCompanies[0] ?? "" : companies[0] ?? "",
                planType: group === "PARTNER" ? partnerPlanTypes[0] : group === "PERSONEL" ? planningGroupTypes.PERSONEL[0] : expenseTypes[0] ?? "",
                group: group === "PARTNER" ? partnerPlanTypeGroups[partnerPlanTypes[0]][0] : group === "PERSONEL" ? planningGroupTypes.PERSONEL[0] : expenseTypes[0] ?? "",
                currency: group === "PERSONEL" ? "TRY" : f.currency,
              })
            }
            o={planningGroups}
          />
        </Field>
        {f.type === "PARTNER" ? <Field l="PLANLANAN TÜR">
          <Select
            v={f.planType}
            set={(planType) => setF({ ...f, planType, group: partnerPlanTypeGroups[planType]?.[0] ?? "" })}
            o={partnerPlanTypes}
          />
        </Field> : null}
        {f.type === "PARTNER" ? <Field l="GRUP">
          <Select
            v={f.group}
            set={(group) => setF({ ...f, group })}
            o={partnerPlanTypeGroups[f.planType] ?? []}
          />
        </Field> : null}
        {f.type === "PERSONEL" ? <Field l="PLANLANAN TÜR">
          <Select
            v={f.planType}
            set={(planType) => setF({ ...f, planType, group: planType, currency: "TRY" })}
            o={planningGroupTypes.PERSONEL}
          />
        </Field> : null}
        {f.type === "CARİ" ? <Field l="GİDER KALEMİ">
          <Select v={f.planType} set={(planType) => setF({ ...f, planType, group: planType })} o={expenseTypes} />
        </Field> : null}
        <Field l={f.type === "PARTNER" ? "PARTNER FİRMA" : f.type === "PERSONEL" ? "PERSONEL ADI" : "FİRMA ADI"}>
          <Select
            v={f.company}
            set={(v) => setF({ ...f, company: v, group: f.type === "PARTNER" ? f.group : f.type === "PERSONEL" ? f.planType : f.group })}
            o={f.type === "PARTNER" ? partnerCompanies : companies}
          />
        </Field>
        <Field l="KAYIT TARİHİ">
          <TurkishDateInput value={f.due} setValue={(value) => setF({ ...f, due: value })} />
        </Field>
        {f.type === "PARTNER" ? <Field l="BAĞIŞ AÇIĞI">
          <input
            type="number"
            min={0}
            step="0.01"
            value={f.donationGap}
            onChange={(e) => setF({ ...f, donationGap: e.target.value })}
          />
        </Field> : null}
        <Field l="ÖDEME AYI & BAŞLANGIÇ AYI">
          <Select
            v={f.month}
            set={(month) => setF({ ...f, month })}
            o={[
              "OCAK",
              "ŞUBAT",
              "MART",
              "NİSAN",
              "MAYIS",
              "HAZİRAN",
              "TEMMUZ",
              "AĞUSTOS",
              "EYLÜL",
              "EKİM",
              "KASIM",
              "ARALIK",
            ]}
          />
        </Field>
        <Field l="TAKSİT SAYISI">
          <input
            type="number"
            min={1}
            value={f.installments}
            onChange={(e) =>
              setF({ ...f, installments: Math.max(1, Number(e.target.value)) })
            }
          />
        </Field>
        <Field l="FAT/ÖD. YIL">
          <Select
            v={f.year}
            set={(v) => setF({ ...f, year: v })}
            o={["2026", "2027"]}
          />
        </Field>
        <Field l="TUTAR">
          <input
            type="number"
            min={0.01}
            step="0.01"
            value={f.amount}
            onChange={(e) => {
              setF({ ...f, amount: e.target.value });
              setError("");
            }}
          />
        </Field>
        <Field l="PARA BİRİMİ">
          <Select
            v={f.type === "PERSONEL" ? "TRY" : f.currency}
            set={(v) => setF({ ...f, currency: v })}
            o={f.type === "PERSONEL" ? ["TRY"] : ["TRY", "USD", "EUR"]}
          />
        </Field>
        {f.type === "PARTNER" ? <Field l="SİPARİŞ DURUMU">
          <Select
            v={f.order}
            set={(order) => setF({ ...f, order })}
            o={["VERİLMEDİ", "VERİLDİ"]}
          />
        </Field> : null}
        <Field l="AÇIKLAMA">
          <textarea
            value={f.description}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
        </Field>
      </div>
      {f.type === "PARTNER" ? <div className="plan-balance">
        <span>BAKİYE</span>
        <strong>{fmt(Number(f.donationGap) || 0, f.currency)}</strong>
      </div> : null}
      {error ? <div className="payment-error">{error}</div> : null}
      <button className="add center" onClick={submitPlan}>
        {initial ? "Planı Güncelle" : "Aktif Plan Kaydet"}
      </button>
    </Modal>
  );
}
function Payment({
  plan,
  correction,
  transactions,
  rows,
  units,
  currentUser,
  close,
  pay,
}: {
  plan: Plan;
  correction: boolean;
  transactions: Row[];
  rows: Row[];
  units: PaymentUnit[];
  currentUser: string;
  close: () => void;
  pay: (n: number, a: string, note: string, planType: string, paymentGroup: string, paymentDate: string) => void;
}) {
  const configuredPartnerTaxonomy = partnerTaxonomyFromUnits(units);
  const configuredPartnerPlanTypes = Object.keys(configuredPartnerTaxonomy);
  const remaining = Math.max(0, plan.amount - plan.paid);
  const maximumAmount = correction ? plan.amount : remaining;
  const existingPaymentDate = transactions.map((transaction) => transaction.date).filter(isValidIsoDate).sort().at(-1) ?? plan.lastPaidDate ?? today;
  const [amount, setAmount] = useState(correction ? plan.paid : remaining),
    [account, setAccount] = useState(accounts.some((item) => item.name === plan.account && item.currency === currencyCode(plan.currency)) ? plan.account ?? "--Seçiniz--" : "--Seçiniz--"),
    [selectedPlanType, setSelectedPlanType] = useState(plan.planType ?? (plan.type === "PARTNER" ? inferPartnerPlanType(plan.group) : plan.company)),
    [selectedGroup, setSelectedGroup] = useState(plan.group),
    [paymentDate, setPaymentDate] = useState(correction ? existingPaymentDate : ""),
    [note, setNote] = useState(""),
    [error, setError] = useState(""),
    [showBalanceWarning, setShowBalanceWarning] = useState(false);
  const planCurrency = currencyCode(plan.currency);
  const accountOptions = accounts
    .filter((item) => item.currency === planCurrency)
    .map((item) => item.name);
  const selectedAccount = accounts.find((item) => item.name === account && item.currency === planCurrency);
  const currentBalance = account === "--Seçiniz--"
    ? 0
    : getAccountBalance(rows, account, planCurrency);
  const existingOnSelectedAccount = correction
    ? transactions.filter((transaction) => transaction.account === account).reduce((sum, transaction) => sum + transaction.amount, 0)
    : 0;
  const projectedBalance = currentBalance + existingOnSelectedAccount - amount;
  const paymentUnit = units.find((unit) => unit.name === plan.company && unit.group === (plan.type === "CARİ" ? "CARİ_FİRMA" : plan.type));
  const plannedRecordDate = plan.entryDate ?? plan.invoiceDate ?? plan.due;
  const outgoingCountry = paymentUnit?.country || "—";
  const outgoingRegion = paymentUnit?.region || "—";
  const paidGroup = plan.type === "CARİ" ? "CARİ ÖDEME" : `${plan.type} ÖDEMESİ`;
  const planTypeOptions = plan.type === "CARİ"
    ? Array.from(new Set(units.filter((unit) => unit.group === "CARİ" && unit.status === "AKTİF").map((unit) => unit.name)))
    : plan.type === "PARTNER"
      ? configuredPartnerPlanTypes
      : planningGroupTypes.PERSONEL;
  const submitPayment = () => {
    if (!isValidIsoDate(paymentDate)) {
      setError("Geçerli bir ödenen tarihi seçiniz.");
      return;
    }
    if (account === "--Seçiniz--") {
      setError("Ödeme gönderilecek kasa veya banka hesabını seçiniz.");
      return;
    }
    if (amount <= 0 || amount > maximumAmount) {
      setError(
        `Ödeme tutarı 0'dan büyük ve en fazla ${fmt(maximumAmount, plan.currency)} olabilir.`,
      );
      return;
    }
    if (projectedBalance < 0) {
      setShowBalanceWarning(true);
      return;
    }
    setError("");
    pay(amount, account, note, selectedPlanType, selectedGroup, paymentDate);
  };
  return (
    <Modal title={correction ? "ÖDEME GÜNCELLEME FORMU" : "ÖDEME FORMU"} close={close} className="payment-modal">
      <div className="payment-layout">
        <div className="modal-grid">
          <Field l="ŞUBE">
            <input value={branch} readOnly />
          </Field>
          <Field l="İŞLEM YAPAN">
            <input value={currentUser || "—"} readOnly />
          </Field>
          <Field l="YIL">
            <input value={plan.year} readOnly />
          </Field>
          <Field l="AY">
            <input value={plan.month} readOnly />
          </Field>
          <Field l="FİRMA/PARTNER">
            <input value={plan.company} readOnly />
          </Field>
          <Field l="KAYIT TARİHİ">
            <input value={formatDate(plannedRecordDate)} readOnly />
          </Field>
          <Field l="GİDEN ÜLKE">
            <input value={outgoingCountry} readOnly />
          </Field>
          <Field l="GİDEN İL/BÖLGE">
            <input value={outgoingRegion} readOnly />
          </Field>
          <Field l="ÖDENEN TARİHİ">
            <TurkishDateInput iconOnly value={paymentDate} setValue={(value) => { setPaymentDate(value); setError(""); }} />
          </Field>
          <Field l="ÖDENEN GRUP">
            <input value={paidGroup} readOnly />
          </Field>
          <Field l="PLANLANAN GRUP">
            <input value={plan.type} readOnly />
          </Field>
          <Field l="PLANLANAN TÜR">
            <Select
              v={selectedPlanType}
              set={(planType) => {
                setSelectedPlanType(planType);
                if (plan.type === "PARTNER") setSelectedGroup(configuredPartnerTaxonomy[planType]?.[0] ?? "");
                if (plan.type === "CARİ") setSelectedGroup(planType);
              }}
              o={planTypeOptions.includes(selectedPlanType) ? planTypeOptions : [selectedPlanType, ...planTypeOptions]}
            />
          </Field>
          <Field l="GRUP">
            {plan.type === "PARTNER" ? <Select v={selectedGroup} set={setSelectedGroup} o={configuredPartnerTaxonomy[selectedPlanType] ?? [selectedGroup]} /> : <input value={selectedGroup} readOnly />}
          </Field>
          <Field l="ÖDEME GÖNDEREN KASA / HESAP">
            <Select
              v={account}
              set={(value) => { setAccount(value); setShowBalanceWarning(false); }}
              o={["--Seçiniz--", ...accountOptions]}
            />
          </Field>
          <Field l="ÖDENEN KALEM">
            <Select v={selectedGroup} set={setSelectedGroup} o={plan.type === "PARTNER" ? configuredPartnerTaxonomy[selectedPlanType] ?? [selectedGroup] : [selectedGroup]} />
          </Field>
          <Field l="PARA BİRİMİ">
            <input value={planCurrency} readOnly />
          </Field>
          <Field l="TUTAR">
            <input
              type="number"
              min={0.01}
              max={maximumAmount}
              step="0.01"
              value={amount}
              onChange={(e) => {
                setAmount(Number(e.target.value));
                setError("");
                setShowBalanceWarning(false);
              }}
            />
          </Field>
          <Field l="AÇIKLAMA">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </div>
      <p className="payment-note">
        {correction
          ? "Not: Kayıtlı ödeme tutarını ve ödeme yapılan hesabı güncelleyebilirsiniz."
          : "Not: Kısmi ödeme yapabilirsiniz. Girilen tutar kalan borcu aşamaz."}
      </p>
      {account !== "--Seçiniz--" ? <div className="payment-account-balance">
        <div><small>SEÇİLEN KASA / HESAP</small><strong>{account}</strong><span>{selectedAccount?.type ?? "HESAP"} · {planCurrency}</span></div>
        <div><small>MEVCUT BAKİYE</small><b>{fmt(currentBalance, planCurrency)}</b></div>
        <div><small>BU İŞLEM</small><b>- {fmt(amount, planCurrency)}</b></div>
        <div className={projectedBalance < 0 ? "negative" : "positive"}><small>İŞLEM SONRASI</small><b>{fmt(projectedBalance, planCurrency)}</b></div>
      </div> : null}
      {showBalanceWarning ? <div className="inline-balance-warning" role="alert">
        <div>
          <strong>Kasa bakiyesi eksiye düşecek</strong>
          <span>Bu ödeme sonrasında {account} bakiyesi {fmt(projectedBalance, plan.currency)} olacak. İşleme devam edilsin mi?</span>
        </div>
        <div>
          <button type="button" onClick={() => setShowBalanceWarning(false)}>Hayır</button>
          <button type="button" className="confirm" onClick={() => { setShowBalanceWarning(false); setError(""); pay(amount, account, note, selectedPlanType, selectedGroup, paymentDate); }}>Evet, devam et</button>
        </div>
      </div> : null}
      {error ? <div className="payment-error">{error}</div> : null}
      <button
        className="exit payment-save"
        disabled={
          maximumAmount <= 0 ||
          account === "--Seçiniz--" ||
          amount <= 0 ||
          amount > maximumAmount
        }
        onClick={submitPayment}
      >
        <CheckCircle2 /> {correction ? "ÖDEMEYİ GÜNCELLE" : "ÖDEMEYİ KAYDET VE KASADAN DÜŞ"}
      </button>
      <div className="balances">
        <span>
          BORÇ: <b>{plan.amount.toFixed(2)}</b>
        </span>
        <span>
          ÖDENEN: <b>{plan.paid.toFixed(2)}</b>
        </span>
        <span>
          KALAN: <b>{(plan.amount - plan.paid).toFixed(2)}</b>
        </span>
      </div>
    </Modal>
  );
}
type ManagedUser = { id: number; username: string; displayName: string; role: "admin" | "user"; active: boolean };
function UserSettings({ view, units, setUnits, plans, setPlans, rows }: { view: "settings-users" | "settings-partners" | "settings-donations" | "settings-expenses" | "settings-personnel" | "settings-payroll"; units: PaymentUnit[]; setUnits: (units: PaymentUnit[]) => void; plans: Plan[]; setPlans: (plans: Plan[]) => void; rows: Row[] }) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const emptyUserForm = () => ({ id: 0, displayName: "", username: "", password: "", role: "user" as "admin" | "user", active: true });
  const [form, setForm] = useState(emptyUserForm);
  const [message, setMessage] = useState("");
  const [expenseName, setExpenseName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const emptyPartner = () => ({ id: 0, name: "", country: "", region: "", contactName: "", phone: "", accountInfo: "", status: "AKTİF" as PaymentUnit["status"] });
  const [partner, setPartner] = useState(emptyPartner);
  const emptyDonationType = () => ({ id: 0, name: "", groups: "", status: "AKTİF" as PaymentUnit["status"] });
  const [donationType, setDonationType] = useState(emptyDonationType);
  const emptyPersonnel = () => ({ id: 0, name: "", title: "", tcNumber: "", sgkNumber: "", iban: "", hireDate: "", workDays: "30", monthlySalary: "", sgkEmployeeRate: "14", unemploymentEmployeeRate: "1", incomeTaxRate: "15", stampTaxRate: "0.759", sgkEmployerRate: "15.5", unemploymentEmployerRate: "2", year: String(new Date().getFullYear()), month: months[new Date().getMonth()], due: today });
  const [personnel, setPersonnel] = useState(emptyPersonnel);
  const load = useCallback(async () => {
    const response = await fetch("/api/users", { cache: "no-store" });
    const result = await response.json() as { users?: ManagedUser[]; error?: string };
    if (response.ok) setUsers(result.users ?? []); else setMessage(result.error ?? "Kullanıcılar alınamadı.");
  }, []);
  useEffect(() => { void load(); }, [load]);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.id && form.password.length < 8) { setMessage("Yeni kullanıcı için en az 8 karakterli şifre giriniz."); return; }
    const response = await fetch("/api/users", { method: form.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const result = await response.json() as { users?: ManagedUser[]; error?: string };
    if (!response.ok) { setMessage(result.error ?? "Kullanıcı kaydedilemedi."); return; }
    setUsers(result.users ?? []); setForm(emptyUserForm()); setMessage(form.id ? "Kullanıcı bilgileri ve yetkileri güncellendi." : "Kullanıcı kaydedildi.");
  };
  const remove = async (id: number) => {
    const response = await fetch("/api/users", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    const result = await response.json() as { users?: ManagedUser[]; error?: string };
    if (!response.ok) { setMessage(result.error ?? "Kullanıcı silinemedi."); return; }
    setUsers(result.users ?? []); setMessage("Kullanıcı silindi.");
  };
  const savePersonnel = (event: React.FormEvent) => {
    event.preventDefault();
    const name = personnel.name.trim().toLocaleUpperCase("tr-TR");
    const monthlySalary = Number(personnel.monthlySalary);
    if (!name || !Number.isFinite(monthlySalary) || monthlySalary <= 0) { setMessage("Personel adı ve aylık maaş zorunludur."); return; }
    const existing = units.find((unit) => unit.id === personnel.id || unit.group === "PERSONEL" && unit.name === name);
    const unit: PaymentUnit = {
      id: existing?.id ?? createNumericId(), scope: "Proje", group: "PERSONEL", name, branch, country: "TÜRKİYE", region: "GENEL MERKEZ", phone: existing?.phone ?? "", status: "AKTİF",
      title: personnel.title.trim().toLocaleUpperCase("tr-TR"), monthlySalary, tcNumber: personnel.tcNumber.trim(), sgkNumber: personnel.sgkNumber.trim(), iban: personnel.iban.replaceAll(" ", "").toLocaleUpperCase("tr-TR"), hireDate: personnel.hireDate,
      workDays: Number(personnel.workDays) || 30, sgkEmployeeRate: Number(personnel.sgkEmployeeRate), unemploymentEmployeeRate: Number(personnel.unemploymentEmployeeRate), incomeTaxRate: Number(personnel.incomeTaxRate), stampTaxRate: Number(personnel.stampTaxRate), sgkEmployerRate: Number(personnel.sgkEmployerRate), unemploymentEmployerRate: Number(personnel.unemploymentEmployerRate),
    };
    setUnits(existing ? units.map((item) => item.id === existing.id ? unit : item) : [...units, unit]);
    const salaryPlan = plans.find((plan) => plan.type === "PERSONEL" && plan.company === name && plan.planType === "MAAŞ" && plan.year === personnel.year && plan.month === personnel.month);
    const nextPlan: Plan = { id: salaryPlan?.id ?? createNumericId(), company: name, type: "PERSONEL", planType: "MAAŞ", group: "MAAŞ", invoiceDate: personnel.due, due: personnel.due, entryDate: today, year: personnel.year, month: personnel.month, amount: monthlySalary, paid: salaryPlan?.paid ?? 0, currency: "TRY", payment: planStatus(monthlySalary, salaryPlan?.paid ?? 0), order: "BEKLİYOR", description: `${personnel.month} ${personnel.year} maaş planı` };
    setPlans(salaryPlan ? plans.map((plan) => plan.id === salaryPlan.id ? nextPlan : plan) : [...plans, nextPlan]);
    setPersonnel(emptyPersonnel());
    setMessage(salaryPlan ? "Personel ve aylık maaş planı güncellendi." : "Personel ve aylık maaş planı kaydedildi.");
  };
  const saveExpense = (event: React.FormEvent) => {
    event.preventDefault();
    const name = expenseName.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR");
    if (!name) { setMessage("Gider kalemi adı zorunludur."); return; }
    if (units.some((unit) => unit.group === "CARİ" && unit.name.toLocaleUpperCase("tr-TR") === name)) {
      setMessage("Bu cari gider kalemi zaten kayıtlı.");
      return;
    }
    const unit: PaymentUnit = { id: createNumericId(), scope: "Genel", group: "CARİ", name, branch, country: "", region: "", phone: "", status: "AKTİF" };
    setUnits([...units, unit]);
    setExpenseName("");
    setMessage(`${name} gider kalemi eklendi.`);
  };
  const removeExpense = (unit: PaymentUnit) => {
    const usedByPlans = plans.some((plan) => plan.type === "CARİ" && (plan.company === unit.name || plan.planType === unit.name || plan.group === unit.name));
    if (usedByPlans) {
      setMessage(`${unit.name} mevcut ödeme planlarında kullanıldığı için silinemez.`);
      return;
    }
    setUnits(units.filter((item) => item.id !== unit.id));
    setMessage(`${unit.name} gider kalemi silindi.`);
  };
  const saveCompany = (event: React.FormEvent) => {
    event.preventDefault();
    const name = companyName.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR");
    if (!name) { setMessage("Firma adı zorunludur."); return; }
    if (units.some((unit) => unit.group === "CARİ_FİRMA" && unit.name.toLocaleUpperCase("tr-TR") === name)) {
      setMessage("Bu firma zaten kayıtlı.");
      return;
    }
    setUnits([...units, { id: createNumericId(), scope: "Genel", group: "CARİ_FİRMA", name, branch, country: "TÜRKİYE", region: "", phone: "", status: "AKTİF" }]);
    setCompanyName("");
    setMessage(`${name} firması eklendi.`);
  };
  const removeCompany = (unit: PaymentUnit) => {
    const usage = plans.filter((plan) => plan.type === "CARİ" && plan.company === unit.name).length;
    if (usage) { setMessage(`${unit.name} ${usage} planda kullanıldığı için silinemez.`); return; }
    setUnits(units.filter((item) => item.id !== unit.id));
    setMessage(`${unit.name} firması silindi.`);
  };
  const savePartner = (event: React.FormEvent) => {
    event.preventDefault();
    const name = partner.name.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR");
    const country = partner.country.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR");
    if (!name || !country) { setMessage("Partner adı ve ülke zorunludur."); return; }
    const duplicate = units.find((unit) => unit.group === "PARTNER" && unit.id !== partner.id && unit.name.toLocaleUpperCase("tr-TR") === name);
    if (duplicate) { setMessage("Bu partner zaten kayıtlı."); return; }
    const existing = units.find((unit) => unit.group === "PARTNER" && unit.id === partner.id);
    const unit: PaymentUnit = {
      id: existing?.id ?? createNumericId(),
      scope: "Genel",
      group: "PARTNER",
      name,
      branch,
      country,
      region: partner.region.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR"),
      contactName: partner.contactName.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR"),
      phone: partner.phone.trim(),
      accountInfo: partner.accountInfo.trim(),
      status: partner.status,
    };
    setUnits(existing ? units.map((item) => item.id === existing.id ? unit : item) : [...units, unit]);
    if (existing && existing.name !== name) {
      setPlans(plans.map((plan) => plan.type === "PARTNER" && plan.company === existing.name ? { ...plan, company: name } : plan));
    }
    setPartner(emptyPartner());
    setMessage(existing ? "Partner bilgileri güncellendi." : "Partner eklendi.");
  };
  const removePartner = (unit: PaymentUnit) => {
    const usage = plans.filter((plan) => plan.type === "PARTNER" && plan.company === unit.name).length;
    if (usage) { setMessage(`${unit.name} ${usage} planda kullanıldığı için silinemez.`); return; }
    setUnits(units.filter((item) => item.id !== unit.id));
    if (partner.id === unit.id) setPartner(emptyPartner());
    setMessage(`${unit.name} partner listesinden çıkarıldı.`);
  };
  const donationGroups = (unit: PaymentUnit) => {
    try {
      const value = JSON.parse(unit.accountInfo ?? "[]");
      return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
    } catch { return []; }
  };
  const saveDonationType = (event: React.FormEvent) => {
    event.preventDefault();
    const name = donationType.name.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR");
    const groups = Array.from(new Set(donationType.groups.split(/[,\n]/).map((item) => item.trim().replace(/\s+/g, " ").toLocaleUpperCase("tr-TR")).filter(Boolean)));
    if (!name || !groups.length) { setMessage("Bağış türü ve en az bir grup zorunludur."); return; }
    const duplicate = units.find((unit) => unit.group === "BAĞIŞ_TÜRÜ" && unit.id !== donationType.id && unit.name.toLocaleUpperCase("tr-TR") === name);
    if (duplicate) { setMessage("Bu bağış türü zaten kayıtlı."); return; }
    const existing = units.find((unit) => unit.group === "BAĞIŞ_TÜRÜ" && unit.id === donationType.id);
    const unit: PaymentUnit = { id: existing?.id ?? createNumericId(), scope: "Genel", group: "BAĞIŞ_TÜRÜ", name, branch, country: "", region: "", phone: "", accountInfo: JSON.stringify(groups), status: donationType.status };
    setUnits(existing ? units.map((item) => item.id === existing.id ? unit : item) : [...units, unit]);
    setDonationType(emptyDonationType());
    setMessage(existing ? "Bağış türü ve grupları güncellendi. Eski plan kayıtları değiştirilmedi." : "Bağış türü ve grupları eklendi.");
  };
  const removeDonationType = (unit: PaymentUnit) => {
    const usage = plans.filter((plan) => plan.type === "PARTNER" && plan.planType === unit.name).length;
    setUnits(units.filter((item) => item.id !== unit.id));
    if (donationType.id === unit.id) setDonationType(emptyDonationType());
    setMessage(`${unit.name} bağış türü seçim listesinden silindi.${usage ? ` ${usage} eski plan kaydı korundu.` : ""}`);
  };
  return <section className="user-settings">
    {view === "settings-users" ? <>
    <div className="section-heading"><span>AYARLAR</span><h2>Giriş yapan kullanıcılar</h2><p>Kullanıcı adı ve şifreyle sisteme girecek kişileri tanımlayın.</p></div>
    <form className="user-form" onSubmit={save}>
      <Field l="AD SOYAD"><input value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} required /></Field>
      <Field l="KULLANICI ADI"><input value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} required autoComplete="off" /></Field>
      <Field l={form.id ? "YENİ ŞİFRE (İSTEĞE BAĞLI)" : "ŞİFRE"}><input type="password" minLength={8} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required={!form.id} autoComplete="new-password" /></Field>
      <Field l="YETKİ"><Select v={form.role} set={(role) => setForm({ ...form, role: role as "admin" | "user" })} o={["user", "admin"]} /></Field>
      <Field l="DURUM"><Select v={form.active ? "AKTİF" : "PASİF"} set={(status) => setForm({ ...form, active: status === "AKTİF" })} o={["AKTİF", "PASİF"]} /></Field>
      <button className="add" type="submit"><Plus /> {form.id ? "Kullanıcıyı Güncelle" : "Kullanıcı Ekle"}</button>
      {form.id ? <button className="mini" type="button" onClick={() => setForm(emptyUserForm())}>Vazgeç</button> : null}
    </form>
    {message ? <div className="settings-message" role="status">{message}</div> : null}
    <table className="records settings-table"><thead><tr><th>AD SOYAD</th><th>KULLANICI ADI</th><th>YETKİ</th><th>DURUM</th><th>İŞLEM</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td>{user.displayName}</td><td>{user.username}</td><td>{user.role === "admin" ? "YÖNETİCİ" : "KULLANICI"}</td><td>{user.active ? "AKTİF" : "PASİF"}</td><td><button className="mini" type="button" onClick={() => setForm({ id: user.id, displayName: user.displayName, username: user.username, password: "", role: user.role, active: user.active })}>Düzenle</button> <button className="mini red" type="button" onClick={() => void remove(user.id)}>Sil</button></td></tr>)}</tbody></table>
    </> : null}
    {view === "settings-partners" ? <>
    <div className="section-heading"><span>PLANLAMA AYARLARI</span><h2>Partner yönetimi</h2><p>Giden ülke, partner, yetkili, telefon ve hesap bilgilerini yönetin. Mevcut planlarda kullanılan partnerler silinemez.</p></div>
    <form className="user-form personnel-form" onSubmit={savePartner}>
      <Field l="PARTNER ADI"><input value={partner.name} onChange={(event) => setPartner({ ...partner, name: event.target.value })} required /></Field>
      <Field l="GİDEN ÜLKE"><input value={partner.country} onChange={(event) => setPartner({ ...partner, country: event.target.value })} required /></Field>
      <Field l="BÖLGE"><input value={partner.region} onChange={(event) => setPartner({ ...partner, region: event.target.value })} /></Field>
      <Field l="YETKİLİ ADI SOYADI"><input value={partner.contactName} onChange={(event) => setPartner({ ...partner, contactName: event.target.value })} /></Field>
      <Field l="TELEFON"><input value={partner.phone} onChange={(event) => setPartner({ ...partner, phone: event.target.value })} /></Field>
      <Field l="DURUM"><Select v={partner.status} set={(status) => setPartner({ ...partner, status: status as PaymentUnit["status"] })} o={["AKTİF", "PASİF"]} /></Field>
      <Field l="HESAP BİLGİLERİ"><textarea value={partner.accountInfo} onChange={(event) => setPartner({ ...partner, accountInfo: event.target.value })} rows={5} /></Field>
      <button className="add" type="submit"><Plus /> {partner.id ? "Partneri Güncelle" : "Partner Ekle"}</button>
      {partner.id ? <button className="mini" type="button" onClick={() => setPartner(emptyPartner())}>Vazgeç</button> : null}
    </form>
    {message ? <div className="settings-message" role="status">{message}</div> : null}
    <table className="records settings-table"><thead><tr><th>ÜLKE</th><th>PARTNER</th><th>YETKİLİ</th><th>TELEFON</th><th>DURUM</th><th>KULLANIM</th><th>İŞLEM</th></tr></thead><tbody>{units.filter((unit) => unit.group === "PARTNER").sort((a, b) => a.country.localeCompare(b.country, "tr-TR") || a.name.localeCompare(b.name, "tr-TR")).map((unit) => { const usage = plans.filter((plan) => plan.type === "PARTNER" && plan.company === unit.name).length; return <tr key={unit.id}><td>{unit.country}</td><td>{unit.name}</td><td>{unit.contactName || "—"}</td><td>{unit.phone || "—"}</td><td>{unit.status}</td><td>{usage ? `${usage} planda kullanılıyor` : "Kullanılmıyor"}</td><td><button className="mini" type="button" onClick={() => setPartner({ id: unit.id, name: unit.name, country: unit.country, region: unit.region, contactName: unit.contactName ?? "", phone: unit.phone, accountInfo: unit.accountInfo ?? "", status: unit.status })}>Düzenle</button> <button className="mini red" type="button" disabled={usage > 0} title={usage ? "Kullanılan partner silinemez" : "Partneri sil"} onClick={() => removePartner(unit)}>Sil</button></td></tr>; })}</tbody></table>
    </> : null}
    {view === "settings-donations" ? <>
    <div className="section-heading"><span>PLANLAMA AYARLARI</span><h2>Bağış türleri ve grupları</h2><p>Planlanan türleri ve her türe bağlı grup seçeneklerini yönetin. Virgül veya yeni satırla birden fazla grup girebilirsiniz.</p></div>
    <form className="user-form personnel-form" onSubmit={saveDonationType}>
      <Field l="PLANLANAN TÜR"><input value={donationType.name} onChange={(event) => setDonationType({ ...donationType, name: event.target.value })} placeholder="Örn. Gazze Yardımları" required /></Field>
      <Field l="DURUM"><Select v={donationType.status} set={(status) => setDonationType({ ...donationType, status: status as PaymentUnit["status"] })} o={["AKTİF", "PASİF"]} /></Field>
      <Field l="BU TÜRE AİT GRUPLAR"><textarea value={donationType.groups} onChange={(event) => setDonationType({ ...donationType, groups: event.target.value })} placeholder="Gıda Kolisi, Su Tankeri, Ekmek Dağıtımı" rows={5} required /></Field>
      <button className="add" type="submit"><Plus /> {donationType.id ? "Türü ve Grupları Güncelle" : "Bağış Türü Ekle"}</button>
      {donationType.id ? <button className="mini" type="button" onClick={() => setDonationType(emptyDonationType())}>Vazgeç</button> : null}
    </form>
    {message ? <div className="settings-message" role="status">{message}</div> : null}
    <table className="records settings-table"><thead><tr><th>PLANLANAN TÜR</th><th>BAĞLI GRUPLAR</th><th>DURUM</th><th>KULLANIM</th><th>İŞLEM</th></tr></thead><tbody>{units.filter((unit) => unit.group === "BAĞIŞ_TÜRÜ").sort((a, b) => a.name.localeCompare(b.name, "tr-TR")).map((unit) => { const groups = donationGroups(unit); const usage = plans.filter((plan) => plan.type === "PARTNER" && plan.planType === unit.name).length; return <tr key={unit.id}><td>{unit.name}</td><td>{groups.join(", ")}</td><td>{unit.status}</td><td>{usage ? `${usage} eski/mevcut planda kullanılıyor` : "Kullanılmıyor"}</td><td><button className="mini" type="button" onClick={() => setDonationType({ id: unit.id, name: unit.name, groups: groups.join(", "), status: unit.status })}>Düzenle</button> <button className="mini red" type="button" title={usage ? "Tür seçim listesinden silinir; eski planlar korunur" : "Bağış türünü sil"} onClick={() => removeDonationType(unit)}>Sil</button></td></tr>; })}</tbody></table>
    </> : null}
    {view === "settings-expenses" ? <>
    <div className="section-heading"><span>PLANLAMA AYARLARI</span><h2>Cari firmalar ve gider kalemleri</h2><p>Ödeme yapılacak firmaları ve bu firmalara bağlanacak gider türlerini ayrı ayrı yönetin.</p></div>
    <form className="user-form" onSubmit={saveCompany}>
      <Field l="YENİ FİRMA"><input value={companyName} onChange={(event) => setCompanyName(event.target.value)} placeholder="Örn. Hayat Plaza veya Meyeka Ajans" required /></Field>
      <button className="add" type="submit"><Plus /> Firma Ekle</button>
    </form>
    <table className="records settings-table"><thead><tr><th>FİRMA ADI</th><th>DURUM</th><th>KULLANIM</th><th>İŞLEM</th></tr></thead><tbody>{units.filter((unit) => unit.group === "CARİ_FİRMA").sort((a, b) => a.name.localeCompare(b.name, "tr-TR")).map((unit) => { const usage = plans.filter((plan) => plan.type === "CARİ" && plan.company === unit.name).length; return <tr key={unit.id}><td>{unit.name}</td><td>{unit.status}</td><td>{usage ? `${usage} planda kullanılıyor` : "Kullanılmıyor"}</td><td><button className="mini red" type="button" disabled={usage > 0} title={usage ? "Kullanılan firma silinemez" : "Firmayı sil"} onClick={() => removeCompany(unit)}>Sil</button></td></tr>; })}</tbody></table>
    <h3>Cari gider kalemleri</h3>
    <form className="user-form" onSubmit={saveExpense}>
      <Field l="YENİ GİDER KALEMİ"><input value={expenseName} onChange={(event) => setExpenseName(event.target.value)} placeholder="Örn. Yazılım aboneliği" required /></Field>
      <button className="add" type="submit"><Plus /> Gider Kalemi Ekle</button>
    </form>
    {message ? <div className="settings-message" role="status">{message}</div> : null}
    <table className="records settings-table"><thead><tr><th>GİDER KALEMİ</th><th>DURUM</th><th>KULLANIM</th><th>İŞLEM</th></tr></thead><tbody>{units.filter((unit) => unit.group === "CARİ").sort((a, b) => a.name.localeCompare(b.name, "tr-TR")).map((unit) => { const usage = plans.filter((plan) => plan.type === "CARİ" && (plan.planType === unit.name || plan.group === unit.name)).length; return <tr key={unit.id}><td>{unit.name}</td><td>{unit.status}</td><td>{usage ? `${usage} planda kullanılıyor` : "Kullanılmıyor"}</td><td><button className="mini red" type="button" disabled={usage > 0} title={usage ? "Kullanılan gider kalemi silinemez" : "Gider kalemini sil"} onClick={() => removeExpense(unit)}>Sil</button></td></tr>; })}</tbody></table>
    </> : null}
    {view === "settings-personnel" ? <>
    <div className="section-heading"><span>PERSONEL AYARLARI</span><h2>Personel ve aylık maaş planı</h2><p>Personeli tanımlayın; seçilen ayın maaş planı otomatik oluşsun. Aynı ay yeniden kaydedilirse maaş zammı mevcut plana uygulanır.</p></div>
    <form className="user-form personnel-form" onSubmit={savePersonnel}>
      <Field l="PERSONEL ADI"><input value={personnel.name} onChange={(event) => setPersonnel({ ...personnel, name: event.target.value })} required /></Field>
      <Field l="UNVAN"><input value={personnel.title} onChange={(event) => setPersonnel({ ...personnel, title: event.target.value })} /></Field>
      <Field l="T.C. KİMLİK NO"><input inputMode="numeric" maxLength={11} value={personnel.tcNumber} onChange={(event) => setPersonnel({ ...personnel, tcNumber: event.target.value.replace(/\D/g, "") })} /></Field>
      <Field l="SGK SİCİL NO"><input value={personnel.sgkNumber} onChange={(event) => setPersonnel({ ...personnel, sgkNumber: event.target.value })} /></Field>
      <Field l="IBAN"><input value={personnel.iban} onChange={(event) => setPersonnel({ ...personnel, iban: event.target.value })} /></Field>
      <Field l="İŞE GİRİŞ TARİHİ"><TurkishDateInput value={personnel.hireDate} setValue={(hireDate) => setPersonnel({ ...personnel, hireDate })} /></Field>
      <Field l="PRİM GÜNÜ"><input type="number" min="0" max="31" value={personnel.workDays} onChange={(event) => setPersonnel({ ...personnel, workDays: event.target.value })} /></Field>
      <Field l="AYLIK MAAŞ (TL)"><input type="number" min="0.01" step="0.01" value={personnel.monthlySalary} onChange={(event) => setPersonnel({ ...personnel, monthlySalary: event.target.value })} required /></Field>
      <Field l="İŞÇİ SGK %"><input type="number" min="0" step="0.001" value={personnel.sgkEmployeeRate} onChange={(event) => setPersonnel({ ...personnel, sgkEmployeeRate: event.target.value })} /></Field>
      <Field l="İŞÇİ İŞSİZLİK %"><input type="number" min="0" step="0.001" value={personnel.unemploymentEmployeeRate} onChange={(event) => setPersonnel({ ...personnel, unemploymentEmployeeRate: event.target.value })} /></Field>
      <Field l="GELİR VERGİSİ %"><input type="number" min="0" step="0.001" value={personnel.incomeTaxRate} onChange={(event) => setPersonnel({ ...personnel, incomeTaxRate: event.target.value })} /></Field>
      <Field l="DAMGA VERGİSİ %"><input type="number" min="0" step="0.001" value={personnel.stampTaxRate} onChange={(event) => setPersonnel({ ...personnel, stampTaxRate: event.target.value })} /></Field>
      <Field l="İŞVEREN SGK %"><input type="number" min="0" step="0.001" value={personnel.sgkEmployerRate} onChange={(event) => setPersonnel({ ...personnel, sgkEmployerRate: event.target.value })} /></Field>
      <Field l="İŞVEREN İŞSİZLİK %"><input type="number" min="0" step="0.001" value={personnel.unemploymentEmployerRate} onChange={(event) => setPersonnel({ ...personnel, unemploymentEmployerRate: event.target.value })} /></Field>
      <Field l="YIL"><input type="number" min="2020" max="2100" value={personnel.year} onChange={(event) => setPersonnel({ ...personnel, year: event.target.value })} required /></Field>
      <Field l="AY"><Select v={personnel.month} set={(month) => setPersonnel({ ...personnel, month })} o={months} /></Field>
      <Field l="SON ÖDEME TARİHİ"><TurkishDateInput value={personnel.due} setValue={(due) => setPersonnel({ ...personnel, due })} /></Field>
      <button className="add" type="submit"><Plus /> Personel ve Maaş Planını Kaydet</button>
    </form>
    {message ? <div className="settings-message" role="status">{message}</div> : null}
    <table className="records settings-table"><thead><tr><th>PERSONEL</th><th>UNVAN</th><th>SGK SİCİL</th><th>AYLIK MAAŞ</th><th>PRİM GÜNÜ</th><th>DURUM</th><th>İŞLEM</th></tr></thead><tbody>{units.filter((unit) => unit.group === "PERSONEL").map((unit) => <tr key={unit.id}><td>{unit.name}</td><td>{unit.title || "—"}</td><td>{unit.sgkNumber || "—"}</td><td>{fmt(unit.monthlySalary ?? 0)}</td><td>{unit.workDays ?? 30}</td><td>{unit.status}</td><td><button className="mini" type="button" onClick={() => setPersonnel({ id: unit.id, name: unit.name, title: unit.title ?? "", tcNumber: unit.tcNumber ?? "", sgkNumber: unit.sgkNumber ?? "", iban: unit.iban ?? "", hireDate: unit.hireDate ?? "", workDays: String(unit.workDays ?? 30), monthlySalary: String(unit.monthlySalary ?? ""), sgkEmployeeRate: String(unit.sgkEmployeeRate ?? 14), unemploymentEmployeeRate: String(unit.unemploymentEmployeeRate ?? 1), incomeTaxRate: String(unit.incomeTaxRate ?? 15), stampTaxRate: String(unit.stampTaxRate ?? 0.759), sgkEmployerRate: String(unit.sgkEmployerRate ?? 15.5), unemploymentEmployerRate: String(unit.unemploymentEmployerRate ?? 2), year: String(new Date().getFullYear()), month: months[new Date().getMonth()], due: today })}>Düzenle / Aylık Plan</button></td></tr>)}</tbody></table>
    </> : null}
    {view === "settings-payroll" ? <div>
      <Payroll plans={plans} rows={rows} units={units} />
    </div> : null}
  </section>;
}

function Payroll({ plans, rows, units }: { plans: Plan[]; rows: Row[]; units: PaymentUnit[] }) {
  const personnel = units.filter((unit) => unit.group === "PERSONEL");
  const years = Array.from(new Set([...plans.filter((plan) => plan.type === "PERSONEL").map((plan) => plan.year), String(new Date().getFullYear())])).sort();
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [month, setMonth] = useState(months[new Date().getMonth()]);
  const [name, setName] = useState("");
  const selectedPlans = plans.filter((plan) => plan.type === "PERSONEL" && plan.year === year && plan.month === month && (!name || plan.company === name));
  const selectedPeople = personnel.filter((person) => !name || person.name === name);
  return <section className="payroll-page">
    <div className="section-heading"><span>PERSONEL</span><h2>Maaş Bordrosu</h2><p>Ay ve personel seçerek maaş, yemek, prim ve diğer tahakkukları tek bordroda görüntüleyip yazdırın.</p></div>
    <div className="report-card payroll-filters">
      <Field l="YIL"><Select v={year} set={setYear} o={years} /></Field>
      <Field l="AY"><Select v={month} set={setMonth} o={months} /></Field>
      <Field l="PERSONEL"><Select v={name} set={setName} o={["", ...personnel.map((person) => person.name)]} /></Field>
      <button className="add" type="button" onClick={() => window.print()}><Printer /> Bordroyu Yazdır</button>
    </div>
    {selectedPeople.map((person) => {
      const personPlans = selectedPlans.filter((plan) => plan.company === person.name);
      const earningTypes = new Set(["MAAŞ", "YEMEK", "YOL", "PRİM / İKRAMİYE", "TEŞVİK", "HUZUR HAKKI", "TAZMİNAT"]);
      const earningPlans = personPlans.filter((plan) => earningTypes.has(plan.planType ?? plan.group));
      const gross = earningPlans.reduce((sum, plan) => sum + plan.amount, 0);
      const advance = personPlans.filter((plan) => (plan.planType ?? plan.group) === "AVANS").reduce((sum, plan) => sum + plan.amount, 0);
      const paid = personPlans.reduce((sum, plan) => sum + plan.paid, 0);
      const sgkEmployeeRate = person.sgkEmployeeRate ?? 14;
      const unemploymentEmployeeRate = person.unemploymentEmployeeRate ?? 1;
      const incomeTaxRate = person.incomeTaxRate ?? 15;
      const stampTaxRate = person.stampTaxRate ?? 0.759;
      const sgkEmployerRate = person.sgkEmployerRate ?? 15.5;
      const unemploymentEmployerRate = person.unemploymentEmployerRate ?? 2;
      const sgkEmployee = gross * sgkEmployeeRate / 100;
      const unemploymentEmployee = gross * unemploymentEmployeeRate / 100;
      const incomeTaxBase = Math.max(0, gross - sgkEmployee - unemploymentEmployee);
      const incomeTax = incomeTaxBase * incomeTaxRate / 100;
      const stampTax = gross * stampTaxRate / 100;
      const totalDeductions = sgkEmployee + unemploymentEmployee + incomeTax + stampTax + advance;
      const netPay = Math.max(0, gross - totalDeductions);
      const sgkEmployer = gross * sgkEmployerRate / 100;
      const unemploymentEmployer = gross * unemploymentEmployerRate / 100;
      const employerCost = gross + sgkEmployer + unemploymentEmployer;
      const paymentDates = rows.filter((row) => personPlans.some((plan) => plan.id === row.planId)).map((row) => row.date).sort();
      return <article className="payroll-slip" key={person.id}>
        <header><div><strong>YEDİRENK DERNEĞİ (GENEL MERKEZ)</strong><span>{year} {month} ÜCRET BORDROSU</span><small>İşyeri / Şube: GENEL MERKEZ</small></div><div><b>{person.name}</b><span>{person.title || "PERSONEL"}</span><small>Bordro No: {year}-{String(months.indexOf(month) + 1).padStart(2, "0")}-{person.id}</small></div></header>
        <div className="payroll-identity">
          <div><span>T.C. Kimlik No</span><b>{person.tcNumber || "—"}</b></div><div><span>SGK Sicil No</span><b>{person.sgkNumber || "—"}</b></div><div><span>İşe Giriş Tarihi</span><b>{formatDate(person.hireDate) || "—"}</b></div><div><span>Prim / Çalışma Günü</span><b>{person.workDays ?? 30}</b></div><div><span>IBAN</span><b>{person.iban || "—"}</b></div><div><span>Para Birimi</span><b>TRY / TL</b></div>
        </div>
        <div className="payroll-columns">
          <section><h3>KAZANÇLAR</h3><table className="records"><thead><tr><th>KAZANÇ TÜRÜ</th><th>TUTAR</th></tr></thead><tbody>{earningPlans.map((plan) => <tr key={plan.id}><td>{plan.planType ?? plan.group}</td><td>{fmt(plan.amount)}</td></tr>)}{!earningPlans.length && <tr><td colSpan={2} className="none">Kazanç bulunamadı.</td></tr>}</tbody><tfoot><tr><td>BRÜT KAZANÇ</td><td>{fmt(gross)}</td></tr></tfoot></table></section>
          <section><h3>YASAL VE DİĞER KESİNTİLER</h3><table className="records"><thead><tr><th>KESİNTİ</th><th>ORAN</th><th>TUTAR</th></tr></thead><tbody><tr><td>SGK İşçi Payı</td><td>%{sgkEmployeeRate}</td><td>{fmt(sgkEmployee)}</td></tr><tr><td>İşsizlik İşçi Payı</td><td>%{unemploymentEmployeeRate}</td><td>{fmt(unemploymentEmployee)}</td></tr><tr><td>Gelir Vergisi</td><td>%{incomeTaxRate}</td><td>{fmt(incomeTax)}</td></tr><tr><td>Damga Vergisi</td><td>%{stampTaxRate}</td><td>{fmt(stampTax)}</td></tr><tr><td>Avans / Diğer</td><td>—</td><td>{fmt(advance)}</td></tr></tbody><tfoot><tr><td colSpan={2}>TOPLAM KESİNTİ</td><td>{fmt(totalDeductions)}</td></tr></tfoot></table></section>
        </div>
        <div className="payroll-summary"><div><span>SGK MATRAHI</span><b>{fmt(gross)}</b></div><div><span>GELİR VERGİSİ MATRAHI</span><b>{fmt(incomeTaxBase)}</b></div><div className="net"><span>NET ÖDENECEK</span><b>{fmt(netPay)}</b></div><div><span>PLANLARDAN ÖDENEN</span><b>{fmt(paid)}</b></div><div><span>ÖDEME TARİHİ</span><b>{paymentDates.length ? formatDate(paymentDates.at(-1)) : "—"}</b></div></div>
        <div className="payroll-employer"><h3>İŞVEREN MALİYETİ</h3><span>Brüt ücret <b>{fmt(gross)}</b></span><span>SGK işveren payı (%{sgkEmployerRate}) <b>{fmt(sgkEmployer)}</b></span><span>İşsizlik işveren payı (%{unemploymentEmployerRate}) <b>{fmt(unemploymentEmployer)}</b></span><span>Toplam işveren maliyeti <b>{fmt(employerCost)}</b></span></div>
        <p className="payroll-note">Vergi ve prim oranları personel kartındaki bordro ayarlarından hesaplanır. İstisna, teşvik ve kümülatif vergi matrahı uygulanacaksa oranlar bordro kesinleştirilmeden önce muhasebe tarafından kontrol edilmelidir.</p>
        <footer><span>Hazırlayan / Muhasebe<br /><b>Ad Soyad – İmza</b></span><span>Personel<br /><b>{person.name} – İmza</b></span><span>İşveren / Yetkili<br /><b>Ad Soyad – İmza</b></span></footer>
      </article>;
    })}
    {!selectedPeople.length && <div className="report-card none">Ayarlardan personel tanımlayın.</div>}
  </section>;
}
function Modal({
  title,
  close,
  children,
  className = "",
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className="overlay">
      <div className={`modal ${className}`}>
        <div className="modal-title">
          <h2>{title}</h2>
          <button onClick={close}>
            <X />
          </button>
        </div>
        {children}
        <button className="modal-close" onClick={close}>
          Kapat
        </button>
      </div>
    </div>
  );
}
function Field({ l, children }: { l: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <b>{l}:</b>
      {children}
    </label>
  );
}
function Select({
  v,
  set,
  o,
  disabled = false,
}: {
  v: string;
  set: (v: string) => void;
  o: string[];
  disabled?: boolean;
}) {
  return (
    <div className="select">
      <select value={disabled ? o[0] : v} onChange={(e) => set(e.target.value)} disabled={disabled}>
        {o.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <ChevronDown />
    </div>
  );
}
