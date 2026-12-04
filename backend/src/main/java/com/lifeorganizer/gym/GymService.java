package com.lifeorganizer.gym;

import com.lifeorganizer.auth.User;
import com.lifeorganizer.couples.CoupleAccess;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

/**
 * Business logic for the gym coach module.
 *
 * Three layers, kept deliberately separate: a reusable exercise library, the
 * programmes that prescribe those exercises at a given volume, and the
 * progress (per-exercise ticks + whole-session logs) recorded against them.
 */
@Service
public class GymService {

    private final LibraryExerciseRepository exerciseRepository;
    private final ProgrammeRepository programmeRepository;
    private final ProgrammeDayRepository dayRepository;
    private final DayExerciseRepository dayExerciseRepository;
    private final ExerciseTickRepository tickRepository;
    private final WorkoutLogRepository workoutLogRepository;
    private final CoupleAccess access;
    private final boolean couplesMode;

    public GymService(LibraryExerciseRepository exerciseRepository,
                      ProgrammeRepository programmeRepository,
                      ProgrammeDayRepository dayRepository,
                      DayExerciseRepository dayExerciseRepository,
                      ExerciseTickRepository tickRepository,
                      WorkoutLogRepository workoutLogRepository, CoupleAccess access, Environment environment) {
        this.exerciseRepository = exerciseRepository;
        this.programmeRepository = programmeRepository;
        this.dayRepository = dayRepository;
        this.dayExerciseRepository = dayExerciseRepository;
        this.tickRepository = tickRepository;
        this.workoutLogRepository = workoutLogRepository;
        this.access = access;
        this.couplesMode = environment.acceptsProfiles(Profiles.of("couples"));
    }

    // ---------------------------------------------------------------- library

    @Transactional(readOnly = true)
    public List<LibraryExerciseResponse> listExercises(User user) {
        UUID scope = readScope(user);
        return exerciseRepository.findAllByCoupleIdOrderByNameAsc(scope)
                .stream()
                .map(LibraryExerciseResponse::from)
                .toList();
    }

    @Transactional
    public LibraryExerciseResponse createExercise(User user, LibraryExerciseRequest request) {
        UUID scope = writeScope(user);
        LibraryExercise exercise = new LibraryExercise(
                request.name(),
                blankToNull(request.imageUrl()),
                blankToNull(request.videoUrl()),
                request.instructions(),
                request.muscleGroup(), scope);
        return LibraryExerciseResponse.from(exerciseRepository.save(exercise));
    }

    @Transactional
    public LibraryExerciseResponse updateExercise(User user, UUID id, LibraryExerciseRequest request) {
        UUID scope = writeScope(user);
        LibraryExercise exercise = exerciseRepository.findByIdAndCoupleId(id, scope)
                .orElseThrow(() -> new NoSuchElementException("Exercise not found"));
        exercise.setName(request.name());
        exercise.setImageUrl(blankToNull(request.imageUrl()));
        exercise.setVideoUrl(blankToNull(request.videoUrl()));
        exercise.setInstructions(request.instructions());
        exercise.setMuscleGroup(request.muscleGroup());
        return LibraryExerciseResponse.from(exercise);
    }

    /**
     * Refuses while the exercise is still prescribed somewhere — deleting it
     * would silently tear rows out of days that reference it.
     */
    @Transactional
    public void deleteExercise(User user, UUID id) {
        UUID scope = writeScope(user);
        LibraryExercise exercise = exerciseRepository.findByIdAndCoupleId(id, scope)
                .orElseThrow(() -> new NoSuchElementException("Exercise not found"));
        if (dayExerciseRepository.existsByExerciseId(id)) {
            throw new IllegalStateException("This exercise is used in a programme. Remove it from the programme first.");
        }
        exerciseRepository.delete(exercise);
    }

    // ------------------------------------------------------------- programmes

    @Transactional(readOnly = true)
    public List<ProgrammeResponse> listProgrammes(User user) {
        UUID scope = readScope(user);
        return programmeRepository.findAllByCoupleIdOrderByCreatedAtDesc(scope)
                .stream()
                .map(ProgrammeResponse::from)
                .toList();
    }

