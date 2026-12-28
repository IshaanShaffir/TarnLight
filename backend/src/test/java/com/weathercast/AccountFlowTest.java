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

    private String send(MockHttpServletRequestBuilder request, String content) throws Exception {
        return mvc.perform(request.contentType(MediaType.APPLICATION_JSON).content(content))
                .andExpect(status().is2xxSuccessful())
                .andReturn().getResponse().getContentAsString();
    }

    private JsonNode body(String content) {
        return json.readTree(content);
    }
}
