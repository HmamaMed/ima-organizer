package com.lifeorganizer.config;

import com.lifeorganizer.jobs.JobScheduler;
import com.zaxxer.hikari.HikariConfig;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.support.CronExpression;
import java.time.Duration;
import java.time.LocalDateTime;
import static org.assertj.core.api.Assertions.*;

class IdleDatabaseConfigurationTests {
    @Test void defaultScheduleLeavesTwelveMinutesBetweenBackgroundCycles() throws Exception {
        var env = new StandardEnvironment();
        for (var source : new YamlPropertySourceLoader().load("couples", new ClassPathResource("application-couples.yml")))
            env.getPropertySources().addLast(source);
        var annotation = JobScheduler.class.getMethod("run").getAnnotation(Scheduled.class);
        var cron = CronExpression.parse(env.resolveRequiredPlaceholders(annotation.cron()));
        assertThat(annotation.zone()).isEqualTo("UTC");
        var previous = LocalDateTime.of(2026, 11, 21, 23, 48);
        for (int i = 0; i < 10; i++) {
            var next = cron.next(previous);
            assertThat(Duration.between(previous, next)).isEqualTo(Duration.ofMinutes(12));
            previous = next;
        }
    }

    @Test void productionPoolDoesNotKeepIdleDatabaseConnectionsAlive() throws Exception {
        var env = new StandardEnvironment();
        for (var source : new YamlPropertySourceLoader().load("production", new ClassPathResource("application-couples-production.yml")))
            env.getPropertySources().addLast(source);
        var pool = Binder.get(env).bind("spring.datasource.hikari", HikariConfig.class).get();
        assertThat(pool.getMinimumIdle()).isZero();
        assertThat(pool.getKeepaliveTime()).isZero();
        assertThat(pool.getIdleTimeout()).isBetween(10000L, 120000L);
    }
}
