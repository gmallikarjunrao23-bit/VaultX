// End-to-end contract check with an in-process Telegram transport. No external messages.
import assert from "node:assert/strict";

import { mkdtempSync } from "node:fs";
import { once } from "node:events";
import { join } from "node:path";
import { tmpdir } from "node:os";
const BOT_TOKEN = "test:offline-vaultx-integration";
Object.assign(process.env, {
  BOT_TOKEN,

  OWNER_ID: "34567891",
  DATA_DIR: mkdtempSync(join(tmpdir(), "vaultx-")),
  PORT: "0",
  CHANNEL: "@testchannel",
  CLONE_ID: "",
});
const realFetch = fetch,
  calls = [],
  updates = [];
let deliver;
let membership = "left";
globalThis.fetch = async (url, options) => {
  if (!url.startsWith("https://api.telegram.org/"))
    return realFetch(url, options);
  const method = url.split("/").pop();
  const body =
    options.body instanceof FormData
      ? Object.fromEntries(options.body)
      : JSON.parse(options.body);
  if (method === "editMessageMedia") {
    const media = typeof body.media === "string" ? JSON.parse(body.media) : body.media;
    assert.ok(body.message_id);
    assert.equal(media.parse_mode,"HTML");
    body[media.type] = media.media === "attach://art" ? body.art : media.media;
    body.caption = media.caption;
  }
  if (["sendPhoto","sendAnimation","editMessageCaption","editMessageMedia"].includes(method)) {
    if (typeof body.reply_markup === "string")
      body.reply_markup = JSON.parse(body.reply_markup);
    assert.ok(body.caption.length <= 1024);
    body.text = body.caption;
    if (method === "sendAnimation" && body.animation?.name === "daily.mp4")
      return Response.json({ok:false,error_code:400,description:"Unsupported animation"});
  }
  calls.push({ method, body });
  let result = true;
  if (method === "createInvoiceLink") result = "https://t.me/$test";
  if (method === "getMe") result = { username: "VaultXTestBot" };
  if (method === "getChatMember") result = { status: membership };
  if (method === "getUpdates") {
    if (!updates.length)
      return new Promise((resolve) => {
        deliver = (update) =>
          resolve(Response.json({ ok: true, result: [update] }));
      });
    result = updates.splice(0);
  }
  return Response.json({ ok: true, result });
};
const key = 34567891;
updates.push({
  update_id: 1,
  message: {
    text: "/start",
    from: { first_name: "Owner" },
    chat: { type: "private", id: key },
  },
});
const { server } = await import("../server.js");
if (!server.listening) await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
let n = 2;
async function chat(id, text, data, messageId = n) {
  const message = {
    chat: { id, type: "private" },
    ...(text && typeof text === "object" ? text : { text }),
    from: { id, first_name: "Member" },
    message_id: messageId,
  };
  const begin = calls.length;
  deliver({
    update_id: n++,
    ...(data
      ? { callback_query: { from: { id }, id: String(n), data, message } }
      : { message }),
  });
  await new Promise((r) => setImmediate(r));
  return calls
    .slice(begin)
    .findLast((c) =>
      ["editMessageText","editMessageCaption","editMessageMedia", "sendAnimation", "sendPhoto", "sendMessage", "sendInvoice"].includes(
        c.method,
      ),
    )?.body;
}
try {
  assert.equal((await fetch(base + "/api", { method: "POST" })).status, 410);
  for (const path of ["/admin", "/", "/app.js"])
    assert.equal((await fetch(base + path)).status, 410);
  assert.equal(
    (await (await fetch(base + "/healthz")).json()).mode,
    "bot-only",
  );
  assert.equal(
    calls.find((c) => c.method === "setChatMenuButton").body.menu_button.type,
    "commands",
  );
  const uid = 78905643;
  await chat(uid, "/start");
  assert.match((await chat(uid, null, "lang:en")).text, /Join our community/);
  membership = "member";
  await chat(uid, null, "lang:en");
  const menu = await chat(uid, null, "accept:en");
  assert.match(menu.text, /5 credits/);
  assert.match(menu.text, /0 files/);
  assert.deepEqual(menu.reply_markup.keyboard.map(row=>row.map(b=>b.text)), [
    ["🗂 Files","🎬 Movies"],
    ["📚 Library","💳 Credits"],
    ["📤 Sell","☰ More"],
  ]);
  // Previously issued reply keyboards stay valid after the design update.
  assert.match((await chat(uid, "🎁 Daily Bonus")).text, /\+1 credit/);
  assert.match((await chat(uid, null, "spin:2")).text, /menu/);
  assert.match((await chat(uid, "💳 My Credits")).text, /6 credits/);
  assert.match((await chat(uid, "/admin")).text, /Admin access required/);
  const packs = await chat(uid, "/buy");
  const invoice = await chat(
    uid,
    null,
    packs.reply_markup.inline_keyboard[0][0].callback_data,
  );
  assert.equal(invoice.currency, "XTR");
  assert.equal(invoice.prices[0].amount, 20);
  const ownerMenu = await chat(key, null, "accept:en", 87);
  const buttons = (body) =>
    body.reply_markup.keyboard.flat().map((b) => b.text);
  assert.ok(buttons(ownerMenu).includes("⚙ Admin"));
  const begin = calls.length;
  const admin = await chat(key, "⚙️ Admin Panel");
  assert.match(admin.text, /member/);
  assert.ok(buttons(admin).includes("Credit rates"));
  assert.ok(buttons(admin).includes("‹ Back"));
  const rates = await chat(key, "Credit rates");
  assert.ok(buttons(rates).includes("Welcome · 5"));
  const prompt = await chat(key, "Welcome · 5");
  assert.match(prompt.text, /credits/);
  const confirmation = await chat(key, "6");
  assert.ok(buttons(confirmation).includes("Confirm"));
  const back = await chat(key, "Cancel");
  assert.match(back.text, /member/);
  const restored = await chat(key, "‹ Back");
  assert.deepEqual(buttons(restored), buttons(ownerMenu));
  assert.ok(
    calls
      .slice(begin)
      .filter((c) => ["sendMessage","sendPhoto","sendAnimation"].includes(c.method))
      .every(
        (c) =>
          c.body.reply_markup?.keyboard && !c.body.reply_markup.inline_keyboard,
      ),
  );
  console.log(
    "Admin submenus, confirmation, Cancel and Back use the bottom keyboard",
  );
  assert.match((await chat(key, "/admin")).text, /member/);
  await new Promise((resolve) => setTimeout(resolve, 3100));
  assert.match((await chat(key, "Upload movie")).text, /1\/4 · Title/);
  assert.match((await chat(key, "Our film")).text, /2\/4 · Poster/);
  assert.match(
    (await chat(key, "not a photo")).text,
    /shareable Telegram photo/,
  );
  assert.match(
    (await chat(key, { photo: [{ file_id: "small" }, { file_id: "posterA" }] }))
      .text,
    /3\/4 · Description/,
  );
  assert.match((await chat(key, "First draft")).text, /4\/4 · Movie file/);
  assert.match((await chat(key, "‹ Back")).text, /3\/4 · Description/);
  assert.match((await chat(key, "A & B")).text, /4\/4 · Movie file/);
  const upload = await chat(key, {
    video: {
      file_id: "videoA",
      file_unique_id: "uniqueA",
      file_size: 200000000,
    },
    caption: "Ignored caption",
  });
  assert.equal(upload.photo, "posterA");
  assert.match(upload.caption, /Our film/);
  assert.match(upload.caption, /A &amp; B/);
  assert.match(upload.caption, /50 credits/);
  assert.ok(buttons(upload).includes("Confirm"));
  assert.match((await chat(key, "Confirm")).text, /now available/);
  const viewer = 888111;
  await chat(viewer, "/start");
  await chat(viewer, null, "accept:en");
  const movies = await chat(viewer, "Movies");
  assert.equal(movies.photo,"posterA");
  assert.match(movies.caption,/45 more credits/);
  const all = movies.reply_markup.inline_keyboard.flat().find(b=>b.text==="All titles");
  const list = await chat(viewer,{photo:[{file_id:"posterA"}]},all.callback_data,201);
  assert.match(list.text,/50 credits each/);
  if (process.env.CHECK_CARDS) {
    assert.equal(list.photo.name,"movies.png");
    assert.equal(+list.message_id,201);
  }
  const view = await chat(viewer,{animation:{file_id:"titles"}},
    list.reply_markup.inline_keyboard[0][0].callback_data,201);
  assert.equal(view.message_id,201);
  assert.equal(calls.find(c=>c.body===view).method,"editMessageMedia");
  assert.equal(view.photo, "posterA");
  assert.match(view.caption, /A &amp; B/);
  assert.match(view.caption, /45 more credits/);
  console.log(
    "Movie title, poster, description, back, file, confirmation and buyer preview passed",
  );
  assert.ok(!calls.some((c) => c.method === "sendVideo"));
  const wallet = await chat(viewer,"Credits");
  assert.ok(!wallet.text.includes("Welcome bonus"));
  const activity = await chat(viewer,{animation:{file_id:"wallet"}},"ledger:0",202);
  assert.match(activity.text,/Welcome bonus/);
  const invites = await chat(viewer,"Invite");
  const [share,copy] = invites.reply_markup.inline_keyboard[0];
  assert.equal(new URL(share.url).searchParams.get("url"),copy.copy_text.text);
  assert.match(copy.copy_text.text,/^https:\/\/t.me\/VaultXTestBot\?start=/);
  const sell = await chat(viewer,"Sell a file");
  assert.match(sell.text,/1\/6 · File/);
  const shopper = 888112;
  await chat(shopper,"/start");
  await chat(shopper,null,"accept:en");
  const store = await chat(shopper,"🗂 Files");
  assert.ok(store.reply_markup.inline_keyboard.flat().some(b=>b.text==="Search"));
  const extra = await chat(shopper,"☰ More");
  const daily = extra.reply_markup.inline_keyboard[0][0].callback_data;
  assert.match(daily,/^daily:\d+$/);
  assert.match((await chat(shopper,{photo:[{file_id:"extra"}]},daily)).text,/\+1 credit/);
  const saved = await chat(shopper,"📚 Library");
  assert.ok(saved.reply_markup.inline_keyboard.flat().some(b=>b.callback_data==="myMovies"));
  if (process.env.CHECK_CARDS) {
    assert.ok(!calls.some(c=>c.method==="sendAnimation"));
    const files = calls.map(c => c.body.animation?.name || c.body.photo?.name);
    for (const section of ["home", "admin", "wallet", "daily", "movies", "stars", "market", "more", "library"])
      assert.ok(files.includes(section + ".png"), "Missing " + section);
  }
  assert.ok(!JSON.stringify(calls).includes("web_app"));
  console.log(
    "Bot-only onboarding, channel gate, commands, payments and retired routes passed",
  );
} finally {
  server.close();
  globalThis.fetch = realFetch;
}
