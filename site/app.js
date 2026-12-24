import { drawChart } from "./chart.js";

// ---------- 1. small helpers ----------
const $ = (id) => document.getElementById(id);
const page = $("page"), root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const money = (x) => x.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (t) => new Date(t + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const safe = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);   // text from the database is never code
const percent = (x) => `<span class="${x >= 0 ? "up" : "down"}">${x >= 0 ? "▲" : "▼"} ${Math.abs(x).toFixed(2)}%</span>`;
const signed = (x) => `${x >= 0 ? "+" : ""}${x.toFixed(1)}%`;
const average = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const COLORS = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)"];

// ---------- 2. light and dark mode ----------
function setTheme(theme) {
  root.dataset.theme = theme;
  $("theme").setAttribute("aria-checked", theme === "light");
}
$("theme").onclick = () => {
  setTheme(root.dataset.theme === "dark" ? "light" : "dark");
  localStorage.setItem("theme", root.dataset.theme);
};
setTheme(root.dataset.theme);

// ---------- 3. the data that the pipeline made ----------
const data = await fetch("data.json", { cache: "no-cache" }).then((r) => r.json())
  .catch(() => { page.innerHTML = "<p>Prices could not be loaded. Please try again in a few minutes.</p>"; });
const DAYS = data.dates.length;
for (const s of [data.index, ...data.stocks]) {
  s.id = s.symbol.toLowerCase().replace(/[^a-z0-9]/g, "");
  s.close = s.prices.map((p) => p && p[3]);
  s.now = s.close[s.last];
  s.change = (s.now / s.close[s.last - 1] - 1) * 100;
}
const stocks = data.stocks, index = data.index;
const today = stocks.filter((s) => s.last === DAYS - 1);          // stocks with a price on the newest day
const sectors = [...new Set(stocks.map((s) => s.sector))].map((name) => {
  const list = stocks.filter((s) => s.sector === name);
  return { name, id: name.toLowerCase(), list, change: average(list.map((s) => s.change)) };
}).sort((a, b) => b.change - a.change);

const updated = new Date(data.updated).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) + " IST"; $("asof").textContent = day(data.dates[DAYS - 1]);
$("foot").textContent = `Data check: ${data.message}. Updated ${updated}. Prices from Yahoo Finance (unofficial) can be some minutes late. For learning, not investment advice.`;

const running = [index, ...stocks].map((s) => `<a href="#${s === index ? "home" : `stock-${s.id}`}"><b>${safe(s.name)}</b> ${money(s.now)} ${percent(s.change)}</a>`).join(""); $("ticker").innerHTML = `<div>${running}${running.replaceAll("<a ", `<a tabindex="-1" aria-hidden="true" `)}</div>`; // ---------- 4. parts used on several pages ----------
const RANGES = { "1M": 21, "3M": 63, "6M": 126, "1Y": 250 };
const lastDays = (range) => Math.min(RANGES[range], DAYS);

// a row of buttons where one is chosen
function choice(box, names, chosen, action) {
  box.className = "choice";
  box.innerHTML = names.map((n) => `<button aria-pressed="${n === chosen}">${n}</button>`).join("");
  [...box.children].forEach((b, i) => b.onclick = () => {
    for (const other of box.children) other.setAttribute("aria-pressed", other === b);
    action(names[i]);
  });
}

// count up to a price
let counting = 0;
function countTo(element, end) {
  const start = performance.now(), id = ++counting;
  (function frame(time) {
    if (id !== counting) return;                     // a newer number has taken over
    const t = calm ? 1 : Math.min(Math.max(time - start, 0) / 900, 1);
    element.textContent = money(end * (1 - (1 - t) ** 3));
    if (t < 1) requestAnimationFrame(frame);
  })(start);
}

// the big price above a chart: today's price, or the day under the finger
function priceReader(s, first) {
  return (i) => {
    counting++;
    const value = i === null ? s.now : s.close[first + i];
    $("price").textContent = value == null ? "No price" : money(value);
    $("change").innerHTML = i === null ? `${percent(s.change)} <span class="soft">on ${day(data.dates[s.last])}</span>`
      : `<span class="soft">${day(data.dates[first + i])}</span>`;
  };
}

