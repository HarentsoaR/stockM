import { test, expect } from '@playwright/test';

test('open navigator and verify app is running', async ({ browser }) => {
  // Use the launched browser (headed)
  const context = await browser.newContext();
  const page = await context.newPage();
  
  // Navigate to the Angular dev server
  await page.goto('http://localhost:4300/');
  await page.waitForLoadState('networkidle');
  
  // Take a screenshot to prove it's open
  await page.screenshot({ path: 'navigator-open.png' });
  
  // Verify the page title/app name
  const title = page.locator('text=Gestion des vêtements');
  await expect(title).toBeVisible({ timeout: 10000 });
  
  // Verify we can interact with the page
  const navLinks = page.locator('nav a');
  const count = await navLinks.count();
  console.log('Navigation links available:', count);
  
  // Keep the browser open - test completes but browser stays open
  // with headed mode
  await page.screenshot({ path: 'navigator-full.png' });
  
  // Test info will annotate that browser stayed open
  test.info().annotations.push({ 
    type: 'note', 
    title: 'Navigator Open', 
    message: 'Browser launched and app is running at http://localhost:4300' 
  });
});
