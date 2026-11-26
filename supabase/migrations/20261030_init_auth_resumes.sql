-- ==============================================================================
-- Supabase Migration: Authentication, Resumes Table, RLS & Storage Configuration
-- Version: 20261030_init_auth_resumes
-- ==============================================================================

-- 1. Create resumes table
create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null,
  file_path text not null,
  file_size bigint not null,
  mime_type text not null,
  analysis_result jsonb not null,
  created_at timestamptz not null default now()
);

-- Comments for documentation
comment on table public.resumes is 'Stores analyzed resume records and metadata per user';
comment on column public.resumes.file_path is 'Storage bucket path: {user_id}/{uuid}.{ext}';

-- 2. Create performance indexes
create index if not exists idx_resumes_user_id on public.resumes(user_id);
create index if not exists idx_resumes_created_at on public.resumes(created_at desc);

-- 3. Enable Row Level Security (RLS) on resumes table
alter table public.resumes enable row level security;

-- Policy: Users can select only their own resumes
drop policy if exists "Users can view their own resumes" on public.resumes;
create policy "Users can view their own resumes"
  on public.resumes for select
  to authenticated
  using (auth.uid() = user_id);

-- Policy: Users can insert their own resumes
drop policy if exists "Users can insert their own resumes" on public.resumes;
create policy "Users can insert their own resumes"
  on public.resumes for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Policy: Users can update their own resumes (e.g., rename)
drop policy if exists "Users can update their own resumes" on public.resumes;
create policy "Users can update their own resumes"
  on public.resumes for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Policy: Users can delete their own resumes
drop policy if exists "Users can delete their own resumes" on public.resumes;
create policy "Users can delete their own resumes"
  on public.resumes for delete
  to authenticated
  using (auth.uid() = user_id);

-- 4. Enforce Maximum 10 Saved Resumes Per User Limit via Trigger
create or replace function public.check_user_resume_limit()
returns trigger as $$
declare
  resume_count integer;
begin
  select count(*) into resume_count
  from public.resumes
  where user_id = new.user_id;

  if resume_count >= 10 then
    raise exception 'Limit reached: Maximum 10 saved resumes per user allowed.'
      using errcode = '23514'; -- check_violation
  end if;

  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists enforce_resume_limit on public.resumes;
create trigger enforce_resume_limit
  before insert on public.resumes
  for each row execute function public.check_user_resume_limit();

-- 5. Create Private Storage Bucket for Resumes
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes',
  'resumes',
  false,
  5242880, -- 5 MB in bytes
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ];

-- 6. Storage RLS Policies (storage.objects)
-- Ensure RLS is active on storage.objects
alter table storage.objects enable row level security;

-- Storage Policy: Users can view/download files in their own folder ({user_id}/*)
drop policy if exists "Users can read their own resume files" on storage.objects;
create policy "Users can read their own resume files"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Storage Policy: Users can upload files to their own folder ({user_id}/*)
drop policy if exists "Users can upload their own resume files" on storage.objects;
create policy "Users can upload their own resume files"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Storage Policy: Users can update files in their own folder
drop policy if exists "Users can update their own resume files" on storage.objects;
create policy "Users can update their own resume files"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Storage Policy: Users can delete files in their own folder
drop policy if exists "Users can delete their own resume files" on storage.objects;
create policy "Users can delete their own resume files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