function spark(s) {
  const v = s.close.slice(-40).filter((c) => c != null), low = Math.min(...v), high = Math.max(...v);
  const line = v.map((c, i) => `${(1 + (i / (v.length - 1)) * 82).toFixed(1)} ${(30 - ((c - low) / (high - low || 1)) * 27).toFixed(1)}`).join("L");
  return `<svg viewBox="0 0 84 32" aria-hidden="true"><path d="M${line}" fill="none" stroke="var(--${s.change >= 0 ? "up" : "down"})" stroke-width="2"/></svg>`;
}
const row = (s) => `<a class="row" href="#stock-${s.id}"><div><b>${safe(s.name)}</b><small>${safe(s.sector)}</small></div>
  ${spark(s)}<div>${money(s.now)}<br>${percent(s.change)}</div></a>`;

// every stock starts at 100, so a cheap and an expensive stock can be compared
function growth(s, first) {
  const start = s.close.slice(first).find((c) => c != null);
  return s.close.slice(first).map((c) => c == null ? null : (c / start) * 100);
}
function movingAverage(values, n) {
  return values.map((_, i) => i < n - 1 || values[i - n + 1] == null ? null : average(values.slice(i - n + 1, i + 1)));
}

function dayTable(s) { const days = [s.last, s.last - 1], move = (d) => (s.close[d] / s.close[d - 1] - 1) * 100, half = s.prices.slice(-126).filter(Boolean); const rows = [["Open", (d) => money(s.prices[d][0])], ["High", (d) => money(s.prices[d][1])], ["Low", (d) => money(s.prices[d][2])], ["Close", (d) => money(s.close[d])], ["Previous close", (d) => money(s.close[d - 1])], ["Change", (d) => percent(move(d))]]; if (s.volume && s.volume_before) rows.push(["Volume", (d) => (d === s.last ? s.volume : s.volume_before).toLocaleString("en-IN")]); return `<table style="margin:0;font-variant-numeric:tabular-nums"><tr><th>Prices</th>${days.map((d) => `<th style="text-align:right">${day(data.dates[d])}</th>`).join("")}</tr>${rows.map(([name, value]) => `<tr><td class="soft">${name}</td>${days.map((d, i) => `<td style="text-align:right${i ? "" : ";font-weight:600"}">${value(d)}</td>`).join("")}</tr>`).join("")}</table> <p class="soft" style="font-size:14px">6-month high ${money(Math.max(...half.map((p) => p[1])))}, low ${money(Math.min(...half.map((p) => p[2])))}</p>`; } // ---------- 5. page: Home ----------
let homeRange = "6M", picked = null;
function homePage() {
  const rose = today.filter((s) => s.change >= 0).length, best = [...today].sort((a, b) => b.change - a.change);
    page.innerHTML = `<h1 style="margin:0">Market overview</h1><p class="soft" style="margin:6px 0 24px">NIFTY 50 and ${stocks.length} major Indian companies at a glance<br>Last updated: <b>${updated}</b></p><h2 style="font-size:20px;margin:0">NIFTY 50</h2><div class="price" id="price"></div><p id="change"></p>
    <div class="tools"><div id="range"></div></div><svg class="chart" id="chart" role="img" aria-label="NIFTY 50 chart"></svg><div style="max-width:560px;margin-top:32px">${dayTable(index)}</div>
    <h2>${rose} ${rose === 1 ? "stock" : "stocks"} rise, ${today.length - rose} fall</h2>
    <p class="soft">Each dot is one company, placed by its change. Tap a dot.</p>
    <div class="picked" id="picked" aria-live="polite"></div><svg id="map" role="group" aria-label="Market map"></svg>
    <div class="two"><div><h2>Top gainers</h2>${best.filter((s) => s.change > 0).slice(0, 4).map(row).join("") || "No stock is up today."}</div>
    <div><h2>Top losers</h2>${best.filter((s) => s.change < 0).slice(-4).reverse().map(row).join("") || "No stock is down today."}</div></div>`;
  const draw = () => {
    const first = DAYS - lastDays(homeRange), read = priceReader(index, first);
    read(null);
    drawChart($("chart"), [{ values: index.close.slice(first), color: "var(--main)" }], { dates: data.dates.slice(first), read, fill: true });
  };
  choice($("range"), Object.keys(RANGES), homeRange, (r) => { homeRange = r; draw(); });
  draw();
  countTo($("price"), index.now);
  picked = picked || best[0];
  marketMap();
}

