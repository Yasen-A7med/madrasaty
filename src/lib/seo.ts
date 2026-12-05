export const SITE_URL = "https://madrasaty-eg.vercel.app";
export const SITE_NAME_AR = "منصة مدرستي";
export const SITE_NAME_EN = "Madrasaty";
export const SITE_TAGLINE_AR = "تعلم .. تطور .. تحقق مستقبلك";
export const DEFAULT_OG_IMAGE = "/opengraph-image";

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
    category: "platform",
    question: "ما هي المراحل التعليمية المدعومة في منصة مدرستي؟",
    answer:
      "تغطي منصة مدرستي جميع صفوف التعليم العام العربي في مصر للعام ٢٠٢٦ / ٢٠٢٧: المرحلة الابتدائية (من الأول إلى السادس)، المرحلة الإعدادية (من الأول إلى الثالث)، والمرحلة الثانوية بنظاميها الرسميين: الثانوية العامة (النظام الحديث) ونظام البكالوريا المصرية — ولا تشمل مدارس اللغات أو الأزهر.",
  },
  {
    category: "curriculum",
    question: "ما هو مجموع الصف الثاني والثالث الثانوي في نظام البكالوريا المصرية ٢٠٢٦ / ٢٠٢٧؟",
    answer:
      "يبلغ المجموع الكلي لشهادة البكالوريا المصرية ٦٠٠ درجة: منها ٤٠٠ درجة في الصف الثاني الثانوي (٣ مواد مشتركة إلزامية + مادة تخصصية واحدة فقط بواقع ١٠٠ درجة لكل مادة)، و٢٠٠ درجة في الصف الثالث الثانوي لمادتين تخصصيتين بمستوى رفيع (١٠٠ درجة لكل مادة)، إلى جانب التربية الدينية (شرط النجاح ٧٠٪) في الصف الثالث الثانوي.",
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
      "تضم البكالوريا المصرية ٤ مسارات رئيسية: مسار الطب وعلوم الحياة، ومسار الهندسة وعلوم الحاسب، ومسار الأعمال، ومسار الآداب والفنون. في الصف الثاني الثانوي يختار الطالب مادة واحدة من بين مادتين داخل مساره، وفي الصف الثالث الثانوي يدرس المادتين التخصصيتين بالمسار.",
  },
  {
    category: "curriculum",
    question: "ما الفرق بين الثانوية العامة (النظام الحديث) والبكالوريا المصرية على المنصة؟",
    answer:
      "تفصل منصة مدرستي بشكل كامل ودقيق بين النظامين في المرحلة الثانوية؛ فالثانوية العامة (النظام الحديث) تتضمن في الأول الثانوي ٦ مواد مضافة، وفي الثاني الثانوي شعبتين (علمي وأدبي — ٦ مواد مضافة)، وفي الثالث الثانوي ٣ شعب (علمي علوم، علمي رياضة، وأدبي — ٥ مواد مضافة بمجموع ٣٢٠ درجة)، بينما تتبع البكالوريا مساراتها الأربعة التخصصية.",
  },
  {
    category: "curriculum",
    question: "هل الثقافة المالية والتربية الرياضية مضافة للمجموع؟ وهل توجد تربية دينية في تانية بكالوريا؟",
    answer:
      "وفقاً للقرار الوزاري رقم ٢١٣ لسنة ٢٠٢٥ والقرار رقم ١٥٠ لسنة ٢٠٢٦، فإن الثقافة المالية والتربية الرياضية مواد إجبارية خارج المجموع، ولا تُدرَّس التربية الدينية في الصف الثاني الثانوي بكالوريا، بينما تُدرَّس في الأول والثالث الثانوي ويشترط فيها الحصول على ٧٠٪ للنجاح.",
  },
  {
    category: "exams",
    question: "ما هو نظام امتحانات وفرص التحسين في البكالوريا المصرية؟",
    answer:
      "يتاح للطالب دخول امتحان المحاولة الأولى في شهر مايو مجاناً، كما يمكنه دخول امتحان التحسين أو المحاولة الثانية في شهر يوليو مقابل رسوم ٢٠٠ جنيه مصري للمادة، وتُصاغ الامتحانات بنسبة ٥٠٪ أسئلة مقالية و٥٠٪ اختيار من متعدد إلكترونياً.",
  },
  {
    category: "platform",
    question: "كيف يعمل حجز الحصص المدرسية ومكتبة المحاضرات على منصة مدرستي؟",
    answer:
      "تتيح منصة مدرستي للطلاب إنشاء حساب مجاني وتحديد المدرسة والمرحلة والنظام التعليمي والصف والشعبة أو المسار، ثم حجز مقعد في قاعات المدرسة أو متابعة المحاضرات المسجلة المصنفة حسب المادة والصف.",
  },
  {
    category: "platform",
    question: "What is Madrasaty (منصة مدرستي) in Egypt's 2026/2027 education system?",
    answer:
      "Madrasaty (تعلم .. تطور .. تحقق مستقبلك) is an Egyptian K-12 EdTech platform exclusively aligned with Egypt's official Public Arabic curriculum for 2026/2027 across Primary (1-6), Preparatory (1-3), General Secondary (Modern System), and Egyptian Baccalaureate tracks.",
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
    alternateName: ["Madrasaty", "مدرستي", "منصة مدرستي التعليمية"],
    slogan: SITE_TAGLINE_AR,
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: `${SITE_URL}/icons/icon-512x512.png`,
      width: 512,
      height: 512,
    },
    description:
      "منصة تعليمية مصرية متكاملة (تعلم .. تطور .. تحقق مستقبلك) لتنظيم حجز الحصص المدرسية ومكتبة المحاضرات المسجلة لجميع صفوف التعليم العام العربي ٢٠٢٦/٢٠٢٧ من الصف الأول الابتدائي وحتى الثالث الثانوي (الثانوية العامة والبكالوريا المصرية).",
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
    name: `${SITE_NAME_AR} — ${SITE_TAGLINE_AR}`,
    alternateName: "Madrasaty Egypt K-12 Education Platform",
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

