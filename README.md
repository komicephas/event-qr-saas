# Event QR SaaS Starter (Google Forms + Sheets + Marketplace)

Starter V1 pour vendre un service d'inscription evenementielle avec QR code, check-in et facturation.

## Structure

- `apps-script/` : script Google Sheets/Forms + Add-on card UI (generation QR, envoi email, check-in via API)
- `backend/` : API SaaS (Node + Express + Prisma + Stripe webhook + JWT staff + audit + scanner web)
- `docs/` : architecture et checklist de publication Marketplace

## Quick Start

1. Backend

```bash
cd backend
npm install
copy .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run bootstrap -- --org "Mon Organisation" --event "Mon Evenement" --date "2026-03-15T09:00:00Z" --admin-email "admin@exemple.com"
npm run dev
```

La commande `bootstrap` affiche:
- `organizationId`
- `eventId`
- `adminEmail`
- `adminPassword`
- `apiKey`

2. Apps Script

- Ouvre ton Google Sheet lie au Form
- Colle `apps-script/Code.gs` et `apps-script/Addon.gs` dans Apps Script
- Remplace le manifest par `apps-script/appsscript.json`
- Mets les constantes: `API_BASE_URL`, `API_KEY`, `ORG_ID`, `EVENT_ID`, `SECRET`
- Execute `installTrigger()` puis fais un test de soumission

3. Scanner staff

- Ouvrir `https://ton-api/scanner`
- Login staff avec `organizationId + email + password`
- Scanner QR ou saisir ticket manuellement

## Endpoints backend

- `POST /v1/tickets/create` (API key + org)
- `GET /v1/tickets/verify?t=...&v=...` (public verify API)
- `POST /v1/tickets/checkin` (API key + org)
- `POST /v1/staff/login` (JWT staff)
- `POST /v1/staff/checkin` (JWT staff)
- `GET /v1/admin/audit` (API key + org)
- `POST /v1/billing/stripe/webhook`
- `GET /scanner` (interface staff)
- `GET /verify?t=...&v=...` (page verification publique)

## Deployment cloud

- Render: `docs/deploy-render.md`
- Railway: `docs/deploy-railway.md`
- Fichier infra: `render.yaml`, `railway.json`, `backend/Dockerfile`

## Notes commerciales

- Paiement abonnement via Stripe (hors installation Marketplace)
- WhatsApp business requiert opt-in + templates hors fenetre 24h
- Scopes OAuth minimaux pour verification Google
- Deployment Add-on test avant soumission Marketplace
