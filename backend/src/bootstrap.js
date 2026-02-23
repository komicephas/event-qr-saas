import { prisma } from "./db.js";
import { hashPassword, hashValue, randomSecret } from "./security.js";

function getArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx === process.argv.length - 1) return fallback;
  return process.argv[idx + 1];
}

async function main() {
  const orgName = getArg("--org", "Demo Org");
  const eventName = getArg("--event", "Demo Event");
  const eventDateRaw = getArg("--date", new Date(Date.now() + 7 * 86400000).toISOString());
  const adminEmail = getArg("--admin-email", "admin@example.com");
  const adminPassword = getArg("--admin-password", randomSecret(12));
  const apiKeyPlain = getArg("--api-key", randomSecret(24));

  const eventDate = new Date(eventDateRaw);
  if (Number.isNaN(eventDate.getTime())) {
    throw new Error("Invalid --date value. Use ISO format, e.g. 2026-03-15T09:00:00Z");
  }

  const org = await prisma.organization.create({
    data: {
      name: orgName,
      apiKeyHash: hashValue(apiKeyPlain),
      plan: "starter",
    },
  });

  const event = await prisma.event.create({
    data: {
      organizationId: org.id,
      name: eventName,
      eventDate,
      isActive: true,
    },
  });

  const staff = await prisma.staffUser.create({
    data: {
      organizationId: org.id,
      email: adminEmail.toLowerCase(),
      passwordHash: hashPassword(adminPassword),
      role: "ADMIN",
      isActive: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: org.id,
      eventId: event.id,
      actorType: "SYSTEM",
      actorId: staff.id,
      action: "bootstrap_completed",
      metadata: {
        orgName,
        eventName,
      },
    },
  });

  console.log("Bootstrap completed");
  console.log(`organizationId=${org.id}`);
  console.log(`eventId=${event.id}`);
  console.log(`adminEmail=${staff.email}`);
  console.log(`adminPassword=${adminPassword}`);
  console.log(`apiKey=${apiKeyPlain}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