export function buildCurriculumGuideJsonLd() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: "خريطة مناهج التعليم العام العربي في مصر ٢٠٢٦ / ٢٠٢٧ — ابتدائي وإعدادي وثانوي (عام وبكالوريا)",
      description:
        "الدليل الشامل لجميع الصفوف والشعب والمسارات والمواد المضافة وغير المضافة للمجموع في التعليم العام العربي المصري ٢٠٢٦/٢٠٢٧ وفق القرارات الوزارية ١٣٦ و١٣٧ و١٣٨ و٢١٣ و٢٣٤.",
      inLanguage: "ar-EG",
      author: { "@id": `${SITE_URL}/#organization` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      mainEntityOfPage: `${SITE_URL}/curriculum`,
      dateModified: "2026-12-05",
    },
  ];
}

export function buildBaccalaureateGuideJsonLd() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: "الدليل الشامل لنظام البكالوريا المصرية ٢٠٢٦ / ٢٠٢٧ — الصف الأول والثاني والثالث الثانوي (٦٠٠ درجة)",
      description:
        "شرح تفصيلي لصفوف نظام البكالوريا المصرية، توزيع ٤٠٠ درجة بالثاني الثانوي و٢٠٠ درجة بالثالث الثانوي، والمسارات الأربعة وفق القرارات الوزارية ٢١٣ و١٥٠.",
      inLanguage: "ar-EG",
      author: {
        "@id": `${SITE_URL}/#organization`,
      },
      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },
      mainEntityOfPage: `${SITE_URL}/baccalaureate`,
      dateModified: "2026-12-05",
    },
    {
      "@context": "https://schema.org",
      "@type": "Course",
      name: "مسارات المرحلة الثانوية — نظام البكالوريا المصرية ٢٠٢٦/٢٠٢٧",
      description:
        "تغطية شاملة لمواد البكالوريا المصرية (المرحلة التمهيدية بالصف الأول، ٤٠٠ درجة بالصف الثاني، و٢٠٠ درجة مستوى رفيع بالصف الثالث).",
      provider: {
        "@id": `${SITE_URL}/#organization`,
      },
      educationalLevel: "المرحلة الثانوية — البكالوريا المصرية",
      inLanguage: "ar",
      hasCourseInstance: {
        "@type": "CourseInstance",
        courseMode: ["blended", "online"],
        inLanguage: "ar",
      },
    },
  ];
}
