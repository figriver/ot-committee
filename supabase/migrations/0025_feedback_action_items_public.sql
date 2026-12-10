-- ============================================================================
-- GENERATED FILE — do not edit by hand.
--
--   schema : public
--   from   : supabase/migrations/0025_feedback_action_items.sql
--
-- HOW TO REGENERATE, if the kit changes. The un-split source is NOT kept in
-- this repo: a third file saying `public.` everywhere, sitting in the
-- migrations folder next to these two, is a file somebody eventually applies.
-- It is reproducible instead:
--
--   bash /home/claude-hal/fig-standards/kit/feedback/install.sh --no-pictures
--     (answers come from ./feedback-kit.json, which IS committed)
--   mv supabase/migrations/<n>_<name>.sql supabase/migrations/0025_feedback_action_items.sql
--   node scripts/split-kit-migration.mjs supabase/migrations/0025_feedback_action_items.sql
--   rm supabase/migrations/0025_feedback_action_items.sql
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

-- The shared feedback kit, v2 — the loop. Generated from
-- fig-standards/kit/feedback/sql/feedback_action_items.sql.tmpl by install.sh.
--
-- Built in NEDC OS on 2026-12-10 and ported back here, which is the order Fig
-- set that day: "NEDC OS leads; build the feedback list here, then port it back
-- to fig-standards as kit v2."
--
-- WHAT THIS ADDS TO v1, and all of it comes from standards/feedback-loop.md:
--
--   1. A third kind, `question`. The stored word is `idea`, not `feature`
--      (Fig, 2026-12-10: "store 'idea'; the newer standard wins" — the settled
--      feedback-widget.md checklist says `feature` and loses to feedback-loop.md,
--      which is newer and which Fig restated).
--   2. One set of status words: open -> planned -> doing -> done, or
--      handled_another_way | wont_do | cant_reproduce. The last is BUGS ONLY and
--      that is a CHECK here, not just a dropdown that happens to omit it.
--   3. `handled_note` — the one line "Handled another way" owes, saying how.
--   4. `feedback_fix_proofs` — a shipped fix offered for review: plain words,
--      pictures, a live link and the release it shipped in.
--   5. `feedback_replies` — the back-and-forth. Every note is a thread.
--
-- THIS IS NOT PURELY ADDITIVE AND THAT IS THE PART TO NOTICE. It REWRITES every
-- existing row's status: `new` -> `open` and `fixed` -> `done`. So it needs a
-- backup of the notes table, not a sentence saying there is nothing to export,
-- and the rollback that undoes it has to REFUSE when a note is sitting on one of
-- the three new words, because the old CHECK cannot represent them.
--
-- A NOTE ON WHERE REPLIES REALLY BELONG. standards/in-app-messaging.md says a
-- feedback note IS a conversation, and that conversations live in `messages`
-- with `conversations`, `message_mentions` and `message_reads`. None of that is
-- built in any Fig River system yet. `feedback_replies` is the interim shape,
-- deliberately narrow — an author, a body, and a kind saying whether a person
-- wrote it or the system recorded a status change — so it can be backfilled into
-- `messages` when messaging Phase 1 lands, rather than migrated out of a shape
-- that guessed.
--
-- WHAT IS STILL NOT HERE, said plainly rather than left to be discovered:
-- @mentions, pings, and the sender being told. Those are messaging's, not
-- feedback's. An app that wants the sender told today can compute it as a
-- per-person to-do from these tables — NEDC OS does, in
-- lib/todos/rules/feedback-reply.ts — but the kit does not ship one, because
-- "where a person's work shows up" is different in every app.

begin;

-- 0. Refuse if v1 is not here ---------------------------------------------------
--
-- Every statement below alters something v1 created. Running this on an app that
-- never installed v1 would fail halfway through with a message about a missing
-- table, which is a worse way to find out.

