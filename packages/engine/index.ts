export { parseCsv } from "./csv";

export type Tx = { id: string; from: string; to: string; amount: number; minute: number; device?: string };
export type Signal = { kind: "pass" | "split" | "collect" | "loop" | "device"; points: number; reason: string; txs: string[] };
export type Account = { id: string; score: number; band: string; signals: Signal[]; ring?: number };

export const inr = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const sum = (t: Tx[]) => t.reduce((s, x) => s + x.amount, 0);
export const band = (s: number) => (s >= 80 ? "High" : s >= 60 ? "Elevated" : s >= 30 ? "Review" : "Low");

export function makeData(): { txs: Tx[]; mules: string[] } {
  const txs: Tx[] = [];
  const mules: string[] = [];
  const pay = (from: string, to: string, amount: number, minute: number, device = "ph-" + from) =>
    txs.push({ id: "T" + String(txs.length + 1).padStart(4, "0"), from, to, amount, minute, device });

  pay("VICTIM-1", "A-101", 400000, 600);
  mules.push("A-101", "X-900");
  for (let i = 1; i <= 8; i++) {
    const m = "B-20" + i;
    mules.push(m);
    pay("A-101", m, 49000, 601 + (i % 4));
    pay(m, "X-900", 47500, 606 + (i % 4), i <= 4 ? "ph-shared-7" : undefined);
  }
  pay("X-900", "ATM-EXIT", 330000, 614);

  pay("VICTIM-2", "L-1", 90000, 700);
  pay("L-1", "L-2", 86000, 704);
  pay("L-2", "L-3", 82000, 708);
  pay("L-3", "L-1", 78000, 713);
  mules.push("L-1", "L-2", "L-3");

  pay("VICTIM-3", "SLOW-1", 60000, 300);
  pay("SLOW-1", "SLOW-EXIT", 58000, 520);
  mules.push("SLOW-1");

  for (let i = 0; i < 40; i++) pay("CUST-" + (i % 17), "KIRANA-STORE", 80 + ((i * 137) % 900), 480 + i * 14);
  pay("KIRANA-STORE", "WHOLESALER", 14000, 1150);
  pay("COMPANY", "PAYROLL", 600000, 300);
  for (let i = 1; i <= 12; i++) pay("PAYROLL", "STAFF-" + i, 45000, 545);
  for (let i = 1; i <= 9; i++) pay("FRIEND-" + i, "TRIP-FUND", 3000, 800 + i);
  for (let i = 1; i <= 9; i++) pay("GUEST-" + i, "ORGANISER", 2000, 900 + i);
  pay("ORGANISER", "CATERER", 17500, 915);

  return { txs: txs.sort((a, b) => a.minute - b.minute), mules };
}

