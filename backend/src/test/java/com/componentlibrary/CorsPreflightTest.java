package com.componentlibrary;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * What a browser is told when it asks permission (the CORS "preflight") before a cross-origin call. Requests sent
 * without an Origin header skip CORS completely, so no other test would notice a header or an origin that a real
 * browser refuses, for example the Studio's "Submit to the catalog" panel, which sends X-Admin-Token.
 */
class CorsPreflightTest extends ApiTestSupport {

    private static final String FRONTEND = "http://localhost:5173";   // listed in app.cors.allowed-origins for the tests
    private static final String STRANGER = "https://evil.example";

    private ResultActions preflight(String path, String method, String requestHeaders, String origin) throws Exception {
        var request = options(path)
                .header(HttpHeaders.ORIGIN, origin)
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, method);
        if (requestHeaders != null) {
            request = request.header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, requestHeaders);
        }
        return mvc.perform(request);
    }

    // ------------------------------------------------------------------ the operator import (X-Admin-Token)

    @Test
    void theFrontendMayAskToSendTheAdminTokenToTheOperatorImportAndNothingElseToThatRoute() throws Exception {
        MvcResult allowed = preflight(API + "/admin/components/import", "POST", "content-type,x-admin-token", FRONTEND)
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, FRONTEND))
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS))
                .andReturn();
        assertThat(allowed.getResponse().getHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS)).containsIgnoringCase("x-admin-token");

        // the rule is narrow: no session header, no other verb
        preflight(API + "/admin/components/import", "POST", "authorization", FRONTEND).andExpect(status().isForbidden());
        preflight(API + "/admin/components/import", "DELETE", "content-type", FRONTEND).andExpect(status().isForbidden());
    }

    @Test
    void theAdminTokenHeaderIsNotAcceptedOnAnyOtherRoute() throws Exception {
        for (String path : new String[] {"/users/me", "/admin/users", "/dashboard/overview", "/submissions"}) {
            preflight(API + path, "POST", "content-type,x-admin-token", FRONTEND)
                    .andExpect(status().isForbidden())
                    .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
        }
    }

    @Test
    void theRealImportRequestFromTheFrontendCarriesTheAllowOriginHeader() throws Exception {
        // not a preflight: the answer to the actual call must also name the origin, or the browser hides the response
        mvc.perform(post(API + "/admin/components/import")
                        .header(HttpHeaders.ORIGIN, FRONTEND)
                        .header("X-Admin-Token", "test-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, FRONTEND));
    }

    // ------------------------------------------------------------------ sessions: cookies only where they belong

    @Test
    void theRefreshCookieTravelsOnlyOnAuthRoutesAndOnlyForTheFrontend() throws Exception {
        preflight(API + "/auth/refresh", "POST", "content-type,x-devlayers-client", FRONTEND)
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, FRONTEND))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"));

        // everything else is called with an Authorization header and never with cookies
        preflight(API + "/admin/users/1/role", "PATCH", "authorization,content-type", FRONTEND)
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, FRONTEND))
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS));
        preflight(API + "/dashboard/favorites/cmp-001", "DELETE", "authorization", FRONTEND)
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS));
    }

    @Test
    void anOriginThatIsNotListedIsRefusedEverywhere() throws Exception {
        for (String path : new String[] {"/auth/refresh", "/auth/login", "/admin/components/import", "/users/me", "/components"}) {
            preflight(API + path, "POST", "content-type", STRANGER)
                    .andExpect(status().isForbidden())
                    .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN))
                    .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS));
        }
    }

    @Test
    void theSharedModeratorSecretHeaderOfPhase5IsNoLongerAcceptedAnywhere() throws Exception {
        // Phase 5 allowed a shared moderator secret in a header; Phase 6 uses roles, so no route accepts it any more
        for (String path : new String[] {"/moderation/submissions", "/moderation/submissions/abc/claim", "/auth/login"}) {
            preflight(API + path, "POST", "content-type,x-moderator-token", FRONTEND).andExpect(status().isForbidden());
        }
    }
}