do $$
begin
  if to_regclass('public.feedback_notes') is null then
    raise exception
      'feedback kit v2 needs v1 first: public.feedback_notes does not exist. Install the kit (sql/feedback_notes.sql.tmpl) and apply it before this one.';
  end if;
  if to_regprocedure('public.feedback_is_owner()') is null then
    raise exception
      'feedback kit v2 needs v1 first: public.feedback_is_owner() does not exist.';
  end if;

  -- Section 10 replaces v_feedback_notes, and `create or replace view` refuses
  -- a column whose TYPE changed (42P16). The two name columns move from a
  -- joined column to a text-returning function, so if this app's person-name
  -- column is not text the replace would fail with a message naming the view
  -- and nothing a person could act on. Caught here, with the instruction.
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'v_feedback_notes'
       and column_name = 'person_name' and data_type <> 'text'
  ) then
    raise exception
      'feedback kit v2: v_feedback_notes.person_name is % here, and v2 makes it text, which create-or-replace will refuse. Drop the view first (drop view public.v_feedback_notes) and let this migration recreate it.',
      (select data_type from information_schema.columns
        where table_schema = 'public' and table_name = 'v_feedback_notes'
          and column_name = 'person_name');
  end if;
end $$;

-- 1. A person's name, in one place ----------------------------------------------
--
-- Both new views want the name of somebody who is NOT the note's author — who
-- replied, who shipped the fix — so the join v1's view does once is not enough.
--
-- IT IS CREATED ONLY IF IT IS NOT ALREADY THERE, and that `if` is load-bearing.
-- NEDC OS already has a `feedback_person_name` of its own, written when the kit
-- went in: its people are `auth.users`, which the `authenticated` role may not
-- read at all, so a view joining that table with security_invoker on would ERROR
-- for everybody rather than show a blank name. Its version is `security definer`
-- and answers a name only for somebody in the caller's own organisation.
-- Replacing it with the join below would break that app's feedback screens
-- completely. This is the fifth kit answer NEDC asked for, arriving as a
-- function the app may own rather than as a template blank.

do $$
begin
  if to_regprocedure('public.feedback_person_name(uuid)') is null then
    execute $fn$
      create function public.feedback_person_name(p_id uuid)
      returns text
      language sql
      stable
      security invoker
      set search_path = ''
      as $body$
        select p.name::text
          from public.members p
         where p.id = p_id
      $body$;
    $fn$;
    execute 'revoke all on function public.feedback_person_name(uuid) from public, anon';
    execute 'grant execute on function public.feedback_person_name(uuid) to authenticated';
    execute $c$comment on function public.feedback_person_name(uuid) is
      'The name a person reads for somebody else. Created by kit v2 only when the app has not already written its own.'$c$;
  end if;
end $$;

-- 2. The three kinds -------------------------------------------------------------

alter table public.feedback_notes
  drop constraint if exists a_feedback_kind_we_know;
alter table public.feedback_notes
  add constraint a_feedback_kind_we_know
  check (kind in ('bug', 'idea', 'question'));

-- 3. The seven status words ------------------------------------------------------
--
-- The CHECK comes off first so the rewrite below is legal, and goes back on in
-- its new form straight after. Both inside this transaction, so there is no
-- moment at which the table is unguarded and committed.

alter table public.feedback_notes
  drop constraint if exists a_feedback_status_we_know;

update public.feedback_notes set status = 'open' where status = 'new';
update public.feedback_notes set status = 'done' where status = 'fixed';

alter table public.feedback_notes
  add constraint a_feedback_status_we_know
  check (status in (
    'open', 'planned', 'doing', 'done',
    'handled_another_way', 'wont_do', 'cant_reproduce'
  ));

alter table public.feedback_notes
  alter column status set default 'open';

-- 4. The line "Handled another way" owes -----------------------------------------

alter table public.feedback_notes
  add column if not exists handled_note text;

-- BOTH DIRECTIONS, DELIBERATELY. "Handled another way" with no line is the one
-- status the standard says must say HOW; and a line left behind after the status
-- moved somewhere else is a sentence that now describes nothing.
--
-- The second half is the one that bites. Any code that moves a status has to
-- clear this column in the same statement, and a caller that forgets gets a
-- 23514 naming a constraint rather than a row. In NEDC OS two different code
-- paths moved a status, one cleared it and one did not, and pressing "Good" on a
-- note that had been handled another way was refused by the database. The fix is
-- one shared patch builder, not two statements that look similar — see
-- app/feedback-thread-write.ts, `notePatchForStatus`.
alter table public.feedback_notes
  drop constraint if exists a_handled_note_belongs_to_handled_another_way;
