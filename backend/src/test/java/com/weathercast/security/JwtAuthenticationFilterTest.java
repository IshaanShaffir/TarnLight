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
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class JwtAuthenticationFilterTest {

    @Mock
    private UserRepository userRepository;

    private final JwtTokenProvider tokenProvider = new JwtTokenProvider();
    private final JwtAuthenticationFilter filter = new JwtAuthenticationFilter();
    private final User user = User.builder().id(1L).username("ana").password("hash").tokenVersion(0).build();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(tokenProvider, "jwtSecret", "test-secret-test-secret-test-secret-123456");
        ReflectionTestUtils.setField(tokenProvider, "jwtExpirationMs", 60_000L);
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
        when(userRepository.findByUsername("ana")).thenReturn(Optional.of(user));
        assertEquals("ana", authenticateWith(tokenProvider.generateToken("ana", 0)).getName());
    }

    @Test
    void rejectsTokensIssuedBeforeLogoutEverywhere() throws Exception {
        String oldToken = tokenProvider.generateToken("ana", 0);
        user.setTokenVersion(1);
        when(userRepository.findByUsername("ana")).thenReturn(Optional.of(user));
        assertNull(authenticateWith(oldToken));
    }

    @Test
    void rejectsGarbage() throws Exception {
        assertNull(authenticateWith("not-a-token"));
    }
}
