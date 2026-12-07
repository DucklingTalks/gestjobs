-- supabase/migrations/013_fit_answers.sql
-- Answers to the questions an application form asks ("Why do you want to
-- join us?", "Describe a project where..."). The AI drafts each answer from
-- the profile and the analysed posting; the candidate can edit it. Answers
-- belong to one fit analysis and go away with it.

create table public.fit_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  analysis_id uuid references public.fit_analyses(id) on delete cascade not null,
  question text not null check (char_length(question) between 1 and 2000),
  max_chars integer check (max_chars is null or max_chars between 50 and 10000),
  answer text not null default '',
  note text not null default '',
  model text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index fit_answers_analysis_idx on public.fit_answers (analysis_id, created_at);

alter table public.fit_answers enable row level security;

create policy "Users read their own answers"
  on public.fit_answers for select
  using (auth.uid() = user_id);

create policy "Users insert answers for their own analyses"
  on public.fit_answers for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.fit_analyses f
      where f.id = analysis_id and f.user_id = auth.uid()
    )
  );

create policy "Users update their own answers"
  on public.fit_answers for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users delete their own answers"
  on public.fit_answers for delete
  using (auth.uid() = user_id);
