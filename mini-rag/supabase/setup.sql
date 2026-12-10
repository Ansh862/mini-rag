create extension if not exists vector;

create table if not exists rag_chunks (
  id         text primary key,
  workspace  text not null,
  doc_id     text not null,
  "position" int  not null,
  title      text,
  source     text,
  section    text,
  text       text not null,
  char_start int,
  char_end   int,
  embedding  vector(768) not null
);

create index if not exists rag_chunks_doc_idx on rag_chunks (workspace, doc_id);
create index if not exists rag_chunks_embedding_idx on rag_chunks using hnsw (embedding vector_cosine_ops);

alter table rag_chunks enable row level security;

create or replace function match_chunks(
  query_embedding vector(768),
  match_workspace text,
  match_count int
)
returns table (
  id text, doc_id text, "position" int, title text, source text, section text,
  text text, char_start int, char_end int, embedding text
)
language sql stable
as $$
  select c.id, c.doc_id, c."position", c.title, c.source, c.section,
         c.text, c.char_start, c.char_end, c.embedding::text
  from rag_chunks c
  where c.workspace = match_workspace
  order by c.embedding <=> query_embedding
  limit match_count;
$$;