function marketMap() {
  const svg = $("map"), width = svg.clientWidth, r = width < 600 ? 13 : 20;
  const low = Math.min(-1, ...today.map((s) => s.change)) - 0.3, high = Math.max(1, ...today.map((s) => s.change)) + 0.3;
  const x = (c) => r + 4 + ((c - low) / (high - low)) * (width - 2 * r - 8);
  // put each dot at its change, then move it up or down until it touches no other dot
  const dots = [];
  for (const s of [...today].sort((a, b) => Math.abs(a.change) - Math.abs(b.change))) {
    let y = 0, tries = 0;
    while (dots.some((d) => Math.hypot(d.x - x(s.change), d.y - y) < 2 * r + 3)) {
      tries++;
      y = (tries % 2 ? 1 : -1) * Math.ceil(tries / 2) * 4;
    }
    dots.push({ s, x: x(s.change), y });
  }
  const middle = Math.max(50, ...dots.map((d) => Math.abs(d.y) + r)) + 8, height = 2 * middle + 26;
  const step = [1, 2, 5, 10, 20].find((n) => (high - low) / n <= 6) || 50, marks = [];
  for (let c = Math.ceil(low / step) * step; c <= high; c += step) marks.push(c || 0);
  svg.style.height = `${height}px`;
  svg.innerHTML = marks.map((c) => `<path d="M${x(c)} 0V${height - 24}" stroke="var(--line)" ${c ? 'stroke-dasharray="3 5"' : ""}/>
      <text x="${x(c)}" y="${height - 5}" text-anchor="middle">${c > 0 ? "+" : ""}${c}%</text>`).join("") +
    dots.map((d, i) => `<g class="dot" tabindex="0" role="button" data-id="${d.s.id}" aria-label="${safe(d.s.name)} ${d.s.change.toFixed(2)}%">
      <circle cx="${d.x}" cy="${middle + d.y}" r="${r}" style="animation-delay:${i * 18}ms" fill="var(--${d.s.change >= 0 ? "up" : "down"})"
      fill-opacity="${0.45 + Math.min(0.55, Math.abs(d.s.change) / 3)}"/></g>`).join("");
  const pick = (id) => {
    picked = stocks.find((s) => s.id === id);
    for (const d of svg.querySelectorAll(".dot")) d.classList.toggle("on", d.dataset.id === id);
    $("picked").innerHTML = `<b>${safe(picked.name)}</b><span>${money(picked.now)}</span>${percent(picked.change)}<a href="#stock-${id}">Open stock</a>`;
  };
  svg.onclick = svg.onpointerover = (e) => { const d = e.target.closest(".dot"); if (d) pick(d.dataset.id); };
  svg.onkeydown = (e) => { const d = e.target.closest(".dot"); if (d && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); pick(d.dataset.id); } };
  pick(picked.id);
}

