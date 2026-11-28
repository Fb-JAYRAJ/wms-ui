import { expect, test } from '@playwright/test';
import {
  apiGetLocations,
  apiLoadPallet,
  apiLogin,
  apiLoginWithCredentials,
  apiUnloadLocation,
  buildTempPassword,
  findFreeLocations,
  getApiBaseUrl,
  getCredentials,
  loginAsRole,
  loginWithForm,
  uniqueToken,
} from './helpers';

const GRID_COLS = ['A', 'B', 'C', 'D', 'E'] as const;
const GRID_ROWS = [1, 2, 3, 4, 5] as const;

test.describe.serial('WMS end-to-end workflows', () => {
  const loadedLocationsToClean: string[] = [];

  test.beforeAll(() => {
    getCredentials();
  });

  test.afterEach(async ({ request }) => {
    if (loadedLocationsToClean.length === 0) {
      return;
    }
    const { access } = await apiLogin(request, 'technician');
    while (loadedLocationsToClean.length > 0) {
      const code = loadedLocationsToClean.pop()!;
      await apiUnloadLocation(request, access, code);
    }
  });

  test('1. technician loads a pallet, inspects details + API state, and unloads with confirmation', async ({
    page,
    request,
  }) => {
    const creds = getCredentials();
    const { access } = await apiLogin(request, 'technician');
    const [targetLocation] = await findFreeLocations(request, access, 1);
    loadedLocationsToClean.push(targetLocation);

    const palletNumber = uniqueToken('PLT');
    const barcode = uniqueToken('BC');
    const itemName = 'E2E Steel Fasteners';

    await loginAsRole(page, 'technician');
    await expect(page.getByTestId(`cell-${targetLocation}`)).toContainText('Free');

    await page.getByTestId('load-button').click();
    const loadDialog = page.getByTestId('load-dialog');
    await expect(loadDialog).toBeVisible();

    await loadDialog.getByTestId('load-pallet-number').fill(palletNumber);
    await loadDialog.getByTestId('load-barcode').fill(barcode);
    await loadDialog.getByTestId('load-item-name').fill(itemName);
    await loadDialog.getByTestId('load-quantity').fill('12');
    await loadDialog.getByTestId('load-location').selectOption(targetLocation);
    await loadDialog.getByTestId('load-submit').click();

    await expect(loadDialog).toBeHidden();
    await expect(page.getByTestId('map-notification')).toContainText(palletNumber);

    const cell = page.getByTestId(`cell-${targetLocation}`);
    await expect(cell).toContainText('Occupied');
    await expect(cell).toContainText(palletNumber);

    await cell.click();
    const detailsDialog = page.getByTestId('details-dialog');
    await expect(detailsDialog).toBeVisible();
    await expect(detailsDialog).toContainText(palletNumber);
    await expect(detailsDialog).toContainText(barcode);
    await expect(detailsDialog).toContainText(itemName);
    await expect(detailsDialog).toContainText('12');
    await expect(detailsDialog).toContainText(targetLocation);
    await expect(detailsDialog).toContainText('IST');
    await expect(detailsDialog).toContainText(creds.technician.username);

    const apiLocations = await apiGetLocations(request, access);
    const matchingLocation = apiLocations.find((loc) => loc.code === targetLocation);
    expect(matchingLocation?.pallet?.pallet_number).toBe(palletNumber);
    expect(matchingLocation?.pallet?.barcode).toBe(barcode);
    expect(matchingLocation?.pallet?.item_name).toBe(itemName);
    expect(matchingLocation?.pallet?.quantity).toBe(12);

    await detailsDialog.getByTestId('unload-button').click();
    await detailsDialog.getByTestId('unload-confirm').click();

    await expect(detailsDialog).toBeHidden();
    await expect(page.getByTestId('map-notification')).toContainText(targetLocation);
    await expect(cell).toContainText('Free');

    await expect
      .poll(async () => {
        const refreshed = await apiGetLocations(request, access);
        return refreshed.find((loc) => loc.code === targetLocation)?.pallet ?? null;
      })
      .toBeNull();
  });

  test('2. shows clear conflict errors for occupied location and duplicate pallet number without mutating state', async ({
    page,
    request,
  }) => {
    const { access } = await apiLogin(request, 'technician');
    const [occupiedLocation, secondaryFreeLocation] = await findFreeLocations(
      request,
      access,
      2,
    );
    loadedLocationsToClean.push(occupiedLocation, secondaryFreeLocation);

    const existingPallet = uniqueToken('PLT-EX');
    const existingBarcode = uniqueToken('BC-EX');

    await loginAsRole(page, 'technician');
    await expect(page.getByTestId(`cell-${occupiedLocation}`)).toContainText('Free');

    await page.getByTestId('load-button').click();
    const loadDialog = page.getByTestId('load-dialog');
    await expect(loadDialog).toBeVisible();

    await apiLoadPallet(request, access, {
      pallet_number: existingPallet,
      barcode: existingBarcode,
      item_name: 'Concurrent Setup Pallet',
      quantity: 5,
      location: occupiedLocation,
    });

    await loadDialog.getByTestId('load-pallet-number').fill(uniqueToken('PLT-ALT'));
    await loadDialog.getByTestId('load-barcode').fill(uniqueToken('BC-ALT'));
    await loadDialog.getByTestId('load-item-name').fill('Conflicting Load');
    await loadDialog.getByTestId('load-quantity').fill('3');
    await loadDialog.getByTestId('load-location').selectOption(occupiedLocation);
    await loadDialog.getByTestId('load-submit').click();

    await expect(loadDialog.getByTestId('load-error')).toContainText(/occupied/i);

    const afterOccupiedConflict = await apiGetLocations(request, access);
    expect(
      afterOccupiedConflict.find((loc) => loc.code === occupiedLocation)?.pallet
        ?.pallet_number,
    ).toBe(existingPallet);

    await loadDialog.getByTestId('load-pallet-number').fill(existingPallet);
    await loadDialog.getByTestId('load-barcode').fill(uniqueToken('BC-DUP'));
    await loadDialog.getByTestId('load-location').selectOption(secondaryFreeLocation);
    await loadDialog.getByTestId('load-submit').click();

    await expect(loadDialog.getByTestId('load-error')).toBeVisible();
    const afterDuplicate = await apiGetLocations(request, access);
    expect(
      afterDuplicate.find((loc) => loc.code === secondaryFreeLocation)?.pallet ?? null,
    ).toBeNull();
  });

  test('3. validates empty fields and quantity 0 or negative client-side with zero load API calls', async ({
    page,
    request,
  }) => {
    const { access } = await apiLogin(request, 'technician');
    const [freeLocation] = await findFreeLocations(request, access, 1);

    await loginAsRole(page, 'technician');

    const loadRequests: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/operations/load/') && req.method() === 'POST') {
        loadRequests.push(req.url());
      }
    });

    await page.getByTestId('load-button').click();
    const loadDialog = page.getByTestId('load-dialog');
    await loadDialog.getByTestId('load-submit').click();

    await expect(loadDialog.getByText('Pallet number is required.')).toBeVisible();
    await expect(loadDialog.getByText('Barcode is required.')).toBeVisible();
    await expect(loadDialog.getByText('Item name is required.')).toBeVisible();
    await expect(loadDialog.getByText('Quantity is required.')).toBeVisible();
    await expect(
      loadDialog.getByText('Destination location is required.'),
    ).toBeVisible();
    expect(loadRequests).toHaveLength(0);

    await loadDialog.getByTestId('load-pallet-number').fill(uniqueToken('PLT-VAL'));
    await loadDialog.getByTestId('load-barcode').fill(uniqueToken('BC-VAL'));
    await loadDialog.getByTestId('load-item-name').fill('Validation Item');
    await loadDialog.getByTestId('load-location').selectOption(freeLocation);

    await loadDialog.getByTestId('load-quantity').fill('0');
    await loadDialog.getByTestId('load-submit').click();
    await expect(
      loadDialog.getByText('Quantity must be a whole number between 1 and 100000.'),
    ).toBeVisible();
    expect(loadRequests).toHaveLength(0);

    await loadDialog.getByTestId('load-quantity').fill('-4');
    await loadDialog.getByTestId('load-submit').click();
    await expect(
      loadDialog.getByText('Quantity must be a whole number between 1 and 100000.'),
    ).toBeVisible();
    expect(loadRequests).toHaveLength(0);
  });

  test('4. auditor sees read-only map, consistent dashboard counts summing to 24, and receives 403 on load API', async ({
    page,
    request,
  }) => {
    const techAuth = await apiLogin(request, 'technician');
    const initialLocations = await apiGetLocations(request, techAuth.access);
    let occupiedCell = initialLocations.find(
      (loc) => !loc.is_transfer_point && loc.code !== 'A1' && loc.pallet !== null,
    )?.code;

    if (!occupiedCell) {
      const [freeCell] = await findFreeLocations(request, techAuth.access, 1);
      loadedLocationsToClean.push(freeCell);
      await apiLoadPallet(request, techAuth.access, {
        pallet_number: uniqueToken('PLT-AUD'),
        barcode: uniqueToken('BC-AUD'),
        item_name: 'Auditor Inspection Item',
        quantity: 8,
        location: freeCell,
      });
      occupiedCell = freeCell;
    }

    await loginAsRole(page, 'auditor');
    await expect(page.getByTestId(`cell-${occupiedCell}`)).toContainText('Occupied');
    await expect(page.getByTestId('load-button')).toHaveCount(0);

    await page.getByTestId(`cell-${occupiedCell}`).click();
    const detailsDialog = page.getByTestId('details-dialog');
    await expect(detailsDialog).toBeVisible();
    await expect(detailsDialog.getByTestId('unload-button')).toHaveCount(0);
    await detailsDialog.getByRole('button', { name: 'Close pallet details dialog' }).click();
    await expect(detailsDialog).toBeHidden();

    await page.getByTestId('nav-dashboard').click();
    await expect(page.getByTestId('dashboard-capacity')).toHaveText('24');

    const occupiedText = await page.getByTestId('dashboard-occupied').textContent();
    const freeText = await page.getByTestId('dashboard-free').textContent();
    const occupiedNum = Number(occupiedText?.trim());
    const freeNum = Number(freeText?.trim());
    expect(Number.isInteger(occupiedNum)).toBeTruthy();
    expect(Number.isInteger(freeNum)).toBeTruthy();
    expect(occupiedNum + freeNum).toBe(24);

    await expect(page.getByTestId('dashboard-chart')).toBeVisible();
    await expect(page.getByTestId('dashboard-movements')).toBeVisible();

    await page.getByTestId('nav-shuttle').click();
    await expect(page.getByRole('heading', { name: 'Shuttle Status' })).toBeVisible();
    const shuttleApiRes = await request.get(`${getApiBaseUrl()}/api/shuttle/`, {
      headers: { Authorization: `Bearer ${techAuth.access}` },
    });
    if (shuttleApiRes.ok()) {
      const shuttlePayload = (await shuttleApiRes.json()) as {
        identifier: string;
        battery_percent: number;
      };
      await expect(page.getByTestId('shuttle-status')).toBeVisible();
      await expect(page.getByTestId('shuttle-battery')).toContainText(
        `${shuttlePayload.battery_percent}%`,
      );
    } else {
      await expect(page.getByTestId('shuttle-empty')).toBeVisible();
    }

    const auditorAuth = await apiLogin(request, 'auditor');
    const [freeForForbiddenCheck] = await findFreeLocations(request, techAuth.access, 1);
    const forbiddenRes = await request.post(
      `${getApiBaseUrl()}/api/operations/load/`,
      {
        headers: { Authorization: `Bearer ${auditorAuth.access}` },
        data: {
          pallet_number: uniqueToken('PLT-403'),
          barcode: uniqueToken('BC-403'),
          item_name: 'Forbidden Load',
          quantity: 1,
          location: freeForForbiddenCheck,
        },
      },
    );
    expect(forbiddenRes.status()).toBe(403);
  });

  test('5. admin user lifecycle: create technician, login in fresh context, deactivate, and verify login + API fail', async ({
    page,
    browser,
    request,
  }) => {
    const newUsername = `e2e_tech_${Date.now().toString(36)}`;
    const tempPassword = buildTempPassword();

    await loginAsRole(page, 'admin');
    await page.getByTestId('nav-users').click();
    await expect(page.getByTestId('users-table')).toBeVisible();

    await page.getByTestId('create-user-button').click();
    const createDialog = page.getByTestId('create-user-dialog');
    await expect(createDialog).toBeVisible();

    await createDialog.getByTestId('create-user-username').fill(newUsername);
    await createDialog.getByTestId('create-user-password').fill(tempPassword);
    await createDialog.getByTestId('create-user-role').selectOption('technician');
    await createDialog.getByTestId('create-user-submit').click();

    await expect(createDialog).toBeHidden();
    const userRow = page.getByTestId(`user-row-${newUsername}`);
    await expect(userRow).toBeVisible();
    await expect(userRow).toContainText('Active');

    const activeTokens = await apiLoginWithCredentials(
      request,
      newUsername,
      tempPassword,
    );

    const freshContext = await browser.newContext();
    try {
      const freshPage = await freshContext.newPage();
      await loginWithForm(freshPage, newUsername, tempPassword, 'technician');
      await expect(freshPage).toHaveURL(/\/map$/);
    } finally {
      await freshContext.close();
    }

    await page.getByTestId(`deactivate-${newUsername}`).click();
    const deactivateDialog = page.getByTestId('deactivate-dialog');
    await expect(deactivateDialog).toBeVisible();
    await deactivateDialog.getByTestId('deactivate-confirm').click();

    await expect(deactivateDialog).toBeHidden();
    await expect(page.getByTestId(`reactivate-${newUsername}`)).toBeVisible();
    await expect(userRow).toContainText('Inactive');

    const apiMeAfterDeactivate = await request.get(`${getApiBaseUrl()}/api/auth/me/`, {
      headers: { Authorization: `Bearer ${activeTokens.access}` },
    });
    expect(apiMeAfterDeactivate.status()).toBe(401);

    const apiLoginAfterDeactivate = await request.post(
      `${getApiBaseUrl()}/api/auth/login/`,
      {
        data: { username: newUsername, password: tempPassword },
      },
    );
    expect(apiLoginAfterDeactivate.status()).toBe(401);

    const deactivatedContext = await browser.newContext();
    try {
      const deactivatedPage = await deactivatedContext.newPage();
      await deactivatedPage.goto('/login');
      await deactivatedPage.getByTestId('login-username').fill(newUsername);
      await deactivatedPage.getByTestId('login-password').fill(tempPassword);
      await deactivatedPage.getByTestId('login-submit').click();
      await expect(deactivatedPage.getByTestId('login-error')).toBeVisible();
      await expect(deactivatedPage).toHaveURL(/\/login$/);
    } finally {
      await deactivatedContext.close();
    }
  });

  test('6. role gating redirects forbidden direct URLs to map, unauthenticated root to login, and shows login error on bad password', async ({
    page,
  }) => {
    const creds = getCredentials();

    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);

    await page.getByTestId('login-username').fill(creds.technician.username);
    await page.getByTestId('login-password').fill('wrong-password-for-test');
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('login-error')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);

    await loginAsRole(page, 'technician');

    await page.goto('/users');
    await expect(page).toHaveURL(/\/map$/);
    await expect(page.getByRole('heading', { name: 'Warehouse Map' })).toBeVisible();

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/map$/);
    await expect(page.getByRole('heading', { name: 'Warehouse Map' })).toBeVisible();
  });

  test('7. multi-session sync: technician load and unload appear on admin map within 5s without reload', async ({
    browser,
    request,
  }) => {
    const { access } = await apiLogin(request, 'technician');
    const [syncLocation] = await findFreeLocations(request, access, 1);
    loadedLocationsToClean.push(syncLocation);

    const palletNumber = uniqueToken('PLT-SYNC');
    const barcode = uniqueToken('BC-SYNC');

    const techContext = await browser.newContext();
    const adminContext = await browser.newContext();

    try {
      const techPage = await techContext.newPage();
      const adminPage = await adminContext.newPage();

      await loginAsRole(techPage, 'technician');
      await loginAsRole(adminPage, 'admin');

      await expect(techPage.getByTestId(`cell-${syncLocation}`)).toContainText('Free');
      await expect(adminPage.getByTestId(`cell-${syncLocation}`)).toContainText('Free');

      await techPage.getByTestId('load-button').click();
      const loadDialog = techPage.getByTestId('load-dialog');
      await loadDialog.getByTestId('load-pallet-number').fill(palletNumber);
      await loadDialog.getByTestId('load-barcode').fill(barcode);
      await loadDialog.getByTestId('load-item-name').fill('Sync Verification Item');
      await loadDialog.getByTestId('load-quantity').fill('6');
      await loadDialog.getByTestId('load-location').selectOption(syncLocation);
      await loadDialog.getByTestId('load-submit').click();

      await expect(loadDialog).toBeHidden();

      const adminCell = adminPage.getByTestId(`cell-${syncLocation}`);
      await expect(adminCell).toContainText('Occupied', { timeout: 5000 });
      await expect(adminCell).toContainText(palletNumber, { timeout: 5000 });

      await techPage.getByTestId(`cell-${syncLocation}`).click();
      const detailsDialog = techPage.getByTestId('details-dialog');
      await detailsDialog.getByTestId('unload-button').click();
      await detailsDialog.getByTestId('unload-confirm').click();
      await expect(detailsDialog).toBeHidden();

      await expect(adminCell).toContainText('Free', { timeout: 5000 });
    } finally {
      await techContext.close();
      await adminContext.close();
    }
  });

  test('8. mobile viewport renders 25 cells and usable load dialog with no horizontal overflow', async ({
    browser,
    request,
  }) => {
    const { access } = await apiLogin(request, 'technician');
    const [mobileLocation] = await findFreeLocations(request, access, 1);
    loadedLocationsToClean.push(mobileLocation);

    const palletNumber = uniqueToken('PLT-MOB');
    const barcode = uniqueToken('BC-MOB');

    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });

    try {
      const mobilePage = await mobileContext.newPage();
      await loginAsRole(mobilePage, 'technician');

      for (const row of GRID_ROWS) {
        for (const col of GRID_COLS) {
          await expect(mobilePage.getByTestId(`cell-${col}${row}`)).toBeVisible();
        }
      }

      const mapOverflow = await mobilePage.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      );
      expect(mapOverflow).toBe(true);

      await mobilePage.getByTestId('load-button').click();
      const loadDialog = mobilePage.getByTestId('load-dialog');
      await expect(loadDialog).toBeVisible();

      const dialogOverflow = await mobilePage.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      );
      expect(dialogOverflow).toBe(true);

      await loadDialog.getByTestId('load-pallet-number').fill(palletNumber);
      await loadDialog.getByTestId('load-barcode').fill(barcode);
      await loadDialog.getByTestId('load-item-name').fill('Mobile Viewport Item');
      await loadDialog.getByTestId('load-quantity').fill('4');
      await loadDialog.getByTestId('load-location').selectOption(mobileLocation);
      await loadDialog.getByTestId('load-submit').click();

      await expect(loadDialog).toBeHidden();
      await expect(mobilePage.getByTestId(`cell-${mobileLocation}`)).toContainText(
        palletNumber,
      );

      await mobilePage.getByTestId(`cell-${mobileLocation}`).click();
      const detailsDialog = mobilePage.getByTestId('details-dialog');
      await detailsDialog.getByTestId('unload-button').click();
      await detailsDialog.getByTestId('unload-confirm').click();
      await expect(detailsDialog).toBeHidden();
      await expect(mobilePage.getByTestId(`cell-${mobileLocation}`)).toContainText(
        'Free',
      );
    } finally {
      await mobileContext.close();
    }
  });

  test('9. logout clears state so subsequent login as another role shows no previous controls or data', async ({
    page,
  }) => {
    await loginAsRole(page, 'admin');
    await expect(page.getByTestId('nav-users')).toBeVisible();
    await expect(page.getByTestId('nav-dashboard')).toBeVisible();

    await page.getByTestId('nav-users').click();
    await expect(page.getByTestId('users-table')).toBeVisible();

    await page.getByTestId('logout-button').click();
    await expect(page).toHaveURL(/\/login$/);

    const refreshAfterLogout = await page.evaluate(() =>
      window.sessionStorage.getItem('wms_refresh_token'),
    );
    expect(refreshAfterLogout).toBeNull();

    await loginAsRole(page, 'technician');
    await expect(page).toHaveURL(/\/map$/);
    await expect(page.getByTestId('nav-users')).toHaveCount(0);
    await expect(page.getByTestId('nav-dashboard')).toHaveCount(0);

    await page.goto('/users');
    await expect(page).toHaveURL(/\/map$/);
    await expect(page.getByTestId('users-table')).toHaveCount(0);
  });
});
