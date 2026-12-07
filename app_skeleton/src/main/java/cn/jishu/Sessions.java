package cn.jishu;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

@Component
class Sessions {
    static final String COOKIE = "jishu_session";
    static final Duration LIFETIME = Duration.ofHours(8);

    private final SecureRandom random = new SecureRandom();
    private final Map<String, Session> sessions = new ConcurrentHashMap<>();

    String create(Accounts.User user) {
        Instant now = Instant.now();
        sessions.values().removeIf(session -> !session.expiresAt().isAfter(now));

        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        sessions.put(token, new Session(user, now.plus(LIFETIME)));
        return token;
    }

    Optional<Accounts.User> find(String token) {
        Session session = token == null ? null : sessions.get(token);
        return validUser(session);
    }

    boolean revoke(String token) {
        Session session = token == null ? null : sessions.remove(token);
        return validUser(session).isPresent();
    }

    private Optional<Accounts.User> validUser(Session session) {
        if (session == null || !session.expiresAt().isAfter(Instant.now())) {
            return Optional.empty();
        }
        return Optional.of(session.user());
    }

    private record Session(Accounts.User user, Instant expiresAt) {}
}
