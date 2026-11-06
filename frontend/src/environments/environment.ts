/**
 * Application-wide configuration.
 *
 * All requests are same-origin by design: the Angular dev server proxies
 * `/api` to the Spring Boot backend (see proxy.conf.json), and production
 * serves the built SPA from the same Embedded Tomcat port — so a relative
 * base URL works everywhere with cookie-based sessions.
 */
export const environment = {
  production: false,
  /** Base path of the REST API. */
  apiUrl: '/api/v1',
  /** App version shown in the footer of the login screen. */
  appVersion: '0.1.0',
} as const;

export default environment;
