const session = (() => {
  try { return JSON.parse(localStorage.getItem("dapur_tentrem_session_v1") || "null"); }
  catch { return null; }
})();

if (!session || !session.token) {
  window.location.href = "pages/login.html";
}

function applyRolePermissions() {
  const isOwner = session?.role === "owner";
  if (!isOwner) {
    const repackingForm = document.getElementById("repackingForm");
    const opexForm = document.getElementById("opexForm");
    const backupTab = document.querySelector('[data-tab="backup"]');
    const labaCard = document.getElementById("laba")?.closest(".card");

    if (repackingForm) repackingForm.closest(".panel")?.setAttribute("hidden", "true");
    if (opexForm) opexForm.closest(".panel")?.setAttribute("hidden", "true");
    if (backupTab) backupTab.setAttribute("hidden", "true");
    if (labaCard) labaCard.setAttribute("hidden", "true");
  }
}

function renderSessionHeader() {
  const badgeEl = document.getElementById("roleBadge");
  const logoutBtn = document.getElementById("logoutBtn");
  let activeSession = typeof session !== "undefined" ? session : null;

  if (!activeSession) {
    try {
      activeSession = JSON.parse(localStorage.getItem("dapur_tentrem_session_v1") || "null");
    } catch {
      activeSession = null;
    }
  }

  if (badgeEl && activeSession) {
    const roleLabel = activeSession.role === "owner" ? "Pemilik" : "Staf";
    const userLabel = activeSession.username || roleLabel;
    badgeEl.textContent = `${userLabel} · ${roleLabel}`;
    badgeEl.className = activeSession.role === "owner" ? "badge badge-ok" : "badge badge-low";
  }

  if (logoutBtn && !logoutBtn.dataset.bound) {
    logoutBtn.dataset.bound = "true";
    logoutBtn.addEventListener("click", () => {
      localStorage.removeItem("dapur_tentrem_session_v1");
      window.location.href = "pages/login.html";
    });
  }
}

const API_URL = "https://script.google.com/macros/s/AKfycbwHu3hqgCFGhvoPF5-q17uvLDDZ6dXj-7MoE8C5ze3QwtnD-Xabpffez4S_u1E5ivR-/exec";
const STORAGE_KEY = "dapur_tentrem_v2";

const defaultState = () => ({
  stock: {},
  sales: [],
  opex: [],
  batches: []
});

const loadState = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
};

const saveState = (s) => localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
const formatRp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");
const todayStr = () => new Date().toISOString().slice(0, 10);

let state = loadState();
let isSyncing = false;

const toastEl = document.getElementById("toast");
let toastTimer;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
}

// Sinkronisasi dari Google Sheets
async function syncFromSheet() {
  if (!API_URL.startsWith("https://") || isSyncing) return;
  isSyncing = true;
  try {
    const res = await fetch(API_URL, { cache: "no-store" });
    const json = await res.json();
    if (json.ok && json.data) {
      state = { ...defaultState(), ...json.data };
      saveState(state);
      renderAll();
      showToast("Tersinkronisasi dengan Database_Dapur_Tentrem.");
    }
  } catch {
    showToast("Mode offline: memakai data lokal sementara.");
  } finally {
    isSyncing = false;
  }
}

// Kirim data ke Google Sheets
async function sendToSheet(payload) {
  if (!API_URL.startsWith("https://")) return true;
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify({ ...payload, token: session?.token || "" })
    });
    const json = await res.json();
    return Boolean(json.ok);
  } catch {
    showToast("Gagal mengirim ke Sheets — data tetap tersimpan lokal.");
    return false;
  }
}

// Tabs
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

// Preview HPP otomatis
const batchCostEl = document.getElementById("batchCost");
const batchQtyEl = document.getElementById("batchQty");
const previewHppEl = document.getElementById("previewHpp");
function updatePreviewHpp() {
  const cost = Number(batchCostEl.value);
  const qty = Number(batchQtyEl.value);
  previewHppEl.textContent = qty > 0 ? formatRp(Math.round(cost / qty)) : "Rp 0";
}
batchCostEl.addEventListener("input", updatePreviewHpp);
batchQtyEl.addEventListener("input", updatePreviewHpp);

document.getElementById("opexDate").value = todayStr();

const lowStockOnlyEl = document.getElementById("lowStockOnly");
const searchSaleEl = document.getElementById("searchSale");
lowStockOnlyEl.addEventListener("change", renderStock);
searchSaleEl.addEventListener("input", renderSales);

