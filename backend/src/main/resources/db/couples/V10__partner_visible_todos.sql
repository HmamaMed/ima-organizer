create table todos (
    id uuid primary key,
    couple_id uuid not null references couples(id),
    owner_id uuid not null,
    client_request_id uuid not null,
    title varchar(150) not null check (length(trim(title)) > 0),
    details varchar(2000),
    created_at timestamptz not null default current_timestamp,
    completed_at timestamptz,
    constraint todo_owner_scope foreign key(couple_id,owner_id) references couple_memberships(couple_id,user_id),
    constraint todo_request_unique unique(couple_id,owner_id,client_request_id)
);
create index todos_owner_feed on todos(couple_id,owner_id,created_at desc,id desc);
