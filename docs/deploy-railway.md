# Deploy Railway

## 1. Push GitHub

Push le projet sur GitHub.

## 2. Creer projet Railway

- New Project > Deploy from GitHub repo
- Railway lit `railway.json` et `backend/Dockerfile`

## 3. Ajouter PostgreSQL

- New > Database > PostgreSQL
- Copier `DATABASE_URL`

## 4. Variables service

- `DATABASE_URL`
- `APP_URL` (URL publique Railway)
- `STAFF_JWT_SECRET`
- `RATE_LIMIT_WINDOW_MS=60000`
- `RATE_LIMIT_MAX=120`

Optionnel Stripe:
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`

## 5. Bootstrap

Dans Railway shell:

```bash
npm run bootstrap -- --org "Mon Organisation" --event "Evenement Demo" --date "2026-03-15T09:00:00Z" --admin-email "admin@exemple.com"
```

Puis renseigner `apps-script/Code.gs` avec les IDs et `apiKey`.
