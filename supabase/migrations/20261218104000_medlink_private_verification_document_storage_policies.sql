drop policy if exists medlink_verification_documents_owner_upload on storage.objects;
create policy medlink_verification_documents_owner_upload
on storage.objects for insert to authenticated
with check (bucket_id='medlink-verification-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists medlink_verification_documents_owner_read on storage.objects;
create policy medlink_verification_documents_owner_read
on storage.objects for select to authenticated
using (bucket_id='medlink-verification-documents' and (storage.foldername(name))[1]=(select auth.uid())::text);
