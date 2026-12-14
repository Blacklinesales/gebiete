-- Teambereich Gebietsplanung – einmal im Supabase SQL-Editor ausführen.
-- Berater sehen nur ihre eigenen Einsätze an freigegebenen Tagen. Teamleiter sehen und bearbeiten alles.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  login text not null unique,
  role text not null default 'berater' check (role in ('teamleiter','berater')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.days (
  day date primary key,
  released boolean not null default false,
  released_at timestamptz
);

create table if not exists public.assignments (
  id bigint generated always as identity primary key,
  day date not null,
  berater uuid not null references public.profiles on delete cascade,
  town text not null,
  gebiet int not null,
  part int,
  parts int,
  unique (day, berater)
);

create table if not exists public.progress (
  town text not null,
  gebiet int not null,
  street text not null,
  done_by uuid references public.profiles on delete set null,
  done_at timestamptz not null default now(),
  primary key (town, gebiet, street)
);

-- Hilfsfunktionen
create or replace function public.is_tl() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'teamleiter' and active)
$$;

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and active)
$$;

create or replace function public.has_teamleader() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where role = 'teamleiter')
$$;

-- Ersteinrichtung: das erste Konto wird Teamleiter (nur solange es noch keinen gibt)
create or replace function public.claim_first_teamleader(p_name text, p_login text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'nicht angemeldet'; end if;
  if exists (select 1 from profiles where role = 'teamleiter') then raise exception 'Teamleiter existiert bereits'; end if;
  insert into profiles (id, name, login, role) values (auth.uid(), p_name, lower(p_login), 'teamleiter');
end $$;

-- Teamleiter setzt eine neue PIN für einen Berater
create or replace function public.set_pin(p_user uuid, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.is_tl() then raise exception 'nur Teamleiter'; end if;
  if length(p_pin) < 6 then raise exception 'PIN zu kurz'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_pin, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $$;

revoke all on function public.set_pin(uuid, text) from public, anon;
grant execute on function public.has_teamleader() to anon, authenticated;
grant execute on function public.claim_first_teamleader(text, text) to authenticated;
grant execute on function public.set_pin(uuid, text) to authenticated;
grant execute on function public.is_tl() to authenticated;
grant execute on function public.is_active() to authenticated;

-- Zugriffsregeln
alter table public.profiles enable row level security;
alter table public.days enable row level security;
alter table public.assignments enable row level security;
alter table public.progress enable row level security;

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_tl());
create policy profiles_insert on public.profiles for insert to authenticated with check (public.is_tl());
create policy profiles_update on public.profiles for update to authenticated using (public.is_tl()) with check (public.is_tl());

drop policy if exists days_select on public.days;
drop policy if exists days_write on public.days;
create policy days_select on public.days for select to authenticated using (public.is_active());
create policy days_write on public.days for all to authenticated using (public.is_tl()) with check (public.is_tl());

drop policy if exists assignments_select on public.assignments;
drop policy if exists assignments_write on public.assignments;
create policy assignments_select on public.assignments for select to authenticated using (
  public.is_tl() or (
    berater = auth.uid() and public.is_active()
    and exists (select 1 from public.days d where d.day = assignments.day and d.released)
  )
);
create policy assignments_write on public.assignments for all to authenticated using (public.is_tl()) with check (public.is_tl());

drop policy if exists progress_select on public.progress;
drop policy if exists progress_insert on public.progress;
drop policy if exists progress_delete on public.progress;
create policy progress_select on public.progress for select to authenticated using (
  public.is_tl() or exists (
    select 1 from public.assignments a join public.days d on d.day = a.day and d.released
    where a.berater = auth.uid() and a.town = progress.town and a.gebiet = progress.gebiet
  )
);
create policy progress_insert on public.progress for insert to authenticated with check (
  done_by = auth.uid() and public.is_active() and (public.is_tl() or exists (
    select 1 from public.assignments a join public.days d on d.day = a.day and d.released
    where a.berater = auth.uid() and a.town = progress.town and a.gebiet = progress.gebiet
  ))
);
create policy progress_delete on public.progress for delete to authenticated using (
  public.is_tl() or exists (
    select 1 from public.assignments a join public.days d on d.day = a.day and d.released
    where a.berater = auth.uid() and a.town = progress.town and a.gebiet = progress.gebiet
  )
);

grant select, insert, update, delete on public.profiles, public.days, public.assignments, public.progress to authenticated;

-- Planvorlage (nur für Teamleiter lesbar; Inhalt kommt aus der Einrichtungsdatei)
create table if not exists public.vorlage (
  day date not null,
  slot text not null,
  town text not null,
  gebiet int not null,
  part int,
  parts int,
  primary key (day, slot)
);
alter table public.vorlage enable row level security;
drop policy if exists vorlage_select on public.vorlage;
create policy vorlage_select on public.vorlage for select to authenticated using (public.is_tl());
grant select on public.vorlage to authenticated;

-- Regel: ein Gebiet höchstens an 2 verschiedene Berater
create or replace function public.check_gebiet_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; wer text;
begin
  select count(distinct a.berater), string_agg(distinct p.name, ', ') into n, wer
  from assignments a join profiles p on p.id = a.berater
  where a.town = new.town and a.gebiet = new.gebiet and a.berater <> new.berater and (tg_op = 'INSERT' or a.id <> new.id);
  if n >= 2 then
    raise exception 'Gebiet % ist schon an zwei Berater vergeben (%).', new.gebiet, wer;
  end if;
  return new;
end $$;
drop trigger if exists gebiet_limit on public.assignments;
create trigger gebiet_limit before insert or update on public.assignments for each row execute function public.check_gebiet_limit();

-- Berater kann dauerhaft aus der Planung genommen werden
alter table public.profiles add column if not exists planbar boolean not null default true;

-- Ausfallzeiten (krank, Urlaub): immer mit Datum von–bis
create table if not exists public.absences (
  id bigint generated always as identity primary key,
  berater uuid not null references public.profiles on delete cascade,
  von date not null,
  bis date not null,
  grund text not null default 'Krank',
  created_at timestamptz not null default now(),
  check (bis >= von)
);
alter table public.absences enable row level security;
drop policy if exists absences_tl on public.absences;
create policy absences_tl on public.absences for all to authenticated using (public.is_tl()) with check (public.is_tl());
grant select, insert, update, delete on public.absences to authenticated;

-- Regeln beim Zuteilen: höchstens 2 Berater je Gebiet, keine Zuteilung während einer Ausfallzeit
create or replace function public.check_gebiet_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; wer text; grund text;
begin
  select a.grund into grund from absences a where a.berater = new.berater and new.day between a.von and a.bis limit 1;
  if grund is not null then
    raise exception 'Der Berater ist am % abwesend (%).', to_char(new.day, 'DD.MM.YYYY'), grund;
  end if;
  select count(distinct a.berater), string_agg(distinct p.name, ', ') into n, wer
  from assignments a join profiles p on p.id = a.berater
  where a.town = new.town and a.gebiet = new.gebiet and a.berater <> new.berater and (tg_op = 'INSERT' or a.id <> new.id);
  if n >= 2 then
    raise exception 'Gebiet % ist schon an zwei Berater vergeben (%).', new.gebiet, wer;
  end if;
  return new;
end $$;

-- Feste Kartenfarbe je Berater
alter table public.profiles add column if not exists farbe text;

-- Rückmeldung der Berater zu einzelnen Häusern (EFH / MFH mit Klingeln / kein Wohnhaus)
create table if not exists public.hausinfo (
  id bigserial primary key, town text not null, hkey text not null,
  lat double precision not null, lon double precision not null,
  typ smallint not null check (typ in (0,1,3)), we smallint check (we between 0 and 200),
  by uuid references public.profiles on delete set null default auth.uid(),
  at timestamptz not null default now(), unique (town, hkey));
alter table public.hausinfo enable row level security;
create policy hausinfo_select on public.hausinfo for select to authenticated using (public.is_active());
create policy hausinfo_insert on public.hausinfo for insert to authenticated with check (public.is_active());
create policy hausinfo_update on public.hausinfo for update to authenticated using (public.is_active()) with check (public.is_active());
create policy hausinfo_delete on public.hausinfo for delete to authenticated using (public.is_tl());
grant select, insert, update, delete on public.hausinfo to authenticated;
grant usage, select on sequence public.hausinfo_id_seq to authenticated;

-- Selbst eingekreiste Gebiete: Orte mit "manuell" teilt der Teamleiter freihand auf der Karte ein
-- In den Einsätzen: town = 'e' || id, gebiet = 1. town in dieser Tabelle = der Ort (z. B. oedheim)
drop function if exists public.eigen_houses(bigint);
drop table if exists public.eigengebiete;
create table public.eigengebiete (
  id bigint generated always as identity primary key,
  town text not null,
  name text not null,
  poly jsonb not null,
  streets jsonb not null,
  adr int not null default 0,
  we int not null default 0,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.eigengebiete enable row level security;
create policy eigen_select on public.eigengebiete for select to authenticated using (
  public.is_tl() or (public.is_active() and exists (
    select 1 from public.assignments a join public.days d on d.day = a.day and d.released
    where a.berater = auth.uid() and a.town = 'e' || eigengebiete.id
  ))
);
create policy eigen_write on public.eigengebiete for all to authenticated using (public.is_tl()) with check (public.is_tl());
grant select, insert, update, delete on public.eigengebiete to authenticated;

-- Zuletzt bearbeitet: Name des Beraters direkt beim Abhaken speichern (auch für Kollegen im selben Gebiet lesbar)
alter table public.progress add column if not exists done_name text;
create or replace function public.set_done_name() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.done_name := (select name from profiles where id = new.done_by);
  return new;
end $$;
drop trigger if exists progress_done_name on public.progress;
create trigger progress_done_name before insert on public.progress for each row execute function public.set_done_name();
update public.progress p set done_name = pr.name from public.profiles pr where pr.id = p.done_by and p.done_name is null;

-- Straßenzahl je eingekreistem Gebiet (für die Abdeckung pro Ort)
alter table public.eigengebiete add column if not exists n_str int generated always as (jsonb_array_length(streets)) stored;

-- Treffpunkt pro Tag und Ort (vom Teamleiter festgelegt, Berater sehen ihn beim Einsatz)
create table if not exists public.treffpunkte (
  day date not null,
  town text not null,
  name text not null,
  adresse text,
  lat double precision,
  lon double precision,
  uhrzeit text,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (day, town)
);
alter table public.treffpunkte enable row level security;
drop policy if exists treff_select on public.treffpunkte;
drop policy if exists treff_write on public.treffpunkte;
create policy treff_select on public.treffpunkte for select to authenticated using (public.is_active());
create policy treff_write on public.treffpunkte for all to authenticated using (public.is_tl()) with check (public.is_tl());
grant select, insert, update, delete on public.treffpunkte to authenticated;

-- Datensicherung: jeden Montag 3 Uhr automatisch, die letzten 8 werden aufbewahrt; Download nur für den Teamleiter
create table if not exists public.sicherungen (
  id bigint generated always as identity primary key,
  stand timestamptz not null default now(),
  daten jsonb not null
);
alter table public.sicherungen enable row level security;
revoke all on public.sicherungen from anon, authenticated;
create or replace function public.sicherung_daten() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'stand', now(),
    'profiles', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from profiles x),
    'days', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from days x),
    'assignments', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from assignments x),
    'absences', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from absences x),
    'progress', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from progress x),
    'vorlage', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from vorlage x),
    'eigengebiete', (select coalesce(jsonb_agg(to_jsonb(x) - 'n_str'), '[]') from eigengebiete x),
    'treffpunkte', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from treffpunkte x))
