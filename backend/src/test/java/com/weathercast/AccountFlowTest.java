package com.weathercast;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Starts the whole app on a real PostgreSQL: migrations, security, JSON and database together. */
@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class AccountFlowTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16-alpine");

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper json;

    @Test
    void registersSavesAPlaceAndSignsIn() throws Exception {
        String token = body(send(post("/auth/register"),
                "{\"username\":\"flow\",\"email\":\"flow@example.com\",\"password\":\"long enough\"}"))
                .path("token").asString();

        mvc.perform(get("/health")).andExpect(status().isOk());
        mvc.perform(get("/favourites")).andExpect(status().isUnauthorized());

        long id = body(send(post("/favourites").header("Authorization", "Bearer " + token),
                "{\"city\":\"Oslo\",\"countryCode\":\"NO\",\"latitude\":59.91,\"longitude\":10.75}"))
                .path("id").asLong();
        mvc.perform(get("/favourites").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].city").value("Oslo"))
                .andExpect(jsonPath("$[0].latitude").value(59.91));
        mvc.perform(post("/favourites").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"countryCode\":\"NO\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(delete("/favourites/" + id).header("Authorization", "Bearer " + token))
                .andExpect(status().is2xxSuccessful());

        send(post("/auth/login"), "{\"usernameOrEmail\":\"flow\",\"password\":\"long enough\"}");
        mvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usernameOrEmail\":\"flow\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void changingThePasswordSignsOutOtherDevices() throws Exception {
        String old = body(send(post("/auth/register"),
                "{\"username\":\"mover\",\"email\":\"mover@example.com\",\"password\":\"long enough\"}"))
                .path("token").asString();
        String fresh = body(send(post("/user/change-password").header("Authorization", "Bearer " + old),
                "{\"currentPassword\":\"long enough\",\"newPassword\":\"even longer\"}")).path("token").asString();
        mvc.perform(get("/favourites").header("Authorization", "Bearer " + old)).andExpect(status().isUnauthorized());
        mvc.perform(get("/favourites").header("Authorization", "Bearer " + fresh)).andExpect(status().isOk());

        // Signed in or not, nobody can spend the OpenWeatherMap allowance
        for (String path : List.of("/weather/city?city=Oslo", "/dashboard", "/dashboard/search?q=Oslo")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
            mvc.perform(get(path).header("Authorization", "Bearer " + fresh)).andExpect(status().isForbidden());
        }
        mvc.perform(get("/dashboard/preferences").header("Authorization", "Bearer " + fresh)).andExpect(status().isOk());
    }

    @Test
    void guessingAPasswordGetsStopped() throws Exception {
        send(post("/auth/register").header("CF-Connecting-IP", "192.0.2.1"),
                "{\"username\":\"target\",\"email\":\"target@example.com\",\"password\":\"long enough\"}");
        String wrong = "{\"usernameOrEmail\":\"target\",\"password\":\"guess\"}";
        // From a new address every time
        for (int i = 0; i < 20; i++) {
            mvc.perform(post("/auth/login").header("CF-Connecting-IP", "198.51.100." + i)
                    .contentType(MediaType.APPLICATION_JSON).content(wrong)).andExpect(status().isUnauthorized());
        }
        mvc.perform(post("/auth/login").header("CF-Connecting-IP", "203.0.113.9")
                .contentType(MediaType.APPLICATION_JSON).content(wrong)).andExpect(status().isTooManyRequests());
    }

    @Test
    void impossibleInputIsRefused() throws Exception {
        for (String bad : List.of("{\"username\":\"a@b.c\",\"email\":\"x@example.com\",\"password\":\"long enough\"}",
                "{\"username\":\"" + "x".repeat(60) + "\",\"email\":\"x@example.com\",\"password\":\"long enough\"}")) {
            mvc.perform(post("/auth/register").contentType(MediaType.APPLICATION_JSON).content(bad))
                    .andExpect(status().isBadRequest());
        }
    }

    private String send(MockHttpServletRequestBuilder request, String content) throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(content))
                .andExpect(status().is2xxSuccessful())
                .andReturn().getResponse().getContentAsString();
    }

    private JsonNode body(String content) {
        return json.readTree(content);
    }
}
