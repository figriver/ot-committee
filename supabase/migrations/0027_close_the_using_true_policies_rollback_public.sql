-- ============================================================================
-- GENERATED FILE — do not edit by hand.
--
--   schema : public
--   from   : supabase/migrations/0027_close_the_using_true_policies_rollback.sql
--
-- HOW TO REGENERATE, if the kit changes. The un-split source is NOT kept in
-- this repo: a third file saying `public.` everywhere, sitting in the
-- migrations folder next to these two, is a file somebody eventually applies.
-- It is reproducible instead:
--
--   bash /home/claude-hal/fig-standards/kit/feedback/install.sh --no-pictures
--     (answers come from ./feedback-kit.json, which IS committed)
--   mv supabase/migrations/<n>_<name>.sql supabase/migrations/0027_close_the_using_true_policies_rollback.sql
--   node scripts/split-kit-migration.mjs supabase/migrations/0027_close_the_using_true_policies_rollback.sql
--   rm supabase/migrations/0027_close_the_using_true_policies_rollback.sql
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

-- Rollback for 0027 — puts the `using (true)` policies back.
--
-- READ THIS BEFORE RUNNING IT. This re-opens the hole 0027 closed. After it,
-- any signed-in member can again read and write every table in this schema
-- straight from a browser with the public anon key, including setting their own
-- `members.role` to `admin`. It exists because a security change still needs a
-- way back if it turns out to break something that was not found on `dev` — but
-- the right response to a surprise is usually to fix forward, not to run this.
--
-- It restores exactly what migration 0001 and its successors created:
-- `<table>_authenticated_all` for all to authenticated using (true) with check
-- (true), on every table that had one, and nothing else.
--
-- The feedback kit's own policies are never touched, in either direction.
--
-- One transaction.

begin;

-- 1. The 22 tables, back to using (true) ----------------------------------------
--
-- Named explicitly rather than discovered, because the whole point of a
-- rollback is that it restores a KNOWN state. A loop over the catalogue would
-- re-create policies on whatever happens to be there now, which is not the same
-- thing. This is the list migration 0027 found on 2026-12-10.

do $$
declare
  t text;
  -- THE SCHEMA, DERIVED FROM AN ANCHOR RATHER THAN SPELLED OUT. A bare
  -- 'public' literal, or a `public.%I` inside format(), is invisible to
  -- scripts/split-kit-migration.mjs — which is how the first draft of
  -- migration 0027 ended up with a `dev` file that would have dropped
  -- PRODUCTION's policies. `members` IS on the splitter's allowlist, so
  -- 'public.members'::regclass becomes 'dev.members'::regclass in the dev copy
  -- and this variable answers the schema the file is really for.
  v_schema text := (
    select n.nspname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.oid = 'public.members'::regclass);
begin
  foreach t in array array[
    'board_meta', 'checklist_items', 'departments', 'divisions', 'events',
    'general_hat_groups', 'general_hats', 'meeting_minutes', 'member_hours',
    'post_holders', 'post_writeups', 'posts', 'sections', 'settings',
    'stat_adjustments', 'stat_detail_lines', 'stat_entries', 'stat_group_stats',
    'stat_groups', 'stat_notes', 'stats', 'wins'
  ]
  loop
    if to_regclass(format('%I.%I', v_schema, t)) is null then
      raise notice 'skipping %, which is not in this schema', t;
      continue;
    end if;
    execute format('drop policy if exists %I on %I.%I', t || '_authenticated_all', v_schema, t);
    execute format(
      'create policy %I on %I.%I for all to authenticated using (true) with check (true)',
      t || '_authenticated_all', v_schema, t);
  end loop;
end $$;

-- 2. members, and the two helpers that only 0027 needed --------------------------
--
-- The helpers go LAST, after the policy that calls them is gone, or the drop is
-- refused for being depended on.

drop policy if exists members_read_own_or_admin on public.members;
drop policy if exists members_authenticated_all on public.members;
create policy members_authenticated_all on public.members
  for all to authenticated using (true) with check (true);

comment on table public.members is null;

drop function if exists public.app_current_member_id();
drop function if exists public.app_current_member_is_admin();

-- 3. The fence -------------------------------------------------------------------
--
-- Asserts that the rollback really put the old state back, including the part
-- that is easy to miss: `members` must be WRITABLE again, because that is what
-- the old policy allowed, and a rollback that silently left it read-only would
-- be a third state that neither migration describes.

do $$
declare
  v_missing text;
  v_schema text := (
    select n.nspname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.oid = 'public.members'::regclass);
begin
  select string_agg(t, ', ') into v_missing
    from unnest(array[
      'board_meta', 'checklist_items', 'departments', 'divisions', 'events',
      'general_hat_groups', 'general_hats', 'meeting_minutes', 'member_hours',
      'members', 'post_holders', 'post_writeups', 'posts', 'sections', 'settings',
      'stat_adjustments', 'stat_detail_lines', 'stat_entries', 'stat_group_stats',
      'stat_groups', 'stat_notes', 'stats', 'wins'
    ]) as t
   where to_regclass(format('%I.%I', v_schema, t)) is not null
     and not exists (
       select 1 from pg_policies
        where schemaname = v_schema and tablename = t
          and policyname = t || '_authenticated_all'
          and qual = 'true' and cmd = 'ALL'
     );
  if v_missing is not null then
    raise exception 'rollback: these tables did not get their using(true) policy back: %', v_missing;
  end if;

  if exists (select 1 from pg_policies
              where schemaname = v_schema and tablename = 'members'
                and policyname = 'members_read_own_or_admin') then
    raise exception 'rollback: 0027''s members policy is still here beside the old one';
  end if;

  if to_regprocedure('public.app_current_member_id()') is not null
     or to_regprocedure('public.app_current_member_is_admin()') is not null then
    raise exception 'rollback: 0027''s helper functions are still here';
  end if;

  -- The kit's policies must be exactly as they were, in either direction.
  if (select count(*) from pg_policies
       where schemaname = v_schema and tablename = 'feedback_notes') <> 4 then
    raise exception 'rollback: the feedback kit''s policies were disturbed';
  end if;
end $$;

commit;
