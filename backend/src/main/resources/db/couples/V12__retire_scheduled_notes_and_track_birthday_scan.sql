-- Preserve pending messages as private drafts. Retire their delivery jobs.
alter table notes add constraint note_scheduling_retired check (status <> 'SCHEDULED') not valid;

update notes
set status = 'DRAFT', recipient_id = null, scheduled_for = null, sent_at = null
where status = 'SCHEDULED';

alter table notes validate constraint note_scheduling_retired;

delete from outbox_jobs where kind = 'NOTE_DELIVERY';

create table birthday_scan_state (
    singleton boolean primary key default true check (singleton),
    scanned_on date not null
);
