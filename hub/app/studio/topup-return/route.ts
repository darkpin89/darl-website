import { settleTopup } from "@/lib/studio/toyyib";
export const dynamic = "force-dynamic";

// The payer's browser comes back here from ToyyibPay.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const code = (u.searchParams.get("billcode") || "").replace(/[^\w-]/g, "");
  let result = "unpaid";
  try { if (code) result = await settleTopup(code); } catch {}
  const origin = process.env.STUDIO_BASE_URL || u.origin;
  return Response.redirect(`${origin}/studio?topup=${result === "paid" ? "ok" : "fail"}`, 303);
}
