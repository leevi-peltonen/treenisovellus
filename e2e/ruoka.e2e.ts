import { expect, test } from "@playwright/test";

test("ruokavalion käyttöönotto ja aterian kirjaus", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ota ruokavalio käyttöön" }).click();

  const startBtn = page.getByRole("button", { name: "Aloita ruokavalio" });
  await expect(startBtn).toBeDisabled();
  await page.getByRole("button", { name: "Mies", exact: true }).click();
  await page.getByLabel("Syntymävuosi").fill("1995");
  await page.getByLabel("Pituus").fill("180");
  await page.getByLabel("Paino").fill("80");
  await expect(startBtn).toBeEnabled();
  await startBtn.click();

  // Päivän näkymä: ensimmäinen suunniteltu ateria kirjataan syödyksi
  const ate = page.getByRole("button", { name: "Söin tämän" });
  await expect(ate.first()).toBeVisible();
  const before = await ate.count();
  await ate.first().click();
  await expect(ate).toHaveCount(before - 1);
  await expect(page.getByRole("button", { name: /^Poista / }).first()).toBeVisible();
});
