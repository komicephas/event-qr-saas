# Deploiement rapide

## 1. Base de donnees

```bash
cd backend
npm install
copy .env.example .env
npm run prisma:generate
npm run prisma:migrate
```

## 2. Bootstrap tenant

```bash
npm run bootstrap -- --org "Mon Organisation" --event "Mon Evenement" --date "2026-03-15T09:00:00Z" --admin-email "admin@exemple.com"
```

Recupere dans la sortie:
- `organizationId`
- `eventId`
- `apiKey`
- `adminEmail`
- `adminPassword`

## 3. Lancer API

```bash
npm run dev
```

## 4. Apps Script

- Copier `apps-script/Code.gs` + `apps-script/Addon.gs`
- Definir `API_BASE_URL`, `API_KEY`, `ORG_ID`, `EVENT_ID`, `SECRET`
- Lancer `installTrigger()`

## 5. Staff mobile check-in

1. Ouvrir scanner:
- `https://api.yourdomain.com/scanner`

2. Ou via API:

```bash
curl -X POST https://api.yourdomain.com/v1/staff/login \
  -H "content-type: application/json" \
  -d '{"organizationId":"ORG_ID","email":"admin@exemple.com","password":"PASSWORD"}'
```

```bash
curl -X POST https://api.yourdomain.com/v1/staff/checkin \
  -H "authorization: Bearer JWT" \
  -H "content-type: application/json" \
  -d '{"ticketId":"EVT-XXXX"}'
```

## 6. Stripe webhook local

```bash
stripe listen --forward-to localhost:8080/v1/billing/stripe/webhook
```

Puis renseigner `STRIPE_WEBHOOK_SECRET`.

## 7. Production

- Deployer backend (Cloud Run, Render, Railway, Fly.io)
- TLS + variables env
- Monitoring + alertes
- Rotation periodique API keys et secret JWT
