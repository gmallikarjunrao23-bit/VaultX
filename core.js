import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
export const day = 86400000,
  date = (t) => new Date(t).toISOString().slice(0, 10);
export const categories =
  "Telegram Bots|Website Templates|Source Codes|Python Projects|College Projects|Educational Resources|Automation Tools|UI/UX Designs|Graphics and Assets|E-books|Digital Templates|Developer Resources|Other Digital Products".split(
    "|",
  );
export const roles = {
  "Super Admin": ["support", "review", "users", "reports", "events"],
  Admin: ["support", "review", "users"],
  "Product Reviewer": ["review"],
  "Support Agent": ["support"],
  Analyst: ["reports"],
};
export const defaults = {
  welcome: 50,
  season1: 25,
  season2: 75,
  season3: 150,
  teamReward: 40,
  shieldCost: 20,
  fertilizerCost: 3,
  daily: 10,
  streak: 100,
  monthly: 250,
  referral: 25,
  transfer: 500,
  plantLimit: 10,
  dailyMission: 10,
  weeklyMission: 75,
  spinMax: 30,
  boxMin: 5,
  boxMax: 50,
  pro: 350,
  elite: 900,
};
const seeds = [
  ["Basic Plant", 50, 12, 55],
  ["Silver Plant", 100, 24, 112],
  ["Golden Tree", 250, 48, 285],
  ["Diamond Tree", 500, 72, 580],
  ["Legendary Tree", 1000, 168, 1200],
];
function initial() {
  let products = [
    [
      "Telegram Reminder Bot",
      0,
      "reminder.py",
      "Run a private reminder bot with persistent timers. Set BOT_TOKEN and run the script. Uses only the Python standard library.",
      "Python 3.10+",
      25,
    ],
    [
      "Orbit • Landing Page",
      1,
      "orbit.html",
      "A responsive, single-file studio website with a CSS planet and contact links. Replace the studio email before publishing.",
      "Modern browsers",
      35,
    ],
    [
      "Vault Island Wallpaper",
      8,
      "hero.png",
      "An ultrawide pixel-art landscape with a glowing vault, crystal gardens and waterfalls. 2172 × 724 PNG.",
      "Desktop • PNG",
      0,
    ],
    [
      "CSV Lens • Data Analyzer",
      3,
      "insights.py",
      "Generate a Markdown report of column frequencies, missing values, means and ranges. Run python insights.py data.csv",
      "Python 3.10+",
      15,
    ],
  ].map(([name, c, file, description, compat, price], i) => ({
    id: String(i + 1),
    name,
    category: categories[c],
    file,
    description,
    price,
    compat,
    seller: "studio",
    status: "Published",
    version: "1.0",
    license:
      "Use and modify in personal and commercial projects. No standalone redistribution.",
    featured: true,
    updated: Date.now(),
    reviews: {},
    versions: [],
    bytes: readFileSync((i === 2 ? "public/" : "catalog/") + file).length,
  }));
  return {
    users: {},
    products,
    config: { ...defaults },
    seeds,
    teams: [],
    requests: [],
    tickets: [],
    events: [],
    codes: [],
    audit: [],
    roles,
    paused: [],
    maintenance: "",
    offset: 0,
  };
}
export function storage(path) {
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS platform(id INTEGER PRIMARY KEY,state TEXT); CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,data BLOB)",
  );
  if (!db.prepare("select id from platform").get())
    db.prepare("insert into platform values(1,?)").run(
      JSON.stringify(initial()),
    );
  return {
    db,
    run(fn) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const raw = db.prepare("select state from platform").get().state;
        const s = JSON.parse(raw);
        s.config = { ...defaults, ...s.config };
        s.gifts ??= [];
        s.bundles ??= [];
        s.starRate ??= s.isClone ? 0 : 20;
        s.payments ??= {};
        s.paymentExceptions ??= [];
        s.broadcasts ??= [];
        s.clones ??= [];
        const result = fn(s, db);
        const updated = JSON.stringify(s);
        if (updated !== raw)
          db.prepare("update platform set state=?").run(updated);
        db.exec("COMMIT");
        return result;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
}
export class Invalid extends Error {}
export function check(ok, msg = "Check your entry and try again.") {
  if (!ok) throw new Invalid(msg);
}
const str = (v, n = 150) => {
  check(typeof v === "string" && v.trim() && v.length <= n);
  return v.trim();
};
const num = (v, min = 1, max = 1000000) => {
  check(
    String(v).trim() && Number.isSafeInteger(+v) && +v >= min && +v <= max,
    "Enter a whole number from " + min + " to " + max + ".",
  );
  return +v;
};
const id = () => randomUUID().slice(0, 12);
export function account(s, key, name, ref, now = Date.now()) {
  if (!Object.hasOwn(s.users, key)) {
    let uid = "VX" + (100001 + Object.keys(s.users).length);
    s.users[key] = {
      id: uid,
      name: name.slice(0, 45),
      ref: Object.values(s.users).find((x) => x.id === ref && x.joined)?.id,
      created: now,
      lang: "en",
      balance: 0,
      xp: 0,
      rev: 0,
      streak: 0,
      history: [],
      inbox: [],
      farm: [],
      library: [],
      cart: [],
      wish: [],
      views: [],
      following: [],
      badges: [],
      inventory: {},
      claims: [],
      prefs: {},
      store: {},
      extra: 0,
    };
  }
  return s.users[key];
}
export const tier = (u, t) => (u.until > t ? u.plan : "Free");
export const price = (p, t) => (p.saleUntil > t ? p.sale : p.price);
export const slots = (u, t) =>
  ({ Free: 2, Pro: 5, Elite: 10 })[tier(u, t)] + u.extra;
export const permissions = (s, key, owner) =>
  key === owner && owner
    ? [
        "owner",
        ...s.roles["Super Admin"],
        "users",
        "support",
        "events",
        "reports",
        "review",
      ]
    : s.roles[s.users[key]?.role] || [];
function notify(u, text, t, kind = "Activity") {
  if (u && !u.prefs["mute" + kind]) u.inbox.unshift({ text, t, kind });
}
function ledger(u, amount, reason, t, kind = "Reward", meta = {}) {
  check(
    !u.frozen || kind === "Stars" || kind === "Stars refund",
    "Wallet frozen. Please contact support.",
  );
  check(
    Number.isSafeInteger(amount) && u.balance + amount >= 0,
    "Insufficient Vault Coins.",
  );
  u.balance += amount;
  const tx = { id: id(), t, reason, amount, kind, ...meta };
  u.history.unshift(tx);
  if (
    kind === "Reward" ||
    (kind === "Farm" && amount > 0) ||
    (kind === "Order" &&
      !u.history.some(
        (x) => x !== tx && x.kind === "Order" && x.product === meta.product,
      ))
  ) {
    u.xp += 10;
    tx.xp = 10;
    if (u.team) tx.team = u.team;
  }
  notify(
    u,
    reason + " · " + (amount > 0 ? "+" : "") + amount + " VC",
    t,
    "Wallet",
  );
  return tx;
}
const count = (u, kind, start = 0) =>
  u.history.filter((x) => x.t >= start && x.kind === kind).length;
