"use client";

import { useState, Fragment } from "react";
import type { Row, Plan, PaymentUnit } from "./page";
import { formatDate, TurkishDateInput } from "./date";

export const reportTitles = {
  "report-in": "Kasa Giriş Raporu",
  "report-out": "Kasa Çıkış Raporu",
  "report-firm": "Firma Detay Raporu",
  "report-company": "Ödeme Planı Takip Raporu",
  "report-company-month": "Ödeme Planı (AY) Raporu",
  "report-installments": "Aylık Taksit Raporu",
  "report-salary-month": "Aylık Maaş Raporu",
  "report-donation": "Bağış Raporu",
  "report-donation-month": "Bağış (AY) Raporu",
  "report-staff": "Personel Takip Raporu",
  "report-reconciliation": "KYP & MYS Raporu",
} as const;
export type ReportPage = keyof typeof reportTitles;
const months = ["OCAK", "ŞUBAT", "MART", "NİSAN", "MAYIS", "HAZİRAN", "TEMMUZ", "AĞUSTOS", "EYLÜL", "EKİM", "KASIM", "ARALIK"];
const partnerNames = ["CHASM-E-OMİD", "SENABİL", "GÜZEL ESER", "İNSAN DERNEĞİ", "KEDEV", "HAKİD", "MEWLANA", "DAMAL", "BERR GLOBAL"];
const planningGroupTypes: Record<string, string[]> = {
  PARTNER: [],
  "CARİ": ["KİRA", "AİDAT", "MUHASEBE", "BANKA MASRAFLARI", "VERGİ VE HARÇLAR", "SİGORTA", "SSK", "KARGO VE KURYE", "DİĞER CARİ GİDER", "ELEKTRİK", "SU", "DOĞALGAZ", "İNTERNET", "TELEFON", "MOBİL HAT", "YAKIT", "DİĞER FATURA", "OFİS MALZEMESİ", "TEMİZLİK MALZEMESİ", "GIDA", "DEMİRBAŞ", "TEKNOLOJİ", "MOBİLYA", "BAKIM / ONARIM", "DİĞER ALIŞVERİŞ"],
  PERSONEL: ["MAAŞ", "SGK PRİMİ", "YOL", "YEMEK", "AVANS", "PRİM / İKRAMİYE", "TEŞVİK", "HUZUR HAKKI", "TAZMİNAT", "DİĞER PERSONEL GİDERİ"],
};
const planningGroups = Object.keys(planningGroupTypes);
const code = (value: string) => ({ DOLAR: "USD", EURO: "EUR" })[value] ?? value;
const money = (value: number, currency: string) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: code(currency) }).format(value);
const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b, "tr"));
const blank = { group: "", planType: "", country: "", region: "", company: "", year: "", month: "", invoiceStart: "", invoiceEnd: "", paymentStart: "", paymentEnd: "", currency: "", order: "", status: "", unpaid: false, detailed: false, byCompany: true };
type Filters = typeof blank;
type Item = { id: string; company: string; country: string; region: string; group: string; type: string; project: string; account: string; date: string; paymentDate: string; year: string; month: string; currency: string; order: string; amount: number; paid: number; remaining: number; note: string; paymentStatus?: string };
function Choice({ label, value, options, change }: { label: string; value: string; options: string[]; change: (value: string) => void }) {
  return <label className="report-field"><span>{label}</span><select value={value} onChange={(event) => change(event.target.value)}><option value="">--Seçiniz--</option>{options.map((option) => <option key={option}>{option}</option>)}</select></label>;
}
export default function Reports({ type, rows, plans, units }: { type: ReportPage; rows: Row[]; plans: Plan[]; units: PaymentUnit[] }) {
  const activeExpenseTypes = unique(units.filter((unit) => unit.group === "CARİ" && unit.status === "AKTİF").map((unit) => unit.name));
  const typesForGroup = (group: string) => group === "CARİ" ? activeExpenseTypes : planningGroupTypes[group] ?? [];
  const cash = type === "report-in" || type === "report-out";
  const monthly = type.endsWith("-month") || type === "report-installments";
  const companySummary = type === "report-firm" || type === "report-company" || type === "report-company-month" || type === "report-staff";
  const personnelReport = type === "report-staff" || type === "report-salary-month";
  const entityLabel = personnelReport ? "PERSONEL" : "FİRMA / PARTNER";
  const initialFilters: Filters = {
    ...blank,
    group: type === "report-firm" ? "CARİ" : type.includes("donation") ? "PARTNER" : type === "report-staff" || type === "report-salary-month" ? "PERSONEL" : "",
    planType: type === "report-salary-month" ? "MAAŞ" : "",
    unpaid: type === "report-donation",
  };
  const [draft, setDraft] = useState<Filters>(initialFilters);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const update = (key: keyof Filters, value: string | boolean) => setDraft((current) => ({ ...current, [key]: value, ...(key === "country" ? { region: "", company: "" } : {}), ...(key === "group" ? { planType: "", country: "", region: "", company: "" } : {}) }));
  const unitOf = (name: string, group?: string) => units.find((unit) => unit.name === name && (!group || unit.group === group));
  const items: Item[] = cash ? rows.filter((row) => type === "report-in"
    ? row.kind ? row.kind === "cash-in" : row.movement !== "ÇIKIŞ" && row.movement !== "VİRMAN"
    : row.kind === "cash-out" || row.movement === "ÇIKIŞ").map((row) => {
    const plan = plans.find((plan) => plan.id === row.planId);
    const unit = plan ? unitOf(plan.company, plan.type === "CARİ" ? "CARİ_FİRMA" : plan.type) : undefined;
    return { id: `cash-${row.id}`, company: plan?.company ?? row.debtName ?? row.account, country: unit?.country ?? "", region: unit?.region ?? "", group: plan?.type ?? row.movementType ?? row.movement, type: plan?.planType ?? plan?.company ?? row.payment, project: plan?.group ?? row.movement, account: row.account, date: row.date, paymentDate: row.date, year: row.date.slice(0, 4), month: months[Number(row.date.slice(5, 7)) - 1], currency: code(row.currency), order: plan?.order ?? "", amount: row.amount, paid: row.amount, remaining: 0, note: row.note, paymentStatus: plan ? (plan.amount > 0 && plan.paid >= plan.amount ? "ÖDENDİ" : plan.paid > 0 ? "KISMİ" : "ÖDENMEDİ") : "ÖDENDİ" };
  }) : plans.map((plan) => {
    const unit = unitOf(plan.company, plan.type === "CARİ" ? "CARİ_FİRMA" : plan.type);
    const paymentDate = rows.filter((row) => row.planId === plan.id).map((row) => row.date).sort().at(-1) ?? plan.lastPaidDate ?? "";
    return { id: `plan-${plan.id}`, company: plan.company, country: unit?.country ?? "", region: unit?.region ?? "", group: plan.type, type: plan.planType ?? plan.company, project: plan.group, account: plan.account ?? "", date: plan.entryDate ?? plan.due, paymentDate, year: plan.year, month: plan.month, currency: code(plan.currency), order: plan.order, amount: plan.amount, paid: plan.paid, remaining: Math.max(0, plan.amount - plan.paid), note: plan.description ?? "" };
  }).filter((item) =>
    (type !== "report-staff" || item.group === "PERSONEL") &&
    (type !== "report-salary-month" || item.group === "PERSONEL" && item.type === "MAAŞ") &&
    (type !== "report-firm" || item.group === "CARİ") &&
    (!type.includes("donation") || item.group === "PARTNER") &&
    (type !== "report-installments" || item.group !== "PERSONEL")
  );
  const status = (item: Item) => item.paymentStatus ?? (item.remaining <= 0 && item.amount > 0 ? "ÖDENDİ" : item.paid > 0 ? "KISMİ" : "ÖDENMEDİ");
  const selected = items.filter((item) => {
    for (const key of ["group", "country", "region", "company", "year", "month", "currency", "order"] as const) if (filters[key] && item[key] !== filters[key]) return false;
    if (filters.planType && item.type !== filters.planType) return false;
    if (filters.unpaid && item.remaining <= 0) return false;
    if (filters.status && (filters.status === "ÖDENMEDİ" ? status(item) === "ÖDENDİ" : status(item) !== filters.status)) return false;
    if (filters.invoiceStart && item.date < filters.invoiceStart || filters.invoiceEnd && item.date > filters.invoiceEnd) return false;
    if ((filters.paymentStart || filters.paymentEnd) && !item.paymentDate) return false;
    if (filters.paymentStart && item.paymentDate < filters.paymentStart || filters.paymentEnd && item.paymentDate > filters.paymentEnd) return false;
    return `${item.company} ${item.type} ${item.project} ${item.note}`.toLocaleLowerCase("tr-TR").includes(search.toLocaleLowerCase("tr-TR"));
  });
  const grouped = new Map<string, { key: string; first: Item; items: Item[]; amount: number; paid: number; remaining: number }>();
  selected.forEach((item) => {
    const key = JSON.stringify([filters.detailed || cash ? item.id : "", item.country, filters.byCompany ? item.company : "", companySummary ? "" : item.type, companySummary ? "" : item.project, item.account, item.currency, monthly ? item.year : "", monthly ? item.month : ""]);
    const entry = grouped.get(key) ?? { key, first: { ...item }, items: [], amount: 0, paid: 0, remaining: 0 };
    if (entry.first.type !== item.type) entry.first.type = "Birden fazla tür";
    if (entry.first.project !== item.project) entry.first.project = "Birden fazla grup";
    entry.items.push(item); entry.amount += item.amount; entry.paid += item.paid; entry.remaining += item.remaining; grouped.set(key, entry);
  });
  const result = Array.from(grouped.values());
  const groupedStatus = (row: { first: Item; amount: number; paid: number; remaining: number }) =>
    cash
      ? row.first.paymentStatus ?? "ÖDENDİ"
      : row.amount > 0 && row.remaining <= 0 ? "ÖDENDİ" : row.paid > 0 ? "KISMİ" : "ÖDENMEDİ";
  const apply = () => {
    if (draft.invoiceStart && draft.invoiceEnd && draft.invoiceStart > draft.invoiceEnd || draft.paymentStart && draft.paymentEnd && draft.paymentStart > draft.paymentEnd) { setError("Başlangıç tarihi bitiş tarihinden sonra olamaz."); return; }
    setError(""); setFilters({ ...draft }); setExpanded(null);
  };
  const quick = (key: keyof Filters, value: string | boolean) => {
    const dependentReset = key === "country" ? { company: "", region: "" } : key === "group" ? { planType: "", country: "", company: "", region: "" } : {};
    setDraft((current) => ({ ...current, [key]: value, ...dependentReset }));
    setFilters((current) => ({ ...current, [key]: value, ...dependentReset }));
    setExpanded(null);
  };
  const choices = (key: "group" | "planType" | "country" | "region" | "company" | "year" | "currency" | "order") => {
    if (key === "planType") {
      if (draft.group === "PARTNER") {
        return unique(items.filter((item) => item.group === "PARTNER").map((item) => item.type));
      }
      return draft.group && typesForGroup(draft.group).length
        ? typesForGroup(draft.group)
        : unique(items.map((item) => item.type));
    }
    const available = items.filter((item) => key !== "region" || !draft.country || item.country === draft.country).map((item) => item[key]);
    if (key === "group") {
      if (type === "report-staff" || type === "report-salary-month") return ["PERSONEL"];
      if (type === "report-firm") return ["CARİ"];
      if (type.includes("donation")) return ["PARTNER"];
      if (type === "report-installments") return ["PARTNER", "CARİ"];
      const visibleGroups = type === "report-in"
        ? available.filter((group) => group !== "DOLAR" && group !== "EURO")
        : available;
      return unique([...visibleGroups, ...planningGroups]);
    }
    if (key === "country" && draft.group === "PARTNER") return unique(units.filter((unit) => unit.group === "PARTNER").map((unit) => unit.country));
    if (key === "company" && draft.group === "PARTNER") {
      return unique(units.filter((unit) => unit.group === "PARTNER" && partnerNames.includes(unit.name) && (!draft.country || unit.country === draft.country)).map((unit) => unit.name));
    }
    if (key === "company" && draft.group === "CARİ") return unique(items.filter((item) => item.group === "CARİ").map((item) => item.company));
    if (key === "year") return unique([...available, String(new Date().getFullYear())]);
    return unique(available);
  };
  const exportData = () => [["Planlanan Grup", "Planlanan Tür", "Grup", entityLabel, "Ülke", "Bölge", "Kasa / Hesap", "İşlem / Plan Tarihi", "Ödeme Tarihi", "Yıl", "Ay", "Adet", "Toplam Tutar", "Ödenen", "Kalan", "Durum", "Para Birimi"], ...result.map((row) => [row.first.group, row.first.type, row.first.project, row.first.company, row.first.country, row.first.region, row.first.account, row.first.date, row.first.paymentDate, monthly || filters.detailed || cash ? row.first.year : "", monthly || filters.detailed || cash ? row.first.month : "", row.items.length, row.amount, row.paid, row.remaining, groupedStatus(row), row.first.currency])];
  const download = () => {
    const csv = "\uFEFF" + exportData().map((row) => row.map((cell) => { const value = String(cell); return '"' + (/^[=+@-]/.test(value) ? "'" : "") + value.replaceAll('"', '""') + '"'; }).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const link = document.createElement("a"); link.href = url; link.download = `${type}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section className="reports-page">
    <h2>{reportTitles[type]}</h2>
    {type === "report-reconciliation" && <p className="report-note">Mevcut ödeme planları ve kasa kayıtlarının özeti. Harici KYP verisi bağlı olmadığı için sistemler arası karşılaştırma gösterilmez.</p>}
    {type === "report-installments" && <p className="report-note">Personel ödemeleri hariç planlanan aylık firma, partner ve cari yükümlülükleri yıl ve ay bazında gösterir.</p>}
    {type === "report-salary-month" && <p className="report-note">Personel maaş planlarını çalışan, yıl ve ay bazında; planlanan, ödenen ve kalan tutarlarıyla gösterir.</p>}
    <div className="report-card report-filter-grid">
      <label className="report-field"><span>ŞUBE</span><div className="fixed-value">YEDİRENK DERNEĞİ (GENEL MERKEZ)</div></label>
      <Choice label="PLANLANAN GRUP" value={draft.group} options={choices("group")} change={(v) => update("group", v)} />
      <Choice label="PLANLANAN TÜR" value={draft.planType} options={choices("planType")} change={(v) => update("planType", v)} />
      {(draft.group === "PARTNER" || (!draft.group && choices("country").length > 0)) && <Choice label="ÜLKE" value={draft.country} options={choices("country")} change={(v) => update("country", v)} />}
      {(draft.group === "PARTNER" || (!draft.group && choices("region").length > 0)) && <Choice label="İL / BÖLGE" value={draft.region} options={choices("region")} change={(v) => update("region", v)} />}
      <Choice label={entityLabel} value={draft.company} options={choices("company")} change={(v) => update("company", v)} />
      <Choice label="FAT. ÖDEME YILI" value={draft.year} options={choices("year")} change={(v) => update("year", v)} />
      <Choice label="FAT. ÖDEME AYI" value={draft.month} options={months} change={(v) => update("month", v)} />
      {([ ["invoiceStart", cash ? "İLK İŞLEM TARİHİ" : "İLK PLAN TARİHİ"], ["invoiceEnd", cash ? "SON İŞLEM TARİHİ" : "SON PLAN TARİHİ"], ["paymentStart", "İLK ÖDEME TARİHİ"], ["paymentEnd", "SON ÖDEME TARİHİ"]] as const).map(([key, label]) => <label key={key} className="report-field"><span>{label}</span><TurkishDateInput value={draft[key]} setValue={(value) => update(key, value)} /></label>)}
      <Choice label="PARA BİRİMİ" value={draft.currency} options={["TRY", "USD", "EUR"]} change={(v) => update("currency", v)} />
      <Choice label="SİPARİŞ DURUMU" value={draft.order} options={["BEKLİYOR", "VERİLDİ", "VERİLMEDİ"]} change={(v) => update("order", v)} />
      <label className="report-check"><input type="checkbox" checked={draft.detailed} onChange={(e) => update("detailed", e.target.checked)} /> Detaylı liste getir</label>
      <label className="report-check"><input type="checkbox" checked={draft.unpaid} onChange={(e) => update("unpaid", e.target.checked)} disabled={cash} /> Sadece ödenmeyenler</label>
      <button className="search" onClick={apply}>Sorgula</button>
      {error && <p role="alert">{error}</p>}
    </div>
    <div className="report-card">
      <h3>Hızlı Sorgu</h3>
      <div className="report-quick-grid">
        <Choice label="YIL" value={filters.year} options={choices("year")} change={(v) => quick("year", v)} />
        <Choice label="PLANLANAN GRUP" value={filters.group} options={choices("group")} change={(v) => quick("group", v)} />
        <Choice label="PLANLANAN TÜR" value={filters.planType} options={filters.group === "PARTNER" ? unique(items.filter((item) => item.group === "PARTNER").map((item) => item.type)) : filters.group && typesForGroup(filters.group).length ? typesForGroup(filters.group) : unique(items.map((item) => item.type))} change={(v) => quick("planType", v)} />
        {filters.group === "PARTNER" && <Choice label="ÜLKE" value={filters.country} options={choices("country")} change={(v) => quick("country", v)} />}
        <Choice label="PARA BİRİMİ" value={filters.currency} options={["TRY", "USD", "EUR"]} change={(v) => quick("currency", v)} />
        <Choice label="SİPARİŞ DURUMU" value={filters.order} options={["BEKLİYOR", "VERİLDİ", "VERİLMEDİ"]} change={(v) => quick("order", v)} />
        <Choice label="ÖDEME DURUMU" value={filters.status} options={["ÖDENMEDİ", "ÖDENDİ"]} change={(v) => { quick("status", v); if (v === "ÖDENDİ") quick("unpaid", false); }} />
      </div>
      <h3>{type.includes("donation") ? "Bağış Sipariş Tablosu" : reportTitles[type]}</h3>
      <div className="report-toolbar"><button onClick={async () => { try { await navigator.clipboard.writeText(exportData().map((row) => row.join("\t")).join("\n")); setFeedback("Kopyalandı."); } catch { setFeedback("Panoya erişilemedi; CSV indirebilirsiniz."); } }}>Kopyala</button><button onClick={download}>Excel (CSV)</button><button onClick={() => window.print()}>Yazdır</button><button onClick={() => { setDraft({ ...initialFilters }); setFilters({ ...initialFilters }); setSearch(""); setError(""); }}>Filtreleri Temizle</button><label>Arama <input value={search} onChange={(e) => setSearch(e.target.value)} /></label><span role="status">{feedback}</span></div>
      <div className="report-table-wrap"><table className="report-table"><thead><tr>{["Detay", "Planlanan Grup", "Planlanan Tür", "Grup", entityLabel, "Ülke / Bölge", "Kasa / Hesap", "İşlem / Plan Tarihi", "Ödeme Tarihi", ...(monthly || filters.detailed || cash ? ["Yıl / Ay"] : []), "Adet", cash ? "Toplam Tutar" : "Toplam Borç", "Toplam Ödenen", "Kalan Borç", "Durum", "Para Birimi"].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead><tbody>
        {result.map((row) => <Fragment key={row.key}><tr><td><button onClick={() => setExpanded(expanded === row.key ? null : row.key)} aria-expanded={expanded === row.key}>Detay Göster</button></td><td>{row.first.group || "—"}</td><td>{row.first.type || "—"}</td><td>{row.first.project || "—"}</td><td>{row.first.company || "—"}</td><td>{[row.first.country, row.first.region].filter(Boolean).join(" / ") || "—"}</td><td>{row.first.account || "—"}</td><td>{formatDate(row.first.date) || "—"}</td><td>{formatDate(row.first.paymentDate) || "—"}</td>{(monthly || filters.detailed || cash) && <td>{row.first.year} / {row.first.month}</td>}<td>{row.items.length}</td><td>{money(row.amount, row.first.currency)}</td><td>{money(row.paid, row.first.currency)}</td><td>{money(row.remaining, row.first.currency)}</td><td>{groupedStatus(row)}</td><td>{row.first.currency}</td></tr>{expanded === row.key && <tr><td colSpan={monthly || filters.detailed || cash ? 16 : 15}><div className="report-details">{row.items.map((item) => <p key={item.id}><strong>{item.type}</strong> · Grup: {item.project} · Firma: {item.company} · Ülke: {item.country || "—"} · Kasa: {item.account || "—"} · Tarih: {formatDate(item.date)} · Ödeme: {formatDate(item.paymentDate) || "—"} · {money(item.amount, item.currency)} · Ödenen: {money(item.paid, item.currency)} · Kalan: {money(item.remaining, item.currency)} · {status(item)} {item.note && `· ${item.note}`}</p>)}</div></td></tr>}</Fragment>)}
        {!result.length && <tr><td colSpan={monthly || filters.detailed || cash ? 16 : 15} className="none">Seçilen filtrelere uygun kayıt bulunamadı.</td></tr>}
      </tbody>{result.length ? <tfoot>{Array.from(new Set(result.map((row) => row.first.currency))).map((currency) => { const currencyRows = result.filter((row) => row.first.currency === currency); return <tr className="table-total" key={currency}><td colSpan={monthly || filters.detailed || cash ? 10 : 9}>TOPLAM</td><td>{currencyRows.reduce((sum, row) => sum + row.items.length, 0)}</td><td>{money(currencyRows.reduce((sum, row) => sum + row.amount, 0), currency)}</td><td>{money(currencyRows.reduce((sum, row) => sum + row.paid, 0), currency)}</td><td>{money(currencyRows.reduce((sum, row) => sum + row.remaining, 0), currency)}</td><td>—</td><td>{currency}</td></tr>; })}</tfoot> : null}</table></div>
      <p className="report-count">{selected.length} kayıt, {result.length} rapor satırı. Farklı para birimleri ayrı hesaplanır.</p>
    </div>
  </section>;
}
