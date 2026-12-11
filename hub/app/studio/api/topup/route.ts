import { db } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
import { createBill, toyyibReady } from "@/lib/studio/toyyib";
import { PACKAGES } from "@/lib/studio/pricing";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    if (!toyyibReady()) return json({ error: "Top up belum dibuka lagi." }, 503);
    const b = await req.json();
    const rm = Number(b.amount);
    if (!PACKAGES.includes(rm)) return json({ error: "Jumlah tidak sah." }, 400);
    const s = await db();
    const t = await s`insert into studio_topups (user_id, amount_sen) values (${u.id}, ${rm * 100}) returning id`;
    const origin = process.env.STUDIO_BASE_URL || new URL(req.url).origin;
    const bill = await createBill({
      amountSen: rm * 100,
      ref: `T${t[0].id}`,
      name: u.name,
      email: u.email,
      phone: u.phone,
      returnUrl: `${origin}/studio/topup-return`,
      callbackUrl: `${origin}/studio/api/toyyib`,
    });
    await s`update studio_topups set bill_code = ${bill.billCode} where id = ${t[0].id}`;
    return json({ url: bill.url });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
