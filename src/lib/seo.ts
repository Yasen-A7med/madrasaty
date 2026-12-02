export const SITE_URL = "https://modarrag.vercel.app";
export const SITE_NAME_AR = "مُدَرَّج";
export const SITE_NAME_EN = "Modarrag";
export const SITE_TAGLINE_AR = "منصة حصص البكالوريا المصرية والمحاضرات المسجلة";
export const DEFAULT_OG_IMAGE = "/icons/icon-512x512.png";

export const ENTITY_CONTACT = {
  founderName: "Yasen Ahmed Saleh",
  email: "ya3777250@gmail.com",
  telephone: "+201128209072",
  sameAs: [
    "https://www.facebook.com/Yasen.A7med.Saleh",
    "https://www.instagram.com/yasen.a7med",
    "https://github.com/Yasen-A7med",
    "https://linktr.ee/Yashoo",
  ],
} as const;

export const BACCALAUREATE_FAQ_ITEMS: ReadonlyArray<{
  question: string;
  answer: string;
  category: "curriculum" | "exams" | "platform";
}> = [
  {
    category: "curriculum",
    question: "ما هو مجموع الصف الثاني الثانوي في نظام البكالوريا المصرية ٢٠٢٦ / ٢٠٢٧؟",
    answer:
      "يبلغ المجموع الكلي لشهادة البكالوريا المصرية ٦٠٠ درجة، منها ٤٠٠ درجة في الصف الثاني الثانوي موزعة على ٤ مواد أساسية مضافة للمجموع فقط، لكل مادة ١٠٠ درجة: ٣ مواد مشتركة إلزامية لجميع المسارات، ومادة تخصصية واحدة فقط يختارها الطالب.",
  },
  {
    category: "curriculum",
    question: "ما هي المواد الثلاث المشتركة الإلزامية في الصف الثاني الثانوي البكالوريا؟",
    answer:
      "المواد الثلاث المشتركة المضافة للمجموع في الصف الثاني الثانوي (٣٠٠ درجة) هي: اللغة العربية (١٠٠ درجة)، واللغة الأجنبية الأولى (١٠٠ درجة)، والتاريخ المصري (١٠٠ درجة).",
  },
  {
    category: "curriculum",
    question: "كم عدد المسارات التخصصية في نظام البكالوريا المصرية وما مواد كل مسار؟",
    answer:
      "تضم البكالوريا المصرية ٤ مسارات رئيسية في الصف الثاني الثانوي، يختار الطالب مساراً واحداً ثم يختار مادة تخصصية واحدة فقط (١٠٠ درجة) من بين مادتين داخل المسار: مسار الطب وعلوم الحياة (الفيزياء أو الرياضيات)، ومسار الهندسة وعلوم الحاسب (الكيمياء أو البرمجة والذكاء الاصطناعي)، ومسار الأعمال (المحاسبة أو إدارة الأعمال)، ومسار الآداب والفنون (علم النفس أو اللغة الأجنبية الثانية).",
  },
  {
    category: "curriculum",
    question: "هل مادة الثقافة المالية والتربية الرياضية مضافة للمجموع؟ وهل توجد تربية دينية في تانية ثانوي بكالوريا؟",
    answer:
      "وفقاً للقرار الوزاري رقم ٢١٣ لسنة ٢٠٢٥ والقرار رقم ١٥٠ لسنة ٢٠٢٦، فإن الثقافة المالية والتربية الرياضية مواد إجبارية خارج المجموع (غير مضافة للـ ٤٠٠ درجة)، ولا تُدرَّس مادة التربية الدينية في الصف الثاني الثانوي ضمن نظام البكالوريا المصرية.",
  },
  {
    category: "exams",
    question: "ما هو نظام امتحانات وفرص التحسين في البكالوريا المصرية؟",
    answer:
      "يتاح للطالب دخول امتحان المحاولة الأولى في شهر مايو مجاناً، كما يمكنه دخول امتحان التحسين أو المحاولة الثانية في شهر يوليو مقابل رسوم ٢٠٠ جنيه مصري للمادة، وتُصاغ الامتحانات بنسبة ٥٠٪ أسئلة مقالية و٥٠٪ اختيار من متعدد إلكترونياً.",
  },
  {
    category: "platform",
    question: "كيف يعمل حجز الحصص المدرسية ومكتبة المحاضرات على منصة مُدَرَّج؟",
    answer:
      "تتيح منصة مُدَرَّج للطلاب إنشاء حساب مجاني وتحديد مدرستهم ومسارهم ومادتهم التخصصية، ثم حجز مقعد في مدرج المدرسة أو متابعة المحاضرات المسجلة عبر مكتبة المحاضرات العامة المصنفة حسب المسار والمادة.",
  },
  {
    category: "platform",
    question: "What is Modarrag (مُدَرَّج) in Egypt's 2026/2027 Baccalaureate system?",
    answer:
      "Modarrag is an Egyptian EdTech platform for 2nd Secondary Baccalaureate students and teachers, connecting school amphitheater seat reservations with a structured recorded lectures library aligned strictly to Egypt's 400-mark 2026/2027 Ministerial Decrees 213/2025 and 150/2026 curriculum.",
  },
];

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": ["EducationalOrganization", "Organization"],
    "@id": `${SITE_URL}/#organization`,
    name: `${SITE_NAME_AR} (${SITE_NAME_EN})`,
    alternateName: ["منصة مُدَرَّج", "Modarrag", "مدرج البكالوريا المصرية"],
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/icons/icon-512x512.png`,
      width: 512,
      height: 512,
    },
    description:
      "منصة تعليمية مصرية لتنظيم حجز حصص المدرجات المدرسية ومكتبة المحاضرات المسجلة لطلاب ومعلمي الصف الثاني الثانوي في نظام البكالوريا المصرية ٢٠٢٦/٢٠٢٧.",
    founder: {
      "@type": "Person",
      name: ENTITY_CONTACT.founderName,
    },
    areaServed: {
      "@type": "Country",
      name: "Egypt",
    },
    inLanguage: ["ar", "en"],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: ENTITY_CONTACT.email,
      telephone: ENTITY_CONTACT.telephone,
      availableLanguage: ["Arabic", "English"],
    },
    sameAs: ENTITY_CONTACT.sameAs,
  };
}

export function buildWebSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: `${SITE_NAME_AR} — منصة حصص البكالوريا المصرية`,
    alternateName: "Modarrag Egypt Baccalaureate Platform",
    inLanguage: "ar-EG",
    publisher: {
      "@id": `${SITE_URL}/#organization`,
    },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/lectures?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: ReadonlyArray<{ name: string; path: string }>
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

