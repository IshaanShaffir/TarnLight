package com.weathercast.security;

import com.weathercast.model.User;
import com.weathercast.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JwtAuthenticationFilterTest {

    @Mock
    private UserRepository userRepository;

    private final JwtTokenProvider tokenProvider = new JwtTokenProvider("test-secret-test-secret-test-secret-123456", 60_000L);
    private final JwtAuthenticationFilter filter = new JwtAuthenticationFilter();
    private final User user = User.builder().id(1L).username("ana").password("hash").tokenVersion(0).build();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(filter, "tokenProvider", tokenProvider);
        ReflectionTestUtils.setField(filter, "userRepository", userRepository);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private Authentication authenticateWith(String token) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);
        filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
        return SecurityContextHolder.getContext().getAuthentication();
    }

    @Test
    void acceptsACurrentToken() throws Exception {
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        assertEquals("ana", authenticateWith(tokenProvider.generateToken(user)).getName());
    }

    @Test
    void rejectsTokensIssuedBeforeLogoutEverywhere() throws Exception {
        String oldToken = tokenProvider.generateToken(user);
        user.setTokenVersion(1);
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        assertNull(authenticateWith(oldToken));
    }

    @Test
    void aTokenDoesNotPassToWhoeverTakesTheOldName() throws Exception {
        String token = tokenProvider.generateToken(user);
        user.setUsername("anna");
        User newcomer = User.builder().id(2L).username("ana").password("hash").tokenVersion(0).build();
        lenient().when(userRepository.findByUsername("ana")).thenReturn(Optional.of(newcomer));
        when(userRepository.findById(1L)).thenReturn(Optional.of(user));
        assertEquals("anna", authenticateWith(token).getName());
    }

    @Test
    void thePublicExampleSecretIsNeverUsed() {
        String published = "your-secret-key-change-this-in-production";
        String token = new JwtTokenProvider(published, 60_000L).generateToken(user);
        assertTrue(new JwtTokenProvider(published, 60_000L).parse(token).isEmpty());
    }

    @Test
    void rejectsGarbage() throws Exception {
        assertNull(authenticateWith("not-a-token"));
    }
}
