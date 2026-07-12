const COLORS = {
  ink: "#10263f",
  muted: "#6c7a89",
  grid: "#dce4e8",
  original: "#d95d39",
  scenario: "#087f73",
  cyan: "#1794a5",
  gold: "#d7a33d",
  violet: "#6657a8",
  pale: "#edf3f4",
};

function setup(canvas, minHeight = 280) {
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(Math.floor(rect.width), 280);
  const height = Math.max(Number(canvas.dataset.height) || minHeight, minHeight);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.font = '12px "Pretendard Variable", "Noto Sans KR", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  return { ctx, width, height };
}

function truncate(ctx, text, maxWidth) {
  const value = String(text);
  if (ctx.measureText(value).width <= maxWidth) return value;
  let result = value;
  while (result.length > 3 && ctx.measureText(`${result}…`).width > maxWidth) result = result.slice(0, -1);
  return `${result}…`;
}

function niceMax(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return Math.ceil(value / power) * power;
}

export function horizontalBars(canvas, rows, options = {}) {
  const chart = setup(canvas, Math.max(260, rows.length * 38 + 56));
  if (!chart) return;
  const { ctx, width, height } = chart;
  const left = Math.min(Math.max(width * 0.33, 112), 230);
  const right = 44;
  const top = 22;
  const barHeight = 16;
  const gap = (height - top - 24) / Math.max(rows.length, 1);
  const values = rows.map((row) => Math.max(0, Number(row.value) || 0));
  const max = options.max ?? niceMax(Math.max(...values, 1));

  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const x = left + ((width - left - right) * i) / 4;
    ctx.beginPath();
    ctx.moveTo(x, top - 10);
    ctx.lineTo(x, height - 18);
    ctx.stroke();
  }

  rows.forEach((row, index) => {
    const y = top + index * gap + gap / 2;
    const value = Math.max(0, Number(row.value) || 0);
    const barWidth = ((width - left - right) * value) / Math.max(max, 1e-12);
    ctx.fillStyle = options.color || COLORS.scenario;
    ctx.fillRect(left, y - barHeight / 2, Math.max(barWidth, 1), barHeight);
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = "right";
    ctx.fillText(truncate(ctx, row.label, left - 20), left - 10, y);
    ctx.textAlign = "left";
    const formatted = options.format ? options.format(value, row) : value.toFixed(options.digits ?? 3);
    ctx.fillText(formatted, Math.min(left + barWidth + 7, width - right + 4), y);
  });
}

export function groupedBars(canvas, rows, options = {}) {
  const chart = setup(canvas, Math.max(270, rows.length * 44 + 62));
  if (!chart) return;
  const { ctx, width, height } = chart;
  const left = Math.min(Math.max(width * 0.30, 104), 210);
  const right = 48;
  const top = 24;
  const gap = (height - top - 30) / Math.max(rows.length, 1);
  const firstKey = options.firstKey || "first";
  const secondKey = options.secondKey || "second";
  const values = rows.flatMap((row) => [Number(row[firstKey]) || 0, Number(row[secondKey]) || 0]);
  const max = options.max ?? niceMax(Math.max(...values, 1));
  const plotWidth = width - left - right;

  ctx.strokeStyle = COLORS.grid;
  for (let i = 0; i <= 4; i += 1) {
    const x = left + (plotWidth * i) / 4;
    ctx.beginPath();
    ctx.moveTo(x, top - 12);
    ctx.lineTo(x, height - 22);
    ctx.stroke();
  }

  rows.forEach((row, index) => {
    const y = top + index * gap + gap / 2;
    ctx.fillStyle = COLORS.ink;
    ctx.textAlign = "right";
    ctx.fillText(truncate(ctx, row.label, left - 20), left - 10, y);
    const first = Number(row[firstKey]) || 0;
    const second = Number(row[secondKey]) || 0;
    ctx.fillStyle = options.firstColor || COLORS.original;
    ctx.fillRect(left, y - 10, (plotWidth * first) / max, 8);
    ctx.fillStyle = options.secondColor || COLORS.scenario;
    ctx.fillRect(left, y + 3, (plotWidth * second) / max, 8);
  });

  ctx.textAlign = "left";
  ctx.fillStyle = options.firstColor || COLORS.original;
  ctx.fillRect(left, height - 15, 12, 6);
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(options.firstLabel || "기준 1", left + 18, height - 12);
  const legendTwoX = Math.min(left + 125, width - 130);
  ctx.fillStyle = options.secondColor || COLORS.scenario;
  ctx.fillRect(legendTwoX, height - 15, 12, 6);
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(options.secondLabel || "기준 2", legendTwoX + 18, height - 12);
}

