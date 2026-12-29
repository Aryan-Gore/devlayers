package com.componentlibrary;

import org.junit.jupiter.api.Test;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ComponentApiTest extends ApiTestSupport {

    // ---------- list, pagination ----------

    @Test
    void listReturnsAllPublishedComponentsSortedByPopularity() throws Exception {
        mvc.perform(get(API + "/components"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(6)))
                .andExpect(jsonPath("$.data[0].slug").value("primary-button"))
                .andExpect(jsonPath("$.pagination.totalItems").value(6))
                .andExpect(jsonPath("$.pagination.currentPage").value(1))
                .andExpect(jsonPath("$.pagination.page").value(0))
                .andExpect(jsonPath("$.pagination.pageSize").value(12))
                .andExpect(jsonPath("$.pagination.totalPages").value(1))
                .andExpect(jsonPath("$.pagination.hasNextPage").value(false))
                .andExpect(jsonPath("$.pagination.hasPreviousPage").value(false));
    }

    @Test
    void paginationIsDoneByTheDatabase() throws Exception {
        mvc.perform(get(API + "/components").param("size", "2").param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[*].slug", contains("data-table", "ghost-button")))
                .andExpect(jsonPath("$.pagination.page").value(1))
                .andExpect(jsonPath("$.pagination.currentPage").value(2))
                .andExpect(jsonPath("$.pagination.totalItems").value(6))
                .andExpect(jsonPath("$.pagination.totalPages").value(3))
                .andExpect(jsonPath("$.pagination.hasNextPage").value(true))
                .andExpect(jsonPath("$.pagination.hasPreviousPage").value(true));
    }

    @Test
    void pageBeyondTheEndIsEmptyButKeepsTheTotals() throws Exception {
        mvc.perform(get(API + "/components").param("page", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", empty()))
                .andExpect(jsonPath("$.pagination.totalItems").value(6));
    }

    @Test
    void pageSizeIsCapped() throws Exception {
        mvc.perform(get(API + "/components").param("size", "1000"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.pageSize").value(100));
    }

    @Test
    void invalidPaginationIsRejected() throws Exception {
        mvc.perform(get(API + "/components").param("page", "-1")).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/components").param("size", "0")).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/components").param("page", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Invalid value for parameter 'page'"));
    }

    // ---------- search ----------

    @Test
    void searchMatchesNameDescriptionTagsAndCategory() throws Exception {
        mvc.perform(get(API + "/components").param("search", "glass"))
                .andExpect(jsonPath("$.data[*].slug", contains("glass-card")));
        mvc.perform(get(API + "/components").param("search", "modern"))
                .andExpect(jsonPath("$.pagination.totalItems").value(2));
        mvc.perform(get(API + "/components").param("search", "loaders"))
                .andExpect(jsonPath("$.data[*].slug", contains("spinner-loader")));
    }

    @Test
    void searchTermsAreCombinedWithAnd() throws Exception {
        mvc.perform(get(API + "/components").param("search", "button primary"))
                .andExpect(jsonPath("$.data[*].slug", contains("primary-button")));
        mvc.perform(get(API + "/components").param("search", "button glass"))
                .andExpect(jsonPath("$.pagination.totalItems").value(0));
    }

    @Test
    void searchUnderstandsFrameworkAliases() throws Exception {
        mvc.perform(get(API + "/components").param("search", "js"))
                .andExpect(jsonPath("$.data[*].slug", containsInAnyOrder("primary-button", "pricing-card", "data-table")));
        mvc.perform(get(API + "/components").param("search", "jsx"))
                .andExpect(jsonPath("$.data[*].slug", containsInAnyOrder("glass-card", "pricing-card")));
    }

    @Test
    void searchWildcardsAreTreatedAsLiteralText() throws Exception {
        mvc.perform(get(API + "/components").param("search", "%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.totalItems").value(0));
        mvc.perform(get(API + "/components").param("search", "_"))
                .andExpect(jsonPath("$.pagination.totalItems").value(0));
    }

    @Test
    void searchWithNoMatchReturnsAnEmptyPage() throws Exception {
        mvc.perform(get(API + "/components").param("search", "zzzzzz"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", empty()))
                .andExpect(jsonPath("$.pagination.totalItems").value(0))
                .andExpect(jsonPath("$.pagination.totalPages").value(0))
                .andExpect(jsonPath("$.pagination.hasNextPage").value(false));
    }

    @Test
    void overlongSearchIsRejected() throws Exception {
        mvc.perform(get(API + "/components").param("search", "x".repeat(101)))
                .andExpect(status().isBadRequest());
    }

    // ---------- filters ----------

    @Test
    void categoryFilterAcceptsNameOrSlugIgnoringCase() throws Exception {
        mvc.perform(get(API + "/components").param("category", "Cards"))
                .andExpect(jsonPath("$.pagination.totalItems").value(2));
        mvc.perform(get(API + "/components").param("category", "cards"))
                .andExpect(jsonPath("$.pagination.totalItems").value(2));
        mvc.perform(get(API + "/components").param("category", "advanced-components"))
                .andExpect(jsonPath("$.data[*].slug", contains("data-table")));
        mvc.perform(get(API + "/components").param("category", "Nope"))
                .andExpect(jsonPath("$.pagination.totalItems").value(0));
    }

    @Test
    void frameworkFilterRequiresEverySelectedFramework() throws Exception {
        mvc.perform(get(API + "/components").param("framework", "React"))
                .andExpect(jsonPath("$.pagination.totalItems").value(2));
        mvc.perform(get(API + "/components").param("framework", "React").param("framework", "JavaScript"))
                .andExpect(jsonPath("$.data[*].slug", contains("pricing-card")));
        mvc.perform(get(API + "/components").param("framework", "react,javascript"))
                .andExpect(jsonPath("$.data[*].slug", contains("pricing-card")));
    }

    @Test
    void unknownFrameworkIsRejected() throws Exception {
        mvc.perform(get(API + "/components").param("framework", "Vue")).andExpect(status().isBadRequest());
    }

    @Test
    void tagFilterRequiresEverySelectedTag() throws Exception {
        mvc.perform(get(API + "/components").param("tags", "modern"))
                .andExpect(jsonPath("$.pagination.totalItems").value(2));
        mvc.perform(get(API + "/components").param("tags", "modern,glass"))
                .andExpect(jsonPath("$.data[*].slug", contains("glass-card")));
        mvc.perform(get(API + "/components").param("tags", "modern").param("tags", "glass"))
                .andExpect(jsonPath("$.data[*].slug", contains("glass-card")));
    }

    @Test
    void featuredAndIdFilters() throws Exception {
        mvc.perform(get(API + "/components").param("featured", "true"))
                .andExpect(jsonPath("$.data[*].slug", contains("primary-button", "glass-card")));
        mvc.perform(get(API + "/components").param("featured", "false"))
                .andExpect(jsonPath("$.pagination.totalItems").value(4));
        mvc.perform(get(API + "/components").param("ids", "cmp-001,cmp-003"))
                .andExpect(jsonPath("$.data[*].id", containsInAnyOrder("cmp-001", "cmp-003")));
    }

    @Test
    void combinedFiltersNarrowTheResult() throws Exception {
        mvc.perform(get(API + "/components")
                        .param("category", "Cards").param("framework", "React").param("tags", "modern")
                        .param("search", "pricing"))
                .andExpect(jsonPath("$.data[*].slug", contains("pricing-card")))
                .andExpect(jsonPath("$.pagination.totalItems").value(1));
        mvc.perform(get(API + "/components").param("category", "Buttons").param("framework", "React"))
                .andExpect(jsonPath("$.pagination.totalItems").value(0));
    }

    // ---------- sorting ----------

    @Test
    void sortingByNameCreatedAtAndPopularity() throws Exception {
        mvc.perform(get(API + "/components").param("sort", "name").param("direction", "asc"))
                .andExpect(jsonPath("$.data[0].slug").value("data-table"))
                .andExpect(jsonPath("$.data[5].slug").value("spinner-loader"));
        mvc.perform(get(API + "/components").param("sort", "createdAt").param("direction", "desc"))
                .andExpect(jsonPath("$.data[0].slug").value("data-table"));
        mvc.perform(get(API + "/components").param("sort", "popularity,asc"))
                .andExpect(jsonPath("$.data[0].slug").value("spinner-loader"));
    }

    @Test
    void sortFieldsComeFromAnAllowList() throws Exception {
        mvc.perform(get(API + "/components").param("sort", "password")).andExpect(status().isBadRequest());
        mvc.perform(get(API + "/components").param("sort", "name").param("direction", "sideways"))
                .andExpect(status().isBadRequest());
    }

    // ---------- list vs detail payloads ----------

    @Test
    void listIsLeanByDefaultAndCarriesPreviewCodeOnRequest() throws Exception {
        mvc.perform(get(API + "/components"))
                .andExpect(jsonPath("$.data[0].code").doesNotExist());
        mvc.perform(get(API + "/components").param("includeCode", "true").param("category", "Cards").param("sort", "name"))
                .andExpect(jsonPath("$.data[0].code.html").exists())
                .andExpect(jsonPath("$.data[0].code.react").doesNotExist());
    }

    @Test
    void detailReturnsTheFrontendContractWithAllCode() throws Exception {
        mvc.perform(get(API + "/components/glass-card"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("cmp-003"))
                .andExpect(jsonPath("$.name").value("Glass Card"))
                .andExpect(jsonPath("$.category").value("Cards"))
                .andExpect(jsonPath("$.frameworks", contains("HTML", "CSS", "React")))
                .andExpect(jsonPath("$.tags", contains("glass", "modern")))
                .andExpect(jsonPath("$.author").value("DevLayers"))
                .andExpect(jsonPath("$.license").value("MIT"))
                .andExpect(jsonPath("$.previewType").value("card"))
                .andExpect(jsonPath("$.featured").value(true))
                .andExpect(jsonPath("$.popularity").value(700))
                .andExpect(jsonPath("$.createdAt").value("2026-03-10"))
                .andExpect(jsonPath("$.code.html").exists())
                .andExpect(jsonPath("$.code.css").exists())
                .andExpect(jsonPath("$.code.react").exists());
    }

    @Test
    void missingComponentGivesTheStandardErrorBody() throws Exception {
        mvc.perform(get(API + "/components/does-not-exist"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.error").value("Not Found"))
                .andExpect(jsonPath("$.message").value("Component not found"))
                .andExpect(jsonPath("$.path").value(API + "/components/does-not-exist"))
                .andExpect(jsonPath("$.timestamp").exists())
                .andExpect(jsonPath("$.trace").doesNotExist());
    }

    // ---------- featured / popular / recent / related ----------

    @Test
    void featuredPopularAndRecent() throws Exception {
        mvc.perform(get(API + "/components/featured"))
                .andExpect(jsonPath("$[*].slug", contains("primary-button", "glass-card")));
        mvc.perform(get(API + "/components/popular").param("limit", "3"))
                .andExpect(jsonPath("$[*].slug", contains("primary-button", "glass-card", "data-table")));
        mvc.perform(get(API + "/components/recent").param("limit", "2"))
                .andExpect(jsonPath("$[*].slug", contains("data-table", "spinner-loader")));
    }

    @Test
    void relatedRanksSameCategoryAndSharedTags() throws Exception {
        mvc.perform(get(API + "/components/primary-button/related"))
                .andExpect(jsonPath("$[0].slug").value("ghost-button"));
        mvc.perform(get(API + "/components/nope/related")).andExpect(status().isNotFound());
    }

    // ---------- categories, facets, stats ----------

    @Test
    void categoriesListHasCountsForEveryCategory() throws Exception {
        mvc.perform(get(API + "/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(12)))
                .andExpect(jsonPath("$[?(@.slug=='buttons')].count", hasItem(2)))
                .andExpect(jsonPath("$[?(@.slug=='tooltips')].count", hasItem(0)));
        mvc.perform(get(API + "/components/categories")).andExpect(jsonPath("$", hasSize(12)));
    }

    @Test
    void categoryBySlug() throws Exception {
        mvc.perform(get(API + "/categories/cards"))
                .andExpect(jsonPath("$.name").value("Cards"))
                .andExpect(jsonPath("$.count").value(2))
                .andExpect(jsonPath("$.popularity").value(1000));
        mvc.perform(get(API + "/categories/nope"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Category not found"));
    }

    @Test
    void aCategorySlugCalledListDoesNotCollideWithTheCachedList() throws Exception {
        mvc.perform(get(API + "/categories")).andExpect(status().isOk());
        mvc.perform(get(API + "/categories/list")).andExpect(status().isNotFound());
        mvc.perform(get(API + "/categories/all")).andExpect(status().isNotFound());
    }

    @Test
    void hugePageNumbersAreABadRequestNotAServerError() throws Exception {
        mvc.perform(get(API + "/components").param("page", "2000000000")).andExpect(status().isBadRequest());
    }

    @Test
    void facetsAndStats() throws Exception {
        mvc.perform(get(API + "/components/facets"))
                .andExpect(jsonPath("$.frameworks[?(@.name=='HTML')].count", hasItem(6)))
                .andExpect(jsonPath("$.frameworks[?(@.name=='React')].count", hasItem(2)))
                .andExpect(jsonPath("$.categories[?(@.name=='Cards')].count", hasItem(2)))
                .andExpect(jsonPath("$.tags[?(@.name=='modern')].count", hasItem(2)));
        mvc.perform(get(API + "/stats"))
                .andExpect(jsonPath("$.components").value(6))
                .andExpect(jsonPath("$.categories").value(4))
                .andExpect(jsonPath("$.frameworks").value(4))
                .andExpect(jsonPath("$.tags").value(10));
    }

    // ---------- health, read-only surface ----------

    @Test
    void healthReportsTheDatabase() throws Exception {
        mvc.perform(get(API + "/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.database").value("UP"));
    }

    @Test
    void thePublicApiHasNoWriteEndpoints() throws Exception {
        // Deny-by-default security: an anonymous write never reaches a controller (it is refused with 401),
        // and there is no write route behind it for anybody anyway.
        mvc.perform(post(API + "/components").contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(put(API + "/components/glass-card").contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete(API + "/components/glass-card")).andExpect(status().isUnauthorized());
        mvc.perform(get(API + "/components/glass-card")).andExpect(status().isOk());
    }

    @Test
    void unknownRoutesAreRefusedByDefaultWithTheStandardErrorBody() throws Exception {
        // Only URLs that are listed in SecurityConfig are reachable; everything else is denied, so an anonymous
        // caller cannot even tell which routes exist.
        mvc.perform(get(API + "/nothing-here"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.message", not("")));
    }
}
