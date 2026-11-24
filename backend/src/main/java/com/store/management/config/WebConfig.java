package com.store.management.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.concurrent.TimeUnit;

/**
 * Static hosting of the Angular SPA from Spring Boot (frontend-planning §13).
 *
 * <p>The Angular build output ({@code dist/frontend/browser/}) is copied into
 * this JAR under {@code classpath:/static/}. Spring serves it at {@code /}.
 * Deep links (e.g. {@code /history/123}) must survive a browser refresh:
 * every non-API, non-asset GET is forwarded to {@code index.html} and the
 * Angular router resolves the route client-side.
 *
 * <p>Cache policy: hashed assets (js/css/img) are immutable for a year;
 * {@code index.html} is never cached so the app always picks up new builds.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // Hashed build assets — safe to cache aggressively.
        // Each pattern needs its own location: Spring strips the pattern prefix,
        // so "/media/**" must resolve under classpath:/static/media/ (a single
        // classpath:/static/ location made every font return 404).
        registry.addResourceHandler("/static/**")
                .addResourceLocations("classpath:/static/")
                .setCacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).immutable());
        registry.addResourceHandler("/assets/**")
                .addResourceLocations("classpath:/static/assets/")
                .setCacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).immutable());
        registry.addResourceHandler("/media/**")
                .addResourceLocations("classpath:/static/media/")
                .setCacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).immutable());

        // Entry point — never cached, always the latest build.
        registry.addResourceHandler("/index.html")
                .addResourceLocations("classpath:/static/")
                .setCacheControl(CacheControl.noCache());
    }

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addViewController("/").setViewName("forward:/index.html");
        // SPA fallback: any path that is not the REST API, the OpenAPI docs,
        // the error endpoint or a static asset forwards to index.html.
        // Exclusion uses a negative lookahead on the first path segment AND
        // forbids a dot — otherwise /index.html itself would be forwarded
        // again and the request loops forever (StackOverflowError).
        // Static assets (main-ABC.js, styles.css, favicon.ico) all contain a
        // dot and are served as files, never as SPA routes.
        registry.addViewController("/{path:^(?!api|v3|swagger-ui|error|static|assets|media)[^\\.]*$}")
                .setViewName("forward:/index.html");
        registry.addViewController("/{path:^(?!api|v3|swagger-ui|error|static|assets|media)[^\\.]+}/**")
                .setViewName("forward:/index.html");
    }
}