export function lineChart(canvas, rows, options = {}) {
  const chart = setup(canvas, 270);
  if (!chart) return;
  const { ctx, width, height } = chart;
  const left = 48;
  const right = 22;
  const top = 18;
  const bottom = 42;
  const values = rows.map((row) => Number(row.value));
  const finite = values.filter(Number.isFinite);
  const min = options.min ?? Math.min(...finite, 0);
  const max = options.max ?? Math.max(...finite, 1);
  const span = Math.max(max - min, 1e-9);
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  ctx.strokeStyle = COLORS.grid;
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = "right";
  for (let i = 0; i <= 4; i += 1) {
    const y = top + (plotHeight * i) / 4;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(width - right, y);
    ctx.stroke();
    const tick = max - (span * i) / 4;
    ctx.fillText(options.format ? options.format(tick) : tick.toFixed(2), left - 7, y);
  }

  const points = rows.map((row, index) => ({
    x: left + (plotWidth * index) / Math.max(rows.length - 1, 1),
    y: top + plotHeight * (1 - ((Number(row.value) || 0) - min) / span),
    label: row.label,
  }));
  ctx.strokeStyle = options.color || COLORS.cyan;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  points.forEach((point, index) => {
    ctx.fillStyle = options.color || COLORS.cyan;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (index % Math.max(1, Math.ceil(points.length / 8)) === 0 || index === points.length - 1) {
      ctx.fillStyle = COLORS.muted;
      ctx.textAlign = "center";
      ctx.fillText(truncate(ctx, point.label, 45), point.x, height - 20);
    }
  });
}

export function paretoChart(canvas, rows, options = {}) {
  const chart = setup(canvas, 320);
  if (!chart) return;
  const { ctx, width, height } = chart;
  const left = 50;
  const right = 42;
  const top = 20;
  const bottom = 92;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxCount = niceMax(Math.max(...rows.map((row) => Number(row.count) || 0), 1));
  const slot = plotWidth / Math.max(rows.length, 1);

  ctx.strokeStyle = COLORS.grid;
  for (let i = 0; i <= 4; i += 1) {
    const y = top + (plotHeight * i) / 4;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(width - right, y);
    ctx.stroke();
  }

  const points = [];
  rows.forEach((row, index) => {
    const x = left + index * slot + slot * 0.16;
    const barWidth = slot * 0.68;
    const barHeight = (plotHeight * Number(row.count)) / maxCount;
    ctx.fillStyle = options.color || COLORS.scenario;
    ctx.fillRect(x, top + plotHeight - barHeight, barWidth, barHeight);
    const px = x + barWidth / 2;
    const py = top + plotHeight * (1 - Number(row.cumulative_share || 0));
    points.push({ x: px, y: py });
    ctx.save();
    ctx.translate(px, height - bottom + 10);
    ctx.rotate(-Math.PI / 3.4);
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = "right";
    ctx.fillText(truncate(ctx, row.cause, 88), 0, 0);
    ctx.restore();
  });

  ctx.strokeStyle = COLORS.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.stroke();
  points.forEach((point) => {
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3, 0, Math.PI * 2);
    ctx.fill();
  });
}

export function clearChart(canvas, message = "모델 실행 후 차트가 표시됩니다.") {
  const chart = setup(canvas, Number(canvas?.dataset.height) || 260);
  if (!chart) return;
  const { ctx, width, height } = chart;
  ctx.fillStyle = COLORS.pale;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = COLORS.muted;
  ctx.textAlign = "center";
  ctx.font = '600 14px "Pretendard Variable", "Noto Sans KR", system-ui, sans-serif';
  ctx.fillText(message, width / 2, height / 2);
}

