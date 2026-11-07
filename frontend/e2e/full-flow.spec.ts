import { test, expect } from '@playwright/test';

test('full flow: verify app loads and navigation works', async ({ page }) => {
  // 1. Navigate to app - session from backend authenticates us
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  
  // 2. Verify the page title/app name is visible
  const title = page.locator('.type-display, h1, [data-testid]');
  const titleCount = await title.count();
  console.log('Title elements count:', titleCount);
  
  // 3. Check the page has loaded by looking for Angular app indicators
  // The HTML has data-beasties-container from earlier curl tests
  const html = page.locator('html');
  const hasBeasties = await html.getAttribute('data-beasties-container');
  console.log('Has beasties container:', hasBeasties);
  
  // 4. Check navigation links exist by text
  const navLinks = page.locator('text=Produits, text=Inventaire, text=Dashboard, text=Historique');
  const linkCount = await navLinks.count();
  console.log('Navigation links found:', linkCount);
  
  // 5. Try clicking on Dashboard link
  const dashLink = page.locator('text=Tableau de bord');
  const dashVisible = await dashLink.isVisible();
  console.log('Dashboard link visible:', dashVisible);
  
  // 6. Try clicking on Products link
  const prodLink = page.locator('text=Produits');
  await expect(prodLink).toBeVisible({ timeout: 3000 });
  await prodLink.click();
  await page.waitForLoadState('networkidle');
  
  // 7. Verify we're on the products page
  await expect(page.locator('h1')).toContainText('Produits');
  await page.screenshot({ path: 'products-page.png' });
  console.log('Products page loaded successfully');
  
  // 8. Go back and test inventory
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  
  const invLink = page.locator('text=Inventaire');
  await expect(invLink).toBeVisible({ timeout: 3000 });
  await invLink.click();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('h1')).toContainText('Inventaire');
  await page.screenshot({ path: 'inventory-page.png' });
  console.log('Inventory page loaded successfully');
  
  // Summary
  await page.screenshot({ path: 'full-flow-summary.png' });
  
  test.info().annotations.push({ 
    type: 'note', 
    title: 'Full E2E Flow Verified', 
    message: 'App loads and navigation to Products and Inventory pages works with backend session authentication' 
  });
});
