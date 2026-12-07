import { describe, expect, it } from "vitest";
import { buildTopNavbarLinks } from "@/lib/navbar";

describe("buildTopNavbarLinks", () => {
  it("keeps guest navbar focused with teachers directory, global lectures, and teacher login", () => {
    const links = buildTopNavbarLinks(null, "/");
    expect(links.map((l) => l.href)).toEqual([
      "/",
      "/teachers",
      "/lectures",
      "/teacher/login",
    ]);
    expect(links[0]?.active).toBe(true);
  });

  it("locks student navbar to student portals and lectures without teacher links", () => {
    const links = buildTopNavbarLinks(
      { role: "student", schoolSlug: "ali-bin-abi-talib" },
      "/s/ali-bin-abi-talib/student"
    );
    expect(links.map((l) => l.href)).toEqual([
      "/",
      "/s/ali-bin-abi-talib/student",
      "/s/ali-bin-abi-talib/student/schedule",
      "/lectures",
    ]);
  });

  it("locks teacher navbar to teacher hub, booklets, and quizzes", () => {
    const links = buildTopNavbarLinks({ role: "teacher" }, "/teacher");
    expect(links.map((l) => l.href)).toEqual([
      "/",
      "/teacher",
      "/teacher/booklets",
      "/teacher/quizzes",
    ]);
  });

  it("locks super_admin navbar to super-admin routes without default school shortcut", () => {
    const links = buildTopNavbarLinks(
      { role: "super_admin", isSuperAdmin: true },
      "/super-admin/users"
    );
    expect(links.map((l) => l.href)).toEqual([
      "/super-admin",
      "/super-admin/schools",
      "/super-admin/users",
      "/lectures",
    ]);
  });
});
