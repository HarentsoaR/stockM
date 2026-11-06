import { HttpErrorResponse, HttpClient, HttpContext } from '@angular/common/http';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiErrorInterceptor, SILENT_ERROR } from './api-error.interceptor';
import { AuthStore } from '../services/auth.store';
import { ToastService } from '../services/toast.service';

describe('apiErrorInterceptor', () => {
  let controller: HttpTestingController;
  let router: Router;
  let authStore: AuthStore;
  let toast: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        AuthStore,
        ToastService,
      ],
    });
    controller = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    authStore = TestBed.inject(AuthStore);
    toast = TestBed.inject(ToastService);
  });

  function fire(options?: { silent?: boolean }) {
    const http = TestBed.inject(HttpClient);
    http
      .get('/api/v1/test', {
        context: new HttpContext().set(SILENT_ERROR, options?.silent === true),
      })
      .subscribe({ error: (error: unknown) => void error });
    return controller.expectOne('/api/v1/test');
  }

  function apiBody(errorCode: string) {
    return { errorCode, message: 'x', httpStatus: 500, timestamp: 'x', path: '/x', fieldErrors: [] };
  }

  it('parses validation errors for inline binding without a toast (by default)', () => {
    fire().flush(apiBody('VALIDATION_FAILED'), { status: 400, statusText: 'Bad Request' });
    expect(toast.lastMessage()).toBeNull();
  });

  it('toasts unexpected 5xx errors', () => {
    fire().flush('boom', { status: 500, statusText: 'Server Error' });
    expect(toast.lastMessage()).toBeTruthy();
  });

  it('masks 401s as a session-boundary redirect and clears the session', () => {
    authStore.setCurrentUser({ id: 'u', username: 'a', displayName: 'A', role: 'ADMIN' });
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fire().flush(apiBody('UNAUTHENTICATED'), { status: 401, statusText: 'Unauthorized' });
    expect(authStore.currentUser()).toBeNull();
    expect(navigate).toHaveBeenCalledOnce();
  });

  it('toasts 403 ACCESS_DENIED without redirecting', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fire().flush(apiBody('ACCESS_DENIED'), { status: 403, statusText: 'Forbidden' });
    expect(navigate).not.toHaveBeenCalled();
    expect(toast.lastMessage()).toContain('permission');
  });

  it('stays silent when a caller owns the error flow (SILENT_ERROR)', () => {
    fire({ silent: true }).flush(apiBody('STOCK_CHANGED_WHILE_CHECKOUT'), {
      status: 409,
      statusText: 'Conflict',
    });
    expect(toast.lastMessage()).toBeNull();
  });

  it('rethrows parsed ApiError errors to the caller', async () => {
    const http = TestBed.inject(HttpClient);
    const caught = new Promise<unknown>((resolve) => {
      http.get('/api/v1/test').subscribe({ error: resolve, complete: () => resolve(null) });
    });
    controller.expectOne('/api/v1/test').flush(apiBody('CONFLICT'), { status: 409, statusText: 'Conflict' });
    const err = (await caught) as { errorCode?: string };
    expect(err?.errorCode).toBe('CONFLICT');
  });
});
