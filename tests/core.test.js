import test from "node:test";
import assert from "node:assert/strict";
import {
  tick,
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
test("single welcome, daily, spin and box claims, stale revision", () => {
  const { get, call } = fixture();
  assert.equal(get().u.balance, 50);
  assert.throws(() => call("2", "join", { accept: true, lang: "en" }));
  for (let op of ["daily", "box", "spin"]) {
    call("2", op);
    assert.throws(() => call("2", op));
  }
  assert.throws(() =>
    call("2", "transfer", { rev: 1, to: get("3").u.id, amount: 1 }),
  );
  assert.equal(get().u.history.length, 4);
});
test("referral requires second day, weekly bonus", () => {
  const { call, get } = fixture();
  for (let i = 0; i < 7; i++) call("3", "daily", {}, i * day);
  assert.equal(get().u.balance, 75);
  assert.equal(get("3").u.balance, 220);
});
test("farm holds matured plants, only one harvest", () => {
  const { call, get } = fixture();
  call("2", "plant", { price: 50, index: 0 });
  assert.equal(get().u.balance, 0);
  assert.throws(() => call("2", "harvest", { id: "all" }));
  call("2", "harvest", { id: "all" }, day * 9);
  assert.equal(get().u.balance, 55);
  assert.throws(() => call("2", "harvest", { id: "all" }, day * 10));
});
test("atomic orders, entitlement, refund, repurchase", () => {
  const { call, get, run, owner } = fixture();
  const read = () =>
    run((s, db) => download(s, db, s.users["2"], s.products[0], []));
  assert.throws(read);
  assert.throws(() => call("2", "checkout", { ids: ["1", "2"], total: 60 }));
  assert.throws(() => call("2", "checkout", { ids: ["1"], total: 1 }));
  assert.equal(get().u.library.length, 0);
  const buy = () => call("2", "checkout", { ids: ["1"], total: 25 });
  buy();
  assert.throws(buy);
  assert.ok(read()[1].length > 0);
  call("2", "ticket", {
    receipt: get().u.library[0].receipt,
    text: "Issue",
    department: "Refund",
  });
  const refund = () => owner("refund", { id: get().tickets[0].id, text: "OK" });
  refund();
  assert.throws(refund);
  assert.throws(read);
  assert.equal(get().u.balance, 50);
  buy();
});
test("numeric owner only, confirmation and custom role restrictions", () => {
  const { call, get, owner } = fixture(),
    id = get().u.id;
  const adjust = { id, amount: 100, reason: "test" };
  assert.throws(() => call("2", "adjust", { ...adjust, confirm: true }));
  assert.throws(() => call("1", "adjust", adjust));
  owner("assign", { id, role: "Support Agent" });
  assert.deepEqual(get().admin.perms, ["support"]);
  assert.throws(() => call("2", "adjust", { ...adjust, confirm: true }));
  owner("adjust", adjust);
  assert.equal(get().u.balance, 150);
  assert.equal(get("1").admin.audit.length, 2);
});
test("gift atomicity, freeze and ledger conservation", () => {
  const { get, call, owner } = fixture(),
    id = get("3").u.id;
  const send = () => call("2", "transfer", { amount: 40, to: id });
  owner("member", { id, field: "frozen" });
  assert.throws(send);
  owner("member", { id, field: "frozen" });
  send();
  assert.throws(send);
  assert.equal(get("3").u.balance + get().u.balance, 100);
});
test("single-use codes and mission claims", () => {
  const { call, get, owner } = fixture();
  owner("code", { code: "A", type: "VC", value: "12", limit: 1, days: 1 });
  call("2", "redeem", { code: "a" });
  for (let key of ["2", "3"])
    assert.throws(() => call(key, "redeem", { code: "A" }));
  const claim = () => call("2", "mission", { id: get().missions[0].key });
  assert.throws(claim);
  call("2", "daily");
  claim();
  assert.throws(claim);
});
test("submission private until publication, approval paid once", () => {
  const { call, get, owner } = fixture();
  call("2", "submit", {
    name: "x",
    description: "a",
    category: get().categories[0],
    file: "note.txt",
    data: "YQ==",
    version: "1",
    compat: "any",
    license: "MIT",
    ask: 23,
    price: 11,
    rights: true,
  });
  const p = get().products.at(-1);
  assert.ok(!get("3").products.find((x) => x.id === p.id));
  const publish = () =>
    owner("moderate", {
      id: p.id,
      ask: 23,
      updated: p.updated,
      status: "Published",
      reason: "Reviewed",
    });
  publish();
  assert.throws(publish);
  assert.equal(get().u.balance, 73);
  assert.equal(get("3").products.at(-1).name, "x");
});
test("scheduled gifts are recipient-only, released once or returned", () => {
  const { call, get, run } = fixture();
  const start = Date.UTC(2026, 0, 6);
  const send = () =>
    call("2", "gift", {
      type: "VC",
      value: 15,
      to: get("3").u.id,
      start: new Date(start).toISOString(),
    });
  send();
  const id = get().gifts[0].id;
  assert.throws(() => call("3", "claimGift", { id }));
  assert.throws(() => call("1", "claimGift", { id }, day));
  call("3", "claimGift", { id }, day);
  assert.throws(() => call("3", "claimGift", { id }, day));
  send();
  run((s) => tick(s, start + day * 8));
  run((s) => tick(s, start + day * 8));
  assert.equal(get().u.balance, 35);
  assert.equal(get("3").u.balance, 65);
});
test("coupons apply to each line once and roll back on failed checkout", () => {
  const { call, owner, get } = fixture();
  owner("code", {
    code: "spring",
    type: "Coupon",
    value: "20",
    limit: 2,
    days: 1,
  });
  call("2", "redeem", { code: "spring" });
  const coupon = get().u.coupons[0].id;
  assert.throws(() => call("2", "checkout", { ids: ["1"], coupon, total: 10 }));
  call("2", "checkout", { ids: ["1"], coupon, total: 20 });
  assert.throws(() => call("2", "checkout", { ids: ["4"], coupon, total: 12 }));
  assert.equal(get().u.balance, 30);
});
test("clone requires Elite, owner approval, scoped controls and no role inheritance", () => {
  const { owner, call, get } = fixture(),
    args = {
      bot: "myfirstbot",
      name: "My store",
      support: "@MYOWNER",
      welcome: "Hello",
    };
  assert.throws(() => call("2", "clone", args));
  owner("grant", { id: get().u.id, plan: "Elite", days: 7 });
  call("2", "clone", args);
  const id = get().clones[0].id;
  assert.throws(() => call("2", "clone", { id, status: "Approved" }));
  owner("cloneReview", { id, status: "Approved", verified: true });
  assert.equal(get().admin, undefined);
  assert.equal(get("3").clones.length, 0);
  assert.throws(() => call("3", "clone", { id, status: "Paused" }));
  call("2", "clone", { id, status: "Paused" });
  assert.equal(get().clones[0].status, "Paused");
});
test("targeted inbox campaign is delivered once; farm reminder respects quiet hours", () => {
  const { owner, call, get, run } = fixture(),
    t = Date.UTC(2026, 0, 5);
  call("2", "plant", { price: 50, index: 0 });
  call("2", "quiet", { enabled: true, start: 11, end: 13 });
  owner("broadcast", { lang: "en", tier: "Free", text: "Hello" });
  run((s) => tick(s, t + day / 2));
  assert.equal(get().u.inbox.filter((n) => n.kind === "Farm").length, 0);
  run((s) => tick(s, t + day / 2 + 3600000));
  assert.equal(get().u.inbox.filter((n) => n.kind === "Farm").length, 1);
  assert.equal(
    get().u.inbox.filter((n) => n.kind === "Announcement").length,
    1,
  );
});

test("private teams require approval, moderator permission and scoped member data", () => {
  const { call, get } = fixture();
  call("2", "team", { private: true, name: "Creators", description: "Team" });
  const id = get().u.team;
  call("3", "team", { id });
  assert.equal(get("3").u.team, undefined);
  assert.equal(get("1").teams[0].requests, undefined);
  const target = get("3").u.id;
  call("2", "team", { manage: "accept", target });
  assert.throws(() => call("3", "announce", { text: "Denied" }));
  call("2", "team", { manage: "mod", target });
  call("3", "announce", { text: "New goal" });
  call("3", "daily");
  assert.equal(get().teams[0].xp, 10);
  assert.equal(get("1").teams[0].message, undefined);
  call("3", "team", { leave: true });
  assert.throws(() => call("3", "announce", { text: "Denied" }));
});
test("seed inventory, fertilizer price, shield and season rollover", () => {
  const { call, get, owner } = fixture();
  owner("adjust", { id: get().u.id, amount: 100, reason: "test" });
  call("2", "seedBuy", { index: 1, cost: 100 });
  call("2", "plant", { free: true, index: 1, price: 0 });
  const id = get().u.farm[0].id;
  call("2", "fertilize", { cost: 3, id });
  assert.throws(() => call("2", "fertilize", { cost: 3, id }));
  call("2", "shield", { cost: 20 });
  call("2", "daily");
  call("2", "daily", {}, day * 2);
  assert.equal(get().u.streak, 2);
  assert.equal(get().u.inventory.Shield, 0);
  assert.equal(get("2", day * 31).season, 0);
});
test("owner schedules maintenance and restricts users without blocking support", () => {
  const { call, get, owner } = fixture();
  owner("control", {
    windowStart: "2026-01-06",
    windowEnd: "2026-01-07",
    maintenance: "Back tomorrow",
  });
  assert.throws(() => get("2", day), /Back tomorrow/);
  assert.ok(get("1", day).admin);
  assert.ok(get("2", 2 * day));
  owner("warning", { id: get().u.id, hours: 4, reason: "Account check" });
  assert.throws(() => call("2", "spin"));
  call("2", "ticket", { department: "Account", text: "Help" });
  assert.equal(get().tickets.length, 1);
});
test("campaign media respects targeting and persists delivery results", async () => {
  const { owner, run, get } = fixture();
  const { deliverCampaign } = await import("../telegram.js");
  run((s) => (s.media = { cover: { type: "photo", file: "test-image" } }));
  owner("broadcast", {
    text: "Weekly news",
    media: "cover",
    push: true,
    lang: "en",
    url: "https://example.org",
  });
  run((s) => tick(s, Date.UTC(2026, 0, 5)));
  let sent = 0;
  await deliverCampaign({ run }, async (method, body) => {
    assert.equal(method, "sendPhoto");
    assert.equal(body.photo, "test-image");
    sent++;
  });
  await deliverCampaign({ run }, async () => {
    sent++;
  });
  assert.equal(sent, 3);
  assert.equal(get("1").admin.broadcasts[0].ok, 3);
});
test("seller version stays private until reviewed and old files remain available", () => {
  const { owner, call, get, run } = fixture();
  const file = { file: "product.txt", data: "eA==" };
  call("2", "submit", {
    ...file,
    name: "Product",
    category: get().categories[0],
    version: "1",
    description: "Sample",
    compat: "any",
    license: "MIT",
    rights: true,
    ask: 10,
    price: 10,
  });
  const p = get().products.at(-1),
    id = p.id;
  owner("moderate", {
    id,
    ask: p.ask,
    updated: p.updated,
    status: "Published",
    reason: "OK",
  });
  call("3", "checkout", { ids: [id], total: 10 });
  call("2", "revision", {
    ...file,
    id,
    data: "eQ==",
    version: "2",
    notes: "New edition",
  });
  const revision = get().products.at(-1).revision.id;
  const read = (version) =>
    run((s, db) =>
      Buffer.from(
        download(s, db, s.users["3"], s.products.at(-1), [], version)[1],
      ).toString(),
    );
  assert.equal(get("3").products.at(-1).revision, undefined);
  assert.throws(() => read(revision));
  owner("release", { id, revision, decision: "Approve", reason: "OK" });
  assert.equal(read("1"), "x");
  assert.equal(read(), "y");
  assert.equal(get().u.balance, 60);
});
test("unavailable antivirus blocks uploads", async () => {
  const { scanUpload } = await import("../operations.js");
  await assert.rejects(
    scanUpload("eA==", ".", "/missing/vaultx/clamscan"),
    /unavailable/,
  );
});
test("bundle enforces exact composition and server pricing", () => {
  const { get, call, owner } = fixture();
  owner("bundle", { ids: "1,2", discount: 20, name: "Studio pack", days: 2 });
  const bundle = get().bundles[0].id;
  assert.throws(() => call("2", "checkout", { bundle, ids: ["1"], total: 20 }));
  assert.throws(() =>
    call("2", "checkout", { bundle, ids: ["1", "2"], total: 42 }),
  );
  call("2", "checkout", { bundle, ids: ["1", "2"], total: 48 });
  assert.equal(get().u.balance, 2);
  assert.deepEqual(
    get().u.library.map((x) => x.paid),
    [28, 20],
  );
});
test("seasonal plant shop, promo batches and profile opt-in", () => {
  const { get, call, owner } = fixture();
  owner("seed", {
    index: 5,
    name: "Holiday",
    cost: 20,
    hours: 3,
    reward: 22,
    start: "2026-01-06",
    end: "2026-01-07",
  });
  assert.throws(() => call("2", "plant", { index: 5, price: 20 }));
  call("2", "plant", { index: 5, price: 20 }, day);
  assert.equal(get().profiles.length, 0);
  call("2", "profile", {
    name: "Explorer",
    lang: "te",
    goal: 20,
    public: true,
    theme: "Emerald",
  });
  assert.equal(get("3").profiles[0].name, "Explorer");
  owner("code", {
    code: "V",
    type: "VC",
    value: "10",
    limit: 1,
    days: 5,
    quantity: 10,
  });
  assert.equal(new Set(get("1").admin.codes.map((c) => c.code)).size, 10);
});
test("request moderation prevents early votes and hides voter identities", () => {
  const { owner, call, get } = fixture();
  call("2", "request", {
    category: get().categories[0],
    name: "Project",
    description: "Template",
    price: 25,
  });
  const id = get().requests[0].id;
  assert.equal(get("3").requests.length, 0);
  assert.throws(() => call("3", "vote", { id }));
  owner("requestReview", { id, status: "Open", reason: "Accepted" });
  call("3", "vote", { id });
  assert.equal(get().requests[0].total, 2);
  assert.equal(get().requests[0].votes, undefined);
  owner("fulfill", { id, product: "1" });
  assert.throws(() => call("3", "respond", { id, text: "late" }));
});
test("seller receives only the requested question and support receives reply", () => {
  const { owner, call, get } = fixture();
  call("2", "submit", {
    name: "Sample",
    description: "Sample",
    file: "product.txt",
    data: "eA==",
    ask: 12,
    price: 20,
    rights: true,
    category: get().categories[0],
    compat: "any",
    license: "MIT",
    version: "1",
  });
  const p = get().products.at(-1);
  owner("moderate", {
    id: p.id,
    ask: 12,
    status: "Published",
    updated: p.updated,
    reason: "Reviewed",
  });
  call("3", "checkout", { ids: [p.id], total: 20 });
  call("3", "ticket", {
    receipt: get("3").u.library[0].receipt,
    text: "Buyer details",
    department: "Damaged file",
  });
  const id = get("3").tickets[0].id;
  owner("assignTicket", { id });
  owner("consult", { id, question: "Please confirm file format" });
  assert.equal(get().tickets.length, 0);
  assert.deepEqual(Object.keys(get().inquiries[0]).sort(), [
    "id",
    "product",
    "question",
  ]);
  call("2", "sellerReply", { id, text: "TXT" });
  assert.equal(get("3").tickets[0].messages.at(-1).text, "TXT");
  assert.throws(() => call("2", "sellerReply", { id, text: "again" }));
});
test("monthly rank is awarded once, ties share first place", () => {
  const { run, get } = fixture();
  run((s) => tick(s, Date.UTC(2026, 1, 1)));
  run((s) => tick(s, Date.UTC(2026, 1, 2)));
  assert.equal(get().priorSeasons.length, 1);
  assert.equal(get("3").priorSeasons[0].rank, 1);
});
test("checkout reports the full VC shortage without deducting or consuming the coupon", () => {
  const { get, call, owner } = fixture();
  owner("code", {
    code: "SAVE",
    type: "Coupon",
    value: "10",
    limit: 1,
    days: 1,
  });
  call("2", "redeem", { code: "SAVE" });
  const coupon = get().u.coupons[0].id;
  assert.throws(
    () => call("2", "checkout", { ids: ["1", "2"], total: 55, coupon }),
    (e) => e.shortfall === 5,
  );
  assert.equal(get().u.balance, 50);
  assert.equal(get().u.coupons[0].id, coupon);
  assert.equal(get().u.library.length, 0);
});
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
  assert.equal(get().u.balance, 150);
  assert.equal(get().u.history.filter((h) => h.kind === "Stars").length, 1);
  assert.equal(approve(), false);
  deliver("refunded_payment");
  deliver("refunded_payment");
  assert.equal(get().u.balance, 50);
  assert.throws(() => call("2", "stars", { rate: 1, confirm: true }));
  owner("stars", { rate: 0 });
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
    price: 11,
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
  assert.equal(get().u.balance, 50);
  await assert.rejects(chat("3", "item:" + p.id));
  const review = await chat("1", "review:" + p.id);
  const approval = await chat("1", review.rows[1][0].callback_data);
  const publish = approval.rows[0][0].callback_data;
  await assert.rejects(chat("2", publish));
  await chat("1", publish);
  await assert.rejects(chat("1", publish));
  assert.equal(get().u.balance, 73);
  assert.equal(notices[0].chat_id, "2");
  const buy = (await chat("3", "item:" + p.id)).rows[0][0].callback_data;
  await chat("3", buy);
  await assert.rejects(chat("3", buy));
  assert.deepEqual(files, ["notes.txt"]);
  assert.equal(get("3").u.balance, 39);
});
