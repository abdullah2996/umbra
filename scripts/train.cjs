const fs = require("node:fs");
const rows = require("../data/nights.json");
const range = (a, b) => rows.filter((r) => r.night >= a && r.night <= b);
const mean = (a) => a.reduce((n, v) => n + v, 0) / a.length;
const features = (s) => [1, s.cloud / 100, s.humidity / 100, s.wind / 25];
const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const dot = (x, w) => x.reduce((n, v, i) => n + v * w[i], 0);
const brier = (data, f) => mean(data.map((r) => (f(r) - r.usable) ** 2));

function constant(data) {
  const q = mean(data.map((r) => r.usable));
  return () => q;
}
function fitWeights(data) {
  const w = [0, 0, 0, 0];
  for (let step = 0; step < 5000; step++) {
    const gradient = [0, 0, 0, 0];
    for (const r of data) {
      const x = features(r);
      const error = r.usable - sigmoid(dot(x, w));
      x.forEach((v, i) => (gradient[i] += error * v));
    }
    gradient.forEach((g, i) => (w[i] += (1 * g) / data.length));
  }
  return w;
}
// Empirical table: five cloud bands with add-one smoothing.
function table(data) {
  const cell = (r) => Math.min(4, Math.floor(r.cloud / 20));
  const q = [0, 1, 2, 3, 4].map((band) => {
    const group = data.filter((r) => cell(r) === band);
    return (group.reduce((n, r) => n + r.usable, 0) + 1) / (group.length + 2);
  });
  return (r) => q[cell(r)];
}

const fit = range(1, 75);
const development = range(76, 90);
const early = fitWeights(fit);
const candidates = {
  constant: constant(fit),
  logistic: (r) => sigmoid(dot(features(r), early)),
  table: table(fit),
};
const developmentBrier = Object.fromEntries(
  Object.entries(candidates).map(([k, f]) => [k, brier(development, f)]),
);
const chosen = Object.keys(developmentBrier).sort(
  (a, b) => developmentBrier[a] - developmentBrier[b],
)[0];
if (chosen !== "logistic") throw Error("Service supports logistic only");

const train = range(1, 90);
const test = range(91, 120);
const w = fitWeights(train);
const model = {
  version: "logit-2",
  features: ["bias", "cloud/100", "humidity/100", "wind/25"],
  w,
  constant: mean(train.map((r) => r.usable)),
  split: { fit: "1-75", development: "76-90", test: "91-120" },
  seed: null,
  command: "npm run train",
  tolerance: 1e-9,
  developmentBrier,
  brier: brier(test, (r) => sigmoid(dot(features(r), w))),
  trainingRows: train.length,
};
fs.writeFileSync("data/model.json", JSON.stringify(model, null, 2) + "\n");
console.log(model);
