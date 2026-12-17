const $ = (id) => document.getElementById(id);
const paths = {
  server: "M4 3h16v7H4z M4 14h16v7H4z M7 6.5h1 M7 17.5h1",
  down: "m6 9 6 6 6-6",
  refresh: "M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5m-4 5a8 8 0 0 0 14 4l3-3m0 5v-5h-5",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4",
  moon: "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z",
  full: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  settings:
    "M10 2h4l.7 2.4 2.1 1.2 2.4-.6 2 3.5-1.8 1.8v3.4l1.8 1.8-2 3.5-2.4-.6-2.1 1.2L14 22h-4l-.7-2.4-2.1-1.2-2.4.6-2-3.5 1.8-1.8v-3.4L2.8 8.5l2-3.5 2.4.6 2.1-1.2Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13",
  activity: "M2 12h5l3-9 4 18 3-9h5",
  terminal: "m4 5 7 7-7 7m9 0h8",
  chip: "M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M2 9h3m-3 6h3m4 4v3m6-3v3m4-13h3m-3 6h3",
  temp: "M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0ZM12 10v8",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7Z",
  close: "M5 5l14 14M19 5 5 19",
};
const icon = (name) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' +
  paths[name] +
  '"/></svg>';
document.querySelectorAll("[data-icon]").forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
const colors = ["#36e7cb", "#589fff", "#b583ff", "#ffac51", "#fa7597", "#87cf56", "#4cdee8", "#efea77"];
const ink = (i) =>
  light
    ? ["#008676", "#1765d8", "#7832ba", "#b25306", "#a6254c", "#4d8121", "#167c8b", "#867600"][i % 8]
    : colors[i % 8];
let light = localStorage.theme === "light",
  paused = false,
  devices = [],
  historyData = [],
  pointer = null;
$("lang").value = localStorage.lang || "en";
$("motion").checked = localStorage.motion
  ? localStorage.motion === "true"
  : !matchMedia("(prefers-reduced-motion: reduce)").matches;
const tr = (en, zh) => ($("lang").value === "zh" ? zh : en);
const clock = (ms) => new Date(ms).toTimeString().slice(0, 8);
let generation = 0,
  page = 0,
  issue = "starting",
  pending;
const escapeText = (value) =>
  String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const memoryText = (value) =>
  value == null ? "—" : value < 1 ? Math.round(value * 1024) + " MiB" : value.toFixed(2) + " GiB";

function connection() {
  const errors = {
    starting: tr("Connecting…", "正在连接…"),
    empty: tr("No NVIDIA GPU detected", "未检测到 NVIDIA GPU"),
    timeout: tr("GPU sampling timed out", "GPU 采集超时"),
    offline: tr("Disconnected · retrying", "连接中断，正在重试"),
    file: tr(
      "Start python3 server.py and open http://127.0.0.1:8765/",
      "请运行 python3 server.py 并打开 http://127.0.0.1:8765/",
    ),
  };
  $("notice").textContent = issue ? errors[issue] || "NVML · " + issue : "";
  $("live").classList.toggle("paused", paused || !!issue);
  $("live").querySelector("span").textContent = paused
    ? tr("Paused", "已暂停")
    : issue
      ? "—"
      : tr("Live", "实时");
  document.body.classList.toggle("waiting", !devices.length);
}

