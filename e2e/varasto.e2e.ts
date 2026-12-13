import { expect, test } from "@playwright/test";

test("kotivarasto: kotona oleva ruoka siirtyy ostoslistalla Kotona jo -ryhmään", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Ota ruokavalio käyttöön" }).click();
  await page.getByRole("button", { name: "Mies", exact: true }).click();
  await page.getByLabel("Syntymävuosi").fill("1995");
  await page.getByLabel("Pituus").fill("180");
  await page.getByLabel("Paino").fill("80");
  await page.getByRole("button", { name: "Aloita ruokavalio" }).click();

  // Ostoslistan ensimmäinen ruoka lisätään varastoon reilulla määrällä.
  await page.getByRole("tab", { name: "Viikko" }).click();
  await page.getByLabel("Vain tulevat päivät").uncheck();
  const first = page.locator(".shopping li label > span:not(.sub)").first();
  const name = (await first.textContent())!.trim();

  await page.getByRole("tab", { name: "Varasto" }).click();
  await expect(page.getByText("Varasto on tyhjä.")).toBeVisible();
  await page.getByPlaceholder(/Hae ruokaa/).fill(name);
  await page.getByRole("button", { name, exact: true }).click();
  const amount = page.getByLabel(/^(Pakkauksia|Grammaa)$/);
  await amount.fill((await amount.getAttribute("aria-label")) === "Pakkauksia" ? "20" : "20000");
  await page.getByRole("button", { name: "Lisää", exact: true }).click();
  const row = page.locator(".stock-rows li", { hasText: name });
  await expect(row).toBeVisible();
  await page.screenshot({ path: "test-results/kotivarasto.png", fullPage: true });

  await page.getByRole("tab", { name: "Viikko" }).click();
  await page.getByLabel("Vain tulevat päivät").uncheck();
  await expect(page.locator(".shopping").getByText(name, { exact: true })).toHaveCount(0);
  const home = page.locator(".shopping-home");
  await home.locator("summary").click();
  await expect(home.getByText(name, { exact: true })).toBeVisible();

  // Ilman vähennystä ruoka on taas ostoslistalla.
  await page.getByLabel("Vähennä kotivarasto").uncheck();
  await expect(page.locator(".shopping").getByText(name, { exact: true })).toBeVisible();

  // "Loppui" tyhjentää saldon.
  await page.getByRole("tab", { name: "Varasto" }).click();
  await row.getByRole("button", { name: "Loppui" }).click();
  await expect(page.getByText("Varasto on tyhjä.")).toBeVisible();
});

test("puhelin ja pilvi: käyttöönotto pyytää tokenin", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Asetukset" }).click();
  await page.getByRole("navigation", { name: "Asetusryhmät" }).getByRole("button", { name: "Puhelin ja pilvi" }).click();
  await expect(page.getByRole("button", { name: "Luo token GitHubissa" })).toBeVisible();
  const enable = page.getByRole("button", { name: "Ota käyttöön" });
  await expect(enable).toBeDisabled();
  await page.getByLabel("Token").fill("github_pat_" + "x".repeat(40));
  await expect(enable).toBeEnabled();
  await page.screenshot({ path: "test-results/puhelin-ja-pilvi.png", fullPage: true });
});

test("pilvisynkka: koneen lista pilveen ja puhelimen skannaus koneen varastoon", async ({ page }) => {
  // Muistissa oleva GitHub Gist -rajapinta.
  let stored: string | null = null;
  await page.route("https://api.github.com/gists**", async (route) => {
    const req = route.request();
    if (req.method() === "POST" || req.method() === "PATCH") {
      stored = (req.postDataJSON() as { files: Record<string, { content: string }> }).files["treenisovellus-synkka.json"].content;
      return route.fulfill({ json: { id: "testigist" } });
    }
    return route.fulfill({ json: { files: { "treenisovellus-synkka.json": { content: stored } } } });
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Ota ruokavalio käyttöön" }).click();
  await page.getByRole("button", { name: "Mies", exact: true }).click();
  await page.getByLabel("Syntymävuosi").fill("1995");
  await page.getByLabel("Pituus").fill("180");
  await page.getByLabel("Paino").fill("80");
  await page.getByRole("button", { name: "Aloita ruokavalio" }).click();

  await page.getByRole("tab", { name: "Asetukset" }).click();
  await page.getByRole("navigation", { name: "Asetusryhmät" }).getByRole("button", { name: "Puhelin ja pilvi" }).click();
  await page.getByLabel("Token").fill("github_pat_" + "x".repeat(40));
  await page.getByRole("button", { name: "Ota käyttöön" }).click();
  const pair = page.getByRole("dialog", { name: "Yhdistä puhelin" });
  await expect(pair.getByRole("img", { name: "Yhdistämisen QR-koodi" })).toBeVisible();
  await page.screenshot({ path: "test-results/yhdista-puhelin.png", fullPage: true });
  await pair.getByRole("button", { name: "Sulje" }).click();
  await expect(page.getByText("Käytössä")).toBeVisible();

  // Viikkonäkymä vie listan pilveen.
  await page.getByRole("tab", { name: "Ruokavalio" }).click();
  await page.getByRole("tab", { name: "Viikko" }).click();
  await expect(page.locator(".shopping")).toBeVisible();
  const readCloud = () =>
    page.evaluate(async () => {
      const repo = await import("/src/training/repo.ts");
      const { decryptText } = await import("/src/sync/crypto.ts");
      const config = JSON.parse((await repo.getSetting("sync.config"))!);
      const { readGist } = await import("/src/sync/gist.ts");
      return JSON.parse(await decryptText(await readGist(config.token, config.gistId), config.key));
    });
  await expect.poll(async () => Object.keys((await readCloud()).lists).length, { timeout: 10_000 }).toBeGreaterThan(0);

  // Puhelin skannaa kotona pastaa: tapahtuma pilveen, kone hakee sen.
  await page.evaluate(async () => {
    const repo = await import("/src/training/repo.ts");
    const { decryptText, encryptText } = await import("/src/sync/crypto.ts");
    const { readGist, writeGist } = await import("/src/sync/gist.ts");
    const config = JSON.parse((await repo.getSetting("sync.config"))!);
    const doc = JSON.parse(await decryptText(await readGist(config.token, config.gistId), config.key));
    doc.ops.push({ id: "puhelin1", at: new Date().toISOString(), device: "puhelin", foodKey: "pasta", grams: 1000, kind: "koti", ean: "6414012345679" });
    await writeGist(config.token, config.gistId, await encryptText(JSON.stringify(doc), config.key));
  });
  await page.getByRole("tab", { name: "Varasto" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".stock-rows li", { hasText: "1 × pussi 400 g" })).toBeVisible();
});
