package com.weathercast.security;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class AbuseFilterTest {

    private final AtomicLong now = new AtomicLong();
    private final RateLimiter limiter = new RateLimiter(now::get);
    private final AbuseFilter filter = new AbuseFilter(limiter);

    private static MockHttpServletRequest from(String address, String path) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api" + path);
        request.setContextPath("/api");
        request.addHeader("CF-Connecting-IP", address);
        return request;
    }

    private int send(MockHttpServletRequest request) throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response.getStatus();
    }

    @Test
    void stopsPasswordGuessingButNotOtherVisitors() throws Exception {
        for (int i = 0; i < 20; i++) assertEquals(200, send(from("192.0.2.1", "/auth/login")));
        assertEquals(429, send(from("192.0.2.1", "/auth/login")));
        assertEquals(429, send(from("192.0.2.1", "/auth/%6Cogin")));
        assertEquals(429, send(from("192.0.2.1", "/user/change-password")));
        assertEquals(200, send(from("192.0.2.1", "/favourites")));
        assertEquals(200, send(from("192.0.2.2", "/auth/login")));
        now.addAndGet(Duration.ofMinutes(10).toMillis());
        assertEquals(200, send(from("192.0.2.1", "/auth/login")));
    }

    @Test
    void stopsMassSignUpsAndFloods() throws Exception {
        for (int i = 0; i < 10; i++) assertEquals(200, send(from("192.0.2.1", "/auth/register")));
        assertEquals(429, send(from("192.0.2.1", "/auth/register")));
        for (int i = 0; i < 109; i++) assertEquals(200, send(from("192.0.2.1", "/favourites")));
        assertEquals(429, send(from("192.0.2.1", "/favourites")));
    }

    @Test
    void aVisitorCannotDodgeTheLimits() {
        MockHttpServletRequest request = from("192.0.2.1", "/auth/login");
        request.addHeader("X-Forwarded-For", "10.0.0.1");
        assertEquals("192.0.2.1", AbuseFilter.visitor(request));
        assertEquals(AbuseFilter.visitor(from("2001:db8:1:2::1", "/")),
                AbuseFilter.visitor(from("2001:db8:1:2:ffff::9", "/")));
        assertNotEquals(AbuseFilter.visitor(from("2001:db8:1:2::1", "/")),
                AbuseFilter.visitor(from("2001:db8:1:3::1", "/")));
    }

    @Test
    void refusesHugeRequestsEvenWhenTheyHideTheirSize() throws Exception {
        MockHttpServletRequest honest = from("192.0.2.1", "/favourites");
        honest.setContent(new byte[AbuseFilter.MAX_BODY + 1]);
        assertEquals(413, send(honest));

        MockHttpServletRequest sneaky = new MockHttpServletRequest("POST", "/api/favourites") {
            @Override
            public long getContentLengthLong() {
                return -1;
            }
        };
        sneaky.setContent(new byte[AbuseFilter.MAX_BODY + 1]);
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(sneaky, new MockHttpServletResponse(), chain);
        HttpServletRequest passedOn = (HttpServletRequest) chain.getRequest();
        assertThrows(IOException.class, () -> passedOn.getInputStream().readAllBytes());
    }
}
