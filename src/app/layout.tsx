import type { Metadata, Viewport } from "next";
import { Cairo, IBM_Plex_Mono } from "next/font/google";
import { PwaInstallPrompt } from "@/components/pwa/PwaInstallPrompt";
import { ToastProvider } from "@/components/ui/Toast";
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  safeJsonLd,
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
  metadataBase: new URL("https://modarrag.vercel.app"),
  title: {
    default: "مُدَرَّج — منصة حصص البكالوريا المصرية",
    template: "%s | مُدَرَّج",
  },
  description:
    "منصة مُدَرَّج لحجز حصص المراجعة بالمدرجات المدرسية ومتابعة المحاضرات المسجلة لطلاب الصف الثاني الثانوي في نظام البكالوريا المصرية ٢٠٢٦/٢٠٢٧ (٤٠٠ درجة).",
  keywords: [
    "مُدَرَّج",
    "منصة مدرج",
    "Modarrag",
    "البكالوريا المصرية",
    "نظام البكالوريا المصرية ٢٠٢٦",
    "الصف الثاني الثانوي بكالوريا",
    "حجز حصص المدرسة",
    "محاضرات مسجلة تانية ثانوي",
    "البرمجة والذكاء الاصطناعي تانية ثانوي",
    "توزيع درجات البكالوريا المصرية",
  ],
  authors: [{ name: "Yasen Ahmed Saleh", url: "https://modarrag.vercel.app/about" }],
  creator: "مُدَرَّج — Modarrag",
  publisher: "مُدَرَّج — Modarrag",
  alternates: {
    canonical: "./",
  },
  openGraph: {
    type: "website",
    locale: "ar_EG",
    url: "https://modarrag.vercel.app",
    siteName: "مُدَرَّج — Modarrag",
    title: "مُدَرَّج — منصة حصص البكالوريا المصرية",
    description:
      "احجز مقعدك في حصص المدرسة وتابع المحاضرات المسجلة للصف الثاني الثانوي — نظام البكالوريا المصرية ٢٠٢٦/٢٠٢٧.",
    images: [
      {
        url: "/icons/icon-512x512.png",
        width: 512,
        height: 512,
        alt: "شعار منصة مُدَرَّج لحصص البكالوريا المصرية",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "مُدَرَّج — منصة حصص البكالوريا المصرية",
    description:
      "احجز حصتك المدرسية وتابع المحاضرات المسجلة للصف الثاني الثانوي — نظام البكالوريا المصرية.",
    images: ["/icons/icon-512x512.png"],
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
    title: "مُدَرَّج",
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
    { media: "(prefers-color-scheme: light)", color: "#0A1F44" },
    { media: "(prefers-color-scheme: dark)", color: "#090D16" },
  ],
};

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
const THEME_PREFLIGHT_SCRIPT = `(function(){try{var k='modarrag-theme';var s=localStorage.getItem(k);var d=s==='dark'||(!s&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;if(d){r.classList.add('dark');r.style.colorScheme='dark';}else{r.classList.remove('dark');r.style.colorScheme='light';}}catch(e){}})();`;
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
          {children}
          <PwaInstallPrompt />
        </ToastProvider>
      </body>
    </html>
  );
}
