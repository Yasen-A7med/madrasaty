import nodemailer from "nodemailer";

export interface SendOtpEmailParams {
  readonly toEmail: string;
  readonly recipientName: string;
  readonly otpCode: string;
  readonly accountType: "student" | "teacher";
  readonly expiresMinutes?: number;
}

function getGmailCredentials(): { user: string; appPassword: string } | null {
  const user = process.env.GMAIL_SMTP_USER?.trim();
  const rawPass = process.env.GMAIL_SMTP_APP_PASSWORD?.trim();
  if (!user || !rawPass) {
    return null;
  }
  const appPassword = rawPass.replace(/\s+/g, "");
  if (!appPassword) {
    return null;
  }
  return { user, appPassword };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Dispatches real 6-digit OTP verification emails directly via Gmail SMTP TLS
 * (zero dependency on Supabase Auth email rate limits).
 */
export async function sendOtpVerificationEmail(
  params: SendOtpEmailParams
): Promise<{ sent: boolean; error?: string }> {
  const creds = getGmailCredentials();
  if (!creds) {
    return {
      sent: false,
      error: "بيانات خادم البريد SMTP غير مضبوطة على الخادم.",
    };
  }

  const expiresMinutes = params.expiresMinutes ?? 10;
  const safeName = escapeHtml(params.recipientName.trim() || "مستخدم مُدَرَّج");
  const safeCode = escapeHtml(params.otpCode);
  const roleTitle =
    params.accountType === "teacher" ? "حساب معلم جديد" : "حساب طالب جديد";

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: {
      user: creds.user,
      pass: creds.appPassword,
    },
  });

  const subject = `رمز تفعيل حسابك في منصة مُدَرَّج: ${params.otpCode}`;
  const textBody = [
    `مرحباً ${params.recipientName}،`,
    "",
    `رمز التحقق الخاص بتفعيل ${roleTitle} في منصة مُدَرَّج (الصف الثاني الثانوي · البكالوريا المصرية) هو:`,
    `${params.otpCode}`,
    "",
    `الرمز صالح لمدة ${expiresMinutes} دقائق فقط. لا تشارك هذا الرمز مع أي شخص.`,
  ].join("\n");

  const htmlBody = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background-color:#f3f6fb;font-family:'Cairo','Segoe UI',Tahoma,sans-serif;color:#0f172a;direction:rtl;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px;background:linear-gradient(135deg,#0A1F44,#2563EB);color:#ffffff;">
        <div style="font-size:20px;font-weight:800;letter-spacing:0;">منصة مُدَرَّج</div>
        <div style="margin-top:4px;font-size:13px;color:#bfdbfe;">الصف الثاني الثانوي · البكالوريا المصرية</div>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;">
        <p style="margin:0 0 12px;font-size:16px;font-weight:700;color:#0A1F44;">مرحباً ${safeName}،</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.7;color:#475569;">
          أدخل رمز التحقق التالي لتأكيد بريدك الإلكتروني وتفعيل ${roleTitle}:
        </p>
        <div style="margin:0 0 20px;padding:16px 20px;background:#f8fafc;border:2px dashed #2563EB;border-radius:14px;text-align:center;">
          <span dir="ltr" style="display:inline-block;font-family:'IBM Plex Mono',Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0A1F44;">${safeCode}</span>
        </div>
        <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;">
          الرمز صالح لمدة <strong>${expiresMinutes} دقائق</strong> فقط ولا يُستخدم إلا مرة واحدة. إذا لم تطلب إنشاء هذا الحساب يمكنك تجاهل هذه الرسالة بأمان.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    await transporter.sendMail({
      from: `منصة مُدَرَّج <${creds.user}>`,
      to: params.toEmail.trim().toLowerCase(),
      subject,
      text: textBody,
      html: htmlBody,
    });
    return { sent: true };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "تعذر إرسال رسالة البريد.";
    const isAuthError =
      message.includes("EAUTH") ||
      message.includes("535") ||
      message.toLowerCase().includes("username and password not accepted");

    console.error(
      isAuthError
        ? "[modarrag:smtp] Gmail SMTP authentication failed (535). Renew GMAIL_SMTP_APP_PASSWORD."
        : "[modarrag:smtp]",
      isAuthError ? "" : message
    );

    return {
      sent: false,
      error: isAuthError
        ? "تعذر مصادقة خادم البريد لإرسال رمز التحقق حالياً. يرجى استخدام تسجيل الدخول عبر Google أو التواصل مع الدعم الفني."
        : "تعذر إرسال رمز التحقق إلى بريدك الإلكتروني حالياً.",
    };
  }
}
