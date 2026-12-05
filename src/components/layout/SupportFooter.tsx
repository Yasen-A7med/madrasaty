import { Mail, MessageCircle, Phone, Globe } from "lucide-react";

const SUPPORT_CHANNELS = [
  {
    label: "البريد الإلكتروني",
    value: "ya3777250@gmail.com",
    href: "mailto:ya3777250@gmail.com",
    dir: "ltr" as const,
    icon: "mail" as const,
  },
  {
    label: "هاتف الدعم",
    value: "+201128209072",
    href: "tel:+201128209072",
    dir: "ltr" as const,
    icon: "phone" as const,
  },
  {
    label: "واتساب",
    value: "تواصل مباشر",
    href: "https://wa.me/201128209072",
    dir: "rtl" as const,
    icon: "whatsapp" as const,
  },
] as const;

const SOCIAL_LINKS = [
  { label: "Facebook", href: "https://www.facebook.com/Yasen.A7med.Saleh" },
  { label: "Instagram", href: "https://www.instagram.com/yasen.a7med" },
  { label: "GitHub", href: "https://github.com/Yasen-A7med" },
  { label: "Linktree", href: "https://linktr.ee/Yashoo" },
] as const;

export function SupportFooter() {
  return (
    <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/85 py-6">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex flex-col gap-1">
          <p className="text-sm font-extrabold text-[var(--text-primary)]">
            الدعم الفني والتواصل المباشر — منصة مدرستي
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            تعلم .. تطور .. تحقق مستقبلك · تواصل معنا مباشرة لأي استفسار في التسجيل أو الحجز أو البوابات:
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {SUPPORT_CHANNELS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              target={item.href.startsWith("http") ? "_blank" : undefined}
              rel={item.href.startsWith("http") ? "noopener noreferrer" : undefined}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)]/70 px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] transition hover:border-blue-500/40 hover:bg-blue-500/5"
            >
              {item.icon === "mail" && <Mail className="h-3.5 w-3.5 text-blue-600" />}
              {item.icon === "phone" && <Phone className="h-3.5 w-3.5 text-emerald-600" />}
              {item.icon === "whatsapp" && (
                <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
              )}
              <span className="text-[var(--text-muted)]">{item.label}:</span>
              <span dir={item.dir}>{item.value}</span>
            </a>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
            <Globe className="h-3.5 w-3.5" />
            <span>الحسابات:</span>
          </span>
          {SOCIAL_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[34px] items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-blue-500/40 hover:text-[var(--text-primary)]"
            >
              {link.label}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
