const rows = require("../data/nights.json");
const { sky, model, probability, search, evaluate } = require("../dist/sky");
const filter = process.argv[2];
const zoneOf = Object.fromEntries(sky.stations.map((s) => [s.id, s.zone]));
const test = rows.filter(
  (r) =>
    r.night > 90 && (!filter || r.id === filter || zoneOf[r.id] === filter),
);
if (!test.length) throw Error("Unknown station or zone");
const mean = (a) => (a.length ? a.reduce((n, v) => n + v, 0) / a.length : null);

for (const [name, q] of [
  ["constant", () => model.constant],
  ["logistic", probability],
]) {
  console.log(
    name,
    "n=" + test.length,
    "brier=" + mean(test.map((r) => (q(r) - r.usable) ** 2)).toFixed(4),
    "usable=" + mean(test.map((r) => r.usable)).toFixed(3),
  );
  console.table(
    [0, 1, 2, 3, 4].map((i) => {
      const band = test.filter((r) => Math.min(4, Math.floor(q(r) * 5)) === i);
      return {
        band: i / 5 + "-" + (i + 1) / 5,
        n: band.length,
        predicted: mean(band.map(q)),
        observed: mean(band.map((r) => r.usable)),
      };
    }),
  );
}

function policy(minimum) {
  const ids = [];
  let left = sky.budget;
  const order = [...sky.stations].sort(
    (a, b) => probability(b) - probability(a) || (a.id < b.id ? -1 : 1),
  );
  for (const s of order) {
    if (ids.length === sky.limit) break;
    if (probability(s) > minimum && s.cost <= left) {
      ids.push(s.id);
      left -= s.cost;
    }
  }
  return ids.length ? evaluate(sky, ids) : null;
}
const show = (name, p) => {
  if (!p) return console.log(name, "makes no deployment");
  console.log(name, p.sites.join(","), "cost", p.cost, "score", p.score);
};
const best = search(sky);
const flat = search(sky, [], () => model.constant);
const above = policy(0.7);
show("Recommended (logistic)", best);
show("Constant forecast network", flat);
show("Constant network, logistic score", evaluate(sky, flat.sites));
show("Above 70% proposal", above);
if (above) {
  const yes = above.pairs.find((p) => p.sites.length);
  const no = above.pairs.find((p) => !p.sites.length);
  if (yes) console.log("70% distinguishes", yes.left, yes.right, yes.sites);
  if (no) console.log("70% cannot distinguish", no.left, no.right);
}
