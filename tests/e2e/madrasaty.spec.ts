import { test, expect, type Page } from "@playwright/test";

const EXPECTED_SITE_URL =
  process.env.PLAYWRIGHT_BASE_URL ?? "https://madrasaty-eg.vercel.app";

const PUBLIC_PAGES = [
  "/",
  "/teachers",
  "/booklets",
  "/quizzes",
  "/guide",
  "/curriculum",
  "/baccalaureate",
  "/lectures",
  "/about",
  "/faq",
  "/privacy",
  "/login",
  "/register",
  "/teacher/login",
  "/teacher/register",
];

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return doc.scrollWidth - window.innerWidth;
  });
  expect(overflow).toBeLessThanOrEqual(2);
}

test.describe("Madrasaty (منصة مدرستي) Public Routes & Brand Verification", () => {
  test("health endpoint, manifest, robots, and sitemap reflect Madrasaty", async ({
    request,
  }) => {
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.service).toBe("madrasaty");

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifestJson = await manifestRes.json();
    expect(manifestJson.short_name).toBe("مدرستي");
    expect(manifestJson.theme_color).toBe("#011738");

    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain("/curriculum");
    expect(robotsText).toContain("madrasaty-eg.vercel.app");

    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain("/curriculum");
    expect(sitemapText).toContain("madrasaty-eg.vercel.app");
    expect(sitemapText.toLowerCase()).not.toContain("modarrag");

    const llmsRes = await request.get("/llms.txt");
    expect(llmsRes.status()).toBe(200);
    const llmsText = await llmsRes.text();
    expect(llmsText).toContain("madrasaty-eg.vercel.app");
    expect(llmsText).toContain("مدرستي");
    expect(llmsText.toLowerCase()).not.toContain("modarrag");

    // Verify both /api/auth/google-signup?role=teacher and /api/auth/google-login?role=teacher redirect cleanly
    for (const endpoint of [
      "/api/auth/google-signup?role=teacher",
      "/api/auth/google-login?role=teacher&next=/teacher",
    ]) {
      const oauthRes = await request.get(endpoint, { maxRedirects: 0 });
      expect([302, 307]).toContain(oauthRes.status());
      const locHeader = oauthRes.headers()["location"] ?? "";
      expect(locHeader).toContain("accounts.google.com/o/oauth2/v2/auth");
      const locUrl = new URL(locHeader);
      expect(locUrl.searchParams.get("redirect_uri")).toContain("/api/auth/google-callback");
      const rawState = locUrl.searchParams.get("state") ?? "";
      const payload = JSON.parse(
        Buffer.from(rawState.split(".")[0] ?? "", "base64url").toString("utf8")
      ) as { role?: string; next?: string };
      expect(payload.role).toBe("teacher");
      expect(payload.next).toBe("/teacher");
    }
  });

  test("homepage renders Madrasaty emblem, slogan, K-12 overview, and zero Modarrag traces", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });

    await expect(page).toHaveTitle(/منصة مدرستي/);
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).toContain("تعلم .. تطور .. تحقق مستقبلك");
    expect(bodyText).toContain("المرحلة الابتدائية");
    expect(bodyText).toContain("المرحلة الإعدادية");
    expect(bodyText).toContain("الثانوية العامة");
    expect(bodyText).toContain("نظام البكالوريا المصرية");
    expect(bodyText.toLowerCase()).not.toContain("modarrag");
    expect(bodyText).not.toContain("مُدَرَّج");

    const logo = page.locator('img[src*="madrasaty-logo"]').first();
    await expect(logo).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test("/curriculum displays all 15 Egyptian Public Arabic grades without Languages or Azhar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/curriculum", { waitUntil: "domcontentloaded" });

    const articlesText = (await page.locator("article").allInnerTexts()).join("\n");
    expect(articlesText).toContain("الصف الأول الابتدائي");
    expect(articlesText).toContain("الصف السادس الابتدائي");
    expect(articlesText).toContain("الصف الثالث الإعدادي");
    expect(articlesText).toContain("الصف الأول الثانوي — عام");
    expect(articlesText).toContain("الصف الثالث الثانوي — عام");
    expect(articlesText).toContain("الصف الأول الثانوي — بكالوريا");
    expect(articlesText).toContain("الصف الثالث الثانوي — بكالوريا");
    expect(articlesText).not.toContain("Connect Plus");
    expect(articlesText).not.toContain("ماث");
    expect(articlesText).not.toContain("ساينس");
    expect(articlesText).not.toContain("الفقه");
    await assertNoHorizontalOverflow(page);
  });

  test("/lectures exposes Stage, Secondary System, Grade, Track, and Subject filters", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/lectures", { waitUntil: "networkidle" });

    await expect(page.getByText("١. المرحلة التعليمية")).toBeVisible();
    await page.getByRole("button", { name: "المرحلة الثانوية" }).click();
    await expect(page.getByText("٢. النظام التعليمي الثانوي")).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test("/register cascades smoothly across Primary, Preparatory, General Secondary, and Baccalaureate", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/register", { waitUntil: "domcontentloaded" });

    const stageLabel = page.getByText("١. المرحلة الدراسية");
    await expect(stageLabel).toBeVisible({ timeout: 20_000 });

    const gradeSelect = page.locator("#k12-grade-select");

    await page.getByRole("button", { name: "الابتدائي" }).click();
    await expect(gradeSelect).toContainText("الصف الأول الابتدائي");

    await page.getByRole("button", { name: "الإعدادي" }).click();
    await expect(gradeSelect).toContainText("الصف الثالث الإعدادي");

    await page.getByRole("button", { name: "الثانوي" }).click();
    await page.getByRole("button", { name: "الثانوية العامة (النظام الحديث)" }).click();
    await expect(gradeSelect).toContainText("الصف الثالث الثانوي — عام");

    await page.getByRole("button", { name: "نظام البكالوريا المصرية" }).click();
    await expect(gradeSelect).toContainText("الصف الثاني الثانوي (نظام البكالوريا)");
    await assertNoHorizontalOverflow(page);
  });

  test("/teacher/register advances smoothly across 2-step wizard with multi-subject & grade picker", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/teacher/register", { waitUntil: "domcontentloaded" });

    await page.getByPlaceholder("مثال: أ/ أحمد محمد").fill("أحمد محمود علي");
    await page.getByPlaceholder("01012345678").fill("01012345678");
    await page.getByPlaceholder("name@example.com").fill("teacher-ui@example.com");
    await page.getByPlaceholder("••••••••").fill("TeacherPass99#");
    await page.getByRole("button", { name: /التالي: اختر المواد والصفوف/ }).click();

    await expect(page.getByText("المواد التي تدرسها")).toBeVisible();
    await expect(page.getByText("الصفوف الدراسية")).toBeVisible();
    await expect(page.getByRole("button", { name: /الفيزياء/ })).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test("first-time onboarding guide opens on /, completes smoothly, and stays dismissed across reload", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });

    const dialog = page.getByRole("dialog", { name: /دليل البداية السريعة/ });
    await expect(dialog).toBeVisible({ timeout: 5_000 });

    await dialog.getByRole("button", { name: "أنا معلم" }).click();
    await expect(dialog.getByText("١. سجّل وحدد موادك وصفوفك")).toBeVisible();
    await dialog.getByRole("button", { name: "إغلاق الدليل" }).click();
    await expect(dialog).toBeHidden();

    // Mobile bottom nav is visible on phone & hidden on desktop
    const mobileNav = page.getByRole("navigation", { name: "التنقل السفلي للجوال" });
    await expect(mobileNav).toBeVisible();

    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(mobileNav).toBeHidden();

    // Dismissal persists on reload
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(900);
    await expect(dialog).toBeHidden();
  });

  test("all public pages render cleanly at desktop (1440px) and mobile (390px) in light & dark modes", async ({
    page,
  }) => {
    for (const route of PUBLIC_PAGES) {
      await page.setViewportSize({ width: 1440, height: 900 });
      const res = await page.goto(route, { waitUntil: "domcontentloaded" });
      expect(res?.status(), `Desktop status for ${route}`).toBeLessThan(400);
      await assertNoHorizontalOverflow(page);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(() => {
        document.documentElement.classList.add("dark");
      });
      await assertNoHorizontalOverflow(page);
      await page.evaluate(() => {
        document.documentElement.classList.remove("dark");
      });
    }

    // Keep expected URL constant exercised for environment awareness
    expect(EXPECTED_SITE_URL.toLowerCase()).not.toContain("modarrag");
  });
});
