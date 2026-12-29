// KONTA ONLINE (opcjonalne). Bez tych danych zdobyte szczyty zapisują się tylko na tym telefonie.
// 1. Załóż darmowy projekt na supabase.com
// 2. W "SQL Editor" uruchom:
//
//   create table summits (
//     user_id uuid not null default auth.uid() references auth.users on delete cascade,
//     peak text not null,
//     done boolean not null,
//     at timestamptz not null,
//     primary key (user_id, peak)
//   );
//   alter table summits enable row level security;
//   grant select, insert, update on summits to authenticated;
//   create policy "tylko swoje" on summits for all to authenticated
//     using (auth.uid() = user_id) with check (auth.uid() = user_id);
//
// 3. Wklej poniżej "Project URL" i klucz publiczny ("anon" lub "publishable").
//    NIGDY nie wklejaj klucza "secret" ani "service_role".
const SUPABASE_URL = '';
const SUPABASE_KEY = '';
