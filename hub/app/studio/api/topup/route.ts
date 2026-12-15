import { db } from "@/lib/studio/db";
import { currentUser, json } from "@/lib/studio/auth";
import { createBill, toyyibReady } from "@/lib/studio/toyyib";
import { PACKAGES, packageSen, SEN_PER_CREDIT } from "@/lib/studio/pricing";
import { createCheckout, stripeReady, ST_PREFIX } from "@/lib/studio/stripe";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const u = await currentUser(req);
    if (!u) return json({ error: "Sila log masuk." }, 401);
    const b = await req.json();
    const rm = Number(b.amount);
    if (!PACKAGES.includes(rm)) return json({ error: "Jumlah tidak sah." }, 400);
    const s = await db();
    const origin = process.env.STUDIO_BASE_URL || new URL(req.url).origin;
    if (b.method === "card") {
      // Card (Stripe): for customers outside Malaysia. Charged in RM; their bank converts.
      if (!stripeReady()) return json({ error: "Bayaran kad belum dibuka lagi." }, 503);
      const t = await s`insert into studio_topups (user_id, amount_sen, credit_sen) values (${u.id}, ${rm * 100}, ${packageSen(rm)}) returning id`;
      const c = await createCheckout({ topupId: t[0].id, amountSen: rm * 100, credits: packageSen(rm) / SEN_PER_CREDIT, email: u.email, origin });
      await s`update studio_topups set bill_code = ${ST_PREFIX + c.id} where id = ${t[0].id}`;
      return json({ url: c.url });
    }
    if (!toyyibReady()) return json({ error: "Top up belum dibuka lagi." }, 503);
    if (!u.phone) {
      const phone = String(b.phone || "").replace(/[^\d+]/g, "");
      if (phone.replace(/\D/g, "").length < 9) return json({ error: "Sila isi nombor telefon untuk bil ToyyibPay.", need_phone: true }, 400);
      await s`update studio_users set phone = ${phone} where id = ${u.id}`;
      u.phone = phone;
    }
    const t = await s`insert into studio_topups (user_id, amount_sen, credit_sen) values (${u.id}, ${rm * 100}, ${packageSen(rm)}) returning id`;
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
