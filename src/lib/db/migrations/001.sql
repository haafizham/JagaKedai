-- 001: schema owned by the database migrator, never by the web role.
create table stores (
 id uuid primary key, state_rev integer not null default 0 check(state_rev>=0),
 epoch integer not null default 1, catalog_version int not null default 1,
 cash bigint not null check(cash>=0), reserve bigint not null check(reserve between 0 and cash),
 settings jsonb not null, created_at timestamptz not null default now()
);
create table rate_limits (bucket bigint, subject text, kind text, used integer not null check(used>=0),primary key(bucket,subject,kind));
create table provider_budgets (day date, provider text, requests integer not null default 0, tokens bigint not null default 0, primary key(day,provider), check(requests>=0 and tokens>=0));

create table sessions (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  token_digest text unique not null, nonce_digest text unique, epoch integer not null,
  expires_at timestamptz not null, revoked_at timestamptz,
  primary key(store_id,id)
);

create table cycles (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  active boolean not null default true, target jsonb not null, operating bigint not null check(operating>=0),
  budget bigint check(budget>=0), virtual_hour int not null default 0,
  primary key(store_id,id)
);

create table ingredients (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  sku text not null, name text not null, unit text not null check(unit in ('g','ml','pcs')),
  stock int not null check(stock>=0), safety int not null check(safety>=0), opening_value bigint not null check(opening_value>=0),
  allowance_bps int not null check(allowance_bps>=0), unique(store_id,sku),
  primary key(store_id,id)
);

create table menu_items (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  sku text not null, name text not null, bundle boolean not null, unique(store_id,sku),
  primary key(store_id,id)
);

create table recipe_items (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  menu_id uuid not null, ingredient_id uuid not null, qty int not null check(qty>0), unique(store_id,menu_id,ingredient_id),
  primary key(store_id,id),
  foreign key(store_id,menu_id) references menu_items(store_id,id),
  foreign key(store_id,ingredient_id) references ingredients(store_id,id)
);

create table channel_listings (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  menu_id uuid not null, platform text not null, price bigint not null check(price>0), commission_bps int not null,
  fixed_fee bigint not null, tax_bps int not null, promo_bps int not null, commission_base text not null,
  tax_mode text not null, active boolean not null, unique(store_id,menu_id,platform),
  primary key(store_id,id),
  foreign key(store_id,menu_id) references menu_items(store_id,id)
);

create table suppliers (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  code text not null, name text not null, position int not null, shipping bigint not null check(shipping>=0),
  minimum bigint not null check(minimum>=0), lead_hours int not null check(lead_hours>0), unique(store_id,code), unique(store_id,position),
  primary key(store_id,id)
);

create table catalog_items (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  supplier_id uuid not null, ingredient_id uuid not null, pack_size int not null check(pack_size>0),
  price bigint not null check(price>0), moq int not null check(moq>0), capacity int not null check(capacity>=0),
  unique(store_id,supplier_id,ingredient_id),
  primary key(store_id,id),
  foreign key(store_id,supplier_id) references suppliers(store_id,id),
  foreign key(store_id,ingredient_id) references ingredients(store_id,id)
);

create table catalog_versions (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  item_id uuid not null, version int not null, price bigint not null check(price>0), source text not null,
  unique(store_id,item_id,version),
  primary key(store_id,id),
  foreign key(store_id,item_id) references catalog_items(store_id,id)
);

create table price_documents (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  version int not null, digest text not null, snapshot jsonb not null, status text not null, unique(store_id,version),
  primary key(store_id,id)
);

create table source_events (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  document_id uuid, kind text not null, location text not null, payload jsonb not null, expires_at timestamptz,
  primary key(store_id,id),
  foreign key(store_id,document_id) references price_documents(store_id,id)
);

create table constraints (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  event_id uuid not null, status text not null, snapshot jsonb not null, expires_at timestamptz,
  primary key(store_id,id),
  foreign key(store_id,event_id) references source_events(store_id,id)
);

create table cycle_policies (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  cycle_id uuid not null, priority text not null, original_target jsonb not null, current_target jsonb not null,
  budget bigint not null check(budget>=0), preview_allowed boolean not null, prep_hours int not null check(prep_hours between 0 and 48),
  unique(store_id,cycle_id,rev), unique(store_id,cycle_id,id),
  primary key(store_id,id),
  foreign key(store_id,cycle_id) references cycles(store_id,id)
);

create table customer_commitments (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  policy_id uuid not null, ref text not null, menu_id uuid not null, qty int not null check(qty between 1 and 500),
  status text not null check(status in ('CONFIRMED','DEPOSIT','PREPAID')), deadline_hours int not null check(deadline_hours between 1 and 168),
  net_per_unit bigint not null check(net_per_unit>=0), unique(store_id,policy_id,ref),
  primary key(store_id,id),
  foreign key(store_id,policy_id) references cycle_policies(store_id,id),
  foreign key(store_id,menu_id) references menu_items(store_id,id)
);

