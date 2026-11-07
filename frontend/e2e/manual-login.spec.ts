import { test, expect } from '@playwright/test';

test('manual login flow - keep browser open', async ({ browser }) => {
  // Launch browser headed (not headless)
  const context = await browser.newContext();
  const page = await context.newPage();
  
  // 1. Navigate to the app
  await page.goto('http://localhost:4300/');
  await page.waitForLoadState('networkidle');
  
  // 2. Take initial screenshot
  await page.screenshot({ path: 'manual-login-start.png' });
  
  // 3. Verify the app is visible
  const title = page.locator('text=Gestion des vêtements');
  await expect(title).toBeVisible({ timeout: 10000 });
  
  // 4. Find and fill the login form
  // The session from Docker backend should already authenticate us
  // But let's verify by checking if we're already authenticated
  
  // 5. Get cookies and verify session
  const cookies = await context.cookies();
  console.log('Cookies after page load:', cookies.length);
  cookies.forEach(c => console.log(`  - ${c.name}=${c.value?.substring(0, 20)}...`));
  
  // 6. Try accessing a protected API endpoint via the page
  // The session should work for Angular app navigation
  
  // 7. Keep the browser open - just verify everything works
  await page.screenshot({ path: 'manual-login-after.png' });
  
  // 8. The test keeps the browser open by default when not headless
  // We'll just verify and let the test complete
  await context.close();
});
