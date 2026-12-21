package com.componentlibrary.service;

import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.stereotype.Component;

/** Clears every catalog cache. Called after anything changes what the public catalog shows (e.g. publishing). */
@Component
public class CacheInvalidator {

    private final CacheManager cacheManager;

    public CacheInvalidator(CacheManager cacheManager) {
        this.cacheManager = cacheManager;
    }

    public void clearAll() {
        for (String name : cacheManager.getCacheNames()) {
            Cache cache = cacheManager.getCache(name);
            if (cache != null) {
                cache.clear();
            }
        }
    }
}
