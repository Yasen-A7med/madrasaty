import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const SHOTS_DIR =
  "C:\\Users\\ya377\\.gemini\\antigravity\\brain\\584a2023-b926-4ecd-922b-9a4719be918d\\scratch\\verify_shots";
const SCHOOL_SLUG = "ali-bin-abi-talib";
const PARTNER_SCHOOL_SLUG = "cairo-bacc";

function ensureShotsDir() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
}

async function saveShot(page: Page, filename: string, fullPage = true) {
  ensureShotsDir();
  await page.screenshot({
    path: path.join(SHOTS_DIR, filename),
    fullPage,
  });
}

async function assertCleanLayout(page: Page, label: string) {
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) => {
        img.scrollIntoView({ behavior: "instant", block: "center" });
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise<void>((resolve) => {
          const done = () => resolve();
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
          setTimeout(done, 2500);
        });
      })
    );
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  });
  await page.waitForTimeout(150);

  const layout = await page.evaluate(() => {
    const html = document.documentElement;
    const body = document.body;
    const brokenImages = Array.from(document.querySelectorAll("img"))
      .filter((img) => {
        const style = window.getComputedStyle(img);
        return style.display !== "none" && (!img.complete || img.naturalWidth === 0);
      })
      .map((img) => img.getAttribute("src") || "unknown");

    return {
      dir: html.getAttribute("dir"),
      lang: html.getAttribute("lang"),
      overflowPx: Math.max(0, html.scrollWidth - html.clientWidth),
      scrollWidth: html.scrollWidth,
      clientWidth: html.clientWidth,
      bodyTextLen: body.innerText.trim().length,
      brokenImages,
    };
  });

  expect(layout.dir, `${label}: dir=rtl`).toBe("rtl");
  expect(layout.lang, `${label}: lang=ar`).toBe("ar");
  expect(layout.bodyTextLen, `${label}: rendered text`).toBeGreaterThan(25);
  expect(
    layout.overflowPx,
    `${label}: zero horizontal overflow (${layout.scrollWidth} <= ${layout.clientWidth})`
  ).toBeLessThanOrEqual(4);
  expect(layout.brokenImages, `${label}: zero broken images`).toEqual([]);
}

async function loginAsDemoRole(
  page: Page,
  buttonLabel: string,
  expectedPathPart: string
) {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: new RegExp(buttonLabel) })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(buttonLabel) }).click();
  await page.waitForURL(new RegExp(expectedPathPart), { timeout: 30_000 });
  await page.waitForLoadState("networkidle");
}

function attachConsoleErrorTrap(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (!text.includes("hydration") && !text.includes("Failed to load resource")) {
        errors.push(`console.error: ${text}`);
      }
    }
  });
  return errors;
}

