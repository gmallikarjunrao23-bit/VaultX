import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
export const day = 86400000,
  date = (t) => new Date(t).toISOString().slice(0, 10);
export const categories =
  "Telegram Bots|Website Templates|Source Codes|Python Projects|College Projects|Educational Resources|Automation Tools|UI/UX Designs|Graphics and Assets|E-books|Digital Templates|Developer Resources|Other Digital Products".split(
    "|",
  );
export const roles = {
  "Super Admin": ["support", "review", "users", "reports"],
  Admin: ["support", "review", "users"],
  "Product Reviewer": ["review"],
  "Support Agent": ["support"],
  Analyst: ["reports"],
};
export const defaults = { welcome: 5, daily: 1, referral: 3 };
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

        if (!s.storeEdition) {
          s.config = { ...defaults };
          s.storeEdition = 1;
          s.chat = {};
          for (const b of s.broadcasts || [])
            if (b.status === "Sending") b.status = "Paused";
        }
        s.starRate ??= s.isClone ? 0 : 20;
        s.payments ??= {};
        s.paymentExceptions ??= [];
        s.broadcasts ??= [];
        s.movies ??= [];
        s.moviePrice ??= 50;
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

      history: [],
      library: [],
      inbox: [],
      prefs: {},
      rev: 0,
      balance: 0,
    };
  }
  return s.users[key];
}

export const price = (p, t) => (p.saleUntil > t ? p.sale : p.price);
export const permissions = (s, key, owner) =>
  key === owner && owner
    ? ["owner", "review", "users", "support", "reports"]
    : s.roles[s.users[key]?.role] || [];
