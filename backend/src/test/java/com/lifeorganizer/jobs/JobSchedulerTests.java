package com.lifeorganizer.jobs;

import com.lifeorganizer.birthdays.CoupleBirthdayJobs;
import com.lifeorganizer.identity.IdentityMaintenance;
import com.lifeorganizer.notes.NoteRetentionCleanup;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.*;

class JobSchedulerTests {
    private final JobRunner runner = mock(JobRunner.class);
    private final CoupleBirthdayJobs birthdays = mock(CoupleBirthdayJobs.class);
    private final NoteRetentionCleanup notes = mock(NoteRetentionCleanup.class);
    private final IdentityMaintenance identity = mock(IdentityMaintenance.class);
    private final JobScheduler scheduler = new JobScheduler(runner, birthdays, notes, identity);

    @Test void plannedNotificationsAreDeliveredInTheSameWakeWindow() {
        scheduler.run();
        var order = inOrder(birthdays, notes, identity, runner);
        order.verify(birthdays).scan();
        order.verify(notes).clean();
        order.verify(identity).sweep();
        order.verify(runner).runBatch();
        verifyNoMoreInteractions(birthdays, notes, identity, runner);
    }

    @Test void failedMaintenanceDoesNotPreventDeliveryOrTheNextCycle() {
        doThrow(new IllegalStateException("Database temporarily unavailable")).doNothing().when(birthdays).scan();
        doThrow(new IllegalStateException("Cleanup failed")).doNothing().when(notes).clean();
        doThrow(new IllegalStateException("Maintenance failed")).doNothing().when(identity).sweep();
        doThrow(new IllegalStateException("Delivery failed")).doNothing().when(runner).runBatch();
        scheduler.run();
        scheduler.run();
        verify(birthdays, times(2)).scan();
        verify(notes, times(2)).clean();
        verify(identity, times(2)).sweep();
        verify(runner, times(2)).runBatch();
    }
}
