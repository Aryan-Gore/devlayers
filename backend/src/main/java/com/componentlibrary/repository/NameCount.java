package com.componentlibrary.repository;

/** Projection for "name + how many" aggregate queries. */
public interface NameCount {
    String getName();

    long getTotal();
}
