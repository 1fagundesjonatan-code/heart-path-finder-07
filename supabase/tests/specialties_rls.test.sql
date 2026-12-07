-- Especialidades e agenda do profissional (migration 20261208000100).
-- Roda inteiro em uma transação e termina em ROLLBACK: não deixa dados.
-- Uso: supabase db query --db-url "$DATABASE_URL" -f supabase/tests/specialties_rls.test.sql

begin;

insert into auth.users (id, email, aud, role, raw_user_meta_data, email_confirmed_at)
values
  ('c0000000-0000-0000-0000-000000000001', 's-admin@test.invalid',  'authenticated', 'authenticated', '{"full_name":"S Admin"}',  now()),
  ('c0000000-0000-0000-0000-000000000002', 's-collab@test.invalid', 'authenticated', 'authenticated', '{"full_name":"S Collab"}', now()),
  ('c0000000-0000-0000-0000-000000000003', 's-client@test.invalid', 'authenticated', 'authenticated', '{"full_name":"S Client"}', now()),
  ('c0000000-0000-0000-0000-000000000011', 's-pro1@test.invalid',   'authenticated', 'authenticated', '{"full_name":"Pro Um"}',   now()),
  ('c0000000-0000-0000-0000-000000000012', 's-pro2@test.invalid',   'authenticated', 'authenticated', '{"full_name":"Pro Dois"}', now());

insert into public.user_roles (user_id, role) values
  ('c0000000-0000-0000-0000-000000000001', 'admin'),
  ('c0000000-0000-0000-0000-000000000002', 'collaborator')
on conflict (user_id, role) do nothing;

-- seed do catálogo
do $$
begin
  if (select count(*) from public.specialties where slug in
      ('anxiety','relationships','self-knowledge','career-purpose','grief','self-esteem','family-parenting')) <> 7 then
    raise exception 'FAIL seed de especialidades incompleto';
  end if;
  raise notice 'PASS seed de 7 especialidades';
end $$;

-- admin registra dois profissionais com especialidades
do $$
declare v_a uuid; v_g uuid; r public.professionals;
begin
  select id into v_a from public.specialties where slug = 'anxiety';
  select id into v_g from public.specialties where slug = 'grief';
  perform set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  perform public.admin_register_professional('c0000000-0000-0000-0000-000000000011', 'Pro Um', 'CRP', '111', 'SP', array[v_a, v_g, v_a]);
  perform public.admin_register_professional('c0000000-0000-0000-0000-000000000012', 'Pro Dois', 'CRP', '222', 'SP');
  if (select count(*) from public.professional_specialties where professional_id = 'c0000000-0000-0000-0000-000000000011') <> 2 then
    raise exception 'FAIL especialidades do profissional (duplicata deveria colapsar)';
  end if;
  begin
    perform public.admin_register_professional('c0000000-0000-0000-0000-000000000003', 'X', 'CRP', '333', 'SP', array[gen_random_uuid()]);
    raise exception 'FAIL aceitou especialidade inexistente';
  exception when sqlstate '22023' then
    raise notice 'PASS especialidade invalida rejeitada';
  end;
  select * into r from public.professionals where user_id = 'c0000000-0000-0000-0000-000000000012';
  if r.weekly_lead_capacity <> 0 then raise exception 'FAIL weekly_lead_capacity nao nasceu 0'; end if;
  reset role;
  raise notice 'PASS admin registra com especialidades; capacidade nasce 0';
end $$;

-- staff lê, só admin escreve no catálogo, slug imutável
do $$
declare n bigint; u text;
begin
  foreach u in array array['c0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000002'] loop
    perform set_config('request.jwt.claims', format('{"sub":"%s","role":"authenticated"}', u), true);
    set local role authenticated;
    select count(*) into n from public.specialties;
    if n < 7 then raise exception 'FAIL % nao le specialties', u; end if;
    reset role;
  end loop;
  raise notice 'PASS staff le specialties';

  perform set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
  set local role authenticated;
  insert into public.specialties (slug, label) values ('test-spec', 'Teste');
  update public.specialties set label = 'Teste 2' where slug = 'test-spec';
  begin
    update public.specialties set slug = 'other' where slug = 'test-spec';
    raise exception 'FAIL admin alterou slug';
  exception when insufficient_privilege then
    raise notice 'PASS slug imutavel';
  end;
  begin
    insert into public.specialties (slug, label) values ('Bad Slug', 'x');
    raise exception 'FAIL slug invalido aceito';
  exception when check_violation then
    raise notice 'PASS slug invalido rejeitado';
  end;
  reset role;

  perform set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  set local role authenticated;
  begin
    insert into public.specialties (slug, label) values ('collab-spec', 'x');
    raise exception 'FAIL collaborator inseriu specialty';
  exception when insufficient_privilege then
    raise notice 'PASS collaborator nao insere specialty';
  end;
  update public.specialties set label = 'hack' where slug = 'grief';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL collaborator alterou specialty'; end if;
  raise notice 'PASS collaborator nao altera specialty';
  reset role;
