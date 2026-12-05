import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Dynamic Madrasaty (منصة مدرستي) OpenGraph preview image styled in Royal Navy (#011738)
 * and Metallic Gold (#E6A82A / #F8C647) with Arabic RTL branding & tagline.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #010B27 0%, #011738 45%, #012B65 100%)",
          color: "#FFFFFF",
          borderBottom: "10px solid #E6A82A",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "10px 22px",
              borderRadius: "999px",
              border: "2px solid rgba(248,198,71,0.5)",
              background: "rgba(248,198,71,0.12)",
              color: "#F8C647",
              fontSize: 24,
              fontWeight: 700,
            }}
          >
            <span>2026 / 2027 · K-12 Egypt</span>
          </div>
          <div
            style={{
              fontSize: 28,
              fontWeight: 700,
              color: "#DAE6FA",
            }}
          >
            madrasaty-eg.vercel.app
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ fontSize: 72, fontWeight: 900, color: "#FFFFFF" }}>
            منصة مدرستي — Madrasaty
          </div>
          <div style={{ fontSize: 40, fontWeight: 700, color: "#F8C647" }}>
            تعلم .. تطور .. تحقق مستقبلك
          </div>
          <div style={{ fontSize: 26, color: "#E9F1FD", maxWidth: "980px" }}>
            منظومة التعليم العام العربي المصري: ابتدائي · إعدادي · ثانوية عامة · البكالوريا المصرية
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "24px",
            fontSize: 22,
            color: "#C3D3EC",
          }}
        >
          <span>• حجز حصص القاعات الدراسية</span>
          <span>• مكتبة المحاضرات المسجلة</span>
          <span>• بوابات الطلاب والمعلمين والإدارة</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