// ---------- 6. page: Sectors ----------
let sectorName = null, sectorRange = "3M";
function sectorsPage() {
  const most = Math.max(...sectors.map((s) => Math.abs(s.change)), 0.5);
  page.innerHTML = `<h1>${safe(sectors[0].name)} is the strongest sector, ${safe(sectors.at(-1).name)} the weakest</h1>
    <div id="sectors">${sectors.map((s) => `<button class="sector" data-name="${safe(s.name)}"><span>${safe(s.name)}</span>
      <span class="track"><i style="width:${(Math.abs(s.change) / most) * 50}%;${s.change >= 0 ? "left" : "right"}:50%;background:var(--${s.change >= 0 ? "up" : "down"})"></i></span>
      ${percent(s.change)}</button>`).join("")}</div>
    <h2 id="title"></h2><p id="when" class="soft"></p><div class="tools"><div id="range"></div></div>
    <svg class="chart" id="chart" role="img" aria-label="Growth of every stock in the sector"></svg><div class="two" id="list" style="margin-top:20px"></div>`;
  const draw = () => {
    const sector = sectors.find((s) => s.name === sectorName), first = DAYS - lastDays(sectorRange);
    for (const b of $("sectors").children) b.setAttribute("aria-pressed", b.dataset.name === sectorName);
    $("title").textContent = `${sectorName}: how each stock grew`;
    const lines = sector.list.map((s, i) => ({ values: growth(s, first), color: COLORS[i % 6] }));
    $("list").innerHTML = sector.list.map((s, i) => `<a class="row" href="#stock-${s.id}" style="grid-template-columns:minmax(0,1fr) 78px 96px">
      <b><i class="key" style="background:${COLORS[i % 6]}"></i>${safe(s.name)}</b><span class="grew"></span><div>${percent(s.change)}</div></a>`).join("");
    const read = (i) => {
      const at = i === null ? lines[0].values.length - 1 : i;
      $("when").textContent = i === null ? "Every stock starts at 100. Touch the chart to read any day." : `Growth up to ${day(data.dates[first + i])}`;
      document.querySelectorAll(".grew").forEach((e, k) => { const v = lines[k].values[at]; e.textContent = v == null ? "" : signed(v - 100); });
    };
    read(null);
    drawChart($("chart"), lines, { dates: data.dates.slice(first), read });
  };
  sectorName = sectorName || sectors.reduce((a, b) => b.list.length > a.list.length ? b : a).name;
  $("sectors").onclick = (e) => { const b = e.target.closest("button"); if (b) { sectorName = b.dataset.name; draw(); } };
  choice($("range"), Object.keys(RANGES), sectorRange, (r) => { sectorRange = r; draw(); });
  draw();
}

// ---------- 7. pages: Stocks and one stock ----------
let search = "", order = "name";
function stocksPage() {
  page.innerHTML = `<h1>All ${stocks.length} stocks</h1><div class="find">
    <input id="search" type="search" placeholder="Search a company or sector" aria-label="Search">
    <select id="order" aria-label="Sort by"><option value="name">Name</option><option value="up">Biggest rise</option><option value="down">Biggest fall</option></select>
    </div><div class="two" id="list"></div>`;
  const list = () => {
    const found = stocks.filter((s) => `${s.name} ${s.symbol} ${s.sector}`.toLowerCase().includes(search.trim().toLowerCase()));
    if (order === "name") found.sort((a, b) => a.name.localeCompare(b.name));
    else found.sort((a, b) => order === "up" ? b.change - a.change : a.change - b.change);
    $("list").innerHTML = found.map(row).join("") || `<p class="soft">No company found. Try another name.</p>`;
  };
  $("search").value = search; $("order").value = order;
  $("search").oninput = (e) => { search = e.target.value; list(); };
  $("order").onchange = (e) => { order = e.target.value; list(); };
  list();
}