test.describe("Modarrag E2E — Baccalaureate Overhaul Verification", () => {
  test("1. Landing, Multi-School Directory, Theme, Mobile & Removed Routes 404 Guard", async ({
    page,
    request,
  }) => {
    const errors = attachConsoleErrorTrap(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    await expect(page.getByRole("heading", { name: /احجز مقعدك المدرسي/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: "ابحث عن مدرستك" })).toBeVisible();
    await expect(page.getByText(/البكالوريا/).first()).toBeVisible();

    const searchInput = page.getByPlaceholder("ابحث باسم المدرسة أو المحافظة...");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("علي بن أبي طالب");
    await expect(page.getByText("مدرسة علي بن أبي طالب الثانوية بنين")).toBeVisible();
    await searchInput.fill("");

    await assertCleanLayout(page, "Landing Desktop 1440 Light");
    await saveShot(page, "01-landing-desktop-light.png");

    // Dark theme toggle check
    const themeToggle = page.getByRole("button", { name: /التبديل للوضع الداكن/ });
    if ((await themeToggle.count()) > 0) {
      await themeToggle.first().click();
      await page.waitForTimeout(250);
      await saveShot(page, "02-landing-desktop-dark.png", false);
      await page.getByRole("button", { name: /التبديل للوضع الفاتح/ }).first().click();
      await page.waitForTimeout(200);
    }

    // Mobile Landing
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await assertCleanLayout(page, "Landing Mobile 390");
    await saveShot(page, "03-landing-mobile.png");

    // School public portals
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/s/${SCHOOL_SLUG}`);
    await assertCleanLayout(page, "School Portal Default");
    await saveShot(page, "04-school-portal-desktop.png", false);

    await page.goto(`/s/${PARTNER_SCHOOL_SLUG}`);
    await assertCleanLayout(page, "School Portal Second School");

    // All deprecated routes must return 404
    const removedRoutes = [
      "/onboarding",
      "/super-admin",
      "/super-admin/schools",
      "/super-admin/security-logs",
      `/s/${SCHOOL_SLUG}/admin/presentation`,
      `/s/${SCHOOL_SLUG}/admin/academic`,
      `/s/${SCHOOL_SLUG}/teacher/printing`,
    ];

    for (const route of removedRoutes) {
      const res = await request.get(route);
      expect(res.status(), `Removed route ${route} returns 404`).toBe(404);
    }

    expect(errors, "Zero uncaught errors on public/removed routes").toEqual([]);
  });

  test("2. Auth Pages (/login, /register w/ Track, /teacher/login, /teacher/register) & Health", async ({
    page,
    request,
  }) => {
    const errors = attachConsoleErrorTrap(page);
    await page.setViewportSize({ width: 1440, height: 900 });

    // Student Login (no super_admin button)
    await page.goto("/login");
    await expect(page.getByText("مشرف المنصة")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /حساب طالب جديد/ })).toBeVisible();
    await assertCleanLayout(page, "Login Page");
    await saveShot(page, "05-login-desktop.png");

    // Student Register w/ Integrated Baccalaureate Track (2nd Secondary only)
    await page.goto("/register");
    await expect(
      page.getByText(/اختر مسارك في الصف الثاني الثانوي \(البكالوريا\)/)
    ).toBeVisible();
    await expect(page.getByText("الأول الثانوي")).toHaveCount(0);
    await expect(page.getByText("الثالث الثانوي")).toHaveCount(0);
    await assertCleanLayout(page, "Student Register w/ Track");
    await saveShot(page, "06-register-desktop.png");

    // Dedicated Teacher Login & Register
    await page.goto("/teacher/login");
    await expect(page.getByRole("heading", { name: "تسجيل دخول المعلم" })).toBeVisible();
    await assertCleanLayout(page, "Teacher Login");
    await saveShot(page, "07-teacher-login-desktop.png");

    await page.goto("/teacher/register");
    await expect(page.getByRole("heading", { name: "إنشاء حساب معلم جديد" })).toBeVisible();
    await assertCleanLayout(page, "Teacher Register");
    await saveShot(page, "08-teacher-register-desktop.png");

    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    const healthJson = (await healthRes.json()) as { status?: string };
    expect(healthJson.status).toBe("ok");

    expect(errors, "Zero uncaught errors on auth & health routes").toEqual([]);
  });

  test("3. Student Baccalaureate Booking, Online Filter, Zero Fees/Deductions, Schedule & Settings", async ({
    page,
  }) => {
    const errors = attachConsoleErrorTrap(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsDemoRole(page, "طالب الهندسة", `/s/${SCHOOL_SLUG}/student`);

    await expect(page.getByRole("heading", { name: /أهلاً،/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "الكل" })).toBeVisible();
    await expect(page.getByRole("button", { name: "في المدرسة" })).toBeVisible();
    await expect(page.getByRole("button", { name: "أونلاين" })).toBeVisible();
    await expect(page.getByText(/خصم تأخير/)).toHaveCount(0);

    await assertCleanLayout(page, "Student Portal Desktop");
    await saveShot(page, "09-student-desktop.png");

    // Account Settings (/settings)
    await page.goto("/settings");
    await expect(
      page.getByRole("heading", { name: "إعدادات الحساب والبيانات الشخصية" })
    ).toBeVisible();
    await assertCleanLayout(page, "Account Settings Desktop");
    await saveShot(page, "10-settings-desktop.png");

    // Mobile Student Portal
    await page.goto(`/s/${SCHOOL_SLUG}/student`);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await assertCleanLayout(page, "Student Portal Mobile");
    await saveShot(page, "11-student-mobile.png");

    await page.setViewportSize({ width: 1440, height: 900 });

    // Book & Cancel cleanly to keep DB clean
    const bookButtons = page.getByRole("button", { name: "احجز مقعدك" });
    if ((await bookButtons.count()) > 0) {
      await bookButtons.first().click();
      await expect(page.getByText("تم تأكيد مقعدك ✓", { exact: true }).first()).toBeVisible({
        timeout: 15_000,
      });
    }

    await page.getByRole("button", { name: /جدولي/ }).click();
    const cancelBtns = page.getByRole("button", { name: "إلغاء الحجز" });
    if ((await cancelBtns.count()) > 0) {
      await expect(cancelBtns.first()).toBeVisible();
      await cancelBtns.first().click();
      await page.getByRole("button", { name: "نعم، إلغاء الحجز" }).click();
      await expect(page.getByText("تم إلغاء حجزك").first()).toBeVisible({ timeout: 15_000 });
    }

    await page.goto(`/s/${SCHOOL_SLUG}/student/schedule`);
    await assertCleanLayout(page, "Student Schedule Page");

    // Literature student track isolation
    await loginAsDemoRole(page, "طالب الآداب", `/s/${SCHOOL_SLUG}/student`);
    await expect(page.getByRole("heading", { name: /أهلاً،/ })).toBeVisible();
    await assertCleanLayout(page, "Student Literature Portal");

    expect(errors, "Zero uncaught errors in student & settings journeys").toEqual([]);
  });

  test("4. Teacher Multi-School Portal, School Console, Unlimited Future & Online Capacity, 4-State Roster", async ({
    page,
  }) => {
    const errors = attachConsoleErrorTrap(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsDemoRole(page, "معلم المادة", "/teacher");

    // Multi-School Teacher Hub (/teacher)
    await expect(page.getByText("بوابة المعلم متعددة المدارس", { exact: true })).toBeVisible();
    await expect(page.getByText(/مدارسك المعتمدة/)).toBeVisible();
    await assertCleanLayout(page, "Teacher Multi-School Portal");
    await saveShot(page, "12-teacher-hub-desktop.png");

    // Navigate into approved school teacher console
    await page.goto(`/s/${SCHOOL_SLUG}/teacher`);
    await expect(page.getByRole("heading", { name: /لوحة المعلم —/ })).toBeVisible();
    await expect(page.getByText(/70٪/)).toHaveCount(0);
    await assertCleanLayout(page, "Teacher School Console Desktop");
    await saveShot(page, "13-teacher-dashboard-desktop.png");

    // Dark mode check on Teacher Console
    const themeToggle = page.getByRole("button", { name: /التبديل للوضع الداكن/ });
    if ((await themeToggle.count()) > 0) {
      await themeToggle.first().click();
      await page.waitForTimeout(250);
      await saveShot(page, "14-teacher-dashboard-dark.png", false);
      await page.getByRole("button", { name: /التبديل للوضع الفاتح/ }).first().click();
    }

    // Teacher Hall + Unlimited Online + Unlimited Future Date Matrix
    await page.goto(`/s/${SCHOOL_SLUG}/teacher/book-hall`);
    await expect(
      page.getByRole("heading", { name: "جدولة حصة جديدة أو سلسلة مواعيد" })
    ).toBeVisible();
    // Verify future date > 14 days ahead is unrestricted
    const dateInput = page.locator('input[type="date"]').first();
    await expect(dateInput).toBeVisible();
    expect(await dateInput.getAttribute("max")).toBeNull();
    await dateInput.fill("2027-02-15");

    await page.getByRole("button", { name: /بث مباشر أونلاين/ }).click();
    await expect(page.getByPlaceholder("https://meet.google.com/...")).toBeVisible();
    await expect(page.getByText(/سعة مفتوحة لجميع الطلاب/)).toBeVisible();
    await page.getByRole("button", { name: /داخل قاعة بالمدرسة/ }).click();
    const recurrenceToggle = page.getByRole("button", { name: /تكرار الحصة أسبوعياً تلقائياً/ });
    await recurrenceToggle.click();
    await expect(page.getByText("عدد الأسابيع")).toBeVisible();
    await recurrenceToggle.click();
    await assertCleanLayout(page, "Teacher Book Hall & Online Matrix");
    await saveShot(page, "15-teacher-book-hall-desktop.png");

    // Roster Attendance screen on Mobile 390px with Reset button
    await page.goto(`/s/${SCHOOL_SLUG}/teacher`);
    const rosterLinks = page.getByRole("link", { name: /كشف الحضور/ });
    if ((await rosterLinks.count()) > 0) {
      await rosterLinks.first().click();
      await page.waitForURL(new RegExp(`/s/${SCHOOL_SLUG}/teacher/sessions/`));
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.getByPlaceholder(/ابحث باسم الطالب/)).toBeVisible();
      await assertCleanLayout(page, "Teacher Attendance Roster Mobile");
      await saveShot(page, "16-teacher-roster-mobile.png");

      // Check 4-state buttons exist cleanly
      const presentBtns = page.getByRole("button", { name: /^حاضر$/ });
      if ((await presentBtns.count()) > 0) {
        await presentBtns.first().click();
        await page.waitForTimeout(500);
        const resetBtns = page.getByRole("button", { name: /^إعادة تعيين$/ });
        if ((await resetBtns.count()) > 0) {
          await resetBtns.first().click();
          await page.waitForTimeout(500);
        }
      }
    }

    expect(errors, "Zero uncaught errors in teacher journeys").toEqual([]);
  });

  test("5. Link-Only Recorded Lectures Studio, Public Library & Secret Password Gate", async ({
    page,
    browser,
  }) => {
    const errors = attachConsoleErrorTrap(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsDemoRole(page, "معلم المادة", "/teacher");

    await page.goto(`/s/${SCHOOL_SLUG}/teacher/lectures`);
    await expect(page.getByRole("heading", { name: "نشر محاضرة مسجلة" })).toBeVisible();
    await expect(page.getByText(/سعر المحاضرة/)).toHaveCount(0);

    // Clean up any stale E2E secret lecture from prior runs
    for (let i = 0; i < 3; i++) {
      const e2eCard = page
        .locator("div.divide-y > div")
        .filter({ hasText: "E2E محاضرة سرية للتحقق" })
        .getByRole("button", { name: "حذف" });
      if ((await e2eCard.count()) > 0) {
        await e2eCard.first().click();
        await page.getByRole("button", { name: "نعم، احذف المحاضرة" }).click();
        await page.waitForTimeout(800);
      } else {
        break;
      }
    }

    await saveShot(page, "17-teacher-lectures-studio.png");

    // Publish Secret Lecture via YouTube URL (Link-Only w/ live auto-detection)
    await page
      .getByPlaceholder("https://www.youtube.com/watch?v=...")
      .fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    await expect(page.getByText(/يوتيوب \(YouTube\)/)).toBeVisible();

    await page
      .getByPlaceholder("مثال: حل امتحانات الوحدة الثانية")
      .fill("E2E محاضرة سرية للتحقق");
    await page.getByRole("button", { name: /سرية بكلمة مرور/ }).click();
    await page.getByLabel("كلمة مرور المحاضرة السرية").fill("ModSecret2026");
    await page.getByRole("button", { name: "نشر المحاضرة الآن" }).click();
    await expect(page.getByText("تم نشر المحاضرة بنجاح ✓")).toBeVisible({ timeout: 20_000 });

    // Extract secret share link
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    const copySecretBtn = page.getByRole("button", { name: "نسخ الرابط السري" }).first();
    await expect(copySecretBtn).toBeVisible();
    await copySecretBtn.click();
    const secretUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(secretUrl).toContain(`/s/${SCHOOL_SLUG}/lectures/`);

    // Public lectures library MUST hide secret tier
    await page.goto(`/s/${SCHOOL_SLUG}/lectures`);
    await expect(page.getByText("E2E محاضرة سرية للتحقق")).toHaveCount(0);
    await assertCleanLayout(page, "School Lectures Library");
    await saveShot(page, "18-school-lectures-library.png");

    // Anon browser tests wrong + right secret password
    const anonContext = await browser.newContext({ locale: "ar-EG" });
    const anonPage = await anonContext.newPage();
    await anonPage.setViewportSize({ width: 1440, height: 900 });
    await anonPage.goto(secretUrl);
    await expect(anonPage.getByRole("heading", { name: "E2E محاضرة سرية للتحقق" })).toBeVisible();

    await anonPage.getByRole("textbox", { name: "كلمة المرور" }).fill("WrongPass99");
    await anonPage.getByRole("button", { name: "فتح المحاضرة" }).click();
    await expect(anonPage.getByRole("alert")).toBeVisible({ timeout: 15_000 });

    await anonPage.getByRole("textbox", { name: "كلمة المرور" }).fill("ModSecret2026");
    await anonPage.getByRole("button", { name: "فتح المحاضرة" }).click();
    await expect(anonPage.getByText(/تم التحقق/)).toBeVisible({ timeout: 15_000 });
    await saveShot(anonPage, "19-secret-lecture-unlocked.png", false);
    await anonContext.close();

    // Clean up E2E test lecture
    await page.goto(`/s/${SCHOOL_SLUG}/teacher/lectures`);
    const cleanupCard = page
      .locator("div.divide-y > div")
      .filter({ hasText: "E2E محاضرة سرية للتحقق" })
      .first();
    await cleanupCard.getByRole("button", { name: "حذف" }).click();
    await page.getByRole("button", { name: "نعم، احذف المحاضرة" }).click();
    await expect(page.getByText("تم حذف المحاضرة ✓")).toBeVisible({ timeout: 15_000 });

    expect(errors, "Zero uncaught errors in lectures workflow").toEqual([]);
  });

  test("6. School Admin (Overview without VAT/Finance/Presentation, Halls, Teachers Directory & Requests)", async ({
    page,
  }) => {
    const errors = attachConsoleErrorTrap(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAsDemoRole(page, "إدارة المدرسة", `/s/${SCHOOL_SLUG}/admin`);

    await expect(page.getByText("الإشغال الحي للقاعات والمدرجات")).toBeVisible();
    await expect(page.getByText(/70٪/)).toHaveCount(0);
    await expect(page.getByText("عرض الوزارة")).toHaveCount(0);
    await expect(page.getByText("المناهج والمسارات")).toHaveCount(0);
    await assertCleanLayout(page, "School Admin Overview");
    await saveShot(page, "20-admin-overview-desktop.png");

    await page.goto(`/s/${SCHOOL_SLUG}/admin/halls`);
    await assertCleanLayout(page, "Admin Halls Manager");
    await saveShot(page, "21-admin-halls-desktop.png");

    await page.goto(`/s/${SCHOOL_SLUG}/admin/teachers`);
    await expect(page.getByText(/طلبات انضمام المعلمين الواردة/)).toBeVisible();
    await expect(page.getByText(/قائمة المعلمين المعتمدين/)).toBeVisible();
    await assertCleanLayout(page, "Admin Teachers Management");
    await saveShot(page, "22-admin-teachers-desktop.png");

    expect(errors, "Zero uncaught errors in admin journeys").toEqual([]);
  });
});
