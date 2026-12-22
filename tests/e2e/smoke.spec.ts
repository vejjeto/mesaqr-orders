import { expect, test } from "@playwright/test";

test.describe("MesaQR Orders E2E smoke", () => {
  test("Control Center KDS live simulation, Menu QR tab and Analytics tab", async ({
    page,
  }) => {
    await page.goto("/demo");
    await expect(page.getByText("MesaQR Orders")).toBeVisible();
    await expect(page.getByTestId("kds-col-new")).toBeVisible();
    await expect(page.getByTestId("kds-col-preparing")).toBeVisible();
    await expect(page.getByTestId("kds-col-ready")).toBeVisible();

    const beforeCount = await page
      .getByTestId("kds-col-new")
      .locator("article")
      .count();
    await page.getByTestId("simulate-order-btn").click();
    await expect(
      page.getByTestId("kds-col-new").locator("article"),
    ).toHaveCount(beforeCount + 1);

    await page.getByTestId("tab-menu").click();
    await expect(page.getByText("Generador de QR por Mesa")).toBeVisible();

    await page.getByTestId("tab-analytics").click();
    await expect(page.getByText("Comisión Ahorrada (28%)")).toBeVisible();
  });

  test("Mobile QR Menu (/m/brasa-urbana?table=4) submits direct table order", async ({
    page,
  }) => {
    await page.goto("/m/brasa-urbana?table=4");
    await expect(page.getByTestId("table-badge")).toContainText("#4");
    await page.getByTestId("add-item-item_smash_brasa").click();
    await page.getByTestId("open-cart-btn").click();
    await page.getByTestId("submit-order-btn").click();
    await expect(page.getByTestId("order-confirmed")).toBeVisible();
  });
});
