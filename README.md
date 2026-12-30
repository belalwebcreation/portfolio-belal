# Belal Hossain — Dynamic Portfolio & Personal Branding Platform

Implemented: public website, admin login + dashboard CRUD, social client login,
client project requests, coworker applications and admin approval.
**Not deployed** — hosting only on Belal's command.

## Frontend (this folder)
React + Vite + Tailwind CSS + Framer Motion + Lucide.
Bilingual বাংলা/English toggle, dark/light mode (both persisted), hero, about,
services (10), projects with category filter, demo showcase (15 categories,
only verified live demos linked), skills, experience/education timeline,
honest empty states for testimonials/blog, contact form with validation,
footer, floating WhatsApp button, and the BelalWeb AI MERN support chat.

Real data only: Royal Bangla, Sojib Auto GPS dashboard, 3 live demos
(business / Rajshahi Bazar e-commerce / Swad Ghor restaurant). Travel agency
platform shown as in-development with no live link. No invented clients,
counts, testimonials or results.

Content lives in `src/data/content.js` in the same `{en,bn}` shape the API
returns, so Admin CRUD can replace it without UI changes.
Contact form posts to `VITE_API_URL/api/v1/public/contacts` when set;
otherwise it stores the inquiry in browser localStorage (dev fallback).

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## Backend (`backend/`)
Express + Mongoose models (User, Role, UserSession, CoworkerApplication,
CoworkerDocument, Project, Service, Skill,
Testimonial, BlogPost, DemoWebsite, GalleryImage, ContactMessage,
SiteSetting, AnalyticsEvent, AuditLog), JWT access + refresh cookie,
bcrypt password hashing, permission-based `authorize()` middleware,
public API `/api/v1/public/*`, BelalWeb AI `/api/v1/assistant/chat`, admin CRUD `/api/v1/admin/*`, rate limiting,
Helmet, CORS allow-list.

```bash
cd backend
cp .env.example .env   # fill MONGODB_URI, JWT secrets, ADMIN_EMAIL/PASSWORD
npm ci
npm run dev            # auto-seeds the Super Admin and roles when admin credentials are set
# npm run seed:admin   # optional: explicitly create or reset the admin password
```

Never commit `.env`. Provider secrets belong only in `backend/.env`.

## Admin (`/admin`, code-split lazy bundle)
Login, sidebar dashboard, analytics overview (real counts, honest zeros),
full CRUD UI for Projects / Coworkers / Services / Skills / Blog / Testimonials / Demos /
Gallery / Settings (bilingual EN/বাংলা fields, search, publish/feature flags),
contact inbox with status workflow. With `VITE_API_URL` set it talks to the
backend (JWT access token + httpOnly refresh-cookie rotation, auto-refresh
on 401). Without it, a clearly-labelled local preview mode stores data in
browser localStorage seeded with the real content — never used when an API
URL is configured, so production cannot silently bypass backend auth.

Portfolio projects use their live project URL as an automatic, responsive hero
preview; there is no separate thumbnail upload. Project cards and live demos
show live hero thumbnails and open an embedded preview in the portfolio, with
refresh and close controls. A project site can disable iframe embedding through
its own security headers; in that case the portfolio shows a notice and offers
an explicit open-site fallback.

Public site loads services/projects/demos/skills/blog/testimonials from
`/api/v1/public/*` when the API is configured, including intentional empty
lists; bundled real content is used when the API is disabled or unavailable.
Page views post to `/api/v1/public/analytics`.
SEO: canonical, Open Graph + Twitter cards, Person JSON-LD, `robots.txt`
(admin disallowed), `sitemap.xml`, `_redirects` SPA fallback for `/admin`.
Update the placeholder domain in index.html/robots/sitemap at deployment.

## Client and collaborator accounts

The account portal lives at `/login` and supports Google and Facebook sign-in.
New social accounts are created as clients. Clients can send project briefs and
track project stages at `/client`. The admin can send a quote, set a target date,
add client-visible progress notes, and move a project from request through
approval, active work, review, and completion. Clients can approve or decline a
quote in their portal.

Users can apply to collaborate at `/coworker/apply` as a frontend developer,
video editor, or another specialty. The application requires a PDF CV and a
portfolio URL or a PDF/JPG/PNG work sample. Files are limited to 6 MB and are
stored in MongoDB as private documents; the browser has no public document URL.
Only an administrator with `coworker:review` permission can download evidence
and approve or reject an application. Approval changes the account to a
collaborator and unlocks `/coworker`. Files are deleted when an application is
rejected; the user can update and resubmit with new evidence.
Government ID documents are not collected.

Approved coworkers see assigned tasks at `/coworker`. They can update progress,
leave a note, and submit an HTTPS deliverable link. Admins can assign tasks to
approved coworkers, optionally link them to a client project, and filter tasks
by status in **Admin → Task board**. **Admin → Activity** shows recent review,
project, and task actions and exports CSV. Project, task, and coworker views
support CSV export or filtering where available.

### Provider and backend setup

1. Copy `.env.example` to the frontend `.env` and `backend/.env.example` to
   `backend/.env`.
2. Create a Google OAuth web client and a Meta app with Facebook Login enabled.
   Add the deployed site domain to each provider's allowed origins/app domains.
