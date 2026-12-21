import { chromium } from "playwright";
import { storage, account, action, snapshot } from "../core.js";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  const store = storage(":memory:");
  let key = "2";
  await p.route("**/api", async (route) => {
    const body = route.request().postDataJSON();
    try {
      let data = store.run((s, db) => {
        let u = account(s, key, "Explorer");
        u.owner = key === "1";
        if (!u.joined)
          action(s, db, key, "1", {
            op: "join",
            accept: true,
            rev: 0,
            lang: "en",
          });
        const message = body.op ? action(s, db, key, "1", body) : "";
        return { ...snapshot(s, key, "1"), message };
      });
      await route.fulfill({ json: data });
    } catch (e) {
      await route.fulfill({ status: 400, json: { error: e.message } });
    }
  });
  const url = process.env.TEST_URL || "http://localhost:3000";
  await p.goto(url);
  const click = (text) =>
    p
      .getByText(text, { exact: true })
      .filter({ visible: true })
      .first()
      .click();
  await p.waitForSelector(".hero");
  await p.waitForTimeout(500);
  await p.screenshot({ path: "scratch/mobile.png" });
  store.run((s) => (s.products[0].price = 75));
  await click("Telegram Reminder Bot");
  await click("Buy now");
  await p
    .getByRole("alert")
    .filter({ hasText: "You need 25 more VC" })
    .waitFor();
  assert.equal(
    await p.locator("dialog").getByText("Confirm", { exact: true }).count(),
    0,
  );
  await click("Cancel");
  store.run((s) => (s.products[0].price = 25));
  await click("Home");
  await click("Claim 10 VC");
  await p.waitForSelector(".muted");
  await click("Telegram Reminder Bot");
  await click("Buy now");
  await click("Confirm");
  await p.getByText("Download", { exact: true }).waitFor();
  assert.equal(await p.evaluate(() => U.balance), 35);
  await click("Edit notes");
  await p.fill("input[name=folder]", "Test folder");
  await click("Save");
  await p.getByText("Test folder").waitFor();
  await click("Home");
  await p.locator("nav").getByText("My Farm").click();
  await p.getByText("Seed shop").waitFor();
  for (let k of await p.evaluate(() => Object.keys(pages))) {
    await p.evaluate((k) => {
      location.hash = k;
    }, k);
    await p.waitForTimeout(100);
    if (await p.evaluate(() => document.body.scrollWidth > 390))
      errors.push(k + " overflow");
  }
  await p.goto(url + "/?page=sell");
  await p.setInputFiles("input[name=file]", {
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Class notes"),
  });
  await p.fill("input[name=name]", "Notes");
  await p.fill("textarea[name=description]", "Class notes");
  await p.fill("input[name=ask]", "19");
  await p.fill("input[name=price]", "12");
  await p.check("input[name=rights]");
  await click("Check details");
  await click("Confirm");
  await p
    .getByText(/Waiting for approval/)
    .first()
    .waitFor();
  assert.equal(await p.evaluate(() => U.balance), 35);
  key = "1";
  await p.setViewportSize({ width: 1366, height: 868 });
  await p.goto(url + "/admin");
  await p.waitForSelector(".chart");
  for (let k of await p.evaluate(() => Object.values(adminSections).flat())) {
    await p.locator("aside").getByText(k, { exact: true }).click();
    assert.equal(await p.locator("main h2").first().innerText(), k);
  }
  await click("Members");
  await click("Manage");
  await p.fill("input[name=amount]", "7");
  await p.fill("input[name=reason]", "Testing");
  await p.locator("dialog form button").first().click();
  await click("Confirm");
  await p.waitForFunction(() => S.admin.audit.length === 1);
  await click("Submissions");
  await click("Approve and pay 19 VC");
  await click("Confirm");
  await p.waitForFunction(() =>
    S.products.some((x) => x.name === "Notes" && x.status === "Published"),
  );
  assert.equal(
    store.run((s) => s.users["2"].balance),
    54,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Mobile navigation, claims, checkout, notes, admin sections and adjustment passed",
  );
} finally {
  await browser.close();
}
