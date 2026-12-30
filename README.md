# MuleTrace India (FZ-2), Team Envisioners

Finds mule-account patterns in payment data, replays the trail and explains each alert.

## Run
    bun install
    bun run dev      # http://localhost:3000
    bun test packages
    bun run build

## Stack
Bun workspaces, TypeScript, Next.js, Tailwind CSS. `packages/engine` holds the rules, `apps/web` the dashboard.

## Rules
Fast pass-through (+35), split (+35), collect (+35), loop (+30), shared phone (+25). Review from 30.

## Data
All data is synthetic, generated deterministically in `packages/engine/index.ts` (`bun run data` writes the CSV). No real people or payments. It includes two cases chosen to expose limits: a slow mule and an event organiser.

Upload columns: `id,from,to,amount,minute,device` (minute = minutes from the start day's midnight; device optional; no quoted commas).

## Limits
A payroll account funded minutes before payday would be flagged, as it behaves like a splitter. Small hand-designed dataset, so metrics only show rule behaviour. PaySim and Elliptic are not benchmarked yet. Balances ignore opening funds. Analyst decisions are not stored after a reload. No database or login.
