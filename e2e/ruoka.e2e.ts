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

test("ruokarajoitukset: kalliit ja poissuljetut ruoat korvataan", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ota ruokavalio käyttöön" }).click();
  await page.getByRole("button", { name: "Mies", exact: true }).click();
  await page.getByLabel("Syntymävuosi").fill("1995");
  await page.getByLabel("Pituus").fill("180");
  await page.getByLabel("Paino").fill("80");
  await page.getByRole("button", { name: "Aloita ruokavalio" }).click();

  // Ruokarajoitukset ovat Asetuksissa (⚙ → Ruokavalio).
  await page.getByRole("tab", { name: "Asetukset" }).click();
  await page.getByRole("navigation", { name: "Asetusryhmät" }).getByRole("button", { name: "Ruokavalio" }).click();
  await page.getByLabel("Jätä kalliit ruoat pois").check();
  await page.getByLabel("Lisää poissuljettava ruoka").selectOption({ label: "Banaani" });
  await expect(page.getByRole("button", { name: "Poista rajoitus: Banaani" })).toBeVisible();
  await page.getByLabel("Maito", { exact: true }).check();
  await expect(page.getByText(/Korvauksia on \d+ ateriassa/)).toBeVisible();
  await page.screenshot({ path: "test-results/ruokarajoitukset.png", fullPage: true });

  // Viikon ostoslistalla ei ole rajattuja ruokia.
  await page.getByRole("tab", { name: "Ruokavalio" }).click();
  await page.getByRole("tab", { name: "Viikko" }).click();
  await page.getByLabel("Vain tulevat päivät").uncheck();
  const list = page.locator(".shopping");
  await expect(list).toBeVisible();
  for (const name of ["Banaani", "Naudan ulkofilee, kypsä", "Lohi, uunissa", "Maitorahka, rasvaton", "Maito, rasvaton"])
    await expect(list.getByText(name, { exact: true })).toHaveCount(0);
});

test("ostoslista puhelimeen: QR-koodi aukeaa", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ota ruokavalio käyttöön" }).click();
  await page.getByRole("button", { name: "Mies", exact: true }).click();
  await page.getByLabel("Syntymävuosi").fill("1995");
  await page.getByLabel("Pituus").fill("180");
  await page.getByLabel("Paino").fill("80");
  await page.getByRole("button", { name: "Aloita ruokavalio" }).click();

  await page.getByRole("tab", { name: "Viikko" }).click();
  await page.getByLabel("Vain tulevat päivät").uncheck();
  await page.getByRole("button", { name: "Vie puhelimeen" }).click();
  const dialog = page.getByRole("dialog", { name: "Vie puhelimeen" });
  await expect(dialog.getByRole("img", { name: "Ostoslistan QR-koodi" })).toBeVisible();
  await expect(dialog.getByText(/\d+ tuotetta/)).toBeVisible();
  await dialog.getByRole("button", { name: "Sulje" }).click();
  await expect(dialog).toHaveCount(0);
});
