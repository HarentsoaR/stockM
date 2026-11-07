import { test, expect } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://localhost:8080';

test('app shell loads and shows login-aware UI', async ({ page }) => {
  // Navigate to root - the Angular router should show the login or main shell
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  
  // The app should have loaded - check for key elements
  // The main-layout or login should be visible
  const title = page.locator('text=Gestion des vêtements');
  await expect(title).toBeVisible({ timeout: 10000 });
  
  // Check if we're at the login page or the main shell
  const h1 = page.locator('h1');
  const h1Count = await h1.count();
  if (h1Count > 0) {
    const h1Text = await h1.first().textContent();
    console.log('First h1 text:', h1Text);
  }
  
  // Take screenshot
  await page.screenshot({ path: 'app-shell.png' });
});

test('API: CSRF token is available', async ({ request }) => {
  const response = await request.get('http://localhost:8080/api/v1/auth/csrf');
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  expect(body).toHaveProperty('token');
  expect(body).toHaveProperty('header');
  expect(body.header).toBe('X-XSRF-TOKEN');
  expect(body.parameterName).toBe('_csrf');
});

test('API: authenticated session works via cookie', async ({ request, context }) => {
  // Get CSRF token
  const csrfResp = await request.get('http://localhost:8080/api/v1/auth/csrf');
  const csrfBody = await csrfResp.json();
  const csrfToken = csrfBody.token;
  
  // Create a new context with persistent state
  const newContext = await context.newContext();
  
  // Login via API - get the session cookie
  const loginResp = await newContext.post(
    'http://localhost:8080/api/v1/auth/login',
    {
      data: JSON.stringify({
        username: 'admin',
        password: 'admin-dev-password-2026'
      }),
      headers: {
        'Content-Type': 'application/json',
        'X-XSRF-TOKEN': csrfToken
      }
    }
  );
  
  expect(loginResp.ok()).toBeTruthy();
  const loginBody = await loginResp.json();
  expect(loginBody.id).toBeDefined();
  expect(loginBody.username).toBe('admin');
  expect(loginBody.role).toBe('ADMIN');
  
  // Now use the context with cookies to make authenticated requests
  // The context should have the JSESSIONID and XSRF-TOKEN cookies
  
  // Test inventory endpoint
  const inventoryResp = await newContext.get(
    'http://localhost:8080/api/v1/inventory?page=0&size=3'
  );
  expect(inventoryResp.ok()).toBeTruthy();
  const inventoryBody = await inventoryResp.json();
  expect(inventoryBody.items).toBeDefined();
  expect(inventoryBody.totalElements).toBeGreaterThan(0);
  
  // Test dashboard summary
  const dashResp = await newContext.get(
    'http://localhost:8080/api/v1/dashboard/summary'
  );
  expect(dashResp.ok()).toBeTruthy();
  const dashBody = await dashResp.json();
  expect(dashBody.completedSalesToday).toBeDefined();
  
  // Test sales catalog
  const salesResp = await newContext.get(
    'http://localhost:8080/api/v1/sales/catalog?page=0&size=3'
  );
  expect(salesResp.ok()).toBeTruthy();
  const salesBody = await salesResp.json();
  expect(salesBody.items).toBeDefined();
  
  await newContext.close();
});
