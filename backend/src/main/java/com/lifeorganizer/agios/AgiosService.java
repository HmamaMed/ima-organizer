package com.lifeorganizer.agios;

import com.lifeorganizer.auth.Role;
import com.lifeorganizer.auth.User;
import com.lifeorganizer.auth.UserRepository;
import com.lifeorganizer.couples.CoupleAccess;
import com.lifeorganizer.couples.CoupleMembership;
import com.lifeorganizer.couples.CoupleMembershipRepository;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.RoundingMode;
import java.util.stream.Stream;
import java.util.NoSuchElementException;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class AgiosService {
    private final AgioRepository agios;
    private final UserRepository users;

    private final CoupleAccess access;
    private final CoupleMembershipRepository memberships;
    private final boolean couplesMode;

    public AgiosService(AgioRepository agios, UserRepository users, CoupleAccess access,
                        CoupleMembershipRepository memberships, Environment environment) {
        this.agios = agios;
        this.users = users;
        this.access = access;
        this.memberships = memberships;
        this.couplesMode = environment.acceptsProfiles(Profiles.of("couples"));
    }

    public AgiosTrackerResponse tracker(User caller) {
        UUID scope = couplesMode ? access.requireScope(caller) : null;
        Stream<User> members = scope == null
                ? Stream.of(Role.OWNER, Role.RECIPIENT).flatMap(role -> users.findByRole(role).stream())
                : memberships.findByCoupleIdAndLeftAtIsNullOrderBySlot(scope).stream().map(CoupleMembership::getUser);
        var participants = members.map(AgiosTrackerResponse.Participant::from).toList();
        var entries = agios.findAllByCoupleIdOrderByDateDescCreatedAtDesc(scope).stream()
                .map(AgioResponse::from).toList();
        return new AgiosTrackerResponse(participants, entries);
    }

    @Transactional
    public AgioResponse create(User caller, AgioRequest request) {
        UUID scope = writeScope(caller);
        if (scope != null && !memberships.existsByUserIdAndCoupleIdAndLeftAtIsNull(request.userId(), scope)) {
            throw new NoSuchElementException("Agios account not found");
        }
        User user = users.findById(request.userId())
                .orElseThrow(() -> new NoSuchElementException("Agios account not found"));
        return AgioResponse.from(agios.save(new Agio(user,
                request.amount().setScale(2, RoundingMode.UNNECESSARY), request.date(), scope)));
    }

    @Transactional
    public AgioResponse update(User caller, UUID id, AgioRequest request) {
        Agio agio = find(id, writeScope(caller));
        // Correcting an entry must never silently move interest between people.
        if (!agio.getUser().getId().equals(request.userId())) {
            throw new IllegalStateException("An agios entry cannot be moved to another account");
        }
        agio.update(request.amount().setScale(2, RoundingMode.UNNECESSARY), request.date());
        return AgioResponse.from(agio);
    }

    @Transactional
    public void delete(User caller, UUID id) {
        agios.delete(find(id, writeScope(caller)));
    }

    private UUID writeScope(User caller) {
        return couplesMode ? access.requireScopeForWrite(caller) : null;
    }

    private Agio find(UUID id, UUID scope) {
        return agios.findByIdAndCoupleId(id, scope).orElseThrow(() -> new NoSuchElementException("Agios entry not found"));
    }
}
