-- ============================================================================
-- GENERATED FILE — do not edit by hand.
--
--   schema : public
--   from   : supabase/migrations/0024_feedback_from_inside_the_app.sql
--
-- HOW TO REGENERATE, if the kit changes. The un-split source is NOT kept in
-- this repo: a third file saying `public.` everywhere, sitting in the
-- migrations folder next to these two, is a file somebody eventually applies.
-- It is reproducible instead:
--
--   bash /home/claude-hal/fig-standards/kit/feedback/install.sh --no-pictures
--     (answers come from ./feedback-kit.json, which IS committed)
--   mv supabase/migrations/<n>_<name>.sql supabase/migrations/0024_feedback_from_inside_the_app.sql
--   node scripts/split-kit-migration.mjs supabase/migrations/0024_feedback_from_inside_the_app.sql
--   rm supabase/migrations/0024_feedback_from_inside_the_app.sql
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

-- The shared feedback kit, v1. Generated from
-- fig-standards/kit/feedback/sql/feedback_notes.sql.tmpl by install.sh.
--
-- Copied from the Client Delivery Tracker's migration 0130
-- (0130_feedback_from_inside_the_app.sql), which is the only feedback
-- implementation in any Fig River repo where a note is read back by the person
-- who sent it.
--
-- WHAT THIS IS FOR. Anybody signed in can say something is broken or ask for
-- something, from wherever they are, without leaving the screen they are on.
-- The note carries where they were so nobody has to describe it.
--
-- THE ONE THING THIS CANNOT DO is stop somebody typing a client's email into a
-- free-text box. The screen asks them not to. That is the whole of the defence
-- and it is worth being honest that it is: what the system CAN do is make sure
-- a note is never read by anybody who should not read it, and that an owner can
-- take one out again. Both are below.
--
-- Filled in for this app by install.sh:
--   person        (select m.id from public.members m where lower(m.email) = lower(auth.jwt() ->> 'email') limit 1)
--   organisation  null::uuid
--   owner         exists (select 1 from public.members m where lower(m.email) = lower(auth.jwt() ->> 'email') and m.role = 'admin')
--   person table  public.members(id) (name column: name)

-- 0. The three things this app answers for itself ------------------------------
--
-- Every policy below reads these three and nothing else. That is the whole
-- reason one kit can sit in nine apps that each decide "who am I" differently:
-- the table, the policies, the view and the screens are identical everywhere,
-- and only these three functions change.
--
-- They are stable and run as the caller, so row-level security sees the person
-- who actually pressed the button. search_path is empty, so every name they use
-- has to be schema-qualified and nothing can be shadowed out from under them.

create or replace function public.feedback_current_person()
returns uuid language sql stable security invoker set search_path = '' as $$
  select ((select m.id from public.members m where lower(m.email) = lower(auth.jwt() ->> 'email') limit 1))::uuid
$$;

create or replace function public.feedback_current_org()
returns uuid language sql stable security invoker set search_path = '' as $$
  select (null::uuid)::uuid
$$;

create or replace function public.feedback_is_owner()
returns boolean language sql stable security invoker set search_path = '' as $$
  select coalesce((exists (select 1 from public.members m where lower(m.email) = lower(auth.jwt() ->> 'email') and m.role = 'admin')), false)
$$;

comment on function public.feedback_current_person() is
  'Who is signed in, in this app''s own words. One of the three answers the feedback kit needs; everything else about the kit is the same in every app.';
comment on function public.feedback_current_org() is
  'Which organisation the signed-in person belongs to, or NULL in an app that has only one. A NULL here switches the organisation test off everywhere, which is how the same table works in a single-tenant app.';
comment on function public.feedback_is_owner() is
  'Whether this person reads everybody''s notes rather than only their own.';

-- 1. The notes -----------------------------------------------------------------

