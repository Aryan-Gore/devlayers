package com.componentlibrary;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Runs the real thing: MySQL 8, the Flyway migrations, Hibernate schema VALIDATION and the 31-component
 * seed. It is skipped automatically when Docker is not available.
 */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("mysqltest")
class MySqlContainerTest {

    @Container
    static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.0");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", MYSQL::getJdbcUrl);
        registry.add("spring.datasource.username", MYSQL::getUsername);
        registry.add("spring.datasource.password", MYSQL::getPassword);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        registry.add("app.seed.enabled", () -> "true");
    }

    @Autowired
    MockMvc mvc;

    @Test
    void seededCatalogIsServedFromMySql() throws Exception {
        mvc.perform(get("/api/v1/components").param("size", "50"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.totalItems").value(31));
        mvc.perform(get("/api/v1/components").param("search", "button").param("category", "Buttons"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/health")).andExpect(jsonPath("$.database").value("UP"));
    }
}