create table menu_floors (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  policy_id uuid not null, menu_id uuid not null, qty int not null check(qty between 0 and 500), unique(store_id,policy_id,menu_id),
  primary key(store_id,id),
  foreign key(store_id,policy_id) references cycle_policies(store_id,id),
  foreign key(store_id,menu_id) references menu_items(store_id,id)
);

create table agent_runs (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  cycle_id uuid not null, mode text not null check(mode in ('AI','MANUAL')), goal text not null, status text not null,
  lease_epoch int not null default 0, lease_until timestamptz, cancel_at timestamptz, remaining int not null default 48,
  catalog_version int, unique(store_id,cycle_id,id),
  primary key(store_id,id),
  foreign key(store_id,cycle_id) references cycles(store_id,id)
);

create table agent_steps (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  run_id uuid not null, turn int not null, call_id text not null, snapshot jsonb not null, unique(store_id,run_id,turn,call_id),
  primary key(store_id,id),
  foreign key(store_id,run_id) references agent_runs(store_id,id)
);

create table run_events (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  run_id uuid not null, seq int not null, payload jsonb not null, unique(store_id,run_id,seq),
  primary key(store_id,id),
  foreign key(store_id,run_id) references agent_runs(store_id,id)
);

create table recovery_sets (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  run_id uuid not null, cycle_id uuid not null, policy_id uuid not null, state_rev int not null, policy_rev int not null,
  scope jsonb not null, scenario jsonb not null, elapsed int not null, complete boolean not null, status text not null,
  expires_at timestamptz not null,
  primary key(store_id,id),
  foreign key(store_id,cycle_id,run_id) references agent_runs(store_id,cycle_id,id),
  foreign key(store_id,cycle_id,policy_id) references cycle_policies(store_id,cycle_id,id)
);

create table recovery_options (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  set_id uuid not null, ref uuid not null default gen_random_uuid(), inputs jsonb not null, outputs jsonb not null,
  prior_limit bigint not null check(prior_limit>=0), proposed_limit bigint not null check(proposed_limit>=prior_limit),
  portions jsonb not null, commitments jsonb not null, risks jsonb not null, cost_evidence jsonb not null, unique(store_id,set_id,ref),
  primary key(store_id,id),
  foreign key(store_id,set_id) references recovery_sets(store_id,id)
);

create table plans (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  run_id uuid not null, kind text not null, parent_id uuid, engine_version text not null, basis_rev int not null,
  snapshot jsonb not null, digest text not null, deadline timestamptz not null,
  primary key(store_id,id),
  foreign key(store_id,run_id) references agent_runs(store_id,id),
  foreign key(store_id,parent_id) references plans(store_id,id)
);

create table plan_lines (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  plan_id uuid not null, item_id uuid not null, packs int not null check(packs>0), unique(store_id,plan_id,item_id),
  primary key(store_id,id),
  foreign key(store_id,plan_id) references plans(store_id,id),
  foreign key(store_id,item_id) references catalog_items(store_id,id)
);

create table checkpoints (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  run_id uuid not null, plan_id uuid not null, kind text not null, digest text not null, basis_rev int not null,
  status text not null, expires_at timestamptz not null, snapshot jsonb not null,
  primary key(store_id,id),
  foreign key(store_id,run_id) references agent_runs(store_id,id),
  foreign key(store_id,plan_id) references plans(store_id,id)
);

create table decisions (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  checkpoint_id uuid not null, session_id uuid not null, version int not null, action text not null,
  acknowledgements jsonb not null, unique(store_id,checkpoint_id),
  primary key(store_id,id),
  foreign key(store_id,checkpoint_id) references checkpoints(store_id,id),
  foreign key(store_id,session_id) references sessions(store_id,id)
);

create table purchase_orders (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  cycle_id uuid not null, supplier_id uuid not null, checkpoint_id uuid not null, number text not null,
  status text not null, amount bigint not null check(amount>=0), eta int not null, snapshot jsonb not null, unique(store_id,number),
  primary key(store_id,id),
  foreign key(store_id,cycle_id) references cycles(store_id,id),
  foreign key(store_id,supplier_id) references suppliers(store_id,id),
  foreign key(store_id,checkpoint_id) references checkpoints(store_id,id)
);

create table po_lines (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  po_id uuid not null, ingredient_id uuid not null, packs int not null check(packs>0), price bigint not null check(price>0),
  unique(store_id,po_id,ingredient_id), unique(store_id,po_id,id),
  primary key(store_id,id),
  foreign key(store_id,po_id) references purchase_orders(store_id,id),
  foreign key(store_id,ingredient_id) references ingredients(store_id,id)
);

