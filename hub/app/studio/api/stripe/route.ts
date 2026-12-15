import { settleStripe, verifyWebhook } from "@/lib/studio/stripe";
export const dynamic = "force-dynamic";

// Stripe webhook (checkout.session.completed / async_payment_succeeded).
// We verify the signature, then still re-check the session with Stripe before giving credit.
export async function POST(req: Request) {
  const body = await req.text();
  if (!verifyWebhook(body, req.headers.get("stripe-signature"))) return new Response("bad signature", { status: 400 });
  try {
    const ev = JSON.parse(body);
    if (ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") await settleStripe(String(ev.data?.object?.id || ""));
  } catch {
    return new Response("retry", { status: 500 });
  }
  return new Response("ok");
}
