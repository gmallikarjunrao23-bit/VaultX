import assert from "node:assert/strict";
const base = process.env.TEST_URL || "http://localhost:3000";
const headers = { "Content-Type": "application/json" };
async function post(data) {
  const response = await fetch(base + "/api", {
    method: "POST",
    headers,
    body: JSON.stringify(data),
  });
  if (!headers.cookie)
    headers.cookie = response.headers.get("Set-Cookie").split(";")[0];
  return response;
}
const account = await (await post({})).json();
assert.equal(account.preview, true);
assert.equal(account.admin, undefined);
const order = { op: "checkout", ids: ["2"], total: 35, rev: account.u.rev };
const attempts = await Promise.all([post(order), post(order)]);
assert.deepEqual(attempts.map((x) => x.status).sort(), [200, 400]);
const latest = await (await post({})).json();
assert.equal(latest.u.balance, 15);
assert.equal(latest.u.library.length, 1);
const response = await post({ op: "download", id: "2" });
assert.match(response.headers.get("Content-Disposition"), /orbit.html/);
assert.match(await response.text(), /Creative studio/);
assert.equal((await post({ op: "download", id: "1" })).status, 400);
console.log(
  "HTTP checkout concurrency, refresh, authorized download and access denial passed",
);
