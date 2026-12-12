import { expect, test } from "@playwright/test";

// Jokainen testi saa oman selainkontekstin, joten sql.js-tietokanta (localStorage) on tyhjä.

// Ajetaan sekä treenipäivänä (maanantai) että lepopäivänä (lauantai), koska näkymät eroavat.
const DAYS = [
  { name: "treenipäivä", date: "2026-12-14T09:00:00" },
  { name: "lepopäivä", date: "2026-12-12T09:00:00" },
];

for (const day of DAYS) {
  test(`ohjelman luonti, treenin kirjaus ja historia (${day.name})`, async ({ page }) => {
    await page.clock.setFixedTime(new Date(day.date));
    await page.goto("/");

    // Tänään-etusivulta ohjattuun ohjelman luontiin
    await page.getByRole("button", { name: "Tee treeniohjelma" }).click();
    await expect(page.getByText("Esikatselu")).toBeVisible();
    await page.getByRole("button", { name: "Luo ohjelma" }).click();

    // Ohjelman luonnin jälkeen palataan Tänään-sivulle. Lepopäivänä painike on "Treenaa silti".
    const start = page.getByRole("button", { name: /^(Aloita treeni|Treenaa silti)$/ });
    await expect(start).toBeVisible();
    await start.click();
    // Aloituskysely: aika ja päivän vire; Ohita aloittaa kysymättä virettä
    await page.getByRole("group", { name: "Aikabudjetti" }).getByRole("button", { name: /^Koko treeni/ }).click();
    await page.getByRole("button", { name: "Ohita", exact: true }).click();

    // Ensimmäinen sarja: paino ja toistot, merkitään tehdyksi
    await page.getByLabel("Sarja 1 paino").first().fill("12");
    await page.getByLabel("Sarja 1 toistot").first().fill("8");
    await page.getByRole("button", { name: "Merkitse tehdyksi" }).first().click();

    const finish = page.getByRole("button", { name: "Lopeta ja tallenna (1 sarjaa)" });
    await expect(finish).toBeEnabled();
    await finish.click();
    await expect(page.getByText("Treeni tallennettu")).toBeVisible();
    await page.getByRole("button", { name: "Valmis" }).click();

    // Valmis palaa Tänään-sivulle; Treeni > Seuranta näyttää historiassa tallennetun treenin
    await expect(page.locator(".home")).toContainText("Treenattu tänään");
    await page.getByRole("tab", { name: "Treeni" }).click();
    await page.getByRole("tab", { name: "Seuranta" }).click();
    const item = page.locator(".history-list .item").first();
    await expect(item).toContainText(/Koko keho|Ylävartalo|Alavartalo/);
    // 12 kg × 8 toistoa = 96 kg volyymi
    await expect(item).toContainText("1 sarjaa · 96 kg");

    // Tallennus säilyy uudelleenlatauksen yli, ja etusivu näyttää päivän treenin tehdyksi
    await page.reload();
    await expect(page.locator(".home")).toContainText("Treenattu tänään");
  });
}
