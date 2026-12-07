import type { TopNavbarLink } from "@/components/layout/TopNavbar";
import type { UserRole } from "@/infrastructure/supabase/database.types";

export interface NavbarUserIdentity {
  readonly role: UserRole;
  readonly isSuperAdmin?: boolean;
  readonly schoolSlug?: string | null;
}

/**
 * Builds role-aware, zero-dead-link primary navigation links for TopNavbar.
 * Guests never see broken school shortcuts; students never see teacher portals;
 * signed-in staff/admins jump directly to their workspace.
 */
export function buildTopNavbarLinks(
  user: NavbarUserIdentity | null | undefined,
  activeHref: string
): readonly TopNavbarLink[] {
  const mark = (items: ReadonlyArray<{ readonly href: string; readonly label: string }>) => {
    const cleanActive = activeHref.split("?")[0] ?? activeHref;
    const matches = items.filter((item) => {
      const cleanHref = item.href.split("?")[0] ?? item.href;
      if (cleanHref === "/") {
        return cleanActive === "/";
      }
      return cleanActive === cleanHref || cleanActive.startsWith(`${cleanHref}/`);
    });
    const bestHref =
      matches.sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null;

    return items.map((item) => ({
      ...item,
      active: bestHref !== null && item.href === bestHref,
    }));
  };

  if (!user) {
    return mark([
      { href: "/", label: "الرئيسية" },
      { href: "/teachers", label: "المعلمون" },
      { href: "/lectures", label: "المحاضرات" },
      { href: "/teacher/login", label: "بوابة المعلم" },
    ]);
  }

  if (user.isSuperAdmin || user.role === "super_admin") {
    return mark([
      { href: "/super-admin", label: "السوبر أدمن" },
      { href: "/super-admin/schools", label: "المدارس" },
      { href: "/super-admin/users", label: "المستخدمون" },
      { href: "/lectures", label: "المحاضرات" },
    ]);
  }

  if (user.role === "school_admin") {
    const items: Array<{ href: string; label: string }> = [
      { href: "/", label: "الرئيسية" },
    ];
    if (user.schoolSlug) {
      items.push(
        { href: `/s/${user.schoolSlug}/admin`, label: "إدارة المدرسة" },
        { href: `/s/${user.schoolSlug}/admin/teachers`, label: "المعلمون" }
      );
    }
    items.push({ href: "/lectures", label: "المحاضرات" });
    return mark(items);
  }

  if (user.role === "teacher") {
    return mark([
      { href: "/", label: "الرئيسية" },
      { href: "/teacher", label: "بوابة المعلم" },
      { href: "/teacher/booklets", label: "المذكرات" },
      { href: "/teacher/quizzes", label: "الامتحانات" },
    ]);
  }

  // Student
  const studentPortal = user.schoolSlug
    ? `/s/${user.schoolSlug}/student`
    : "/settings?setup=1";

  const studentItems: Array<{ href: string; label: string }> = [
    { href: "/", label: "الرئيسية" },
    { href: studentPortal, label: "حصصي" },
  ];

  if (user.schoolSlug) {
    studentItems.push({
      href: `/s/${user.schoolSlug}/student/schedule`,
      label: "جدولي",
    });
  }

  studentItems.push({ href: "/lectures", label: "المحاضرات" });

  return mark(studentItems);
}
