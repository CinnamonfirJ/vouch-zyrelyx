-- Apply through the Supabase SQL editor or CLI.
create extension if not exists pgcrypto;
create table if not exists public.pharmacists (
 auth_uid uuid primary key references auth.users(id) on delete cascade,
 public_key text not null check (public_key ~ '^04[0-9a-f]{128}$'),
 approved boolean not null default false,
 enrolled_at timestamptz not null default now()
);
create table if not exists public.reports (
 id uuid primary key default gen_random_uuid(),
 read_hash text not null unique,
 manage_hash text not null unique,
 expires_at timestamptz not null,
 revoked boolean not null default false,
 payload jsonb not null,
 decision jsonb,
 created_at timestamptz not null default now()
);
create table if not exists public.devices (
 device_id text primary key,
 public_key text not null,
 token_hash text not null,
 source text not null check(source in ('reported','measured','simulated')),
 approved boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.device_entries (
 device_id text references public.devices(device_id) on delete cascade,
 shipment text not null,
 seq integer not null,
 entry jsonb not null,
 primary key(device_id,shipment,seq)
);
create table if not exists public.board_snapshots (
 device_id text primary key references public.devices(device_id),
 payload jsonb not null,
 received_at timestamptz not null default now()
);
create table if not exists public.api_budget (
 id text primary key,
 used_micro bigint not null default 0
);
create or replace function public.reserve_vouch_budget(bucket text,delta bigint,limit_micro bigint)
returns boolean language plpgsql security definer set search_path=public as $$
declare spent bigint;
begin
 insert into api_budget(id,used_micro) values(bucket,0) on conflict do nothing;
 select used_micro into spent from api_budget where id=bucket for update;
 if spent+delta<0 or spent+delta>limit_micro then return false; end if;
 update api_budget set used_micro=spent+delta where id=bucket;
 return true;
end $$;
create or replace function public.append_vouch_entries(p_device text,p_shipment text,p_entries jsonb)
returns integer language plpgsql security definer set search_path=public as $$
declare n integer; item jsonb; previous text; existing jsonb;
begin
 perform pg_advisory_xact_lock(hashtext(p_device||p_shipment));
 select coalesce(max(seq),0) into n from device_entries where device_id=p_device and shipment=p_shipment;
 select entry->>'hash' into previous from device_entries where device_id=p_device and shipment=p_shipment and seq=n;
 previous:=coalesce(previous,'0');
 for item in select value from jsonb_array_elements(p_entries) loop
   if (item->>'seq')::integer<=n then
     select entry into existing from device_entries where device_id=p_device and shipment=p_shipment and seq=(item->>'seq')::integer;
     if existing is distinct from item then raise exception 'Conflicting entry'; end if;
   else
     if (item->>'seq')::integer<>n+1 or item->>'prev_hash'<>previous then raise exception 'Out of order'; end if;
     n:=n+1; previous:=item->>'hash';
     insert into device_entries values(p_device,p_shipment,n,item);
   end if;
 end loop;
 return n;
end $$;
alter table public.pharmacists enable row level security;
alter table public.reports enable row level security;
alter table public.devices enable row level security;
alter table public.device_entries enable row level security;
alter table public.board_snapshots enable row level security;
alter table public.api_budget enable row level security;
-- All data goes through narrowly scoped API routes. Never expose the service key.
revoke all on public.pharmacists,public.reports,public.devices,public.device_entries,public.board_snapshots,public.api_budget from anon,authenticated;
revoke all on function public.reserve_vouch_budget(text,bigint,bigint) from public,anon,authenticated;
revoke all on function public.append_vouch_entries(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.reserve_vouch_budget(text,bigint,bigint),public.append_vouch_entries(text,text,jsonb) to service_role;
create table if not exists public.board_commands (
 nonce text primary key, device_id text not null references public.devices(device_id),
 command text not null check(command in ('REQUEST_OPEN','HOLD')),
 completed boolean not null default false,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
alter table public.board_commands enable row level security;
revoke all on public.board_commands from anon,authenticated;


