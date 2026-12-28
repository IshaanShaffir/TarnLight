package com.weathercast.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.UrlPathHelper;

import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Duration;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.Set;

/**
 * Turns away floods, password guessing, mass sign-ups and oversized requests before they reach the
 * database or the slow password check.
 */
@Component
@RequiredArgsConstructor
public class AbuseFilter extends OncePerRequestFilter {

    /** The biggest real request, a profile with a photo link, is well under 1 KB. */
    static final int MAX_BODY = 16 * 1024;

    /** Every request that checks a password. */
    private static final Set<String> PASSWORD_PATHS =
            Set.of("/auth/login", "/user/change-password", "/user/account");

    private final RateLimiter limiter;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String who = visitor(request);
        // Decoded the way Spring does it, or /auth/%6Cogin would slip past
        String path = UrlPathHelper.defaultInstance.getPathWithinApplication(request);

        if (!limiter.allow("all:" + who, 120, Duration.ofMinutes(1))) {
            refuse(response, 429, "That's a lot of requests. Wait a minute and try again.");
        } else if (PASSWORD_PATHS.contains(path)
                && !limiter.allow("password:" + who, 20, Duration.ofMinutes(10))) {
            refuse(response, 429, "Too many tries. Wait 10 minutes and try again.");
        } else if (path.equals("/auth/register")
                && !(limiter.allow("register:" + who, 10, Duration.ofHours(1))
                && limiter.allow("register", 300, Duration.ofDays(1)))) {
            refuse(response, 429, "Too many new accounts right now. Try again later.");
        } else if (request.getContentLengthLong() > MAX_BODY) {
            refuse(response, 413, "That request is too big.");
        } else {
            chain.doFilter(new CappedRequest(request), response);
        }
    }

    private static void refuse(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write("{\"message\":\"" + message + "\"}");
    }

    /**
     * The visitor's address. Render sits behind Cloudflare, which sets CF-Connecting-IP itself. The start of
     * X-Forwarded-For can be made up by the visitor, so it is only a fallback.
     */
    static String visitor(HttpServletRequest request) {
        String address = request.getHeader("CF-Connecting-IP");
        if (address == null) {
            String forwarded = request.getHeader("X-Forwarded-For");
            address = forwarded != null ? forwarded.split(",", 2)[0] : request.getRemoteAddr();
        }
        address = address.trim();
        // One home or phone gets a whole /64 of IPv6 addresses, so count those as one visitor.
        // Only literal addresses are parsed, because a name would trigger a lookup.
        if (address.contains(":") && address.matches("[0-9a-fA-F:.]{2,45}")) {
            try {
                byte[] bytes = InetAddress.getByName(address).getAddress();
                if (bytes.length == 16) return HexFormat.of().formatHex(Arrays.copyOf(bytes, 8));
            } catch (UnknownHostException e) {
                return "unknown";
            }
        }
        return address.length() <= 45 ? address : "unknown";
    }

    /** Stops reading at the limit, for requests that don't say how long they are. */
    private static class CappedRequest extends HttpServletRequestWrapper {

        private ServletInputStream capped;

        CappedRequest(HttpServletRequest request) {
            super(request);
        }

        @Override
        public ServletInputStream getInputStream() throws IOException {
            if (capped == null) capped = new CappedStream(super.getInputStream());
            return capped;
        }
    }

    @RequiredArgsConstructor
    private static class CappedStream extends ServletInputStream {

        private final ServletInputStream stream;
        private int read;

        @Override
        public int read() throws IOException {
            int next = stream.read();
            if (next >= 0) count(1);
            return next;
        }

        @Override
        public int read(byte[] buffer, int offset, int length) throws IOException {
            int size = stream.read(buffer, offset, length);
            if (size > 0) count(size);
            return size;
        }

        private void count(int size) throws IOException {
            read += size;
            if (read > MAX_BODY) throw new IOException("Request body is over " + MAX_BODY + " bytes");
        }

        @Override
        public boolean isFinished() {
            return stream.isFinished();
        }

        @Override
        public boolean isReady() {
            return stream.isReady();
        }

        @Override
        public void setReadListener(ReadListener listener) {
            stream.setReadListener(listener);
        }
    }
}
