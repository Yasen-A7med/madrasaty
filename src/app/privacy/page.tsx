import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { buildTopNavbarLinks } from "@/lib/navbar";
import { ENTITY_CONTACT } from "@/lib/seo";

export const metadata: Metadata = {
  title: "سياسة الخصوصية وحماية بيانات الطلاب",
  description:
    "التزام منصة مدرستي بحماية بيانات الطلاب وأولياء الأمور والمعلمين وفق مبادئ قانون حماية البيانات الشخصية المصري رقم ١٥١ لسنة ٢٠٢٠.",
  alternates: {
    canonical: "/privacy",
  },
};

export const revalidate = 3600;

export default function PrivacyPolicyPage() {
  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <TopNavbar brandHref="/" links={buildTopNavbarLinks(null, "/privacy")} />

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
        <header className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-sunken)] px-3.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            <span>حماية البيانات والخصوصية • قانون ١٥١ لسنة ٢٠٢٠</span>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold text-[var(--text-primary)]">
            سياسة الخصوصية وحماية بيانات الطلاب (القُصّر)
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            تلتزم منصة مدرستي بحماية خصوصية جميع طلاب المراحل التعليمية (الابتدائية والإعدادية والثانوية) والمعلمين وأولياء الأمور وتقليل البيانات المجموعة لأدنى حد لازم لتنظيم حجز الحصص المدرسية.
          </p>
        </header>

        <section className="space-y-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-sm leading-relaxed text-[var(--text-secondary)]">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              ١. تقليل البيانات والموافقة
            </h2>
            <p className="mt-1">
              يتم جمع الاسم، البريد الإلكتروني، رقم الهاتف، المدرسة، المرحلة، الصف، والشعبة أو المسار فقط لتأكيد الحضور المدرسي وحجز المقاعد، ولا تُباع أو تُشارك هذه البيانات مع أي جهات إعلانية. بالنسبة للطلاب دون ١٨ عاماً، يتم التسجيل بعلم وموافقة ولي الأمر وفق ضوابط المدارس الشريكة.
            </p>
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              ٢. العزل الكامل بين المدارس والأمن التقني
            </h2>
            <p className="mt-1">
              تُحمى كافة الجداول بسياسات عزل صارمة (Row-Level Security) وتشفير أثناء النقل (`HTTPS / TLS 1.3`) وفي التخزين، ولا يطلع المعلم إلا على كشف طلاب حصصه المسجلين فقط.
            </p>
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)]">
              ٣. حقوق الوصول والتعديل والحذف والإبلاغ الأمني
            </h2>
            <p className="mt-1">
              يحق للطالب أو ولي الأمر طلب تعديل بياناته من صفحة الإعدادات أو طلب الحذف الكامل والنهائي للحساب عبر مسؤول النظام مباشرة على:{" "}
              <a href={`mailto:${ENTITY_CONTACT.email}`} className="font-bold text-[#012B65] hover:underline dark:text-[#F8C647]" dir="ltr">
                {ENTITY_CONTACT.email}
              </a>{" "}
              أو الهاتف{" "}
              <a href={`tel:${ENTITY_CONTACT.telephone}`} className="font-bold text-[#012B65] hover:underline dark:text-[#F8C647]" dir="ltr">
                {ENTITY_CONTACT.telephone}
              </a>
              .
            </p>
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <Link href="/" className="text-sm font-bold text-[#012B65] hover:underline dark:text-[#F8C647]">
            العودة إلى الرئيسية
          </Link>
        </div>
      </main>

      <SupportFooter />
    </div>
  );
}
