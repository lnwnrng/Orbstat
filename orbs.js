// All drawing coordinates are relative to a 200-unit dial.
const tau = Math.PI * 2;
const palettes = [
  [165, 188, 153],
  [209, 232, 190],
  [269, 247, 299],
  [33, 10, 47],
];
function paintOrb(g, light) {
  const c = g.canvas,
    ctx = c.getContext("2d");
  const size = Math.min(740, Math.round(c.clientWidth * Math.min(devicePixelRatio, 2)));
  if (!size) return;
  if (c.width !== size) c.width = c.height = size;
  const [h, deep, edge] = g.temp >= 85 ? [5, 345, 22] : palettes[g.id % 4];
  const color = (hue, l, a = 1) => "hsla(" + hue + ",100%," + l + "%," + a + ")";
  const stops = (grad, values) => {
    for (const [at, col] of values) grad.addColorStop(at, col);
    return grad;
  };
  const radial = (x, y, r, values) => stops(ctx.createRadialGradient(x, y, 0, x, y, r), values);
  const disc = (x, y, r, fill) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const arc = (r, start, end, col, width) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, start, end);
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ctx.setTransform(size / 272, 0, 0, size / 272, size / 2, size / 2);
  ctx.clearRect(-136, -136, 272, 272);
  const heat = g.temp / 90;
  disc(
    0,
    3,
    132,
    radial(0, 3, 132, [
      [0, "transparent"],
      [0.69, color(h, 49, 0.06 + 0.15 * heat)],
      [0.8, color(h, 50, 0.08 * heat)],
      [1, color(h, 48, 0)],
    ]),
  );
  disc(
    0,
    0,
    91,
    radial(
      0,
      -12,
      104,
      light
        ? [
            [0, "#fff"],
            [0.69, "#fff"],
            [0.88, color(h, 96)],
            [1, color(h, 84)],
          ]
        : [
            [0, "#06090f"],
            [0.62, color(deep, 6)],
            [0.88, color(h, 12)],
            [1, color(h, 29)],
          ],
    ),
  );
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 91, 0, tau);
  ctx.clip();
  const t = g.phase,
    amount = g.load / 100,
    fill = g.capacity ? Math.min(1, g.level / g.capacity) : 0;
  const level = 91 - 182 * fill,
    wave = (5 + amount * 12) * Math.sin(Math.PI * fill);
  // Two crossing currents. Each fine contour follows a slightly different phase.
  for (let k = 0; fill > 0 && k < 3; k++) {
    const yAt = (x, f) => {
      const p = t * (k === 1 ? -0.8 : 1) + k * 2.6 + g.id * 1.8;
      return (
        level +
        wave *
          (0.78 * Math.sin(x * 0.039 + p + f * 1.4) +
            0.35 * Math.sin(x * 0.065 - p * 0.72 + f * 2) +
            0.44 * Math.cos(x * 0.022 + p * 0.38 + f * 3)) +
        k * 4 +
        f * (15 + wave)
      );
    };
    const path = (f) => {
      ctx.beginPath();
      for (let x = -96; x <= 96; x += 4) ctx.lineTo(x, yAt(x, f));
    };
    path(0);
    ctx.lineTo(96, 96);
    ctx.lineTo(-96, 96);
    ctx.fillStyle = stops(
      ctx.createLinearGradient(0, level - wave, 0, 100),
      light
        ? [
            [0, color(k === 1 ? edge : h, 68, 0.62)],
            [0.36, color(h, 69, 0.48)],
            [0.8, color(deep, 60, 0.56)],
            [1, color(h, 49, 0.8)],
          ]
        : [
            [0, color(k === 1 ? edge : h, 56, 0.7)],
            [0.25, color(h, 39, 0.52)],
            [0.68, color(deep, 28, 0.65)],
            [1, color(h, 52, 0.9)],
          ],
    );
    ctx.fill();
    ctx.globalCompositeOperation = "lighter";
    for (let j = 0; j <= 21; j++) {
      path(j / 21);
      ctx.lineWidth = j === 0 ? 0.8 : 0.52;
      ctx.strokeStyle = color(k === 1 ? edge : h, 65, j === 0 ? 0.68 : 0.32 * (1 - j / 23));
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.globalCompositeOperation = "lighter";
  disc(
    0,
    0,
    92,
    radial(0, -8, 101, [
      [0, color(h, 40, 0)],
      [0.65, color(deep, 38, 0.04)],
      [0.88, color(h, 45, 0.22)],
      [0.96, color(edge, 55, 0.62)],
      [1, color(h, 80, 0.9)],
    ]),
  );
  // Flecks rise independently and fade at the surface.
  for (let i = 1; fill > 0 && i <= 135; i++) {
    const x = 89 * Math.sin(i * 432.12),
      f = (i * 0.618 + t * 0.03 * (1 + (i % 4))) % 1;
    const y = 96 - (100 - level) * f;
    disc(
      x,
      y,
      0.26 + (i % 9) * 0.068,
      color(i % 2 ? h : edge, 76, (0.25 + 0.48 * Math.sin(i * 974 + t) ** 2) * Math.sin(f * 3.14)),
    );
  }
  ctx.lineCap = "round";
  arc(89, 3.48, 4.52, color(h, 83, 0.42), 0.65);
  arc(90, -0.83, -0.14, color(h, 85, 0.35), 0.55);
  arc(90, 0.48, 2.5, color(h, 88, 0.65), 1.2);
  ctx.restore();
  disc(
    0,
    0,
    79,
    radial(
      0,
      0,
      79,
      light
        ? [
            [0, "#ffffffaa"],
            [0.45, "#ffffff77"],
            [1, "#ffffff00"],
          ]
        : [
            [0, "#02071199"],
            [0.48, "#05081466"],
            [1, "#00000000"],
          ],
    ),
  );
  arc(91, 0, tau, color(h, 72, 0.52), 0.7);
  arc(98, 0, tau, color(h, light ? 35 : 68, 0.24), 1.4);
  if (amount > 0) {
    const start = -tau / 4,
      end = start + amount * tau;
    // A rotating highlight passes through the measured arc without moving its endpoints.
    const flow = t * 1.35;
    const base = light ? 40 : 57;
    const ring = stops(ctx.createConicGradient(flow, 0, 0), [
      [0, color(h, base)],
      [0.17, color(deep, base)],
      [0.35, color(h, base + 5)],
      [0.44, color(edge, base + 19)],
      [0.47, color(h, light ? 68 : 94)],
      [0.53, color(h, base)],
      [0.74, color(edge, base + 4)],
      [0.92, color(h, base + 20)],
      [1, color(h, base)],
    ]);
    ctx.lineCap = "round";
    arc(98, start, end, color(h, 50, 0.11), 7);
    arc(98, start, end, ring, 2.85);
    // Soft filaments follow the current, tapering at both ends of the arc.
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      const count = Math.ceil(140 * amount);
      for (let j = 0; j <= count; j++) {
        const u = j / count,
          a = start + u * amount * tau;
        const r =
          98 +
          Math.sin(Math.PI * u) *
            (3.6 * Math.sin(3 * a - flow * 2 + i * 2.8) + 1.7 * Math.cos(5 * a - flow * 3 + i));
        ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
      }
      ctx.strokeStyle = ring;
      ctx.globalAlpha = i ? 0.42 : 0.7;
      ctx.lineWidth = i ? 0.68 : 0.94;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const x = 98 * Math.cos(end),
      y = 98 * Math.sin(end);
    const pulse = 12 + 2.5 * Math.sin(3 * t);
    disc(
      x,
      y,
      pulse,
      radial(x, y, pulse, [
        [0, color(h, light ? 38 : 70)],
        [1, color(h, 50, 0)],
      ]),
    );
    disc(x, y, 2.9, color(h, 94));
  }
}
