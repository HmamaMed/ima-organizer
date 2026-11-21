package com.lifeorganizer.todos;

import com.lifeorganizer.auth.User;
import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@Profile("couples")
@RequestMapping("/api/todos")
public class TodoController {
    private final TodoService todos;
    public TodoController(TodoService todos) { this.todos = todos; }

    @GetMapping
    public List<TodoService.Todo> list(@AuthenticationPrincipal User user,
            @RequestParam(defaultValue="mine") String owner, @RequestParam(defaultValue="all") String status,
            @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="50") int size) {
        return todos.list(user, owner, status, page, size);
    }
    @GetMapping("/{id}")
    public TodoService.Todo get(@AuthenticationPrincipal User user, @PathVariable UUID id) { return todos.get(user, id); }
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TodoService.Todo create(@AuthenticationPrincipal User user, @Valid @RequestBody TodoService.Input body,
            @RequestHeader(value="Idempotency-Key", required=false) UUID key) {
        return todos.create(user, body, key == null ? UUID.randomUUID() : key);
    }
    @PutMapping("/{id}")
    public TodoService.Todo update(@AuthenticationPrincipal User user, @PathVariable UUID id, @Valid @RequestBody TodoService.Input body) { return todos.update(user, id, body); }
    @PatchMapping("/{id}/completion")
    public TodoService.Todo complete(@AuthenticationPrincipal User user, @PathVariable UUID id, @Valid @RequestBody TodoService.Completion body) { return todos.complete(user, id, body.completed()); }
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal User user, @PathVariable UUID id) { todos.delete(user, id); }
}