function renderSummary() {
  let omzet = 0;
  let hppTotal = 0;
  for (const s of state.sales) {
    omzet += s.qty * s.price;
    hppTotal += s.qty * s.hppPerUnit;
  }
  const opexTotal = state.opex.reduce((sum, o) => sum + Number(o.cost || 0), 0);
  const laba = omzet - hppTotal - opexTotal;
  const margin = omzet > 0 ? ((laba / omzet) * 100).toFixed(1) : "0.0";

  document.getElementById("omzet").textContent = formatRp(omzet);
  document.getElementById("txCount").textContent = `${state.sales.length} transaksi`;
  document.getElementById("hppTotal").textContent = formatRp(hppTotal);
  document.getElementById("opexTotal").textContent = `Opex: ${formatRp(opexTotal)}`;
  document.getElementById("laba").textContent = formatRp(laba);
  document.getElementById("marginPct").textContent = `Margin: ${margin}%`;
}

function renderStockSelect() {
  const select = document.getElementById("saleSnack");
  const names = Object.keys(state.stock).filter((n) => state.stock[n].qty > 0);
  select.innerHTML = names.length
    ? names.map((n) => `<option value="${n}">${n} (stok: ${state.stock[n].qty})</option>`).join("")
    : `<option value="">Stok kosong — input batch dulu</option>`;
}

