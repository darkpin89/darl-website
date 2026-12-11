import { settleTopup } from "@/lib/studio/toyyib";
export const dynamic = "force-dynamic";

// ToyyibPay calls this after a payment. We re-check with ToyyibPay before giving credit.
export async function POST(req: Request) {
  try {
    const f = await req.formData();
    const code = String(f.get("billcode") || "");
    if (code) await settleTopup(code);
  } catch {}
  return new Response("OK");
}
