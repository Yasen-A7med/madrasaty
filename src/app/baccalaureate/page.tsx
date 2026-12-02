import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, BookOpen, CheckCircle2, GraduationCap, Layers, ShieldCheck } from "lucide-react";
import { getCurrentUserContext } from "@/application/auth/actions";
import { SupportFooter } from "@/components/layout/SupportFooter";
import { TopNavbar } from "@/components/layout/TopNavbar";
import { TrackArtwork } from "@/components/brand/TrackIcon";
import { getUserRoleLabel } from "@/lib/formatters";
import { buildTopNavbarLinks } from "@/lib/navbar";
import {
  buildBaccalaureateGuideJsonLd,
  buildBreadcrumbJsonLd,
  safeJsonLd,
} from "@/lib/seo";

export const metadata: Metadata = {
  title: "الدليل الشامل لنظام البكالوريا المصرية ٢٠٢٦ / ٢٠٢٧ — الصف الثاني الثانوي",
  description:
    "توزيع درجات الصف الثاني الثانوي في البكالوريا المصرية (٤٠٠ درجة)، المواد المشتركة الثلاث، اختيار مادة تخصصية واحدة من المسارات الأربعة، نظام الامتحانات والتحسين، ومقارنة البكالوريا بالثانوية العامة.",
  keywords: [
    "نظام البكالوريا المصرية 2026",
    "نظام البكالوريا المصرية 2027",
    "توزيع درجات تانية ثانوي بكالوريا",
    "400 درجة البكالوريا المصرية",
    "مسار الهندسة وعلوم الحاسب البرمجة والذكاء الاصطناعي",
    "مسار الطب وعلوم الحياة بكالوريا",
    "الثقافة المالية تانية ثانوي بكالوريا",
    "تحسين البكالوريا المصرية 200 جنيه",
  ],
  alternates: {
    canonical: "/baccalaureate",
  },
  openGraph: {
    title: "الدليل الشامل لنظام البكالوريا المصرية ٢٠٢٦ / ٢٠٢٧ | مُدَرَّج",
    description:
      "كل ما يحتاجه الطالب وولي الأمر عن ٤٠٠ درجة الصف الثاني الثانوي، المسارات الأربعة، والمواد المضافة وخارج المجموع.",
    url: "/baccalaureate",
    type: "article",
  },
};

export const dynamic = "force-dynamic";

const TRACK_DETAILS = [
  {
    code: "medicine_life_sciences",
    title: "مسار الطب وعلوم الحياة",
    english: "Medicine & Life Sciences Track",
    hex: "#059669",
    choices: ["الفيزياء", "الرياضيات"],
    summary:
      "مخصص للراغبين في الكليات الطبية والصحية والعلوم الحيوية؛ يختار الطالب في الصف الثاني الثانوي مادة واحدة فقط: الفيزياء أو الرياضيات (١٠٠ درجة).",
  },
  {
    code: "engineering_cs",
    title: "مسار الهندسة وعلوم الحاسب",
    english: "Engineering & Computer Science Track",
    hex: "#0A66C2",
    choices: ["الكيمياء", "البرمجة والذكاء الاصطناعي"],
    summary:
      "يؤهل لكليات الهندسة والحاسبات والذكاء الاصطناعي؛ يختار الطالب مادة واحدة فقط: الكيمياء أو البرمجة والذكاء الاصطناعي (١٠٠ درجة).",
  },
  {
    code: "business",
    title: "مسار الأعمال",
    english: "Business Track",
    hex: "#D97706",
    choices: ["المحاسبة", "إدارة الأعمال"],
    summary:
      "مسار التجارة والاقتصاد والتمويل؛ يختار الطالب مادة تخصصية واحدة فقط: المحاسبة أو إدارة الأعمال (١٠٠ درجة).",
  },
  {
    code: "arts_humanities",
    title: "مسار الآداب والفنون",
    english: "Arts & Humanities Track",
    hex: "#7C3AED",
    choices: ["علم النفس", "اللغة الأجنبية الثانية (فرنسية / ألمانية / إيطالية)"],
    summary:
      "يؤهل لكليات الآداب والإعلام والألسن والفنون؛ يختار الطالب مادة واحدة فقط: علم النفس أو اللغة الأجنبية الثانية (١٠٠ درجة).",
  },
] as const;

