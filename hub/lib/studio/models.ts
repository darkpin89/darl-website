// Video models offered in the public studio. Each one lists its fal.ai endpoints, what it accepts,
// fal's cost (USD per second) and what users pay (sen per second). 1 kredit = 10 sen.
import { FAL_USD_PER_SEC, SEN_PER_SEC } from "./pricing";
import { wandReady } from "./wand";
// To change a price, change `sen`. To add a model, add an entry and the studio picks it up.

export type ModelRes = { key: string; label: string; api: string; usd: number; sen: number };
export type Model = {
  id: string;
  name: string;
  note: string; // short Malay line shown under the picker (translated on the page)
  ep: { t2v: string; i2v: string; ref: string };
  res: ModelRes[];
  defRes: string;
  durs: number[];
  defDur: number;
  ref: { image: number; video: number; audio: number; secs: number; total?: number };
  tag: "at" | "space"; // how @Image1 is written in the prompt sent to the model
  audio: "audio" | "generate_audio" | null; // name of the "with sound" switch, null = no switch
  refKeys: { image: string; video: string; audio: string };
  startKey: string; // i2v first-frame field
  needStart: boolean; // i2v needs a first frame (end frame alone not allowed)
  aspect: { t2v: boolean; i2v: boolean; ref: boolean }; // sends aspect_ratio in this mode
  auto: string | null; // value for "Auto" shape, or null = leave aspect_ratio out
  hidden?: boolean; // true = only admins can see and use it (users get HappyWan)
  noEnd?: boolean; // i2v has no end-frame field (only a first frame)
  freeRefs?: boolean; // fal doesn't bill reference video seconds, so users aren't charged for them either
  wand?: boolean; // show the magic wand (prompt tidy-up, lib/studio/wand.ts); its guide is written for HappyWan
  ds?: string; // Alibaba Model Studio model id; used instead of fal when DashScope is set up
};

// Every whole second from a to b (the length slider).
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_x, i) => a + i);

