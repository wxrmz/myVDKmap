import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const HOUSE = "/house/snezhny-park-1";
const COMPARE = "/house/snezhny-park-1/vs/fregat-1";

test("city panel lists the districts and leads into one", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Владивосток" })).toBeVisible();
  await page.getByRole("link", { name: /Ленинский/ }).first().click();
  await expect(page).toHaveURL(/\/d\/leninsky$/);
});

test("house passport opens by a shared link", async ({ page }) => {
  await page.goto(HOUSE);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const section of ["Здоровье дома", "О доме", "Управляющая компания", "Капремонт"])
    await expect(page.getByText(section, { exact: true }).first()).toBeVisible();
});

test("two houses compare by a shared link and swap", async ({ page }) => {
  await page.goto(COMPARE);
  await expect(page.getByRole("heading", { name: "Сравнение домов" })).toBeVisible();
  await expect(page.getByText("Здоровье дома", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Поменять местами" }).click();
  await expect(page).toHaveURL(/\/house\/fregat-1\/vs\/snezhny-park-1$/);
});

test("a reload goes back to the city map", async ({ page }) => {
  await page.goto(HOUSE);
  await page.reload();
  await expect(page).toHaveURL(/\/$/);
});

test("issue page opens by a shared link", async ({ page }) => {
  await page.goto("/issue/iss-001");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("another site cannot change data", async ({ request }) => {
  const res = await request.post("/api/issues", { headers: { "sec-fetch-site": "cross-site" }, data: {} });
  expect(res.status()).toBe(403);
});

for (const path of ["/", HOUSE, COMPARE]) {
  test(`no serious accessibility faults on ${path}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).exclude("canvas").exclude('[class*="mapgl_"]').analyze();
    const serious = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`)).toEqual([]);
  });
}
