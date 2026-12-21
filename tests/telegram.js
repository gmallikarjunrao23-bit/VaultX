// End-to-end contract check with an in-process Telegram transport. No external messages.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { once } from "node:events";
import { join } from "node:path";
import { tmpdir } from "node:os";
const BOT_TOKEN = "test:offline-vaultx-integration";
Object.assign(process.env, {
  BOT_TOKEN,
  APP_URL: "https://example.org",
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
function auth(id) {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({ id, first_name: "Member", username: "DEVILHASHJ" }),
  });
  const secret = createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  params.set(
    "hash",
    createHmac("sha256", secret)
      .update([...params].map(([k, v]) => k + "=" + v).join("\n"))
      .digest("hex"),
  );
  return params.toString();
}
const post = async (id, data = {}) =>
  fetch(base + "/api", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Telegram": id ? auth(id) : "",
    },
    body: JSON.stringify(data),
  });
try {
  assert.equal((await post()).status, 400);
  assert.ok(calls.some((c) => c.method === "sendPhoto"));
  assert.ok(
    calls.some(
      (c) =>
        c.method === "sendMessage" && c.body.text.includes("Choose a language"),
    ),
  );
  const signup = { op: "join", accept: true, lang: "en", rev: 0 };
  const owner = await (await post(key, signup)).json();
  assert.ok(owner.admin.perms.includes("owner"));
  assert.equal((await post(78905643, signup)).status, 400);
  membership = "member";
  const member = await (await post(78905643, signup)).json();
  assert.equal(member.admin, undefined);
  assert.equal(member.u.balance, 50);
  const order = await (
    await post(78905643, { op: "checkout", ids: ["1"], total: 25, rev: 1 })
  ).json();
  assert.equal(order.u.balance, 25);
  assert.equal(calls.filter((c) => c.method === "sendDocument").length, 1);
  const invoice = await (
    await post(78905643, { op: "invoice", coins: 500, rate: 20 })
  ).json();
  assert.equal(invoice.invoice, "https://t.me/$test");
  const { payload, prices, currency } = calls.find(
    (c) => c.method === "createInvoiceLink",
  ).body;
  assert.equal(prices[0].amount, 100);
  assert.equal(currency, "XTR");
  const q = {
    from: { id: 78905643 },
    currency,
    total_amount: 100,
    invoice_payload: payload,
    id: "query",
  };
  deliver({ update_id: 3, pre_checkout_query: q });
  await new Promise((r) => setImmediate(r));
  assert.equal(
    calls.find((c) => c.method === "answerPreCheckoutQuery").body.ok,
    true,
  );
  assert.equal((await (await post(78905643)).json()).u.balance, 25);
  deliver({
    update_id: 4,
    message: {
      chat: { id: 78905643, type: "private" },
      successful_payment: {
        ...q,
        telegram_payment_charge_id: "offline-charge",
      },
    },
  });
  await new Promise((r) => setImmediate(r));
  assert.equal((await (await post(78905643)).json()).u.balance, 525);
  let update_id = 5;
  async function chat(text, id = 78905643) {
    deliver({
      update_id: update_id++,
      message: {
        chat: { id, type: "private" },
        text,
        from: { first_name: "Member", id },
      },
    });
    await new Promise((r) => setImmediate(r));
    return calls.findLast((c) => c.method === "sendMessage").body;
  }
  const menu = (await chat("/start")).reply_markup.keyboard;
  assert.equal(menu[0][0].text, "Buy Files");
  assert.equal(menu[0][0].style, "success");
  assert.equal(menu[1][0].style, "primary");
  assert.ok(menu.flat().every((b) => !b.web_app));
  assert.equal(
    calls.find((c) => c.method === "setChatMenuButton").body.menu_button.type,
    "web_app",
  );
  for (const text of ["Open Mini App", "/app"]) {
    const launch = (await chat(text)).reply_markup.inline_keyboard[0][0];
    assert.equal(launch.web_app.url, "https://example.org/?page=home");
  }
  assert.match((await chat("My Wallet")).text, /525 Vault Coins/);
  assert.match((await chat("Buy Files")).text, /Choose a file/);
  assert.equal(
    (await chat("/sell")).reply_markup.inline_keyboard.at(-1)[0].style,
    "danger",
  );
  assert.match((await chat("/admin")).text, /Admin access required/);
  assert.equal(
    (await chat("/admin", key)).reply_markup.inline_keyboard[0][0]
      .callback_data,
    "queue",
  );
  if (process.env.TEST_LAUNCH) {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch({
      executablePath: process.env.CHROME || "/usr/bin/chromium",
    });
    try {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
      });
      page.setDefaultTimeout(30000);
      await page.route("https://telegram.org/**", (r) => r.abort());
      await page.goto(
        base +
          "/?page=wallet#tgWebAppData=" +
          encodeURIComponent(auth(78905643)) +
          "&tgWebAppVersion=9.0",
      );
      await page.locator("header h2").getByText("My Wallet").waitFor();
      assert.equal(await page.evaluate(() => U.balance), 525);
      await page.goto(base + "/?page=home");
      await page
        .getByText(/send \/app/)
        .first()
        .waitFor();
      await page.addInitScript((data) => {
        window.Telegram = {
          WebApp: { initData: data, ready() {}, expand() {} },
        };
      }, auth(78905643));
      await page.reload();
      await page.waitForSelector(".hero");
      console.log(
        "Signed mobile launch, missing login recovery and SDK launch passed",
      );
    } finally {
      await browser.close();
    }
  }
  console.log("Native keyboard, wallet, shop and review access passed");
  console.log("Star invoice and delivery passed");
  console.log(
    "Telegram contract passed · onboarding, channel, signed identity, role check and document send",
  );
} finally {
  server.close();
  globalThis.fetch = realFetch;
}
