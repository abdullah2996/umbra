const test = require("node:test"),
  assert = require("node:assert/strict");
const { sky, chord, infer, evaluate } = require("../dist/sky");
const { decide } = require("../dist/night");
const live = { phase: "Live", version: 2, sites: ["Gul", "Dadu"], reports: [] };
const report = (extra) => ({
  version: 2,
  action: "report",
  station: "Gul",
  kind: "MISS",
  revision: 1,
  ...extra,
});
test("tangent is a miss", () =>
  assert.equal(chord({ x: 0, y: 4 }, { centre: 0, radius: 4 }, 8), null));
test("clock offset is subtracted", () => {
  const world = {
    speed: 8,
    stations: [{ id: "A", x: 0, y: 0, clock: 100 }],
    hypotheses: [{ id: "H", centre: 0, radius: 4, weight: 1 }],
  };
  const [row] = infer(world, [
    { station: "A", kind: "HIT", start: -400, end: 600 },
  ]);
  assert.ok(Math.abs(row.factors[0].likelihood - 0.98) < 1e-12);
});
test("one zone counts only its best station", () => {
  const plan = evaluate(sky, ["Chitral", "Dadu", "Gul"]);
  for (const pair of plan.pairs) {
    const best = Math.max(0, ...Object.values(pair.zones));
    const [a, b] = [pair.left, pair.right].map(
      (id) => sky.hypotheses.find((h) => h.id === id).weight / 100,
    );
    assert.ok(Math.abs(pair.gain - best * a * b) < 1e-12);
  }
});
test("revision cannot skip", () =>
  assert.throws(() => decide(live, report({ revision: 2 }), "observer")));
test("MISS rejects contacts", () =>
  assert.throws(() => decide(live, report({ start: 1 }), "observer")));
test("seal needs every site", () => {
  const one = decide(live, report(), "observer");
  assert.throws(() => decide(one, { version: 3, action: "seal" }, "director"));
});
