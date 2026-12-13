/* AK MOTORDEALZ - STOCK ADMIN */

const $ = (id) => document.getElementById(id);
const state = { categories: [], products: [], photos: [], newUploads: new Set(), uploading: 0 };
const MAX_PHOTOS = 8;

// ---------- helpers ----------
async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(path, {
    method,
    headers: method !== "GET" ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/api/auth") showLogin();
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Cloudinary on-the-fly thumbnails
function thumb(url, w = 200) {
  return url.includes("/upload/") ? url.replace("/upload/", `/upload/c_fill,w_${w},h_${w},q_auto,f_auto/`) : url;
}

const rupee = (n) => "₹" + Number(n).toLocaleString("en-IN");

let toastTimer;
function toast(msg, isError = false) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.toggle("error", isError);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3000);
}

function setBusy(btn, busy, label) {
  btn.disabled = busy;
  if (label) btn.textContent = label;
}

// ---------- auth ----------
function showLogin() {
  $("appView").hidden = true;
  $("loginView").hidden = false;
  $("password").focus();
}

async function showApp() {
  $("loginView").hidden = true;
  $("appView").hidden = false;
  await loadAll();
}

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("loginBtn");
  $("loginError").textContent = "";
  setBusy(btn, true, "Signing in…");
  try {
    await api("/api/auth", { method: "POST", body: { action: "login", password: $("password").value } });
    $("password").value = "";
    await showApp();
  } catch (err) {
    $("loginError").textContent = err.message;
  } finally {
    setBusy(btn, false, "Sign in");
  }
});

$("logoutBtn").addEventListener("click", async () => {
  await api("/api/auth", { method: "POST", body: { action: "logout" } }).catch(() => {});
  showLogin();
});

// ---------- tabs ----------
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t === tab));
    $("productsTab").hidden = tab.dataset.tab !== "products";
    $("categoriesTab").hidden = tab.dataset.tab !== "categories";
  });
});

// ---------- data ----------
async function loadAll() {
  try {
    const bust = "?_=" + Date.now();
    const [cats, prods] = await Promise.all([api("/api/categories" + bust), api("/api/products" + bust)]);
    state.categories = cats;
    state.products = prods;
    renderCategories();
    renderCategoryOptions();
    renderProducts();
  } catch (err) {
    toast(err.message, true);
  }
}

// ---------- categories ----------
function renderCategoryOptions() {
  const opts = state.categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("");
  const current = $("productCatFilter").value;
  $("productCatFilter").innerHTML = `<option value="">All categories</option>${opts}`;
  $("productCatFilter").value = current;
  $("pCategory").innerHTML = state.categories.length
    ? `<option value="">Choose category</option>${opts}`
    : `<option value="">Create a category first</option>`;
}

function renderCategories() {
  const list = $("catList");
  if (!state.categories.length) {
    list.innerHTML = `<div class="empty-state">No categories yet. Add your first one above (e.g. Engines, Body Parts, Electronics).</div>`;
    return;
  }
  list.innerHTML = state.categories.map((c) => `
    <div class="c-row">
      <div>
        <h3>${esc(c.name)}</h3>
        <p class="muted">${c.productCount} product(s) · order ${c.order}${c.description ? " · " + esc(c.description) : ""}</p>
      </div>
      <div class="p-actions">
        <button class="btn btn-ghost btn-sm" data-edit-cat="${c.id}">Edit</button>
        <button class="btn btn-danger btn-sm" data-del-cat="${c.id}">Delete</button>
      </div>
    </div>`).join("");
}

function resetCatForm() {
  $("catForm").reset();
  $("catId").value = "";
  $("catOrder").value = 0;
  $("catSubmit").textContent = "Add category";
  $("catCancel").hidden = true;
}

$("catCancel").addEventListener("click", resetCatForm);

$("catForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = $("catId").value;
  const body = { name: $("catName").value, description: $("catDesc").value, order: $("catOrder").value };
  const btn = $("catSubmit");
  setBusy(btn, true);
  try {
    if (id) await api(`/api/categories?id=${id}`, { method: "PUT", body });
    else await api("/api/categories", { method: "POST", body });
    toast(id ? "Category updated" : "Category added");
    resetCatForm();
    await loadAll();
  } catch (err) {
    toast(err.message, true);
  } finally {
    setBusy(btn, false, $("catId").value ? "Update category" : "Add category");
  }
});

