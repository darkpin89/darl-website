// Alibaba Cloud Model Studio (DashScope, Singapore) for HappyWan. Used instead of fal.ai when
// DASHSCOPE_API_KEY and DASHSCOPE_WORKSPACE_ID are set in Vercel; otherwise the studio stays on fal.
// HappyWan only works on the workspace domain, not dashscope-intl.aliyuncs.com.
const base = () =>
  process.env.DASHSCOPE_BASE_URL ||
  (process.env.DASHSCOPE_WORKSPACE_ID ? `https://${process.env.DASHSCOPE_WORKSPACE_ID.trim()}.ap-southeast-1.maas.aliyuncs.com/` : "");

export const dsReady = () => Boolean(process.env.DASHSCOPE_API_KEY && base());
export const DS_PREFIX = "ds:"; // saved in studio_jobs.status_url so the job route knows who to ask

async function call(path: string, init: RequestInit = {}) {
  const r = await fetch(base() + path, {
    ...init,
    headers: { authorization: `Bearer ${process.env.DASHSCOPE_API_KEY}`, "content-type": "application/json", ...(init.headers || {}) },
    cache: "no-store",
  });
  const text = await r.text();
  let body: any = null;
  try { body = JSON.parse(text); } catch { body = { message: text.slice(0, 300) }; }
  return { ok: r.ok, status: r.status, body };
}

export const dsCreate = (body: unknown) =>
  call("api/v1/services/aigc/video-generation/video-synthesis", { method: "POST", body: JSON.stringify(body), headers: { "X-DashScope-Async": "enable" } });

export const dsTask = (taskId: string) => call("api/v1/tasks/" + encodeURIComponent(taskId));

export const dsErr = (b: any) => [b?.output?.code || b?.code, b?.output?.message || b?.message].filter(Boolean).join(": ") || "Gagal";
