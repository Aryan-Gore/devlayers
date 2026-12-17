package com.componentlibrary.config;

import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Configuration;

/**
 * Caches public catalog reads (details, featured/popular/recent, categories, facets, stats) in memory with
 * Caffeine (see spring.cache.caffeine.spec in application.yml). Every successful import clears all caches.
 * Search result pages are not cached: there are too many parameter combinations and the database handles them.
 */
@Configuration
@EnableCaching
public class CacheConfig {
}
