package com.weathercast.security;

import com.weathercast.model.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Optional;

@Slf4j
@Component
public class JwtTokenProvider {

    private static final String VERSION_CLAIM = "ver";
    private static final String USER_ID_CLAIM = "uid";

    private final SecretKey key;
    private final long expirationMs;

    /**
     * This code is public, so a secret written in it would let anyone sign in as anyone. Without a proper
     * private one, use a random key: safe, but everyone is signed out when the server restarts.
     */
    public JwtTokenProvider(@Value("${jwt.secret:}") String secret, @Value("${jwt.expiration}") long expirationMs) {
        this.expirationMs = expirationMs;
        if (secret.length() < 32 || secret.startsWith("your-secret-key")) {
            log.warn("JWT_SECRET is missing, short or the old public example. Using a random one until restart.");
            this.key = Jwts.SIG.HS256.key().build();
        } else {
            this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        }
    }

    /**
     * Issue a token tied to the account itself, not its name, because names can be given up and reused.
     * Bumping the token version ("log out everywhere") invalidates every token issued before it.
     */
    public String generateToken(User user) {
        Date now = new Date();
        return Jwts.builder()
                .subject(user.getUsername())
                .claim(USER_ID_CLAIM, user.getId())
                .claim(VERSION_CLAIM, user.getTokenVersion())
                .issuedAt(now)
                .expiration(new Date(now.getTime() + expirationMs))
                .signWith(key)
                .compact();
    }

    /**
     * Read a token, or return empty if it is malformed, expired, not signed by us or from before
     * tokens named the account.
     */
    public Optional<TokenDetails> parse(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            Long userId = claims.get(USER_ID_CLAIM, Long.class);
            Integer version = claims.get(VERSION_CLAIM, Integer.class);
            return userId == null || version == null
                    ? Optional.empty()
                    : Optional.of(new TokenDetails(userId, version));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    public record TokenDetails(long userId, int version) {
    }
}
