// Postgres (Neon on Vercel) for the public AI video studio at /studio.
// Tables are created automatically the first time the app runs.
import postgres from "postgres";

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
const g = globalThis as unknown as { __studioSql?: postgres.Sql; __studioReady?: Promise<void> };

export const dbReady = () => Boolean(url);

export function sql() {
  if (!url) throw new Error("Pangkalan data belum disambung (DATABASE_URL).");
  if (!g.__studioSql) {
    const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
    g.__studioSql = postgres(url, { ssl: local ? false : "require", max: 3, idle_timeout: 20, prepare: false });
  }
  return g.__studioSql;
}

export async function db() {
  const s = sql();
  if (!g.__studioReady) {
    g.__studioReady = (async () => {
      await s`create table if not exists studio_users (
        id serial primary key,
        email text unique not null,
        name text not null,
        phone text not null default '',
        pw text not null,
        balance_sen integer not null default 0 check (balance_sen >= 0),
        is_admin boolean not null default false,
        disabled boolean not null default false,
        session_ver integer not null default 1,
        created_at timestamptz not null default now()
      )`;
      await s`create table if not exists studio_ledger (
        id serial primary key,
        user_id integer not null references studio_users(id),
        delta_sen integer not null,
        reason text not null,
        ref text,
        created_at timestamptz not null default now()
      )`;
      await s`create table if not exists studio_topups (
        id serial primary key,
        user_id integer not null references studio_users(id),
        amount_sen integer not null,
        bill_code text unique,
        status text not null default 'pending',
        created_at timestamptz not null default now(),
        paid_at timestamptz
      )`;
      await s`create table if not exists studio_jobs (
        id serial primary key,
        user_id integer not null references studio_users(id),
        fal_id text,
        status_url text,
        response_url text,
        mode text not null,
        prompt text not null,
        resolution text not null,
        duration integer not null,
        cost_sen integer not null,
        fal_usd numeric(10,3) not null default 0,
        state text not null default 'queue',
        video_url text,
        error text,
        refunded boolean not null default false,
        created_at timestamptz not null default now(),
        done_at timestamptz
      )`;
      await s`alter table studio_users add column if not exists google_sub text unique`;
      await s`alter table studio_topups add column if not exists credit_sen integer`;
      await s`alter table studio_jobs add column if not exists kept boolean not null default false`;
      await s`alter table studio_jobs add column if not exists fal_url text`;
      await s`alter table studio_jobs add column if not exists hidden boolean not null default false`;
      await s`alter table studio_jobs add column if not exists inputs jsonb`;
      await s`create table if not exists studio_files (
        id serial primary key,
        user_id integer not null references studio_users(id),
        kind text not null,
        url text not null,
        name text not null default '',
        mime text not null default '',
        size bigint not null default 0,
        dur real not null default 0,
        deleted boolean not null default false,
        created_at timestamptz not null default now()
      )`;
      await s`create table if not exists studio_wands (
        id serial primary key,
        user_id integer not null references studio_users(id),
        created_at timestamptz not null default now()
      )`;
      await s`alter table studio_wands add column if not exists used boolean not null default true`;
      await s`create index if not exists studio_wands_user on studio_wands(user_id, created_at)`;
      await s`create index if not exists studio_files_user on studio_files(user_id, kind, id desc)`;
      await s`create index if not exists studio_jobs_user on studio_jobs(user_id, id desc)`;
      await s`create index if not exists studio_ledger_user on studio_ledger(user_id, id desc)`;
    })().catch((e) => {
      g.__studioReady = undefined;
      throw e;
    });
  }
  await g.__studioReady;
  return s;
}

// Add (or remove, with a negative number) balance and record why. Returns the new balance,
// or null when a deduction would make the balance negative.
export async function changeBalance(userId: number, delta: number, reason: string, ref?: string) {
  const s = await db();
  return s.begin(async (t) => {
    const rows = await t`update studio_users set balance_sen = balance_sen + ${delta}
      where id = ${userId} and balance_sen + ${delta} >= 0 returning balance_sen`;
    if (!rows.length) return null;
    await t`insert into studio_ledger (user_id, delta_sen, reason, ref) values (${userId}, ${delta}, ${reason}, ${ref ?? null})`;
    return rows[0].balance_sen as number;
  });
}