$("catList").addEventListener("click", async (e) => {
  const editId = e.target.dataset.editCat;
  const delId = e.target.dataset.delCat;

  if (editId) {
    const c = state.categories.find((x) => x.id === editId);
    $("catId").value = c.id;
    $("catName").value = c.name;
    $("catDesc").value = c.description;
    $("catOrder").value = c.order;
    $("catSubmit").textContent = "Update category";
    $("catCancel").hidden = false;
    $("catName").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (delId) {
    const c = state.categories.find((x) => x.id === delId);
    if (!confirm(`Delete category "${c.name}"?`)) return;
    try {
      await api(`/api/categories?id=${delId}`, { method: "DELETE" });
      toast("Category deleted");
      await loadAll();
    } catch (err) {
      toast(err.message, true);
    }
  }
});

// ---------- products ----------
function renderProducts() {
  const q = $("productSearch").value.trim().toLowerCase();
  const cat = $("productCatFilter").value;
  const status = $("productStatusFilter").value;

  const items = state.products.filter((p) =>
    (!cat || p.categoryId === cat) &&
    (!status || p.status === status) &&
    (!q || p.name.toLowerCase().includes(q) || p.carModel.toLowerCase().includes(q))
  );

  const inStock = state.products.filter((p) => p.status === "available").length;
  $("productSummary").textContent = `${state.products.length} total · ${inStock} in stock`;

  const list = $("productList");
  if (!state.products.length) {
    list.innerHTML = `<div class="empty-state">No products yet. ${state.categories.length ? "Tap “+ Add product” to add your first one." : "Start by creating a category in the Categories tab."}</div>`;
    return;
  }
  if (!items.length) {
    list.innerHTML = `<div class="empty-state">No products match these filters.</div>`;
    return;
  }

  list.innerHTML = items.map((p) => `
    <div class="p-row">
      ${p.images[0] ? `<img class="p-thumb" src="${esc(thumb(p.images[0].url, 160))}" alt="" loading="lazy">` : `<div class="p-thumb empty">No photo</div>`}
      <div class="p-info">
        <h3>${esc(p.name)}</h3>
        <div class="p-meta">
          <span>${esc(p.category?.name || "No category")}</span>
          <span>${p.price != null ? rupee(p.price) : "Ask for price"}</span>
          <span>Qty ${p.quantity}</span>
          ${p.carModel ? `<span>${esc(p.carModel)}</span>` : ""}
        </div>
      </div>
      <div class="p-actions">
        <button class="status-toggle ${p.status}" data-toggle="${p.id}" title="Tap to change">${p.status === "available" ? "● In stock" : "● Sold out"}</button>
        <button class="btn btn-ghost btn-sm" data-edit="${p.id}">Edit</button>
        <button class="btn btn-danger btn-sm" data-del="${p.id}">Delete</button>
      </div>
    </div>`).join("");
}

["productSearch", "productCatFilter", "productStatusFilter"].forEach((id) => $(id).addEventListener("input", renderProducts));

$("productList").addEventListener("click", async (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const { toggle, edit, del } = btn.dataset;

  if (toggle) {
    const p = state.products.find((x) => x.id === toggle);
    const status = p.status === "available" ? "sold" : "available";
    btn.disabled = true;
    try {
      await api(`/api/products?id=${p.id}`, { method: "PATCH", body: { status } });
      p.status = status;
      renderProducts();
      toast(status === "available" ? "Marked in stock" : "Marked sold out");
    } catch (err) {
      toast(err.message, true);
      btn.disabled = false;
    }
  }

  if (edit) openProductForm(state.products.find((x) => x.id === edit));

  if (del) {
    const p = state.products.find((x) => x.id === del);
    if (!confirm(`Delete "${p.name}" and its photos? This can't be undone.`)) return;
    try {
      await api(`/api/products?id=${p.id}`, { method: "DELETE" });
      toast("Product deleted");
      await loadAll();
    } catch (err) {
      toast(err.message, true);
    }
  }
});

// ---------- product form ----------
$("addProductBtn").addEventListener("click", () => {
  if (!state.categories.length) {
    toast("Create a category first", true);
    document.querySelector('[data-tab="categories"]').click();
    return;
  }
  openProductForm(null);
});

function openProductForm(p) {
  $("productForm").reset();
  $("productError").textContent = "";
  $("productFormTitle").textContent = p ? "Edit product" : "Add product";
  $("pId").value = p?.id || "";
  $("pName").value = p?.name || "";
  $("pCategory").value = p?.categoryId || "";
  $("pStatus").value = p?.status || "available";
  $("pPrice").value = p?.price ?? "";
  $("pQty").value = p?.quantity ?? 1;
  $("pCondition").value = p?.condition || "";
  $("pCarModel").value = p?.carModel || "";
  $("pDesc").value = p?.description || "";
  state.photos = (p?.images || []).map((i) => ({ ...i }));
  state.newUploads = new Set();
  renderPhotos();
  $("productDrawer").hidden = false;
  document.body.style.overflow = "hidden";
}

function closeProductForm({ discard = true } = {}) {
  if (state.uploading && !confirm("Photos are still uploading. Close anyway?")) return;
  // remove photos that were uploaded in this session but never saved
  if (discard) state.newUploads.forEach((publicId) => discardUpload(publicId));
  state.newUploads = new Set();
  $("productDrawer").hidden = true;
  document.body.style.overflow = "";
}

function discardUpload(publicId) {
  api("/api/upload", { method: "POST", body: { action: "discard", publicId } }).catch(() => {});
}

document.querySelectorAll("[data-close]").forEach((el) => el.addEventListener("click", () => closeProductForm()));
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("productDrawer").hidden) closeProductForm();
});