    /** The active plan is shared by both partners. */
    @Transactional(readOnly = true)
    public Optional<ProgrammeResponse> getActiveProgramme(User user) {
        UUID scope = readScope(user);
        return programmeRepository.findFirstByCoupleIdAndActiveTrue(scope).map(ProgrammeResponse::from);
    }

    @Transactional(readOnly = true)
    public ProgrammeResponse getProgramme(User user, UUID id) {
        UUID scope = readScope(user);
        return ProgrammeResponse.from(findProgramme(id, scope));
    }

    /** The first programme created becomes active. */
    @Transactional
    public ProgrammeResponse createProgramme(User user, ProgrammeRequest request) {
        UUID scope = writeScope(user);
        boolean makeActive = Boolean.TRUE.equals(request.active())
                || programmeRepository.findFirstByCoupleIdAndActiveTrue(scope).isEmpty();
        if (makeActive) {
            deactivateAll(scope);
        }
        Programme programme = new Programme(request.name(), blankToNull(request.description()), makeActive, scope);
        return ProgrammeResponse.from(programmeRepository.save(programme));
    }

    @Transactional
    public ProgrammeResponse updateProgramme(User user, UUID id, ProgrammeRequest request) {
        UUID scope = writeScope(user);
        Programme programme = findProgramme(id, scope);
        programme.setName(request.name());
        programme.setDescription(blankToNull(request.description()));
        if (Boolean.TRUE.equals(request.active()) && !programme.isActive()) {
            deactivateAll(scope);
            programme.setActive(true);
        }
        return ProgrammeResponse.from(programme);
    }

    @Transactional
    public void deleteProgramme(User user, UUID id) {
        UUID scope = writeScope(user);
        Programme programme = findProgramme(id, scope);
        boolean wasActive = programme.isActive();
        programmeRepository.delete(programme);
        programmeRepository.flush(); // else the delete isn't visible to the query below

        // Promote the most recent remaining programme.
        if (wasActive) {
            programmeRepository.findAllByCoupleIdOrderByCreatedAtDesc(scope).stream()
                    .findFirst()
                    .ifPresent(next -> next.setActive(true));
        }
    }

    // ------------------------------------------------------------------- days

    @Transactional
    public ProgrammeDayResponse addDay(User user, UUID programmeId, ProgrammeDayRequest request) {
        UUID scope = writeScope(user);
        Programme programme = findProgramme(programmeId, scope);
        ProgrammeDay day = new ProgrammeDay(request.label(), blankToNull(request.coachNote()));
        programme.addDay(day);
        programmeRepository.save(programme);
        return ProgrammeDayResponse.from(day);
    }

    @Transactional
    public ProgrammeDayResponse updateDay(User user, UUID dayId, ProgrammeDayRequest request) {
        UUID scope = writeScope(user);
        ProgrammeDay day = findDay(dayId, scope);
        day.setLabel(request.label());
        day.setCoachNote(blankToNull(request.coachNote()));
        return ProgrammeDayResponse.from(day);
    }

    /** Removing from the parent collection is enough — orphanRemoval does the delete. */
    @Transactional
    public void deleteDay(User user, UUID dayId) {
        UUID scope = writeScope(user);
        ProgrammeDay day = findDay(dayId, scope);
        day.getProgramme().getDays().remove(day);
    }

