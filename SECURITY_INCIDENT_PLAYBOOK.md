# Madrasaty (`منصة مدرستي`) — Security Incident Response & Operations Playbook

## 1. Roles & Responsible Contact
- **Security / Platform Owner:** Yasen Ahmed Saleh (`ya3777250@gmail.com` | `+201128209072`)
- **Vulnerability Disclosure Endpoint:** `https://madrasaty-eg.vercel.app/.well-known/security.txt`
- **Review & Patching Cadence:** Critical vulnerabilities: immediate (same day); High: `< 48h`; Dependency `npm audit`: weekly & on every PR.

## 2. Step-by-Step Incident Playbook (`Detect -> Contain -> Eradicate -> Recover -> Notify`)
1. **Detect:** Triggered via Supabase `audit_logs` anomalies (repeated login/OTP/secret-lecture failures, mass CSV exports, unauthorized role updates), Vercel Function logs, or responsible disclosure report.
2. **Contain:**
   - Rotate compromised tokens/secrets (`QR_SIGNING_SECRET`, `OTP_SIGNING_SECRET`, `GMAIL_SMTP_APP_PASSWORD`, `GOOGLE_CLIENT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`).
   - Disable compromised accounts (`is_active = false`) or revoke active refresh tokens in Supabase Auth Dashboard.
   - Narrow or pause affected route / school via Super Admin console (`/super-admin/schools` & `/super-admin/security-logs`).
3. **Eradicate:** Identify root cause (`systematic-debugging`), patch code/RLS migration, verify fix against original attack vector via test suite, and purge stale caches (`revalidateTag`).
4. **Recover:** Deploy clean verified build to Vercel, audit DB row integrity & `audit_logs` timeline, restore from Supabase Point-in-Time Recovery / encrypted backup if needed (Target `RPO <= 24h`, `RTO <= 4h`, verified via quarterly restore drill).
5. **Notify:** Under **Egypt Personal Data Protection Law (Law 151/2020)**, assess minor/student PII scope, document timeline, notify affected schools, students/guardians, and competent authorities promptly within statutory obligations.
