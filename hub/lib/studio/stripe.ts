// Stripe Checkout for card payments (overseas customers). No SDK: plain REST calls.
// Vercel env: STRIPE_SECRET_KEY (sk_live_... or sk_test_...), STRIPE_WEBHOOK_SECRET (whsec_...).
import crypto from "crypto";
import { db } from "./db";

export const ST_PREFIX = "st:"; // studio_topups.bill_code = "st:<checkout session id>"
const API = process.env.STRIPE_API_BASE || "https://api.stripe.com/";
export const stripeReady = () => !!process.env.STRIPE_SECRET_KEY;

async function call(method: string, path: string, body?: Record<string, string>) {
  const r = await fetch(API + path, {
    method,
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, ...(body ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
    body: body ? new URLSearchParams(body).toString() : undefined,
    cache: "no-store",
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `Stripe ${r.status}`);
  return j;
}

export async function createCheckout(o: { topupId: number; amountSen: number; credits: number; email: string; origin: string }) {
  const sess = await call("POST", "v1/checkout/sessions", {
    mode: "payment",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "myr",
    "line_items[0][price_data][unit_amount]": String(o.amountSen),
    "line_items[0][price_data][product_data][name]": `LS Studio · ${o.credits} credits`,
    client_reference_id: `T${o.topupId}`,
    "metadata[topup_id]": String(o.topupId),
    customer_email: o.email,
    success_url: `${o.origin}/studio/stripe-return?sid={CHECKOUT_SESSION_ID}`,
    cancel_url: `${o.origin}/studio?topup=fail`,
  });
  return { id: sess.id as string, url: sess.url as string };
}

// Give credit once, only after Stripe itself says the session is paid for the right amount.
export async function settleStripe(sessionId: string) {
  if (!/^cs_[\w]+$/.test(sessionId)) return "unknown";
  const code = ST_PREFIX + sessionId;
  const s = await db();
  const [t] = await s`select id, user_id, amount_sen, coalesce(credit_sen, amount_sen) as credit_sen, status from studio_topups where bill_code = ${code}`;
  if (!t) return "unknown";
  if (t.status === "paid") return "paid";
  const sess = await call("GET", `v1/checkout/sessions/${sessionId}`);
  if (sess.payment_status !== "paid" || sess.currency !== "myr" || Number(sess.amount_total) !== t.amount_sen) return "unpaid";
  await s.begin(async (x) => {
    const claimed = await x`update studio_topups set status = 'paid', paid_at = now() where id = ${t.id} and status <> 'paid' returning id`;
    if (!claimed.length) return;
    await x`update studio_users set balance_sen = balance_sen + ${t.credit_sen} where id = ${t.user_id}`;
    await x`insert into studio_ledger (user_id, delta_sen, reason, ref) values (${t.user_id}, ${t.credit_sen}, 'topup', ${code})`;
  });
  return "paid";
}

// Stripe-Signature: t=<ts>,v1=<hex hmac of "ts.body">. Reject if older than 5 minutes.
export function verifyWebhook(body: string, header: string | null) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=") as [string, string]).filter((p) => p[0] === "t"));
  const t = parts.t;
  const sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const want = crypto.createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return sigs.some((v) => v.length === want.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(want)));
}