export function buildFaqPageJsonLd(
  items: ReadonlyArray<{ question: string; answer: string }> = BACCALAUREATE_FAQ_ITEMS
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildBaccalaureateGuideJsonLd() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: "الدليل الشامل لنظام البكالوريا المصرية ٢٠٢٦ / ٢٠٢٧ — الصف الثاني الثانوي (٤٠٠ درجة)",
      description:
        "شرح تفصيلي لتوزيع درجات الصف الثاني الثانوي في البكالوريا المصرية، المواد المشتركة والتخصصية في المسارات الأربعة، والمواد غير المضافة للمجموع وفق القرارين ٢١٣ و١٥٠.",
      inLanguage: "ar-EG",
      author: {
        "@id": `${SITE_URL}/#organization`,
      },
      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },
      mainEntityOfPage: `${SITE_URL}/baccalaureate`,
      dateModified: "2026-12-02",
    },
    {
      "@context": "https://schema.org",
      "@type": "Course",
      name: "مسارات الصف الثاني الثانوي — نظام البكالوريا المصرية ٢٠٢٦/٢٠٢٧",
      description:
        "تغطية شاملة لمواد الصف الثاني الثانوي الأربعة المضافة للمجموع (اللغة العربية، اللغة الأجنبية الأولى، التاريخ المصري، ومادة تخصصية واحدة من المسارات الأربعة).",
      provider: {
        "@id": `${SITE_URL}/#organization`,
      },
      educationalLevel: "الصف الثاني الثانوي — البكالوريا المصرية",
      inLanguage: "ar",
      hasCourseInstance: {
        "@type": "CourseInstance",
        courseMode: ["blended", "online"],
        inLanguage: "ar",
      },
    },
  ];
}
