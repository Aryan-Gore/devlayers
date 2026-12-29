package com.componentlibrary.config;

import com.componentlibrary.repository.UserRepository;
import com.componentlibrary.security.AuthSettings;
import com.componentlibrary.security.ClientHeaderInterceptor;
import com.componentlibrary.security.JwtService;
import com.componentlibrary.security.JwtUserConverter;
import com.componentlibrary.security.RestAuthHandlers;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * Who may call what. The API is stateless: there is no server session and no CSRF token, because the only
 * credential a request carries is an Authorization header (access token) that a cross-site page cannot add.
 * The refresh cookie is a separate, narrowly scoped mechanism (see AuthCookies and ClientHeaderInterceptor).
 *
 * The rules below are the FIRST layer and are deny-by-default: a URL that is not listed is refused. Controllers
 * add a second layer with @PreAuthorize, and the services check ownership as a third. The role always comes from
 * the database (JwtUserConverter), never from the token or from anything the browser sends.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    /** Read-only public pages of the site: the catalog, categories, stats, health and public profiles. */
    private static final String[] PUBLIC_READS = {
            "/api/v1/components", "/api/v1/components/**",
            "/api/v1/categories", "/api/v1/categories/*",
            "/api/v1/stats", "/api/v1/health",
            "/api/v1/users/*",
            "/actuator/health", "/actuator/health/**", "/actuator/info",
            "/v3/api-docs", "/v3/api-docs/**", "/swagger-ui.html", "/swagger-ui/**"
    };

    /** Anyone may call these without a session (each one is rate limited inside AuthService). */
    private static final String[] PUBLIC_AUTH_POSTS = {
            "/api/v1/auth/register", "/api/v1/auth/login", "/api/v1/auth/refresh", "/api/v1/auth/logout",
            "/api/v1/auth/verify-email", "/api/v1/auth/resend-verification",
            "/api/v1/auth/forgot-password", "/api/v1/auth/reset-password"
    };

    @Bean
    public PasswordEncoder passwordEncoder(AuthSettings settings) {
        return new BCryptPasswordEncoder(settings.bcryptStrength());
    }

    @Bean
    public JwtDecoder jwtDecoder(JwtService jwt) {
        return jwt.decoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, JwtDecoder jwtDecoder, UserRepository users,
                                                   RestAuthHandlers handlers,
                                                   CorsConfigurationSource corsConfigurationSource) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                // Spring's default "no-store on everything" would stop the public catalog from being cached and
                // ETag-validated; SecurityHeadersFilter sets no-store on the private endpoints instead.
                .headers(headers -> headers.cacheControl(cache -> cache.disable()))
                .exceptionHandling(errors -> errors.authenticationEntryPoint(handlers).accessDeniedHandler(handlers))
                .oauth2ResourceServer(resource -> resource
                        .jwt(jwt -> jwt.decoder(jwtDecoder).jwtAuthenticationConverter(new JwtUserConverter(users)))
                        .authenticationEntryPoint(handlers)
                        .accessDeniedHandler(handlers))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()      // CORS preflight carries no credentials
                        .requestMatchers("/error").permitAll()
                        // sign-in, registration, token refresh, email and password flows
                        .requestMatchers(HttpMethod.POST, PUBLIC_AUTH_POSTS).permitAll()
                        .requestMatchers("/api/v1/auth/**").authenticated()          // me, change-password, logout-all
                        // operator import: guarded by its own shared secret, switched off unless configured
                        .requestMatchers(HttpMethod.POST, "/api/v1/admin/components/import").permitAll()
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        .requestMatchers("/api/v1/moderation/**").hasAnyRole("MODERATOR", "ADMIN")
                        .requestMatchers("/api/v1/dashboard/**", "/api/v1/users/me", "/api/v1/users/me/**").authenticated()
                        // contributions: reads are decided inside the service (owner, or the legacy tracking token)
                        .requestMatchers(HttpMethod.GET, "/api/v1/submissions/*", "/api/v1/submissions/*/status",
                                "/api/v1/submissions/*/history").permitAll()
                        .requestMatchers("/api/v1/submissions", "/api/v1/submissions/**").authenticated()
                        .requestMatchers(HttpMethod.GET, PUBLIC_READS).permitAll()
                        .requestMatchers(HttpMethod.HEAD, PUBLIC_READS).permitAll()
                        .anyRequest().denyAll());
        return http.build();
    }

    /**
     * Only the configured frontend origins may call the API from a browser. Credentials (the refresh cookie) are
     * allowed ONLY on /api/v1/auth/**; everything else is called with an Authorization header and no cookies.
     * The operator import (Studio -> Export -> "Submit to the catalog") is the one route that sends X-Admin-Token
     * instead; it gets its own narrow rule so that header is not accepted anywhere else.
     */
    @Bean
    public CorsConfigurationSource corsConfigurationSource(AuthSettings settings) {
        List<String> origins = List.copyOf(settings.allowedOrigins());

        CorsConfiguration auth = new CorsConfiguration();
        auth.setAllowedOrigins(origins);
        auth.setAllowedMethods(List.of("GET", "POST", "OPTIONS"));
        auth.setAllowedHeaders(List.of("Content-Type", "Authorization", ClientHeaderInterceptor.HEADER));
        auth.setExposedHeaders(List.of("Retry-After"));
        auth.setAllowCredentials(true);
        auth.setMaxAge(3600L);

        CorsConfiguration operatorImport = new CorsConfiguration();
        operatorImport.setAllowedOrigins(origins);
        operatorImport.setAllowedMethods(List.of("POST", "OPTIONS"));
        operatorImport.setAllowedHeaders(List.of("Content-Type", "X-Admin-Token"));
        operatorImport.setAllowCredentials(false);
        operatorImport.setMaxAge(3600L);

        CorsConfiguration api = new CorsConfiguration();
        api.setAllowedOrigins(origins);
        api.setAllowedMethods(List.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        api.setAllowedHeaders(List.of("Content-Type", "Authorization", "X-Tracking-Token"));
        api.setExposedHeaders(List.of("Retry-After", "ETag"));
        api.setAllowCredentials(false);
        api.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/v1/admin/components/import", operatorImport);   // most specific first:
        source.registerCorsConfiguration("/api/v1/auth/**", auth);                              // the first match wins
        source.registerCorsConfiguration("/api/**", api);
        return source;
    }
}
