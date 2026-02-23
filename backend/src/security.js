import crypto from "crypto";
import jwt from "jsonwebtoken";

export function hashValue(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function signTicket(payload, secret) {
  const raw = JSON.stringify(payload);
  return crypto.createHmac("sha256", secret).update(raw).digest("base64url");
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password, hash) {
  const parts = String(hash || "").split(":");
  if (parts.length !== 2) return false;
  const [salt, expected] = parts;
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  const a = Buffer.from(derived, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signStaffToken(payload, secret, expiresIn) {
  return jwt.sign(payload, secret, { expiresIn });
}

export function verifyStaffToken(token, secret) {
  return jwt.verify(token, secret);
}

export function randomSecret(bytes = 24) {
  return crypto.randomBytes(bytes).toString("base64url");
}
