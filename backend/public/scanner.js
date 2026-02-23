const state = {
  token: "",
  stream: null,
  scanTimer: null,
  busy: false,
};

const els = {
  orgId: document.getElementById("orgId"),
  email: document.getElementById("email"),
  password: document.getElementById("password"),
  loginBtn: document.getElementById("loginBtn"),
  loginBox: document.getElementById("loginBox"),
  scanBox: document.getElementById("scanBox"),
  video: document.getElementById("video"),
  startScanBtn: document.getElementById("startScanBtn"),
  stopScanBtn: document.getElementById("stopScanBtn"),
  manualTicket: document.getElementById("manualTicket"),
  manualCheckinBtn: document.getElementById("manualCheckinBtn"),
  result: document.getElementById("result"),
};

function setResult(msg, isError = false) {
  els.result.textContent = msg;
  els.result.classList.toggle("error", isError);
}

async function api(path, options = {}) {
  const headers = { "content-type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  let body = {};
  try { body = await res.json(); } catch {}
  if (!res.ok) throw new Error(body.error || `HTTP_${res.status}`);
  return body;
}

async function login() {
  try {
    const organizationId = els.orgId.value.trim();
    const email = els.email.value.trim();
    const password = els.password.value;
    if (!organizationId || !email || !password) {
      setResult("Renseigne Organization ID, email et mot de passe.", true);
      return;
    }

    const data = await api("/v1/staff/login", {
      method: "POST",
      body: JSON.stringify({ organizationId, email, password }),
    });

    state.token = data.token;
    els.loginBox.classList.add("hidden");
    els.scanBox.classList.remove("hidden");
    setResult(`Connecte en ${data.role}. Tu peux scanner.`);
  } catch (err) {
    setResult(`Login echoue: ${err.message}`, true);
  }
}

function parseTicketIdFromQr(text) {
  try {
    const u = new URL(text);
    const t = u.searchParams.get("t");
    return t || text;
  } catch {
    return text;
  }
}

async function checkin(ticketId) {
  if (state.busy) return;
  state.busy = true;
  try {
    const clean = ticketId.trim();
    if (!clean) {
      setResult("Ticket ID vide.", true);
      return;
    }

    const data = await api("/v1/staff/checkin", {
      method: "POST",
      body: JSON.stringify({ ticketId: clean }),
    });

    setResult(`Check-in OK\nTicket: ${data.ticketId}\nHeure: ${new Date(data.checkedInAt).toLocaleString()}`);
  } catch (err) {
    setResult(`Check-in refuse: ${err.message}`, true);
  } finally {
    state.busy = false;
  }
}

async function startScan() {
  if (!("BarcodeDetector" in window)) {
    setResult("BarcodeDetector non supporte. Utilise le check-in manuel.", true);
    return;
  }

  try {
    state.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
    els.video.srcObject = state.stream;

    const detector = new BarcodeDetector({ formats: ["qr_code"] });
    state.scanTimer = setInterval(async () => {
      if (!els.video.videoWidth || state.busy) return;
      try {
        const codes = await detector.detect(els.video);
        if (!codes.length) return;

        const raw = codes[0].rawValue || "";
        const ticketId = parseTicketIdFromQr(raw);
        await checkin(ticketId);
      } catch {}
    }, 700);

    setResult("Scan actif. Pointe la camera sur le QR.");
  } catch (err) {
    setResult(`Impossible de demarrer la camera: ${err.message}`, true);
  }
}

function stopScan() {
  if (state.scanTimer) {
    clearInterval(state.scanTimer);
    state.scanTimer = null;
  }
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  els.video.srcObject = null;
  setResult("Scan arrete.");
}

els.loginBtn.addEventListener("click", login);
els.startScanBtn.addEventListener("click", startScan);
els.stopScanBtn.addEventListener("click", stopScan);
els.manualCheckinBtn.addEventListener("click", () => checkin(els.manualTicket.value));
window.addEventListener("beforeunload", stopScan);
