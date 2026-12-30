import type { Tx } from "./index";

const aliases = {
  id: ["id", "txid", "txnid", "transactionid", "referenceid", "refno", "utr"],
  from: ["from", "fromaccount", "sender", "senderid", "senderaccount", "source", "sourceaccount", "payer", "debitaccount", "nameorig"],
  to: ["to", "toaccount", "receiver", "receiverid", "receiveraccount", "recipient", "destination", "destinationaccount", "target", "payee", "creditaccount", "beneficiary", "beneficiaryaccount", "namedest"],
  amount: ["amount", "amt", "value", "amountinr", "transactionamount"],
  minute: ["minute", "minutes"],
  stamp: ["timestamp", "datetime", "transactiondatetime"],
  date: ["date", "txndate", "transactiondate"],
  time: ["time", "txntime", "transactiontime"],
  step: ["step"],
  device: ["device", "deviceid", "phone", "imei"],
};

type Field = keyof typeof aliases;
type When = { value: number; dated: boolean };

function cells(text: string, separator: string) {
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    const row = rows[rows.length - 1]!;
    const last = row.length - 1;
    if (c === '"' && quoted && text[i + 1] === '"') {
      row[last] += c;
      i++;
    } else if (c === '"' && (quoted || !row[last]!.trim())) quoted = !quoted;
    else if (!quoted && c === separator) row.push("");
    else if (!quoted && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rows.push([""]);
    } else row[last] += c;
  }
  return rows.map((row, i) => ({ line: i + 1, row: row.map((c) => c.trim()) })).filter((r) => r.row.some(Boolean));
}

function when(raw: string): When | null {
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    if (n < 1e9) return { value: Math.floor(n), dated: false };
    return { value: Math.floor(n / (n >= 1e12 ? 60000 : 60)) + 330, dated: true };
  }
  const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(.*)$/);
  const local = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(.*)$/);
  const [year, month, day, rest] = iso
    ? [+iso[1]!, +iso[2]!, +iso[3]!, iso[4]!]
    : local
      ? [+local[3]! + (local[3]!.length === 2 ? 2000 : 0), +local[2]!, +local[1]!, local[4]!]
      : [0, 0, 0, raw];
  const clock = rest.match(/^[T ,]*(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*([ap]m)?\s*(?:Z|[+-]\d{2}:?\d{2})?$/i);
  if (!clock && (!year || rest.trim())) return null;
  const half = clock?.[3]?.toLowerCase();
  const hour = clock ? (half ? (+clock[1]! % 12) + (half === "pm" ? 12 : 0) : +clock[1]!) : 0;
  const minute = clock ? +clock[2]! : 0;
  if (hour > 23 || minute > 59) return null;
  if (!year) return { value: hour * 60 + minute, dated: false };
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return { value: date.getTime() / 60000, dated: true };
}

export function parseCsv(text: string): Tx[] {
  const clean = text.replace(/^\uFEFF/, "");
  const first = clean.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const separator = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0]!;
  const [head, ...rows] = cells(clean, separator);
  if (!head) throw new Error("The file is empty.");
  const names = head.row.map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const column = (field: Field) => names.findIndex((n) => aliases[field].includes(n));
  const at = Object.fromEntries((Object.keys(aliases) as Field[]).map((f) => [f, column(f)])) as Record<Field, number>;

  for (const need of ["from", "to", "amount"] as const)
    if (at[need] < 0) throw new Error(`The file needs a "${need}" column. Found: ${head.row.join(", ")}.`);
  if ([at.minute, at.stamp, at.date, at.time, at.step].every((i) => i < 0))
    throw new Error(`The file needs a "minute" or "timestamp" column. Found: ${head.row.join(", ")}.`);
  if (!rows.length) throw new Error("The file has no payments.");

  const seen = new Set<string>();
  let dated: boolean | undefined;
  const txs = rows.map(({ row, line }, i): Tx => {
    const get = (field: Field) => row[at[field]] ?? "";
    const raw =
      at.minute >= 0 ? get("minute")
      : at.stamp >= 0 ? get("stamp")
      : at.date >= 0 ? `${get("date")} ${get("time")}`.trim()
      : at.time >= 0 ? get("time")
      : get("step");
    const parsed = when(raw);
    const stepped = at.minute < 0 && at.stamp < 0 && at.date < 0 && at.time < 0;
    const id = at.id < 0 ? "T" + String(i + 1).padStart(4, "0") : get("id");
    const from = get("from");
    const to = get("to");
    const amount = Number(get("amount").replace(/₹|rs\.?|inr|,|\s/gi, ""));
    if (!id || !from || !to || !(amount > 0) || !Number.isFinite(amount) || !parsed)
      throw new Error(`Row ${line} has a missing or invalid value.`);
    if (dated !== undefined && dated !== parsed.dated) throw new Error(`Row ${line} uses a different time format.`);
    dated = parsed.dated;
    if (seen.has(id)) throw new Error(`Row ${line} repeats the id ${id}.`);
    seen.add(id);
    return { id, from, to, amount, minute: parsed.value * (stepped ? 60 : 1), device: get("device") || undefined };
  }).sort((a, b) => a.minute - b.minute);

  const start = dated ? Math.floor(txs[0]!.minute / 1440) * 1440 : 0;
  return start ? txs.map((t) => ({ ...t, minute: t.minute - start })) : txs;
}
