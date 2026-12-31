import { readFileSync } from "node:fs";
import { BadRequestException } from "@nestjs/common";
export type Station = {
  id: string;
  x: number;
  y: number;
  zone: string;
  cost: number;
  clock: number;
  cloud: number;
  humidity: number;
  wind: number;
};
export type Body = {
  id: string;
  centre: number;
  radius: number;
  weight: number;
};
export type Sky = {
  speed: number;
  budget: number;
  limit: number;
  stations: Station[];
  hypotheses: Body[];
};
export type Report = {
  station: string;
  kind: "HIT" | "MISS" | "CLOUD";
  start?: number;
  end?: number;
  revision: number;
};
export const read = (name: string) =>
  JSON.parse(readFileSync("data/" + name + ".json", "utf8"));
export const sky: Sky = read("sky");
export const model = read("model");
export function probability(s: Station) {
  const valid = (v: number, max: number) =>
    Number.isFinite(v) && v >= 0 && v <= max;
  if (!valid(s.cloud, 100) || !valid(s.humidity, 100) || !valid(s.wind, 200))
    throw new BadRequestException(`Invalid weather reading for ${s.id}`);
  const x = [1, s.cloud / 100, s.humidity / 100, s.wind / 25];
  const z = x.reduce((a, b, i) => a + b * model.w[i], 0);
  return 1 / (1 + Math.exp(-z));
}
export function chord(s: Station, h: Body, v: number) {
  const square = h.radius ** 2 - (s.y - h.centre) ** 2;
  if (square <= 0) return null;
  const half = Math.sqrt(square);
  return {
    start: Math.round((1000 * (s.x - half)) / v),
    end: Math.round((1000 * (s.x + half)) / v),
  };
}
export function evaluate(world: Sky, ids: string[], forecast = probability) {
  const sites = world.stations.filter((s) => ids.includes(s.id));
  const cost = sites.reduce((n, s) => n + s.cost, 0);
  if (
    !sites.length ||
    sites.length !== ids.length ||
    cost > world.budget ||
    sites.length > world.limit
  )
    throw new BadRequestException("Invalid deployment");
  const total = world.hypotheses.reduce((n, h) => n + h.weight, 0);
  let score = 0;
  const pairs = [];
  for (const a of world.hypotheses)
    for (const b of world.hypotheses) {
      if (a.id >= b.id) continue;
      const distinguishing = sites.filter(
        (s) => !!chord(s, a, world.speed) !== !!chord(s, b, world.speed),
      );
      const zones: Record<string, number> = {};
      for (const s of distinguishing)
        zones[s.zone] = Math.max(zones[s.zone] ?? 0, forecast(s));
      const p = 1 - Object.values(zones).reduce((m, q) => m * (1 - q), 1);
      const gain = (p * a.weight * b.weight) / (total * total);
      pairs.push({
        left: a.id,
        right: b.id,
        sites: distinguishing.map((s) => s.id),
        zones,
        gain,
      });
      score += gain;
    }
  return { sites: sites.map((s) => s.id).sort(), cost, score, pairs };
}
type Plan = ReturnType<typeof evaluate>;
function better(a: Plan, b: Plan) {
  if (Math.abs(a.score - b.score) > 1e-9) return a.score > b.score;
  if (a.cost !== b.cost) return a.cost < b.cost;
  if (a.sites.length !== b.sites.length) return a.sites.length < b.sites.length;
  return a.sites.join("\0") < b.sites.join("\0");
}
export function search(
  world: Sky,
  excluded: string[] = [],
  forecast = probability,
) {
  const pool = world.stations.filter((s) => !excluded.includes(s.id));
  const plans: Plan[] = [];
  function visit(from: number, ids: string[], cost: number) {
    if (ids.length) plans.push(evaluate(world, ids, forecast));
    if (ids.length === world.limit) return;
    for (let i = from; i < pool.length; i++) {
      const s = pool[i];
      if (s.cost + cost <= world.budget)
        visit(i + 1, [...ids, s.id], s.cost + cost);
    }
  }
  visit(0, [], 0);
  if (!plans.length)
    throw new BadRequestException("No affordable station remains");
  const top = plans.reduce((m, p) => Math.max(m, p.score), 0);
  const best = plans
    .filter((p) => top - p.score <= 1e-9)
    .reduce((a, b) => (better(b, a) ? b : a));
  return { ...best, examined: plans.length };
}
export function infer(world: Sky, reports: Report[]) {
  const rows = world.hypotheses.map((h) => {
    let log = Math.log(h.weight);
    const factors = reports.map((r) => {
      const station = world.stations.find((s) => s.id === r.station)!;
      const prediction = chord(station, h, world.speed);
      let term = 0;
      if (r.kind === "HIT" && prediction) {
        const a = r.start! - station.clock - prediction.start,
          b = r.end! - station.clock - prediction.end;
        term = Math.log(0.98) - (a * a + b * b) / (2 * 200 ** 2);
      } else if (r.kind === "HIT") term = Math.log(0.02);
      else if (r.kind === "MISS") term = Math.log(prediction ? 0.02 : 0.98);
      log += term;
      return { station: r.station, likelihood: Math.exp(term) };
    });
    return { ...h, log, factors };
  });
  const max = Math.max(...rows.map((r) => r.log));
  const sum = rows.reduce((n, r) => n + Math.exp(r.log - max), 0);
  return rows
    .map(({ log, ...h }) => ({ ...h, p: Math.exp(log - max) / sum }))
    .sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1));
}
