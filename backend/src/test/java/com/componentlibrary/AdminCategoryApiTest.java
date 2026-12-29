package com.componentlibrary;

import com.componentlibrary.entity.AuditLog;
import com.componentlibrary.entity.Category;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Category administration: create, rename, disable, delete, and what each does to the public site. */
class AdminCategoryApiTest extends SubmissionSupport {

    private static final String CATEGORIES = API + "/admin/categories";

    private String rootToken;
    private String annToken;
    private String miaToken;

    @BeforeEach
    void people() {
        rootToken = tokenFor(administrator("root"));
        annToken = tokenFor(member("ann"));
        miaToken = tokenFor(moderator("mia"));
    }

    private JsonNode create(String name, String description) throws Exception {
        ObjectNode body = json.createObjectNode().put("name", name);
        if (description != null) {
            body.put("description", description);
        }
        return read(postAs(CATEGORIES, rootToken, body).andExpect(status().isCreated()));
    }

    private JsonNode find(String slug) throws Exception {
        for (JsonNode category : read(getAs(CATEGORIES, rootToken).andExpect(status().isOk()))) {
            if (slug.equals(category.path("slug").asText())) {
                return category;
            }
        }
        return null;
    }

    private List<String> publicSlugs() throws Exception {
        List<String> slugs = new ArrayList<>();
        for (JsonNode category : read(mvc.perform(get(API + "/categories")).andExpect(status().isOk()))) {
            slugs.add(category.path("slug").asText());
        }
        return slugs;
    }

    // ------------------------------------------------------------------ listing

    @Test
    void theListHasEveryCategoryWithUsageCountsSortedByName() throws Exception {
        submitOk(annToken, submission("counted-one"));   // category "Forms"
        JsonNode all = read(getAs(CATEGORIES, rootToken).andExpect(status().isOk()));

        assertThat(all).hasSize(12);
        List<String> names = all.findValuesAsText("name");
        assertThat(names).isSortedAccordingTo(String.CASE_INSENSITIVE_ORDER);
        JsonNode forms = find("forms");
        Category stored = categories.findBySlug("forms").orElseThrow();
        assertThat(forms.path("id").asLong()).isEqualTo(stored.getId());
        assertThat(forms.path("enabled").asBoolean()).isTrue();
        assertThat(forms.path("components").asLong()).isEqualTo(components.countByCategory_Id(stored.getId()));
        assertThat(forms.path("submissions").asLong()).isEqualTo(1);
    }

    // ------------------------------------------------------------------ creating

    @Test
    void creatingGeneratesTheSlugAndShowsUpOnThePublicSiteAtOnce() throws Exception {
        assertThat(publicSlugs()).doesNotContain("data-tables");   // also warms the public cache

        postAs(CATEGORIES, rootToken, "{\"name\":\"  Data   Tables \",\"description\":\" Grids and lists \"}")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Data Tables"))
                .andExpect(jsonPath("$.slug").value("data-tables"))
                .andExpect(jsonPath("$.description").value("Grids and lists"))
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.components").value(0))
                .andExpect(jsonPath("$.submissions").value(0));

        assertThat(publicSlugs()).contains("data-tables");
        List<AuditLog> entries = audits("CATEGORY_CREATED");
        assertThat(entries).hasSize(1);
        assertThat(entries.get(0).getDetails()).isEqualTo("Data Tables");
    }

    @Test
    void aNewCategoryAcceptsSubmissionsAtOnce() throws Exception {
        create("Charts", "Graphs");

        ObjectNode body = submission("chart-one");
        body.put("category", "charts");   // matched without caring about case
        submit(annToken, body).andExpect(status().isCreated());
        assertThat(find("charts").path("submissions").asLong()).isEqualTo(1);
    }

