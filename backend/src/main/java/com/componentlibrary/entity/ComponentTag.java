package com.componentlibrary.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "component_tags")
public class ComponentTag {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "component_id", nullable = false)
    private Component component;

    @Column(name = "tag", nullable = false, length = 40)
    private String tag;

    protected ComponentTag() {
    }

    public ComponentTag(Component component, String tag) {
        this.component = component;
        this.tag = tag;
    }

    public Long getId() { return id; }
    public Component getComponent() { return component; }
    public String getTag() { return tag; }
}
