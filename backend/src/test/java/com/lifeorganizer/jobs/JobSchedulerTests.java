package com.lifeorganizer.jobs;

import com.lifeorganizer.birthdays.CoupleBirthdayJobs;
import com.lifeorganizer.identity.IdentityMaintenance;
import com.lifeorganizer.notes.NoteRetentionCleanup;
import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.time.LocalDate;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class JobSchedulerTests {
    private final JobRunner runner = mock(JobRunner.class);
    private final CoupleBirthdayJobs birthdays = mock(CoupleBirthdayJobs.class);
    private final NoteRetentionCleanup notes = mock(NoteRetentionCleanup.class);
    private final IdentityMaintenance identity = mock(IdentityMaintenance.class);
    private final JobScheduler scheduler = new JobScheduler(runner, birthdays, notes, identity);

    @Test void plannedNotificationsAreDeliveredInTheSameWakeWindow() {
        Instant midnight = Instant.parse("2026-01-01T23:00:00Z");
        scheduler.runAt(midnight);
        var order = inOrder(birthdays, notes, identity, runner);
        order.verify(birthdays).scan(midnight, LocalDate.of(2026, 1, 2));
        order.verify(notes).clean();
        order.verify(identity).sweep();
        order.verify(runner).runBatch();
        verifyNoMoreInteractions(birthdays, notes, identity, runner);
    }

    @Test void failedMaintenanceDoesNotPreventDeliveryOrTheNextCycle() {
        doThrow(new IllegalStateException("Database temporarily unavailable")).doNothing().when(birthdays).scan(any(), any());
        doThrow(new IllegalStateException("Cleanup failed")).doNothing().when(notes).clean();
        doThrow(new IllegalStateException("Maintenance failed")).doNothing().when(identity).sweep();
        doThrow(new IllegalStateException("Delivery failed")).doNothing().when(runner).runBatch();
        Instant start = Instant.parse("2026-01-01T23:00:00Z");
        scheduler.runAt(start);
        scheduler.runAt(start.plusSeconds(720));
        verify(birthdays, times(2)).scan(any(), any());
        verify(notes, times(2)).clean();
        verify(identity, times(2)).sweep();
        verify(runner, times(2)).runBatch();
    }

    @Test void scansAtMostOncePerCasablancaDayAndCatchesUpAfterMidnight() {
        Instant beforeMidnight = Instant.parse("2026-01-01T22:48:00Z");
        Instant afterMidnight = Instant.parse("2026-01-02T08:00:00Z");
        scheduler.runAt(beforeMidnight);
        scheduler.runAt(afterMidnight);
        scheduler.runAt(afterMidnight.plusSeconds(720));

        verify(birthdays).scan(beforeMidnight, LocalDate.of(2026, 1, 1));
        verify(birthdays).scan(afterMidnight, LocalDate.of(2026, 1, 2));
        verifyNoMoreInteractions(birthdays);
        verify(runner, times(3)).runBatch();
    }
}
