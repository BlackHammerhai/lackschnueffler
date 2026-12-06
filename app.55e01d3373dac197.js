const el = (id) => document.getElementById(id);
const money = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const euros = (cents) => money.format(cents / 100);
const cart = new Map();
let catalog;
let statusTimer;

const decode = (value) => Uint8Array.fromBase64
  ? Uint8Array.fromBase64(value, { alphabet: "base64url" })
  : Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
const hex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

async function decrypt(keyBytes, box) {
  const key = await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["decrypt"]);
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(box.iv) }, key, decode(box.data));
}

async function unlockShop(event) {
  event.preventDefault();
  const field = el("invite");
  const button = event.currentTarget.querySelector("button");
  if (button.disabled) return;
  const status = el("unlock-message");
  const value = field.value.trim();
  status.textContent = "";
  field.removeAttribute("aria-invalid");
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) {
    field.setAttribute("aria-invalid", "true");
    status.textContent = "Bitte gib einen gültigen Einladungscode ein.";
    field.focus();
    return;
  }
  if (!globalThis.crypto?.subtle) {
    status.textContent = "Bitte öffne den Shop über HTTPS in einem aktuellen Browser.";
    return;
  }

  button.disabled = true;
  try {
    const code = decode(value);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", code));
    const response = await fetch("./katalog.json", { cache: "no-store", credentials: "omit", redirect: "error" });
    if (!response.ok) throw new Error("Katalogdatei fehlt");
    const payload = await response.json();
    if (payload.version !== 1) throw new Error("Katalogversion unbekannt");
    const invite = payload.invites[hex(digest)];
    if (!invite) {
      field.setAttribute("aria-invalid", "true");
      status.textContent = "Dieser Einladungscode ist ungültig.";
      field.focus();
      return;
    }
    const key = await decrypt(code, invite);
    const contents = await decrypt(key, payload.catalog);
    showShop(JSON.parse(new TextDecoder().decode(contents)));
    field.value = "";
  } catch {
    status.textContent = "Der Shop konnte nicht geöffnet werden. Bitte versuche es erneut.";
  } finally {
    button.disabled = false;
  }
}

function showShop(contents) {
  catalog = contents;
  el("hero-image").src = contents.hero;
  const filters = ["Alle", ...new Set(contents.products.map((product) => product.category))];
  for (const name of filters) {
    const filter = document.createElement("button");
    filter.className = "filter";
    filter.textContent = name;
    filter.addEventListener("click", () => renderProducts(name));
    el("filters").append(filter);
  }
  renderProducts("Alle");
  el("gate").hidden = true;
  el("navigation").hidden = false;
  el("shop").hidden = false;
  el("shop-title").focus();
}

function renderProducts(category) {
  for (const button of el("filters").children) {
    button.setAttribute("aria-pressed", String(button.textContent === category));
  }
  const products = catalog.products.filter((product) => category === "Alle" || product.category === category);
  const items = products.map((product) => {
    const card = el("product-template").content.cloneNode(true);
    if (product.image?.startsWith("data:image/webp;base64,")) {
      card.querySelector("img").src = product.image;
      card.querySelector(".product-media").hidden = false;
    }
    if (product.sourceUrl && product.sourceName) {
      const url = new URL(product.sourceUrl);
      if (url.protocol === "https:") {
        const source = card.querySelector(".photo-source");
        source.href = url.href;
        source.textContent = (product.image ? "Foto: " : "Produktfotos: ") + product.sourceName;
        source.hidden = false;
      }
    }
    card.querySelector("h3").textContent = product.name;
    card.querySelector("p").textContent = product.description;
    const price = card.querySelector(".price");
    const button = card.querySelector("button");
    if (product.options) {
      price.textContent = "ab " + euros(product.options[0].cents);
      button.textContent = "Leinwand gestalten";
      button.addEventListener("click", () => openCanvas(product));
    } else {
      price.textContent = euros(product.cents);
      button.textContent = "In den Warenkorb";
      button.setAttribute("aria-label", product.name + " in den Warenkorb");
      button.addEventListener("click", () => addItem(product));
    }
    return card;
  });
  el("products").replaceChildren(...items);
}

function addItem(product) {
  const existing = cart.get(product.id);
  if (existing) existing.quantity += 1;
  else cart.set(product.id, { ...product, quantity: 1 });
  el("cart-result").textContent = "";
  updateCount();
  const status = el("shop-status");
  status.textContent = product.name + " im Warenkorb. Artikel gesamt " + el("cart-count").textContent + ".";
  status.classList.add("visible");
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => status.classList.remove("visible"), 3200);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el("cart-count").animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.35)" }, { transform: "scale(1)" }],
      { duration: 360, easing: "ease-out" },
    );
  }
}

