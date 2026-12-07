import type { Metadata, Viewport } from "next";
import { Cairo, IBM_Plex_Mono } from "next/font/google";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { FirstTimeGuideModal } from "@/components/onboarding/FirstTimeGuideModal";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";
import { ToastProvider } from "@/components/ui/Toast";
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  safeJsonLd,
  SITE_NAME_AR,
  SITE_NAME_EN,
  SITE_TAGLINE_AR,
  SITE_URL,
} from "@/lib/seo";
import "./globals.css";

const cairoFont = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-arabic",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME_AR} — ${SITE_TAGLINE_AR}`,
    template: `%s | ${SITE_NAME_AR}`,
  },
  description:
    "منصة مدرستي (Madrasaty) للتعليم العام العربي في مصر ٢٠٢٦/٢٠٢٧ — حجز الحصص المدرسية ومكتبة المحاضرات المسجلة من الصف الأول الابتدائي وحتى الثالث الثانوي (الثانوية العامة النظام الحديث ونظام البكالوريا المصرية).",
  keywords: [
    "منصة مدرستي",
    "مدرستي",
    "Madrasaty",
    "تعلم تطور تحقق مستقبلك",
    "التعليم العام المصري",
    "البكالوريا المصرية",
    "الثانوية العامة النظام الحديث",
    "المرحلة الابتدائية",
    "المرحلة الإعدادية",
    "حجز حصص المدرسة",
    "محاضرات مسجلة",
  ],
  authors: [{ name: "Yasen Ahmed Saleh", url: `${SITE_URL}/about` }],
  creator: `${SITE_NAME_AR} — ${SITE_NAME_EN}`,
  publisher: `${SITE_NAME_AR} — ${SITE_NAME_EN}`,
  alternates: {
    canonical: "./",
  },
  openGraph: {
    type: "website",
    locale: "ar_EG",
    url: SITE_URL,
    siteName: `${SITE_NAME_AR} — ${SITE_NAME_EN}`,
    title: `${SITE_NAME_AR} — ${SITE_TAGLINE_AR}`,
    description:
      "احجز مقعدك في الحصص المدرسية وتابع المحاضرات المسجلة لجميع صفوف التعليم العام العربي في مصر ٢٠٢٦/٢٠٢٧.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "شعار منصة مدرستي — تعلم .. تطور .. تحقق مستقبلك",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE_NAME_AR} — ${SITE_TAGLINE_AR}`,
    description:
      "منصة مدرستي للتعليم العام العربي المصري: ابتدائي · إعدادي · ثانوية عامة · البكالوريا المصرية.",
    images: ["/opengraph-image"],
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
    other: process.env.NEXT_PUBLIC_BING_VERIFICATION
      ? { "msvalidate.01": process.env.NEXT_PUBLIC_BING_VERIFICATION }
      : undefined,
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: SITE_NAME_AR,
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#011738" },
    { media: "(prefers-color-scheme: dark)", color: "#030E22" },
  ],
};

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
const THEME_PREFLIGHT_SCRIPT = `(function(){try{var k='madrasaty-theme';var s=localStorage.getItem(k);var d=s==='dark'||(!s&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;if(d){r.classList.add('dark');r.style.colorScheme='dark';}else{r.classList.remove('dark');r.style.colorScheme='light';}}catch(e){}})();`;
const DEFERRED_GA_AND_RUM_SCRIPT = GA_MEASUREMENT_ID
  ? `(function(){var id=${JSON.stringify(GA_MEASUREMENT_ID)},loaded=false;window.dataLayer=window.dataLayer||[];function gtag(){window.dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config',id);function load(){if(loaded)return;loaded=true;var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(id);document.head.appendChild(s);}if(typeof window!=='undefined'){var sched=function(){if('requestIdleCallback' in window){window.requestIdleCallback(load,{timeout:3500});}else{window.setTimeout(load,1800);}};if(document.readyState==='complete'){sched();}else{window.addEventListener('load',sched,{once:true});}window.addEventListener('pointerdown',load,{once:true,passive:true});window.addEventListener('keydown',load,{once:true,passive:true});}})();`
  : null;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const organizationJsonLd = safeJsonLd(buildOrganizationJsonLd());
  const webSiteJsonLd = safeJsonLd(buildWebSiteJsonLd());

  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${cairoFont.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_PREFLIGHT_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: organizationJsonLd }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: webSiteJsonLd }}
        />
        {DEFERRED_GA_AND_RUM_SCRIPT && (
          <script
            dangerouslySetInnerHTML={{ __html: DEFERRED_GA_AND_RUM_SCRIPT }}
          />
        )}
      </head>
      <body className="min-h-dvh bg-[var(--bg-canvas)] font-sans text-[var(--text-primary)] antialiased">
        <ToastProvider>
          <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
            {children}
          </div>
          <MobileBottomNav />
          <FirstTimeGuideModal />
          <PwaInstallPrompt />
        </ToastProvider>
      </body>
    </html>
  );
}
