// Prices for the public studio. Change these numbers to change what users pay.
// Prices are in sen (RM0.01) per second of video. fal.ai's own cost is in USD per second.
// Can be overridden in Vercel with STUDIO_PRICES="30,60,120" (480p,720p,1080p sen/second).

const custom = (process.env.STUDIO_PRICES || "").split(",").map((x) => parseInt(x, 10));
const ok = custom.length === 3 && custom.every((n) => n > 0);

export const SEN_PER_SEC: Record<string, number> = {
  "480p": ok ? custom[0] : 30, // RM0.30/s  -> 5s = RM1.50 (fal ≈ RM1.10)
  "720p": ok ? custom[1] : 60, // RM0.60/s  -> 5s = RM3.00 (fal ≈ RM2.20)
  "1080p": ok ? custom[2] : 120, // RM1.20/s -> 5s = RM6.00 (fal ≈ RM4.50)
};
export const FAL_USD_PER_SEC: Record<string, number> = { "480p": 0.05, "720p": 0.1, "1080p": 0.2 };

// Users see credits. 1 kredit = RM0.10 = 10 sen. Balances are still stored in sen.
export const SEN_PER_CREDIT = 10;

// Top-up choices in RM, with bonus % on bigger packs.
export const PACKAGES = [10, 20, 50, 100];
export const PACKAGE_BONUS: Record<number, number> = { 50: 5, 100: 10 };
// Sen value credited for a paid package (price + bonus).
export const packageSen = (rm: number) => Math.round(rm * 100 * (1 + (PACKAGE_BONUS[rm] || 0) / 100));

export const RESOLUTIONS = ["480p", "720p", "1080p"];
export const ASPECTS = ["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"];

// billedSeconds = output seconds + reference video seconds (fal bills both).
// Rounded up to whole credits.
export const priceSen = (res: string, billedSeconds: number) =>
  Math.ceil((SEN_PER_SEC[res] * billedSeconds) / SEN_PER_CREDIT) * SEN_PER_CREDIT;
export const falUsd = (res: string, billedSeconds: number) => FAL_USD_PER_SEC[res] * billedSeconds;
export const MAX_ACTIVE_JOBS = 3;