function seedOpen(row, t) {
  return (!row[4] || row[4] <= t) && (!row[5] || t < row[5]);
}
function month(t) {
  return date(t).slice(0, 7);
}
function seasonXp(v, t, team) {
  return v.history.reduce(
    (n, h) =>
      n +
      (h.xp && month(h.t) === month(t) && (!team || h.team === team)
        ? h.xp
        : 0),
    0,
  );
}
function projectTeams(s, u, t) {
  const users = Object.values(s.users);
  return s.teams
    .map((team) => {
      const {
        requests = [],
        invites = [],
        moderators = [],
        message,
        ...summary
      } = team;
      const member = u.team === team.id;
      const manager =
        member && (team.owner === u.id || moderators.includes(u.id));
      const members = users.filter((v) => v.team === team.id);
      const xp = users.reduce((n, v) => n + seasonXp(v, t, team.id), 0);
      return {
        ...summary,
        xp,
        level: Math.floor(xp / 500) + 1,
        size: members.length,
        requested: requests.includes(u.id),
        invited: invites.includes(u.id),
        manager,
        ...(member
          ? {
              message,
              members: members.map((v) => ({
                name: v.name,
                id: v.id,
                mod: moderators.includes(v.id),
                xp: seasonXp(v, t, team.id),
              })),
            }
          : {}),
        ...(manager
          ? {
              requests: requests.filter((k) =>
                users.some((v) => v.id === k && !v.team && !v.banned),
              ),
              invites,
            }
          : {}),
      };
    })
    .sort((a, b) => b.xp - a.xp);
}
function missions(s, u, t) {
  const d = t - (t % day),
    w = d - ((new Date(t).getUTCDay() + 6) % 7) * day,
    m = Date.parse(date(t).slice(0, 7) + "-01");
  const earned = (start, reason) =>
    u.history.filter((x) => x.t >= start && x.reason.startsWith(reason)).length;
  return [
    [
      "Welcome journey",
      "Check in for the first time",
      earned(0, "Check-in"),
      1,
      10,
      0,
    ],
    [
      "Daily explorer",
      "Play the free lucky spin",
      earned(d, "Lucky spin"),
      1,
      s.config.dailyMission,
      d + day,
    ],
    [
      "Garden keeper",
      "Plant a seed today",
      earned(d, "Planted"),
      1,
      s.config.dailyMission,
      d + day,
    ],
    [
      "Weekly grower",
      "Harvest three plants",
      earned(w, "Harvest"),
      3,
      s.config.weeklyMission,
      w + 7 * day,
    ],
    [
      "Collector",
      "Collect three products this month",
      count(u, "Order", m),
      3,
      60,
      Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, 1),
    ],
    ["Creator", "Publish your first product", count(u, "Seller"), 1, 25, 0],
    ["Community", "Join a team", +!!u.team, 1, 10, 0],
    ...[
      [5, 50],
      [10, 100],
      [25, 300],
      [50, 700],
      [100, 1500],
    ].map(([n, r]) => [
      "Invite " + n,
      "Qualified referrals",
      count(u, "Referral"),
      n,
      r,
      0,
    ]),
    ...[50, 150, 300].map((goal, i) => [
      "Season · " + goal + " XP",
      "Earn XP this month",
      seasonXp(u, t),
      goal,
      s.config["season" + (i + 1)],
      Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, 1),
    ]),
    ...(u.team
      ? [
          [
            "Team challenge",
            "Contribute 20 XP and reach 500 team XP this month",
            seasonXp(u, t, u.team) >= 20
              ? Object.values(s.users).reduce(
                  (n, v) => n + seasonXp(v, t, u.team),
                  0,
                )
              : 0,
            500,
            s.config.teamReward,
            Date.UTC(
              new Date(t).getUTCFullYear(),
              new Date(t).getUTCMonth() + 1,
              1,
            ),
          ],
        ]
      : []),
    ...s.events
      .filter((e) => e.start <= t && e.end > t)
      .map((e) => [
        e.name,
        "Check in during this event",
        earned(e.start, "Check-in"),
        e.goal,
        e.reward,
        e.end,
      ]),
  ].map(([name, desc, progress, goal, reward, end], i) => ({
    name,
    desc,
    progress,
    goal,
    reward,
    end,
    key: name + end,
    claimed: u.claims.includes(name + end),
  }));
}
const byId = (list, k) => {
  const x = list.find((x) => x.id === k);
  check(x, "Record unavailable. Refresh and try again.");
  return x;
};
const owns = (u, p) => u.library.some((l) => l.id === p.id && !l.refunded);
export function download(s, db, u, p, perms, version) {
  check(
    owns(u, p) || u.id === p.seller || perms.includes("review"),
    "Access denied.",
  );
  const pending = version && version === p.revision?.id;
  if (pending)
    check(
      perms.includes("review") || u.id === p.seller,
      "Version not yet released.",
    );
  const f = pending
    ? p.revision
    : version && version !== p.version
      ? byId(p.versions, version)
      : p;
  const entry = u.library.find((l) => l.id === p.id && !l.refunded);
  if (entry && !pending) entry.access = Date.now();
  return [
    f.file,
    f.blob
      ? db.prepare("select data from files where id=?").get(f.blob).data
      : readFileSync((f.file === "hero.png" ? "public/" : "catalog/") + f.file),
  ];
}
function picture(value) {
  if (!value) return "";
  check(
    typeof value === "string" &&
      value.length <= 150000 &&
      /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+=/]+$/.test(value) &&
      value.startsWith("data:image/jpeg;base64,/9j/"),
    "Use a JPEG preview under 110 KB.",
  );
  return value;
}
function upload(db, a) {
  let file = str(a.file, 90);
  check(
    /^[\w ()-]+\.(txt|md|csv|json|png|jpg|webp|css|py|html|js)$/i.test(file),
    "Use a supported source, text or image file.",
  );
  const buf = Buffer.from(str(a.data, 7000000), "base64");
  check(
    buf.length &&
      buf.length <= 5000000 &&
      buf.toString("ascii", 0, 2) !== "MZ" &&
      !buf.subarray(0, 4).equals(Buffer.from([127, 69, 76, 70])),
    "Invalid file or file exceeds 5 MB.",
  );
  const blob = id();
  db.prepare("insert into files values(?,?)").run(blob, buf);
  return { blob, file, bytes: buf.length };
}
function membership(u, plan, days, t) {
  check(["Pro", "Elite"].includes(plan));
  check(
    tier(u, t) === "Free" || plan === u.plan,
    "Renew your current tier or wait for expiry.",
  );
  u.plan = plan;
  u.until = Math.max(t, u.until || 0) + num(days, 1, 365) * day;
  notify(u, plan + " through " + date(u.until), t, "Membership");
}
export function maintenance(s, t = Date.now()) {
  return s.maintenance &&
    (!s.windowStart || t >= s.windowStart) &&
    (!s.windowEnd || t < s.windowEnd)
    ? s.maintenance
    : "";
}
function alerts(v, t) {
  const recent = v.history.filter((h) => h.t > t - day);
  return [
    recent.filter((h) => h.kind === "Referral").length >= 8
      ? "High referral count"
      : "",
    recent.filter((h) => h.kind === "Sent").length >= 10
      ? "Frequent transfers"
      : "",
    recent.filter((h) => h.kind === "Refund").length >= 3
      ? "Repeated refunds"
      : "",
    v.balance !== v.history.reduce((n, x) => n + x.amount, 0)
      ? "Ledger mismatch"
      : "",
  ].filter(Boolean);
}
export function action(s, db, key, owner, a, t = Date.now()) {
  const u = s.users[key],
    users = Object.values(s.users),
    c = s.config,
    perms = permissions(s, key, owner),
    today = date(t),
    all = s.products;
  const person = (k) => byId(users, k),
    prod = (k) => byId(all, k);
  check(u && !u.banned, "Account unavailable. Contact @DEVILHASHJ.");
  check(!maintenance(s, t) || perms.length, maintenance(s, t));
  check(
    !(u.restricted > t) ||
      ["ticket", "reply", "read", "pref", "profile", "note", "view"].includes(
        a.op,
      ),
    "Temporarily restricted until " + new Date(u.restricted || 0).toISOString(),
  );
  check(!s.paused.includes(a.op), "This feature is temporarily paused.");
  check(a.rev === u.rev, "Your account changed. Refresh before trying again.");
  u.rev++;
  u.active = t;
  if (a.op === "join") {
    check(
      !u.joined && a.accept === true && ["en", "te", "hi"].includes(a.lang),
      "Review and accept the terms first.",
    );
    u.joined = t;
    u.lang = a.lang;
    ledger(u, c.welcome, "Welcome bonus", t);
    if (+u.id.slice(2) <= 100100) u.badges.push("Early Adopter");
    return "Welcome to VaultX · +" + c.welcome + " VC";
  }
  check(u.joined, "Finish registration first.");
  let result = "Saved";
  function grant(v, type, value, why) {
    if (type === "VC") ledger(v, num(value), why, t);
    else if (["Pro", "Elite"].includes(type)) {
      membership(v, type, value, t);
      ledger(v, 0, why + " · " + type, t, "Membership");
    } else if (type === "Product") {
      const p = prod(value);
      check(
        p.status === "Published" && !owns(v, p),
        "Product unavailable or already owned.",
      );
      const tx = ledger(v, 0, why + " · " + p.name, t, "Gift");
      v.library.unshift({ id: p.id, receipt: tx.id, paid: 0, t });
    } else if (type === "Coupon") {
      (v.coupons ??= []).push({ id: id(), percent: num(value, 1, 90) });
    } else if (type === "Badge") {
      check(!v.badges.includes(value));
      v.badges.push(str(value, 40));
    } else {
      check(["Boost", "Box", "Seed", "Spin"].includes(type));
      v.inventory[type] = (v.inventory[type] || 0) + num(value);
    }
    notify(v, why + " · " + value + " " + type, t);
  }
  switch (a.op) {
    case "shield":
      check(!u.inventory.Shield, "One shield is already active.");
      check(a.cost === c.shieldCost);
      ledger(u, -c.shieldCost, "Streak protection", t, "Store");
      u.inventory.Shield = 1;
      break;
    case "anniversary": {
      const years = +today.slice(0, 4) - Number(date(u.joined).slice(0, 4));
      const key = "Anniversary " + years;
      check(
        years > 0 &&
          today.slice(5) === date(u.joined).slice(5) &&
          !u.claims.includes(key),
      );
      u.claims.push(key);
      grant(u, "Box", 1, key);
      result = "Anniversary box received";
      break;
    }
    case "daily": {
      check(u.last !== today, "Already checked in today.");
      const saved = u.inventory.Shield && u.last === date(t - 2 * day);
      if (saved) u.inventory.Shield--;
      u.streak = saved || u.last === date(t - day) ? u.streak + 1 : 1;
      u.last = today;
      const reward =
        c.daily +
        { Free: 0, Pro: 5, Elite: 10 }[tier(u, t)] +
        (u.streak % 7 ? 0 : c.streak) +
        (u.streak % 30 ? 0 : c.monthly);
      ledger(u, reward, "Check-in · Day " + u.streak, t);
      result = "Day " + u.streak + " · +" + reward + " VC";
      if (
        u.ref &&
        !u.qualified &&
        t - u.joined >= day &&
        u.history.filter((h) => h.reason.startsWith("Check-in")).length >= 2
      ) {
        const v = person(u.ref);
        if (
          !v.banned &&
          !v.frozen &&
          count(v, "Referral", t - (t % day)) < 10
        ) {
          ledger(v, c.referral, "Invited " + u.id, t, "Referral");
          u.qualified = t;
        }
      }
      break;
    }
    case "spin":
    case "box": {
      const box = a.op === "box",
        item = box ? "Box" : "Spin";
      if (u[a.op] === today) {
        check(u.inventory[item] > 0, "Next free play at midnight UTC.");
        u.inventory[item]--;
      }
      u[a.op] = today;
      const r = randomInt(100),
        rarity = r < 55 ? 0 : r < 80 ? 1 : r < 93 ? 2 : r < 99 ? 3 : 4;
      let amount = box
        ? c.boxMin +
          Math.floor((c.boxMax - c.boxMin) * [0, 0.2, 0.45, 0.7, 1][rarity])
        : randomInt(1, c.spinMax + 1);
      const name = box
        ? "Mystery box · " +
          ["Common", "Uncommon", "Rare", "Epic", "Legendary"][rarity]
        : "Lucky spin";
      ledger(u, amount, name, t);
      result = name + " · +" + amount + " VC";
      if (rarity >= 2) {
        const bonus = rarity === 4 ? "Seed" : "Boost";
        grant(u, bonus, 1, name);
        result += " + 1 " + bonus;
      }
      break;
    }
    case "level": {
      const level = num(a.level, 2);
      check(
        level <= 1 + Math.floor(u.xp / 100) &&
          !u.claims.includes("Level " + level),
      );
      u.claims.push("Level " + level);
      grant(u, "Box", 1, "Level " + level);
      result = "New level · 1 mystery box";
      break;
    }
    case "mission": {
      const m = missions(s, u, t).find((m) => m.key === a.id);
      check(m && !m.claimed && m.progress >= m.goal, "Mission not eligible.");
      u.claims.push(m.key);
      ledger(u, m.reward, "Mission · " + m.name, t);
      if (m.end) grant(u, "Spin", 1, m.name);
      result = "+" + m.reward + " VC" + (m.end ? " and a bonus spin" : "");
      break;
    }
    case "seedBuy": {
      const i = num(a.index, 0, s.seeds.length - 1),
        [name, cost] = s.seeds[i];
      check(cost === a.cost, "Price changed.");
      check(seedOpen(s.seeds[i], t), "Seed out of season.");
      ledger(u, -cost, "Seed · " + name, t, "Farm");
      const k = i ? "Seed" + i : "Seed";
      u.inventory[k] = (u.inventory[k] || 0) + 1;
      break;
    }
    case "fertilize": {
      const p = byId(u.farm, a.id);
      check(!p.fed && p.due > t && a.cost === c.fertilizerCost);
      ledger(u, -c.fertilizerCost, "Fertilized · " + p.name, t, "Farm");
      p.fed = true;
      p.due -= Math.ceil((p.due - t) * 0.15);
      break;
    }
    case "plant": {
      check(u.farm.length < slots(u, t), "All slots occupied.");
      const [name, cost, hours, reward] =
        s.seeds[num(a.index, 0, s.seeds.length - 1)];
      check(
        u.history.filter(
          (x) => x.reason.startsWith("Planted") && date(x.t) === today,
        ).length < c.plantLimit,
        "Daily planting limit reached.",
      );
      check(a.free || seedOpen(s.seeds[+a.index], t), "Seed out of season.");
      if (a.free) {
        const k = +a.index ? "Seed" + Number(a.index) : "Seed";
        check(u.inventory[k] > 0);
        u.inventory[k]--;
      }
      check(a.price === (a.free ? 0 : cost), "Price changed. Refresh.");
      ledger(u, -a.price, "Planted · " + name, t, "Farm");
      u.farm.push({
        id: id(),
        name,
        reward,
        start: t,
        due: t + hours * 3600000,
      });
      result = name + " planted";
      break;
    }
    case "expand":
      check(u.extra < 5);
      ledger(u, -200, "Extra plot", t, "Farm");
      u.extra++;
      break;
    case "water":
    case "boost": {
      const p = byId(u.farm, a.id);
      check(p.due > t);
      if (a.op === "boost") {
        check(u.inventory.Boost > 0, "Win a booster first.");
        u.inventory.Boost--;
        p.due -= Math.round((p.due - t) * 0.25);
      } else {
        check(p.water !== today, "Already watered today.");
        p.water = today;
        p.due = Math.max(t, p.due - 1800000);
      }
      result = "Growth accelerated";
      break;
    }
    case "harvest": {
      const ready = u.farm.filter(
        (p) => p.due <= t && (p.id === a.id || a.id === "all"),
      );
      check(ready.length, "Nothing ready to harvest.");
      for (const p of ready)
        ledger(u, p.reward, "Harvest · " + p.name, t, "Farm", { plant: p.id });
      u.farm = u.farm.filter((p) => !ready.includes(p));
      result =
        "Harvested " +
        ready.length +
        " · +" +
        ready.reduce((n, p) => n + p.reward, 0) +
        " VC";
      break;
    }
    case "view":
    case "cart":
    case "wish": {
      const p = prod(a.id);
      check(p.status === "Published");
      if (a.op === "view") {
        if (!u.prefs.privateDiscovery && u.id !== p.seller) {
          p.impressions ??= {};
          p.impressions[month(t)] = (p.impressions[month(t)] || 0) + 1;
        }
        if (!u.prefs.privateDiscovery)
          u.views = [p.id, ...u.views.filter((k) => k !== p.id)].slice(0, 30);
        return "";
      }
      const list = u[a.op],
        i = list.indexOf(p.id);
      if (i >= 0) list.splice(i, 1);
      else {
        if (a.op === "wish")
          check(
            list.length < { Free: 20, Pro: 100, Elite: Infinity }[tier(u, t)],
            "Wishlist full.",
          );
        else check(!owns(u, p), "Already in your library.");
        list.push(p.id);
      }
      result =
        i >= 0
          ? "Removed"
          : "Added to " + (a.op === "wish" ? "wishlist" : "cart");
      break;
    }
    case "checkout": {
      check(
        Array.isArray(a.ids) &&
          a.ids.length &&
          a.ids.length === new Set(a.ids).size,
      );
      let total = 0;
      const bundle = a.bundle ? byId(s.bundles, a.bundle) : null;
      if (bundle)
        check(
          !a.coupon &&
            !bundle.archived &&
            bundle.end > t &&
            a.ids.length === bundle.ids.length &&
            a.ids.every((k) => bundle.ids.includes(k)),
          "Bundle unavailable or incomplete.",
        );
      const coupon = a.coupon ? byId(u.coupons || [], a.coupon) : null;
      const lines = a.ids.map((k) => {
        const p = prod(k);
        check(
          p.status === "Published" && !owns(u, p) && p.seller !== u.id,
          "Unavailable, already owned, or your own product.",
        );
        check(
          !p.exclusive || tier(u, t) !== "Free",
          "Premium membership required.",
        );
        const paid = Math.ceil(
          (price(p, t) * (100 - (bundle?.discount || coupon?.percent || 0))) /
            100,
        );
        total += paid;
        return { p, paid };
      });
      check(total === a.total, "Price changed. Review your order again.");
      if (total > u.balance)
        throw Object.assign(new Invalid("Insufficient Vault Coins."), {
          shortfall: total - u.balance,
        });
      if (coupon) u.coupons = u.coupons.filter((x) => x !== coupon);
      for (const { p, paid } of lines) {
        const tx = ledger(u, -paid, p.name, t, "Order", { product: p.id });
        u.library.unshift({ id: p.id, receipt: tx.id, paid, t });
        u.cart = u.cart.filter((x) => x !== k);
        if (p.seller !== "studio")
          notify(person(p.seller), "New purchase · " + p.name, t, "Store");
      }
      result = "Order complete · Download from your library";
      break;
    }
    case "revision": {
      const p = prod(a.id);
      check(
        p.status === "Published" &&
          p.seller === u.id &&
          !u.suspended &&
          !p.revision,
      );
      const version = str(a.version, 20);
      check(
        version !== p.version && !p.versions.some((v) => v.id === version),
        "Use a new version number.",
      );
      p.revision = {
        ...upload(db, a),
        id: id(),
        version,
        notes: str(a.notes, 500),
        created: t,
      };
      result = "Update submitted";
      break;
    }
    case "favorite": {
      const l = byId(
        u.library.filter((x) => !x.refunded),
        a.id,
      );
      l.favorite = !l.favorite;
      break;
    }
    case "note":
      Object.assign(
        byId(
          u.library.filter((l) => !l.refunded),
          a.id,
        ),
        {
          folder: String(a.folder).slice(0, 50),
          note: String(a.note).slice(0, 500),
        },
      );
      break;
    case "review": {
      const p = prod(a.id);
      check(owns(u, p));
      p.reviews[u.id] = {
        stars: num(a.stars, 1, 5),
        text: str(a.text, 600),
        t,
      };
      break;
    }
    case "follow": {
      person(a.id);
      check(a.id !== u.id);
      u.following = u.following.includes(a.id)
        ? u.following.filter((i) => i !== a.id)
        : u.following.concat(a.id);
      break;
    }
    case "store":
      u.store = {
        banner: picture(a.preview) || u.store.banner,
        name: str(a.name, 50),
        description: str(a.description, 800),
      };
      break;
    case "submit": {
      check(
        a.rights === true && categories.includes(a.category) && !u.suspended,
        "Confirm distribution rights and category.",
      );
      const p = a.id
        ? prod(a.id)
        : { id: id(), seller: u.id, reviews: {}, versions: [] };
      check(
        p.seller === u.id &&
          (!p.status ||
            ["Draft", "Changes Required", "Rejected"].includes(p.status)),
      );
      if (a.preview) p.preview = picture(a.preview);
      if (a.data) Object.assign(p, upload(db, a));
      check(p.file, "Attach your product.");
      check(
        !a.demo || /^https:\/\/[^\s]+$/.test(str(a.demo, 300)),
        "Use an HTTPS link.",
      );
      Object.assign(p, {
        name: str(a.name, 80),
        description: str(a.description, 1800),
        version: str(a.version, 20),
        compat: str(a.compat),
        license: str(a.license, 500),
        category: a.category,
        price: num(a.price, 0),
        ask: num(a.ask, 0),
        status: a.draft ? "Draft" : "Pending",
        updated: t,
        demo: a.demo || "",
        rightsAt: t,
      });
      if (!a.id) all.push(p);
      result = p.status + " · " + p.id;
      break;
    }
    case "withdraw": {
      let p = prod(a.id);
      check(
        p.seller === u.id && ["Pending", "Under Review"].includes(p.status),
      );
      p.status = "Draft";
      break;
    }
    case "gift": {
      const v = person(str(a.to).toUpperCase());
      check(v !== u && v.joined && !v.banned, "Choose another active member.");
      const start = a.start ? Date.parse(a.start) : t;
      check(
        start >= t && start <= t + 365 * day,
        "Choose a future delivery time within one year.",
      );
      const gift = {
        id: randomUUID(),
        to: v.id,
        from: u.id,
        start,
        end: start + 7 * day,
        type: a.type,
        message: String(a.message || "").slice(0, 150),
      };
      if (a.type === "Product") {
        const p = prod(a.value);
        check(
          p.status === "Published" &&
            !p.exclusive &&
            !owns(v, p) &&
            a.price === price(p, t) &&
            p.seller !== u.id,
          "Check availability and current price.",
        );
        gift.value = p.id;
        gift.cost = a.price;
      } else {
        check(["Seed", "Boost", "VC"].includes(a.type));
        gift.value = num(a.value);
        if (a.type === "VC") {
          check(
            u.history
              .filter((x) => x.kind === "Sent" && date(x.t) === today)
              .reduce((n, x) => n - x.amount, 0) +
              gift.value <=
              c.transfer,
            "Daily transfer limit exceeded.",
          );
          gift.cost = gift.value;
        } else {
          check(u.inventory[a.type] >= gift.value, "Insufficient inventory.");
          u.inventory[a.type] -= gift.value;
          gift.cost = 0;
        }
      }
      ledger(u, -gift.cost, "Reserved gift · " + v.id, t, "Sent", {
        gift: gift.id,
      });
      s.gifts.push(gift);
      result = "Gift reserved for " + v.id;
      break;
    }
    case "claimGift": {
      const gift = byId(s.gifts, a.id);
      check(
        gift.to === u.id &&
          !gift.claimed &&
          !gift.returned &&
          gift.start <= t &&
          gift.end > t,
        "This gift cannot be claimed.",
      );
      if (gift.type === "VC")
        ledger(u, gift.value, "Gift from " + gift.from, t, "Received", {
          gift: gift.id,
        });
      else {
        if (gift.type === "Product")
          check(!prod(gift.value).exclusive, "Product is now restricted.");
        grant(u, gift.type, gift.value, "Gift from " + gift.from);
      }
      gift.claimed = t;
      result = "Gift claimed";
      break;
    }
    case "transfer": {
      const v = person(str(a.to).toUpperCase()),
        n = num(a.amount);
      check(v !== u && v.joined && !v.banned, "Choose another active member.");
      check(
        u.history
          .filter((x) => x.kind === "Sent" && date(x.t) === today)
          .reduce((n, x) => n - x.amount, 0) +
          n <=
          c.transfer,
        "Daily transfer limit exceeded.",
      );
      const msg = String(a.message || "").slice(0, 150);
      let tx = ledger(u, -n, "Gift to " + v.id + " · " + msg, t, "Sent");
      ledger(v, n, "Gift from " + u.id + " · " + msg, t, "Received", {
        from: tx.id,
      });
      result = "Gift sent";
      break;
    }
    case "premium": {
      const v = a.to ? person(str(a.to).toUpperCase()) : u;
      check(v.joined && !v.banned);
      check(a.price === c[String(a.plan).toLowerCase()], "Price changed.");
      membership(v, a.plan, 30, t);
      ledger(u, -a.price, a.plan + " · 30 days · " + v.id, t, "Membership");
      result = "Membership activated";
      break;
    }
    case "redeem": {
      const code = s.codes.find((x) => x.code === str(a.code).toUpperCase());
      check(code, "Unknown code.");
      check(!code.used.includes(u.id), "Already redeemed.");
      check(
        !code.event ||
          s.events.some(
            (e) => e.name === code.event && e.start <= t && e.end > t,
          ),
        "Event inactive.",
      );
      check(t < code.end, "Code expired.");
      check(code.used.length < code.limit, "Code exhausted.");
      check(
        (!code.to || code.to === u.id) &&
          (!code.tier || code.tier === tier(u, t)),
        "This code is restricted.",
      );
      grant(u, code.type, code.value, "Redeemed " + code.code);
      code.used.push(u.id);
      u.claims.push("Code " + code.code);
      result = "Received " + code.value + " " + code.type;
      break;
    }
    case "quiet":
      u.quiet = a.enabled ? [num(a.start, 0, 23), num(a.end, 0, 23)] : null;
      break;
    case "interests":
      check(
        Array.isArray(a.categories) &&
          a.categories.every((x) => categories.includes(x)),
      );
      u.interests = [...new Set(a.categories)];
      break;
    case "profile":
      if (a.theme) {
        check(["Midnight", "Emerald", "Violet", "Gold"].includes(a.theme));
        check(a.theme !== "Gold" || tier(u, t) === "Elite", "Elite theme");
        check(a.theme !== "Violet" || tier(u, t) !== "Free", "Premium theme");
        u.theme = a.theme;
      }
      u.public = !!a.public;
      if (a.preview) u.avatar = picture(a.preview);
      u.name = str(a.name, 45);
      u.bio = String(a.bio || "").slice(0, 200);
      u.goal = num(a.goal, 0);
      check(["en", "te", "hi"].includes(a.lang));
      u.lang = a.lang;
      break;
    case "pref": {
      let field = str(a.field, 40);
      check(
        [
          "light",
          "hidden",
          "privateDiscovery",
          "muteWallet",
          "muteStore",
          "muteActivity",
          "muteMembership",
          "muteFarm",
          "muteDaily",
        ].includes(field),
      );
      u.prefs[field] = !u.prefs[field];
      if (u.prefs.privateDiscovery) u.views = [];
      break;
    }
    case "shortcuts":
      check(
        Array.isArray(a.items) &&
          a.items.length === 4 &&
          a.items.every((x) => typeof x === "string" && /^\w+$/.test(x)),
      );
      u.shortcuts = a.items;
      break;
    case "read":
      u.read = t;
      break;
    case "ticket": {
      const item = a.receipt
        ? u.library.find((l) => l.receipt === a.receipt && !l.refunded)
        : null;
      check(!a.receipt || item);
      s.tickets.unshift({
        id: id(),
        user: u.id,
        evidence: picture(a.preview),
        receipt: item?.receipt,
        product: item?.id,
        amount: item?.paid,
        department: str(a.department, 40),
        priority: tier(u, t),
        status: "Open",
        messages: [{ by: u.id, text: str(a.text, 1500), t }],
      });
      result = "Ticket opened · " + s.tickets[0].id;
      break;
    }
    case "sellerReply": {
      const ticket = byId(s.tickets, a.id);
      check(
        ticket.consult &&
          prod(ticket.product).seller === u.id &&
          !["Resolved", "Closed"].includes(ticket.status),
      );
      ticket.messages.push({ by: "Seller", text: str(a.text, 1000), t });
      ticket.consult = false;
      ticket.status = "In Progress";
      notify(person(ticket.user), "Seller responded · " + ticket.id, t);
      break;
    }
    case "reply": {
      const ticket = byId(s.tickets, a.id);
      check(ticket.user === u.id);
      if (a.rating) ticket.rating = num(a.rating, 1, 5);
      else {
        ticket.status = a.close ? "Closed" : "Open";
        if (!a.close)
          ticket.messages.push({ by: u.id, text: str(a.text, 1500), t });
      }
      break;
    }
    case "clone": {
      check(!s.isClone, "Manage clones from the main bot.");
      if (a.id) {
        const cl = byId(s.clones, a.id);
        check(cl.user === u.id);
        if (a.status === "Deleted") cl.status = "Deleted";
        else if (a.status === "Paused" && cl.status === "Approved")
          cl.status = "Paused";
        else if (a.status === "Approved" && cl.status === "Paused")
          cl.status = "Approved";
        else check(false, "Invalid clone transition.");
      } else {
        check(
          tier(u, t) === "Elite",
          "Elite membership required for registration.",
        );
        const bot = str(a.bot, 32).toLowerCase();
        check(
          /^[a-z][a-z0-9_]{1,28}bot$/.test(bot) &&
            !s.clones.some((c) => c.bot === bot && c.status !== "Deleted"),
          "Enter an available Telegram bot username without @.",
        );
        check(/^@[a-zA-Z0-9_]{5,32}$/.test(a.support));
        s.clones.push({
          id: id(),
          user: u.id,
          name: str(a.name, 30),
          welcome: str(a.welcome, 150),
          support: a.support,
          bot,
          status: "Pending",
        });
      }
      break;
    }
    case "team": {
      const enroll = (v, team) => {
        check(!v.team && !v.banned && v.joined, "Member unavailable.");
        v.team = team.id;
        for (const x of s.teams)
          for (const field of ["requests", "invites"])
            x[field] = (x[field] || []).filter((k) => k !== v.id);
        notify(v, "Joined " + team.name, t);
      };
      if (a.leave || a.manage) {
        const team = byId(s.teams, u.team),
          owner = team.owner === u.id;
        team.moderators ??= [];
        team.requests ??= [];
        team.invites ??= [];
        check(
          a.leave || owner || team.moderators.includes(u.id),
          "Team management access required.",
        );
        const v = a.leave ? u : person(str(a.target).toUpperCase());
        if (a.leave || a.manage === "remove") {
          check(v.team === team.id && (a.leave || (owner && v !== u)));
          team.moderators = team.moderators.filter((x) => x !== v.id);
          delete v.team;
          if (v.id === team.owner) {
            team.owner = users.find((x) => x.team === team.id && !x.banned)?.id;
            if (!team.owner) {
              for (const x of users) if (x.team === team.id) delete x.team;
              s.teams.splice(s.teams.indexOf(team), 1);
            }
          }
        } else if (a.manage === "mod") {
          check(owner && v.team === team.id && v !== u);
          team.moderators = team.moderators.includes(v.id)
            ? team.moderators.filter((x) => x !== v.id)
            : [...team.moderators, v.id];
        } else if (a.manage === "invite") {
          check(
            v.joined && !v.banned && !v.team && !team.invites.includes(v.id),
          );
          team.invites.push(v.id);
          notify(v, "Team invitation · " + team.name, t);
        } else {
          check(
            ["accept", "decline"].includes(a.manage) &&
              team.requests.includes(v.id),
          );
          if (a.manage === "accept") enroll(v, team);
          else {
            team.requests = team.requests.filter((x) => x !== v.id);
            notify(v, team.name + " · Request declined", t);
          }
        }
      } else if (a.id) {
        const team = byId(s.teams, a.id);
        check(!u.team);
        if (team.private && !team.invites?.includes(u.id)) {
          team.requests ??= [];
          check(!team.requests.includes(u.id), "Already requested.");
          team.requests.push(u.id);
          notify(person(team.owner), "Join request · " + u.id, t);
          result = "Request sent";
        } else enroll(u, team);
      } else {
        check(!u.team);
        const team = {
          id: id(),
          name: str(a.name, 50),
          description: str(a.description, 300),
          owner: u.id,
          private: !!a.private,
          logo: picture(a.preview),
        };
        s.teams.push(team);
        enroll(u, team);
      }
      break;
    }
    case "announce": {
      const team = byId(s.teams, u.team);
      check(team.owner === u.id || team.moderators?.includes(u.id));
      team.message = str(a.text, 500);
      for (const v of users.filter((v) => v.team === u.team))
        notify(v, team.name + " · " + team.message, t);
      break;
    }
    case "request":
      check(categories.includes(a.category));
      s.requests.unshift({
        id: id(),
        preview: picture(a.preview),
        category: str(a.category),
        name: str(a.name, 80),
        description: str(a.description, 600),
        price: num(a.price, 0),
        votes: [u.id],
        user: u.id,
        status: "Pending",
        responses: [],
      });
      break;
    case "vote":
    case "respond": {
      const req = byId(s.requests, a.id);
      check(req.status === "Open", "This request is not open.");
      if (a.op === "vote") {
        check(!req.votes.includes(u.id));
        req.votes.push(u.id);
      } else {
        req.responses.push({ by: u.name, text: str(a.text, 300) });
        notify(person(req.user), "Response · " + req.name, t);
      }
      break;
    }
    default:
      return admin(s, db, u, users, perms, a, t);
  }
  return result;
}
function admin(s, db, u, users, perms, a, t) {
  const need = {
    cloneReview: "owner",
    moderate: "review",
    release: "review",
    product: "review",
    fulfill: "review",
    requestReview: "review",
    assignTicket: "support",
    consult: "support",
    ticketAdmin: "support",
    refund: "owner",
    member: "users",
    warning: "users",
    badge: "owner",
    adjust: "owner",
    grant: "owner",
    assign: "owner",
    config: "owner",
    stars: "owner",
    seed: "owner",
    code: "owner",
    bundle: "owner",
    event: "events",
    broadcast: "owner",
    control: "owner",
    role: "owner",
  };
  check(
    Object.hasOwn(need, a.op) &&
      perms.includes(need[a.op]) &&
      a.confirm === true,
    "Administrator permission and confirmation required.",
  );
  const target = () => byId(users, a.id);
  switch (a.op) {
    case "cloneReview": {
      const cl = byId(s.clones, a.id);
      check(
        ["Approved", "Rejected", "Suspended"].includes(a.status) &&
          cl.status !== "Deleted" &&
          a.verified === true,
      );
      cl.status = a.status;
      notify(byId(users, cl.user), "@" + cl.bot + " · " + cl.status, t);
      break;
    }
    case "assign":
      check(Object.hasOwn(roles, a.role) || a.role === "");
      check(!target().owner);
      target().role = a.role;
      break;
    case "role":
      check(
        Object.hasOwn(roles, a.role) &&
          a.list.every((p) => roles["Super Admin"].includes(p)),
      );
      s.roles[a.role] = a.list;
      break;
    case "warning": {
      const v = target();
      check(!v.owner && !v.role);
      v.restricted = t + num(a.hours, 0, 8760) * 3600000;
      notify(v, "Account notice · " + str(a.reason, 300), t, "Moderation");
      break;
    }
    case "badge": {
      const v = target(),
        badge = str(a.badge, 40);
      v.badges = v.badges.includes(badge)
        ? v.badges.filter((x) => x !== badge)
        : [...v.badges, badge];
      notify(v, "Badge updated · " + badge, t);
      break;
    }
    case "member": {
      const v = target();
      check(
        !v.owner &&
          !v.role &&
          ["banned", "frozen", "verified", "suspended"].includes(a.field),
      );
      v[a.field] = !v[a.field];
      notify(v, a.field + " · " + v[a.field], t);
      break;
    }
    case "adjust":
      ledger(
        target(),
        num(a.amount, -1000000),
        "Adjustment · " + str(a.reason),
        t,
        "Admin",
      );
      break;
    case "grant":
      membership(target(), a.plan, num(a.days), t);
      break;
    case "moderate": {
      const p = byId(s.products, a.id);
      check(
        p.seller !== u.id &&
          ["Pending", "Under Review"].includes(p.status) &&
          [
            "Published",
            "Rejected",
            "Changes Required",
            "Under Review",
          ].includes(a.status),
      );
      const seller = byId(users, p.seller);
      if (a.status === "Published") {
        check(
          !seller.suspended &&
            !p.paid &&
            a.ask === p.ask &&
            a.updated === p.updated,
          "Review current terms before approval.",
        );
        ledger(seller, p.ask, "Approved · " + p.name, t, "Seller");
        p.paid = true;
        users
          .filter(
            (v) =>
              v.following.includes(seller.id) ||
              (!v.prefs.privateDiscovery && v.interests?.includes(p.category)),
          )
          .forEach((v) => notify(v, "New release · " + p.name, t, "Store"));
      }
      p.status = a.status;
      p.reason = str(a.reason, 500);
      notify(seller, p.status + " · " + p.name + " · " + p.reason, t, "Store");
      break;
    }
    case "release": {
      const p = byId(s.products, a.id),
        r = p.revision,
        v = byId(users, p.seller);
      check(
        r &&
          r.id === a.revision &&
          p.seller !== u.id &&
          ["Approve", "Reject"].includes(a.decision),
      );
      if (a.decision === "Approve") {
        check(!v.suspended && p.status === "Published");
        p.versions.push({ id: p.version, file: p.file, blob: p.blob });
        Object.assign(p, {
          file: r.file,
          blob: r.blob,
          bytes: r.bytes,
          version: r.version,
          updated: t,
          notes: r.notes,
        });
        for (const buyer of users.filter((x) => owns(x, p)))
          notify(buyer, "Version " + p.version + " · " + p.name, t, "Store");
      } else db.prepare("delete from files where id=?").run(r.blob);
      notify(
        v,
        p.name + " · " + a.decision + " · " + str(a.reason, 500),
        t,
        "Store",
      );
      delete p.revision;
      break;
    }
    case "product": {
      const p = byId(s.products, a.id);
      check(["Published", "Archived"].includes(p.status));
      check(!p.revision || !a.data, "Review the pending update first.");
      const old = price(p, t);
      p.price = num(a.price, 0);
      p.sale = num(a.sale, 0, p.price);
      p.saleUntil = t + num(a.days, 0, 365) * day;
      p.featured = !!a.featured;
      p.exclusive = !!a.exclusive;
      p.status = a.archive ? "Archived" : "Published";
      if (a.preview) p.preview = picture(a.preview);
      if (a.data) {
        check(
          p.version !== str(a.version, 20) &&
            !p.versions.some((v) => v.id === a.version),
        );
        p.versions.push({ id: p.version, file: p.file, blob: p.blob });
        Object.assign(p, upload(db, a), { version: a.version, updated: t });
      }
      for (const v of users) {
        if (price(p, t) < old && v.wish.includes(p.id))
          notify(v, "Price drop · " + p.name, t, "Store");
        if (a.data && owns(v, p)) notify(v, "Update · " + p.name, t, "Store");
      }
      break;
    }
    case "assignTicket": {
      const ticket = byId(s.tickets, a.id);
      check(
        !ticket.assigned || ticket.assigned === u.id || perms.includes("owner"),
      );
      ticket.assigned = ticket.assigned === u.id ? null : u.id;
      break;
    }
    case "consult": {
      const ticket = byId(s.tickets, a.id),
        p = byId(s.products, ticket.product);
      check(
        p.seller !== "studio" &&
          !ticket.consult &&
          !["Closed", "Resolved"].includes(ticket.status),
      );
      ticket.consult = str(a.question, 500);
      notify(byId(users, p.seller), "Support inquiry · " + p.name, t);
      ticket.messages.push({ by: "Support", text: ticket.consult, t });
      break;
    }
    case "ticketAdmin":
    case "refund": {
      const ticket = byId(s.tickets, a.id),
        v = byId(users, ticket.user);
      if (a.op === "refund") {
        const l = v.library.find(
          (x) => x.receipt === ticket.receipt && !x.refunded,
        );
        check(l, "No refundable receipt.");
        ledger(v, l.paid, "Refund · " + l.receipt, t, "Refund");
        l.refunded = t;
        for (const other of s.tickets.filter(
          (x) => x.receipt === l.receipt && x.user === v.id,
        )) {
          other.refunded = t;
          other.consult = false;
          other.status = "Resolved";
        }
        delete byId(s.products, l.id).reviews[v.id];
        ticket.status = "Resolved";
      } else {
        check(
          [
            "Open",
            "In Progress",
            "Resolved",
            "Closed",
            "Awaiting Response",
          ].includes(a.status),
        );
        ticket.status = a.status;
        if (["Resolved", "Closed"].includes(a.status)) ticket.consult = false;
      }
      ticket.messages.push({ by: "Support", text: str(a.text, 1000), t });
      notify(v, "Support · " + ticket.status + " · " + a.text, t);
      break;
    }
    case "stars":
      s.starRate = num(a.rate, 0, 1000);
      break;
    case "config":
      for (const f of Object.keys(defaults)) s.config[f] = num(a[f], 1);
      check(s.config.boxMax >= s.config.boxMin);
      break;
    case "seed": {
      const row = [
        str(a.name, 50),
        num(a.cost),
        num(a.hours, 1, 8760),
        num(a.reward),
        a.start ? Date.parse(a.start) : 0,
        a.end ? Date.parse(a.end) : 0,
      ];
      check(
        Number.isFinite(row[4]) &&
          Number.isFinite(row[5]) &&
          (!row[5] || row[5] > row[4]),
      );
      s.seeds[num(a.index, 0, s.seeds.length)] = row;
      break;
    }
    case "bundle": {
      if (a.id) {
        const b = byId(s.bundles, a.id);
        b.archived = true;
        break;
      }
      const ids = [
        ...new Set(
          str(a.ids, 300)
            .split(",")
            .map((x) => x.trim()),
        ),
      ];
      check(
        ids.length >= 2 &&
          ids.length <= 10 &&
          ids.every((k) => byId(s.products, k).status === "Published"),
        "Select 2–10 different published product IDs.",
      );
      s.bundles.push({
        id: id(),
        ids,
        name: str(a.name, 60),
        discount: num(a.discount, 1, 90),
        end: t + num(a.days, 1, 365) * day,
      });
      break;
    }
    case "code": {
      let code = str(a.code, 40).toUpperCase();
      check(!s.codes.some((x) => x.code === code), "Code already exists.");
      const n = num(a.quantity ?? 1, 1, 100);
      check(
        [
          "VC",
          "Product",
          "Pro",
          "Elite",
          "Badge",
          "Boost",
          "Spin",
          "Box",
          "Seed",
          "Coupon",
        ].includes(a.type),
      );
      if (a.type === "Product")
        check(byId(s.products, a.value).status === "Published");
      else if (a.type !== "Badge")
        num(
          a.value,
          1,
          a.type === "Coupon"
            ? 90
            : ["Pro", "Elite"].includes(a.type)
              ? 365
              : 1000000,
        );
      if (a.to) check(byId(users, a.to).joined);
      if (a.event) check(s.events.some((e) => e.name === a.event && e.end > t));
      for (let i = 0; i < n; i++)
        s.codes.push({
          code:
            n === 1
              ? code
              : code.slice(0, 27) +
                "-" +
                randomUUID().slice(0, 12).toUpperCase(),
          event: a.event || "",
          value: str(a.value),
          type: str(a.type),
          limit: num(a.limit),
          end: t + num(a.days) * day,
          to: a.to || "",
          tier: a.tier || "",
          used: [],
        });
      break;
    }
    case "broadcast": {
      if (a.id) {
        const b = byId(s.broadcasts, a.id);
        check(
          (!b.sent || b.queue?.length) &&
            b.status !== "Cancelled" &&
            ["Cancelled", "Paused", "Scheduled"].includes(a.status),
        );
        b.status = b.sent && a.status === "Scheduled" ? "Sending" : a.status;
      } else {
        const start = a.start ? Date.parse(a.start) : t;
        check(Number.isFinite(start));
        check(
          !a.media || (a.push && Object.hasOwn(s.media || {}, a.media)),
          "Select a saved Telegram attachment and enable Telegram delivery.",
        );
        check(
          !a.url || (/^https:\/\/[^\s]+$/.test(str(a.url, 400)) && a.push),
          "Links require Telegram delivery and HTTPS.",
        );
        s.broadcasts.push({
          push: !!a.push,
          media: a.media || "",
          url: a.url || "",
          ok: 0,
          failed: 0,
          id: id(),
          text: str(a.text, a.media ? 1000 : 1200),
          lang: a.lang,
          tier: a.tier,
          start,
          status: "Scheduled",
        });
      }
      break;
    }
    case "event": {
      const start = Date.parse(a.start);
      check(Number.isFinite(start));
      s.events.push({
        name: str(a.name),
        goal: num(a.goal),
        reward: num(a.reward),
        start,
        end: start + num(a.days, 1, 365) * day,
      });
      break;
    }
    case "requestReview": {
      const r = byId(s.requests, a.id);
      check(r.status === "Pending" && ["Open", "Rejected"].includes(a.status));
      r.status = a.status;
      r.reason = str(a.reason, 350);
      notify(
        byId(users, r.user),
        r.name + " · " + r.status + " · " + r.reason,
        t,
      );
      break;
    }
    case "fulfill": {
      const req = byId(s.requests, a.id),
        p = byId(s.products, a.product);
      check(p.status === "Published");
      check(req.status === "Open");
      req.status = "Fulfilled";
      req.product = p.id;
      users
        .filter((v) => req.votes.includes(v.id))
        .forEach((v) => notify(v, "Request fulfilled · " + p.name, t));
      break;
    }
    case "control":
      s.channels = String(a.channels || "")
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);
      check(
        s.channels.length <= 5 &&
          s.channels.every((c) => /^@[a-zA-Z0-9_]{5,32}$/.test(c)),
        "Use up to five public @channel names.",
      );
      s.windowStart = a.windowStart ? Date.parse(a.windowStart) : 0;
      s.windowEnd = a.windowEnd ? Date.parse(a.windowEnd) : 0;
      check(
        Number.isFinite(s.windowStart) &&
          Number.isFinite(s.windowEnd) &&
          (!s.windowEnd || s.windowEnd > s.windowStart),
      );
      s.greeting = String(a.greeting || "")
        .trim()
        .slice(0, 150);
      s.faq = String(a.faq || "")
        .trim()
        .slice(0, 1000);
      s.maintenance = String(a.maintenance || "").slice(0, 300);
      s.paused = String(a.paused || "")
        .split(",")
        .map((s) => s.trim())
        .filter((x) =>
          [
            "daily",
            "spin",
            "box",
            "transfer",
            "plant",
            "checkout",
            "submit",
            "redeem",
            "team",
            "request",
            "premium",
            "mission",
            "clone",
            "gift",
            "seedBuy",
            "expand",
            "fertilize",
            "review",
            "shield",
            "announce",
            "store",
            "follow",
            "respond",
            "vote",
            "cart",
            "wish",
            "boost",
            "water",
            "level",
          ].includes(x),
        );
      break;
  }
  const { data, preview, ...details } = a;
  s.audit.unshift({ actor: u.id, t, details });
  return "Action recorded";
}
export function snapshot(s, key, owner, t = Date.now()) {
  const u = s.users[key],
    perms = permissions(s, key, owner),
    users = Object.values(s.users).filter((x) => x.joined),
    can = (p) => perms.includes(p);
  check(!u.banned, "Account banned. Contact @DEVILHASHJ.");
  check(!maintenance(s, t) || perms.length, maintenance(s, t));
  if (!u.joined) return { u, now: t, config: s.config };
  const achievements = (v) => [
    ...v.badges,
    ...[
      ["First Purchase", count(v, "Order")],
      ["First Sale", count(v, "Seller")],
      ["First Harvest", v.history.some((h) => h.plant)],
      ["Streak Master", v.streak >= 7],
      ["Referral King", count(v, "Referral") >= 10],
      ["Verified Creator", v.verified],
      ["Master Farmer", v.history.filter((h) => h.plant).length >= 25],
      ["Super Buyer", count(v, "Order") >= 10],
      ["VaultX Legend", v.xp >= 7500],
    ]
      .filter((x) => x[1])
      .map((x) => x[0]),
  ];
  const products = s.products
    .filter(
      (p) =>
        p.status === "Published" ||
        p.seller === u.id ||
        owns(u, p) ||
        can("review") ||
        (can("reports") && p.status === "Archived"),
    )
    .map((p) => {
      let seller = users.find((v) => v.id === p.seller);
      const {
        blob,
        ask,
        reason,
        versions,
        reviews,
        revision,
        impressions = {},
        ...rest
      } = p;
      const receipts =
        p.seller === u.id
          ? users.flatMap((v) => v.library.filter((l) => l.id === p.id))
          : [];
      return {
        ...rest,
        versions: versions.map((v) => v.id),
        reviews: Object.values(reviews),
        sellerName: seller?.store.name || seller?.name || "VaultX Studio",
        verified: seller?.verified || !seller,
        store: seller?.store,
        followers: users.filter((v) => v.following.includes(p.seller)).length,
        sales: users.reduce(
          (n, v) =>
            n + v.library.filter((l) => l.id === p.id && !l.refunded).length,
          0,
        ),
        recentSales: users.reduce(
          (n, v) =>
            n +
            v.library.filter(
              (l) => l.id === p.id && !l.refunded && l.t >= t - 7 * day,
            ).length,
          0,
        ),
        current: price(p, t),
        ...(can("review") || p.seller === u.id
          ? {
              ask,
              reason,
              revision: revision
                ? {
                    id: revision.id,
                    version: revision.version,
                    notes: revision.notes,
                  }
                : null,
              insights: {
                views: impressions[month(t)] || 0,
                wishlist: users.filter((v) => v.wish.includes(p.id)).length,
                orders: receipts.filter(
                  (l) => !l.refunded && month(l.t) === month(t),
                ).length,
                refunds: receipts.filter((l) => l.refunded).length,
                volume: receipts.reduce(
                  (n, l) =>
                    n + (!l.refunded && month(l.t) === month(t) ? l.paid : 0),
                  0,
                ),
              },
            }
          : {}),
      };
    });
  const periods = [0, t - (t % day), t - 7 * day, t - 30 * day];
  const board = users
    .filter((v) => !v.prefs.hidden && !v.banned)
    .map((v) => ({
      id: v.id,
      name: v.name,
      team: v.team,
      stats: periods.map((start) => {
        const h = v.history.filter((x) => x.t >= start);
        return {
          ...(start === 0 ? { Season: seasonXp(v, t) } : {}),
          Earnings: h.reduce(
            (n, x) =>
              n +
              (!["Received", "Refund"].includes(x.kind)
                ? Math.max(x.amount, 0)
                : 0),
            0,
          ),
          Harvests: h.filter((x) => x.plant).length,
          Sales: users.reduce(
            (n, x) =>
              n +
              x.library.filter(
                (l) =>
                  !l.refunded &&
                  l.t >= start &&
                  s.products.find((p) => p.id === l.id)?.seller === v.id,
              ).length,
            0,
          ),
          Purchases: count(v, "Order", start),
          Referrals: count(v, "Referral", start),
          ...(!start
            ? { XP: v.xp, Streak: v.streak, Badges: achievements(v).length }
            : {}),
        };
      }),
    }));
  const paired = {};
  for (const v of users) {
    const goods = v.library.filter((l) => !l.refunded && l.paid > 0);
    for (const l of goods)
      for (const other of goods)
        if (l.id !== other.id) {
          const scores = (paired[l.id] ??= {});
          scores[other.id] = (scores[other.id] || 0) + 1;
        }
  }
  for (const p of products)
    p.paired = Object.entries(paired[p.id] || {})
      .sort((a, b) => b[1] - a[1])
      .map((x) => x[0])
      .slice(0, 4);
  let admin;
  if (perms.length) {
    admin = { perms };
    if (can("users") || can("owner"))
      admin.users = users.map((v) => ({
        id: v.id,
        name: v.name,
        balance: v.balance,
        joined: v.joined,
        flags: alerts(v, t),
        badges: v.badges,
        restricted: v.restricted,
        role: v.owner ? "Owner" : v.role,
        banned: v.banned,
        frozen: v.frozen,
        suspended: v.suspended,
        verified: v.verified,
        plan: tier(v, t),
        history: can("owner") ? v.history : undefined,
      }));
    if (can("owner"))
      Object.assign(admin, {
        channels: s.channels || [],
        audit: s.audit,
        clones: s.clones,
        broadcasts: s.broadcasts.map(({ queue, ...b }) => ({
          ...b,
          remaining: queue?.length || 0,
        })),
        codes: s.codes,
        payments: Object.values(s.payments)
          .filter((x) => x.charge)
          .map(({ user, stars, coins, paid, refunded, charge }) => ({
            user,
            stars,
            coins,
            paid,
            refunded,
            charge,
          })),
        exceptions: s.paymentExceptions,
        roles: s.roles,
        maintenance: s.maintenance,
        windowStart: s.windowStart,
        windowEnd: s.windowEnd,
        media: Object.keys(s.media || {}),
        paused: s.paused,
      });
    if (can("reports")) {
      let h = users
        .flatMap((v) => v.history)
        .filter((x) => !["Received", "Sent"].includes(x.kind));
      admin.metrics = {
        Members: users.length,
        Active: users.filter((v) => v.active >= t - day).length,
        Premium: users.filter((v) => tier(v, t) !== "Free").length,
        Banned: users.filter((v) => v.banned).length,
        Products: s.products.filter((p) => p.status === "Published").length,
        Pending: s.products.filter((p) => p.status === "Pending").length,
        Orders: h.filter((x) => x.kind === "Order").length,
        Sellers: new Set(
          s.products
            .filter((p) => p.status === "Published")
            .map((p) => p.seller),
        ).size,
        Circulating: users.reduce((n, x) => n + x.balance, 0),
        Issued: h.reduce((n, x) => n + Math.max(0, x.amount), 0),
        Spent: h.reduce((n, x) => n - Math.min(0, x.amount), 0),
        Plants: users.flatMap((v) => v.farm).length,
        Referrals: h.filter((x) => x.kind === "Referral").length,
        Tickets: s.tickets.filter(
          (x) => !["Closed", "Resolved"].includes(x.status),
        ).length,
      };
      admin.growth = Array.from(
        { length: 30 },
        (_, i) =>
          users.filter((v) => date(v.joined) === date(t - (29 - i) * day))
            .length,
      );
    }
  }
  return {
    clones: s.clones.filter((x) => x.user === u.id && x.status !== "Deleted"),
    bundles: s.bundles.filter(
      (b) =>
        !b.archived &&
        b.end > t &&
        b.ids.every((k) =>
          products.some((p) => p.id === k && p.status === "Published"),
        ),
    ),
    gifts: s.gifts.filter(
      (g) => g.from === u.id || (g.to === u.id && g.start <= t),
    ),
    profiles: users
      .filter((v) => v.public && !v.banned)
      .map((v) => ({
        id: v.id,
        name: v.name,
        bio: v.bio,
        avatar: v.avatar,
        badges: achievements(v),
        xp: v.xp,
        tier: tier(v, t),
      })),
    now: t,
    u: { ...u, badges: achievements(u) },
    admin,
    starRate: s.starRate,
    config: s.config,
    products,
    board,
    greeting: s.greeting,
    faq: s.faq,
    teams: projectTeams(s, u, t),
    season: seasonXp(u, t),
    priorSeasons: u.seasons || [],
    inquiries: s.tickets
      .filter(
        (x) =>
          x.consult &&
          !["Closed", "Resolved"].includes(x.status) &&
          s.products.some((p) => p.id === x.product && p.seller === u.id),
      )
      .map((x) => ({ id: x.id, question: x.consult, product: x.product })),
    requests: s.requests
      .filter(
        (r) =>
          r.user === u.id ||
          can("review") ||
          ["Open", "Fulfilled"].includes(r.status),
      )
      .map(({ votes, reason, ...r }) => ({
        ...r,
        total: votes.length,
        voted: votes.includes(u.id),
        reason: can("review") || r.user === u.id ? reason : undefined,
      })),
    events: s.events,
    tickets: s.tickets.filter((x) => x.user === u.id || can("support")),
    refs: users
      .filter((v) => v.ref === u.id)
      .map((v) => ({ id: v.id, qualified: v.qualified })),
    missions: missions(s, u, t),
    seeds: s.seeds,
    slots: slots(u, t),
    tier: tier(u, t),
    categories,
  };
}

