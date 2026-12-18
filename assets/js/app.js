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
    const parsed = JSON.parse(raw);
    return { ...defaultState(), ...parsed };
  } catch {
    return defaultState();
  }
};

const saveState = (state) => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
const formatRp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");
const todayStr = () => new Date().toISOString().slice(0, 10);

let state = loadState();

const toastEl = document.getElementById("toast");
let toastTimer;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2400);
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

window.deleteSale = (idx) => {
  const sale = state.sales[idx];
  if (!sale) return;
  if (!confirm(`Hapus penjualan ${sale.name} (${sale.qty} pouch) dan kembalikan stok?`)) return;

  if (state.stock[sale.name]) {
    state.stock[sale.name].qty += sale.qty;
  } else {
    state.stock[sale.name] = { qty: sale.qty, hppPerUnit: sale.hppPerUnit };
  }
  state.sales.splice(idx, 1);
  saveState(state);
  renderAll();
  showToast("Penjualan dihapus & stok dikembalikan.");
};

document.getElementById("repackingForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("snackName").value.trim();
  const cost = Number(batchCostEl.value);
  const qty = Number(batchQtyEl.value);
  if (!name || qty <= 0) return;

  const current = state.stock[name] || { qty: 0, hppPerUnit: 0 };
  const totalQty = current.qty + qty;
  const weightedHpp = Math.round((current.qty * current.hppPerUnit + cost) / totalQty);

  state.stock[name] = { qty: totalQty, hppPerUnit: weightedHpp };
  state.batches.push({ name, cost, qty, date: todayStr() });
  saveState(state);
  e.target.reset();
  updatePreviewHpp();
  renderAll();
  showToast(`Batch ${name} tersimpan.`);
});

document.getElementById("saleForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("saleSnack").value;
  const qty = Number(document.getElementById("saleQty").value);
  const price = Number(document.getElementById("salePrice").value);
  const method = document.getElementById("saleMethod").value;
  const item = state.stock[name];

  if (!item || qty <= 0 || qty > item.qty) {
    showToast("Stok tidak mencukupi.");
    return;
  }

  item.qty -= qty;
  state.sales.push({
    name,
    qty,
    price,
    method,
    hppPerUnit: item.hppPerUnit,
    date: todayStr()
  });
  saveState(state);
  e.target.reset();
  renderAll();
  showToast(`Penjualan ${name} tercatat.`);
});

document.getElementById("opexForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const note = document.getElementById("opexNote").value.trim();
  const cost = Number(document.getElementById("opexCost").value);
  const date = document.getElementById("opexDate").value || todayStr();
  state.opex.push({ note, cost, date });
  saveState(state);
  e.target.reset();
  document.getElementById("opexDate").value = todayStr();
  renderAll();
  showToast("Biaya operasional tersimpan.");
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
  if (!confirm("Hapus seluruh stok, penjualan, batch, dan operasional di browser ini?")) return;
  state = defaultState();
  saveState(state);
  renderAll();
  showToast("Semua data telah direset.");
});

function renderAll() {
  renderSummary();
  renderStockSelect();
  renderStock();
  renderSales();
  renderLogs();
}

renderAll();
