package com.weathercast.security;

import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * Counts how often something happened within a stretch of time. Kept in memory, which is enough for one
 * server and costs the database nothing. A restart forgets the counts.
 */
@Component
public class RateLimiter {

    /** Keeps an attack from many addresses from filling the memory. */
    private static final int MAX_KEYS = 20_000;

    private record Window(long endsAt, int count) {
    }

    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();
    private final LongSupplier clock;

    public RateLimiter() {
        this(System::currentTimeMillis);
    }

    RateLimiter(LongSupplier clock) {
        this.clock = clock;
    }

    /** Count one more, and say whether it is still within the limit. */
    public boolean allow(String key, int limit, Duration per) {
        long now = clock.getAsLong();
        if (windows.size() >= MAX_KEYS) {
            windows.values().removeIf(window -> window.endsAt <= now);
            if (windows.size() >= MAX_KEYS) windows.clear();
        }
        return windows.compute(key, (k, window) -> window == null || window.endsAt <= now
                ? new Window(now + per.toMillis(), 1)
                : new Window(window.endsAt, Math.min(window.count, limit) + 1)).count <= limit;
    }

    /** Whether the limit is used up, without counting anything. */
    public boolean isUsedUp(String key, int limit) {
        Window window = windows.get(key);
        return window != null && window.endsAt > clock.getAsLong() && window.count >= limit;
    }
}
