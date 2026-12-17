package com.componentlibrary;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** With no ADMIN_IMPORT_TOKEN configured the write route behaves as if it did not exist. */
@SpringBootTest(properties = "app.admin.import-token=")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AdminImportDisabledTest {

    @Autowired
    MockMvc mvc;

    @Test
    void adminImportIsHiddenWhenNoTokenIsConfigured() throws Exception {
        mvc.perform(post("/api/v1/admin/components/import")
                        .header("X-Admin-Token", "anything")
                        .contentType("application/json").content("{}"))
                .andExpect(status().isNotFound());
    }
}
