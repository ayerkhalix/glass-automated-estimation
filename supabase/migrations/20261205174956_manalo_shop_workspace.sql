create table public.manalo_shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 160),
  created_at timestamptz not null default now()
);

create table public.manalo_members (
  shop_id uuid not null references public.manalo_shops(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'estimator', 'viewer')),
  primary key (shop_id, user_id)
);
create index manalo_members_user_shop on public.manalo_members(user_id, shop_id);

create table public.manalo_workspaces (
  shop_id uuid primary key references public.manalo_shops(id) on delete cascade,
  revision integer not null default 0 check (revision >= 0),
  document jsonb,
  updated_at timestamptz not null default now(),
  constraint manalo_document_version check (
    document is null or (
      jsonb_typeof(document) = 'object'
      and document @> '{"version": 1}'
      and jsonb_typeof(document->'projects') = 'array'
      and jsonb_typeof(document->'customers') = 'array'
      and jsonb_typeof(document->'materials') = 'array'
      and jsonb_typeof(document->'rules') = 'array'
      and jsonb_typeof(document->'settings') = 'object'
    ) is true
  )
);

alter table public.manalo_shops enable row level security;
alter table public.manalo_members enable row level security;
alter table public.manalo_workspaces enable row level security;

revoke all on public.manalo_shops, public.manalo_members, public.manalo_workspaces from anon, authenticated, public;
grant select on public.manalo_shops, public.manalo_members, public.manalo_workspaces to authenticated;
grant select on public.manalo_members to service_role;
grant select, update on public.manalo_workspaces to service_role;

create policy member_own_record on public.manalo_members for select to authenticated
using (user_id = (select auth.uid()));

create policy member_read_shop on public.manalo_shops for select to authenticated
using (exists (
  select 1 from public.manalo_members as m
  where m.shop_id = manalo_shops.id and m.user_id = (select auth.uid())
));

create policy member_read_workspace on public.manalo_workspaces for select to authenticated
using (exists (
  select 1 from public.manalo_members as m
  where m.shop_id = manalo_workspaces.shop_id and m.user_id = (select auth.uid())
));

-- The application server validates the payload and calls this write with the verified user ID.
-- Lock the live membership to serialize permission changes with writes.
create function public.save_manalo_workspace(member_id uuid, target_shop uuid, expected_revision integer, payload jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  member_role text;
  previous jsonb;
  new_revision integer;
begin
  select m.role into member_role
  from public.manalo_members as m
  where m.shop_id = target_shop and m.user_id = member_id
  for share;
  if member_role is null or member_role = 'viewer' then
    raise insufficient_privilege using message = 'This account cannot save the shop workspace.';
  end if;

  select w.document into previous
  from public.manalo_workspaces as w
  where w.shop_id = target_shop and w.revision = expected_revision
  for update;
  if not found then return null; end if;

  if member_role <> 'owner' and (
    (previous is null and ((payload->'materials') <> '[]'::jsonb or (payload->'rules') <> '[]'::jsonb))
    or (previous is not null and (
      payload->'settings' is distinct from previous->'settings'
      or payload->'materials' is distinct from previous->'materials'
      or payload->'rules' is distinct from previous->'rules'
    ))
  ) then
    raise insufficient_privilege using message = 'Only owners can edit the shop settings, material catalog, and rule library.';
  end if;

  update public.manalo_workspaces as w
  set document = payload, revision = w.revision + 1, updated_at = now()
  where w.shop_id = target_shop
  returning w.revision into new_revision;
  return new_revision;
end;
$$;

-- Row locking also requires update privilege on the membership table.
grant update on public.manalo_members to service_role;
revoke all on function public.save_manalo_workspace(uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.save_manalo_workspace(uuid, uuid, integer, jsonb) to service_role;