export function analyse(txs: Tx[]): Account[] {
  const ids = [...new Set(txs.flatMap((t) => [t.from, t.to]))];
  const inbox = new Map(ids.map((i) => [i, [] as Tx[]]));
  const outbox = new Map(ids.map((i) => [i, [] as Tx[]]));
  const devices = new Map<string, Set<string>>();
  for (const t of txs) {
    inbox.get(t.to)!.push(t);
    outbox.get(t.from)!.push(t);
    if (t.device) devices.set(t.device, (devices.get(t.device) ?? new Set()).add(t.from));
  }

  const phones = new Map<string, string>();
  for (const [name, users] of devices)
    if (users.size >= 3) for (const user of users) if (!phones.has(user)) phones.set(user, name);

  const loopFrom = (start: string, at: string, after: number, path: Tx[]): Tx[] | null => {
    for (const t of outbox.get(at)!) {
      if (t.minute < after || (path[0] && t.minute - path[0].minute > 60)) continue;
      if (t.to === start && path.length >= 2) return [...path, t];
      if (path.length < 4 && t.to !== start && !path.some((p) => p.from === t.to)) {
        const found = loopFrom(start, t.to, t.minute, [...path, t]);
        if (found) return found;
      }
    }
    return null;
  };

  const accounts = ids.map((id) => {
    const signals: Signal[] = [];
    const add = (kind: Signal["kind"], points: number, reason: string, used: Tx[]) =>
      signals.push({ kind, points, reason, txs: used.map((t) => t.id) });
    const ins = inbox.get(id)!;
    const outs = outbox.get(id)!;

    for (const first of ins) {
      const got = ins.filter((t) => t.minute >= first.minute && t.minute <= first.minute + 10);
      const sent = outs.filter((t) => t.minute >= first.minute && t.minute <= first.minute + 10);
      if (sum(got) >= 10000 && sum(sent) > 0.8 * sum(got)) {
        add("pass", 35, `${inr(sum(sent))} of ${inr(sum(got))} received left within 10 minutes.`, [...got, ...sent]);
        break;
      }
    }
    for (const first of outs) {
      const burst = outs.filter((t) => t.minute >= first.minute && t.minute <= first.minute + 30);
      const feed = ins.filter((t) => t.minute <= first.minute && t.minute >= first.minute - 60);
      const people = new Set(burst.map((t) => t.to)).size;
      if (people >= 8 && feed.length > 0 && feed.length < 3 && first.minute - feed[0].minute <= 10) {
        add("split", 35, `Split incoming money across ${people} accounts within 30 minutes.`, burst);
        break;
      }
    }
    for (const first of ins) {
      const burst = ins.filter((t) => t.minute >= first.minute && t.minute <= first.minute + 30);
      const people = new Set(burst.map((t) => t.from)).size;
      const end = burst.at(-1)!.minute;
      const sent = outs.filter((t) => t.minute >= first.minute && t.minute <= end + 30);
      if (people >= 8 && sum(sent) > 0.5 * sum(burst)) {
        add("collect", 35, `Collected from ${people} accounts, then moved ${inr(sum(sent))} onward.`, [...burst, ...sent]);
        break;
      }
    }
    const loop = loopFrom(id, id, 0, []);
    if (loop) add("loop", 30, `Money returned to this account through ${loop.length - 1} others within an hour.`, loop);
    const phone = phones.get(id);
    if (phone) add("device", 25, `Phone ${phone} is also used by ${devices.get(phone)!.size - 1} other accounts.`, outs.filter((t) => t.device === phone));

    const score = Math.min(100, signals.reduce((s, x) => s + x.points, 0));
    return { id, score, band: band(score), signals } as Account;
  });

  const flagged = new Map(accounts.filter((a) => a.score >= 30).map((a) => [a.id, a]));
  let ring = 0;
  for (const seed of flagged.values()) {
    if (seed.ring) continue;
    const queue = [seed];
    seed.ring = ++ring;
    for (const a of queue)
      for (const t of [...outbox.get(a.id)!, ...inbox.get(a.id)!]) {
        const other = flagged.get(t.from === a.id ? t.to : t.from);
        if (other && !other.ring) {
          other.ring = ring;
          queue.push(other);
        }
      }
  }
  return accounts;
}

export function balances(txs: Tx[], now: number) {
  const net = new Map<string, number>();
  for (const t of txs) {
    if (t.minute > now) continue;
    net.set(t.to, (net.get(t.to) ?? 0) + t.amount);
    net.set(t.from, (net.get(t.from) ?? 0) - t.amount);
  }
  return (id: string) => Math.max(0, net.get(id) ?? 0);
}

export function evaluate(accounts: Account[], mules: string[]) {
  const truth = new Set(mules);
  const hit = accounts.filter((a) => a.score >= 30);
  const tp = hit.filter((a) => truth.has(a.id)).length;
  const fp = hit.length - tp;
  return {
    precision: hit.length ? tp / hit.length : 0,
    recall: truth.size ? tp / truth.size : 0,
    falseAlert: fp / Math.max(1, accounts.length - truth.size),
    missed: mules.filter((m) => !hit.some((a) => a.id === m)),
    wrong: hit.filter((a) => !truth.has(a.id)).map((a) => a.id),
  };
}
