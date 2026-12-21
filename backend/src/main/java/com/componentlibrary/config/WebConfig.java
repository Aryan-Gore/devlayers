package com.componentlibrary.config;

import com.componentlibrary.security.ModeratorAccessInterceptor;
import com.componentlibrary.security.SubmissionGuardInterceptor;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.filter.ShallowEtagHeaderFilter;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.io.IOException;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final AdminAccessInterceptor adminAccess;
    private final ModeratorAccessInterceptor moderatorAccess;
    private final SubmissionGuardInterceptor submissionGuard;

    public WebConfig(AdminAccessInterceptor adminAccess, ModeratorAccessInterceptor moderatorAccess,
                     SubmissionGuardInterceptor submissionGuard) {
        this.adminAccess = adminAccess;
        this.moderatorAccess = moderatorAccess;
        this.submissionGuard = submissionGuard;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(adminAccess).addPathPatterns("/api/v1/admin/**");
        registry.addInterceptor(moderatorAccess).addPathPatterns("/api/v1/moderation/**");
        registry.addInterceptor(submissionGuard).addPathPatterns("/api/v1/submissions/**");
    }

    /** ETag support so unchanged catalog responses can be answered with 304. */
    @Bean
    public ShallowEtagHeaderFilter shallowEtagHeaderFilter() {
        return new ShallowEtagHeaderFilter();
    }

    /** Basic hardening headers for every response. */
    @Bean
    public OncePerRequestFilter securityHeadersFilter() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                            FilterChain chain) throws ServletException, IOException {
                response.setHeader("X-Content-Type-Options", "nosniff");
                response.setHeader("Referrer-Policy", "no-referrer");
                response.setHeader("X-Frame-Options", "DENY");
                chain.doFilter(request, response);
            }
        };
    }
}
