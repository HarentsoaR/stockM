import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, throwError } from 'rxjs';
import { parseApiError } from '../services/api-error';
import { getErrorMessage } from '../services/error-messages';
import { AuthStore } from '../services/auth.store';
import { ConfigStore } from '../services/config.store';
import { ToastService } from '../services/toast.service';

/**
 * Context flag: set to true on requests the component handles itself
 * (e.g. the POS reacting to STOCK_CHANGED_WHILE_CHECKOUT, or form submissions
 * whose VALIDATION_FAILED errors bind to fields). Suppresses generic toasts.
 */
export const SILENT_ERROR = new HttpContextToken<boolean>(() => false);

export const apiErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const authStore = inject(AuthStore);
  const configStore = inject(ConfigStore);
  const toast = inject(ToastService);
  const silent = req.context.get(SILENT_ERROR);

  return next(req).pipe(
    catchError((error: unknown): Observable<never> => {
      if (!(error instanceof HttpErrorResponse)) {
        return throwError(() => error);
      }
      const apiError = parseApiError(error);

      // Session gone (30-min timeout anywhere in the app): clean up and land
      // on the login screen. The current URL is preserved as returnUrl.
      if (apiError.httpStatus === 401 && !silent) {
        authStore.setCurrentUser(null);
        configStore.clear();
        router.navigate(['/login'], {
          queryParams: router.url.startsWith('/login') ? {} : { returnUrl: router.url },
        });
        return throwError(() => apiError);
      }

      if (!silent) {
        // VALIDATION_FAILED is bound inline to form fields, never toasted.
        if (apiError.errorCode !== 'VALIDATION_FAILED') {
          toast.error(getErrorMessage(apiError));
        }
      }
      return throwError(() => apiError);
    }),
  ) as Observable<HttpEvent<unknown>>;
};
