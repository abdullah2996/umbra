import React, {
  useState,
  useEffect,
  useMemo,
  createContext,
  useContext,
} from "react";
import { createRoot } from "react-dom/client";
import {
  HashRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  useParams,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Provider, useSelector, useDispatch } from "react-redux";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import "bootstrap/dist/css/bootstrap.min.css";
import "./style.css";
const api = async (path, body) => {
  const r = await fetch("/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + sessionStorage.token,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (r.status === 401 && path !== "login") {
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("role");
    sessionStorage.notice = "Your session expired. Sign in again.";
    location.reload();
  }
  if (!r.ok)
    throw Object.assign(Error(data.message || r.statusText), {
      status: r.status,
    });
  return data;
};
const selection = createSlice({
  name: "selection",
  initialState: [],
  reducers: {
    toggle: (list, { payload: s }) =>
      list.includes(s) ? list.filter((i) => i !== s) : [...list, s],
    set: (_, a) => a.payload,
  },
});
const store = configureStore({ reducer: selection.reducer });
const Night = createContext(null);
const pct = (n) => (100 * n).toFixed(1) + "%";
function useNight(id) {
  const [night, set] = useState(null),
    [error, fail] = useState("");
  const accept = (next) =>
    set((old) => (old && next.version < old.version ? old : next));
  const refresh = () =>
    api("api/night/" + id)
      .then((next) => {
        accept(next);
        fail("");
      })
      .catch((e) => fail(e.message));
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [id]);
  return { night, error, refresh };
}
function PlanDiff({ saved, ids, phase }) {
  const [scores, set] = useState({});
  useEffect(() => {
    let alive = true;
    const score = (list) =>
      list.length
        ? api("api/score?sites=" + list.join(",")).catch(() => null)
        : Promise.resolve(null);
    Promise.all([score(saved), score(ids)]).then(
      ([before, after]) => alive && set({ before, after }),
    );
    return () => (alive = false);
  }, [saved.join(), ids.join()]);
  const added = ids.filter((i) => !saved.includes(i));
  const removed = saved.filter((i) => !ids.includes(i));
  const { before, after } = scores;
  const column = (title, list, plan) => (
    <div className="col-sm-6">
      <h4>{title}</h4>
      <p>{list.join(", ") || "No sites"}</p>
      <strong>{plan ? plan.score.toFixed(6) : "No valid score"}</strong>
    </div>
  );
  return (
    <div className="panel" aria-live="polite">
      <div className="row">
        {column(
          phase === "Draft" ? "Saved plan" : "Locked network",
          saved,
          before,
        )}
        {column(
          added.length || removed.length ? "Unsaved preview" : "Selection",
          ids,
          after,
        )}
      </div>
      <p>
        Added: {added.join(", ") || "none"} · Removed:{" "}
        {removed.join(", ") || "none"}
        {before &&
          after &&
          ` · Score change: ${(after.score - before.score).toFixed(6)}`}
      </p>
    </div>
  );
}
function Login({ enter }) {
  const [name, user] = useState("director"),
    [password, pass] = useState(""),
    [error, msg] = useState("");
  async function login(e) {
    e.preventDefault();
    try {
      const info = await api("login", { name, password });
      sessionStorage.token = info.token;
      sessionStorage.role = info.role;
      sessionStorage.removeItem("notice");
      enter(info.role);
    } catch (x) {
      msg(x.message);
    }
  }
  return (
    <main className="container auth">
      {sessionStorage.notice && <p role="status">{sessionStorage.notice}</p>}
      <small>OBSERVATION NETWORK / 01</small>
      <h1>Umbra</h1>
      <p>One star. Twelve telescopes. A moving shadow.</p>
      <form onSubmit={login}>
        <label>
          Console
          <select value={name} onChange={(e) => user(e.target.value)}>
            {["director", "observer", "analyst"].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Password
          <input
            required
            type="password"
            value={password}
            onChange={(e) => pass(e.target.value)}
          />
        </label>
        <button>Sign in</button>
        <p role="alert">{error}</p>
      </form>
    </main>
  );
}
function SkyMap({ world, ids, h }) {
  const [time, move] = useState(0);
  return (
    <>
      <label>
        Network time {time} ms{" "}
        <input
          type="range"
          min="-4000"
          max="4000"
          step="10"
          value={time}
          onChange={(e) => move(+e.target.value)}
        />
      </label>
      <svg
        viewBox="0 0 660 390"
        aria-label="Station transect and candidate shadow"
        role="img"
      >
        <rect width="660" height="390" rx="10" fill="#111f33" />
        <rect
          x="10"
          width="640"
          y={195 - (h.centre + h.radius) * 9}
          height={18 * h.radius}
          fill="#233f54"
        />
        {[-15, -10, -5, 0, 5, 10, 15].map((n) => (
          <g key={n}>
            <path
              d={"M35 " + (195 - 9 * n) + "h605"}
              stroke="#526578"
              strokeDasharray="3,5"
            />
            <text x={4} y={199 - 9 * n}>
              {n}
            </text>
          </g>
        ))}
        <circle
          cx={330 + (9 * world.speed * time) / 1000}
          cy={195 - 9 * h.centre}
          r={9 * h.radius}
          fill="#8fcfc31a"
          stroke="#7bd8c4"
        />
        {world.stations.map((s) => (
          <g
            key={s.id}
            transform={
              "translate(" + (330 + 9 * s.x) + "," + (195 - 9 * s.y) + ")"
            }
          >
            <circle
              r={ids.includes(s.id) ? 6 : 4}
              fill={ids.includes(s.id) ? "#f9ba65" : "white"}
            />
            <text
              x={s.x < 0 ? -10 : 10}
              textAnchor={s.x < 0 ? "end" : "start"}
              y={4}
            >
              {s.id}
            </text>
          </g>
        ))}
        <text x={18} y={376}>
          y (km) / {h.id} at t = {time} ms
        </text>
        <text x={490} y={376}>
          travel along +x →
        </text>
      </svg>
    </>
  );
}
function Planner() {
  const { world, night, command, role, run } = useContext(Night);
  const ids = useSelector((x) => x),
    dispatch = useDispatch();
  const [which, pick] = useState(0),
    [result, show] = useState(null),
    [excluded, omit] = useState([]);
  const [comparison, compare] = useState(null);
  const cost = useMemo(
    () =>
      world.stations
        .filter((s) => ids.includes(s.id))
        .reduce((v, s) => v + s.cost, 0),
    [world, ids],
  );
  const choose = (sites) => dispatch(selection.actions.set(sites));
  const latest = (site) => {
    if (!night.sites.includes(site)) return "Not deployed";
    const r = night.reports.find((x) => x.station === site);
    if (!r) return "Pending";
    const contacts = r.kind === "HIT" ? ` ${r.start} to ${r.end} local` : "";
    return `${r.kind} v${r.revision}${contacts}`;
  };
  return (
    <div className="row g-4">
      <section className="col-lg-7">
        <h2>Shadow track</h2>
        <div>
          {world.hypotheses.map((h, i) => (
            <button
              key={h.id}
              aria-pressed={i === which}
              onClick={() => pick(i)}
            >
              {h.id}
            </button>
          ))}
        </div>
        <SkyMap world={world} ids={ids} h={world.hypotheses[which]} />
        <p>
          Gold stations are selected. The band shows the path of the candidate
          disk.
        </p>
        <div className="panel">
          <h3>
            {ids.length} / {world.limit} stations · {cost} / {world.budget}{" "}
            credits
          </h3>
          <button
            onClick={() =>
              run(async () => {
                const r = await api("api/search?exclude=" + excluded.join(","));
                choose(r.sites);
                show(r);
              })
            }
          >
            Optimise
          </button>
          <button
            onClick={() =>
              run(async () =>
                show(await api("api/score?sites=" + ids.join(","))),
              )
            }
          >
            Score
          </button>
          <button onClick={() => choose(night.sites)}>Use saved</button>
          {[0, 1].map((n) => (
            <button
              key={n}
              onClick={() =>
                run(async () =>
                  compare(
                    await api(
                      "api/compare?extra=" +
                        n +
                        "&exclude=" +
                        excluded.join(","),
                    ),
                  ),
                )
              }
            >
              Compare at {world.budget + n} credits
            </button>
          ))}
          {comparison && (
            <div>
              <b>Budget {comparison.budget}</b>
              {["optimum", "greedy"].map((k) => (
                <p key={k}>
                  {k} · {comparison[k].sites.join(", ")} ·{" "}
                  {comparison[k].score.toFixed(6)}
                </p>
              ))}
            </div>
          )}
          {role === "director" && night.phase === "Draft" && (
            <>
              <button onClick={() => command({ action: "plan", sites: ids })}>
                Save plan
              </button>
              <button
                disabled={!night.sites.length}
                onClick={() => command({ action: "lock" })}
              >
                Lock saved plan
              </button>
            </>
          )}
          {result && (
            <>
              <p>
                {result.sites.join(" · ")} / {result.score.toFixed(6)}
              </p>
              <details>
                <summary>Pair contributions</summary>
                {result.pairs.map((p) => (
                  <div key={p.left + p.right}>
                    {p.left} / {p.right} · {p.gain.toFixed(5)} ·{" "}
                    {p.sites.join(", ")}
                  </div>
                ))}
              </details>
            </>
          )}
        </div>
      </section>
      <section className="col-lg-5">
        <h2>Plan comparison</h2>
        <PlanDiff saved={night.sites} ids={ids} phase={night.phase} />
        <p>
          {world.model.version} · Brier {world.model.brier.toFixed(4)}
        </p>
      </section>
      <section className="col-12">
        <h2>Station inspector</h2>
        <p>Exclude a station to rerun the search without it.</p>
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Use</th>
                <th>Site</th>
                <th>Zone</th>
                <th>Cost</th>
                <th>Clear</th>
                <th>Contact at {world.hypotheses[which].id} (network ms)</th>
                <th>Cloud / humidity / wind</th>
                <th>Latest report</th>
                <th>Exclude</th>
              </tr>
            </thead>
            <tbody>
              {world.stations.map((s) => (
                <tr key={s.id}>
                  <td>
                    <input
                      aria-label={"Select " + s.id}
                      type="checkbox"
                      checked={ids.includes(s.id)}
                      onChange={() => dispatch(selection.actions.toggle(s.id))}
                    />
                  </td>
                  <td>{s.id}</td>
                  <td>{s.zone}</td>
                  <td>{s.cost}</td>
                  <td>{pct(s.p)}</td>
                  <td>
                    {s.predictions[which]
                      ? `${s.predictions[which].start} to ${s.predictions[which].end}`
                      : "Miss"}
                  </td>
                  <td>
                    {s.cloud}% / {s.humidity}% / {s.wind} m/s
                  </td>
                  <td>{latest(s.id)}</td>
                  <td>
                    <input
                      aria-label={"Exclude " + s.id}
                      type="checkbox"
                      checked={excluded.includes(s.id)}
                      onChange={() =>
                        omit(
                          excluded.includes(s.id)
                            ? excluded.filter((x) => x !== s.id)
                            : [...excluded, s.id],
                        )
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
function Capture() {
  const { night, role, command, world } = useContext(Night);
  const [site, pick] = useState(""),
    [kind, select] = useState("MISS");
  const current = night.sites.includes(site) ? site : night.sites[0];
  const rev =
    (night.reports.find((r) => r.station === current)?.revision || 0) + 1;
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    command({
      action: "report",
      station: current,
      kind,
      revision: rev,
      ...(kind === "HIT"
        ? { start: +form.get("start"), end: +form.get("end") }
        : {}),
    });
  }
  return (
    <>
      <h2>Observation console</h2>
      {night.phase === "Live" && role === "observer" && (
        <form className="panel" onSubmit={submit}>
          <label>
            Station
            <select value={current} onChange={(e) => pick(e.target.value)}>
              {night.sites.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Signal
            <select value={kind} onChange={(e) => select(e.target.value)}>
              {["HIT", "MISS", "CLOUD"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {kind === "HIT" &&
            ["start", "end"].map((x) => (
              <label key={x}>
                {x} (local ms)
                <input
                  name={x}
                  required
                  type="number"
                  min="-60000"
                  max="60000"
                />
              </label>
            ))}
          <button>Submit revision {rev}</button>
        </form>
      )}
      {night.sites.map((s) => {
        const r = night.reports.find((x) => x.station === s);
        return (
          <p key={s}>
            {s} / clock {world.stations.find((x) => x.id === s).clock} ms /{" "}
            {r ? r.kind + " v" + r.revision : "Pending"} {r?.start} {r?.end}
          </p>
        );
      })}
      {role === "director" && night.phase === "Live" && (
        <button onClick={() => command({ action: "seal" })}>
          Seal campaign
        </button>
      )}
    </>
  );
}
function Evidence() {
  const { night, id, run } = useContext(Night);
  const [past, show] = useState(null),
    [events, list] = useState([]),
    [query, setQuery] = useSearchParams();
  const at = query.get("v");
  useEffect(() => {
    show(null);
    if (at !== null)
      run(async () => show(await api("api/night/" + id + "?at=" + at)));
  }, [id, at]);
  useEffect(() => {
    run(async () => list(await api("api/night/" + id + "/events")));
  }, [id, night.version]);
  const s = past || night;
  const [omit, select] = useState(""),
    [review, showReview] = useState(null);
  useEffect(() => {
    run(async () =>
      showReview(
        await api(
          "api/night/" +
            id +
            "/review?at=" +
            s.version +
            "&omit=" +
            encodeURIComponent(omit),
        ),
      ),
    );
  }, [id, s.version, omit]);
  return (
    <div className="row">
      <section className="col-md-7">
        <h2>
          {past ? "Historical view" : "Live evidence"}: {id} v{s.version}
        </h2>
        <label>
          Evidence set
          <select value={omit} onChange={(e) => select(e.target.value)}>
            <option value="">All readings</option>
            {s.reports.map((r) => (
              <option key={r.station} value={r.station}>
                Without {r.station}
              </option>
            ))}
          </select>
        </label>
        {review && (
          <p>
            {omit ? "Preview" : "Assessment"} · {review.verdict} ·{" "}
            {review.clear} clear
          </p>
        )}
        {(review?.ranking || s.posterior).map((h) => (
          <details key={h.id}>
            <summary>
              {h.id} · {pct(h.p)} · centre {h.centre} km · radius {h.radius} km
            </summary>
            <progress value={h.p} max="1" />
            {h.factors.map((f) => (
              <p key={f.station}>
                {f.station} · {f.likelihood.toPrecision(4)}
              </p>
            ))}
          </details>
        ))}
      </section>
      <section className="col-md-5">
        <h2>Decision history</h2>
        <button onClick={() => setQuery({})}>Live</button>
        <a
          download={id + ".json"}
          href={
            "data:application/json;charset=utf-8," +
            encodeURIComponent(JSON.stringify(events, null, 2))
          }
        >
          Export journal
        </a>
        {events.map((e) => (
          <div key={e.seq}>
            <button onClick={() => setQuery({ v: e.version })}>
              v{e.version}
            </button>
            {e.actor} / {e.command.action} {e.command.station}
          </div>
        ))}
      </section>
    </div>
  );
}
function Publication() {
  const { night, world, id, run } = useContext(Night);
  const [review, set] = useState(null);
  useEffect(() => {
    run(async () =>
      set(await api(`api/night/${id}/review?at=${night.version}`)),
    );
  }, [id, night.version]);
  if (!review) return <p>Preparing the publication…</p>;
  const top = review.ranking[0];
  return (
    <article className="paper">
      <small>
        Release {id} · v{night.version} · {world.model.version}
      </small>
      <h2>{night.phase === "Sealed" ? "Publication" : "Provisional draft"}</h2>
      <p className="statement">
        {review.verdict === "Inconclusive"
          ? `Inconclusive. No disk meets the support rule; ${top.id} leads at ${pct(top.p)}.`
          : `Within the ${review.ranking.length} candidate disks considered, ${top.id} (centre ${top.centre} km, radius ${top.radius} km) is supported with probability ${pct(top.p)}. This is a selection from a synthetic set, not a direct measurement of the radius.`}
      </p>
      <SkyMap world={world} ids={night.sites} h={top} />
      <h3>Supporting measurements</h3>
      <table>
        <thead>
          <tr>
            <th>Station</th>
            <th>Reading</th>
            <th>Local start, end (ms)</th>
            <th>Clock offset (ms)</th>
          </tr>
        </thead>
        <tbody>
          {night.reports.map((r) => (
            <tr key={r.station}>
              <td>{r.station}</td>
              <td>
                {r.kind} v{r.revision}
              </td>
              <td>{r.kind === "HIT" ? `${r.start}, ${r.end}` : "none"}</td>
              <td>{world.stations.find((x) => x.id === r.station).clock}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Remaining uncertainty</h3>
      <ul>
        {review.ranking.map((h) => (
          <li key={h.id}>
            {h.id}: {(100 * h.p).toFixed(3)}%
          </li>
        ))}
      </ul>
      <button className="no-print" onClick={() => window.print()}>
        Print
      </button>
    </article>
  );
}
function Desk({ role, logout }) {
  const { id } = useParams(),
    navigate = useNavigate();
  const [world, set] = useState(null),
    [msg, tell] = useState("");
  const { night, error, refresh } = useNight(id);
  async function run(fn) {
    try {
      tell("");
      await fn();
    } catch (e) {
      tell(e.message);
    }
  }
  useEffect(() => {
    localStorage.campaign = id;
    store.dispatch(selection.actions.set([]));
    run(async () => set(await api("api/sky")));
  }, []);
  const slot = "pending:" + role + ":" + id;
  const pending = sessionStorage.getItem(slot);
  const send = (body) =>
    run(async () => {
      sessionStorage.setItem(slot, JSON.stringify(body));
      try {
        await api("api/night/" + id, body);
        sessionStorage.removeItem(slot);
        await refresh();
      } catch (e) {
        if (e.status < 500) sessionStorage.removeItem(slot);
        throw e;
      }
    });
  const command = (body) =>
    send({ ...body, key: crypto.randomUUID(), version: night.version });
  return (
    <main className="container py-4">
      <header>
        <b>UMBRA / {role}</b>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigate("/c/" + e.target.campaign.value);
          }}
        >
          <input
            aria-label="Campaign"
            name="campaign"
            defaultValue={id}
            pattern="[a-z0-9\-]{1,40}"
            required
          />
          <button>Open</button>
        </form>
        <button onClick={logout}>Sign out</button>
      </header>
      <nav>
        {[
          ["", "Plan"],
          ["/capture", "Observe"],
          ["/evidence", "Reconstruct"],
          ["/publication", "Publication"],
        ].map(([path, title]) => (
          <NavLink key={path} to={"/c/" + id + path} end>
            {title}
          </NavLink>
        ))}
      </nav>
      {(msg || error) && (
        <p role="alert">
          {msg || error} <button onClick={refresh}>Refresh</button>
        </p>
      )}
      {pending && (
        <p role="status">
          A command is awaiting confirmation.{" "}
          <button onClick={() => send(JSON.parse(pending))}>
            Retry safely
          </button>
        </p>
      )}
      {world && night ? (
        <Night.Provider value={{ world, night, role, id, run, command }}>
          <p>
            {id} / {night.phase} / v{night.version} ·{" "}
            {night.sites.join(", ") || "No saved sites"}
          </p>
          <Routes>
            <Route path="/" element={<Planner />} />
            <Route path="capture" element={<Capture />} />
            <Route path="evidence" element={<Evidence />} />
            <Route path="publication" element={<Publication />} />
          </Routes>
        </Night.Provider>
      ) : (
        <p>Reading the sky…</p>
      )}
    </main>
  );
}
function Campaign(props) {
  const { id } = useParams();
  return <Desk key={id} {...props} />;
}
function App() {
  const [role, enter] = useState(sessionStorage.role);
  return role ? (
    <Routes>
      <Route
        path="/c/:id/*"
        element={
          <Campaign
            role={role}
            logout={() => {
              sessionStorage.clear();
              store.dispatch(selection.actions.set([]));
              enter("");
            }}
          />
        }
      />
      <Route
        path="*"
        element={
          <Navigate to={"/c/" + (localStorage.campaign || "eclipse")} replace />
        }
      />
    </Routes>
  ) : (
    <Login enter={enter} />
  );
}
createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <HashRouter>
      <App />
    </HashRouter>
  </Provider>,
);