export function tick(s, t = Date.now()) {
  const users = Object.values(s.users).filter((v) => v.joined && !v.banned);
  const hour = new Date(t).getUTCHours();
  if (s.season !== month(t)) {
    const last = Date.parse(month(t) + "-01") - 1;
    const ranked = users
      .filter((v) => !v.prefs.hidden)
      .map((v) => ({ v, xp: seasonXp(v, last) }))
      .filter((x) => x.xp > 0)
      .sort((a, b) => b.xp - a.xp);
    for (const [i, { v, xp }] of ranked.entries()) {
      const rank = ranked.findIndex((x) => x.xp === xp) + 1;
      (v.seasons ??= []).unshift({ month: month(last), rank, xp });
      if (rank === 1 && !v.badges.includes("Season Champion"))
        v.badges.push("Season Champion");
      notify(v, month(last) + " · Season #" + rank + " · " + xp + " XP", t);
    }
    s.season = month(t);
  }
  for (const v of users) {
    const [a, b] = v.quiet || [0, 0];
    if (a <= b ? hour >= a && hour < b : hour >= a || hour < b) continue;
    for (const p of v.farm)
      if (p.due <= t && !p.reminded) {
        notify(v, p.name + " ready to harvest", t, "Farm");
        p.reminded = true;
      }
    if (v.until > t && v.until - t <= day && v.expiryNotice !== v.until) {
      notify(v, "Membership expires within 24 hours", t, "Membership");
      v.expiryNotice = v.until;
    }
    if (hour >= 10 && v.last !== date(t) && v.dailyNotice !== date(t)) {
      notify(v, "Daily check-in available", t, "Daily");
      v.dailyNotice = date(t);
    }
  }
  for (const g of s.gifts) {
    if (g.claimed || g.returned) continue;
    if (g.end <= t) {
      const sender = byId(Object.values(s.users), g.from);
      if (sender.frozen) continue;
      if (["Seed", "Boost"].includes(g.type))
        sender.inventory[g.type] = (sender.inventory[g.type] || 0) + g.value;
      ledger(sender, g.cost, "Expired gift returned", t, "Refund", {
        gift: g.id,
      });
      g.returned = t;
    } else if (g.start <= t && !g.notice) {
      notify(
        byId(Object.values(s.users), g.to),
        "Gift from " + g.from + " · " + g.message,
        t,
      );
      g.notice = t;
    }
  }
  for (const b of s.broadcasts)
    if (b.status === "Scheduled" && b.start <= t) {
      const audience = users.filter(
        (v) =>
          (!b.lang || v.lang === b.lang) && (!b.tier || tier(v, t) === b.tier),
      );
      for (const v of audience) notify(v, b.text, t, "Announcement");
      b.sent = t;
      b.delivered = audience.length;
      if (b.push && audience.length) {
        b.queue = audience.map((v) => v.id);
        b.status = "Sending";
      } else b.status = "Delivered";
    }
}

