package com.lifeorganizer.gym;

import com.lifeorganizer.auth.User;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Both partners can manage the shared plan and record their own progress. */
@RestController
@RequestMapping("/api/gym")
public class GymController {

    private final GymService gymService;

    public GymController(GymService gymService) {
        this.gymService = gymService;
    }

    // ---------------------------------------------------------------- library

    @GetMapping("/exercises")
    public List<LibraryExerciseResponse> listExercises(@AuthenticationPrincipal User user) {
        return gymService.listExercises(user);
    }

    @PostMapping("/exercises")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ResponseEntity<LibraryExerciseResponse> createExercise(@AuthenticationPrincipal User user, @Valid @RequestBody LibraryExerciseRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(gymService.createExercise(user, request));
    }

    @PutMapping("/exercises/{id}")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public LibraryExerciseResponse updateExercise(@AuthenticationPrincipal User user, @PathVariable UUID id,
                                                  @Valid @RequestBody LibraryExerciseRequest request) {
        return gymService.updateExercise(user, id, request);
    }

    @DeleteMapping("/exercises/{id}")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ResponseEntity<Void> deleteExercise(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        gymService.deleteExercise(user, id);
        return ResponseEntity.noContent().build();
    }

    // ------------------------------------------------------------- programmes

    /** Returns 204 until the first programme is created. */
    @GetMapping("/programmes/active")
    public ResponseEntity<ProgrammeResponse> getActiveProgramme(@AuthenticationPrincipal User user) {
        return gymService.getActiveProgramme(user)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/programmes")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public List<ProgrammeResponse> listProgrammes(@AuthenticationPrincipal User user) {
        return gymService.listProgrammes(user);
    }

    @GetMapping("/programmes/{id}")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ProgrammeResponse getProgramme(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        return gymService.getProgramme(user, id);
    }

    @PostMapping("/programmes")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ResponseEntity<ProgrammeResponse> createProgramme(@AuthenticationPrincipal User user, @Valid @RequestBody ProgrammeRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(gymService.createProgramme(user, request));
    }

    @PutMapping("/programmes/{id}")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ProgrammeResponse updateProgramme(@AuthenticationPrincipal User user, @PathVariable UUID id, @Valid @RequestBody ProgrammeRequest request) {
        return gymService.updateProgramme(user, id, request);
    }

    @DeleteMapping("/programmes/{id}")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ResponseEntity<Void> deleteProgramme(@AuthenticationPrincipal User user, @PathVariable UUID id) {
        gymService.deleteProgramme(user, id);
        return ResponseEntity.noContent().build();
    }

    // ------------------------------------------------------------------- days

    @PostMapping("/programmes/{id}/days")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ResponseEntity<ProgrammeDayResponse> addDay(@AuthenticationPrincipal User user, @PathVariable UUID id,
                                                       @Valid @RequestBody ProgrammeDayRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(gymService.addDay(user, id, request));
    }

    @PutMapping("/days/{dayId}")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ProgrammeDayResponse updateDay(@AuthenticationPrincipal User user, @PathVariable UUID dayId, @Valid @RequestBody ProgrammeDayRequest request) {
        return gymService.updateDay(user, dayId, request);
    }

    @DeleteMapping("/days/{dayId}")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ResponseEntity<Void> deleteDay(@AuthenticationPrincipal User user, @PathVariable UUID dayId) {
        gymService.deleteDay(user, dayId);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/days/{dayId}/exercises")
    @PreAuthorize("hasRole('OWNER') or @gymService.couplesMode")
    public ProgrammeDayResponse setDayExercises(@AuthenticationPrincipal User user, @PathVariable UUID dayId,
                                                @Valid @RequestBody DayExercisesRequest request) {
        return gymService.setDayExercises(user, dayId, request);
    }

    // --------------------------------------------------------------- progress

    /** Returns the tick on a check, or 204 on an uncheck (there's nothing left to return). */
    @PostMapping("/ticks")
    public ResponseEntity<ExerciseTickResponse> setTick(@Valid @RequestBody TickRequest request,
                                                        @AuthenticationPrincipal User user) {
        return gymService.setTick(user, request)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/ticks")
    public List<ExerciseTickResponse> getTicks(@AuthenticationPrincipal User user, @RequestParam(defaultValue = "60") int days) {
        return gymService.getTicks(user, LocalDate.now().minusDays(days));
    }

    @PostMapping("/log")
    public ResponseEntity<WorkoutLogResponse> logCompletion(@Valid @RequestBody WorkoutLogRequest request,
                                                            @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(gymService.logCompletion(user, request.programmeDayId()));
    }

    @GetMapping("/log")
    public List<WorkoutLogResponse> getLogs(@AuthenticationPrincipal User user) {
        return gymService.getLogs(user);
    }
}