alter table public.feedback_notes
  add constraint a_handled_note_belongs_to_handled_another_way
  check (
    (status = 'handled_another_way' and handled_note is not null and length(trim(handled_note)) > 0)
    or (status <> 'handled_another_way' and handled_note is null)
  );

-- Only a bug can be "Can't reproduce". The standard says so in as many words, so
-- it is a constraint and not only a dropdown that happens to omit it.
alter table public.feedback_notes
  drop constraint if exists a_cant_reproduce_is_bugs_only;
alter table public.feedback_notes
  add constraint a_cant_reproduce_is_bugs_only
  check (status <> 'cant_reproduce' or kind = 'bug');

comment on column public.feedback_notes.handled_note is
  'The one line "Handled another way" owes: how it was handled. Null for every other status, and required for that one — both enforced.';

-- 5. A shipped fix, offered for review -------------------------------------------

create table if not exists public.feedback_fix_proofs (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.feedback_notes(id) on delete cascade,
  organization_id uuid,

  -- Plain words. What was wrong, and what changed.
  explanation text not null,
  -- Paths in the private bucket, never URLs: a stored URL outlives its signature
  -- and starts answering 400 a week later.
  image_paths text[] not null default '{}',
  live_url text,
  -- The release it shipped in: a commit, a deployment id, or both.
  release text,

  submitted_at timestamptz not null default now(),
  submitted_by uuid references public.members(id) on delete set null,

  -- Exactly one of these is set once the room has spoken: Good, or Needs a
  -- tweak. BOTH NULL MEANS IT IS STILL WAITING, and that is the whole reason
  -- there is no eighth status word. "Ready for review" is derived from this
  -- pair, so Good genuinely moves the note to Done and Needs a tweak genuinely
  -- puts it back to Doing.
  accepted_at timestamptz,
  accepted_by uuid references public.members(id) on delete set null,
  rejected_at timestamptz,
  rejected_by uuid references public.members(id) on delete set null,

  constraint a_proof_is_not_both_good_and_tweaked
    check (accepted_at is null or rejected_at is null),
  constraint a_proof_explanation_is_not_blank
    check (length(trim(explanation)) > 0)
);

create index if not exists feedback_fix_proofs_note_idx
  on public.feedback_fix_proofs (note_id, submitted_at desc);
-- The call list's own query: everything still waiting on a verdict.
create index if not exists feedback_fix_proofs_waiting_idx
  on public.feedback_fix_proofs (note_id)
  where accepted_at is null and rejected_at is null;

comment on table public.feedback_fix_proofs is
  'A shipped fix offered for review: plain words, pictures, a live link and the release. Unjudged = waiting for Good or Needs a tweak on the call list.';

-- 6. The back-and-forth ----------------------------------------------------------

create table if not exists public.feedback_replies (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.feedback_notes(id) on delete cascade,
  organization_id uuid,

  author_id uuid references public.members(id) on delete set null,
  body text not null,

  -- 'person' is somebody typing. 'status_change' is the line the system posts
  -- when a status moves, which the standard asks for in as many words. They are
  -- told apart because a status line is the record of what happened rather than
  -- something somebody said: nobody may delete one, and the "N replies" count on
  -- a card must not include them, or every status change looks like an answer.
  kind text not null default 'person',

  created_at timestamptz not null default now(),

  constraint a_reply_kind_we_know check (kind in ('person', 'status_change')),
  constraint a_reply_body_is_not_blank check (length(trim(body)) > 0)
);

create index if not exists feedback_replies_note_idx
  on public.feedback_replies (note_id, created_at);

comment on table public.feedback_replies is
  'The back-and-forth on a feedback note. Interim shape: standards/in-app-messaging.md puts this in `messages` once that is built, and these rows are narrow so they can be backfilled there.';

-- 7. The same five-a-minute brake, on replies ------------------------------------
--
-- Same reasoning as v1's: a trigger rather than a line in the policy, security
-- definer so the count can see rows regardless of who is asking, and it only
-- ever counts.

