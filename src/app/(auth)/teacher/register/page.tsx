import type { Metadata } from "next";
import { listBaccalaureateRegistrationCatalog } from "@/application/account/actions";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { TeacherAuthClient } from "@/components/teacher/TeacherAuthClient";
import { buildTopNavbarLinks } from "@/lib/navbar";

export const metadata: Metadata = {
  title: "إنشاء حساب معلم جديد — مُدَرَّج",
  robots: { index: false, follow: true },
};

export const dynamic = "force-dynamic";

export default async function TeacherRegisterPage() {
  const schoolsCatalog = await listBaccalaureateRegistrationCatalog();

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar
        brandHref="/"
        links={buildTopNavbarLinks(null, "/teacher/login")}
      />
      <main className="mx-auto flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 py-8 sm:px-6">
        <TeacherAuthClient
          mode="register"
          schoolsCatalog={schoolsCatalog}
        />
      </main>
      <SupportFooter />
    </div>
  );
}