export default async function BaccalaureateGuidePage() {
  const userCtx = await getCurrentUserContext().catch(() => null);
  const navLinks = buildTopNavbarLinks(
    userCtx
      ? {
          role: userCtx.role,
          isSuperAdmin: userCtx.isSuperAdmin,
          schoolSlug: userCtx.schoolSlug,
        }
      : null,
    "/baccalaureate"
  );

  const guideSchemas = buildBaccalaureateGuideJsonLd();
  const breadcrumbSchema = buildBreadcrumbJsonLd([
    { name: "الرئيسية", path: "/" },
    { name: "دليل البكالوريا المصرية ٢٠٢٦/٢٠٢٧", path: "/baccalaureate" },
  ]);

  return (
    <div className="ambient-mesh min-h-dvh text-[var(--text-primary)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: safeJsonLd([...guideSchemas, breadcrumbSchema]),
        }}
      />

      <TopNavbar
        brandHref="/"
        links={navLinks}
        user={
          userCtx
            ? {
                role: userCtx.role,
                roleLabelAr: getUserRoleLabel(userCtx.role, "ar"),
                codeLabel: userCtx.fullName,
              }
            : null
        }
      />

      <main className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6">
        {/* Breadcrumb */}
        <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
          <Link href="/" className="hover:text-[var(--text-primary)]">
            الرئيسية
          </Link>
          <span>/</span>
          <span className="font-semibold text-[var(--text-primary)]">
            دليل البكالوريا المصرية ٢٠٢٦ / ٢٠٢٧
          </span>
        </nav>

        {/* Hero / Direct Answer Summary for Search & AI */}
        <header className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-sm sm:p-9">
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-sunken)] px-3.5 py-1.5 text-xs font-bold text-[#0A66C2] dark:text-cyan-300">
            <GraduationCap className="h-4 w-4" />
            <span>المرجع الرسمي المحدّث • القرار الوزاري ٢١٣ لسنة ٢٠٢٥ والقرار ١٥٠ لسنة ٢٠٢٦</span>
          </div>

          <h1 className="mt-4 text-3xl font-extrabold leading-tight text-[var(--text-primary)] sm:text-4xl">
            الدليل الشامل لنظام البكالوريا المصرية ٢٠٢٦ / ٢٠٢٧ — الصف الثاني الثانوي
          </h1>

          <p className="mt-4 text-base leading-relaxed text-[var(--text-secondary)]">
            يعتمد الصف الثاني الثانوي في نظام البكالوريا المصرية على <strong>٤٠٠ درجة فقط</strong>{" "}
            (من إجمالي ٦٠٠ درجة للشهادة)، موزعة على <strong>٤ مواد أساسية مضافة للمجموع</strong>{" "}
            بواقع ١٠٠ درجة لكل مادة: <strong>٣ مواد مشتركة إلزامية</strong> لجميع الطلاب، بالإضافة إلى{" "}
            <strong>مادة تخصصية واحدة فقط</strong> يختارها الطالب داخل أحد المسارات الأربعة.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4">
              <p className="text-xs font-semibold text-[var(--text-muted)]">إجمالي درجات تانية ثانوي</p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">٤٠٠ / ٦٠٠</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">٤ مواد × ١٠٠ درجة</p>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4">
              <p className="text-xs font-semibold text-[var(--text-muted)]">مواصفات الامتحان</p>
              <p className="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">٥٠٪ مقالي + ٥٠٪ MCQ</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">تقييم إلكتروني متوازن</p>
            </div>
            <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-4">
              <p className="text-xs font-semibold text-[var(--text-muted)]">فرص التحسين</p>
              <p className="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">مايو مجاناً + يوليو</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">٢٠٠ ج.م للمادة في محاولة التحسين</p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0A66C2] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#08529E]"
            >
              <span>أنشئ حسابك وحدد مسارك</span>
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Link
              href="/lectures"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-5 py-2.5 text-sm font-bold text-[var(--text-primary)] transition hover:border-[#0A66C2]"
            >
              <BookOpen className="h-4 w-4 text-[#0A66C2]" />
              <span>تصفح المحاضرات المسجلة حسب المسار</span>
            </Link>
          </div>
        </header>

        {/* Core & Non-graded breakdown */}
        <section className="grid gap-5 md:grid-cols-2">
          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              <h2 className="text-xl font-extrabold text-[var(--text-primary)]">
                أولاً: المواد المشتركة المضافة للمجموع (٣٠٠ درجة)
              </h2>
            </div>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              يدرسها جميع طلاب الصف الثاني الثانوي أياً كان المسار المختار:
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li className="flex items-center justify-between rounded-xl bg-[var(--bg-sunken)] px-4 py-3 font-semibold">
                <span>١. اللغة العربية</span>
                <span className="tabular-nums text-emerald-700 dark:text-emerald-300">١٠٠ درجة</span>
              </li>
              <li className="flex items-center justify-between rounded-xl bg-[var(--bg-sunken)] px-4 py-3 font-semibold">
                <span>٢. اللغة الأجنبية الأولى</span>
                <span className="tabular-nums text-emerald-700 dark:text-emerald-300">١٠٠ درجة</span>
              </li>
              <li className="flex items-center justify-between rounded-xl bg-[var(--bg-sunken)] px-4 py-3 font-semibold">
                <span>٣. التاريخ المصري</span>
                <span className="tabular-nums text-emerald-700 dark:text-emerald-300">١٠٠ درجة</span>
              </li>
            </ul>
          </div>

          <div className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 text-amber-600" />
              <h2 className="text-xl font-extrabold text-[var(--text-primary)]">
                ثانياً: المواد غير المضافة للمجموع (قرار ١٥٠/٢٠٢٦)
              </h2>
            </div>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              مقررات إلزامية للنجاح والانتقال دون دخولها ضمن الـ ٤٠٠ درجة:
            </p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li className="rounded-xl bg-[var(--bg-sunken)] px-4 py-3">
                <span className="font-bold text-[var(--text-primary)]">الثقافة المالية: </span>
                <span className="text-[var(--text-secondary)]">مادة إجبارية لكل المسارات (خارج المجموع).</span>
              </li>
              <li className="rounded-xl bg-[var(--bg-sunken)] px-4 py-3">
                <span className="font-bold text-[var(--text-primary)]">التربية الرياضية: </span>
                <span className="text-[var(--text-secondary)]">نشاط عملي إجباري لكل المسارات (خارج المجموع).</span>
              </li>
              <li className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-[var(--text-primary)]">
                <strong>تنبيه مهم:</strong> لا توجد مادة تربية دينية في الصف الثاني الثانوي بنظام البكالوريا المصرية ٢٠٢٦/٢٠٢٧.
              </li>
            </ul>
          </div>
        </section>

        {/* Four Tracks */}
        <section className="space-y-4">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-[#0A66C2]" />
            <h2 className="text-2xl font-extrabold text-[var(--text-primary)]">
              ثالثاً: المسارات الأربعة والمادة التخصصية الواحدة (١٠٠ درجة)
            </h2>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            يختار الطالب مساراً واحداً من الأربعة، ثم يختار <strong>مادة واحدة فقط</strong> (وليس الاثنتين معاً) لتُضاف بـ ١٠٠ درجة إلى المواد الثلاث المشتركة:
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            {TRACK_DETAILS.map((track) => (
              <article
                key={track.code}
                className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                style={{ borderTopWidth: "4px", borderTopColor: track.hex }}
              >
                <div className="flex items-start gap-3">
                  <TrackArtwork trackCode={track.code} size="md" />
                  <div>
                    <h3 className="text-lg font-extrabold text-[var(--text-primary)]">
                      {track.title}
                    </h3>
                    <p className="font-mono text-xs text-[var(--text-muted)]" dir="ltr">
                      {track.english}
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {track.summary}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="rounded-lg bg-[var(--bg-sunken)] px-3 py-1.5 text-[var(--text-primary)]">
                    {track.choices[0]}
                  </span>
                  <span className="text-[var(--text-muted)]">أو</span>
                  <span className="rounded-lg bg-[var(--bg-sunken)] px-3 py-1.5 text-[var(--text-primary)]">
                    {track.choices[1]}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Comparison Table */}
        <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-xl font-extrabold text-[var(--text-primary)]">
            مقارنة سريعة: البكالوريا المصرية ٢٠٢٦/٢٠٢٧ مقابل الثانوية العامة التقليدية
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-right text-sm">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)]">
                  <th className="py-3 pl-4 font-bold">وجه المقارنة</th>
                  <th className="py-3 px-4 font-bold text-[#0A66C2] dark:text-cyan-300">
                    البكالوريا المصرية (تانية ثانوي)
                  </th>
                  <th className="py-3 pr-4 font-bold">الثانوية العامة التقليدية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                <tr>
                  <td className="py-3 pl-4 font-semibold">عدد المواد المضافة للمجموع</td>
                  <td className="py-3 px-4 font-bold">٤ مواد فقط (٣ مشتركة + ١ تخصصية)</td>
                  <td className="py-3 pr-4 text-[var(--text-secondary)]">مواد متعددة بالشعبتين</td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 font-semibold">مجموع الصف الثاني الثانوي</td>
                  <td className="py-3 px-4 font-bold tabular-nums">٤٠٠ درجة (من ٦٠٠ درجة)</td>
                  <td className="py-3 pr-4 text-[var(--text-secondary)]">نظام السنوات السابقة التقليدي</td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 font-semibold">التخصصات والبرمجة</td>
                  <td className="py-3 px-4 font-bold">٤ مسارات تشمل البرمجة والذكاء الاصطناعي</td>
                  <td className="py-3 pr-4 text-[var(--text-secondary)]">علمي / أدبي تقليدي</td>
                </tr>
                <tr>
                  <td className="py-3 pl-4 font-semibold">فرص الامتحان والتحسين</td>
                  <td className="py-3 px-4 font-bold">مايو مجاناً + يوليو تحسين (٢٠٠ ج.م للمادة)</td>
                  <td className="py-3 pr-4 text-[var(--text-secondary)]">دور أول واحد ودور ثانٍ محدود</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Cross-linking footer banner */}
        <section className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--text-primary)]">
              هل لديك أسئلة حول التحسين أو اختيار المادة التخصصية؟
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              اطلع على صفحة الأسئلة الشائعة المحدثة أو ابدأ بحجز حصص مدرستك عبر مُدَرَّج.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              href="/faq"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-4 py-2 text-sm font-bold text-[var(--text-primary)] hover:border-[#0A66C2]"
            >
              الأسئلة الشائعة
            </Link>
            <Link
              href="/about"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] px-4 py-2 text-sm font-bold text-[var(--text-primary)] hover:border-[#0A66C2]"
            >
              عن منصة مُدَرَّج
            </Link>
          </div>
        </section>
      </main>

      <SupportFooter />
    </div>
  );
}
