import crypto from "crypto";
import express from "express";
import Stripe from "stripe";
import { fileURLToPath } from "url";
import path from "path";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { hashValue, signStaffToken, signTicket, verifyPassword, verifyStaffToken } from "./security.js";

const app = express();
const stripe = config.stripeSecretKey ? new Stripe(config.stripeSecretKey) : null;
const rateBuckets = new Map();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, "../public");

app.use((req, res, next) => {
  if (req.path === "/v1/billing/stripe/webhook") return next();
  express.json()(req, res, next);
});

app.use((req, res, next) => {
  const now = Date.now();
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const key = `${ip}:${req.path}`;
  const bucket = rateBuckets.get(key) || { count: 0, resetAt: now + config.rateLimitWindowMs };

  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + config.rateLimitWindowMs;
  }

  bucket.count += 1;
  rateBuckets.set(key, bucket);

  if (bucket.count > config.rateLimitMax) {
    return res.status(429).json({ error: "rate_limited" });
  }

  next();
});

app.use("/public", express.static(publicDir));

async function apiKeyAuth(req, res, next) {
  try {
    const orgId = req.header("x-org-id") || "";
    const key = req.header("x-api-key") || "";
    if (!orgId || !key) {
      return res.status(401).json({ error: "missing_org_or_api_key" });
    }

    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) return res.status(401).json({ error: "invalid_org" });

    if (org.apiKeyHash !== hashValue(key)) {
      return res.status(401).json({ error: "unauthorized" });
    }

    req.org = org;
    req.auth = { actorType: "API_KEY", actorId: `org:${orgId}` };
    next();
  } catch (err) {
    next(err);
  }
}

function staffAuth(req, res, next) {
  const auth = req.header("authorization") || "";
  if (!auth.startsWith("Bearer ")) {
    return res.status(401).json({ error: "missing_bearer_token" });
  }

  const token = auth.slice(7);
  try {
    const decoded = verifyStaffToken(token, config.staffJwtSecret);
    req.staff = decoded;
    req.auth = { actorType: "STAFF", actorId: decoded.sub };
    next();
  } catch {
    return res.status(401).json({ error: "invalid_token" });
  }
}

async function logAudit({ organizationId, eventId = null, ticketId = null, actorType, actorId = null, action, metadata = null }) {
  try {
    await prisma.auditLog.create({
      data: { organizationId, eventId, ticketId, actorType, actorId, action, metadata },
    });
  } catch (err) {
    console.error("audit_log_error", err);
  }
}

