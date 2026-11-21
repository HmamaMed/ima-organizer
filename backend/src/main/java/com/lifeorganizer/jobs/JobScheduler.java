package com.lifeorganizer.jobs;

import com.lifeorganizer.birthdays.CoupleBirthdayJobs;
import com.lifeorganizer.identity.IdentityMaintenance;
import com.lifeorganizer.notes.NoteRetentionCleanup;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Group background database work into one wake window so an idle Neon compute can sleep. */
@Component
@Profile("couples")
@ConditionalOnProperty(name="app.jobs.enabled", havingValue="true", matchIfMissing=true)
public class JobScheduler {
    private static final Logger log = LoggerFactory.getLogger(JobScheduler.class);
    private final JobRunner runner;
    private final CoupleBirthdayJobs birthdays;
    private final NoteRetentionCleanup notes;
    private final IdentityMaintenance identity;

    public JobScheduler(JobRunner runner, CoupleBirthdayJobs birthdays,
                        NoteRetentionCleanup notes, IdentityMaintenance identity) {
        this.runner = runner;
        this.birthdays = birthdays;
        this.notes = notes;
        this.identity = identity;
    }

    @Scheduled(cron="${app.jobs.cron:0 */12 * * * *}", zone="UTC")
    public void run() {
        // Plan notifications before draining the queue so they can be sent in this same cycle.
        attempt("birthday planning", birthdays::scan);
        attempt("note retention", notes::clean);
        attempt("identity maintenance", identity::sweep);
        attempt("job delivery", runner::runBatch);
    }

    private void attempt(String operation, Runnable action) {
        try { action.run(); }
        catch (RuntimeException failure) {
            log.error("Background {} failed; will retry on the next cycle", operation, failure);
        }
    }
}
