import { expect, test } from "@playwright/test";

test("ohjattu venyttely käynnistyy etusivulta", async ({ page }) => {
  await page.goto("/");
  // Etusivun venyttelykortti ehdottaa aina vähintään yhtä rutiinia (päivästä riippuen eri rutiinia).
  await page.getByRole("button", { name: /^▶ / }).first().click();

  const session = page.getByRole("dialog", { name: "Ohjattu venyttely" });
  await expect(session).toBeVisible();
  await expect(session).toContainText(/· 1\/\d+ · noin \d+ min jäljellä/);
  await session.getByRole("button", { name: /Tauko/ }).click();
  await expect(session.getByRole("button", { name: /Jatka/ })).toBeVisible();

  // Esc lopettaa ohjatun tilan
  await page.keyboard.press("Escape");
  await expect(session).toHaveCount(0);
});