create table supplier_replies (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  po_id uuid not null, po_rev int not null, payload jsonb not null, unique(store_id,po_id,po_rev),
  primary key(store_id,id),
  foreign key(store_id,po_id) references purchase_orders(store_id,id)
);

create table cash_entries (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  po_id uuid, amount bigint not null, kind text not null, unique(store_id,po_id),
  primary key(store_id,id),
  foreign key(store_id,po_id) references purchase_orders(store_id,id)
);

create table stock_entries (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  po_id uuid, line_id uuid, ingredient_id uuid not null, qty integer not null, kind text not null,
  unique(store_id,po_id,line_id), check((po_id is null)=(line_id is null)),
  primary key(store_id,id),
  foreign key(store_id,ingredient_id) references ingredients(store_id,id),
  foreign key(store_id,po_id,line_id) references po_lines(store_id,po_id,id)
);

create table reservations (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  po_id uuid not null, amount bigint not null check(amount>=0), capacity jsonb not null,
  closed_at timestamptz, unique(store_id,po_id),
  primary key(store_id,id),
  foreign key(store_id,po_id) references purchase_orders(store_id,id)
);

create table notification_jobs (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  po_id uuid not null, channel text not null, kind text not null check(kind in ('ORDER','CANCEL')),
  status text not null, lease_until timestamptz, unique(store_id,po_id,channel,kind),
  primary key(store_id,id),
  foreign key(store_id,po_id) references purchase_orders(store_id,id)
);

create table delivery_attempts (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  job_id uuid not null, attempt int not null, status text not null, evidence jsonb, unique(store_id,job_id,attempt),
  primary key(store_id,id),
  foreign key(store_id,job_id) references notification_jobs(store_id,id)
);

create table request_keys (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  command text not null, key_digest text not null, input_hash text not null, response jsonb,
  unique(store_id,command,key_digest),
  primary key(store_id,id)
);

create table audit_logs (
  store_id uuid not null references stores(id) on delete cascade,
  id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), rev integer not null default 1 check(rev>0),
  actor text not null check(actor in ('OWNER','SYSTEM','AGENT','SUPPLIER_SIM')), kind text not null,
  correlation_id uuid not null default gen_random_uuid(), state_rev int not null, reason text not null, details jsonb,
  primary key(store_id,id)
);

create unique index one_cycle on cycles(store_id) where active;
create unique index one_price_run on agent_runs(store_id,catalog_version) where goal='PRICE_CHANGE';
create unique index one_pending on checkpoints(store_id,run_id,kind) where status='PENDING';
create unique index one_active_order on purchase_orders(store_id,cycle_id,supplier_id)
  where status in ('APPROVED','SENT','CONFIRMED');
create index session_expiry on sessions(expires_at) where revoked_at is null;
create index audit_timeline on audit_logs(store_id,created_at desc,id);
create index jobs_status on notification_jobs(store_id,status,lease_until);
create index commitments_by_menu on customer_commitments(store_id,policy_id,menu_id);
create index catalog_by_sku on catalog_items(store_id,ingredient_id);
create index recipes_by_sku on recipe_items(store_id,ingredient_id);

-- Only the owner resolves a session before the transaction has a store context.
create function resolve_session(d text) returns uuid language sql stable security definer
 set search_path = pg_catalog,jk as $$
 select s.store_id from sessions s join stores t on s.store_id=t.id and t.epoch=s.epoch
 where s.token_digest=d and s.revoked_at is null and s.expires_at>now()
$$;
revoke all on function resolve_session(text) from public;

do $$
declare tab text; col text; role_name text := 'jk_runtime_' || split_part(current_database(),'_',2);
begin
 execute format('grant usage on schema jk to %I',role_name);
 execute format('grant execute on function jk.resolve_session(text) to %I',role_name);
 for tab in select tablename from pg_tables where schemaname='jk' and tablename <> 'migrations' loop
   if tab not in ('provider_budgets','rate_limits') then
     col := case when tab='stores' then 'id' else 'store_id' end;
     execute format('alter table jk.%I enable row level security',tab);
     execute format('create policy tenant on jk.%I using (%I=nullif(current_setting(''jk.store_id'',true),'''')::uuid)
       with check (%I=nullif(current_setting(''jk.store_id'',true),'''')::uuid)',tab,col,col);
   end if;
   execute format('grant select,insert on jk.%I to %I',tab,role_name);
   if tab not in ('audit_logs','cash_entries','stock_entries','decisions','catalog_versions','run_events') then
     execute format('grant update on jk.%I to %I',tab,role_name);
   end if;
 end loop;
end $$;
