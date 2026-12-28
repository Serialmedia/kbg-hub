// The tables. Each list in STEPS runs once, in order, the first time the portal meets a database that hasn't had it.
// To change the tables later, add a new list at the end. Never edit one that has already run.
export const STEPS = [[
  'create extension if not exists btree_gist',

  `create table clients (
    id text primary key,
    brand text not null,
    advisor_id text not null,
    paused boolean not null default false,
    made_at timestamptz not null
  )`,

  // Everyone who can sign in. Clients belong to a brand; advisors have meeting hours. Emails are kept in lower case.
  `create table people (
    id text primary key,
    role text not null check (role in ('client', 'advisor')),
    owner boolean not null default false,
    client_id text references clients (id) on delete cascade,
    name text not null,
    title text not null default '',
    email text not null,
    zone text not null default 'America/New_York',
    hours jsonb,
    length int not null default 30,
    notice int not null default 24,
    invited_at timestamptz not null,
    last_seen_at timestamptz,
    removed_at timestamptz,
    check ((role = 'client') = (client_id is not null))
  )`,
  'create unique index people_email on people (email) where removed_at is null',
  'create index people_client on people (client_id)',

  // Sign-in codes and sessions are kept as fingerprints only, so a copy of the database can't be used to sign in.
  `create table codes (
    person_id text not null references people (id) on delete cascade,
    email text not null,
    mark text not null,
    until timestamptz not null
  )`,
  'create index codes_person on codes (person_id)',
  `create table sessions (
    mark text primary key,
    person_id text not null references people (id) on delete cascade,
    made_at timestamptz not null,
    used_at timestamptz not null
  )`,
  'create index sessions_person on sessions (person_id)',
  'create table limits (key text primary key, count int not null, until timestamptz not null)',

  // A file is listed once ready_at is set, which happens when it has arrived in storage.
  `create table files (
    id text primary key,
    client_id text not null references clients (id) on delete cascade,
    kind text not null check (kind in ('document', 'report')),
    title text not null,
    ext text not null,
    bytes int not null,
    month text,
    path text not null,
    by_id text not null,
    by_name text not null,
    from_us boolean not null,
    added_at timestamptz not null,
    ready_at timestamptz,
    seen_at timestamptz,
    told boolean not null default false,
    check ((kind = 'report') = (month is not null))
  )`,
  'create index files_client on files (client_id)',

  // The last line is what makes a double booking impossible, even when two people pick the same time in the same second.
  `create table meetings (
    id text primary key,
    client_id text not null references clients (id) on delete cascade,
    advisor_id text not null references people (id),
    person_id text not null references people (id) on delete cascade,
    starts_at timestamptz not null,
    ends_at timestamptz not null,
    topic text not null default '',
    event_id text,
    call_url text,
    round int not null default 0,
    made_at timestamptz not null,
    cancelled_at timestamptz,
    check (ends_at > starts_at),
    constraint one_at_a_time exclude using gist (advisor_id with =, tstzrange(starts_at, ends_at) with &&) where (cancelled_at is null)
  )`,
  'create index meetings_client on meetings (client_id)',

  // An advisor's Google Calendar. The tokens are locked with a key that is not in the database.
  `create table calendars (
    person_id text primary key references people (id) on delete cascade,
    email text not null,
    refresh text not null,
    access text not null,
    access_until timestamptz not null,
    looked_at timestamptz
  )`,

  // Who did what, for when a client asks.
  `create table log (
    id bigint generated always as identity primary key,
    at timestamptz not null,
    person text,
    client_id text,
    what text not null,
    about text not null default ''
  )`,
], [
  // What was last taken over from the settings at Vercel, so a change there is noticed, once.
  'create table settings (key text primary key, value text not null)',
]];
