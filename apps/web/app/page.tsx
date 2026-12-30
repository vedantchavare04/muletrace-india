"use client";
import { useEffect, useMemo, useState } from "react";
import {
  analyse,
  balances,
  evaluate,
  inr,
  makeData,
  parseCsv,
  type Tx,
} from "@muletrace/engine";

const demo = makeData();

const fingerprint = (txs: Tx[]) =>
  txs
    .map((t) => [t.id, t.from, t.to, t.amount, t.minute, t.device].join())
    .sort()
    .join("|");

function save(name: string, body: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([body]));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

export default function Page() {
  const [txs, setTxs] = useState<Tx[]>(demo.txs);
  const [isDemo, setDemo] = useState(true);
  const [picked, setPicked] = useState("A-101");
  const [now, setNow] = useState(1440);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [decisions, setDecisions] = useState<Record<string, string>>({});

  const accounts = useMemo(() => analyse(txs), [txs]);
  const end = txs.at(-1)!.minute;
  const time = Math.min(now, end);
  const held = useMemo(() => balances(txs, time), [txs, time]);
  const queue = accounts
    .filter((a) => a.score >= 30)
    .sort(
      (a, b) =>
        held(b.id) - held(a.id) || b.score - a.score,
    );
  const account = accounts.find((a) => a.id === picked);

  const ringIds = new Set(
    accounts
      .filter((a) => account?.ring && a.ring === account.ring)
      .map((a) => a.id),
  );
  if (account) ringIds.add(account.id);
  const trail = txs.filter((t) => ringIds.has(t.from) || ringIds.has(t.to));
  const shown = trail.slice(0, 60);
  const depth = new Map<string, number>();
  for (const t of shown) {
    if (!depth.has(t.from)) depth.set(t.from, 0);
    if (!depth.has(t.to)) depth.set(t.to, depth.get(t.from)! + 1);
  }
  const columns: string[][] = [];
  for (const [id, d] of depth) (columns[d] ??= []).push(id);
  const height = Math.max(360, ...columns.map((c) => c.length * 46));
  const width = Math.max(700, columns.length * 190);
  const place = (id: string) => {
    const d = depth.get(id)!;
    const column = columns[d];
    return {
      x: 80 + d * ((width - 160) / Math.max(1, columns.length - 1)),
      y: ((column.indexOf(id) + 1) * height) / (column.length + 1),
    };
  };

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () =>
        setNow((n) => {
          const next = trail.find((t) => t.minute > n)?.minute;
          return next && next - n > 30 ? next : n + 1;
        }),
      350,
    );
    return () => clearInterval(timer);
  }, [playing, trail]);
  useEffect(() => {
    if (playing && now >= (trail.at(-1)?.minute ?? end)) setPlaying(false);
  }, [now, playing, trail, end]);

  function replay() {
    if (!playing && trail.length) setNow(trail[0].minute);
    setPlaying(!playing);
  }

  async function upload(file?: File) {
    if (!file) return;
    try {
      const next = parseCsv(await file.text());
      setTxs(next);
      setDemo(fingerprint(next) === fingerprint(demo.txs));
      setPicked(analyse(next).sort((a, b) => b.score - a.score)[0].id);
      setNow(next.at(-1)!.minute);
      setPlaying(false);
      setDecisions({});
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const clock = (m: number) =>
    `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const metrics = isDemo ? evaluate(accounts, demo.mules) : null;

  return (
    <main className="sheet">
      <nav className="flex items-center justify-between border-b border-line px-5 py-3 md:px-8">
        <b className="text-xl tracking-tight">MuleTrace India</b>
        <label className="btn solid">
          Upload CSV
          <input
            type="file"
            accept=".csv"
            className="sr-only"
            onChange={(e) => {
              upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </nav>

      <header className="band">
        <h1 className="max-w-4xl text-5xl font-medium leading-[0.98] tracking-[-0.045em] md:text-7xl">
          Each payment looks normal.{" "}
          <span className="font-pixel tracking-normal text-sky">Together</span>{" "}
          they don’t.
        </h1>
        <p className="mt-5 max-w-xl">
          {txs.length} {isDemo ? "synthetic" : "uploaded"} payments,{" "}
          {queue.length} accounts for investigator review. An alert is a reason
          to look, never proof of wrongdoing.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-blue">
            {error}
          </p>
        )}
      </header>

      <section className="band">
        <h2 className="text-3xl tracking-tight">How to read this screen</h2>
        <ol className="mt-4 grid gap-5 md:grid-cols-4">
          {[
            [
              "Pick an account",
              "The list on the left shows accounts a person should check. The one holding the most money is first.",
            ],
            [
              "Watch the money",
              "Press Replay trail. Each box is an account and each line is one payment.",
            ],
            [
              "Read the reason",
              "Below the picture, see in plain words why the account was picked.",
            ],
            [
              "Decide",
              "Escalate it, clear it or download the case. The computer never blocks anyone.",
            ],
          ].map(([title, text], i) => (
            <li key={title} className="border-t-2 border-blue pt-3">
              <b>
                {i + 1}. {title}
              </b>
              <p className="text-sm">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="band grid gap-8 lg:grid-cols-[300px_1fr]">
        <div>
          <h2 className="text-2xl tracking-tight">Review queue</h2>
          <p className="mb-3 text-sm">Most money still held comes first.</p>
          <ul className="max-h-[520px] overflow-auto border-t border-line">
            {queue.map((a) => (
              <li key={a.id}>
                <button
                  onClick={() => {
                    setPicked(a.id);
                    setPlaying(false);
                  }}
                  aria-pressed={a.id === picked}
                  className="flex w-full cursor-pointer justify-between border-b border-line p-3 text-left hover:bg-wash aria-pressed:bg-blue aria-pressed:text-white"
                >
                  <span>
                    <b>{a.id}</b>
                    <small className="block">
                      {a.band}, score {a.score}
                      {decisions[a.id] && `, ${decisions[a.id].toLowerCase()}`}
                    </small>
                  </span>
                  <span className="font-mono text-sm">
                    {inr(held(a.id))}
                  </span>
                </button>
              </li>
            ))}
            {!queue.length && (
              <li className="py-4">No account crosses the review threshold.</li>
            )}
          </ul>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn solid" onClick={replay}>
              {playing ? "Pause" : "Replay trail"}
            </button>
            <input
              aria-label="Time"
              type="range"
              className="min-w-40 flex-1 accent-blue"
              min={txs[0].minute}
              max={end}
              value={time}
              onChange={(e) => {
                setPlaying(false);
                setNow(+e.target.value);
              }}
            />
            <span className="text-2xl font-semibold tabular-nums tracking-tight">
              {clock(time)}
            </span>
          </div>
          <p className="mt-3 text-sm">
            You are seeing the whole group that {picked} belongs to. Its own
            payments are drawn darker.
          </p>
          <div className="mt-1 overflow-auto border border-line bg-[radial-gradient(var(--color-line)_1px,transparent_1px)] bg-size-[14px_14px]">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="h-auto w-full min-w-[640px]"
              role="img"
              aria-label="Money trail of the selected group"
            >
              {shown
                .filter((t) => t.minute <= time)
                .map((t) => {
                  const a = place(t.from),
                    b = place(t.to);
                  return (
                    <path
                      key={t.id}
                      d={`M${a.x} ${a.y} Q${(a.x + b.x) / 2} ${(a.y + b.y) / 2 - (b.x < a.x ? 150 : 30)} ${b.x} ${b.y}`}
                      fill="none"
                      stroke="#0b4dff"
                      strokeWidth={t.from === picked || t.to === picked ? 3 : 1}
                      opacity={t.from === picked || t.to === picked ? 1 : 0.3}
                    >
                      <title>{`${t.from} to ${t.to}: ${inr(t.amount)} at ${clock(t.minute)}`}</title>
                    </path>
                  );
                })}
              {[...depth.keys()].map((id) => {
                const p = place(id);
                const flag = accounts.find((a) => a.id === id)!.score >= 30;
                return (
                  <g
                    key={id}
                    onClick={() => setPicked(id)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={p.x - 52}
                      y={p.y - 14}
                      width={104}
                      height={28}
                      fill={id === picked ? "#0b4dff" : "#fff"}
                      stroke={flag ? "#0b4dff" : "#0a0b0d"}
                      strokeWidth={flag ? 2 : 1}
                    />
                    <text
                      x={p.x}
                      y={p.y + 4}
                      textAnchor="middle"
                      fontSize="11"
                      className="font-mono"
                      fill={id === picked ? "#fff" : "#0a0b0d"}
                    >
                      {id}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          {trail.length > shown.length && (
            <p className="text-sm">
              Showing the first 60 of {trail.length} payments. The export has
              all of them.
            </p>
          )}
        </div>
      </section>

      {account && (
        <section className="band grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-3xl tracking-tight">
              Why {account.id}{" "}
              {account.score >= 30 ? "is in review" : "is not flagged"}
            </h2>
            {account.signals.map((s) => (
              <p key={s.kind} className="mt-3 border-l-4 border-blue pl-3">
                {s.reason}{" "}
                <span className="font-mono text-xs">+{s.points}</span>
                <small className="block font-mono">
                  {s.txs.slice(0, 8).join(" ")}
                </small>
              </p>
            ))}
            {!account.signals.length && (
              <p className="mt-3">None of the four warning signs matched.</p>
            )}
          </div>
          <div>
            <p className="text-6xl font-semibold tabular-nums tracking-tight text-blue">
              {account.score}
              <span className="text-2xl">/100</span>
            </p>
            <p className="mb-4">
              {inr(held(account.id))} observed still held at{" "}
              {clock(time)}. This is not a claim about whose money it is.
            </p>
            <div className="flex flex-wrap gap-2">
              {["Escalated", "Cleared"].map((d) => (
                <button
                  key={d}
                  className="btn"
                  onClick={() =>
                    setDecisions({ ...decisions, [account.id]: d })
                  }
                >
                  {d === "Cleared" ? "Clear alert" : "Escalate"}
                </button>
              ))}
              <button
                className="btn"
                onClick={() =>
                  save(
                    `case-${account.id}.json`,
                    JSON.stringify(
                      {
                        account,
                        decision: decisions[account.id] ?? "Pending",
                        payments: trail,
                      },
                      null,
                      2,
                    ),
                  )
                }
              >
                Download case
              </button>
            </div>
            <p className="mt-2 text-sm">
              Decision: {decisions[account.id] ?? "pending"}
            </p>
          </div>
        </section>
      )}

      {metrics && (
        <section className="band">
          <h2 className="text-3xl tracking-tight">How well the rules did</h2>
          <dl className="my-5 grid grid-cols-3 border border-line">
            {(
              [
                ["Flagged accounts that really were mules", metrics.precision],
                ["Mules that we caught", metrics.recall],
                ["Honest accounts flagged by mistake", metrics.falseAlert],
              ] as const
            ).map(([name, v]) => (
              <div
                key={name}
                className="border-r border-line p-4 last:border-0"
              >
                <dd className="text-4xl font-semibold tabular-nums tracking-tight">
                  {(v * 100).toFixed(1)}%
                </dd>
                <dt className="text-sm">{name}</dt>
              </div>
            ))}
          </dl>
          <p className="max-w-2xl">
            Measured on our own labelled scenarios, so it is not real-world
            accuracy. Missed: {metrics.missed.join(", ") || "none"}. Wrongly
            flagged: {metrics.wrong.join(", ") || "none"}.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {["X-900", "KIRANA-STORE"].map((id) => (
              <button
                key={id}
                className="btn"
                onClick={() => {
                  setPicked(id);
                  setNow(end);
                }}
              >
                {id === "X-900"
                  ? "Inspect mule collector"
                  : "Inspect busy kirana shop"}
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}