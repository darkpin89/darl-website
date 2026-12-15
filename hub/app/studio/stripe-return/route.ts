import { settleStripe } from "@/lib/studio/stripe";
export const dynamic = "force-dynamic";

// The payer's browser comes back here from Stripe Checkout.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const sid = (u.searchParams.get("sid") || "").replace(/[^\w]/g, "");
  let result = "unpaid";
  try { if (sid) result = await settleStripe(sid); } catch {}
  const origin = process.env.STUDIO_BASE_URL || u.origin;
  return Response.redirect(`${origin}/studio?topup=${result === "paid" ? "ok" : "fail"}`, 303);
}