function openCanvas(product) {
  const form = el("canvas-form");
  const size = el("canvas-size");
  size.replaceChildren(...product.options.map((option, index) => new Option(
    option.name + " · " + euros(option.cents), String(index),
  )));
  form.reset();
  form.onsubmit = (event) => {
    event.preventDefault();
    const option = product.options[Number(size.value)];
    const detail = [option.name, el("canvas-motif").value, el("canvas-color").value].join(" · ");
    addItem({ id: product.id + "/" + detail, name: product.name, detail, cents: option.cents });
    el("custom").close();
  };
  el("custom").showModal();
}

function updateCount() {
  const count = Array.from(cart.values()).reduce((sum, item) => sum + item.quantity, 0);
  el("cart-count").textContent = count;
}

function quantityButton(symbol, label, action) {
  const button = document.createElement("button");
  button.className = "qty";
  button.textContent = symbol;
  button.setAttribute("aria-label", label);
  button.addEventListener("click", action);
  return button;
}

function renderCart() {
  el("cart-summary").hidden = cart.size === 0;
  let total = 0;
  const rows = [];
  for (const item of cart.values()) {
    total += item.cents * item.quantity;
    const row = document.createElement("div");
    row.className = "cart-row";
    const text = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = item.name;
    const detail = document.createElement("small");
    detail.textContent = [item.detail, euros(item.cents) + " pro Stück"].filter(Boolean).join(" · ");
    text.append(title, detail);

    const controls = document.createElement("div");
    controls.className = "cart-controls";
    const quantity = document.createElement("span");
    quantity.textContent = item.quantity;
    quantity.setAttribute("aria-live", "polite");
    const minus = quantityButton("−", "Ein Stück weniger: " + item.name, () => {
      item.quantity -= 1;
      if (item.quantity === 0) {
        cart.delete(item.id);
        row.remove();
        el("cart").querySelector(".close").focus();
      } else {
        quantity.textContent = item.quantity;
      }
      total -= item.cents;
      updateCartSummary(total);
    });
    const plus = quantityButton("+", "Ein Stück mehr: " + item.name, () => {
      item.quantity += 1;
      quantity.textContent = item.quantity;
      total += item.cents;
      updateCartSummary(total);
    });
    controls.append(minus, quantity, plus);
    row.append(text, controls);
    rows.push(row);
  }
  el("cart-items").replaceChildren(...rows);
  updateCartSummary(total);
}

function updateCartSummary(total) {
  updateCount();
  el("cart-total").textContent = euros(total);
  el("cart-summary").hidden = cart.size === 0;
  if (cart.size === 0 && !el("cart-result").textContent) {
    el("cart-items").textContent = "Dein Warenkorb ist leer.";
  }
}

function lockShop() {
  el("invite").value = "";
  catalog = undefined;
  clearTimeout(statusTimer);
  el("shop-status").classList.remove("visible");
  cart.clear();
  updateCount();
  for (const id of ["cart", "custom"]) el(id).close();
  for (const id of ["filters", "products", "cart-items", "canvas-size"]) el(id).replaceChildren();
  for (const id of ["shop-status", "cart-result", "cart-total"]) el(id).textContent = "";
  el("cart-summary").hidden = true;
  el("canvas-form").onsubmit = null;
  el("hero-image").removeAttribute("src");
  el("shop").hidden = true;
  el("navigation").hidden = true;
  el("gate").hidden = false;
  history.replaceState(null, "", location.pathname + location.search);
  el("invite").focus();
}

if (window.top === window.self) {
  el("unlock-form").addEventListener("submit", unlockShop);
  el("unlock-fields").disabled = false;
  el("nav-catalog").addEventListener("click", () => renderProducts("Alle"));
  el("nav-canvas").addEventListener("click", () => renderProducts("Leinwände"));
  el("open-cart").addEventListener("click", () => {
    clearTimeout(statusTimer);
    el("shop-status").classList.remove("visible");
    renderCart();
    el("cart").showModal();
  });
  el("checkout").addEventListener("click", () => {
    cart.clear();
    el("cart-result").textContent = "Testbestellung abgeschlossen. Es wurde keine Bestellung übermittelt.";
    renderCart();
    el("cart").querySelector(".close").focus();
  });
  el("open-info").addEventListener("click", () => el("info").showModal());
  el("lock").addEventListener("click", lockShop);
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    el("invite").value = "";
    if (catalog) lockShop();
  });
} else {
  el("gate").hidden = true;
  el("frame-notice").hidden = false;
}
