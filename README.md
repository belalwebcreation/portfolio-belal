# Belal Hossain — Dynamic Portfolio & Personal Branding Platform

Phases 1–6 implemented: public website, admin login + dashboard CRUD,
backend API integration with offline fallback, SEO basics.
**Not deployed** — hosting only on Belal's command.

## Frontend (this folder)
React + Vite + Tailwind CSS + Framer Motion + Lucide.
Bilingual বাংলা/English toggle, dark/light mode (both persisted), hero, about,
services (10), projects with category filter, demo showcase (15 categories,
only verified live demos linked), skills, experience/education timeline,
honest empty states for testimonials/blog, contact form with validation,
footer, floating WhatsApp button.

Real data only: Royal Bangla, Sojib Auto GPS dashboard, 3 live demos
(business / Rajshahi Bazar e-commerce / Swad Ghor restaurant). Travel agency
platform shown as in-development with no live link. No invented clients,
counts, testimonials or results.

Content lives in `src/data/content.js` in the same `{en,bn}` shape the API
will return, so Admin CRUD can replace it without UI changes.
Contact form posts to `VITE_API_URL/api/v1/public/contacts` when set;
otherwise it stores the inquiry in browser localStorage (dev fallback).

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## Backend (`backend/`)
Express + Mongoose models (User, Role, UserSession, Project, Service, Skill,
Testimonial, BlogPost, DemoWebsite, GalleryImage, ContactMessage,
SiteSetting, AnalyticsEvent, AuditLog), JWT access + refresh cookie,
bcrypt password hashing, permission-based `authorize()` middleware,
public API `/api/v1/public/*`, admin CRUD `/api/v1/admin/*`, rate limiting,
Helmet, CORS allow-list.

```bash
cd backend
cp .env.example .env   # fill MONGODB_URI, JWT secrets, ADMIN_EMAIL/PASSWORD
npm install
npm run seed:admin     # creates Super Admin + roles (no public registration)
npm run dev            # http://localhost:5000/health
```

Never commit `.env`. Cloudinary/email keys go in `.env` when those phases start.

## Admin (`/admin`, code-split lazy bundle)
Login, sidebar dashboard, analytics overview (real counts, honest zeros),
full CRUD UI for Projects / Coworkers / Services / Skills / Blog / Testimonials / Demos /
Gallery / Settings (bilingual EN/বাংলা fields, search, publish/feature flags),
contact inbox with status workflow. With `VITE_API_URL` set it talks to the
backend (JWT access token + httpOnly refresh-cookie rotation, auto-refresh
on 401). Without it, a clearly-labelled local preview mode stores data in
browser localStorage seeded with the real content — never used when an API
URL is configured, so production cannot silently bypass backend auth.

Public site loads services/projects/demos/skills/blog/testimonials from
`/api/v1/public/*` when the API is configured and non-empty, otherwise the
bundled real content; page views post to `/api/v1/public/analytics`.
SEO: canonical, Open Graph + Twitter cards, Person JSON-LD, `robots.txt`
(admin disallowed), `sitemap.xml`, `_redirects` SPA fallback for `/admin`.
Update the placeholder domain in index.html/robots/sitemap at deployment.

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
