package com.componentlibrary.config;

import com.componentlibrary.security.ClientHeaderInterceptor;
import com.componentlibrary.security.RequestSizeInterceptor;
import com.componentlibrary.security.SubmissionGuardInterceptor;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.web.filter.ShallowEtagHeaderFilter;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final AdminAccessInterceptor adminAccess;
    private final SubmissionGuardInterceptor submissionGuard;
    private final ClientHeaderInterceptor clientHeader;
    private final RequestSizeInterceptor requestSize;

    public WebConfig(AdminAccessInterceptor adminAccess, SubmissionGuardInterceptor submissionGuard,
                     ClientHeaderInterceptor clientHeader, RequestSizeInterceptor requestSize) {
        this.adminAccess = adminAccess;
        this.submissionGuard = submissionGuard;
        this.clientHeader = clientHeader;
        this.requestSize = requestSize;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        // Only the operator import uses the shared admin secret. Everything else under /api/v1/admin is the
        // role-based administration API (ADMIN accounts), which must NOT demand that header.
        registry.addInterceptor(adminAccess).addPathPatterns("/api/v1/admin/components/import");
        registry.addInterceptor(submissionGuard).addPathPatterns("/api/v1/submissions/**");
        // CSRF guard for the three endpoints that read or set the refresh cookie
        registry.addInterceptor(clientHeader).addPathPatterns("/api/v1/auth/login", "/api/v1/auth/refresh",
                "/api/v1/auth/logout");
        // small JSON bodies only (submissions and the operator import have their own, larger limits)
        registry.addInterceptor(requestSize)
                .addPathPatterns("/api/v1/auth/**", "/api/v1/users/**", "/api/v1/dashboard/**",
                        "/api/v1/moderation/**", "/api/v1/admin/**")
                .excludePathPatterns("/api/v1/admin/components/import");
    }

    /** ETag support so unchanged catalog responses can be answered with 304. */
    @Bean
    public ShallowEtagHeaderFilter shallowEtagHeaderFilter() {
        return new ShallowEtagHeaderFilter();
    }

    /** Hardening headers for every response. Registered ahead of the security filter chain, so 401/403 get them too. */
    @Bean
    public FilterRegistrationBean<SecurityHeadersFilter> securityHeadersFilter() {
        FilterRegistrationBean<SecurityHeadersFilter> registration = new FilterRegistrationBean<>(new SecurityHeadersFilter());
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 10);
        return registration;
    }
}
