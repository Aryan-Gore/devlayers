package com.componentlibrary.repository;

import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.CodeBundle;
import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentStatus;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.context.ActiveProfiles;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@ActiveProfiles("test")
class ComponentPersistenceTest {

    @Autowired ComponentRepository components;
    @Autowired CategoryRepository categories;
    @Autowired EntityManager em;

    private Component build(String slug, String externalId) {
        Category category = categories.findBySlug("cards").orElseThrow();
        Component component = new Component();
        component.setExternalId(externalId);
        component.setSlug(slug);
        component.setName("Name " + slug);
        component.setDescription("A description that is long enough for the test.");
        component.setCategory(category);
        component.setAuthorName("DevLayers");
        component.setLicense("MIT");
        component.setPreviewType("card");
        component.addFramework("HTML");
        component.addFramework("React");
        component.addTag("one");
        component.addTag("two");
        component.addCode(CodeBundle.VANILLA).setHtmlCode("<p></p>");
        component.addCode(CodeBundle.REACT).setSourceCode("export default 1");
        return component;
    }

    @Test
    void migrationsCreateTheCategories() {
        assertEquals(12, categories.count());
    }

    @Test
    void savesAComponentWithItsChildRowsAndTimestamps() {
        Component saved = components.saveAndFlush(build("one-card", "t-1"));
        em.clear();

        Component loaded = components.findById(saved.getId()).orElseThrow();
        assertEquals(2, loaded.getFrameworks().size());
        assertEquals(2, loaded.getTags().size());
        assertEquals(2, loaded.getCodes().size());
        assertEquals("cards", loaded.getCategory().getSlug());
        assertEquals(ComponentStatus.PUBLISHED, loaded.getStatus());
        assertTrue(loaded.getCreatedAt() != null && loaded.getUpdatedAt() != null);
    }

    @Test
    void deletingAComponentRemovesItsChildren() {
        Component saved = components.saveAndFlush(build("two-card", "t-2"));
        em.clear();
        components.deleteById(saved.getId());
        em.flush();
        long orphans = ((Number) em.createQuery("select count(t) from ComponentTag t where t.component.id = :id")
                .setParameter("id", saved.getId()).getSingleResult()).longValue();
        assertEquals(0, orphans);
    }

    @Test
    void slugAndExternalIdMustBeUnique() {
        components.saveAndFlush(build("three-card", "t-3"));
        assertThrows(DataIntegrityViolationException.class, () -> components.saveAndFlush(build("three-card", "t-4")));
    }

    @Test
    void duplicateExternalIdIsRejectedToo() {
        components.saveAndFlush(build("four-card", "t-5"));
        assertThrows(DataIntegrityViolationException.class, () -> components.saveAndFlush(build("five-card", "t-5")));
    }
}
