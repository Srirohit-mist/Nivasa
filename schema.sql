-- =====================================================
-- NIVASA — Supabase Schema
-- Run this in: Supabase Dashboard → SQL Editor → New query
-- =====================================================

-- PROFILES (stores role, name, phone — linked to Supabase Auth users)
create table if not exists public.profiles (
  id          uuid        primary key,
  name        text        not null default '',
  phone       text        default '',
  role        text        not null default 'tenant'
              check (role in ('tenant','landlord')),
  created_at  timestamptz default now()
);

alter table public.profiles add column if not exists terms_accepted_at timestamptz;
alter table public.profiles add column if not exists privacy_accepted_at timestamptz;

-- LISTINGS
create table if not exists public.listings (
  id              bigserial   primary key,
  owner_id        uuid        references public.profiles(id) on delete set null,
  title           text        not null,
  locality        text        not null,
  address         text,
  type            text        default 'Apartment',
  bhk             integer     not null default 1,
  furnishing      text        default 'Unfurnished',
  rent            integer     not null,
  maintenance     integer     default 0,
  parking         integer     default 0,
  deposit         integer,
  brokerage       integer     default 0,
  one_time_fees   integer     default 0,
  utilities_est   integer     default 0,
  commute_mins    integer,
  amenities       text[]      default '{}',
  reconfirmed_on  text,
  photo_count     integer     default 0,
  photo_urls      text[]      default '{}',
  verification    text        default 'Not yet verified',
  description     text,
  carpet_area     integer,
  floor_num       integer,
  total_floors    integer,
  facing          text        default 'East',
  age_years       integer     default 0,
  society         text,
  available_from  text,
  owner_name      text,
  owner_phone     text,
  rating          numeric     default 0,
  review_count    integer     default 0,
  reviews         jsonb       default '[]',
  nearby_places   jsonb       default '[]',
  price_trend     integer[]   default '{}',
  tags            text[]      default '{}',
  created_at      timestamptz default now()
);

-- ENQUIRIES
create table if not exists public.enquiries (
  id          bigserial   primary key,
  listing_id  bigint      references public.listings(id) on delete cascade,
  tenant_id   uuid        references public.profiles(id) on delete set null,
  name        text        not null,
  phone       text        not null,
  message     text        default '',
  status      text        default 'New',
  sent_at     timestamptz default now()
);

-- Disable RLS (backend uses service_role which bypasses RLS anyway)
-- The browser only speaks to the Express API; all database calls use the
-- service role there. Keep direct client access closed by enabling RLS.
alter table public.profiles  enable row level security;
alter table public.listings  enable row level security;
alter table public.enquiries enable row level security;

-- Private, server-backed state for a user's rent splitter and rent marks.
-- The current product deliberately keeps this separate from landlord data.
-- split_data stores: legacy members/bills/settled, groups[] (shared split
-- groups with month-wise bills, settled payments, activity and invites),
-- sharedWith[] (groups joined from other owners) and rentMarks{} (month-wise
-- landlord rent received marks). No extra tables are needed.
create table if not exists public.tenant_private_data (
  owner_id    uuid primary key references public.profiles(id) on delete cascade,
  split_data  jsonb not null default '{"members":[],"bills":[]}',
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- A condition report preserves the submitter's account, server receipt time,
-- description and the hashes/paths of files stored in the private evidence bucket.
create table if not exists public.condition_reports (
  id               uuid primary key default gen_random_uuid(),
  listing_id       bigint references public.listings(id) on delete set null,
  submitted_by     uuid not null references public.profiles(id) on delete cascade,
  report_type      text not null check (report_type in ('move_in','maintenance','move_out')),
  area             text not null default '',
  description      text not null default '',
  evidence         jsonb not null default '[]',
  consented_at     timestamptz not null default now(),
  retention_until  timestamptz,
  created_at       timestamptz default now()
);

-- Agreement data is saved only after a user acknowledges that it is a draft.
create table if not exists public.agreement_drafts (
  id           uuid primary key default gen_random_uuid(),
  created_by   uuid not null references public.profiles(id) on delete cascade,
  details      jsonb not null,
  disclaimer_accepted_at timestamptz not null,
  created_at   timestamptz default now(),
  updated_at   timestamptz default now()
);

alter table public.tenant_private_data enable row level security;
alter table public.condition_reports enable row level security;
alter table public.agreement_drafts enable row level security;

-- PROPERTY WORKSPACE — one thread per tenant and listing. Holds the chat
-- between the tenant and the landlord, shared photos/videos, linked condition
-- reports and drafted notices. Only the two parties can read a thread.
create table if not exists public.property_threads (
  id           uuid primary key default gen_random_uuid(),
  listing_id   bigint not null references public.listings(id) on delete cascade,
  tenant_id    uuid not null references public.profiles(id) on delete cascade,
  landlord_id  uuid references public.profiles(id) on delete set null,
  created_at   timestamptz default now(),
  updated_at   timestamptz default now(),
  unique (listing_id, tenant_id)
);

create table if not exists public.thread_messages (
  id           uuid primary key default gen_random_uuid(),
  thread_id    uuid not null references public.property_threads(id) on delete cascade,
  sender_id    uuid references public.profiles(id) on delete set null,
  sender_role  text not null default 'tenant' check (sender_role in ('tenant','landlord','system')),
  kind         text not null default 'text' check (kind in ('text','media','condition','notice','system')),
  body         text not null default '',
  media        jsonb not null default '[]',
  meta         jsonb not null default '{}',
  report_id    uuid references public.condition_reports(id) on delete set null,
  created_at   timestamptz default now()
);

create index if not exists idx_thread_messages_thread on public.thread_messages (thread_id, created_at);
create index if not exists idx_property_threads_tenant on public.property_threads (tenant_id);

-- Shared media and condition reports become the property's condition history
-- and can be shown to future tenants. Personal identity documents must not be
-- uploaded there (see Terms & Conditions and Privacy Notice in the app).
alter table public.condition_reports alter column submitted_by drop not null;
alter table public.property_threads enable row level security;
alter table public.thread_messages enable row level security;