    /** Saves the ordered list while preserving the checkmarks on retained assignments. */
    @Transactional
    public ProgrammeDayResponse setDayExercises(User user, UUID dayId, DayExercisesRequest request) {
        UUID scope = writeScope(user);
        ProgrammeDay day = findDay(dayId, scope);
        var existing = new HashMap<UUID, ArrayDeque<DayExercise>>();
        for (DayExercise assignment : day.getExercises()) {
            existing.computeIfAbsent(assignment.getExercise().getId(), id -> new ArrayDeque<>())
                    .addLast(assignment);
        }

        int position = 0;
        for (DayExercisesRequest.Entry entry : request.exercises()) {
            var previous = existing.get(entry.exerciseId());
            DayExercise assignment = previous == null ? null : previous.pollFirst();
            if (assignment == null) {
                LibraryExercise exercise = exerciseRepository.findByIdAndCoupleId(entry.exerciseId(), scope)
                        .orElseThrow(() -> new NoSuchElementException("Exercise not found: " + entry.exerciseId()));
                assignment = new DayExercise(exercise, entry.sets(), entry.reps(),
                        entry.restSeconds(), blankToNull(entry.note()));
                day.addExercise(assignment);
            } else {
                assignment.setSets(entry.sets());
                assignment.setReps(entry.reps());
                assignment.setRestSeconds(entry.restSeconds());
                assignment.setNote(blankToNull(entry.note()));
            }
            assignment.setSortOrder(position++);
        }
        existing.values().forEach(removed -> day.getExercises().removeAll(removed));
        day.getExercises().sort(Comparator.comparingInt(DayExercise::getSortOrder));
        dayRepository.save(day);
        return ProgrammeDayResponse.from(day);
    }

    // --------------------------------------------------------------- progress

    /**
     * Ticks or unticks one exercise for one day. Idempotent in both directions,
     * so a double-tap or a retry can't create duplicates or fail.
     */
    @Transactional
    public Optional<ExerciseTickResponse> setTick(User user, TickRequest request) {
        UUID scope = writeScope(user);
        if (!dayExerciseRepository.existsByIdAndProgrammeDayProgrammeCoupleId(request.dayExerciseId(), scope)) {
            throw new NoSuchElementException("Exercise not found in this day");
        }

        Optional<ExerciseTick> existing = tickRepository
                .findByDayExerciseIdAndUserIdAndTickDateAndCoupleId(request.dayExerciseId(), user.getId(), request.tickDate(), scope);

        if (!request.done()) {
            existing.ifPresent(tickRepository::delete);
            return Optional.empty();
        }

        ExerciseTick tick = existing.orElseGet(() -> tickRepository.save(
                new ExerciseTick(request.dayExerciseId(), user.getId(), request.tickDate(), scope)));
        return Optional.of(ExerciseTickResponse.from(tick));
    }

    /** Ticks from {@code from} onwards — both people's, so each can see the other's progress. */
    @Transactional(readOnly = true)
    public List<ExerciseTickResponse> getTicks(User user, LocalDate from) {
        UUID scope = readScope(user);
        return tickRepository.findAllByCoupleIdAndTickDateGreaterThanEqual(scope, from)
                .stream()
                .map(ExerciseTickResponse::from)
                .toList();
    }

    @Transactional
    public WorkoutLogResponse logCompletion(User user, UUID programmeDayId) {
        UUID scope = writeScope(user);
        findDay(programmeDayId, scope);
        WorkoutLog log = new WorkoutLog(programmeDayId, user.getId(), Instant.now(), scope);
        workoutLogRepository.save(log);
        return WorkoutLogResponse.from(log);
    }

    @Transactional(readOnly = true)
    public List<WorkoutLogResponse> getLogs(User user) {
        UUID scope = readScope(user);
        return workoutLogRepository.findAllByCoupleIdOrderByCompletedAtDesc(scope)
                .stream()
                .map(WorkoutLogResponse::from)
                .toList();
    }

    // ---------------------------------------------------------------- helpers

    public boolean isCouplesMode() { return couplesMode; }

    private UUID readScope(User user) {
        return couplesMode ? access.requireScope(user) : null;
    }

    private UUID writeScope(User user) {
        return couplesMode ? access.requireScopeForWrite(user) : null;
    }

    private Programme findProgramme(UUID id, UUID scope) {
        return programmeRepository.findByIdAndCoupleId(id, scope)
                .orElseThrow(() -> new NoSuchElementException("Programme not found"));
    }

    private ProgrammeDay findDay(UUID id, UUID scope) {
        return dayRepository.findByIdAndProgrammeCoupleId(id, scope)
                .orElseThrow(() -> new NoSuchElementException("Workout day not found"));
    }

    private void deactivateAll(UUID scope) {
        programmeRepository.findAllByCoupleIdOrderByCreatedAtDesc(scope).forEach(p -> p.setActive(false));
    }

    /** Empty strings from the form arrive as "", which we'd rather store as null. */
    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