export const MODEL_LIST: Model[] = [
  {
    id: "wan",
    name: "HappyWan",
    ds: "happywan",
    wand: true,
    note: "Pantas dan jimat. Sehingga 45 saat, 3 kualiti.",
    ep: { t2v: "alibaba/happy-wan/text-to-video", i2v: "alibaba/happy-wan/image-to-video", ref: "alibaba/happy-wan/reference-to-video" },
    res: [
      { key: "480p", label: "480p", api: "480p", usd: FAL_USD_PER_SEC["480p"], sen: SEN_PER_SEC["480p"] },
      { key: "720p", label: "720p", api: "720p", usd: FAL_USD_PER_SEC["720p"], sen: SEN_PER_SEC["720p"] },
      { key: "1080p", label: "1080p", api: "1080p", usd: FAL_USD_PER_SEC["1080p"], sen: SEN_PER_SEC["1080p"] },
    ],
    defRes: "720p",
    durs: range(3, 45),
    defDur: 5,
    ref: { image: 50, video: 10, audio: 10, secs: 45 },
    tag: "space",
    audio: "audio",
    refKeys: { image: "reference_image_urls", video: "reference_video_urls", audio: "reference_audio_urls" },
    startKey: "start_image_url",
    needStart: false,
    aspect: { t2v: true, i2v: true, ref: true },
    auto: "adaptive",
  },
  {
    id: "muse",
    name: "Muse Video 2",
    note: "Model Meta. 720p dengan bunyi, 4–30 saat.",
    ep: { t2v: "meta/muse-video-2/text-to-video", i2v: "meta/muse-video-2/image-to-video", ref: "meta/muse-video-2/reference-to-video" },
    // fal: $0.04/s until 2027-01-01 (promo), then $0.08/s. Users pay 5 kredit/s (50 sen).
    res: [{ key: "720p", label: "720p", api: "720p", usd: 0.04, sen: 50 }],
    defRes: "720p",
    durs: range(4, 30),
    defDur: 5,
    // Reference mode takes images and audio only (fal's schema has no reference video field).
    ref: { image: 20, video: 0, audio: 5, secs: 30 },
    tag: "at",
    audio: null, // sound is always included
    refKeys: { image: "reference_image_urls", video: "reference_video_urls", audio: "reference_audio_urls" },
    startKey: "image_url",
    needStart: true,
    noEnd: true,
    aspect: { t2v: true, i2v: true, ref: true },
    auto: null, // "Auto" = leave out: 16:9 for text, closest to the picture for image mode
  },
  {
    id: "seedance",
    hidden: true, // hidden 2026-12-12 (price too high vs competitors); remove this line to show it again
    name: "Seedance 2.5",
    note: "Kualiti sinematik paling tinggi (ByteDance). Lebih mahal.",
    ep: { t2v: "bytedance/seedance-2.5/us/text-to-video", i2v: "bytedance/seedance-2.5/us/image-to-video", ref: "bytedance/seedance-2.5/us/reference-to-video" },
    res: [
      { key: "480p", label: "480p", api: "480p", usd: 0.2205, sen: 140 },
      { key: "720p", label: "720p", api: "720p", usd: 0.473, sen: 300 },
      { key: "1080p", label: "1080p", api: "1080p", usd: 1.164, sen: 720 },
    ],
    defRes: "720p",
    durs: range(4, 30),
    defDur: 5,
    ref: { image: 30, video: 10, audio: 10, secs: 30 },
    tag: "at",
    audio: "generate_audio",
    refKeys: { image: "image_urls", video: "video_urls", audio: "audio_urls" },
    startKey: "image_url",
    needStart: true,
    aspect: { t2v: true, i2v: false, ref: true },
    auto: "auto",
  },
  {
    id: "minimax",
    hidden: true, // hidden 2026-12-12 (price too high vs competitors); remove this line to show it again
    name: "MiniMax H3",
    note: "Murah, gerakan halus. 5–15 saat, sehingga 2K.",
    ep: { t2v: "minimax/h3/text-to-video", i2v: "minimax/h3/image-to-video", ref: "minimax/h3/reference-to-video" },
    res: [
      { key: "480p", label: "480p", api: "480P", usd: 0.05, sen: 30 },
      { key: "768p", label: "768p", api: "768P", usd: 0.06, sen: 40 },
      { key: "2K", label: "2K", api: "2K", usd: 0.13, sen: 80 },
    ],
    defRes: "768p",
    durs: range(5, 15),
    defDur: 5,
    ref: { image: 5, video: 3, audio: 3, secs: 15, total: 12 },
    tag: "space",
    audio: null,
    refKeys: { image: "reference_image_urls", video: "reference_video_urls", audio: "reference_audio_urls" },
    startKey: "image_url",
    needStart: false,
    aspect: { t2v: true, i2v: false, ref: true },
    auto: null,
  },
  {
    id: "magi",
    freeRefs: true, // fal bills output seconds only
    name: "Magi-2",
    note: "1080p dengan bunyi, sehingga 30 saat (Sand AI).",
    ep: { t2v: "sand-ai/magi-2/text-to-video", i2v: "sand-ai/magi-2/image-to-video", ref: "sand-ai/magi-2/reference-to-video" },
    res: [{ key: "1080p", label: "1080p", api: "", usd: 0.1, sen: 60 }],
    defRes: "1080p",
    durs: range(4, 30),
    defDur: 5,
    ref: { image: 10, video: 5, audio: 5, secs: 30 },
    tag: "space",
    audio: "generate_audio",
    refKeys: { image: "reference_image_urls", video: "reference_video_urls", audio: "reference_audio_urls" },
    startKey: "image_url",
    needStart: true,
    aspect: { t2v: true, i2v: true, ref: true },
    auto: null,
  },
];

export const MODELS_BY_ID: Record<string, Model> = Object.fromEntries(MODEL_LIST.map((m) => [m.id, m]));
export const getModel = (id: unknown, admin = false) => {
  const m = MODELS_BY_ID[String(id)];
  return m && (!m.hidden || admin) ? m : MODEL_LIST[0];
};
export const getRes = (m: Model, key: unknown) => m.res.find((r) => r.key === key) || m.res.find((r) => r.key === m.defRes) || m.res[0];

// What the page needs (no endpoints). fal cost only for admins.
export const publicModels = (admin: boolean) =>
  MODEL_LIST.filter((m) => admin || !m.hidden).map((m) => ({
    id: m.id, name: m.name, note: m.note, defRes: m.defRes, durs: m.durs, defDur: m.defDur, ref: m.ref,
    audio: !!m.audio, needStart: m.needStart, end: !m.noEnd, freeRefs: !!m.freeRefs, hidden: !!m.hidden, wand: !!m.wand && wandReady(admin),
    res: m.res.map((r) => ({ key: r.key, label: r.label, sen: r.sen, ...(admin ? { usd: r.usd } : {}) })),
  }));

// "@Image1" -> "Image 1" for models that want it written that way.
export const modelPrompt = (m: Model, p: string) =>
  m.tag === "at" ? p : p.replace(/@(image|video|audio)\s?(\d+)/gi, (_x, a: string, b: string) => a[0].toUpperCase() + a.slice(1).toLowerCase() + " " + b);
