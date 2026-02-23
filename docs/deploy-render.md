# Deploy Render (recommande)

## 1. Push GitHub

- Creer un repo GitHub (ex: `event-qr-saas`)
- Push le dossier courant avec `backend/`, `apps-script/`, `render.yaml`

## 2. Creer PostgreSQL (Render)

- Render > New > PostgreSQL
- Copier `External Database URL`

## 3. Creer Web Service

- Render > New > Blueprint
- Selectionner ton repo GitHub
- Render lit `render.yaml`

## 4. Variables environnement (service web)

- `DATABASE_URL` = External Database URL Render
- `APP_URL` = URL publique Render de l'API (ex: `https://event-qr-api.onrender.com`)
- `STAFF_JWT_SECRET` = secret long aleatoire
- `STRIPE_SECRET_KEY` = (optionnel)
- `STRIPE_WEBHOOK_SECRET` = (optionnel)

Le service demarre avec:
- `npm run prisma:deploy`
- `npm run start`

## 5. Bootstrap tenant

Quand l'API est UP, ouvre le shell Render et lance:

```bash
npm run bootstrap -- --org "Mon Organisation" --event "Evenement Demo" --date "2026-03-15T09:00:00Z" --admin-email "admin@exemple.com"
```

Copie les valeurs retournees:
- `organizationId`
- `eventId`
- `apiKey`
- `adminEmail`
- `adminPassword`

## 6. Configurer Apps Script

Dans `apps-script/Code.gs`:
- `API_BASE_URL` = URL Render
- `ORG_ID` = `organizationId`
- `EVENT_ID` = `eventId`
- `API_KEY` = `apiKey`
- `SECRET` = secret ticket de ton choix

## 7. Test

- Soumettre une reponse Google Form
- Verifier creation ticket dans Sheet
- Ouvrir `https://.../verify?...`
- Ouvrir `https://.../scanner` et faire login staff
