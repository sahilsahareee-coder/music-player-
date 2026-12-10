-- Chill Music: Real-Time Social Listening Rooms Schema
-- Run this migration in your Supabase SQL Editor to enable persistent room directory,
-- server-side room validation, participant tracking, shared queue, and shared playlists.

create table if not exists public.rooms (
  id text primary key,
  name text not null,
  description text default '',
  host_id text not null,
  host_name text not null default 'Host',
  visibility text not null default 'public' check (visibility in ('public', 'private', 'invite-only')),
  password_hash text,
  control_mode text not null default 'host-only' check (control_mode in ('host-only', 'everyone')),
  allow_member_queue boolean not null default true,
  current_track_id text,
  current_track jsonb,
  playback_status text not null default 'paused' check (playback_status in ('playing', 'paused')),
  playback_position double precision not null default 0,
  playback_updated_at timestamptz not null default now(),
  repeat_mode text not null default 'off' check (repeat_mode in ('off', 'all', 'one')),
  shuffle boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.room_participants (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  user_id text not null,
  user_name text not null default 'Listener',
  avatar_seed text,
  role text not null default 'member' check (role in ('host', 'member')),
  joined_at timestamptz not null default now(),
  unique (room_id, user_id)
);

create table if not exists public.room_queue (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  track_id text not null,
  track_data jsonb not null,
  added_by text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.room_shared_playlists (
  id uuid primary key default gen_random_uuid(),
  room_id text not null references public.rooms(id) on delete cascade,
  playlist_name text not null,
  shared_by text not null,
  tracks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.rooms enable row level security;
alter table public.room_participants enable row level security;
alter table public.room_queue enable row level security;
alter table public.room_shared_playlists enable row level security;

-- Public read access for active rooms (password_hash should never be selected by client)
create policy "Public rooms are viewable" on public.rooms
  for select using (is_active = true);

create policy "Anyone can create a room" on public.rooms
  for insert with check (true);

create policy "Rooms can be updated" on public.rooms
  for update using (true);

create policy "Room participants viewable" on public.room_participants
  for select using (true);

create policy "Room participants insertable" on public.room_participants
  for insert with check (true);

create policy "Room participants deletable" on public.room_participants
  for delete using (true);

create policy "Room queue viewable" on public.room_queue
  for select using (true);

create policy "Room queue insertable" on public.room_queue
  for insert with check (true);

create policy "Room queue deletable" on public.room_queue
  for delete using (true);

create policy "Room shared playlists viewable" on public.room_shared_playlists
  for select using (true);

create policy "Room shared playlists insertable" on public.room_shared_playlists
  for insert with check (true);
