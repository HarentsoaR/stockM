package com.store.management.config;

import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** REST API documentation (springdoc). Live docs: /swagger-ui/index.html. */
@Configuration
@SecurityScheme(
        name = "sessionCookie",
        type = SecuritySchemeType.APIKEY,
        in = io.swagger.v3.oas.annotations.enums.SecuritySchemeIn.COOKIE,
        paramName = "JSESSIONID")
public class OpenApiConfig {

    @Bean
    public OpenAPI clothesManagementOpenApi() {
        return new OpenAPI().info(new Info()
                .title("Clothes Management API")
                .version("v1")
                .description("""
                        REST API of the clothes management backend (/api/v1).
                        Authentication: HTTP session cookie. Login flow:
                        GET /api/v1/auth/csrf → POST /api/v1/auth/login
                        (cookie XSRF-TOKEN + header X-XSRF-TOKEN for all mutating calls).
                        """));
    }
}
