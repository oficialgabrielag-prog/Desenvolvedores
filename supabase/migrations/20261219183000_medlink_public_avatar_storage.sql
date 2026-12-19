insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('medlink-avatars', 'medlink-avatars', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists medlink_avatars_public_read on storage.objects;
create policy medlink_avatars_public_read
on storage.objects for select to anon, authenticated
using (bucket_id = 'medlink-avatars');

drop policy if exists medlink_avatars_owner_insert on storage.objects;
create policy medlink_avatars_owner_insert
on storage.objects for insert to authenticated
with check (bucket_id = 'medlink-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists medlink_avatars_owner_update on storage.objects;
create policy medlink_avatars_owner_update
on storage.objects for update to authenticated
using (bucket_id = 'medlink-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'medlink-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists medlink_avatars_owner_delete on storage.objects;
create policy medlink_avatars_owner_delete
on storage.objects for delete to authenticated
using (bucket_id = 'medlink-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
