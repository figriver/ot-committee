-- ============================================================================
-- GENERATED FILE — do not edit by hand.
--
--   schema : public
--   from   : supabase/migrations/0027_close_the_using_true_policies.sql
--
-- HOW TO REGENERATE, if the kit changes. The un-split source is NOT kept in
-- this repo: a third file saying `public.` everywhere, sitting in the
-- migrations folder next to these two, is a file somebody eventually applies.
-- It is reproducible instead:
--
--   bash /home/claude-hal/fig-standards/kit/feedback/install.sh --no-pictures
--     (answers come from ./feedback-kit.json, which IS committed)
--   mv supabase/migrations/<n>_<name>.sql supabase/migrations/0027_close_the_using_true_policies.sql
--   node scripts/split-kit-migration.mjs supabase/migrations/0027_close_the_using_true_policies.sql
--   rm supabase/migrations/0027_close_the_using_true_policies.sql
--
-- This is the feedback kit's migration with every reference to one of its own
-- objects (and to `members`) pointed at the `public` schema. Its twin for the
-- other schema sits beside it. Both must be applied — README.md: "When adding a
-- future migration, apply it to BOTH schemas."
--
-- APPLY ORDER: `dev` first and prove it there; `public` only once Fig has
-- looked. Run it in the Supabase SQL editor as-is — it is fully qualified, so
-- it does NOT need search_path set, unlike migrations 0019-0022.
--
-- Why one file per schema rather than one agnostic file: see the long note at
-- the top of scripts/split-kit-migration.mjs. Short version — the kit's
-- functions carry `set search_path = ''` on purpose, and an empty search_path
-- means nothing in them can be left unqualified.
-- ============================================================================

-- Stop a signed-in member rewriting the committee record from a browser.
--
-- ---------------------------------------------------------------------------
-- WHAT IS WRONG TODAY
--
-- Every table from migration 0001 onwards carries one policy of this shape:
--
--     create policy <table>_authenticated_all on <table>
--       for all to authenticated using (true) with check (true);
--
-- Twenty-three of them. Row-level security is ON and decides NOTHING. Both
-- schemas are exposed through PostgREST and the anon key is public (it has to
-- be — it ships in the browser bundle), so anybody with a committee login can
-- read and write EVERY table directly, without going near the app.
--
-- Proved on `dev` on 2026-12-10, as a real signed-in member, with the anon key:
--
--     update members set role='admin' where id=<her own>   ->  ROWS CHANGED: 1
--
-- (put straight back). One member could promote herself, rewrite the org board,
-- delete the minutes, or edit anyone's stats.
--
-- ---------------------------------------------------------------------------
-- WHY SIMPLY DELETING THE POLICIES IS SAFE FOR 22 OF THE 23
--
-- The app does not read or write these tables as the signed-in person. It uses
-- the SERVICE-ROLE client (lib/supabase/server.ts), which bypasses RLS
-- entirely, and derives identity from the auth session. Checked file by file
-- before writing this: every `.from('…')` in app/, lib/ and components/ goes
-- through getServiceClient(). The cookie and browser clients are used ONLY for
-- auth operations — verifyOtp, exchangeCodeForSession, signOut, getUser — in
-- app/auth/verify, app/auth/callback, app/auth/signout, middleware.ts,
-- lib/auth.ts and lib/supabase/browser.ts.
--
-- So with no policy at all, `authenticated` gets nothing through PostgREST and
-- the app does not notice.
--
-- ---------------------------------------------------------------------------
-- AND WHY `members` IS THE ONE EXCEPTION
--
-- The feedback kit, which went live earlier today, reads `members` AS THE
-- SIGNED-IN PERSON in four places — on purpose, because that is what lets
-- row-level security be the thing that decides who reads whose notes:
--
--   1. feedbackPerson()            app/_feedback/feedback-adapter.ts, through
--                                  lib/supabase/rls.ts (the cookie client)
--   2. feedback_current_person()   security invoker
--   3. feedback_is_owner()         security invoker
--   4. feedback_person_name(uuid)  security invoker — and an ADMIN needs this
--                                  for OTHER people's names on the owners'
--                                  screen, not just their own
--
-- Leave `members` with no policy and all four answer nothing: every feedback
-- insert is refused, every list comes back empty, and the owners' screen shows
-- blank names. So `members` gets a NARROW read policy instead of none.
--
-- THE RECURSION TRAP, because the obvious policy does not work. A policy on
-- `members` whose USING clause queries `members` recurses
-- (42P17: infinite recursion detected in policy). The two helpers below are
-- `security definer` precisely so they read the table with RLS bypassed and the
-- policy can call them. They are read-only, they take no arguments, and they
-- answer only about the caller.
--
-- Everything is one transaction.

begin;

-- 1. Who the caller is, without recursing ---------------------------------------
--
-- Matched BY EMAIL, case-insensitively — the same match lib/auth.ts
-- getCurrentMember() and the feedback kit's own SQL already use, and for the
-- same reason: 4 production members have an auth user but a null auth_uid, and
-- keying on it would silently refuse them.

