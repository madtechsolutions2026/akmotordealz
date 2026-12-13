/* ==================================
   AVAILABLE STOCK - loads products from /api (managed at /admin)
   ================================== */
(function () {
  const section = document.getElementById("stock");
  const grid = document.getElementById("stockGrid");
  const filterBar = document.getElementById("stockFilter");
  const modal = document.getElementById("stockModal");
  if (!section || !grid) return;

  const WA_NUMBER = "919908060986";
  let products = [];
  let activeCat = "all";

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rupee = (n) => "₹" + Number(n).toLocaleString("en-IN");

  // Cloudinary resizes on the fly, so phones don't download full-size photos
  function img(url, w, crop = "c_fill,ar_4:3") {
    return url && url.includes("/upload/") ? url.replace("/upload/", `/upload/${crop},w_${w},q_auto,f_auto/`) : url;
  }

  function priceHtml(p) {
    return p.price != null
      ? `<div class="stock-price">${rupee(p.price)}</div>`
      : `<div class="stock-price ask">ASK FOR PRICE</div>`;
  }

  function renderFilters() {
    const cats = new Map();
    products.forEach((p) => p.category && cats.set(p.category.slug, p.category.name));
    if (cats.size < 2) { filterBar.hidden = true; return; }

    filterBar.hidden = false;
    filterBar.innerHTML =
      `<button type="button" class="stock-chip active" data-cat="all">All</button>` +
      [...cats].map(([slug, name]) => `<button type="button" class="stock-chip" data-cat="${esc(slug)}">${esc(name)}</button>`).join("");
  }

  function renderGrid() {
    const list = products.filter((p) => activeCat === "all" || p.category?.slug === activeCat);
    if (!list.length) {
      grid.innerHTML = `<p class="stock-state">New stock is being added. Call or WhatsApp us for what you need.</p>`;
      return;
    }
    grid.innerHTML = list.map((p, i) => `
      <article class="stock-card ${p.status === "sold" ? "is-sold" : ""}" tabindex="0" role="button"
               data-id="${p.id}" style="animation-delay:${Math.min(i * 50, 400)}ms" aria-label="${esc(p.name)} - view details">
        <div class="stock-img">
          ${p.images[0]
            ? `<img src="${esc(img(p.images[0].url, 480))}" alt="${esc(p.name)}" loading="lazy">`
            : `<div class="stock-noimg">NO PHOTO</div>`}
          ${p.category ? `<span class="stock-badge">${esc(p.category.name)}</span>` : ""}
          ${p.status === "sold" ? `<span class="stock-sold">SOLD OUT</span>` : ""}
        </div>
        <div class="stock-body">
          <h3>${esc(p.name)}</h3>
          ${p.carModel ? `<span class="stock-sub">Fits: ${esc(p.carModel)}</span>` : ""}
          ${p.condition ? `<span class="stock-sub">Condition: ${esc(p.condition)}</span>` : ""}
          ${priceHtml(p)}
        </div>
      </article>`).join("");
  }

  // ---------- details modal ----------
  let lastFocus = null;

  function openModal(p) {
    lastFocus = document.activeElement;
    const imgs = p.images || [];
    const specs = [
      ["Category", p.category?.name],
      ["Fits car", p.carModel],
      ["Condition", p.condition],
      ["Quantity", p.status === "sold" ? "Sold out" : p.quantity],
    ].filter(([, v]) => v !== "" && v != null);

    modal.querySelector(".stock-modal-panel").innerHTML = `
      <button type="button" class="stock-modal-close" data-close aria-label="Close">✕</button>
      <div class="stock-gallery">
        <div class="stock-gallery-main">
          ${imgs[0] ? `<img id="stockMainImg" src="${esc(img(imgs[0].url, 1000, "c_limit"))}" alt="${esc(p.name)}">` : `<div class="stock-noimg">NO PHOTO</div>`}
        </div>
        ${imgs.length > 1 ? `<div class="stock-thumbs">${imgs.map((im, i) => `
          <button type="button" class="${i === 0 ? "active" : ""}" data-img="${i}" aria-label="Photo ${i + 1}">
            <img src="${esc(img(im.url, 120, "c_fill,ar_1:1"))}" alt="">
          </button>`).join("")}</div>` : ""}
      </div>
      <div class="stock-detail">
        <span class="section-tag" style="margin:0">${p.status === "sold" ? "SOLD OUT" : "IN STOCK"}</span>
        <h3 id="stockModalTitle">${esc(p.name)}</h3>
        ${priceHtml(p)}
        ${specs.length ? `<dl class="stock-specs">${specs.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
        ${p.description ? `<p class="stock-desc">${esc(p.description)}</p>` : ""}
        <button type="button" class="btn btn-primary btn-shine" data-enquire>
          ${p.status === "sold" ? "ASK FOR SIMILAR PART ↗" : "ENQUIRE ON WHATSAPP ↗"}
        </button>
      </div>`;

    modal.querySelectorAll("[data-img]").forEach((b) => b.addEventListener("click", () => {
      modal.querySelectorAll("[data-img]").forEach((x) => x.classList.toggle("active", x === b));
      document.getElementById("stockMainImg").src = img(imgs[b.dataset.img].url, 1000, "c_limit");
    }));

    modal.querySelector("[data-enquire]").addEventListener("click", () => {
      const msg =
        "HELLO AK MOTORDEALZ!\n\n" +
        "I'm interested in: " + p.name + "\n" +
        (p.carModel ? "Car model: " + p.carModel + "\n" : "") +
        (p.price != null ? "Listed price: " + rupee(p.price) + "\n" : "") +
        "Ref: " + p.id.slice(-6).toUpperCase() + "\n\n" +
        "Please share availability and details.\n\nThank you.";
      if (typeof showToast === "function") showToast("Opening WhatsApp...");
      window.open("https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg), "_blank", "noopener,noreferrer");
    });

    modal.setAttribute("aria-labelledby", "stockModalTitle");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    modal.querySelector(".stock-modal-close").focus();
  }

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }

  modal.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]")) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
  });

  // ---------- events ----------
  filterBar.addEventListener("click", (e) => {
    const btn = e.target.closest(".stock-chip");
    if (!btn) return;
    activeCat = btn.dataset.cat;
    filterBar.querySelectorAll(".stock-chip").forEach((b) => b.classList.toggle("active", b === btn));
    renderGrid();
  });

  function cardFromEvent(e) {
    const card = e.target.closest(".stock-card");
    return card && products.find((p) => p.id === card.dataset.id);
  }

  grid.addEventListener("click", (e) => {
    const p = cardFromEvent(e);
    if (p) openModal(p);
  });
  grid.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const p = cardFromEvent(e);
    if (p) { e.preventDefault(); openModal(p); }
  });

  // ---------- load ----------
  fetch("/api/products")
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((data) => {
      products = Array.isArray(data) ? data : [];
      renderFilters();
      renderGrid();
    })
    .catch(() => {
      // backend not reachable (e.g. opened as a plain file) - hide the section quietly
      section.hidden = true;
      document.querySelectorAll('a[href="#stock"]').forEach((a) => a.closest("li")?.remove());
    });
})();