let stockRange = "3M", stockType = "Candles";
function stockPage(s) {
  const ma7 = movingAverage(s.close, 7), ma30 = movingAverage(s.close, 30), a = ma7[s.last], b = ma30[s.last];
  const trend = s.now > b && a > b ? "Uptrend" : s.now < b && a < b ? "Downtrend" : "Sideways";
  const year = s.close.filter((c) => c != null), low = Math.min(...year), high = Math.max(...year), place = ((s.now - low) / (high - low || 1)) * 100;
  page.innerHTML = `<a class="soft" href="#stocks">All stocks</a><h1 style="margin:10px 0 0">${safe(s.name)}</h1><p class="soft">${safe(s.sector)}, ${safe(s.symbol)}</p>
    <div class="price" id="price"></div><p id="change"></p><div class="tools"><div id="range"></div><div id="type"></div></div>
    <svg class="chart" id="chart" role="img" aria-label="${safe(s.name)} chart"></svg><p class="soft" style="margin-top:8px">Dashed line: average of the last 30 trading days.</p>
    <div class="three" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr))"><div>${dayTable(s)}</div><div><b>Trend label</b><div class="big ${trend === "Uptrend" ? "up" : trend === "Downtrend" ? "down" : ""}">${trend}</div>
      <p>${trend === "Sideways" ? "The price and its 7-day average do not agree." : `The price and its 7-day average are both ${trend === "Uptrend" ? "above" : "below"} the 30-day average.`}
      <a href="#how">Our test found no advantage in the uptrend label.</a></p></div>
    <div><b>One-year range</b><div class="big">${place.toFixed(0)}% of the way up</div><div class="meter"><i style="left:calc(${place}% - 2px)"></i></div>
      <div class="ends soft"><span>Low ${money(low)}</span><span>High ${money(high)}</span></div></div>
    <div><b>What if I had invested?</b><div class="big" id="worth"></div><label for="amount">Amount <b id="amountText"></b></label>
      <input id="amount" type="range" min="5000" max="100000" step="5000" value="25000"><label for="months">Bought <b id="monthsText"></b></label>
      <input id="months" type="range" min="1" max="11" value="3"></div></div>`;
  const draw = () => {
    const first = DAYS - lastDays(stockRange), read = priceReader(s, first);
    read(null);
    drawChart($("chart"), [{ values: s.close.slice(first), color: "var(--main)" }, { values: ma30.slice(first), color: "var(--soft)", dashed: true }],
      { dates: data.dates.slice(first), read, candles: stockType === "Candles" ? s.prices.slice(first) : null, fill: stockType === "Line" });
  };
  choice($("range"), Object.keys(RANGES), stockRange, (r) => { stockRange = r; draw(); });
  choice($("type"), ["Candles", "Line"], stockType, (t) => { stockType = t; draw(); });
  const invest = () => {
    const amount = Number($("amount").value), months = Number($("months").value), then = s.close[DAYS - 1 - months * 21];
    $("amountText").textContent = `₹${amount.toLocaleString("en-IN")}`;
    $("monthsText").textContent = `${months} ${months === 1 ? "month" : "months"} ago`;
    $("worth").innerHTML = then ? `₹${Math.round((amount * s.now) / then).toLocaleString("en-IN")} <span style="font-size:17px">${percent((s.now / then - 1) * 100)}</span>` : "Not enough history";
  };
  $("amount").oninput = $("months").oninput = invest;
  invest(); draw();
  countTo($("price"), s.now);
}

// ---------- 8. page: Compare ----------
let one = stocks[0].id, two = stocks[1].id, compareRange = "6M";
function comparePage() {
  const options = (chosen) => stocks.map((s) => `<option value="${s.id}" ${s.id === chosen ? "selected" : ""}>${safe(s.name)}</option>`).join("");
  page.innerHTML = `<h1 id="title"></h1><div class="pair"><label>First<select id="one">${options(one)}</select></label><label>Second<select id="two">${options(two)}</select></label></div>
    <div class="tools"><div id="range"></div></div><p id="when" style="min-height:52px"></p><svg class="chart" id="chart" role="img" aria-label="Growth of both stocks"></svg><table id="facts"></table>`;
  const draw = () => {
    const pair = [one, two].map((id) => stocks.find((s) => s.id === id)), first = DAYS - lastDays(compareRange);
    const lines = pair.map((s, i) => ({ values: growth(s, first), color: COLORS[i] }));
    const facts = lines.map((l) => {
      const v = l.values.filter((c) => c != null), moves = v.slice(1).map((c, i) => c / v[i] - 1), mean = average(moves);
      let top = v[0], fall = 0;
      for (const c of v) { top = Math.max(top, c); fall = Math.min(fall, c / top - 1); }
      return { grew: v.at(-1) - 100, swing: Math.sqrt(moves.reduce((t, m) => t + (m - mean) ** 2, 0) / (moves.length - 1)) * Math.sqrt(252) * 100, fall: fall * 100 };
    });
    const names = pair.map((s, i) => `<b style="color:${COLORS[i]}">${safe(s.name)}</b>`), gap = facts[0].grew - facts[1].grew;
    $("title").textContent = one === two ? "Choose two different stocks" : Math.abs(gap) < 0.05 ? "Both grew the same" : `${pair[gap > 0 ? 0 : 1].name} did better by ${Math.abs(gap).toFixed(1)} points`;
    const read = (i) => {
      $("when").innerHTML = i === null ? `${names.join(" and ")} both start at 100. Touch the chart to read any day.`
        : `${day(data.dates[first + i])}: ${names.map((n, k) => `${n} ${lines[k].values[i] == null ? "no price" : signed(lines[k].values[i] - 100)}`).join(", ")}`;
    };
    read(null);
    drawChart($("chart"), lines, { dates: data.dates.slice(first), read });
    $("facts").innerHTML = `<tr><th></th><th>${names[0]}</th><th>${names[1]}</th></tr>` + [["Growth", "grew"], ["Yearly swing (risk)", "swing"], ["Biggest fall from a peak", "fall"]]
      .map(([label, key]) => `<tr><td>${label}</td>${facts.map((f) => `<td>${key === "swing" ? f[key].toFixed(0) + "%" : signed(f[key])}</td>`).join("")}</tr>`).join("");
  };
  $("one").onchange = (e) => { one = e.target.value; draw(); };
  $("two").onchange = (e) => { two = e.target.value; draw(); };
  choice($("range"), Object.keys(RANGES), compareRange, (r) => { compareRange = r; draw(); });
  draw();
}