create or replace function public.app_current_member_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select m.id from public.members m
   where lower(m.email) = lower(auth.jwt() ->> 'email')
   limit 1
$$;

create or replace function public.app_current_member_is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select m.role = 'admin' from public.members m
      where lower(m.email) = lower(auth.jwt() ->> 'email')
      limit 1),
    false)
$$;

revoke all on function public.app_current_member_id() from public, anon;
revoke all on function public.app_current_member_is_admin() from public, anon;
grant execute on function public.app_current_member_id() to authenticated;
grant execute on function public.app_current_member_is_admin() to authenticated;

comment on function public.app_current_member_id() is
  'The signed-in person''s members row id. security definer so the members policy can call it without recursing into itself (42P17). Read-only, no arguments, answers only about the caller.';
comment on function public.app_current_member_is_admin() is
  'Whether the signed-in person is an admin. security definer for the same reason as app_current_member_id().';

-- 2. members: your own row, and everybody's if you are an admin -----------------
--
-- SELECT ONLY. There is deliberately no insert, update or delete policy for
-- `authenticated`: changing a member — the invite, the role, the status — is
-- the app's job through the service-role client, behind requireAdmin(). This is
-- the line that closes the self-promotion.
--
-- The admin arm is not generosity: feedback_person_name() needs it so the
-- owners' feedback screen can show who sent what.

drop policy if exists members_authenticated_all on public.members;
drop policy if exists members_read_own_or_admin on public.members;
create policy members_read_own_or_admin on public.members
  for select to authenticated
  using (
    members.id = (select public.app_current_member_id())
    or (select public.app_current_member_is_admin())
  );

comment on table public.members is
  'The login allowlist. Readable by the signed-in member for their own row, and by an admin for all of them — the feedback kit reads it as the signed-in person, which is what lets RLS decide who sees whose notes. NOT writable by `authenticated` at all: every change goes through the service-role client behind requireAdmin(). See migration 0027.';

-- 3. Every other table: no policy at all ----------------------------------------
--
-- Not "a narrower policy" — none. `authenticated` has no business reaching
-- these through PostgREST, and the app reaches them as the service role, which
-- does not consult policies. RLS stays ENABLED, so no policy means no rows and
-- no writes.
--
-- Written as a loop over the catalogue rather than 22 drop statements so a
-- table added later with the same copy-pasted policy is caught by re-running
-- this, and so nothing is missed by hand. The feedback kit's own tables are
-- excluded by name: their policies are the point.
--
-- THE SCHEMA IS TAKEN FROM THE CATALOGUE ROW (r.schemaname), never written into
-- the format string. The first draft of this file said
-- `format('drop policy %I on public.%I', …)`, and because `public.%I` has no
-- identifier after the dot, scripts/split-kit-migration.mjs did not even see it
-- — so the `dev` copy of this migration would have dropped PRODUCTION's
-- policies. Caught by reading the generated file. The splitter now refuses that
-- shape outright, and this loop no longer contains a schema name at all.

do $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
       and policyname like '%\_authenticated\_all'
       and tablename not like 'feedback%'
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    n := n + 1;
  end loop;
  raise notice 'dropped % using(true) policies', n;
end $$;

-- 4. The fence -------------------------------------------------------------------
--
-- A half-applied security change is worse than none, and the failures here are
-- silent: a policy left behind leaves the hole open, and a members policy that
-- is too narrow breaks the feedback kit without erroring.

do $$
declare
  v_left text;
begin
  -- Not one using(true) policy may remain outside the kit's own tables.
  select string_agg(tablename || '.' || policyname, ', ') into v_left
    from pg_policies
   where schemaname = 'public'
     and tablename not like 'feedback%'
     and qual = 'true';
  if v_left is not null then
    raise exception 'a using(true) policy is still here: %', v_left;
  end if;

  -- members must be READABLE and NOT WRITABLE by `authenticated`.
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'members'
       and cmd = 'SELECT' and 'authenticated' = any(roles)
  ) then
    raise exception 'members has no select policy, so the feedback kit cannot resolve who is signed in';
  end if;
  if exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'members'
       and cmd in ('ALL', 'INSERT', 'UPDATE', 'DELETE')
  ) then
    raise exception 'members still has a write policy for authenticated — the self-promotion is still open';
  end if;

  -- RLS must still be ON everywhere it was.
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
       and c.relname in ('members', 'divisions', 'departments', 'sections', 'posts',
                         'post_holders', 'stats', 'stat_entries', 'settings', 'wins',
                         'events', 'checklist_items', 'general_hats', 'meeting_minutes')
  ) then
    raise exception 'row-level security is OFF on a table that had it ON';
  end if;

  -- The kit's four policies on its own notes table are untouched.
  if (select count(*) from pg_policies
       where schemaname = 'public' and tablename = 'feedback_notes') <> 4 then
    raise exception 'the feedback kit''s policies were disturbed';
  end if;

  -- And the two helpers really answer, rather than merely existing.
  perform public.app_current_member_id();
  perform public.app_current_member_is_admin();
end $$;

commit;
