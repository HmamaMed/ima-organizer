package com.lifeorganizer.agios;

import com.lifeorganizer.auth.User;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Both authenticated participants can read and maintain their shared tracker. */
@RestController
@RequestMapping("/api/agios")
public class AgiosController {
    private final AgiosService service;

    public AgiosController(AgiosService service) { this.service = service; }

    @GetMapping
    public AgiosTrackerResponse tracker(@AuthenticationPrincipal User user) { return service.tracker(user); }

    @PostMapping
    public ResponseEntity<AgioResponse> create(@AuthenticationPrincipal User user, @Valid @RequestBody AgioRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(user, request));
    }

    @PutMapping("/{id}")
    public AgioResponse update(@AuthenticationPrincipal User user, @PathVariable UUID id, @Valid @RequestBody AgioRequest request) {
        return service.update(user, id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        service.delete(user, id);
        return ResponseEntity.noContent().build();
    }
}
