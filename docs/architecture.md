# Architecture V1

## Composants

- Google Form: capture inscriptions
- Google Sheet: source operationnelle
- Apps Script: orchestration (create ticket, email QR)
- Backend API (Node): source de verite ticket/check-in
- PostgreSQL: persistance
- Scanner web staff: interface mobile de check-in
- Stripe: abonnements B2B
- WhatsApp API (option): notifications business

## Flux

1. Un participant soumet Google Form.
2. Trigger Apps Script appelle `POST /v1/tickets/create` avec `x-org-id` + `x-api-key`.
3. API cree ticket + `verifyToken` et renvoie URL `.../verify?t=...&v=...`.
4. Apps Script genere QR et envoie email ticket.
5. Staff scanne QR via `/scanner` ou check-in manuel.
6. API verrouille ticket (`NOT_USED` -> `USED`) et ecrit un audit log.

## Multi-tenant

- Une `Organization` par client.
- API key hashée par organisation.
- `Event` rattache a une organisation.
- `StaffUser` par organisation (roles `ADMIN`/`STAFF`).
- `AuditLog` centralise les actions sensibles.

## Securite minimale

- URL QR avec token de verification unique
- API key + org obligatoire pour flux machine-to-machine
- JWT staff pour endpoints terrain
- Rate limiting memoire
- Idempotence check-in
- Journalisation audit

## Evolutions conseillees

- Rate limiting distribue (Redis)
- Rotation de secrets automatisee
- Refresh tokens staff
- Audit log export SIEM
- Dashboard front (Next.js)
