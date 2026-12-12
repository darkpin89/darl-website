// ToyyibPay (FPX online banking + DuitNow QR) for studio top-ups.
// TOYYIBPAY_SANDBOX=1 uses dev.toyyibpay.com for testing with no real money.
import { db } from "./db";

const base = () =>
  process.env.TOYYIBPAY_BASE || (process.env.TOYYIBPAY_SANDBOX === "1" ? "https://dev.toyyibpay.com/" : "https://toyyibpay.com/");
export const toyyibReady = () => Boolean(process.env.TOYYIBPAY_SECRET && process.env.TOYYIBPAY_CATEGORY);

export async function createBill(o: {
  amountSen: number; ref: string; name: string; email: string; phone: string; returnUrl: string; callbackUrl: string;
}) {
  const f = new URLSearchParams({
    userSecretKey: process.env.TOYYIBPAY_SECRET || "",
    categoryCode: process.env.TOYYIBPAY_CATEGORY || "",
    billName: "Kredit Studio Langkahsuka".slice(0, 30),
    billDescription: `Top up Langkahsuka Studio RM${(o.amountSen / 100).toFixed(2)} untuk ${o.email}`.slice(0, 100),
    billPriceSetting: "1",
    billPayorInfo: "1",
    billAmount: String(o.amountSen),
    billReturnUrl: o.returnUrl,
    billCallbackUrl: o.callbackUrl,
    billExternalReferenceNo: o.ref,
    billTo: o.name.slice(0, 60),
    billEmail: o.email,
    billPhone: o.phone,
    billPaymentChannel: process.env.TOYYIBPAY_CHANNEL || "0", // 0 = FPX, 2 = FPX + card
    billChargeToCustomer: "",
    billExpiryDays: "1",
  });
  // DuitNow QR (TNG, Boost, bank apps). Owner pays the fee, like FPX. Set TOYYIBPAY_DUITNOW=0 to turn off.
  const qr = process.env.TOYYIBPAY_DUITNOW !== "0";
  if (qr) { f.set("enableDuitNowQR", "1"); f.set("chargeDuitNowQR", "0"); }
  const send = async () => {
    const r = await fetch(base() + "index.php/api/createBill", { method: "POST", body: f, cache: "no-store" });
    const text = await r.text();
    let code = "";
    try { code = JSON.parse(text)?.[0]?.BillCode || ""; } catch {}
    return { code, text };
  };
  let { code, text } = await send();
  // If DuitNow QR isn't active on the account yet, fall back to FPX only rather than failing the top-up.
  if (!code && qr) {
    f.delete("enableDuitNowQR"); f.delete("chargeDuitNowQR");
    ({ code, text } = await send());
  }
  if (!code) throw new Error("ToyyibPay: " + text.slice(0, 200));
  return { billCode: code, url: base() + code };
}

// Ask ToyyibPay itself whether a bill was paid (never trust the browser or callback alone).
export async function billPaid(billCode: string, amountSen: number) {
  const f = new URLSearchParams({ billCode, userSecretKey: process.env.TOYYIBPAY_SECRET || "" });
  const r = await fetch(base() + "index.php/api/getBillTransactions", { method: "POST", body: f, cache: "no-store" });
  let list: any[] = [];
  try { list = JSON.parse(await r.text()); } catch {}
  if (!Array.isArray(list)) return false;
  return list.some((t) => String(t.billpaymentStatus) === "1" && Math.round(parseFloat(t.billpaymentAmount) * 100) >= amountSen);
}

// Credit a paid top-up exactly once. Safe to call from both the callback and the return page.
export async function settleTopup(billCode: string) {
  const s = await db();
  const rows = await s`select id, user_id, amount_sen, coalesce(credit_sen, amount_sen) as credit_sen, status from studio_topups where bill_code = ${billCode}`;
  const t = rows[0];
  if (!t) return "unknown";
  if (t.status === "paid") return "paid";
  if (!(await billPaid(billCode, t.amount_sen))) return "unpaid";
  await s.begin(async (x) => {
    const claimed = await x`update studio_topups set status = 'paid', paid_at = now() where id = ${t.id} and status <> 'paid' returning id`;
    if (!claimed.length) return;
    await x`update studio_users set balance_sen = balance_sen + ${t.credit_sen} where id = ${t.user_id}`;
    await x`insert into studio_ledger (user_id, delta_sen, reason, ref) values (${t.user_id}, ${t.credit_sen}, 'topup', ${billCode})`;
  });
  return "paid";
}