function renderPhotos() {
  $("photoGrid").innerHTML = state.photos.map((ph, i) => `
    <div class="photo ${ph.uploading ? "uploading" : ""}">
      <img src="${esc(ph.preview || thumb(ph.url, 240))}" alt="">
      ${i === 0 && !ph.uploading ? `<span class="cover-tag">COVER</span>` : ""}
      ${ph.uploading ? "" : `<div class="ph-actions">
        ${i > 0 ? `<button type="button" data-cover="${i}">Cover</button>` : ""}
        <button type="button" data-remove="${i}">Remove</button>
      </div>`}
    </div>`).join("");
  $("photoAdd").hidden = state.photos.length >= MAX_PHOTOS;
}

$("photoGrid").addEventListener("click", (e) => {
  const { cover, remove } = e.target.dataset;
  if (cover !== undefined) {
    const [ph] = state.photos.splice(Number(cover), 1);
    state.photos.unshift(ph);
  }
  if (remove !== undefined) {
    const [ph] = state.photos.splice(Number(remove), 1);
    if (state.newUploads.has(ph.publicId)) {
      state.newUploads.delete(ph.publicId);
      discardUpload(ph.publicId);
    }
  }
  renderPhotos();
});

// Shrink phone photos before upload (faster on mobile data, saves Cloudinary quota)
async function compress(file, maxSide = 1600, quality = 0.82) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d").drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", quality));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file; // e.g. HEIC on some browsers - Cloudinary handles it
  }
}

async function uploadOne(file) {
  const sig = await api("/api/upload", { method: "POST", body: { action: "sign" } });
  const form = new FormData();
  form.append("file", await compress(file));
  form.append("api_key", sig.apiKey);
  form.append("timestamp", sig.timestamp);
  form.append("folder", sig.folder);
  form.append("signature", sig.signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, { method: "POST", body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message || "Photo upload failed");
  return { url: data.secure_url, publicId: data.public_id };
}

$("photoInput").addEventListener("change", async (e) => {
  const files = [...e.target.files].slice(0, MAX_PHOTOS - state.photos.length);
  e.target.value = "";
  if (!files.length) return;

  await Promise.all(files.map(async (file) => {
    const ph = { uploading: true, preview: URL.createObjectURL(file) };
    state.photos.push(ph);
    state.uploading++;
    renderPhotos();
    try {
      const { url, publicId } = await uploadOne(file);
      Object.assign(ph, { url, publicId, uploading: false });
      state.newUploads.add(publicId);
    } catch (err) {
      state.photos.splice(state.photos.indexOf(ph), 1);
      toast(err.message, true);
    } finally {
      URL.revokeObjectURL(ph.preview);
      delete ph.preview;
      state.uploading--;
      renderPhotos();
    }
  }));
});

$("productForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("productError").textContent = "";
  if (state.uploading) return ($("productError").textContent = "Wait for photos to finish uploading.");
  if (!$("pName").value.trim()) return ($("productError").textContent = "Product name is required.");
  if (!$("pCategory").value) return ($("productError").textContent = "Pick a category.");

  const id = $("pId").value;
  const body = {
    name: $("pName").value,
    categoryId: $("pCategory").value,
    status: $("pStatus").value,
    price: $("pPrice").value,
    quantity: $("pQty").value === "" ? 1 : Number($("pQty").value),
    condition: $("pCondition").value,
    carModel: $("pCarModel").value,
    description: $("pDesc").value,
    images: state.photos.map(({ url, publicId }) => ({ url, publicId })),
  };

  const btn = $("productSubmit");
  setBusy(btn, true, "Saving…");
  try {
    if (id) await api(`/api/products?id=${id}`, { method: "PUT", body });
    else await api("/api/products", { method: "POST", body });
    closeProductForm({ discard: false });
    toast(id ? "Product updated" : "Product added");
    await loadAll();
  } catch (err) {
    $("productError").textContent = err.message;
  } finally {
    setBusy(btn, false, "Save product");
  }
});

// ---------- start ----------
api("/api/auth")
  .then((r) => (r.authenticated ? showApp() : showLogin()))
  .catch(() => showLogin());