$$;
revoke all on function public.sicherung_daten() from public, anon, authenticated;
create or replace function public.sicherung_anlegen() returns bigint
language plpgsql security definer set search_path = public as $$
declare nid bigint;
begin
  if auth.uid() is not null and not public.is_tl() then raise exception 'Nur der Teamleiter darf eine Sicherung anlegen.'; end if;
  insert into sicherungen(daten) values (public.sicherung_daten()) returning id into nid;
  delete from sicherungen where id not in (select id from sicherungen order by stand desc limit 8);
  return nid;
end $$;
revoke all on function public.sicherung_anlegen() from public, anon;
grant execute on function public.sicherung_anlegen() to authenticated;
create or replace function public.sicherung_liste() returns table(id bigint, stand timestamptz, groesse int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_tl() then raise exception 'Nur der Teamleiter sieht die Sicherungen.'; end if;
  return query select s.id, s.stand, octet_length(s.daten::text) from sicherungen s order by s.stand desc;
end $$;
revoke all on function public.sicherung_liste() from public, anon;
grant execute on function public.sicherung_liste() to authenticated;
create or replace function public.sicherung_holen(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_tl() then raise exception 'Nur der Teamleiter darf Sicherungen herunterladen.'; end if;
  if p_id is null then return public.sicherung_daten(); end if;
  return (select daten from sicherungen where id = p_id);
end $$;
revoke all on function public.sicherung_holen(bigint) from public, anon;
grant execute on function public.sicherung_holen(bigint) to authenticated;
create extension if not exists pg_cron;
select cron.unschedule('blackline-sicherung') where exists (select 1 from cron.job where jobname = 'blackline-sicherung');
select cron.schedule('blackline-sicherung', '0 2 * * 1', $$select public.sicherung_anlegen()$$);
select public.sicherung_anlegen() as erste_sicherung, (select count(*) from cron.job where jobname='blackline-sicherung') as job;

-- Weckruf: hält das kostenlose Supabase-Projekt aktiv (liefert nur die Uhrzeit, keine Daten)
create or replace function public.ping() returns text language sql stable as $$ select 'ok ' || now()::text $$;
revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