async function poll() {
  if (paused || document.hidden) return;
  if (location.protocol === "file:") {
    issue = "file";
    connection();
    return;
  }
  const request = new AbortController();
  pending = request;
  const timeout = setTimeout(() => request.abort(), 5000);
  try {
    const since = historyData.at(-1)?.time || 0;
    const response = await fetch("/api/status?since=" + since + "&generation=" + generation, {
      signal: request.signal,
      headers: { "X-Orbstat": "1" },
      cache: "no-store",
    });
    const data = await response.json();
    if (pending !== request) return;
    if (data.error) {
      issue = data.error;
      connection();
      return;
    }
    if (!response.ok || !data.devices?.length) throw Error("Invalid GPU data");
    issue = null;
    $("host").textContent = data.host;
    const reset = generation !== data.generation || since > data.time;
    if (reset) {
      generation = data.generation;
      page = 0;
      historyData = [];
      devices = data.devices.map((g) => ({ ...g, phase: g.id * 1.5, visible: true }));
    } else {
      devices.forEach((g, i) => Object.assign(g, data.devices[i]));
    }
    historyData.push(...data.history);
    while (historyData[0]?.time < data.time - 3600000) historyData.shift();
    if (reset) init();
    else {
      connection();
      refresh();
    }
  } catch (error) {
    if (pending === request) {
      issue = "offline";
      connection();
      console.warn(error);
    }
  } finally {
    clearTimeout(timeout);
    if (pending === request) {
      pending = null;
      timer = setTimeout(poll, $("interval").value * 1000);
    }
  }
}
function showPage(index) {
  const pages = Math.ceil(devices.length / 4);
  page = (index + pages) % pages;
  $("pages").hidden = pages <= 1;
  $("pages").querySelector("span").textContent = page + 1 + "/" + pages;
  devices.forEach((g) => (g.el.hidden = Math.floor(g.id / 4) !== page));
  $("devices").style.setProperty("--columns", Math.min(4, devices.length - page * 4));
}
$("prev").onclick = () => {
  showPage(page - 1);
  refresh();
};
$("next").onclick = () => {
  showPage(page + 1);
  refresh();
};
function init() {
  pointer = null;
  $("devices").innerHTML = devices
    .map(
      (g) => `<article class="gpu" style="--color:${colors[g.id % 8]}">
 <div class="gauge"><canvas aria-hidden="true"></canvas><div class="value"><span></span><small>%</small></div></div>
 <div class="name"><b class="dot"></b>GPU ${g.id}<span>${escapeText(g.model)}</span></div>
 <div class="memory">${icon("chip")}<div class="used"></div><span>/ ${g.capacity?.toFixed(1) ?? "—"} GiB</span></div>
 <div class="stats">${icon("temp")}<span></span><b class="divider"></b>${icon("bolt")}<span></span></div></article>`,
    )
    .join("");
  devices.forEach((g, i) => {
    g.el = $("devices").children[i];
    g.canvas = g.el.querySelector("canvas");
    g.load = g.target ?? 0;
    g.level = g.mem ?? 0;
    g.velocity = 0;
  });
  $("legend").innerHTML = devices
    .map(
      (g) =>
        `<button aria-pressed="true"><b class="dot" style="color:${colors[g.id % 8]}"></b>GPU ${g.id}</button>`,
    )
    .join("");
  devices.forEach(
    (g, i) =>
      ($("legend").children[i].onclick = (e) => {
        g.visible = !g.visible;
        e.currentTarget.setAttribute("aria-pressed", g.visible);
        plot();
      }),
  );
  $("filter").innerHTML =
    '<option value="-1"></option>' +
    devices.map((g) => `<option value="${g.id}">GPU ${g.id}</option>`).join("");
  showPage(page);
  translate();
}
function table() {
  const rows = devices
    .filter((g) => $("filter").value == -1 || $("filter").value == g.id)
    .flatMap((g) =>
      g.tasks.map(
        ([pid, user, name, mem]) =>
          `<tr><td><span class="badge" style="color:${ink(g.id)}">${g.id}</span></td><td>${pid}</td><td>${escapeText(user)}</td><td>${escapeText(name)}</td><td>${memoryText(mem)}</td></tr>`,
      ),
    );
  $("total").textContent = rows.length;
  const partial = devices.some(
    (g) => g.incomplete && ($("filter").value == -1 || $("filter").value == g.id),
  );
  const message = partial
    ? tr("Some process data unavailable", "部分进程信息不可用")
    : rows.length
      ? ""
      : tr("No active processes", "没有活动进程");
  $("processes").innerHTML =
    rows.join("") + (message ? '<tr><td colspan="5">' + message + "</td></tr>" : "");
}
function refresh() {
  if (!devices.length) return;
  devices.forEach((g) => {
    g.el.querySelector(".value span").textContent =
      g.target == null ? "—" : animating() ? Math.round(g.load) : g.target;
    g.el.querySelector(".used").textContent =
      g.mem == null || g.mem < 1 ? memoryText(g.mem) : g.mem.toFixed(2);
    g.el.querySelector(".memory span").textContent = "/ " + (g.capacity?.toFixed(1) ?? "—") + " GiB";
    const [temp, power] = g.el.querySelectorAll(".stats span");
    temp.textContent = g.temp == null ? "—" : g.temp + "°C";
    temp.classList.toggle("hot", g.temp >= 85);
    power.textContent = g.watts == null ? "—" : g.watts + " W";
    if (!animating()) {
      g.load = g.target ?? 0;
      g.level = g.mem ?? 0;
      g.velocity = 0;
    }
    paintOrb(g, light);
  });
  table();
  $("stamp").textContent = tr("Last updated ", "最后更新 ") + clock(historyData.at(-1).time);
  plot();
}
function translate() {
  document.documentElement.lang = $("lang").value;
  document.documentElement.classList.toggle("light", light);
  document
    .querySelectorAll("[data-en]")
    .forEach((el) => (el.textContent = tr(el.dataset.en, el.dataset.zh)));
  $("count").textContent = devices.length + tr(" GPUs", " 张显卡");
  if ($("filter").options.length) $("filter").options[0].textContent = tr("All GPUs", "全部 GPU");
  Array.from($("range").options).forEach(
    (el, i) =>
      (el.textContent = tr(["5 min", "15 min", "1 hour"][i], ["5 分钟", "15 分钟", "1 小时"][i])),
  );
  $("theme").innerHTML = icon(light ? "moon" : "sun");
  const labels = {
    live: paused ? tr("Resume", "继续") : tr("Pause", "暂停"),
    theme: tr("Toggle theme", "切换主题"),
    full: tr("Fullscreen", "全屏"),
    settings: tr("Settings", "设置"),
    grid: tr("Orb view", "球形视图"),
    list: tr("List view", "列表视图"),
  };
  for (const [id, label] of Object.entries(labels)) {
    $(id).title = label;
    $(id).setAttribute("aria-label", label);
  }
  connection();
  refresh();
}
function plot() {
  const c = $("chart"),
    ctx = c.getContext("2d"),
    w = c.clientWidth,
    h = c.clientHeight,
    d = devicePixelRatio;
  if (!w || !h || !historyData.length) return;
  c.width = w * d;
  c.height = h * d;
  ctx.scale(d, d);
  const end = historyData.at(-1).time,
    span = +$("range").value * 1000;
  const left = 41,
    right = w - 17,
    bottom = h - 29;
  const x = (t) => right + ((t - end) / span) * (right - left),
    y = (v) => bottom - ((bottom - 11) * v) / 100;
  const text = light ? "#636b79" : "#8e96a4";
  ctx.font = "11px GeistMono, monospace";
  ctx.fillStyle = text;
  ctx.textAlign = "left";
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = light ? "#d6dce4" : "#292d35";
  for (let v = 0; v <= 100; v += 25) {
    ctx.fillText(v + "%", 0, y(v) + 4);
    ctx.beginPath();
    ctx.moveTo(left, y(v));
    ctx.lineTo(right, y(v));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.textAlign = "center";
  const ticks = w < 400 ? 3 : 5;
  for (let j = 0; j <= ticks; j++) {
    const t = end - (span * j) / ticks;
    ctx.fillText(j ? clock(t).slice(0, 5) : tr("Now", "现在"), x(t), h - 5);
  }
  const from = historyData.findIndex((a) => a.time >= end - span);
  const points = historyData.slice(from);
  let closest = points.at(-1);
  if (pointer !== null)
    for (const a of points)
      if (Math.abs(x(a.time) - pointer) < Math.abs(x(closest.time) - pointer)) closest = a;
  devices.forEach(({ id, visible }) => {
    if (!visible) return;
    ctx.beginPath();
    let previous = null;
    for (const a of points) {
      const v = a.loads[id];
      if (v == null) {
        previous = null;
        continue;
      }
      if (!previous || a.time - previous.time > 2500) ctx.moveTo(x(a.time), y(v));
      else ctx.lineTo(x(a.time), y(v));
      previous = a;
    }
    ctx.lineJoin = "round";
    ctx.strokeStyle = ink(id);
    ctx.lineWidth = 1.65;
    ctx.stroke();
    if (closest.loads[id] == null) return;
    ctx.beginPath();
    ctx.arc(x(closest.time), y(closest.loads[id]), 3, 0, tau);
    ctx.fillStyle = ink(id);
    ctx.fill();
  });
  const tip = $("tooltip");
  tip.hidden = pointer === null;
  if (!tip.hidden) {
    tip.innerHTML =
      clock(closest.time) +
      devices
        .filter((g) => g.visible)
        .map(
          (g) =>
            `<div style="color:${ink(g.id)}">GPU ${g.id}　${closest.loads[g.id] == null ? "—" : closest.loads[g.id] + "%"}</div>`,
        )
        .join("");
    tip.style.left = (pointer > w / 2 ? pointer - tip.offsetWidth - 10 : pointer + 10) + "px";
  }
}
let timer,
  last = 0;
function animating() {
  return !issue && !paused && $("motion").checked && !document.hidden;
}
function schedule() {
  clearTimeout(timer);
  pending?.abort();
  pending = null;
  poll();
}
function animate(now) {
  if (animating() && now - last >= 1000 / 30 - 1) {
    const dt = Math.min(0.08, (now - last) / 1000);
    last = now;
    devices.forEach((g) => {
      if (g.el.hidden || !g.canvas.clientWidth) return;
      if (!g.target && g.load < 0.01 && (g.mem ?? 0) < 0.01 && g.level < 0.01) return;
      g.phase += dt * (0.26 + g.load * 0.01);
      g.level += (g.mem - g.level) * (1 - Math.exp(-3 * dt));
      // Critically damped motion preserves velocity between samples.
      const target = g.target ?? 0;
      const offset = g.load - target;
      const decay = Math.exp(-6 * dt);
      const shift = (g.velocity + 6 * offset) * dt;
      g.load = target + (offset + shift) * decay;
      g.velocity = (g.velocity - 6 * shift) * decay;
      const value = g.el.querySelector(".value span");
      const label = g.target == null ? "—" : String(Math.round(g.load));
      if (value.textContent !== label) value.textContent = label;
      paintOrb(g, light);
    });
  }
  requestAnimationFrame(animate);
}
function view(compact) {
  $("devices").classList.toggle("compact", compact);
  $("grid").setAttribute("aria-pressed", !compact);
  $("list").setAttribute("aria-pressed", compact);
  refresh();
}
$("list").onclick = () => view(true);
$("grid").onclick = () => view(false);
$("theme").onclick = () => {
  light = !light;
  localStorage.theme = light ? "light" : "dark";
  translate();
};
$("settings").onclick = () => document.querySelector("dialog").showModal();
$("close").onclick = () => document.querySelector("dialog").close();
$("motion").onchange = () => {
  localStorage.motion = $("motion").checked;
  refresh();
};
$("lang").onchange = () => {
  localStorage.lang = $("lang").value;
  translate();
};

$("filter").onchange = table;
$("range").onchange = plot;
$("chart").onpointermove = (e) => {
  pointer = e.offsetX;
  plot();
};
$("chart").onpointerleave = () => {
  pointer = null;
  plot();
};
$("interval").onchange = schedule;
$("full").onclick = () =>
  document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
if (!document.fullscreenEnabled) $("full").style.display = "none";
$("live").onclick = () => {
  paused = !paused;

  schedule();
  translate();
};
document.onvisibilitychange = schedule;
document.querySelectorAll("nav button").forEach((button) => {
  button.onclick = () => {
    document.querySelector("main").dataset.page = button.dataset.page;
    document
      .querySelectorAll("nav button")
      .forEach((tab) => tab.setAttribute("aria-pressed", tab === button));
    refresh();
  };
});
window.onresize = refresh;
translate();
view(false);
schedule();
requestAnimationFrame(animate);
document.fonts.ready.then(refresh);