// ---------- 9. page: How it works ----------
function howPage() {
  const steps = [["Collect", "Download daily prices, and repair a missing day from hourly prices."], ["Clean", "Remove duplicate, empty, zero and holiday rows."],
    ["Store", "Add or update in PostgreSQL. Prices are never deleted."], ["Check", "Look for gaps in the last 5 market days."], ["Show", "Write one data file and put this website online."]];
  const e = data.experiment, time = (t) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  page.innerHTML = `<h1>From market prices to this page, without anyone pressing a button</h1>
    <ol class="flow">${steps.map(([name, text], i) => `<li style="--n:${i}"><b>${name}</b><p class="soft">${text}</p></li>`).join("")}</ol>
    <h2>Does the uptrend label work?</h2><p>${e.uptrend}% of uptrend days were followed by a higher price ${e.hold} trading days later. For all days it was ${e.normal}%.</p>
    <div style="margin-top:18px">${[["Uptrend days", e.uptrend], ["All days", e.normal]].map(([n, v]) => `${n}: ${v}%<div class="bar" style="width:${v}%"></div>`).join("")}</div>
    <p class="soft">Tested on ${e.all_days.toLocaleString("en-IN")} days from ${stocks.length} companies. Nearby days overlap, so a small gap is not proof of anything.</p>
    <h2>Last runs of the pipeline</h2><div class="scroll"><table style="margin:0"><tr><th>Time (IST)</th><th>Result</th><th>Rows</th><th>Message</th></tr>
    ${(data.runs || []).map((r) => `<tr><td>${time(r.time)}</td><td class="${r.status === "Success" ? "up" : "down"}">${safe(r.status)}</td><td>${r.rows.toLocaleString("en-IN")}</td><td>${safe(r.message)}</td></tr>`).join("")}</table></div>`;
}

// ---------- 10. show the page named in the address, such as #compare or #stock-tcs ----------
function open() {
  const name = location.hash.slice(1) || "home", stock = name.startsWith("stock-") && stocks.find((s) => s.id === name.slice(6));
  const pages = { home: homePage, sectors: sectorsPage, stocks: stocksPage, compare: comparePage, how: howPage };
  counting++;
  if (stock) stockPage(stock); else (pages[name] || homePage)();
  const tab = stock ? "stocks" : pages[name] ? name : "home";
  for (const a of document.querySelectorAll("nav a")) a.hash === `#${tab}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
}
addEventListener("hashchange", () => {
  open();
  scrollTo(0, 0);
  if (!calm) { page.style.animation = "none"; page.offsetWidth; page.style.animation = ""; }   // play the entrance again
});
let oldWidth = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === oldWidth) return;               // a phone changes its height while scrolling
  oldWidth = innerWidth;
  open();
});
open();