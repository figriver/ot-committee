-- ============================================================================
-- GENERATED FILE — do not edit by hand.
--
--   schema : public
--   from   : supabase/migrations/0025_feedback_action_items_rollback.sql
--
-- HOW TO REGENERATE, if the kit changes. The un-split source is NOT kept in
-- this repo: a third file saying `public.` everywhere, sitting in the
-- migrations folder next to these two, is a file somebody eventually applies.
-- It is reproducible instead:
--
--   bash /home/claude-hal/fig-standards/kit/feedback/install.sh --no-pictures
--     (answers come from ./feedback-kit.json, which IS committed)
--   mv supabase/migrations/<n>_<name>.sql supabase/migrations/0025_feedback_action_items_rollback.sql
--   node scripts/split-kit-migration.mjs supabase/migrations/0025_feedback_action_items_rollback.sql
--   rm supabase/migrations/0025_feedback_action_items_rollback.sql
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

-- Rollback for 0025_feedback_action_items (feedback kit v2 — the loop).
--
-- THE KIT DOES NOT SHIP ONE. fig-standards/kit/feedback/CHECKS.md requires that
-- a rollback exists, that it has been RUN rather than read, and that it REFUSES
-- when a note is sitting on one of the three status words v1 cannot represent.
-- install.sh writes the two forward migrations and nothing else, so this file is
-- the app's. It is written to be split per schema by
-- scripts/split-kit-migration.mjs, exactly like the two it undoes.
--
-- WHAT GOING BACK ACTUALLY COSTS, said plainly rather than discovered:
--
--   * Every reply and every fix proof is DELETED. They are v2's tables and v1
--     has nowhere to put them. Export them first if they matter.
--   * `handled_note` is dropped, so the one line "Handled another way" owed is
--     gone with it.
--   * `open` becomes `new` again and `done` becomes `fixed`. Those two are
--     reversible, which is why they are allowed.
--
--   * `doing`, `handled_another_way` and `cant_reproduce` are NOT reversible:
--     v1's CHECK has no word for them, so there is no honest value to write.
--     This file REFUSES and names the notes rather than guessing one, and
--     rather than letting the ALTER die on a 23514 that names a constraint
--     instead of the rows. Move those notes to a v1 word first, then re-run.
--
--   * `question` is refused for the same reason: v1's kind CHECK knows only
--     `bug` and `idea`. CHECKS.md does not list this one; it is the same defect
--     one column over and would fail the same way.
--
-- Everything is inside one transaction, so a refusal leaves the database
-- exactly as it was.

begin;

-- 1. Refuse rather than guess ---------------------------------------------------

do $$
declare
  v_rows text;
begin
  select string_agg(format('%s (%s, sent %s)', id, status, created_at::date), E'\n  ')
    into v_rows
    from public.feedback_notes
   where status in ('doing', 'handled_another_way', 'cant_reproduce');
  if v_rows is not null then
    raise exception E'feedback kit v2 rollback REFUSED.\n%',
      format(
        E'These notes are on a status kit v1 has no word for, so rolling back would have to invent one:\n  %s\n\nMove each to open, planned, done or wont_do first, then run this again.',
        v_rows);
  end if;

  select string_agg(format('%s (sent %s)', id, created_at::date), E'\n  ')
    into v_rows
    from public.feedback_notes
   where kind = 'question';
  if v_rows is not null then
    raise exception E'feedback kit v2 rollback REFUSED.\n%',
      format(
        E'These notes are Questions, and kit v1 knows only Bug and Idea:\n  %s\n\nRe-kind them as bug or idea first, then run this again.',
        v_rows);
  end if;
end $$;

-- 2. The two v2 tables, and the views over them ---------------------------------
--
-- Before the notes table is touched, because both reference it.

drop view if exists public.v_feedback_replies;
drop view if exists public.v_feedback_fix_proofs;

drop trigger if exists feedback_replies_rate_limit on public.feedback_replies;
drop function if exists public.feedback_reply_rate_limit();

drop table if exists public.feedback_replies;
drop table if exists public.feedback_fix_proofs;

-- 3. The v1-words shim (section 7b of the forward migration) --------------------

drop trigger if exists feedback_notes_v1_words on public.feedback_notes;
drop function if exists public.feedback_status_v1_words();

-- 4. The view, back to v1's ------------------------------------------------------
--
-- DROPPED rather than replaced. v2 APPENDED `handled_note` and retyped the two
-- name columns; `create or replace view` refuses to drop or retype a column
-- (42P16), so replacing v2's with v1's cannot work. This is the leftover
-- CHECKS.md warns about — "a view left in its v2 shape after a rollback is the
-- leftover nobody finds" — so it is dropped and rebuilt from v1's text.

drop view if exists public.v_feedback_notes;

-- 5. The statuses and the kinds, back to v1's -----------------------------------

alter table public.feedback_notes
  drop constraint if exists a_handled_note_belongs_to_handled_another_way;