create or replace function public.feedback_reply_rate_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_recent integer;
begin
  select count(*) into v_recent
    from public.feedback_replies
   where author_id = new.author_id
     and kind = 'person'
     and created_at > now() - interval '1 minute';

  if v_recent >= 5 then
    raise exception 'That is a lot of replies in one minute. Give it a moment and send the next one.';
  end if;
  return new;
end
$$;

revoke all on function public.feedback_reply_rate_limit() from public, anon;

drop trigger if exists feedback_replies_rate_limit on public.feedback_replies;
create trigger feedback_replies_rate_limit
  before insert on public.feedback_replies
  for each row execute function public.feedback_reply_rate_limit();

-- It counts only what a person typed. The lines the system writes when a status
-- moves are not rate limited, because moving three notes in a minute is ordinary
-- triage and being refused for it would be absurd.
comment on function public.feedback_reply_rate_limit() is
  'Five typed replies a minute per person. Status lines the system writes are not counted.';

-- 8. Who may read and write the two new tables -----------------------------------
--
-- The same sentence the notes have carried since v1, applied to two more tables:
-- whoever runs the place reads everything, and the person who raised a note reads
-- their own. Expressed as an `exists` against feedback_notes so the visibility
-- rule lives in ONE place and a thread can never show on a note that does not.

alter table public.feedback_fix_proofs enable row level security;
alter table public.feedback_replies enable row level security;

drop policy if exists feedback_fix_proofs_read on public.feedback_fix_proofs;
create policy feedback_fix_proofs_read on public.feedback_fix_proofs
  for select to authenticated
  using (
    public.feedback_is_owner()
    or exists (
      select 1 from public.feedback_notes n
       where n.id = feedback_fix_proofs.note_id
         and n.person_id = (select public.feedback_current_person())
    )
  );

-- Only whoever runs the place ships a fix or records a verdict.
drop policy if exists feedback_fix_proofs_write on public.feedback_fix_proofs;
create policy feedback_fix_proofs_write on public.feedback_fix_proofs
  for all to authenticated
  using (public.feedback_is_owner())
  with check (public.feedback_is_owner());

drop policy if exists feedback_replies_read on public.feedback_replies;
create policy feedback_replies_read on public.feedback_replies
  for select to authenticated
  using (
    public.feedback_is_owner()
    or exists (
      select 1 from public.feedback_notes n
       where n.id = feedback_replies.note_id
         and n.person_id = (select public.feedback_current_person())
    )
  );

-- BOTH SIDES may add to it: that is the whole point of a loop rather than a dead
-- end. A note that goes in and never gets an answer is what stops people sending
-- notes.
drop policy if exists feedback_replies_add on public.feedback_replies;
create policy feedback_replies_add on public.feedback_replies
  for insert to authenticated
  with check (
    author_id = (select public.feedback_current_person())
    and (
      public.feedback_is_owner()
      or exists (
        select 1 from public.feedback_notes n
         where n.id = feedback_replies.note_id
           and n.person_id = (select public.feedback_current_person())
      )
    )
  );

-- A reply can be taken back off, for the same reason a note can: free text is
-- where a client's phone number or email lands by accident, and a table nobody
-- can correct is the wrong answer to that. Whoever runs the place, or the person
-- who wrote it — and NEVER the lines the system writes when a status moves.
drop policy if exists feedback_replies_remove on public.feedback_replies;
create policy feedback_replies_remove on public.feedback_replies
  for delete to authenticated
  using (
    kind = 'person'
    and (public.feedback_is_owner() or author_id = (select public.feedback_current_person()))
  );

-- 9. Moving one along, widened ---------------------------------------------------
--
-- v1's set_feedback_status knew four words and did not know about handled_note.
-- Both are fixed here, in the same function, so an app that calls it from SQL
-- gets the same rules the screens get.

