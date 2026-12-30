import { makeData } from "./index";

const rows = makeData().txs.map((t) => [t.id, t.from, t.to, t.amount, t.minute, t.device].join(","));
await Bun.write("data/synthetic-transactions.csv", ["id,from,to,amount,minute,device", ...rows].join("\n"));
