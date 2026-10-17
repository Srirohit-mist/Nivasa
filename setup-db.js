/**
 * setup-db.js — Creates Nivasa tables in Supabase directly
 * Run: node setup-db.js
 * No browser login needed — uses service role key
 */
require('dotenv').config();
const https = require('https');

const SUPA_URL     = process.env.SUPABASE_URL;
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_ROLE;
const PROJECT_REF  = SUPA_URL.replace('https://','').split('.')[0];

// SQL to execute
const SQL = `
create table if not exists public.profiles (
  id          uuid        primary key,
  name        text        not null default '',
  phone       text        default '',
  role        text        not null default 'tenant' check (role in ('tenant','landlord')),
  created_at  timestamptz default now()
);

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

alter table public.profiles  disable row level security;
alter table public.listings  disable row level security;
alter table public.enquiries disable row level security;
`;

function pgQuery(sql) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ query: sql });
    const options = {
      hostname: `${PROJECT_REF}.supabase.co`,
      path: '/rest/v1/rpc/exec_sql',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + SERVICE_KEY,
        'apikey': SERVICE_KEY,
        'Content-Length': Buffer.byteLength(body),
      }
    };
    const req = https.request(options, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function setup() {
  console.log('\n🔧 Nivasa — Supabase Database Setup');
  console.log('━'.repeat(40));
  console.log('Project:', PROJECT_REF);
  console.log('');

  // Try to create tables via Supabase REST RPC
  // This uses the pg_net or exec_sql function if available
  // If not available, we'll get a clear error telling us to use SQL editor
  const r = await pgQuery(SQL);
  
  if (r.status === 200 || r.status === 204) {
    console.log('✅ Tables created successfully!');
    console.log('\nNow run: node seed.js\n');
  } else {
    const body = JSON.parse(r.body || '{}');
    
    if (r.status === 404 || (body.message && body.message.includes('exec_sql'))) {
      // exec_sql not available — use pg direct approach
      console.log('ℹ️  Direct SQL execution not available via REST.');
      console.log('\nPlease run this SQL in Supabase SQL Editor:');
      console.log('URL: https://supabase.com/dashboard/project/' + PROJECT_REF + '/sql/new');
      console.log('\nSQL is saved in: schema.sql (copy the contents)');
    } else {
      console.log('Response:', r.status, r.body);
    }
  }
}

setup().catch(console.error);
