-- ============================================================================
-- GENERATED FILE — do not edit by hand.
--
--   schema : public
--   from   : supabase/migrations/0026_feedback_insert_policy_after_v2.sql
--
-- HOW TO REGENERATE, if the kit changes. The un-split source is NOT kept in
-- this repo: a third file saying `public.` everywhere, sitting in the
-- migrations folder next to these two, is a file somebody eventually applies.
-- It is reproducible instead:
--
--   bash /home/claude-hal/fig-standards/kit/feedback/install.sh --no-pictures
--     (answers come from ./feedback-kit.json, which IS committed)
--   mv supabase/migrations/<n>_<name>.sql supabase/migrations/0026_feedback_insert_policy_after_v2.sql
--   node scripts/split-kit-migration.mjs supabase/migrations/0026_feedback_insert_policy_after_v2.sql
--   rm supabase/migrations/0026_feedback_insert_policy_after_v2.sql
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

-- Make the feedback bubble work again after kit v2.
--
-- NOT A KIT FILE. This is ot-committee's, and it fixes a defect in
-- fig-standards kit/feedback v2 that only shows up in an app doing what the kit
-- tells it to do. It should be deleted the day the kit fixes it upstream.
--
-- ---------------------------------------------------------------------------
-- WHAT BREAKS, AND HOW IT WAS FOUND
--
-- After 0025 (kit v2) was applied to `dev`, sending anything from the bubble as
-- a real signed-in member was refused:
--
--     42501: new row violates row-level security policy for table "feedback_notes"
--
-- Three pieces, each correct on its own:
--
--   1. v1 (0024) wrote the insert policy with `... and status = 'new'`. Pinning
--      a new note to the opening status is right: nobody should be able to post
--      a note that is already Done.
--
--   2. v2 narrowed the status words, so `new` stopped being legal, and added a
--      BEFORE INSERT trigger (`feedback_status_v1_words`, section 7b) that
--      translates `new` -> `open` on the way in. That is there so the
--      byte-identical v1 bubble, which sends `status: 'new'` outright, keeps
--      working after the words change.
--
--   3. v2 does NOT touch the insert policy.
--
-- Postgres runs BEFORE ROW triggers FIRST and evaluates the RLS `WITH CHECK`
-- against the row as it will be stored. So the trigger rewrites `new` to `open`
-- and then the policy, still looking for `new`, refuses it. The shim and the
-- policy cancel each other out.
--
-- WHY THE KIT DOES NOT SEE THIS. NEDC OS, where v2 was built, reads and writes
-- these tables with the SERVICE ROLE, which walks straight past RLS — the kit's
-- own feedback-thread-write.ts says so in its header, and section 7b's proof
-- ("bubble insert WITH the shim: ACCEPTED") was measured the same way. The
-- policy is never evaluated there. An app that takes the kit's own advice and
-- runs as the signed-in person is the first to meet it, and what it meets is
-- the feature's front door refusing every note.
--
-- ---------------------------------------------------------------------------
-- THE FIX
--
-- One policy replaced, so it names the status a new note actually HAS by the
-- time it is checked. Still pinned to the opening status — `open` is the only
-- value accepted — so the reason the clause exists is kept intact.
--
-- `new` is deliberately NOT accepted as an alternative: after v2 the CHECK
-- constraint has no such word, so a row could never be stored that way, and
-- listing it would only suggest it might be.
--
-- Everything else about the policy is kit v1's, character for character.

begin;

drop policy if exists feedback_notes_insert on public.feedback_notes;
create policy feedback_notes_insert on public.feedback_notes
  for insert to authenticated
  with check (
    (
      (select public.feedback_current_org()) is null
      or feedback_notes.organization_id = (select public.feedback_current_org())
    )
    and feedback_notes.person_id = (select public.feedback_current_person())
    and feedback_notes.status = 'open'
  );

comment on table public.feedback_notes is
  'Something somebody said from inside the app: a bug, an idea or a question, with where they were, who they are and what they were looking at. Anybody signed in may send one. Everybody reads only their own; an admin reads all. A new note is pinned to `open` by the insert policy — see 0026, which re-pinned it from v1''s `new` after kit v2 narrowed the words.';

-- The fence. The policy count must be unchanged, and the clause must really
-- name `open` — a policy that silently kept `new` would leave the bubble dead
-- and nothing else here would notice.
do $$
declare
  v_check text;
begin
  if (select count(*) from pg_policies
       where schemaname = 'public' and tablename = 'feedback_notes') <> 4 then
    raise exception 'feedback_notes should still have exactly 4 policies';
  end if;

  select with_check into v_check
    from pg_policies
   where schemaname = 'public' and tablename = 'feedback_notes'
     and policyname = 'feedback_notes_insert';

  if v_check is null then
    raise exception 'the insert policy has no WITH CHECK at all';
  end if;
  if v_check not like '%''open''%' then
    raise exception 'the insert policy does not pin a new note to open: %', v_check;
  end if;
  if v_check like '%''new''%' then
    raise exception 'the insert policy still names ''new'', which v2 made illegal: %', v_check;
  end if;
end $$;

commit;
