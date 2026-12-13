import assert from "node:assert";
import crypto from "node:crypto";
process.env.WHATSAPP_VERIFY_TOKEN = "vt";
process.env.WHATSAPP_APP_SECRET = "sec";
const { server, validSignature } = await import("./server.js");
await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;

assert.equal(await (await fetch(`${base}/health`)).text(), "ok");
const v = await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=42`);
assert.equal(v.status, 200); assert.equal(await v.text(), "42");
assert.equal((await fetch(`${base}/webhook?hub.mode=subscribe&hub.verify_token=no&hub.challenge=1`)).status, 403);

const body = JSON.stringify({ entry: [] });
const sig = "sha256=" + crypto.createHmac("sha256", "sec").update(body).digest("hex");
assert.equal((await fetch(`${base}/webhook`, { method: "POST", body, headers: { "x-hub-signature-256": sig } })).status, 200);
assert.equal((await fetch(`${base}/webhook`, { method: "POST", body, headers: { "x-hub-signature-256": "sha256=00" } })).status, 401);
assert.equal(validSignature(Buffer.from(body), sig, ""), false);
server.close();
console.log("whatsapp-bot: all tests passed");
