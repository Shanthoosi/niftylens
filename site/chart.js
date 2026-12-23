// Draws a chart that the visitor can touch.
// lines   = [{ values, color, dashed }]   every list has one value for each date
// options = { dates, read, candles, fill, digits }
const niceDay = (t) => new Date(t + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export function drawChart(svg, lines, { dates, read, candles, fill, digits = 0 }) {
  const width = svg.clientWidth, height = svg.clientHeight;
  const right = 62, bottom = 28, n = dates.length;

  // 1. Find the lowest and highest value
  const numbers = lines.flatMap((l) => l.values).concat((candles || []).flatMap((c) => c ? [c[1], c[2]] : []))
    .filter((v) => v != null);
  const low = Math.min(...numbers), high = Math.max(...numbers);

  // 2. Turn a day into an x position, and a price into a y position
  const x = (i) => (i / (n - 1)) * (width - right);
  const y = (v) => 14 + ((high - v) / (high - low || 1)) * (height - bottom - 24);
  const path = (values) => {
    let text = "";
    values.forEach((v, i) => { if (v != null) text += `${text ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; });
    return text;
  };

  // 3. Grid lines and labels
  const number = (v) => v.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  let out = [high, (high + low) / 2, low].map((v) =>
    `<path d="M0 ${y(v)}H${width - right}" stroke="var(--line)"/><text x="${width - right + 8}" y="${y(v) + 4}">${number(v)}</text>`).join("");
  out += `<text x="0" y="${height - 6}">${niceDay(dates[0])}</text>
    <text x="${width - right}" y="${height - 6}" text-anchor="end">${niceDay(dates[n - 1])}</text>`;

  // 4. A soft area under the first line
  if (fill) {
    out += `<defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="var(--down)" stop-opacity=".35"/>
      <stop offset="1" stop-color="var(--down)" stop-opacity="0"/></linearGradient></defs>
      <path class="fade" d="${path(lines[0].values)}L${x(n - 1)} ${height - bottom}L${x(lines[0].values.findIndex((v) => v != null))} ${height - bottom}Z" fill="url(#area)"/>`;
  }

  // 5. Candles, or simple lines
  if (candles) {
    const w = Math.max(1.5, ((width - right) / n) * 0.6);
    out += `<g class="fade">` + candles.map((c, i) => {
      if (!c) return "";
      const [open, top, floor, close] = c, color = close >= open ? "var(--up)" : "var(--down)";
      return `<path d="M${x(i)} ${y(top)}V${y(floor)}" stroke="${color}"/><rect x="${x(i) - w / 2}" y="${y(Math.max(open, close))}"
        width="${w}" height="${Math.max(1, Math.abs(y(open) - y(close)))}" fill="${color}"/>`;
    }).join("") + "</g>";
  }
  lines.forEach((l, i) => {
    if (candles && i === 0) return;       // the candles already show this line
    out += `<path d="${path(l.values)}" fill="none" stroke="${l.color}" stroke-width="2.5" stroke-linejoin="round"
      ${l.dashed ? 'stroke-dasharray="5 5" class="fade"' : 'class="draw" pathLength="1"'}/>`;
  });
  svg.innerHTML = out + `<g></g>`;

  // 6. Follow the finger or the mouse
  const cursor = svg.lastElementChild;
  svg.onpointermove = svg.onpointerdown = (event) => {
    const left = svg.getBoundingClientRect().left;
    const i = Math.max(0, Math.min(n - 1, Math.round(((event.clientX - left) / (width - right)) * (n - 1))));
    cursor.innerHTML = `<path d="M${x(i)} 0V${height - bottom}" stroke="var(--ink)" stroke-opacity=".5"/>` +
      lines.filter((l) => !l.dashed && l.values[i] != null).map((l) =>
        `<circle cx="${x(i)}" cy="${y(l.values[i])}" r="6" fill="${l.color}" stroke="var(--bg)" stroke-width="2"/>`).join("");
    read(i);
  };
  svg.onpointerleave = () => { cursor.innerHTML = ""; read(null); };
}