create or replace function public.set_feedback_status(
  p_note_id uuid,
  p_status text,
  p_handled_note text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
  v_kind text;
  v_status text := p_status;
begin
  -- v1'S WORDS ARE TRANSLATED, NOT REFUSED, AND THAT IS A SAFETY NET WITH A
  -- REASON. The kit's own owners' screen is a byte-identical file that an app
  -- may not have re-copied yet, and it sends `new` and `fixed`. The moment this
  -- migration lands, those two words stop being legal in the table — so a
  -- screen nothing in this migration mentions would start answering 23514 on
  -- every status button. Translating here keeps that screen working through the
  -- gap between applying the SQL and copying v2's components.
  if v_status = 'new'   then v_status := 'open'; end if;
  if v_status = 'fixed' then v_status := 'done'; end if;

  if v_status not in ('open','planned','doing','done','handled_another_way','wont_do','cant_reproduce') then
    raise exception 'That is not a status this system has';
  end if;

  if v_status = 'handled_another_way' and (p_handled_note is null or length(trim(p_handled_note)) = 0) then
    raise exception 'Handled another way needs one line saying how';
  end if;

  select kind into v_kind from public.feedback_notes where id = p_note_id;
  if v_status = 'cant_reproduce' and v_kind is distinct from 'bug' then
    raise exception 'Only a bug can be Can''t reproduce';
  end if;

  -- security invoker on purpose: the update policy is what decides, so an
  -- ordinary person's session is refused here by row-level security rather than
  -- by a check written twice.
  --
  -- handled_note is set on EVERY path, never only on the one that needs it —
  -- the CHECK refuses a row that keeps a line after the status moved away.
  update public.feedback_notes
     set status = v_status,
         handled_note = case when v_status = 'handled_another_way' then p_handled_note else null end,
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

revoke all on function public.set_feedback_status(uuid, text, text) from public, anon;
grant execute on function public.set_feedback_status(uuid, text, text) to authenticated;

comment on function public.set_feedback_status(uuid, text, text) is
  'Moves one feedback note to any of the seven status words, stamping when and by whom, and keeping handled_note in step with the status. security invoker, so the update policy decides who may.';

-- v1's two-argument version is dropped rather than left beside this one: leaving
-- it would mean two functions named the same thing with different rules, and the
-- older one still knows only four words and would leave handled_note stranded.
drop function if exists public.set_feedback_status(uuid, text);

-- 7b — THE BUBBLE ITSELF MUST KEEP WORKING ---------------------------------------
--
-- THE THIRD SCREEN THIS MIGRATION WOULD HAVE BROKEN WITHOUT MENTIONING IT, and
-- the worst of the three, because it is the feature's own front door and the people this is
-- all for use it every day.
--
-- `feedback-actions.ts` is a byte-identical kit file in every app, and it
-- inserts `status: 'new'` outright. The moment section 3 above narrows the
-- CHECK, every note sent from the bubble is REFUSED. Proved against
-- NEDC OS's live database in an aborted transaction before this was written:
--
--     bubble insert WITHOUT the shim: REFUSED: new row for relation
--       "feedback_notes" violates check constraint "a_feedback_status_we_know"
--     bubble insert WITH the shim:    ACCEPTED, and stored as open
--
-- So v1's two words are translated at the boundary, the same way
-- set_feedback_status translates them. ONLY those two: anything else falls
-- through to the CHECK and is refused as loudly as before, so this cannot hide
-- a typo or a word nobody has defined.
--
-- IT IS A SHIM AND IT HAS AN END. It exists so the database can move ahead of
-- the components. When this app takes kit v2's own feedback-actions.ts — which
-- sends `open` — the trigger has nothing left to translate and can go.

create or replace function public.feedback_status_v1_words()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'new'   then new.status := 'open'; end if;
  if new.status = 'fixed' then new.status := 'done'; end if;
  return new;
end
$$;

revoke all on function public.feedback_status_v1_words() from public, anon;

drop trigger if exists feedback_notes_v1_words on public.feedback_notes;
create trigger feedback_notes_v1_words
  before insert or update of status on public.feedback_notes
  for each row execute function public.feedback_status_v1_words();

comment on function public.feedback_status_v1_words() is
  'Translates kit v1''s `new` and `fixed` to `open` and `done` on the way in, so the byte-identical v1 bubble and any other unchanged caller keep working after the status words were narrowed. A shim with an end: it has nothing to do once the app runs kit v2''s components.';

-- 10. The words a person reads ---------------------------------------------------
--
-- WITHOUT THIS, THIS MIGRATION BREAKS A SCREEN IT NEVER TOUCHES, and that is not
-- hypothetical — it is the defect this port exists to stop anybody hitting again.
--
-- The kit's own "My feedback" screen renders `status_word` straight out of this
-- view, and the view's CASE knows only v1's four words and ends `else f.status`.
-- So the moment section 3 above rewrites the statuses, that screen starts
-- printing RAW DATABASE TOKENS at people: `open`, `doing`, and worst of all
-- `handled_another_way`. No test catches it and no screenshot can, because it
-- only appears after a migration has been applied.
--
-- Fixed HERE, in the view, and not in the component — every column keeps its
-- name, type and order, so feedback-mine-page.tsx stays byte-identical in every
-- app, which is the whole reason these files are copied rather than written.
--
-- `create or replace view` can change an expression and APPEND a column, but
-- not drop, rename or retype one (42P16). Nothing here does any of those.
--
-- THE TWO JOINS ARE GONE, and that is a second fix rather than tidying. v1's
-- view INNER JOINed the person table for the name, so a note whose person row
-- had been removed vanished from every screen — the note is still in the table,
-- and nobody can see it. Both names now come from feedback_person_name(), which
-- answers null for somebody who is no longer there and leaves the note where it
-- is. It is also what lets ONE kit serve an app whose people live somewhere the
-- signed-in role cannot read: that app keeps its own version of the function
-- (see section 1) and this view is unchanged.

create or replace view public.v_feedback_notes
with (security_invoker = on) as
select
  f.id as note_id,
  f.organization_id,
  f.person_id,
  public.feedback_person_name(f.person_id)::text as person_name,
  f.kind,
  case f.kind
    when 'bug' then 'Bug'
    when 'idea' then 'Idea'
    when 'question' then 'Question'
    else f.kind
  end as kind_word,
  f.body,
  f.status,
  case f.status
    when 'open' then 'Open'
    when 'planned' then 'Planned'
    when 'doing' then 'Doing'
    when 'done' then 'Done'
    when 'handled_another_way' then 'Handled another way'
    when 'wont_do' then 'Won''t do'
    when 'cant_reproduce' then 'Can''t reproduce'
    -- v1's two originals, kept so a row read mid-deploy still reads as words.
    -- After section 3 no row holds either.
    when 'new' then 'Open'
    when 'fixed' then 'Done'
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
  public.feedback_person_name(f.status_changed_by)::text as status_changed_by_name,
  f.person_id = (select public.feedback_current_person()) as is_mine,
  -- AT THE END, AND IT HAS TO BE. `create or replace view` may APPEND columns
  -- but may not reorder, rename or drop one (42P16), so a new column goes last
  -- or the replace is refused outright. Everything above keeps v1's order and
  -- types exactly, which is what lets the screens stay byte-identical.
  f.handled_note
from public.feedback_notes f;

comment on view public.v_feedback_notes is
  'Feedback notes with the words a person reads rather than the words stored: Bug, Idea and Question, and the standard''s seven statuses. security_invoker, so it shows exactly what the policies allow — your own, or everybody''s if you run the place.';

-- 11. The two new tables, with names on them -------------------------------------
--
-- security_invoker, like v1's view, so the policies above are what decide. The
-- name comes from feedback_person_name() rather than a join, because the author
-- of a reply is not the author of the note and may be anybody.

create or replace view public.v_feedback_replies
with (security_invoker = on) as
select
  r.id as reply_id,
  r.note_id,
  r.organization_id,
  r.author_id,
  public.feedback_person_name(r.author_id) as author_name,
  r.body,
  r.kind,
  r.kind = 'status_change' as is_system_line,
  r.created_at,
  r.author_id = (select public.feedback_current_person()) as is_mine
from public.feedback_replies r;

grant select on public.v_feedback_replies to authenticated;

comment on view public.v_feedback_replies is
  'A note''s thread with the author''s name on each line. is_system_line tells the record of a status change from something somebody said — the two must never be counted together.';

create or replace view public.v_feedback_fix_proofs
with (security_invoker = on) as
select
  x.id as proof_id,
  x.note_id,
  x.organization_id,
  x.explanation,
  x.image_paths,
  x.live_url,
  x.release,
  x.submitted_at,
  x.submitted_by,
  public.feedback_person_name(x.submitted_by) as submitted_by_name,
  x.accepted_at,
  public.feedback_person_name(x.accepted_by) as accepted_by_name,
  x.rejected_at,
  public.feedback_person_name(x.rejected_by) as rejected_by_name,
  -- THE WHOLE OF "ready for review", and the reason there is no eighth status
  -- word. Derived, never stored.
  (x.accepted_at is null and x.rejected_at is null) as waiting_on_a_verdict
from public.feedback_fix_proofs x;

grant select on public.v_feedback_fix_proofs to authenticated;

comment on view public.v_feedback_fix_proofs is
  'Fix proofs with the names on them. waiting_on_a_verdict is what the call list reads as "Fixed — ready for review": it is derived from the two verdict dates, so Good moves the note to Done and Needs a tweak puts it back to Doing, and no eighth status word has to exist.';

-- 12. The fence ------------------------------------------------------------------
--
-- Everything above, asserted. Same reasoning as v1's fence: a migration that
-- half-applied is worse than one that refused, and the parts most worth
-- asserting are the ones whose failure is silent — a view that still carries
-- v1's four words would show `handled_another_way` to a person and nothing else
-- here would notice.

do $$
declare
  v_missing text;
  v_word text;
begin
  -- The two tables, their RLS, and their policies.
  if to_regclass('public.feedback_fix_proofs') is null then
    raise exception 'feedback kit v2: feedback_fix_proofs was not created';
  end if;
  if to_regclass('public.feedback_replies') is null then
    raise exception 'feedback kit v2: feedback_replies was not created';
  end if;

  select string_agg(c.relname, ', ') into v_missing
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname in ('feedback_fix_proofs', 'feedback_replies')
     and c.relrowsecurity = false;
  if v_missing is not null then
    raise exception 'feedback kit v2: row-level security is OFF on %', v_missing;
  end if;

  if (select count(*) from pg_policies
       where schemaname = 'public' and tablename = 'feedback_replies') <> 3 then
    raise exception 'feedback kit v2: feedback_replies should have 3 policies (read, add, remove)';
  end if;
  if (select count(*) from pg_policies
       where schemaname = 'public' and tablename = 'feedback_fix_proofs') <> 2 then
    raise exception 'feedback kit v2: feedback_fix_proofs should have 2 policies (read, write)';
  end if;

  -- The column and its two-direction CHECK.
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'feedback_notes'
                    and column_name = 'handled_note') then
    raise exception 'feedback kit v2: feedback_notes.handled_note was not added';
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.feedback_notes'::regclass
                    and conname = 'a_handled_note_belongs_to_handled_another_way') then
    raise exception 'feedback kit v2: the handled_note CHECK is missing';
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.feedback_notes'::regclass
                    and conname = 'a_cant_reproduce_is_bugs_only') then
    raise exception 'feedback kit v2: the Can''t reproduce CHECK is missing';
  end if;

  -- No row may be left on a word the new CHECK does not know. If section 3's
  -- rewrite missed one, this is where it is caught rather than on the next read.
  if exists (select 1 from public.feedback_notes where status in ('new', 'fixed')) then
    raise exception 'feedback kit v2: some notes are still on v1 status words';
  end if;

  -- THE ONE THAT MATTERS MOST: the view says words, not tokens. Asserted against
  -- a real row where there is one, because that is the thing a person sees.
  if exists (select 1 from public.feedback_notes) then
    select status_word into v_word from public.v_feedback_notes limit 1;
    if v_word is null or v_word = lower(v_word) then
      raise exception
        'feedback kit v2: v_feedback_notes is still giving raw status tokens (%), so the "My feedback" screen would show them to a person', v_word;
    end if;
  end if;

  if to_regclass('public.v_feedback_replies') is null
     or to_regclass('public.v_feedback_fix_proofs') is null then
    raise exception 'feedback kit v2: the two new views were not created';
  end if;
end $$;

commit;
