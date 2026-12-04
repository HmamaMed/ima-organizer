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

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/** Group background database work into one wake window so an idle Neon compute can sleep. */
@Component
@Profile("couples")
@ConditionalOnProperty(name="app.jobs.enabled", havingValue="true", matchIfMissing=true)
public class JobScheduler {
    private static final Logger log = LoggerFactory.getLogger(JobScheduler.class);
    private static final String BIRTHDAY_SCAN_ZONE = "Africa/Casablanca";
    private static final ZoneId BIRTHDAY_ZONE = ZoneId.of(BIRTHDAY_SCAN_ZONE);
    private final JobRunner runner;
    private final CoupleBirthdayJobs birthdays;
    private final NoteRetentionCleanup notes;
    private final IdentityMaintenance identity;
    private LocalDate lastBirthdayScan;

    public JobScheduler(JobRunner runner, CoupleBirthdayJobs birthdays,
                        NoteRetentionCleanup notes, IdentityMaintenance identity) {
        this.runner = runner;
        this.birthdays = birthdays;
        this.notes = notes;
        this.identity = identity;
    }

    @Scheduled(cron="${app.jobs.cron:0 */12 * * * *}", zone="UTC")
    public void run() {
        runAt(Instant.now());
    }

    @Scheduled(cron = "0 0 0 * * *", zone = BIRTHDAY_SCAN_ZONE)
    public void runMidnightBirthdayScan() {
        planBirthdays(Instant.now());
    }

    void runAt(Instant now) {
        // Catch up if the app was asleep at midnight, then drain jobs in the same cycle.
        planBirthdays(now);
        attempt("note retention", notes::clean);
        attempt("identity maintenance", identity::sweep);
        attempt("job delivery", runner::runBatch);
    }

    private synchronized void planBirthdays(Instant now) {
        LocalDate today = LocalDate.ofInstant(now, BIRTHDAY_ZONE);
        if (lastBirthdayScan == null || today.isAfter(lastBirthdayScan)) {
            attempt("birthday planning", () -> {
                birthdays.scan(now, today);
                lastBirthdayScan = today;
            });
        }
    }

    private void attempt(String operation, Runnable action) {
        try { action.run(); }
        catch (RuntimeException failure) {
            log.error("Background {} failed; will retry on the next cycle", operation, failure);
        }
    }
}
