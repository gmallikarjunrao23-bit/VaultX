import test from "node:test";
import assert from "node:assert/strict";
import {
  manage,
  starQuote,
  precheckout,
  settleStars,
  account,
  action,
  snapshot,
  storage,
  download,
  day,
} from "../core.js";
function fixture() {
  const { run, db } = storage(":memory:");
  const t = Date.UTC(2026, 0, 5);
  const call = (key, op, args = {}, dt = 0) =>
    run((s, d) =>
      action(s, d, key, "1", { op, rev: s.users[key].rev, ...args }, t + dt),
    );
  const get = (key = "2", dt = 0) => run((s) => snapshot(s, key, "1", t + dt));
  const join = (key, ref) => {
    run((s) => {
      account(s, key, "Same Name", ref, t).owner = key === "1";
    });
    call(key, "join", { accept: true, lang: "en" });
  };
  join("1");
  join("2");
  join("3", get().u.id);
  const owner = (op, args) => call("1", op, { ...args, confirm: true });
  return { call, get, join, owner, run, db };
}
test("Star checkout validates identity, currency, amount, expiry and duplicate delivery", () => {
  const { get, run, owner, call } = fixture();
  const t = Date.UTC(2026, 0, 5);
  const invoice = run((s) => starQuote(s, "2", { coins: 100, rate: 20 }, t));
  assert.equal(invoice.prices[0].amount, 20);
  const q = {
    id: "query",
    from: { id: 2 },
    currency: "XTR",
    invoice_payload: invoice.payload,
    total_amount: 20,
  };
  const approve = (change = {}, time = t) =>
    run((s) => precheckout(s, { ...q, ...change }, time));
  assert.equal(approve({ from: { id: 3 } }), false);
  assert.equal(approve({ total_amount: 1 }), false);
  assert.equal(approve({ currency: "USD" }), false);
  assert.equal(approve({}, t + day), false);
  assert.ok(approve());
  assert.equal(approve({ id: "second" }), false);
  const payment = { ...q, telegram_payment_charge_id: "receipt" };
  const deliver = (field = "successful_payment") =>
    run((s) => settleStars(s, { chat: { id: 2 }, [field]: payment }, t + day));
  assert.throws(() => call("2", "settleStars", payment));
  deliver();
  deliver();
  assert.equal(get().u.balance, 105);
  assert.equal(get().u.history.filter((h) => h.kind === "Stars").length, 1);
  assert.equal(approve(), false);
  deliver("refunded_payment");
  deliver("refunded_payment");
  assert.equal(get().u.balance, 5);
  assert.throws(() => call("2", "stars", { rate: 1, confirm: true }));
  run((s) => manage(s, "1", "1", { op: "stars", value: 0 }));
  assert.throws(() =>
    run((s) => starQuote(s, "2", { coins: 100, rate: 0 }, t + day)),
  );
});
test("chat review, approval, duplicate click and buyer delivery share the same database", async () => {
  const { native } = await import("../native.js");
  const { call, get, run } = fixture();
  call("2", "submit", {
    name: "Notes",
    description: "Notes for class",
    category: get().categories[0],
    file: "notes.txt",
    data: "YQ==",
    version: "1",
    compat: "any",
    license: "MIT",
    ask: 23,
    price: 4,
    rights: true,
  });
  const p = get().products.at(-1);
  const notices = [],
    files = [];
  const chat = (key, data) =>
    native({
      store: { run },
      key,
      owner: "1",
      api: async (method, msg) => notices.push(msg),
      deliver: async (k, name) => files.push(name),
      send: async (text, rows) => ({ text, rows }),
      op: data.split(":")[0],
      m: {},
      state: get(key),
      q: { data },
      translate: (k, n) => n,
    });
  assert.equal(get().u.balance, 5);
  await assert.rejects(chat("3", "item:" + p.id));
  const review = await chat("1", "review:" + p.id);
  const approval = await chat("1", review.rows[1][0].callback_data);
  const publish = approval.rows[0][0].callback_data;
  await assert.rejects(chat("2", publish));
  await chat("1", publish);
  await assert.rejects(chat("1", publish));
  assert.equal(get().u.balance, 28);
  assert.equal(notices[0].chat_id, "2");
  const buy = (await chat("3", "item:" + p.id)).rows[0][0].callback_data;
  await chat("3", buy);
  await assert.rejects(chat("3", buy));
  assert.deepEqual(files, ["notes.txt"]);
  assert.equal(get("3").u.balance, 1);
});
test("welcome once, daily flat for 30 days, referral once after 24 hours", () => {
  const { call, get, run } = fixture();
  assert.equal(get().u.balance, 5);
  assert.throws(() => call("2", "join", { accept: true, lang: "en" }));
  run((s) => {
    s.users["3"].until = Date.now() + 365 * day;
    s.users["3"].plan = "Elite";
  });
  call("3", "daily");
  assert.throws(() => call("3", "daily"));
  assert.equal(get().u.balance, 5);
  for (let i = 1; i < 30; i++) call("3", "daily", {}, day * i);
  assert.equal(get().u.balance, 8);
  assert.equal(get("3").u.balance, 35);
  for (const op of [
    "spin",
    "seedBuy",
    "harvest",
    "mission",
    "box",
    "premium",
    "redeem",
    "level",
    "claimGift",
    "transfer",
    "grant",
  ])
    assert.throws(() => call("3", op));
  assert.equal(get("3").u.balance, 35);
});
test("old account balance and library survive the one-time rate change", () => {
  const { run, get, call } = fixture();
  call("2", "checkout", { ids: ["3"], total: 0 });
  run((s) => {
    delete s.storeEdition;
    s.config = { welcome: 50, daily: 10, referral: 25 };
    s.users["2"].balance = 231;
    s.users["2"].history[0].amount += 226;
  });
  assert.equal(get().u.balance, 231);
  assert.equal(get().u.library.length, 1);
  assert.deepEqual(get().config, { welcome: 5, daily: 1, referral: 3 });
  run((s) => manage(s, "1", "1", { op: "rate", field: "daily", value: 2 }));
  assert.equal(get().config.daily, 2);
});
test("owner controls, adjustments and refunds cannot be replayed", () => {
  const { call, run, get } = fixture(),
    id = get().u.id;
  const edit = (a) => run((s) => manage(s, "1", "1", a));
  assert.throws(() =>
    run((s) =>
      manage(s, "2", "1", { op: "adjust", amount: 1, id, reason: "test" }),
    ),
  );
  edit({ op: "adjust", amount: 25, id, reason: "missing payment" });
  edit({ op: "member", id, field: "frozen" });
  assert.throws(() => call("2", "checkout", { ids: ["1"], total: 25 }));
  edit({ op: "member", id, field: "frozen" });
  const receipt = call("2", "checkout", { ids: ["1"], total: 25 });
  const refund = () => edit({ op: "refund", id, receipt });
  refund();
  assert.throws(refund);
  assert.equal(get().u.balance, 30);
  assert.throws(() =>
    run((s, db) => download(s, db, s.users["2"], s.products[0], [])),
  );
  edit({ op: "role", id, value: "Product Reviewer" });
  assert.deepEqual(get().admin.perms, ["review"]);
  edit({ op: "toggle", field: "daily" });
  assert.throws(() => call("2", "daily"));
  edit({ op: "pause" });
  assert.throws(() => call("3", "daily"));
});
test("admin confirmation is bound to the owner and consumed once", async () => {
  const { native } = await import("../native.js");
  const { run, get } = fixture();
  const chat = (key, data, text) =>
    native({
      store: { run },
      key,
      owner: "1",
      m: { text },
      q: data ? { data } : null,
      op: data?.split(":")[0],
      send: (text, rows) => ({ text, rows }),
      state: get(key),
      translate: (k, n) => n,
    });
  const admin = await chat("1", "admin");
  assert.ok(admin.rows.flat().some((b) => b.text === "Members"));
  await chat("1", "a_adjust:" + get().u.id);
  const proposal = await chat("1", null, "+7 correction");
  const token = proposal.rows[0][0].callback_data;
  assert.equal(get().u.balance, 5);
  await chat("3", token);
  assert.equal(get().u.balance, 5);
  await chat("1", token);
  assert.equal(get().u.balance, 12);
  await assert.rejects(chat("1", token));
  assert.equal(get().u.balance, 12);
});
test("file controls preserve buyer access while hiding and updating a listing", () => {
  const { run, get, call, db } = fixture();
  const p = get().products[2];
  call("2", "checkout", { ids: [p.id], total: 0 });
  const edit = (op, extra = {}) =>
    run((s) =>
      manage(
        s,
        "1",
        "1",
        { op, id: p.id, updated: s.products[2].updated, ...extra },
        Date.now(),
        db,
        "YQ==",
      ),
    );
  edit("replace", { file: "test.txt" });
  edit("archive");
  assert.throws(() => call("3", "checkout", { ids: [p.id], total: 0 }));
  assert.equal(
    run((s, d) => download(s, d, s.users["2"], s.products[2], [])[0]),
    "test.txt",
  );
  edit("price", { value: 3 });
  edit("archive");
  call("3", "checkout", { ids: [p.id], total: 3 });
  assert.equal(get("3").u.balance, 2);
});
test("owner publication gives no free credits and does not require a second reviewer", () => {
  const { get, call } = fixture();
  call("1", "submit", {
    name: "Read me",
    description: "Help",
    category: get().categories[0],
    file: "help.txt",
    data: "YQ==",
    version: "1",
    compat: "any",
    license: "MIT",
    ask: 999,
    price: 3,
    rights: true,
  });
  assert.equal(get().products.at(-1).status, "Published");
  assert.equal(get("1").u.balance, 5);
});
test("failure to scan blocks file uploads", async () => {
  const { scanUpload } = await import("../operations.js");
  await assert.rejects(
    scanUpload("YQ==", ".", "/nonexistent/vault-scanner"),
    /safety check/,
  );
});
test("movie price, owner-only uploads, replay safety, delivery recovery and refund", async () => {
  const { native } = await import("../native.js");
  const { get, run, call } = fixture();
  const admin = (a, k = "1") => run((s) => manage(s, k, "1", a));
  const movie = {
    op: "movieAdd",
    type: "video",
    name: "Test movie",
    poster: "posterId",
    description: "A short film",
    fileId: "secureId",
    unique: "abc",
    rights: true,
    price: 50,
  };
  assert.throws(() => admin(movie, "2"));
  assert.throws(() => admin({ ...movie, rights: false }));
  assert.throws(() => admin({ ...movie, poster: "" }));
  assert.throws(() => admin({ ...movie, description: "" }));
  admin(movie);
  assert.equal(get().movies[0].poster, "posterId");
  assert.equal(get().movies[0].description, "A short film");
  assert.throws(() => admin(movie));
  const { id } = get().movies[0];
  assert.equal(get().movies[0].fileId, undefined);
  assert.equal(
    get().products.some((p) => p.id === id),
    false,
  );
  const delivered = [];
  let failed = true;
  const tap = (data, key = "2") =>
    native({
      store: { run },
      key,
      owner: "1",
      state: get(key),
      m: {},
      q: { data },
      op: data.split(":")[0],
      translate: (k, n) => n,
      send: (text, rows) => ({ text, rows }),
      api: async (method, body) => {
        if (failed) throw Error("offline");
        delivered.push({ method, body });
      },
    });
  await assert.rejects(tap("movieGet:" + id));
  assert.throws(() => call("2", "movieBuy", { id, total: 50 }), /45 more/);
  const user = get().u.id;
  admin({ op: "adjust", id: user, amount: 95, reason: "test" });
  const buy = (await tap("movie:" + id)).rows[0][0].callback_data;
  admin({ op: "movieRate", value: 51 });
  await assert.rejects(tap(buy), /Price changed/);
  admin({ op: "movieRate", value: 50 });
  const resp = await tap(buy);
  assert.match(resp.text, /Delivery failed/);
  assert.equal(get().u.balance, 50);
  await assert.rejects(tap(buy));
  await assert.rejects(tap("movieGet:" + id, "3"));
  failed = false;
  await tap(resp.rows[0][0].callback_data);
  assert.equal(delivered[0].method, "sendVideo");
  assert.equal(delivered[0].body.video, "secureId");
  admin({ op: "movieVisibility", id, hidden: true });
  assert.equal(get("3").movies.length, 0);
  await tap("movieGet:" + id);
  assert.equal(get().u.balance, 50);
  admin({ op: "refund", id: user, receipt: get().u.library[0].receipt });
  assert.equal(get().u.balance, 100);
  await assert.rejects(tap("movieGet:" + id));
});