function renderVerifyPage({ ok, title, details }) {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Verification Ticket</title>
<style>
body { font-family: Arial, sans-serif; margin: 0; background: #f3f6fb; color: #12243a; }
.wrap { max-width: 560px; margin: 40px auto; background: #fff; border-radius: 14px; padding: 24px; box-shadow: 0 8px 28px rgba(18, 36, 58, 0.10); }
.status { font-size: 26px; font-weight: 700; color: ${ok ? "#0f766e" : "#b91c1c"}; margin-bottom: 8px; }
.meta { font-size: 14px; color: #30445f; line-height: 1.55; }
.link { display: inline-block; margin-top: 20px; padding: 11px 16px; border-radius: 10px; background: #0b6e4f; color: #fff; text-decoration: none; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="status">${title}</div>
    <div class="meta">${details}</div>
    <a class="link" href="/scanner">Ouvrir scanner staff</a>
  </div>
</body>
</html>`;
}

app.get("/health", (_, res) => res.json({ ok: true }));

app.get("/scanner", (_req, res) => {
  res.sendFile(path.join(publicDir, "scanner.html"));
});

app.get("/verify", async (req, res, next) => {
  try {
    const ticketId = String(req.query.t || "");
    const verifyToken = String(req.query.v || "");
    if (!ticketId || !verifyToken) {
      return res.status(400).send(renderVerifyPage({ ok: false, title: "QR invalide", details: "Parametres manquants." }));
    }

    const ticket = await prisma.ticket.findUnique({
      where: { externalId: ticketId },
      include: { event: true },
    });

    if (!ticket || ticket.verifyToken !== verifyToken) {
      return res.status(404).send(renderVerifyPage({ ok: false, title: "Ticket introuvable", details: "Le ticket ne correspond pas." }));
    }

    if (ticket.status === "BLOCKED") {
      return res.send(renderVerifyPage({ ok: false, title: "Ticket bloque", details: `Ticket ${ticket.externalId} bloque.` }));
    }

    const usedText = ticket.status === "USED" ? `Deja utilise le ${new Date(ticket.checkedInAt).toLocaleString("fr-FR")}.` : "Non utilise.";
    return res.send(
      renderVerifyPage({
        ok: ticket.status !== "USED",
        title: ticket.status === "USED" ? "Ticket deja utilise" : "Ticket valide",
        details: `Nom: ${ticket.attendeeName}<br/>Ticket: ${ticket.externalId}<br/>Evenement: ${ticket.event.name}<br/>Statut: ${usedText}`,
      })
    );
  } catch (err) {
    next(err);
  }
});

app.get("/v1/tickets/verify", async (req, res) => {
  const ticketId = String(req.query.t || "");
  const verifyToken = String(req.query.v || "");
  if (!ticketId || !verifyToken) return res.status(400).json({ error: "t_and_v_required" });

  const ticket = await prisma.ticket.findUnique({
    where: { externalId: ticketId },
    include: { event: true },
  });

  if (!ticket || ticket.verifyToken !== verifyToken) return res.status(404).json({ error: "not_found" });

  res.json({
    ticketId: ticket.externalId,
    attendeeName: ticket.attendeeName,
    eventName: ticket.event.name,
    status: ticket.status,
    checkedInAt: ticket.checkedInAt,
  });
});

app.post("/v1/staff/login", async (req, res) => {
  const { organizationId, email, password } = req.body || {};
  if (!organizationId || !email || !password) {
    return res.status(400).json({ error: "organizationId, email, password required" });
  }

  const staff = await prisma.staffUser.findFirst({
    where: {
      organizationId,
      email: String(email).toLowerCase(),
      isActive: true,
    },
  });

  if (!staff || !verifyPassword(password, staff.passwordHash)) {
    return res.status(401).json({ error: "invalid_credentials" });
  }

  await prisma.staffUser.update({
    where: { id: staff.id },
    data: { lastLoginAt: new Date() },
  });

  const token = signStaffToken(
    {
      sub: staff.id,
      orgId: staff.organizationId,
      role: staff.role,
      email: staff.email,
    },
    config.staffJwtSecret,
    config.staffJwtExpiresIn
  );

  await logAudit({
    organizationId: staff.organizationId,
    actorType: "STAFF",
    actorId: staff.id,
    action: "staff_login",
  });

  res.json({ token, role: staff.role, expiresIn: config.staffJwtExpiresIn });
});

app.get("/v1/staff/me", staffAuth, async (req, res) => {
  res.json({ staffId: req.staff.sub, orgId: req.staff.orgId, role: req.staff.role, email: req.staff.email });
});

app.post("/v1/tickets/create", apiKeyAuth, async (req, res) => {
  const { eventId, attendeeName, attendeeEmail, attendeePhone, secret } = req.body || {};
  if (!eventId || !attendeeName || !secret) {
    return res.status(400).json({ error: "eventId, attendeeName, secret required" });
  }

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event || !event.isActive) {
    return res.status(404).json({ error: "event_not_found_or_inactive" });
  }
  if (event.organizationId !== req.org.id) {
    return res.status(403).json({ error: "forbidden_event" });
  }

  const externalId = `EVT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const verifyToken = crypto.randomBytes(18).toString("base64url");
  const payload = { ticketId: externalId, eventId, date: event.eventDate.toISOString() };
  const signature = signTicket(payload, secret);

  const ticket = await prisma.ticket.create({
    data: {
      eventId,
      externalId,
      verifyToken,
      attendeeName,
      attendeeEmail,
      attendeePhone,
      payloadHash: hashValue(JSON.stringify(payload)),
    },
  });

  await logAudit({
    organizationId: event.organizationId,
    eventId: event.id,
    ticketId: ticket.id,
    actorType: req.auth.actorType,
    actorId: req.auth.actorId,
    action: "ticket_created",
    metadata: { externalId: ticket.externalId },
  });

  res.status(201).json({
    ticketId: ticket.externalId,
    status: ticket.status,
    verifyUrl: `${config.appUrl}/verify?t=${encodeURIComponent(ticket.externalId)}&v=${encodeURIComponent(verifyToken)}`,
    signature,
  });
});

app.get("/v1/tickets/:ticketId", apiKeyAuth, async (req, res) => {
  const ticket = await prisma.ticket.findUnique({
    where: { externalId: req.params.ticketId },
    include: { event: true },
  });
  if (!ticket) return res.status(404).json({ error: "not_found" });
  if (ticket.event.organizationId !== req.org.id) return res.status(403).json({ error: "forbidden_ticket" });
  res.json(ticket);
});

app.post("/v1/tickets/checkin", apiKeyAuth, async (req, res) => {
  const { ticketId } = req.body || {};
  if (!ticketId) return res.status(400).json({ error: "ticketId required" });

  const ticket = await prisma.ticket.findUnique({
    where: { externalId: ticketId },
    include: { event: true },
  });

  if (!ticket) return res.status(404).json({ error: "not_found" });
  if (ticket.event.organizationId !== req.org.id) return res.status(403).json({ error: "forbidden_ticket" });
  if (ticket.status === "BLOCKED") return res.status(403).json({ error: "blocked" });
  if (ticket.status === "USED") return res.status(409).json({ error: "already_used", checkedInAt: ticket.checkedInAt });

  const updated = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: "USED", checkedInAt: new Date() },
  });

  await logAudit({
    organizationId: ticket.event.organizationId,
    eventId: ticket.eventId,
    ticketId: ticket.id,
    actorType: req.auth.actorType,
    actorId: req.auth.actorId,
    action: "checkin_api",
    metadata: { externalId: updated.externalId },
  });

  res.json({ ok: true, ticketId: updated.externalId, checkedInAt: updated.checkedInAt });
});

