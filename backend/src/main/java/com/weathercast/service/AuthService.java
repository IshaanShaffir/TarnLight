package com.weathercast.service;

import com.weathercast.exception.ApiException;
import com.weathercast.dto.AuthResponse;
import com.weathercast.dto.LoginRequest;
import com.weathercast.dto.RegisterRequest;
import com.weathercast.model.User;
import com.weathercast.repository.UserRepository;
import com.weathercast.security.JwtTokenProvider;
import com.weathercast.security.RateLimiter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Locale;

@Service
public class AuthService {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private AuthenticationManager authenticationManager;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private RateLimiter limiter;

    /** Wrong passwords one account can take in 15 minutes, wherever they come from. */
    private static final int MAX_WRONG_PASSWORDS = 20;

    public AuthResponse register(RegisterRequest request) {
        // Check if username already exists
        if (userRepository.existsByUsername(request.getUsername())) {
            throw ApiException.conflict("That username is taken");
        }

        // Check if email already exists
        if (userRepository.existsByEmail(request.getEmail())) {
            throw ApiException.conflict("That email already has an account");
        }

        // Create new user
        User user = User.builder()
                .username(request.getUsername())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .build();

        User savedUser = userRepository.save(user);

        String token = tokenProvider.generateToken(savedUser);

        return new AuthResponse(token, savedUser.getId(), savedUser.getUsername(), savedUser.getEmail());
    }

    public AuthResponse login(LoginRequest request) {
        String account = "account:" + request.getUsernameOrEmail().toLowerCase(Locale.ROOT);
        if (limiter.isUsedUp(account, MAX_WRONG_PASSWORDS)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many wrong passwords for this account. Wait 15 minutes and try again.");
        }
        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(
                            request.getUsernameOrEmail(),
                            request.getPassword()
                    )
            );
        } catch (BadCredentialsException e) {
            limiter.allow(account, MAX_WRONG_PASSWORDS, Duration.ofMinutes(15));
            throw e;
        }

        User user = userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> ApiException.notFound("User not found"));
        String token = tokenProvider.generateToken(user);

        return new AuthResponse(token, user.getId(), user.getUsername(), user.getEmail());
    }
}