    @Test
    void duplicateNamesAndSlugsAreConflicts() throws Exception {
        postAs(CATEGORIES, rootToken, Map.of("name", "buttons")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("already exists")));
        // a different name that makes the same slug
        postAs(CATEGORIES, rootToken, Map.of("name", "Background  Effects!")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("background-effects")));

        assertThat(categories.count()).isEqualTo(12);
    }

    @Test
    void theNameAndDescriptionAreValidated() throws Exception {
        postAs(CATEGORIES, rootToken, Map.of("name", "")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("name: must be 2 to 60 characters")));
        postAs(CATEGORIES, rootToken, Map.of("name", "x".repeat(61))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("name: must be 2 to 60 characters")));
        postAs(CATEGORIES, rootToken, Map.of("name", "!!!")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("name: must contain letters or digits")));
        postAs(CATEGORIES, rootToken, Map.of("name", "Fine name", "description", "d".repeat(256)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("description: at most 255 characters")));
        postAs(CATEGORIES, rootToken, "{}").andExpect(status().isBadRequest());

        assertThat(categories.count()).isEqualTo(12);
    }

    // ------------------------------------------------------------------ editing

    @Test
    void editingChangesTheNameAndDescriptionButNeverTheSlug() throws Exception {
        long id = create("Data Tables", "Grids").path("id").asLong();

        putAs(CATEGORIES + "/" + id, rootToken, Map.of("name", "Data Grids", "description", "Rows and columns"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Data Grids"))
                .andExpect(jsonPath("$.slug").value("data-tables"))
                .andExpect(jsonPath("$.description").value("Rows and columns"))
                .andExpect(jsonPath("$.enabled").value(true));   // `enabled` was not sent: unchanged

        List<AuditLog> entries = audits("CATEGORY_UPDATED");
        assertThat(entries).hasSize(1);
        assertThat(entries.get(0).getDetails()).contains("name 'Data Tables' -> 'Data Grids'").contains("description changed");
    }

    @Test
    void aCategoryMayBeRenamedToADifferentCaseOfItsOwnNameButNotToAnotherCategorys() throws Exception {
        long id = create("Data Tables", null).path("id").asLong();

        putAs(CATEGORIES + "/" + id, rootToken, Map.of("name", "DATA TABLES")).andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("DATA TABLES"));
        putAs(CATEGORIES + "/" + id, rootToken, Map.of("name", "forms")).andExpect(status().isConflict());

        assertThat(categories.findById(id).orElseThrow().getName()).isEqualTo("DATA TABLES");
    }

    @Test
    void anUnchangedEditWritesNoAuditEntry() throws Exception {
        JsonNode created = create("Data Tables", "Grids");

        putAs(CATEGORIES + "/" + created.path("id").asLong(), rootToken, Map.of("name", "Data Tables", "description", "Grids"))
                .andExpect(status().isOk());

        assertThat(audits("CATEGORY_UPDATED")).isEmpty();
    }

    @Test
    void disablingHidesACategoryFromThePublicSiteAndFromNewSubmissionsButKeepsItsComponents() throws Exception {
        long formsId = find("forms").path("id").asLong();
        assertThat(publicSlugs()).contains("forms");
        mvc.perform(get(API + "/categories/forms")).andExpect(status().isOk());
        mvc.perform(get(API + "/components")).andExpect(jsonPath("$.pagination.totalItems").value(6));

        putAs(CATEGORIES + "/" + formsId, rootToken, Map.of("name", "Forms", "description", "Inputs, switches and validation",
                "enabled", false)).andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false));

        assertThat(publicSlugs()).doesNotContain("forms").hasSize(11);
        mvc.perform(get(API + "/categories/forms")).andExpect(status().isNotFound());
        submit(annToken, submission("into-disabled")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(containsString("category"))));
        mvc.perform(get(API + "/components")).andExpect(jsonPath("$.pagination.totalItems").value(6));
        assertThat(audits("CATEGORY_UPDATED").get(0).getDetails()).isEqualTo("disabled");

        putAs(CATEGORIES + "/" + formsId, rootToken, Map.of("name", "Forms", "description", "Inputs, switches and validation",
                "enabled", true)).andExpect(status().isOk());
        assertThat(publicSlugs()).contains("forms");
        submit(annToken, submission("into-enabled-again")).andExpect(status().isCreated());
    }

    @Test
    void theModerationQueueWarnsAboutADisabledCategory() throws Exception {
        String id = idOf(submitOk(annToken, submission("will-be-disabled")));
        putAs(CATEGORIES + "/" + find("forms").path("id").asLong(), rootToken,
                Map.of("name", "Forms", "enabled", false)).andExpect(status().isOk());

        getAs(MODERATION + "/" + id, miaToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.warnings[*]", hasItem(containsString("is disabled"))));
    }

    @Test
    void unknownCategoriesAreNotFound() throws Exception {
        putAs(CATEGORIES + "/9999999", rootToken, Map.of("name", "Whatever")).andExpect(status().isNotFound());
        deleteAs(CATEGORIES + "/9999999", rootToken).andExpect(status().isNotFound());
    }

    // ------------------------------------------------------------------ deleting

    @Test
    void aCategoryUsedByComponentsCannotBeDeleted() throws Exception {
        long cardsId = find("cards").path("id").asLong();   // has two published fixture components

        deleteAs(CATEGORIES + "/" + cardsId, rootToken).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("2 component(s)")))
                .andExpect(jsonPath("$.message", containsString("Disable it instead")));

        assertThat(categories.findById(cardsId)).isPresent();
    }

    @Test
    void aCategoryUsedOnlyBySubmissionsCannotBeDeletedEither() throws Exception {
        long id = create("Charts", null).path("id").asLong();
        ObjectNode body = submission("chart-two");
        body.put("category", "Charts");
        submitOk(annToken, body);

        deleteAs(CATEGORIES + "/" + id, rootToken).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("1 submission(s)")));

        assertThat(categories.findById(id)).isPresent();
    }

    @Test
    void anUnusedCategoryCanBeDeletedAndDisappearsEverywhere() throws Exception {
        long id = create("Charts", null).path("id").asLong();
        assertThat(publicSlugs()).contains("charts");

        deleteAs(CATEGORIES + "/" + id, rootToken).andExpect(status().isNoContent());

        assertThat(categories.findById(id)).isEmpty();
        assertThat(publicSlugs()).doesNotContain("charts");
        assertThat(find("charts")).isNull();
        assertThat(audits("CATEGORY_DELETED")).hasSize(1);
        assertThat(audits("CATEGORY_DELETED").get(0).getDetails()).isEqualTo("Charts");
    }

    // ------------------------------------------------------------------ who may do it

    @Test
    void onlyAdministratorsManageCategories() throws Exception {
        long id = find("forms").path("id").asLong();
        for (String token : new String[]{annToken, miaToken}) {
            getAs(CATEGORIES, token).andExpect(status().isForbidden());
            postAs(CATEGORIES, token, Map.of("name", "Sneaky")).andExpect(status().isForbidden());
            putAs(CATEGORIES + "/" + id, token, Map.of("name", "Renamed", "enabled", false)).andExpect(status().isForbidden());
            deleteAs(CATEGORIES + "/" + id, token).andExpect(status().isForbidden());
        }
        getAs(CATEGORIES, null).andExpect(status().isUnauthorized());
        postAs(CATEGORIES, null, Map.of("name", "Sneaky")).andExpect(status().isUnauthorized());

        assertThat(categories.count()).isEqualTo(12);
        assertThat(categories.findById(id).orElseThrow().getName()).isEqualTo("Forms");
        assertThat(categories.findById(id).orElseThrow().isEnabled()).isTrue();
        mvc.perform(get(API + "/categories")).andExpect(jsonPath("$[*].name", not(hasItem("Sneaky"))));
    }
}
