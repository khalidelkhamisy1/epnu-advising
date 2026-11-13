create table messages (id bigint);
create policy read_all on messages for select using (true);
