const SETTINGS = {
  SHEET_NAME: "Form Responses 1",
  API_BASE_URL: "https://your-api-domain.com",
  API_KEY: "rtWV8BQHj6plU2WEn8d8w27JT9rOU-Cs",
  ORG_ID: "cmlyfrlt60000vdwozzmpq1df",
  EVENT_ID: "cmlyfrltq0002vdwoxv9ii23u",
  SECRET: "a0R9v2N6k8Q1x4M7p3D5s8T2w6Y9z1B4",

  COL_NAME: "Nom",
  COL_EMAIL: "Email",
  COL_PHONE: "Telephone",
  COL_TICKET_ID: "TicketID",
  COL_QR_URL: "QR_URL",
  COL_STATUS: "CheckinStatus",
  COL_CHECKIN_AT: "CheckinAt"
};

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Event QR")
    .addItem("Installer trigger", "installTrigger")
    .addItem("Generer pour lignes existantes", "backfillTickets")
    .addToUi();
}

function installTrigger() {
  ScriptApp.newTrigger("handleFormSubmit")
    .forSpreadsheet(SpreadsheetApp.getActive())
    .onFormSubmit()
    .create();
}

function handleFormSubmit(e) {
  const sh = e.range.getSheet();
  processRow_(sh, e.range.getRow());
}

function backfillTickets() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SETTINGS.SHEET_NAME);
  const last = sh.getLastRow();
  for (let r = 2; r <= last; r++) {
    const existing = getByHeader_(sh, r, SETTINGS.COL_TICKET_ID);
    if (!existing) processRow_(sh, r);
  }
}

function processRow_(sh, row) {
  const attendeeName = String(getByHeader_(sh, row, SETTINGS.COL_NAME) || "").trim();
  const attendeeEmail = String(getByHeader_(sh, row, SETTINGS.COL_EMAIL) || "").trim();
  const attendeePhone = String(getByHeader_(sh, row, SETTINGS.COL_PHONE) || "").trim();
  if (!attendeeName) return;

  const payload = {
    eventId: SETTINGS.EVENT_ID,
    attendeeName,
    attendeeEmail,
    attendeePhone,
    secret: SETTINGS.SECRET
  };

  const result = callApi_("/v1/tickets/create", payload);
  if (!result || !result.ticketId) {
    setByHeader_(sh, row, SETTINGS.COL_STATUS, "CREATE_FAILED");
    return;
  }

  const qrUrl = "https://api.qrserver.com/v1/create-qr-code/?size=800x800&data=" + encodeURIComponent(result.verifyUrl);
  setByHeader_(sh, row, SETTINGS.COL_TICKET_ID, result.ticketId);
  setByHeader_(sh, row, SETTINGS.COL_QR_URL, qrUrl);
  setByHeader_(sh, row, SETTINGS.COL_STATUS, "NOT_USED");

  if (attendeeEmail) {
    sendEmail_(attendeeEmail, attendeeName, result.ticketId, qrUrl, result.verifyUrl);
  }
}

function checkinByTicketId(ticketId) {
  return callApi_("/v1/tickets/checkin", { ticketId: ticketId });
}

function sendEmail_(to, name, ticketId, qrUrl, verifyUrl) {
  const qrBlob = UrlFetchApp.fetch(qrUrl).getBlob().setName("qr.png");
  MailApp.sendEmail({
    to: to,
    subject: "Votre ticket evenement",
    htmlBody:
      "<p>Bonjour " + sanitize_(name) + ",</p>" +
      "<p>Votre ticket: <b>" + sanitize_(ticketId) + "</b></p>" +
      "<p><a href='" + sanitize_(verifyUrl) + "'>Lien de verification</a></p>" +
      "<p>QR en piece jointe.</p>",
    attachments: [qrBlob]
  });
}

function callApi_(path, body) {
  const response = UrlFetchApp.fetch(SETTINGS.API_BASE_URL + path, {
    method: "post",
    contentType: "application/json",
    headers: {
      "x-api-key": SETTINGS.API_KEY,
      "x-org-id": SETTINGS.ORG_ID
    },
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });

  const code = response.getResponseCode();
  const text = response.getContentText() || "{}";
  if (code < 200 || code >= 300) {
    console.log("API error", code, text);
    return null;
  }

  return JSON.parse(text);
}

function getByHeader_(sh, row, header) {
  const col = getCol_(sh, header);
  return col ? sh.getRange(row, col).getValue() : "";
}

function setByHeader_(sh, row, header, value) {
  const col = getOrCreateCol_(sh, header);
  sh.getRange(row, col).setValue(value);
}

function getCol_(sh, header) {
  const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const idx = headers.indexOf(header);
  return idx >= 0 ? idx + 1 : 0;
}

function getOrCreateCol_(sh, header) {
  let c = getCol_(sh, header);
  if (c) return c;
  c = sh.getLastColumn() + 1;
  sh.getRange(1, c).setValue(header);
  return c;
}

function sanitize_(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
