import { expect, test } from "@playwright/test";

test("kuntopiiri: ohjattu piiri loppuun ja kirjaus historiaan", async ({ page }) => {
  test.setTimeout(90_000);
  // Valekello, jotta 10 minuutin piirin voi kelata läpi hetkessä. Lauantai = lepopäivä.
  await page.clock.install({ time: new Date("2026-12-12T09:00:00") });
  await page.goto("/");
  await page.getByRole("button", { name: "Tee treeniohjelma" }).click();
  await page.getByRole("button", { name: "Luo ohjelma" }).click();

  // Lepopäivänä Tänään-sivulla on kuntopiirikortti
  await page.getByRole("button", { name: "Tee kuntopiiri" }).click();
  await page.getByRole("group", { name: "Kesto" }).getByRole("button", { name: "10 min" }).click();
  await page.getByRole("group", { name: "Taso" }).getByRole("button", { name: "Aloittelija" }).click();
  await expect(page.locator(".circuit-stations li")).toHaveCount(5);
  await page.getByRole("button", { name: "▶ Aloita kuntopiiri" }).click();

  const session = page.getByRole("dialog", { name: "Ohjattu kuntopiiri" });
  await expect(session).toContainText("Valmistaudu");
  await page.clock.runFor(12_000);
  await expect(session).toContainText("Työ");

  // Kelataan loppuun vaihe kerrallaan (jokainen vaihe on alle minuutin): piiri kirjautuu itse.
  // fastForward ajaa animaatiosilmukan kerran per hyppy, joten 3D-näkymää ei piirretä tuhansia kertoja.
  const done = page.getByRole("dialog", { name: "Kuntopiiri päättyi" });
  for (let i = 0; i < 30 && !(await done.isVisible()); i++) {
    await page.clock.fastForward(61_000);
    await page.clock.runFor(100);
  }
  await expect(done).toContainText("Hienoa, piiri tehty!");
  await expect(done).toContainText("2/2 kierrosta");
  await expect(done).toContainText("Kirjattu treenihistoriaan");
  // Esc sulkee yhteenvedon. (Klikkaus odottaisi animaatioruutua, jota valekello ei aja.)
  await page.keyboard.press("Escape");
  await expect(done).toHaveCount(0);

  // Historiassa omana tyyppinään
  await page.getByRole("tab", { name: "Treeni" }).click();
  await page.getByRole("tab", { name: "Seuranta" }).click();
  await expect(page.locator(".history-list .item").first()).toContainText("Kuntopiiri");
  await expect(page.locator(".history-detail")).toContainText("2/2 kierrosta");
});
