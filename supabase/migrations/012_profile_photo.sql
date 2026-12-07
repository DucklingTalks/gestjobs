-- supabase/migrations/012_profile_photo.sql
-- Optional photo for the tailored CV. The image lives in a private bucket
-- under the user's own folder; the profile keeps its path. The photo is
-- only printed on the CV and never sent to the AI.

alter table public.profiles
  add column photo_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-photos',
  'profile-photos',
  false,
  2 * 1024 * 1024,  -- 2 MB; the app enforces the same limit.
  array['image/jpeg', 'image/png']
)
on conflict (id) do nothing;

-- Path convention: {user_id}/photo-{timestamp}.{jpg|png}
create policy "Users can read their own profile photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can upload their own profile photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can update their own profile photos"
  on storage.objects for update to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users can delete their own profile photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
