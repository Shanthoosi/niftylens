const $ = (id) => document.getElementById(id);
const money = (x) => x.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (text) => new Date(text + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Light and dark mode. The choice is remembered on this device
const root = document.documentElement;
function setTheme(theme) {
  root.dataset.theme = theme;
  $("theme").setAttribute("aria-checked", theme === "light");
}
$("theme").onclick = () => {
  setTheme(root.dataset.theme === "dark" ? "light" : "dark");
  localStorage.setItem("theme", root.dataset.theme);
};
setTheme(root.dataset.theme);

// 1. Load the data that the pipeline made
const data = await (await fetch("data.json", { cache: "no-cache" })).json();
const all = [data.index, ...data.stocks];
for (const s of all) {
  s.close = s.prices.map((p) => p && p[3]);
  s.now = s.close[s.last];
  s.change = (s.now / s.close[s.last - 1] - 1) * 100;
}

// 2. Small helpers
function changeText(x) {
  const span = document.createElement("span");
  span.className = x >= 0 ? "up" : "down";
  span.textContent = `${x >= 0 ? "▲" : "▼"} ${Math.abs(x).toFixed(2)}%`;
  return span;
}

let counting = 0;
function countTo(end) {
  const start = performance.now(), id = ++counting;
  function frame(time) {
    if (id !== counting) return;                       // a newer number has taken over
    const t = calm ? 1 : Math.min(Math.max(time - start, 0) / 900, 1);
    $("price").textContent = money(end * (1 - (1 - t) ** 3));
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// 3. Draw one stock and let the visitor touch the line
function show(stock) {
  const first = Math.max(stock.close.findIndex((c) => c !== null), stock.close.length - 126);
  const values = stock.close.slice(first);
  const width = $("chart").clientWidth, height = 300;
  const low = Math.min(...values), high = Math.max(...values);
  const x = (i) => (i / (values.length - 1)) * width;
  const y = (v) => 20 + ((high - v) / (high - low || 1)) * (height - 40);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("");
  $("chart").innerHTML =
    `<path class="draw" pathLength="1" d="${line}"/><circle id="dot" r="7" fill="var(--ink)" cx="-20"/>`;

  function rest() {
    counting++;
    $("dot").setAttribute("cx", -20);
    $("price").textContent = money(stock.now);
    $("change").replaceChildren(changeText(stock.change), ` on ${day(data.dates[stock.last])}`);
  }
  $("chart").onpointermove = $("chart").onpointerdown = (event) => {
    const left = $("chart").getBoundingClientRect().left;
    const i = Math.round(((event.clientX - left) / width) * (values.length - 1));
    if (i < 0 || i >= values.length) return;
    counting++;
    $("dot").setAttribute("cx", x(i));
    $("dot").setAttribute("cy", y(values[i]));
    $("price").textContent = money(values[i]);
    $("change").textContent = day(data.dates[first + i]);
  };
  $("chart").onpointerleave = rest;

  $("name").textContent = stock.name;
  rest();
  countTo(stock.now);
  for (const b of $("stocks").children) b.setAttribute("aria-pressed", b.stock === stock);
}

// 4. One button for each stock
all.forEach((stock, i) => {
  const button = document.createElement("button");
  const name = document.createElement("b"), price = document.createElement("span");
  name.textContent = stock.name;
  price.textContent = money(stock.now);
  button.append(name, price, changeText(stock.change));
  button.style.animationDelay = `${i * 40}ms`;
  button.stock = stock;
  button.onclick = () => { show(stock); scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); };
  $("stocks").append(button);
});

// 5. Words, experiment and data status
const rose = data.stocks.filter((s) => s.change >= 0).length;
$("mood").textContent = `${rose} ${rose === 1 ? "stock" : "stocks"} rose, ${data.stocks.length - rose} fell`;
$("asof").textContent = day(data.dates.at(-1));
$("status").textContent = `Data check: ${data.message}. Yahoo Finance prices (unofficial). For learning, not investment advice.`;

const e = data.experiment;
$("result").textContent = `${e.uptrend}% of uptrend days were followed by a higher price ${e.hold} trading days later. For all days it was ${e.normal}%.`;
for (const [label, value] of [["Uptrend days", e.uptrend], ["All days", e.normal]]) {
  const bar = document.createElement("div");
  bar.className = "bar";
  bar.style.width = `${value}%`;
  $("bars").append(`${label}: ${value}%`, bar);
}

show(data.index);
let oldWidth = innerWidth;
addEventListener("resize", () => {
  if (innerWidth === oldWidth) return;   // a phone changes its height while scrolling
  oldWidth = innerWidth;
  show(all.find((s) => s.name === $("name").textContent));
});