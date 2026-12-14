# Security Architecture & Operations Guide (`SECURITY.md`)

This document defines the security architecture, threat model, operational controls, secret management, incident response, and continuous maintenance schedule for **The Design Narrative (`thedesignnarrative.in`)**.

---

## 1. Security Architecture Overview

- **Application Stack:** Next.js `16.3.2` (App Router, Turbopack), React `19.2.8`, TypeScript `5`, hosted on **Vercel** (`https://thedesignnarrative.in`).
- **Edge & Transport Layer (`next.config.ts`):**
  - Enforces HTTPS (`Strict-Transport-Security` with `preload`, `upgrade-insecure-requests`).
  - Enforces host canonicalization (`301` permanent redirects from `www.thedesignnarrative.in` and `the-design-narrative.vercel.app` to `https://thedesignnarrative.in`).
  - Applies `Content-Security-Policy` (`frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy`.
  - Disables `X-Powered-By` server fingerprinting (`poweredByHeader: false`).
  - Tags `*.vercel.app` preview deployments with `X-Robots-Tag: noindex, nofollow`.
- **Public Surface:** Static & dynamic Server/Client Components (`/`, `/about`, `/services/*`, `/work/*`, `/blogs`, `/careers`, `/contact`). Public enquiry forms redirect client-side to WhatsApp (`https://wa.me/...`) with `noopener,noreferrer` — **zero customer PII is persisted on the web server**.
- **Administrative Surface (`/admin/seo` & `/api/seo/*`):**
  - Protected behind server-side authentication (`guard()` in `src/lib/seo/api.ts`), CSRF Fetch-Metadata + Origin verification (`sameOrigin()`), and bounded per-IP rate limiting.

---

## 2. Threat Model & Key Controls

| Threat Vector | Control Implemented | Location |
| :--- | :--- | :--- |
| **Session Forgery / Credential Leak** | File-based credentials (`data/seo-config.json`) disabled in production and untracked/gitignored; production requires `SEO_ADMIN_PASSWORD` + separate `SEO_SESSION_SECRET` env vars with `scrypt` key derivation. | `src/lib/seo/auth.ts`, `.gitignore` |
| **Brute-Force Login / Password Guessing** | Bounded per-IP rate limiter (`6` attempts / `15 min` lockout + `Retry-After`), 400ms failure delay, constant-time HMAC password comparison (no length leak), 12+ character password policy. | `src/lib/seo/auth.ts`, `src/app/api/seo/login/route.ts` |
| **Session Hijacking / Cookie Tossing** | `__Host-tdn_seo_session` cookie prefix over HTTPS (`HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`), 4-hour TTL, strict `iat`/`exp` validation, and server-side logout `jti` revocation. | `src/lib/seo/auth.ts`, `src/app/api/seo/logout/route.ts` |
| **Cross-Site Request Forgery (CSRF)** | `SameSite=Strict` cookie + `Sec-Fetch-Site` check + mandatory `Origin`/`Referer` host match on all `POST`/`PUT`/`DELETE` requests. | `src/lib/seo/auth.ts`, `src/lib/seo/api.ts` |
| **Malicious File Upload / Stored XSS** | SVG/HTML uploads blocked; binary magic-byte inspection + `sharp` structural image decoding (40MP pixel-bomb cap); UUID filenames; extension derived strictly from verified format; path containment check. | `src/app/api/seo/upload/route.ts` |
| **Clickjacking & Script Injection (XSS)** | `Content-Security-Policy` (`frame-ancestors 'none'`), `X-Frame-Options: DENY`, and `<` (`\u003c`) escaping in JSON-LD schema serialization. | `next.config.ts`, `src/lib/seo/schema.ts` |
| **SSRF & Host-Header Poisoning** | Internal page analyzers lock production fetches strictly to `https://thedesignnarrative.in`; `pagespeed` validates relative paths (`/^\/[a-zA-Z0-9\-_/]*$/`). | `src/lib/seo/api-helpers.ts`, `src/app/api/seo/pagespeed/route.ts` |
| **Prototype Pollution & Payload DoS** | `readBody` byte-size caps before JSON parsing; `sanitizeImageAlts` rejects `__proto__`, `constructor`, and `prototype` keys. | `src/lib/seo/api.ts`, `src/lib/seo/store.ts` |

---

## 3. Data Classification & Privacy (DPDP / GDPR Alignment)

1. **Public Content (Low Sensitivity):** Portfolio projects, case studies, service descriptions, office contact info, and SEO metadata.
2. **Visitor Enquiries (Customer PII — Not Stored Server-Side):** Contact form inputs (`name`, `email`, `phone`, `message`) are formatted strictly in the visitor's browser and opened in WhatsApp (`wa.me`). No visitor database or server log stores enquiry PII (privacy-by-design data minimization).
3. **Administrative Credentials (Critical Secret):** Stored exclusively in Vercel Environment Variables (`SEO_ADMIN_PASSWORD`, `SEO_SESSION_SECRET`), never in source code or client bundles.

---

## 4. Environment Variables & Secret Management Guide

Never commit `.env`, `.env.local`, or `data/*.json` files. Use `.env.example` as a reference.

### Required in Production (Vercel → Settings → Environment Variables)

| Variable | Requirement | Purpose |
| :--- | :--- | :--- |
| `SEO_ADMIN_PASSWORD` | `12+` characters (mix of letters, numbers, symbols) | Password used to sign into `/admin/seo` |
| `SEO_SESSION_SECRET` | `32+` characters (`96` hex chars recommended) | Independent secret used to derive the HMAC session-signing key |
| `NEXT_PUBLIC_SITE_URL` | `https://thedesignnarrative.in` | Public canonical origin |

Generate a strong `SEO_SESSION_SECRET` locally via:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## 5. Known Architectural Constraints & Accepted Risks

1. **Serverless Read-Only Filesystem on Vercel:** Vercel Serverless Functions mount `/var/task` read-only. Runtime writes to `data/seo-db.json` or `public/assets/seo` are intended for local authoring (committed via Git) and gracefully return HTTP `503` in production without exposing internal paths. If live runtime CMS persistence is needed in the future, migrate `src/lib/seo/store.ts` and `upload/route.ts` to **Vercel KV / Upstash** and **Vercel Blob**.
2. **Per-Instance In-Memory Rate Limiting & Revocation:** Rate-limit counters and logged-out `jti` revocations live in serverless instance memory. Rotating `SEO_SESSION_SECRET` in Vercel immediately invalidates **all** active sessions globally across all instances.
3. **CSP `'unsafe-inline'` for Scripts/Styles:** Required by Next.js static prerendering and Framer Motion / GSAP inline style animations. Mitigated by React's automatic JSX output escaping, zero `dangerouslySetInnerHTML` usage across components, JSON-LD `\u003c` escaping, and strict `object-src 'none'` + `base-uri 'self'`.

---

## 6. Backup, Recovery & Incident Response Plan

### Backup & Recovery
- **Source of Truth:** All pages, assets, and code are version-controlled in Git (`DesignNarrative/The-Design-Narrative`) with instant 1-click rollback in **Vercel → Deployments → Instant Rollback**.
- **SEO Configuration Backups:** Exportable anytime via `/admin/seo/settings` (`GET /api/seo/backup`). Store exported JSON backups outside production credentials.

### Incident Response (Suspected Credential Compromise)
1. **Contain Immediately (2 Minutes):** Open **Vercel → Settings → Environment Variables**, replace `SEO_SESSION_SECRET` and `SEO_ADMIN_PASSWORD` with fresh values, and trigger a **Redeploy**. Changing `SEO_SESSION_SECRET` immediately invalidates every existing session cookie worldwide.
2. **Audit Git & Access:** Review recent commits (`git log -n 20 --stat`), GitHub repository collaborators (**Settings → Collaborators**), and Vercel team members (**Enable 2FA** on all GitHub and Vercel accounts).
3. **Verify Integrity:** Confirm `.github/workflows/security.yml` passes cleanly on `master`.

---

## 7. Deployment Checklist & Continuous Security Maintenance

### Pre-Deployment Checklist
- [ ] `git pull origin master` completed before making edits.
- [ ] No secrets, `.env*`, or `data/*.json` staged (`git status`).
- [ ] `npx tsc --noEmit` and `npm run build` pass with zero errors.
- [ ] New external scripts/iframes/images (if any) reviewed against CSP in `next.config.ts`.

### Ongoing Maintenance Schedule
- **Every Push / PR (Automated):** GitHub Actions `.github/workflows/security.yml` checks for tracked secrets, `npm audit --omit=dev --audit-level=high`, TypeScript errors, and production build integrity.
- **Weekly (Automated):** Dependabot (`.github/dependabot.yml`) + scheduled Monday CI workflow scan for newly disclosed npm CVEs.
- **Quarterly (Manual — 15 mins):** Rotate `SEO_ADMIN_PASSWORD` & `SEO_SESSION_SECRET` in Vercel, review GitHub collaborator access, and verify 2FA is active on GitHub, Vercel, and domain registrar accounts.

---

## Reporting a Vulnerability
Report security issues privately to `ceo@thedesignnarrative.in`. Do not open public GitHub issues for undisclosed vulnerabilities.
