package com.lifeorganizer.todos;

import com.lifeorganizer.auth.User;
import com.lifeorganizer.couples.CoupleAccess;
import jakarta.validation.constraints.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.*;

@Service
@Profile("couples")
public class TodoService {
    private final JdbcTemplate jdbc;
    private final CoupleAccess access;

    public TodoService(JdbcTemplate jdbc, CoupleAccess access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    public record Input(@NotBlank @Size(max=150) String title, @Size(max=2000) String details) {}
    public record Completion(@NotNull Boolean completed) {}
    public record Todo(UUID id, UUID ownerId, String title, String details, Instant createdAt, Instant completedAt) {}
    private final RowMapper<Todo> mapper = (r, n) -> new Todo(r.getObject("id", UUID.class),
        r.getObject("owner_id", UUID.class), r.getString("title"), r.getString("details"),
        r.getTimestamp("created_at").toInstant(), r.getTimestamp("completed_at") == null ? null : r.getTimestamp("completed_at").toInstant());

    @Transactional(readOnly=true)
    public List<Todo> list(User user, String owner, String status, int page, int size) {
        UUID scope = access.requireScope(user);
        String ownerFilter = switch(owner) {
            case "mine" -> " and owner_id=?";
            case "partner" -> " and owner_id<>?";
            default -> throw new IllegalArgumentException("Choose mine or partner");
        };
        String statusFilter = switch(status) {
            case "all" -> "";
            case "open" -> " and completed_at is null";
            case "done" -> " and completed_at is not null";
            default -> throw new IllegalArgumentException("Choose all, open or done");
        };
        int limit = Math.clamp(size, 1, 100);
        return jdbc.query("select * from todos where couple_id=?" + ownerFilter + statusFilter +
            " order by (completed_at is not null),created_at desc,id desc limit ? offset ?",
            mapper, scope, user.getId(), limit, Math.max(0, page) * (long) limit);
    }

    @Transactional(readOnly=true)
    public Todo get(User user, UUID id) {
        UUID scope = access.requireScope(user);
        return jdbc.query("select * from todos where id=? and couple_id=?", mapper, id, scope)
            .stream().findFirst().orElseThrow(() -> new NoSuchElementException("Task not found"));
    }

    @Transactional
    public Todo create(User user, Input input, UUID key) {
        UUID scope = access.requireScopeForWrite(user);
        var existing = jdbc.queryForList("select id from todos where couple_id=? and owner_id=? and client_request_id=?", UUID.class, scope, user.getId(), key);
        if (!existing.isEmpty()) return get(user, existing.getFirst());
        UUID id = UUID.randomUUID();
        jdbc.update("insert into todos(id,couple_id,owner_id,client_request_id,title,details) values (?,?,?,?,?,?)",
            id, scope, user.getId(), key, input.title().trim(), clean(input.details()));
        return get(user, id);
    }

    @Transactional
    public Todo update(User user, UUID id, Input input) {
        UUID scope = access.requireScopeForWrite(user);
        requireChanged(jdbc.update("update todos set title=?,details=? where id=? and couple_id=? and owner_id=?",
            input.title().trim(), clean(input.details()), id, scope, user.getId()));
        return get(user, id);
    }

    @Transactional
    public Todo complete(User user, UUID id, boolean completed) {
        UUID scope = access.requireScopeForWrite(user);
        requireChanged(jdbc.update("update todos set completed_at=case when ? then coalesce(completed_at,current_timestamp) else null end where id=? and couple_id=? and owner_id=?",
            completed, id, scope, user.getId()));
        return get(user, id);
    }

    @Transactional
    public void delete(User user, UUID id) {
        UUID scope = access.requireScopeForWrite(user);
        requireChanged(jdbc.update("delete from todos where id=? and couple_id=? and owner_id=?", id, scope, user.getId()));
    }

    private static void requireChanged(int count) {
        if (count == 0) throw new NoSuchElementException("Your task was not found");
    }
    private static String clean(String value) { return value == null || value.isBlank() ? null : value.trim(); }
}
