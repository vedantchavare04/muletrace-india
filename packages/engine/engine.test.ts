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