3. Set the same Google Web client ID in frontend `VITE_GOOGLE_CLIENT_ID` and
   backend `GOOGLE_CLIENT_ID`. Set the Meta app ID in `VITE_FACEBOOK_APP_ID` and
   `FACEBOOK_APP_ID`; keep `FACEBOOK_APP_SECRET` only in `backend/.env`.
4. Set `VITE_API_URL`, `CORS_ORIGINS`, MongoDB and JWT secrets. When frontend
   and API are on different sites, serve both over HTTPS and set
   `COOKIE_SAME_SITE=none` so the secure refresh cookie can be sent. OAuth
   sign-in uses a short-lived signed token and exact allowed-origin check, so
   it does not depend on a cross-site CSRF cookie.
   Set `TRUST_PROXY_HOPS` to the actual proxy count for your backend host so
   rate limits use client IPs correctly.
5. For email alerts, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_FROM`,
   `SMTP_USER`, and `SMTP_PASS` in `backend/.env`. Leave them blank to disable
   outbound notifications without blocking account or project actions.
6. To enable BelalWeb AI, set `OPENROUTER_API_KEY` in `backend/.env` or the
   backend host's secret environment. The default `OPENROUTER_MODEL` is
   `openrouter/free`, which selects an available free model; provider rate
   limits apply. An optional `OPENAI_API_KEY` fallback is also supported. Keep
   provider keys in the backend; do not add them to a `VITE_` frontend
   variable. Chat messages go to the selected AI provider; this app does not
   save chat history in MongoDB. Restart or redeploy the backend after adding
   a key.
7. Install backend dependencies and start the backend:

```bash
cd backend
npm ci
npm run seed:admin
npm run dev
```

In another terminal, run `npm ci` and `npm run dev` from the frontend root.
The admin can review applications in **Admin → Coworkers**, quote and track
projects in **Admin → Client projects**, and assign work in **Admin → Task
board**. Social login and shared workflow data need provider credentials and a
running MongoDB backend.
The backend requires Node.js 22 or newer.

OAuth API routes validate Google ID tokens on the server and validate Facebook
user tokens against the configured Meta app. A single sign-in page is used for
all accounts; admin Google sign-in requires the Google account email to match
`ADMIN_EMAIL`. See the official setup guidance:
[Google Identity Services](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
and [Meta access-token debugging](https://developers.facebook.com/docs/facebook-login/guides/access-tokens/debugging/).
For safety, a second social provider is not silently linked to an existing
account by matching email; users must use their original sign-in provider.

The repository intentionally has no live `.env` files. A Google client ID
added only to the backend will not render the browser button: the frontend also
needs `VITE_GOOGLE_CLIENT_ID` in the environment that runs
the Vite production build. Those `VITE_` values are included in the built
frontend, so rebuild and redeploy after changing them. The backend runtime must
also have the identical client ID as `GOOGLE_CLIENT_ID`. Repository variables
or secrets only reach the frontend if the deployment build is explicitly
configured to pass them through.

### Production deployment

- Configure secrets as hosting environment variables; never commit real `.env`
  files. Generate distinct random `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`
  values with at least 32 characters, and set `ADMIN_EMAIL` / `ADMIN_PASSWORD` before running
  the backend. On startup it creates the Super Admin if missing while keeping
  an existing password. Run `npm run seed:admin` only when you want to reset it.
- Production API routing: leave `VITE_API_URL` empty in Cloudflare Pages.
  The Pages Function `functions/api/[[path]].js` proxies `/api/*` same-origin
  to the Render backend (default `https://portfolio-belal.onrender.com`,
  override with Pages env `API_ORIGIN`), so the refresh cookie is first-party
  and persists on iPhone/Safari. Backend `COOKIE_SAME_SITE` defaults to `lax`;
  set `none` only if a frontend calls the API cross-site directly. Keep
  `CORS_ORIGINS` set to the exact frontend origin. After this change everyone
  signs in once more (old cross-site cookie is replaced).
- Add the deployed frontend domain to Google and Meta sign-in configuration.
  Configure SMTP separately if email notifications are wanted.
- Add `VITE_API_URL` and `VITE_GOOGLE_CLIENT_ID` to the frontend build
  environment, and the matching `GOOGLE_CLIENT_ID` to the backend runtime.
  Redeploy both after changing their configuration.
- Coworker documents currently live in MongoDB and are capped at 6 MB each.
  Move them to private object storage before document volume grows.

SEO prerendering and automated tests remain future work. This source package has
not been connected to live provider credentials, SMTP, or MongoDB.
## Coworker project showcase
Admin → Coworkers: create a coworker profile (photo, role, specialty, bio,
skills, social links, publish toggle). Admin → Projects → New/Edit: select
the coworker in "Project by (coworker)" and add their contribution role;
leave it on "Belal Hossain — my own project" for own work. Public showcase:
coworker projects carry a badge + profile strip on the card, an
All / Belal's / Coworker filter, a "Meet the Coworkers" team section, and a
profile modal with bio, skills, links and that coworker's projects.
API: `GET /api/v1/public/coworkers`, `GET /api/v1/public/coworkers/:slug`;
projects populate the published coworker profile only (draft profiles and
private fields never leak). Deleting a coworker unassigns their projects.

## Remaining (Phase 7, on Belal's command)
Cloudinary uploads, email notifications, SEO prerender, automated tests,
deployment. Backend not yet run against a live MongoDB (needs `.env`).
