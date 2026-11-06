package com.store.management.users;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Controlled creation of the first administrator (Step 6): only runs when
 * the user table is empty and requires the external, non-versioned
 * ADMIN_BOOTSTRAP_PASSWORD environment variable. Never hardcodes
 * production credentials.
 */
@Component
public class AdminBootstrapper implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrapper.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final Environment environment;

    public AdminBootstrapper(UserRepository userRepository, PasswordEncoder passwordEncoder,
                             Environment environment) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.environment = environment;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (userRepository.count() > 0) {
            return;
        }
        String password = environment.getProperty(AdminBootstrapperEnv.ADMIN_BOOTSTRAP_PASSWORD);
        if (password == null || password.isBlank()) {
            throw new IllegalStateException(
                    "No user exists and ADMIN_BOOTSTRAP_PASSWORD is not set. "
                            + "Set ADMIN_BOOTSTRAP_PASSWORD in the environment for the first launch.");
        }
        if (password.length() < 10) {
            throw new IllegalStateException("ADMIN_BOOTSTRAP_PASSWORD must be at least 10 characters.");
        }
        String username = environment.getProperty("ADMIN_BOOTSTRAP_USERNAME", "admin");
        User admin = new User();
        admin.setUsername(username);
        admin.setDisplayName("Administrateur");
        admin.setRole(UserRole.ADMIN);
        admin.setEnabled(true);
        admin.setPasswordHash(passwordEncoder.encode(password));
        User saved = userRepository.save(admin);
        log.warn("Bootstrap: first administrator '{}' created. Change its password promptly.", saved.getUsername());
    }

    /** Environment variable names as constants, for reuse in compose/tests. */
    public static final class AdminBootstrapperEnv {
        public static final String ADMIN_BOOTSTRAP_PASSWORD = "ADMIN_BOOTSTRAP_PASSWORD";
        private AdminBootstrapperEnv() {}
    }
}