alter table public.feedback_notes
  drop constraint if exists a_cant_reproduce_is_bugs_only;
alter table public.feedback_notes
  drop constraint if exists a_feedback_status_we_know;

update public.feedback_notes set status = 'new'   where status = 'open';
update public.feedback_notes set status = 'fixed' where status = 'done';

alter table public.feedback_notes
  add constraint a_feedback_status_we_know
  check (status in ('new', 'planned', 'fixed', 'wont_do'));

alter table public.feedback_notes
  alter column status set default 'new';

alter table public.feedback_notes
  drop constraint if exists a_feedback_kind_we_know;
alter table public.feedback_notes
  add constraint a_feedback_kind_we_know
  check (kind in ('bug', 'idea'));

alter table public.feedback_notes
  drop column if exists handled_note;

-- 6. v1's view, word for word ----------------------------------------------------

create view public.v_feedback_notes
with (security_invoker = on) as
select
  f.id as note_id,
  f.organization_id,
  f.person_id,
  p.name as person_name,
  f.kind,
  case f.kind when 'bug' then 'Bug' when 'idea' then 'Idea' else f.kind end as kind_word,
  f.body,
  f.status,
  case f.status
    when 'new' then 'New'
    when 'planned' then 'Planned'
    when 'fixed' then 'Fixed'
    when 'wont_do' then 'Won''t do'
    else f.status
  end as status_word,
  f.path,
  f.screen_name,
  f.access_level,
  case f.access_level
    when 'owner' then 'Owner'
    when 'manager' then 'Manager'
    when 'team' then 'Team'
    when 'vendor' then 'Vendor'
    else f.access_level
  end as access_word,
  f.theme,
  f.user_agent,
  f.image_path,
  f.image_path is not null as has_image,
  f.created_at,
  f.status_changed_at,
  changed.name as status_changed_by_name,
  f.person_id = (select public.feedback_current_person()) as is_mine
from public.feedback_notes f
join public.members p on p.id = f.person_id
left join public.members changed on changed.id = f.status_changed_by;

grant select on public.v_feedback_notes to authenticated;

-- 7. The status function, back to two arguments ----------------------------------
--
-- Both halves matter. Leaving v2's three-argument version beside v1's two would
-- make every two-argument call ambiguous ("function ... is not unique"), which
-- is the same trap the forward migration avoids in the other direction.

drop function if exists public.set_feedback_status(uuid, text, text);

create or replace function public.set_feedback_status(p_note_id uuid, p_status text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_status not in ('new', 'planned', 'fixed', 'wont_do') then
    raise exception 'That is not a status this system has';
  end if;

  update public.feedback_notes
     set status = p_status,
         status_changed_at = now(),
         status_changed_by = (select public.feedback_current_person())
   where id = p_note_id
  returning id into v_id;

  if v_id is null then
    raise exception 'That note could not be found, or it is not yours to change';
  end if;
  return v_id;
end
$$;

revoke all on function public.set_feedback_status(uuid, text) from public, anon;
grant execute on function public.set_feedback_status(uuid, text) to authenticated;

-- 8. The name function v2 created ------------------------------------------------
--
-- v1's view joins the person table directly and never calls this, so it goes.
-- An app that said `ownsPersonNameFunction` in its kit answers wrote its own and
-- would want this line taken out; this app did not, so kit v2 created it and
-- the rollback removes it.

drop function if exists public.feedback_person_name(uuid);

-- 9. The fence -------------------------------------------------------------------
--
-- Same reasoning as the forward migrations': assert the parts whose failure is
-- silent. A rollback that half-ran is worse than one that refused.

do $$
begin
  if to_regclass('public.feedback_replies') is not null
     or to_regclass('public.feedback_fix_proofs') is not null then
    raise exception 'rollback: a v2 table is still here';
  end if;

  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'feedback_notes'
                and column_name = 'handled_note') then
    raise exception 'rollback: handled_note is still on feedback_notes';
  end if;

  if exists (select 1 from public.feedback_notes
              where status not in ('new', 'planned', 'fixed', 'wont_do')) then
    raise exception 'rollback: a note is on a status v1 does not have';
  end if;

  -- THE LEFTOVER NOBODY FINDS, asserted both ways: the view must be v1's, and
  -- the function must take two arguments and only two.
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'v_feedback_notes'
                and column_name = 'handled_note') then
    raise exception 'rollback: v_feedback_notes is still in its v2 shape';
  end if;

  if to_regprocedure('public.set_feedback_status(uuid, text)') is null then
    raise exception 'rollback: the two-argument set_feedback_status was not put back';
  end if;
  if to_regprocedure('public.set_feedback_status(uuid, text, text)') is not null then
    raise exception 'rollback: v2''s three-argument set_feedback_status is still here, so every two-argument call is ambiguous';
  end if;

  if to_regprocedure('public.feedback_status_v1_words()') is not null then
    raise exception 'rollback: the v1-words shim trigger function is still here';
  end if;
end $$;

commit;
