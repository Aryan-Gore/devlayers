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
@Table(name = "component_frameworks")
public class ComponentFramework {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "component_id", nullable = false)
    private Component component;

    @Column(name = "framework", nullable = false, length = 20)
    private String framework;

    protected ComponentFramework() {
    }

    public ComponentFramework(Component component, String framework) {
        this.component = component;
        this.framework = framework;
    }

    public Long getId() { return id; }
    public Component getComponent() { return component; }
    public String getFramework() { return framework; }
}