function renderStock() {
  const tbody = document.getElementById("stockBody");
  let names = Object.keys(state.stock);
  if (lowStockOnlyEl.checked) names = names.filter((n) => state.stock[n].qty <= 5);

  tbody.innerHTML = names.length
    ? names.map((n) => {
        const item = state.stock[n];
        const badge = item.qty === 0
          ? `<span class="badge badge-out">Habis</span>`
          : item.qty <= 5
            ? `<span class="badge badge-low">Menipis</span>`
            : `<span class="badge badge-ok">Aman</span>`;
        return `<tr>
          <td>${n}</td>
          <td>${item.qty}</td>
          <td>${formatRp(item.hppPerUnit)}</td>
          <td>${formatRp(item.qty * item.hppPerUnit)}</td>
          <td>${badge}</td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="5">Belum ada data stok sesuai filter.</td></tr>`;
}

function renderSales() {
  const tbody = document.getElementById("salesBody");
  const q = (searchSaleEl.value || "").toLowerCase().trim();
  const rows = state.sales
    .map((s, idx) => ({ ...s, idx }))
    .filter((s) => !q || s.name.toLowerCase().includes(q) || (s.method || "").toLowerCase().includes(q))
    .reverse();

  tbody.innerHTML = rows.length
    ? rows.map((s) => {
        const profit = (s.price - s.hppPerUnit) * s.qty;
        return `<tr>
          <td>${(s.date || "").slice(0, 10)}</td>
          <td>${s.name}</td>
          <td>${s.qty}</td>
          <td>${formatRp(s.price)}</td>
          <td>${s.method || "Tunai"}</td>
          <td>${formatRp(profit)}</td>
          <td><button class="btn-danger btn-sm" onclick="deleteSale(${s.idx})">Hapus</button></td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="7">Belum ada penjualan tercatat.</td></tr>`;
}

function renderLogs() {
  const tbody = document.getElementById("logsBody");
  const combined = [
    ...state.batches.map((b) => ({
      date: b.date,
      type: "Batch Repacking",
      desc: `${b.name} (+${b.qty} pouch)`,
      cost: b.cost
    })),
    ...state.opex.map((o) => ({
      date: o.date,
      type: "Operasional",
      desc: o.note,
      cost: o.cost
    }))
  ].sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  tbody.innerHTML = combined.length
    ? combined.map((item) => `<tr>
        <td>${(item.date || "").slice(0, 10)}</td>
        <td>${item.type}</td>
        <td>${item.desc}</td>
        <td>${formatRp(item.cost)}</td>
      </tr>`).join("")
    : `<tr><td colspan="4">Belum ada catatan batch atau operasional.</td></tr>`;
}

window.deleteSale = async (idx) => {
  const sale = state.sales[idx];
  if (!sale) return;
  if (!confirm(`Hapus penjualan ${sale.name} (${sale.qty} pouch) dan kembalikan stok ke Sheets?`)) return;

  const previousState = JSON.parse(JSON.stringify(state));

  if (state.stock[sale.name]) {
    state.stock[sale.name].qty += sale.qty;
  } else {
    state.stock[sale.name] = { qty: sale.qty, hppPerUnit: sale.hppPerUnit };
  }
  state.sales.splice(idx, 1);
  saveState(state);
  renderAll();

  const ok = await sendToSheet({
    action: "deleteSale",
    date: sale.date,
    name: sale.name,
    qty: sale.qty,
    price: sale.price,
    method: sale.method || "Tunai",
    hppPerUnit: sale.hppPerUnit
  });

  if (ok) {
    showToast("Penjualan dihapus & stok dikembalikan di Sheets.");
    await syncFromSheet();
  } else {
    state = previousState;
    saveState(state);
    renderAll();
    showToast("Gagal menghapus di Sheets (khusus Pemilik) — data dikembalikan.");
  }
};


document.getElementById("repackingForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("snackName").value.trim();
  const cost = Number(batchCostEl.value);
  const qty = Number(batchQtyEl.value);
  const date = todayStr();
  if (!name || qty <= 0) return;

  const current = state.stock[name] || { qty: 0, hppPerUnit: 0 };
  const totalQty = current.qty + qty;
  const weightedHpp = Math.round((current.qty * current.hppPerUnit + cost) / totalQty);

  state.stock[name] = { qty: totalQty, hppPerUnit: weightedHpp };
  state.batches.push({ name, cost, qty, date });
  saveState(state);
  renderAll();
  e.target.reset();
  updatePreviewHpp();

  const ok = await sendToSheet({ action: "addBatch", name, cost, qty, date });
  showToast(ok ? `Batch ${name} tersimpan ke Sheets.` : `Batch ${name} tersimpan lokal.`);
});

document.getElementById("saleForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("saleSnack").value;
  const qty = Number(document.getElementById("saleQty").value);
  const price = Number(document.getElementById("salePrice").value);
  const method = document.getElementById("saleMethod").value;
  const date = todayStr();
  const item = state.stock[name];

  if (!item || qty <= 0 || qty > item.qty) {
    showToast("Stok tidak mencukupi.");
    return;
  }

  const hppPerUnit = item.hppPerUnit;
  item.qty -= qty;
  state.sales.push({ name, qty, price, method, hppPerUnit, date });
  saveState(state);
  renderAll();
  e.target.reset();

  const ok = await sendToSheet({ action: "addSale", name, qty, price, method, hppPerUnit, date });
  showToast(ok ? `Penjualan ${name} tersimpan ke Sheets.` : `Penjualan ${name} tersimpan lokal.`);
});

document.getElementById("opexForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const note = document.getElementById("opexNote").value.trim();
  const cost = Number(document.getElementById("opexCost").value);
  const date = document.getElementById("opexDate").value || todayStr();

  state.opex.push({ note, cost, date });
  saveState(state);
  renderAll();
  e.target.reset();
  document.getElementById("opexDate").value = todayStr();

  const ok = await sendToSheet({ action: "addOpex", note, cost, date });
  showToast(ok ? "Biaya operasional tersimpan ke Sheets." : "Biaya operasional tersimpan lokal.");
});

// Ekspor & Backup
document.getElementById("exportSalesCsv").addEventListener("click", () => {
  const header = ["Tanggal", "Snack", "Qty", "Harga", "Metode", "HPP_Per_Unit", "Omzet", "Laba"];
  const lines = [
    header.join(","),
    ...state.sales.map((s) => {
      const omzet = s.qty * s.price;
      const laba = (s.price - s.hppPerUnit) * s.qty;
      return [s.date, `"${s.name}"`, s.qty, s.price, s.method, s.hppPerUnit, omzet, laba].join(",");
    })
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `dapur-tentrem-penjualan-${todayStr()}.csv`;
  a.click();
});

document.getElementById("exportJson").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `dapur-tentrem-backup-${todayStr()}.json`;
  a.click();
});

document.getElementById("importJson").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    state = { ...defaultState(), ...data };
    saveState(state);
    renderAll();
    showToast("Backup JSON berhasil diimpor.");
  } catch {
    showToast("File JSON tidak valid.");
  }
  e.target.value = "";
});

document.getElementById("resetData").addEventListener("click", () => {
  if (!confirm("Hapus cache data lokal di browser ini? Data di Google Sheets tetap aman.")) return;
  state = defaultState();
  saveState(state);
  renderAll();
  showToast("Cache lokal dibersihkan. Memuat ulang dari Sheets...");
  syncFromSheet();
});

function renderAll() {
  renderSummary();
  renderStockSelect();
  renderStock();
  renderSales();
  renderLogs();
  renderSessionHeader();
}

renderAll();
syncFromSheet();
applyRolePermissions();
