import { test, expect } from '@playwright/test';

test('verify session and API access', async ({ page, request }) => {
  // 1. Navigate and let the backend session authenticate us
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  
  // 2. Get cookies from the context
  const context = page.context();
  const cookies = await context.cookies();
  
  console.log('=== Cookies after page load ===');
  cookies.forEach(c => console.log(`  - ${c.name}=${c.value?.substring(0, 30)}...`));
  
  // 3. Check if we have JSESSIONID
  const hasJsession = cookies.some(c => c.name === 'JSESSIONID');
  console.log('Has JSESSIONID:', hasJsession);
  
  // 4. Get a fresh CSRF token
  const csrfResp = await request.get('http://localhost:8080/api/v1/auth/csrf');
  const csrfBody = await csrfResp.json();
  const freshXsrf = csrfBody.token;
  console.log('CSRF token:', freshXsrf);
  
  // 5. Try inventory with the session cookies
  if (hasJsession) {
    const jsessionIdCookie = cookies.find(c => c.name === 'JSESSIONID');
    const xsrfTokenCookie = cookies.find(c => c.name === 'XSRF-TOKEN');
    
    const inventoryResp = await request.get(
      'http://localhost:8080/api/v1/inventory?page=0&size=3',
      {
        headers: {
          'Cookie': `JSESSIONID=${jsessionIdCookie.value}; XSRF-TOKEN=${xsrfTokenCookie.value}`,
          'X-XSRF-TOKEN': freshXsrf
        }
      }
    );
    
    console.log('\n=== Inventory API ===');
    console.log('Status:', inventoryResp.status());
    if (inventoryResp.ok()) {
      const body = await inventoryResp.json();
      console.log('Items:', body.items?.length);
      console.log('Total:', body.totalElements);
    } else {
      const err = await inventoryResp.json();
      console.log('Error:', err.errorCode, err.message);
    }
    
    // Dashboard
    const dashResp = await request.get(
      'http://localhost:8080/api/v1/dashboard/summary',
      {
        headers: {
          'Cookie': `JSESSIONID=${jsessionIdCookie.value}; XSRF-TOKEN=${xsrfTokenCookie.value}`,
          'X-XSRF-TOKEN': freshXsrf
        }
      }
    );
    
    console.log('\n=== Dashboard API ===');
    console.log('Status:', dashResp.status());
    if (dashResp.ok()) {
      const body = await dashResp.json();
      console.log('Completed sales today:', body.completedSalesToday);
      console.log('Revenue today:', body.revenueToday);
    } else {
      const err = await dashResp.json();
      console.log('Error:', err.errorCode, err.message);
    }
  } else {
    console.log('\nJSESSIONID not available - skipping API calls');
  }
});