create table if not exists public.feedback_notes (
  id uuid primary key default gen_random_uuid(),

  -- NULLABLE, unlike the Tracker's, so an app with one tenant uses the same
  -- table as an app with many. The policies below skip the organisation test
  -- when feedback_current_org() answers NULL.
  organization_id uuid,
  person_id uuid not null references public.members(id) on delete restrict,

  kind text not null,
  body text not null,
  status text not null default 'new',

  -- Where they were. Collected by the screen so nobody has to describe it.
  path text,
  screen_name text,

  -- THEIR LEVEL AT THE TIME, copied rather than joined. If somebody is made a
  -- manager next year, a note they sent at team level must still read as a
  -- team member's — otherwise the record of who was complaining about what
  -- quietly rewrites itself.
  access_level text,
  theme text,
  user_agent text,

  -- Where the picture is in the private bucket. Null when there is none.
  image_path text,

  created_at timestamptz not null default now(),
  status_changed_at timestamptz,
  status_changed_by uuid references public.members(id) on delete set null,

  -- The words are checked, not free text. A fifth status later is a migration,
  -- and that is the right price for a word that appears on a screen. The next
  -- person to add a word needs to know this constraint is here.
  constraint a_feedback_kind_we_know check (kind in ('bug', 'idea')),
  constraint a_feedback_status_we_know
    check (status in ('new', 'planned', 'fixed', 'wont_do')),
  constraint a_theme_we_know check (theme is null or theme in ('light', 'dark'))
);

comment on table public.feedback_notes is
  'Something somebody said from inside the app: a bug or an idea, with where they were, who they are and what they were looking at. Anybody signed in may send one. Everybody reads only their own; an owner reads all.';
comment on column public.feedback_notes.organization_id is
  'The sender''s organisation, or NULL in an app that has only one.';
comment on column public.feedback_notes.access_level is
  'The sender''s access level AT THE TIME, copied rather than joined, so a note sent at one level still reads that way after they are promoted.';
comment on column public.feedback_notes.image_path is
  'The picture in the private feedback-images bucket. Only an owner can read it, and only through a signed URL that expires.';
comment on column public.feedback_notes.body is
  'What the person typed. The screen asks them not to put a client''s phone number or email in here and cannot enforce it, which is why who may READ this is the part the database does enforce.';

create index if not exists feedback_notes_org_created_idx
  on public.feedback_notes (organization_id, created_at desc);
create index if not exists feedback_notes_person_idx
  on public.feedback_notes (person_id, created_at desc);

-- 2. Who may do what -----------------------------------------------------------

alter table public.feedback_notes enable row level security;
alter table public.feedback_notes force row level security;

-- Anybody signed in may send one, about themselves and nobody else. The
-- person_id test is what stops a note being filed under somebody else's name.
drop policy if exists feedback_notes_insert on public.feedback_notes;
create policy feedback_notes_insert on public.feedback_notes
  for insert to authenticated
  with check (
    (
      (select public.feedback_current_org()) is null
      or feedback_notes.organization_id = (select public.feedback_current_org())
    )
    and feedback_notes.person_id = (select public.feedback_current_person())
    and feedback_notes.status = 'new'
  );

-- Your own, always. Everybody's, if you run the place.
drop policy if exists feedback_notes_select on public.feedback_notes;
create policy feedback_notes_select on public.feedback_notes
  for select to authenticated
  using (
    (
      (select public.feedback_current_org()) is null
      or feedback_notes.organization_id = (select public.feedback_current_org())
    )
    and (
      feedback_notes.person_id = (select public.feedback_current_person())
      or (select public.feedback_is_owner())
    )
  );

-- Only an owner moves a note along. The sender reads their note's status and
-- does not set it: "I have decided my own bug is Fixed" is not a thing anybody
-- should be able to say.
drop policy if exists feedback_notes_update on public.feedback_notes;
create policy feedback_notes_update on public.feedback_notes
  for update to authenticated
  using (
    (
      (select public.feedback_current_org()) is null
      or feedback_notes.organization_id = (select public.feedback_current_org())
    )
    and (select public.feedback_is_owner())
  )
  with check (
    (
      (select public.feedback_current_org()) is null
      or feedback_notes.organization_id = (select public.feedback_current_org())
    )
    and (select public.feedback_is_owner())
  );

-- Deleting is an owner's. It is the only certain way to get a client's details
-- back out of the system if somebody puts them in.
drop policy if exists feedback_notes_delete on public.feedback_notes;
create policy feedback_notes_delete on public.feedback_notes
  for delete to authenticated
  using (
    (
      (select public.feedback_current_org()) is null
      or feedback_notes.organization_id = (select public.feedback_current_org())
    )
    and (select public.feedback_is_owner())
  );

-- 3. The one thing v1 adds to the Tracker's version: a rate limit ---------------
--
-- A trigger rather than a line in the insert policy, for two reasons: a policy
-- that reads its own table inside its own WITH CHECK is hard to reason about,
-- and the count has to see rows regardless of who is asking. security definer
-- so it can, and it only ever counts — it returns no row and reveals nothing.
--
-- Five in a minute. Somebody with a lot to say can still say it; somebody
-- holding the button down cannot fill the table.