end $$;

-- partner vê só o próprio; client nada
do $$
declare n bigint;
begin
  insert into public.professional_availability (professional_id, weekday, start_time, end_time)
  values ('c0000000-0000-0000-0000-000000000011', 1, '09:00', '12:00'),
         ('c0000000-0000-0000-0000-000000000012', 2, '09:00', '12:00');

  perform set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000011","role":"authenticated"}', true);
  set local role authenticated;
  select count(*) into n from public.professional_specialties;
  if n <> 2 then raise exception 'FAIL partner viu % especialidades (esperado 2, so as proprias)', n; end if;
  select count(*) into n from public.professional_availability;
  if n <> 1 then raise exception 'FAIL partner viu % janelas (esperado 1)', n; end if;
  begin
    insert into public.professional_availability (professional_id, weekday, start_time, end_time)
    values ('c0000000-0000-0000-0000-000000000011', 3, '09:00', '10:00');
    raise exception 'FAIL partner escreveu disponibilidade';
  exception when insufficient_privilege or sqlstate '42501' then
    raise notice 'PASS partner nao escreve disponibilidade';
  end;
  reset role;
  raise notice 'PASS partner le so as proprias linhas';

  perform set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
  set local role authenticated;
  select count(*) into n from public.professional_availability;
  if n <> 0 then raise exception 'FAIL client viu disponibilidade'; end if;
  reset role;
  raise notice 'PASS client nao le disponibilidade';

  -- staff escreve
  perform set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
  set local role authenticated;
  insert into public.professional_availability (professional_id, weekday, start_time, end_time)
  values ('c0000000-0000-0000-0000-000000000012', 4, '14:00', '18:00');
  delete from public.professional_specialties
   where professional_id = 'c0000000-0000-0000-0000-000000000011'
     and specialty_id = (select id from public.specialties where slug = 'grief');
  insert into public.professional_specialties (professional_id, specialty_id)
  values ('c0000000-0000-0000-0000-000000000012', (select id from public.specialties where slug = 'grief'));
  update public.professionals set whatsapp_phone = '5511999998888', weekly_lead_capacity = 5
   where user_id = 'c0000000-0000-0000-0000-000000000012';
  reset role;
  raise notice 'PASS staff escreve agenda, especialidades e campos novos';
end $$;

-- constraints
do $$
begin
  begin
    update public.professionals set whatsapp_phone = '55abc' where user_id = 'c0000000-0000-0000-0000-000000000011';
    raise exception 'FAIL whatsapp_phone com letras aceito';
  exception when check_violation then raise notice 'PASS whatsapp_phone invalido rejeitado'; end;
  begin
    insert into public.professional_availability (professional_id, weekday, start_time, end_time)
    values ('c0000000-0000-0000-0000-000000000011', 1, '12:00', '12:00');
    raise exception 'FAIL end_time <= start_time aceito';
  exception when check_violation then raise notice 'PASS janela invertida rejeitada'; end;
  begin
    update public.professionals set weekly_lead_capacity = 101 where user_id = 'c0000000-0000-0000-0000-000000000011';
    raise exception 'FAIL capacidade 101 aceita';
  exception when check_violation then raise notice 'PASS capacidade limitada a 100'; end;
end $$;

-- service_role (jobs Inngest)
do $$
declare n bigint;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  perform count(*) from public.specialties;
  perform count(*) from public.professional_specialties;
  perform count(*) from public.professional_availability;
  select count(*) into n from public.professionals where whatsapp_phone is not null and weekly_lead_capacity >= 0;
  reset role;
  raise notice 'PASS service_role le specialties, professional_specialties, professional_availability e professionals';
end $$;

rollback;
