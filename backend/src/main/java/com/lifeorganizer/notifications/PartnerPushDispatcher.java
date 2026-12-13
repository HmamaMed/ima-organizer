package com.lifeorganizer.notifications;

import com.lifeorganizer.jobs.JobRunner;
import jakarta.annotation.PreDestroy;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import java.util.concurrent.*;

/** Delivers partner pushes right after the note or moment commits instead of waiting for the next background cycle. */
@Component
@Profile("couples")
@ConditionalOnProperty(name="app.jobs.enabled", havingValue="true", matchIfMissing=true)
public class PartnerPushDispatcher {
    public record Published() {}
    private final JobRunner runner;
    private final ExecutorService executor=Executors.newSingleThreadExecutor(r -> { Thread thread=new Thread(r,"partner-push"); thread.setDaemon(true); return thread; });
    public PartnerPushDispatcher(JobRunner runner) { this.runner=runner; }
    @TransactionalEventListener
    public void published(Published event) {
        // The durable job stays queued if this fails, so the scheduled cycle remains the fallback.
        executor.execute(() -> { try { runner.runBatch(); } catch (RuntimeException ignored) { } });
    }
    @PreDestroy public void close() { executor.shutdown(); }
}
