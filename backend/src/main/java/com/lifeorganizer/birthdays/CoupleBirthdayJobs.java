package com.lifeorganizer.birthdays;

import com.lifeorganizer.jobs.*;
import com.lifeorganizer.notifications.DevicePushService;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.*;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.regex.Pattern;

@Service @Profile("couples")
public class CoupleBirthdayJobs {
    private record ScanCandidate(UUID id, int month, int day, String zone) {}

    private static final Pattern ENGLISH_PREVIEW = Pattern.compile("“(.*)” is in [13] days?\\.", Pattern.DOTALL);
    private static final Pattern FRENCH_PREVIEW = Pattern.compile("« (.*) » : dans [13] jours?\\.", Pattern.DOTALL);

    private static String birthdayTitle(boolean english) {
        return english ? "A birthday is coming up" : "Un anniversaire approche";
    }

    private static String birthdayPreview(String label, long days, boolean english) {
        return english
                ? "“" + label + "” is in " + days + (days == 1 ? " day." : " days.")
                : "« " + label + " » : dans " + days + (days == 1 ? " jour." : " jours.");
    }

    private final JdbcTemplate jdbc;private final JobStore jobs;
    public CoupleBirthdayJobs(JdbcTemplate jdbc,JobStore jobs){this.jdbc=jdbc;this.jobs=jobs;}
    public void scan(Instant now, LocalDate scanDate) {
        if (Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from birthday_scan_state where scanned_on >= ?)",
                Boolean.class, scanDate))) {
            return;
        }

        UUID cursor = null;
        while (true) {
            var batch = jdbc.query("""
                    select id, birthday_month, birthday_day, time_zone
                    from birthday_reminders
                    where (?::uuid is null or id > ?)
                    order by id limit 100
                    """,
                    (row, index) -> new ScanCandidate(row.getObject("id", UUID.class),
                            row.getInt("birthday_month"), row.getInt("birthday_day"), row.getString("time_zone")),
                    cursor, cursor);
            if (batch.isEmpty()) break;
            for (ScanCandidate candidate : batch) {
                LocalDate today = LocalDate.ofInstant(now, ZoneId.of(candidate.zone()));
                LocalDate birthday = BirthdayDates.nextOccurrence(candidate.month(), candidate.day(), today);
                if (isDue(today, birthday)) {
                    planner().plan(candidate.id(), now);
                }
            }
            cursor = batch.getLast().id();
        }

        jdbc.update("""
                insert into birthday_scan_state (scanned_on) values (?)
                on conflict (singleton) do update set scanned_on = excluded.scanned_on
                where birthday_scan_state.scanned_on < excluded.scanned_on
                """, scanDate);
    }

    private static boolean isDue(LocalDate today, LocalDate birthday) {
        long days = ChronoUnit.DAYS.between(today, birthday);
        return days == 1 || days == 3;
    }

    // Calls go through a Spring proxy so each reminder has its own short transaction.
    @org.springframework.beans.factory.annotation.Autowired private org.springframework.beans.factory.ObjectProvider<CoupleBirthdayJobs> self;
    private CoupleBirthdayJobs planner(){return self.getObject();}
    @Transactional public void plan(UUID id,Instant now){
        var reminders=jdbc.queryForList("select b.*,u.locale from birthday_reminders b join users u on u.id=b.user_id where b.id=? and not u.deletion_requested and u.email_verified and not exists(select 1 from deletion_markers d where d.user_id=u.id) for update of b",id);if(reminders.isEmpty())return;var row=reminders.getFirst();
        LocalDate localDate = LocalDate.ofInstant(now, ZoneId.of((String)row.get("time_zone")));
        LocalDate birthday = BirthdayDates.nextOccurrence((Integer)row.get("birthday_month"), (Integer)row.get("birthday_day"), localDate);
        if (!isDue(localDate, birthday)) return;
        long days = ChronoUnit.DAYS.between(localDate, birthday);
        UUID user = (UUID) row.get("user_id");
        boolean english = "en".equals(row.get("locale"));
        String title = birthdayTitle(english);
        String body = birthdayPreview((String) row.get("label"), days, english);
        UUID notification = UUID.randomUUID();
        jdbc.update("insert into birthday_notifications(id,user_id,reminder_id,birthday_date,days_before,title,body,created_at,dismissed) values (?,?,?,?,?,?,?,current_timestamp,false) on conflict(reminder_id,birthday_date,days_before) do nothing",notification,user,id,birthday,days,title,body);
        UUID actual=jdbc.queryForObject("select id from birthday_notifications where reminder_id=? and birthday_date=? and days_before=?",UUID.class,id,birthday,days);
        jobs.enqueue("BIRTHDAY_PUSH",actual,null,"birthday-push:"+actual,Instant.now());
    }
    @Component @Profile("couples") public static class Push implements DurableJobHandler {
        private final JdbcTemplate jdbc;private final DevicePushService devices;public Push(JdbcTemplate jdbc,DevicePushService devices){this.jdbc=jdbc;this.devices=devices;}
        public String kind(){return "BIRTHDAY_PUSH";}
        public void process(JobStore.Job job) {
            var rows = jdbc.queryForList("""
                    select n.*, u.locale, coalesce(p.previews_enabled, false) previews
                    from birthday_notifications n join users u on u.id = n.user_id
                    left join notification_preferences p on p.user_id = u.id
                    where n.id = ? and not n.dismissed and not u.deletion_requested
                    """, job.resourceId());
            if (rows.isEmpty()) return;
            var row = rows.getFirst();
            boolean english = "en".equals(row.get("locale"));
            String body = english ? "One of your personal reminders is coming up." : "Un de vos rappels personnels approche.";
            if (Boolean.TRUE.equals(row.get("previews"))) {
                String savedPreview = (String) row.get("body");
                var englishPreview = ENGLISH_PREVIEW.matcher(savedPreview);
                var frenchPreview = FRENCH_PREVIEW.matcher(savedPreview);
                String label = englishPreview.matches() ? englishPreview.group(1)
                        : frenchPreview.matches() ? frenchPreview.group(1) : null;
                if (label != null) {
                    body = birthdayPreview(label, ((Number) row.get("days_before")).longValue(), english);
                }
            }
            devices.send((UUID) row.get("user_id"), birthdayTitle(english), body, "/notifications", Map.of());
        }
    }
}
