// WhatsApp Cloud API webhook bot. No dependencies: Node 20+ (built-in fetch, crypto).
import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 3000);
const { WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET } = process.env;
const GRAPH = "https://graph.facebook.com/v21.0";
const MAX_BODY = 1_000_000;

// Meta retries a delivery that is not answered with 200 quickly, so the same message can arrive twice.
const seen = new Set();
function markSeen(id) {
  seen.add(id);
  if (seen.size > 5000) seen.delete(seen.values().next().value);
}

function sameSecret(given, secret) {
  if (!secret) return false;
  const a = Buffer.from(String(given ?? ""));
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function validSignature(raw, header, secret) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from("sha256=" + crypto.createHmac("sha256", secret).update(raw).digest("hex"));
  const given = Buffer.from(header);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/** Replace this with your bot's logic (an LLM call, an n8n webhook, a booking lookup). */
export async function replyTo(text) {
  return `You said: ${text}`;
}

async function sendText(to, body) {
  const res = await fetch(`${GRAPH}/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body } }),
  });
  if (!res.ok) console.error("send failed", res.status, await res.text());
  return res.ok;
}

async function handle(payload) {
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const msg of change.value?.messages ?? []) {
        if (msg.type !== "text" || seen.has(msg.id)) continue;
        // Mark only after a successful send, so a failed reply can be retried by Meta.
        if (await sendText(msg.from, await replyTo(msg.text.body))) markSeen(msg.id);
      }
    }
  }
}

/** Path of a request, or null when the target cannot be parsed (e.g. "GET //"). */
function pathOf(req) {
  try { return new URL(req.url, "http://localhost").pathname; } catch { return null; }
}

process.on("unhandledRejection", (err) => console.error("unhandled rejection", err));

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error("too large")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export const server = http.createServer(async (req, res) => {
  const pathname = pathOf(req);
  if (pathname === "/health") return res.end("ok");
  if (pathname !== "/webhook") { res.statusCode = pathname === null ? 400 : 404; return res.end(); }
  const url = new URL(req.url, "http://localhost");

  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe"
      && sameSecret(url.searchParams.get("hub.verify_token"), WHATSAPP_VERIFY_TOKEN);
    res.writeHead(ok ? 200 : 403, { "Content-Type": "text/plain" });
    return res.end(ok ? String(url.searchParams.get("hub.challenge") ?? "") : "forbidden");
  }
  if (req.method !== "POST") { res.statusCode = 405; return res.end(); }

  let raw;
  try { raw = await readBody(req); } catch { res.statusCode = 413; return res.end(); }
  if (!validSignature(raw, req.headers["x-hub-signature-256"], WHATSAPP_APP_SECRET)) {
    res.statusCode = 401;
    return res.end("bad signature");
  }
  res.end("ok"); // answer Meta first, then do the slow work
  try { await handle(JSON.parse(raw)); } catch (err) { console.error("handle failed", err); }
});

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const missing = ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_VERIFY_TOKEN", "WHATSAPP_APP_SECRET"].filter((k) => !process.env[k]);
  if (missing.length) console.warn("Missing env vars (webhook will refuse requests):", missing.join(", "));
  server.listen(PORT, () => console.log(`WhatsApp bot listening on ${PORT}`));
}