create or replace function public.feedback_rate_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_recent integer;
begin
  select count(*) into v_recent
    from public.feedback_notes
   where person_id = new.person_id
     and created_at > now() - interval '1 minute';

  if v_recent >= 5 then
    raise exception 'That is a lot of notes in one minute. Give it a moment and send the next one.';
  end if;
  return new;
end
$$;

revoke all on function public.feedback_rate_limit() from public, anon;

drop trigger if exists feedback_notes_rate_limit on public.feedback_notes;
create trigger feedback_notes_rate_limit
  before insert on public.feedback_notes
  for each row execute function public.feedback_rate_limit();

comment on function public.feedback_rate_limit() is
  'Five notes a minute per person. The one thing the kit adds to the Tracker''s version, and it is in the database rather than the screen so posting the form by hand gets the same answer as pressing the button.';

-- 4. What the screens read -----------------------------------------------------
--
-- security_invoker, so the view hands back exactly what the policies above
-- allow and the screens do not get a second chance to decide.

create or replace view public.v_feedback_notes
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

comment on view public.v_feedback_notes is
  'Feedback notes with the words a person reads rather than the words stored: Bug and Idea, New, Planned, Fixed and Won''t do. security_invoker, so it shows exactly what the policies allow — your own, or everybody''s if you run the place.';

-- 5. Moving one along ------------------------------------------------------------
--
-- A function rather than an update from the screen, so the two columns that go
-- with a status change — when, and by whom — cannot be forgotten by a caller.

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

  -- security invoker on purpose: the update policy above is what decides, so an
  -- ordinary person's session is refused here by row-level security rather than
  -- by a check written twice.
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

comment on function public.set_feedback_status(uuid, text) is
  'Moves one feedback note to New, Planned, Fixed or Won''t do, stamping when and by whom. security invoker, so the update policy decides who may: an owner, never the sender.';

-- 6. The audit trail, if this app has one ----------------------------------------
-- This app has no audit trigger, so the notes are not audited. Nothing to do.

-- 7. The pictures ----------------------------------------------------------------
-- Installed with --no-pictures: no bucket, and the panel hides the file box.

-- 8. The fence ---------------------------------------------------------------
--
-- Everything above, asserted. A migration that half-applied is worse than one
-- that refused, and the parts most worth asserting are the ones whose failure
-- is silent: a read policy that forgot the level hands every vendor every
-- screenshot and nothing else here would notice.

do $$
declare
  v_missing text;
  v_count integer;
begin
  for v_missing in
    select x.col
      from (values
        ('organization_id'), ('person_id'), ('kind'), ('body'), ('status'), ('path'),
        ('screen_name'), ('access_level'), ('theme'), ('user_agent'), ('image_path'),
        ('created_at'), ('status_changed_at'), ('status_changed_by')
      ) as x(col)
     where not exists (
       select 1 from information_schema.columns c
        where c.table_schema = 'public' and c.table_name = 'feedback_notes'
          and c.column_name = x.col
     )
  loop
    raise exception 'feedback_notes is missing %', v_missing;
  end loop;

  -- Row-level security, and all four policies.
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = 'feedback_notes' and c.relrowsecurity
  ) then
    raise exception 'row-level security is off on feedback_notes';
  end if;

  select count(*) into v_count from pg_policies
   where schemaname = 'public' and tablename = 'feedback_notes';
  if v_count <> 4 then
    raise exception 'feedback_notes has % policies, expected 4', v_count;
  end if;

  -- The three answers this app gives. Called rather than inspected: an adapter
  -- that names a function this app does not have fails HERE, in the migration,
  -- rather than the first time somebody presses the button.
  --
  -- Only "that does not exist" is a failure. The migration runs with no signed-in
  -- person, so an app whose own helper objects to that is answering correctly.
  begin
    perform public.feedback_current_person();
    perform public.feedback_current_org();
    perform public.feedback_is_owner();
  exception
    when undefined_function or undefined_table or undefined_column or undefined_object then
      raise exception 'the feedback adapter names something this app does not have: %', sqlerrm;
    when others then
      null;
  end;

  -- The rate limit is on.
  if not exists (
    select 1 from pg_trigger
     where tgname = 'feedback_notes_rate_limit' and not tgisinternal
  ) then
    raise exception 'the feedback rate limit trigger is missing';
  end if;

  -- And the status words the screen shows really come from the view.
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'v_feedback_notes'
       and column_name = 'status_word'
  ) then
    raise exception 'v_feedback_notes does not carry the words a person reads';
  end if;

end
$$;