function ledger(u, amount, reason, t, kind = "Reward", meta = {}) {
  check(
    !u.frozen || kind === "Stars" || kind === "Stars refund",
    "Wallet frozen. Please contact support.",
  );
  check(
    Number.isSafeInteger(amount) && u.balance + amount >= 0,
    "Insufficient credits.",
  );
  u.balance += amount;
  const tx = { id: id(), t, reason, amount, kind, ...meta };
  u.history.unshift(tx);
  return tx;
}
const count = (v, k, start) =>
  v.history.filter((h) => h.kind === k && h.t >= start).length;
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
export function maintenance(s, t = Date.now()) {
  return s.maintenance &&
    (!s.windowStart || t >= s.windowStart) &&
    (!s.windowEnd || t < s.windowEnd)
    ? s.maintenance
    : "";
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
  check(!(u.restricted > t), "This account is temporarily restricted.");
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
    return "Welcome to VaultX · +" + c.welcome + " credits";
  }
  check(u.joined, "Finish registration first.");
  let result = "Saved";

  switch (a.op) {
    case "daily": {
      check(
        u.last !== today,
        "Already claimed today. Come back after midnight UTC.",
      );
      u.last = today;
      ledger(u, c.daily, "Check-in · " + today, t);
      result =
        "Daily bonus · +" + c.daily + " credit" + (c.daily === 1 ? "" : "s");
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

    case "movieBuy": {
      check(!s.paused.includes("checkout"), "Purchases are paused.");
      const movie = byId(s.movies, a.id);
      check(
        !movie.hidden && !owns(u, movie),
        "Movie unavailable or already purchased. Check My Movies.",
      );
      check(a.total === s.moviePrice, "Price changed. Open Movies again.");
      const paid = s.moviePrice;
      check(
        u.balance >= paid,
        "You need " + (paid - u.balance) + " more credits.",
      );
      const tx = ledger(u, -paid, "Movie · " + movie.name, t, "Order", {
        movie: movie.id,
      });
      u.library.unshift({
        kind: "movie",
        id: movie.id,
        receipt: tx.id,
        paid,
        t,
      });
      return tx.id;
    }
    case "checkout": {
      check(a.ids?.length === 1);
      const p = prod(a.ids[0]);
      check(
        p.status === "Published" && !owns(u, p) && p.seller !== u.id,
        "File unavailable or already owned. Check My Files.",
      );
      const paid = price(p, t);
      check(a.total === paid, "Price changed. Open the file again.");
      const tx = ledger(u, -paid, p.name, t, "Order", { product: p.id });
      u.library.unshift({ id: p.id, receipt: tx.id, paid, t });
      return tx.id;
    }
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

      if (key === owner) {
        p.status = "Published";
        p.ask = 0;
        p.seller = "studio";
        s.audit.unshift({
          actor: u.id,
          t,
          details: { op: "Add file", id: p.id },
        });
      }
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
    case "moderate": {
      check(
        perms.includes("review") && a.confirm === true,
        "Admin access required.",
      );
      const p = prod(a.id);
      check(
        p.seller !== u.id && p.updated === a.updated,
        "Review the current file first.",
      );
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
          !seller.banned &&
            !seller.suspended &&
            !p.paid &&
            a.ask === p.ask &&
            a.updated === p.updated,
          "Review current terms before approval.",
        );
        ledger(seller, p.ask, "Approved · " + p.name, t, "Seller");
        p.paid = true;
      }
      p.status = a.status;
      p.reason = str(a.reason, 500);

      s.audit.unshift({
        actor: u.id,
        t,
        details: { op: a.status, id: p.id, amount: p.ask, reason: p.reason },
      });
      break;
    }
    default:
      check(false, "This option has been removed. Send /start.");
  }
  return result;
}
export function snapshot(s, key, owner, t = Date.now()) {
  const u = s.users[key],
    perms = permissions(s, key, owner);
  return {
    u,
    config: s.config,
    starRate: s.starRate,
    moviePrice: s.moviePrice,
    movies: s.movies
      .filter((p) => !p.hidden || owns(u, p) || key === owner)
      .map(({ id, name, hidden, poster, description }) => ({
        id,
        name,
        hidden,
        poster,
        description,
      })),
    admin: perms.length ? { perms } : null,
    categories,
    products: s.products
      .filter(
        (p) =>
          p.status === "Published" ||
          p.seller === u.id ||
          owns(u, p) ||
          perms.includes("review"),
      )
      .map((p) => ({ ...p, current: price(p, t) })),
  };
}
export function movieDelivery(s, key, owner, id) {
  const u = s.users[key],
    movie = byId(s.movies, id);
  check(u?.joined && !u.banned, "Account unavailable.");
  const purchase = u.library.find(
    (l) => l.kind === "movie" && l.id === id && !l.refunded,
  );
  check(key === owner || purchase, "Buy this movie first.");
  return {
    type: movie.type,
    fileId: movie.fileId,
    caption: movie.name + (purchase ? "\nReceipt: " + purchase.receipt : ""),
  };
}
export function manage(s, key, owner, a, t = Date.now(), db, data) {
  const u = s.users[key],
    perms = permissions(s, key, owner);
  check(
    u?.joined && !u.banned && perms.includes("owner") && key === owner,
    "Owner access required.",
  );
  const users = Object.values(s.users),
    v = users.find((x) => x.id === a.id);
  if (v) check(v.joined);
  let message = "Saved.";
  switch (a.op) {
    case "movieAdd": {
      check(
        a.rights === true &&
          ["video", "document"].includes(a.type) &&
          a.price === s.moviePrice,
        "Check the price and permission to distribute this movie.",
      );
      const name = str(a.name, 80),
        fileId = str(a.fileId, 2048),
        unique = str(a.unique, 256);
      check(
        !s.movies.some(
          (x) =>
            x.unique === unique || x.name.toLowerCase() === name.toLowerCase(),
        ),
        "This movie or title already exists.",
      );
      s.movies.unshift({
        id: "m" + id(),
        name,
        poster: str(a.poster, 2048),
        description: str(a.description, 650),
        fileId,
        unique,
        type: a.type,
        hidden: false,
        added: t,
      });
      message = name + " is now available for " + s.moviePrice + " credits.";
      break;
    }
    case "movieRate":
      s.moviePrice = num(a.value, 1, 1000000);
      message = "Each movie now costs " + s.moviePrice + " credits.";
      break;
    case "movieVisibility": {
      const movie = byId(s.movies, a.id);
      check(movie.hidden !== a.hidden && typeof a.hidden === "boolean");
      movie.hidden = a.hidden;
      message = a.hidden
        ? "Movie hidden. Existing buyers keep access."
        : "Movie listed.";
      break;
    }
    case "rate":
      check(Object.hasOwn(defaults, a.field));
      s.config[a.field] = num(a.value, 0, 10000);
      break;
    case "stars":
      s.starRate = num(a.value, 0, 1000);
      break;
    case "pause":
      s.maintenance = s.maintenance
        ? ""
        : "Store temporarily closed. Please try again later.";
      break;
    case "channel":
      s.channels = a.value ? [a.value] : [];
      break;
    case "toggle":
      check(["submit", "checkout", "daily"].includes(a.field));
      s.paused = s.paused.includes(a.field)
        ? s.paused.filter((x) => x !== a.field)
        : [...s.paused, a.field];
      break;
    case "member":
      check(
        v && v !== u && ["banned", "suspended", "frozen"].includes(a.field),
      );
      v[a.field] = !v[a.field];
      v.rev++;
      break;
    case "role":
      check(v && v !== u && ["Product Reviewer", ""].includes(a.value));
      v.role = a.value;
      break;
    case "adjust":
      check(v && a.amount);
      ledger(
        v,
        num(a.amount, -1000000),
        "Correction · " + str(a.reason),
        t,
        "Admin",
      );
      v.rev++;
      break;
    case "refund": {
      check(v);
      const l = v.library.find((x) => x.receipt === a.receipt && !x.refunded);
      check(
        l &&
          l.paid > 0 &&
          v.history.some(
            (h) =>
              h.id === l.receipt && h.kind === "Order" && h.amount === -l.paid,
          ),
        "No refundable purchase.",
      );
      ledger(v, l.paid, "Refund · " + l.receipt, t, "Refund");
      l.refunded = t;
      v.rev++;
      message = "Refunded " + l.paid + " credits.";
      break;
    }
    case "replace": {
      const p = byId(s.products, a.id);
      check(
        ["Published", "Archived"].includes(p.status) && p.updated === a.updated,
        "Reopen the file before replacing it.",
      );
      const next = upload(db, { file: a.file, data });
      p.versions.push({ id: p.version, file: p.file, blob: p.blob });
      Object.assign(p, next, { version: id(), updated: t });
      break;
    }
    case "price":
    case "archive": {
      const p = byId(s.products, a.id);
      check(
        ["Published", "Archived"].includes(p.status) && p.updated === a.updated,
      );
      if (a.op === "price") {
        p.price = num(a.value, 0);
        p.saleUntil = 0;
      } else p.status = p.status === "Published" ? "Archived" : "Published";
      p.updated = t;
      break;
    }
    case "broadcast": {
      const queue = users.filter((v) => v.joined && !v.banned).map((v) => v.id);
      s.broadcasts.unshift({
        id: id(),
        queue,
        text: str(a.value, 1000),
        status: "Sending",
        ok: 0,
        failed: 0,
      });
      message = "Queued for " + queue.length + " members.";
      break;
    }
    case "stop": {
      const b = byId(s.broadcasts, a.id);
      check(b.status === "Sending");
      b.status = "Stopped";
      break;
    }
    default:
      check(false);
  }
  const { fileId, poster, ...details } = a;
  s.audit.unshift({ actor: u.id, t, details });
  return message;
}
function available(s, u, t) {
  return (
    u?.joined &&
    !u.banned &&
    !u.frozen &&
    !(u.restricted > t) &&
    !s.paused.includes("invoice") &&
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
    title: "VaultX · " + a.coins + " credits",
    description:
      "Credit " +
      a.coins +
      " credits to " +
      u.id +
      ". No cash value or withdrawals. Help: /paysupport",
    payload,
    currency: "XTR",
    provider_token: "",
    prices: [{ label: a.coins + " credits", amount: stars }],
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
        reason: "Refund shortfall · " + (p.coins - debit) + " credits",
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
        " credits added · Balance " +
        u.balance +
        " credits · Receipt " +
        p.receipt;
}