// Only the Telegram update worker settles charges. HTTP clients request quotes only.
function available(s, u, t) {
  return (
    u?.joined &&
    !u.banned &&
    !u.frozen &&
    !(u.restricted > t) &&
    !maintenance(s, t) &&
    s.starRate > 0
  );
}
export function starQuote(s, key, a, t = Date.now()) {
  const u = s.users[key];
  check(available(s, u, t), "Star purchases unavailable. Contact /paysupport.");
  check(
    [100, 500, 1000].includes(a.coins) && a.rate === s.starRate,
    "Price changed. Reopen your wallet.",
  );
  const stars = (a.coins / 100) * s.starRate;
  for (const [k, p] of Object.entries(s.payments)) {
    if (!p.charge && !p.approved && p.expires < t) delete s.payments[k];
    else if (p.user === u.id && p.created > t - 3000)
      check(false, "Please wait a few seconds.");
  }
  const payload = randomUUID();
  s.payments[payload] = {
    user: u.id,
    coins: a.coins,
    stars,
    created: t,
    expires: t + 900000,
  };
  return {
    title: "VaultX · " + a.coins + " VC",
    description:
      "Credit " +
      a.coins +
      " virtual Vault Coins to " +
      u.id +
      ". No cash value or withdrawals. Help: /paysupport",
    payload,
    currency: "XTR",
    provider_token: "",
    prices: [{ label: a.coins + " Vault Coins", amount: stars }],
  };
}
function matches(p, u, data) {
  return (
    p &&
    u &&
    u.id === p.user &&
    data.currency === "XTR" &&
    p.stars === data.total_amount
  );
}
export function precheckout(s, q, t = Date.now()) {
  const u = s.users[String(q.from.id)],
    p = s.payments[q.invoice_payload];
  if (
    !available(s, u, t) ||
    !matches(p, u, q) ||
    p.charge ||
    p.expires <= t ||
    p.stars !== (p.coins / 100) * s.starRate ||
    (p.approved && p.approved !== q.id)
  )
    return false;
  p.approved = q.id;
  return true;
}
export function settleStars(s, m, t = Date.now()) {
  const refund = !!m.refunded_payment,
    data = m.refunded_payment || m.successful_payment;
  const charge = data.telegram_payment_charge_id,
    p = s.payments[data.invoice_payload],
    u = s.users[String(m.chat.id)];
  const existing = Object.values(s.payments).find((x) => x.charge === charge);
  if (
    !charge ||
    !matches(p, u, data) ||
    !p.approved ||
    (existing && existing !== p) ||
    (p.charge && p.charge !== charge) ||
    (refund && !existing)
  ) {
    if (!s.paymentExceptions.some((x) => x.charge === charge))
      s.paymentExceptions.push({
        charge,
        t,
        user: u?.id,
        reason: "Unmatched Telegram charge — review in BotFather",
      });
    return;
  }
  if (refund) {
    if (p.refunded) return;
    p.refunded = t;
    const debit = Math.min(u.balance, p.coins);
    ledger(
      u,
      -debit,
      "Telegram Stars refund · " + p.stars + " ⭐",
      t,
      "Stars refund",
    );
    if (debit < p.coins) {
      u.frozen = true;
      s.paymentExceptions.push({
        charge,
        t,
        user: u.id,
        reason: "Refund shortfall · " + (p.coins - debit) + " VC",
      });
    }
  } else {
    if (existing) return;
    p.charge = charge;
    p.paid = t;
    const tx = ledger(
      u,
      p.coins,
      "Telegram Stars · " + p.stars + " ⭐",
      t,
      "Stars",
      { stars: p.stars },
    );
    p.receipt = tx.id;
  }
  u.rev++;
  return refund
    ? "Stars refund recorded · /paysupport"
    : "✅ " +
        p.coins +
        " VC credited · Balance " +
        u.balance +
        " VC · Receipt " +
        p.receipt;
}
