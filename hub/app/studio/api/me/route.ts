import { db, dbReady } from "@/lib/studio/db";
import { currentUser, json, GOOGLE_CLIENT_ID } from "@/lib/studio/auth";
import { falReady } from "@/lib/studio/fal";
import { toyyibReady } from "@/lib/studio/toyyib";
import { stripeReady } from "@/lib/studio/stripe";
import { blobReady } from "@/lib/studio/blob";
import { publicModels } from "@/lib/studio/models";
import { wandLeft, wandReady } from "@/lib/studio/wand";
import { ASPECTS, FAL_USD_PER_SEC, PACKAGES, RESOLUTIONS, SEN_PER_SEC, PACKAGE_BONUS, SEN_PER_CREDIT, packageSen, REF_VIDEO_DISCOUNT } from "@/lib/studio/pricing";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const config = { prices: SEN_PER_SEC, packages: PACKAGES.map((rm) => ({ rm, credits: packageSen(rm) / SEN_PER_CREDIT, bonus: PACKAGE_BONUS[rm] || 0 })), sen_per_credit: SEN_PER_CREDIT, ref_video_discount: REF_VIDEO_DISCOUNT, resolutions: RESOLUTIONS, aspects: ASPECTS, gen: falReady(), pay: toyyibReady() || stripeReady(), fpx: toyyibReady(), card: stripeReady(),
      storage: blobReady(), sandbox: process.env.TOYYIBPAY_SANDBOX === "1", google: GOOGLE_CLIENT_ID };
    if (!dbReady()) return json({ user: null, config: { ...config, models: publicModels(false) }, setup: "db" });
    const u = await currentUser(req);
    (config as any).models = publicModels(!!u?.is_admin);
    if (!u) return json({ user: null, config });
    const s = await db();
    const jobs = await s`select id, mode, prompt, resolution, duration, cost_sen, state, video_url, error, refunded, created_at, inputs
      from studio_jobs where user_id = ${u.id} and not hidden order by id desc limit 12`;
    if (u.is_admin) (config as any).fal_usd = FAL_USD_PER_SEC; // cost price, shown to admins only
    return json({
      user: { name: u.name, email: u.email, balance_sen: u.balance_sen, admin: u.is_admin, has_phone: !!u.phone,
        ...(wandReady(!!u.is_admin) ? { wand_left: await wandLeft(u.id) } : {}) },
      config,
      jobs,
    });
  } catch (e: any) {
    return json({ error: e?.message || "Ralat" }, 500);
  }
}
