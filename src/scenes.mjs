import { money, dateLabel } from "./core.mjs";
const palettes = [
  ["#d51626", "#fff6f6"],
  ["#fff5f4", "#a50f20"],
  ["#ffcad0", "#69001b"],
  ["#a80e26", "#fff6f6"],
  ["#270814", "#ffe4e6"],
  ["#ef5360", "#280512"],
  ["#fce0e4", "#8e1126"],
  ["#6c0923", "#fff1f3"],
  ["#ffe8e9", "#9b1132"],
  ["#bd142c", "#fff1f2"],
];
const rank = (person, i, shown, kind = "Recipient") =>
  shown ? person.name : kind + " " + (i + 1);
const ranked = (records, limit, names, hide, kind) =>
  records
    .slice(0, limit)
    .map((p, i) => ({
      label: rank(p, i, names, kind),
      value: hide ? null : p.total,
      weight: hide ? 0 : p.total / records[0].total,
    }));
const sum = (key, title, amount, count, noun, hide) => ({
  key,
  title,
  type: "amount",
  value: hide ? null : amount,
  lead: hide ? "Amount hidden" : "",
  detail: count + " " + noun + (count === 1 ? "" : "s"),
});
const move = (object, title, key, hide) => ({
  title,
  key,
  type: "amount",
  value: object && !hide ? object.debit : null,
  lead: !object ? "None recorded" : hide ? "Amount hidden" : "",
  detail: object
    ? object.category + " · " + dateLabel(object.date)
    : "No matching transaction in this statement.",
});
export function makeScenes(result, t, privacy = {}) {
  const { account = true, recipients = true, amounts = true } = privacy,
    hide = !amounts;
  const scenes = [
    {
      title: "Your money wrapped.",
      key: "period",
      type: "period",
      lead: account ? result.holder || "" : "",
      items: [
        { label: "Start date", text: dateLabel(result.start || t.min) },
        { label: "End date", text: dateLabel(result.end || t.max) },
      ],
      detail:
        result.start && result.end
          ? "Statement period"
          : "Dates from the transactions read",
    },
    {
      title: "All your money.",
      key: "money",
      type: "list",
      items: [
        { label: "Money in", value: hide ? null : t.credits },
        { label: "Money out", value: hide ? null : t.debits },
        { label: "Net movement", value: hide ? null : t.credits - t.debits },
        { label: "Total moved", value: hide ? null : t.credits + t.debits },
      ],
      detail: t.count + " transactions",
    },
    move(t.smallestOut, "Smallest amount out.", "small", hide),
    sum("sent", "All money sent.", t.sentTotal, t.sentCount, "transfer", hide),
    {
      title: "Top people you sent to.",
      key: "ranking",
      type: "rank",
      items: ranked(t.people, 5, recipients, hide, "Recipient"),
      detail: t.people.length
        ? "Total sent per person"
        : "No named personal transfers found.",
    },
    ...(t.people.length
      ? [
          {
            title: "You sent most to…",
            key: "top",
            type: "amount",
            lead: rank(t.people[0], 0, recipients),
            value: hide ? null : t.people[0].total,
            detail:
              "Total across " +
              t.people[0].count +
              " transfer" +
              (t.people[0].count === 1 ? "" : "s"),
          },
        ]
      : []),
    sum(
      "withdrawn",
      "All money withdrawn.",
      t.withdrawnTotal,
      t.withdrawalCount,
      "withdrawal",
      hide,
    ),
    {
      title: "Top withdrawal agents.",
      key: "agents",
      type: "rank",
      items: ranked(t.agents, 4, recipients, hide, "Agent"),
      detail: t.agents.length
        ? "Total withdrawn per agent"
        : "No named withdrawal agents found.",
    },
    move(t.highestWithdrawal, "Highest withdrawal.", "high", hide),
    move(t.lowestWithdrawal, "Lowest withdrawal.", "low", hide),
    ...(t.senders.length
      ? [
          {
            title: "Who sent you the most?",
            key: "senders",
            type: "rank",
            items: ranked(t.senders, 5, recipients, hide, "Sender"),
            detail: "Top incoming transfers by sender",
          },
        ]
      : []),
    ...(t.balance
      ? [
          {
            title: "Where your balance went.",
            key: "balance",
            type: "balance",
            points: t.balance.points,
            items: [
              { label: "First recorded", value: t.balance.first.value },
              { label: "Last recorded", value: t.balance.last.value },
              { label: "Highest balance", value: t.balance.high.value },
              { label: "Lowest balance", value: t.balance.low.value },
            ].map((item) => ({ ...item, value: hide ? null : item.value })),
            detail: "Running balance from your statement",
          },
        ]
      : []),
    ...(t.busiest
      ? [
          {
            title: "Your busiest day.",
            key: "busiest",
            type: "busiest",
            lead: dateLabel(t.busiest.date),
            count: t.busiest.count,
            detail: "Most transactions in one day",
          },
        ]
      : []),
  ];
  return scenes.map((s, i) => ({
    ...s,
    color: palettes[i % palettes.length][0],
    ink: palettes[i % palettes.length][1],
    ms: s.type === "rank" ? 5200 : s.type === "list" ? 4400 : 3600,
  }));
}
const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - Math.pow(1 - clamp(x), 3);
const track = [
  [0, 0],
  [1, 0],
  [0, 1],
  [3, 0],
  [4, 0],
  [5, 0],
  [5, 1],
  [6, 2],
  [7, 2],
  [8, 1],
  [9, 0],
  [9, 1],
  [7, 4],
  [8, 4],
  [9, 5],
  [8, 6],
  [9, 6],
];
export function sceneText(scene) {
  const value = scene.value == null ? "" : money(scene.value);
  return [
    scene.lead,
    value,
    ...(scene.points ? ["Balance history"] : []),
    scene.count ? scene.count + (scene.count === 1 ? " transaction" : " transactions") : "",
    ...(scene.items || []).map(
      (x) =>
        x.label +
        ": " +
        (x.text ?? (x.value == null ? "Amount hidden" : money(x.value))),
    ),
    scene.detail,
    "moneywrapped.mainza.dev",
  ].filter(Boolean);
}
export function drawScene(
  ctx,
  scene,
  index,
  time,
  full = false,
  showSiteUrl = true,
) {
  const p = clamp(time / scene.ms),
    beat = full ? 1 : ease(p * 3.65),
    drift = full ? 0 : p * 31;
  const show = (x) => (full ? 1 : ease((p - x) * 4.2));
  const fg = scene.ink,
    bg = scene.color;
  ctx.globalAlpha = 1;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 720, 1280);
  ctx.strokeStyle = fg;
  ctx.globalAlpha = 0.19;
  ctx.lineWidth = 1;
  for (let u = -48; u < 1280; u += 48) {
    ctx.beginPath();
    if (u < 720) {
      ctx.moveTo(u + drift, 0);
      ctx.lineTo(u + drift, 1280);
    }
    ctx.moveTo(0, u + drift);
    ctx.lineTo(720, u + drift);
    ctx.stroke();
  }
  ctx.fillStyle = fg;
  ctx.globalAlpha = 0.9;
  track.forEach(([x, y], n) => {
    const q = show((n % 6) * 0.032),
      size = 72 * q;
    if (size > 0) ctx.fillRect(x * 72 + 72 - size, y * 72, size, size);
  });
  ctx.globalAlpha = 0.64;
  ctx.strokeStyle = fg;
  ctx.lineWidth = 2.5;
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 8; x++) {
      if ((x * 7 + y * 3 + index) % 5 > 1) {
        const a = show(0.13 + (x + y) * 0.022),
          gx = 480 + x * 24,
          gy = 1002 + y * 24;
        ctx.globalAlpha = a * 0.45;
        ctx.beginPath();
        if ((x + y) % 3 === 0) {
          ctx.moveTo(gx - 4, gy - 4);
          ctx.lineTo(gx + 4, gy + 4);
          ctx.moveTo(gx - 4, gy + 4);
          ctx.lineTo(gx + 4, gy - 4);
        } else ctx.arc(gx, gy, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  const font = (n, w) => {
    ctx.font = w + " " + n + "px Nunito, Arial, sans-serif";
  };
  const put = (value, x, y, width, size = 52, w = 800) => {
    if (!value) return;
    let n = size;
    font(n, w);
    while (ctx.measureText(value).width > width && n > 28) {
      n -= 2;
      font(n, w);
    }
    ctx.fillText(value, x, y, width);
  };
  const titleY = 415 + (1 - beat) * 35;
  ctx.fillStyle = fg;
  ctx.fillRect(40, titleY - 94, 640, 135);
  ctx.fillStyle = bg;
  put(scene.title, 60, titleY, 595, 66, 900);
  ctx.fillStyle = fg;
  if (scene.type === "period") {
    put(scene.lead, 54, 560 + (1 - show(0.12)) * 28, 610, 68, 900);
    scene.items.forEach((m, i) => {
      const a = show(0.19 + i * 0.08),
        x = 54 + i * 317,
        y = 688 + (1 - a) * 24;
      ctx.globalAlpha = a;
      ctx.fillStyle = fg;
      ctx.fillRect(x, y - 39, 288, 4);
      put(m.label, x, y, 285, 30, 700);
      put(m.text, x, y + 63, 292, 46, 900);
    });
  } else if (scene.type === "balance") {
    if (scene.points.length && scene.items[2].value != null) {
      const left = 55,
        right = 665,
        top = 519,
        bottom = 684,
        nums = scene.points,
        hi = scene.items[2].value,
        lo = scene.items[3].value,
        range = hi - lo;
      const place = (v, i) => [
        nums.length === 1 ? (left + right) / 2 : left + ((right - left) * i) / (nums.length - 1),
        range ? bottom - ((bottom - top) * (v - lo)) / range : (top + bottom) / 2,
      ];
      const phase = full ? 1 : ease((p - 0.08) / 0.49),
        at = phase * (nums.length - 1),
        end = Math.floor(at);
      ctx.globalAlpha = show(0.05) * 0.35;
      ctx.fillRect(left, bottom + 18, right - left, 2);
      ctx.globalAlpha = show(0.075);
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(...place(nums[0], 0));
      for (let i = 1; i <= end; i++) ctx.lineTo(...place(nums[i], i));
      const frac = at - end,
        next = nums[end + 1] ?? nums[end],
        head = place(nums[end] + (next - nums[end]) * frac, at);
      if (frac > 0) ctx.lineTo(...head);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(...head, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineCap = "butt";
      ctx.lineJoin = "miter";
    }
    scene.items.forEach((m, i) => {
      const x = 55 + (i % 2) * 315,
        y = 748 + Math.floor(i / 2) * 103,
        a = show(i < 2 ? 0.23 : 0.48);
      ctx.globalAlpha = a;
      put(m.label, x, y + (1 - a) * 15, 291, 29, 750);
      put(m.value == null ? "Hidden" : money(m.value), x, y + 48 + (1 - a) * 15, 295, 41, 900);
    });
  } else if (scene.type === "busiest") {
    const a = show(0.16);
    ctx.globalAlpha = a;
    put(scene.lead, 54, 560 + (1 - a) * 31, 610, 65, 900);
    const b = show(0.25);
    ctx.globalAlpha = b;
    if (scene.count) {
      put(String(Math.round(scene.count * b)), 48, 749 + (1 - b) * 35, 626, 174, 950);
      put(scene.count === 1 ? "transaction" : "transactions", 56, 817, 610, 45, 800);
    }
  } else if (scene.type === "list" || scene.type === "rank") {
    (scene.items || []).forEach((m, i) => {
      const tall = (scene.items?.length ?? 0) > 4;
      const a = show(0.11 + i * 0.08),
        y = (tall ? 513 : 537) + i * (tall ? 82 : 96) + (1 - a) * 29;
      ctx.globalAlpha = a;
      ctx.fillStyle = fg;
      const isRank = scene.type === "rank";
      if (isRank) put(String(i + 1).padStart(2, "0"), 55, y, 57, 32, 900);
      put(m.label, isRank ? 119 : 55, y, isRank ? 292 : 300, 40, 850);
      ctx.textAlign = "right";
      put(
        m.value == null ? "Hidden" : money(m.value * a),
        663,
        y,
        245,
        45,
        900,
      );
      ctx.textAlign = "left";
      ctx.globalAlpha = 0.43 * a;
      ctx.fillRect(55, y + 22, 610, 2);
      if (m.weight) {
        ctx.globalAlpha = 0.67 * a;
        ctx.fillRect(55, y + 22, 610 * m.weight * a, 6);
      }
    });
  } else {
    ctx.globalAlpha = show(0.13);
    if (scene.lead)
      put(scene.lead, 53, 564 + (1 - show(0.13)) * 32, 615, 63, 900);
    if (scene.value != null)
      put(
        money(scene.value * show(0.22)),
        48,
        695 + (1 - show(0.22)) * 46,
        626,
        118,
        950,
      );
  }
  ctx.globalAlpha = show(0.35);
  ctx.fillStyle = fg;
  put(scene.detail, 55, 958, 608, 29, 650);
  ctx.globalAlpha = full ? 1 : clamp(p * 17);
  ctx.fillRect(55, 1146, 610 * (full ? 1 : p), 6);
  ctx.globalAlpha = 1;
  if (!full && p > 0.94) {
    ctx.globalAlpha = clamp((p - 0.94) / 0.06) * 0.52;
    ctx.fillStyle = fg;
    for (let i = 0; i < 10; i++) {
      const h = 70 + 180 * clamp((p - 0.94) / 0.06);
      ctx.fillRect(i * 72, i % 2 ? 0 : 1280 - h, 72, h);
    }
    ctx.globalAlpha = 1;
  }
  if (showSiteUrl) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    font(24, 800);
    ctx.fillText("moneywrapped.mainza.dev", 360, 1198, 610);
    ctx.textAlign = "left";
  }
}
