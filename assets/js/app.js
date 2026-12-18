const STORAGE_KEY = "dapur_tentrem_v1";

const loadState = () => {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw ? JSON.parse(raw) : { stock: {}, sales: [] };
};

const saveState = (state) => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
const formatRp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");

let state = loadState();

const repackingForm = document.getElementById("repackingForm");
const saleForm = document.getElementById("saleForm");
const saleSnack = document.getElementById("saleSnack");
const stockBody = document.getElementById("stockBody");

function render() {
  const names = Object.keys(state.stock);
  saleSnack.innerHTML = names.length
    ? names.map((n) => `<option value="${n}">${n}</option>`).join("")
    : `<option value="">Belum ada stok</option>`;

  stockBody.innerHTML = names.length
    ? names.map((n) => {
        const item = state.stock[n];
        return `<tr><td>${n}</td><td>${item.qty}</td><td>${formatRp(item.hppPerUnit)}</td></tr>`;
      }).join("")
    : `<tr><td colspan="3">Belum ada batch repacking.</td></tr>`;

  let omzet = 0;
  let hppTotal = 0;
  for (const s of state.sales) {
    omzet += s.qty * s.price;
    hppTotal += s.qty * s.hppPerUnit;
  }

  document.getElementById("omzet").textContent = formatRp(omzet);
  document.getElementById("hppTotal").textContent = formatRp(hppTotal);
  document.getElementById("laba").textContent = formatRp(omzet - hppTotal);
}

repackingForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("snackName").value.trim();
  const cost = Number(document.getElementById("batchCost").value);
  const qty = Number(document.getElementById("batchQty").value);
  if (!name || qty <= 0) return;

  const hppPerUnit = Math.round(cost / qty);
  const current = state.stock[name] || { qty: 0, hppPerUnit };
  const totalQty = current.qty + qty;
  const weightedHpp = Math.round(
    (current.qty * current.hppPerUnit + cost) / totalQty
  );

  state.stock[name] = { qty: totalQty, hppPerUnit: weightedHpp };
  saveState(state);
  repackingForm.reset();
  render();
});

saleForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = saleSnack.value;
  const qty = Number(document.getElementById("saleQty").value);
  const price = Number(document.getElementById("salePrice").value);
  const item = state.stock[name];
  if (!item || qty <= 0 || qty > item.qty) {
    alert("Stok tidak mencukupi.");
    return;
  }

  item.qty -= qty;
  state.sales.push({ name, qty, price, hppPerUnit: item.hppPerUnit, date: new Date().toISOString() });
  saveState(state);
  saleForm.reset();
  render();
});

render();
