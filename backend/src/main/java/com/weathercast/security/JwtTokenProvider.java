package com.weathercast.security;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Optional;

@Component
public class JwtTokenProvider {

    private static final String VERSION_CLAIM = "ver";

    @Value("${jwt.secret}")
    private String jwtSecret;

    @Value("${jwt.expiration}")
    private long jwtExpirationMs;

    private SecretKey getSigningKey() {
        byte[] keyBytes = jwtSecret.getBytes(StandardCharsets.UTF_8);
        return Keys.hmacShaKeyFor(keyBytes);
    }

    /**
     * Issue a token tied to the user's current token version.
     * Bumping the version ("log out everywhere") invalidates every token issued before it.
     */
    public String generateToken(String username, int tokenVersion) {
        Date now = new Date();
        return Jwts.builder()
                .subject(username)
                .claim(VERSION_CLAIM, tokenVersion)
                .issuedAt(now)
                .expiration(new Date(now.getTime() + jwtExpirationMs))
                .signWith(getSigningKey())
                .compact();
    }

    /**
     * Read a token, or return empty if it is malformed, expired or not signed by us.
     */
    public Optional<TokenDetails> parse(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(getSigningKey())
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            // Tokens issued before versions were added carry no claim; treat them as version 0.
            Integer version = claims.get(VERSION_CLAIM, Integer.class);
            return Optional.of(new TokenDetails(claims.getSubject(), version != null ? version : 0));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    public record TokenDetails(String username, int version) {
    }
}
