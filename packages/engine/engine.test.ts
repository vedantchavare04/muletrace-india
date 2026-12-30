import { expect, test } from "bun:test";
import { analyse, makeData, parseCsv } from "./index";

const found = analyse(makeData().txs);
const score = (id: string) => found.find((a) => a.id === id)!.score;

test("flags the splitter, collector and loop", () => {
  for (const id of ["A-101", "X-900", "L-1"]) expect(score(id)).toBeGreaterThanOrEqual(60);
});

test("leaves shop, payroll, trip fund and victim alone", () => {
  for (const id of ["KIRANA-STORE", "PAYROLL", "TRIP-FUND", "VICTIM-1"]) expect(score(id)).toBeLessThan(30);
});

test("rejects a broken file", () => {
  expect(() => parseCsv("id,from,to,amount,minute\n1,a,b,-5,2")).toThrow("Row 2");
});

test("reads bank style headers, quotes and dates", () => {
  const rows = parseCsv('\uFEFFSender;Receiver;Amount (INR);Timestamp\n"a";"b";"₹1,00,000";31/12/2026 23:50\nb;c;95000;01/01/2027 00:05');
  expect(rows.map((t) => [t.id, t.amount, t.minute])).toEqual([["T0001", 100000, 1430], ["T0002", 95000, 1445]]);
});

test("reads PaySim columns", () => {
  const [row] = parseCsv("step,type,amount,nameOrig,nameDest\n2,TRANSFER,500,C1,C2");
  expect(row).toMatchObject({ from: "C1", to: "C2", minute: 120 });
});

test("names the columns it found", () => {
  expect(() => parseCsv("a,b\n1,2")).toThrow("Found: a, b");
});
