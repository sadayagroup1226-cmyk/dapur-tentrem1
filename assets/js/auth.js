const AUTH_API_URL = "https://script.google.com/macros/s/AKfycbwHu3hqgCFGhvoPF5-q17uvLDDZ6dXj-7MoE8C5ze3QwtnD-Xabpffez4S_u1E5ivR-/exec";
const SESSION_KEY = "dapur_tentrem_session_v1";

async function sha256Hex(text) {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msgEl = document.getElementById("loginMsg");
    const username = document.getElementById("username").value.trim().toLowerCase();
    const pin = document.getElementById("pin").value;
    const pinHash = await sha256Hex(pin);

    msgEl.textContent = "Memeriksa login...";
    try {
      const res = await fetch(AUTH_API_URL, {
        method: "POST",
        body: JSON.stringify({ action: "login", username, pinHash })
      });
      const json = await res.json();
      if (!json.ok || !json.session) {
        msgEl.textContent = json.error || "Username atau PIN salah.";
        return;
      }
      localStorage.setItem(SESSION_KEY, JSON.stringify(json.session));
      window.location.href = "../index.html";
    } catch {
      msgEl.textContent = "Gagal terhubung ke server.";
    }
  });
}