app.post("/v1/staff/checkin", staffAuth, async (req, res) => {
  const { ticketId } = req.body || {};
  if (!ticketId) return res.status(400).json({ error: "ticketId required" });

  const ticket = await prisma.ticket.findUnique({
    where: { externalId: ticketId },
    include: { event: true },
  });

  if (!ticket) return res.status(404).json({ error: "not_found" });
  if (ticket.event.organizationId !== req.staff.orgId) return res.status(403).json({ error: "forbidden_org" });
  if (ticket.status === "BLOCKED") return res.status(403).json({ error: "blocked" });
  if (ticket.status === "USED") return res.status(409).json({ error: "already_used", checkedInAt: ticket.checkedInAt });

  const updated = await prisma.ticket.update({
    where: { id: ticket.id },
    data: { status: "USED", checkedInAt: new Date() },
  });

  await logAudit({
    organizationId: req.staff.orgId,
    eventId: ticket.eventId,
    ticketId: ticket.id,
    actorType: "STAFF",
    actorId: req.staff.sub,
    action: "checkin_staff",
    metadata: { externalId: updated.externalId },
  });

  res.json({ ok: true, ticketId: updated.externalId, checkedInAt: updated.checkedInAt });
});

app.get("/v1/admin/audit", apiKeyAuth, async (req, res) => {
  const limit = Math.min(Number(req.query.limit || 100), 500);
  const eventId = req.query.eventId ? String(req.query.eventId) : undefined;

  const logs = await prisma.auditLog.findMany({
    where: {
      organizationId: req.org.id,
      ...(eventId ? { eventId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  res.json({ count: logs.length, logs });
});

app.post("/v1/billing/stripe/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  if (!stripe || !config.stripeWebhookSecret) {
    return res.status(503).send("stripe_not_configured");
  }

  const sig = req.headers["stripe-signature"];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, config.stripeWebhookSecret);
  } catch (err) {
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.created") {
    const sub = event.data.object;
    const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
    const plan = sub.items?.data?.[0]?.price?.lookup_key || "starter";

    if (customerId) {
      await prisma.organization.updateMany({
        where: { stripeCustomerId: customerId },
        data: { stripeSubscriptionId: sub.id, plan },
      });
    }
  }

  if (event.type === "customer.subscription.deleted") {
    const sub = event.data.object;
    const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer?.id;
    if (customerId) {
      await prisma.organization.updateMany({
        where: { stripeCustomerId: customerId },
        data: { plan: "starter", stripeSubscriptionId: null },
      });
    }
  }

  res.json({ received: true });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "internal_error" });
});

app.listen(config.port, () => {
  console.log(`API listening on :${config.port}`);
});
