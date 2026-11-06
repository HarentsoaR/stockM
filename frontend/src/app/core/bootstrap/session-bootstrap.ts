import { inject } from '@angular/core';
import { provideAppInitializer } from '@angular/core';
import { SessionService } from '../services/session.service';

/**
 * App initializer: warms the XSRF-TOKEN cookie and restores any existing
 * JSESSIONID session before the router resolves deep links, so guards see
 * the real authentication state on the very first paint.
 */
export function provideSessionBootstrap() {
  return provideAppInitializer(async () => {
    await inject(SessionService).restore();
  });
}
