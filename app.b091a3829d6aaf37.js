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

const maxQuantity = 99;
const views = ["storefront", "detail-view", "cart-view", "review-view", "success-view"];
let activeCategory = "Alle";
let activeProduct;
let detailQuantity = 1;
let completedOrder;

function showShop(contents) {
  catalog = contents;
  el("hero-image").src = contents.hero;
  const filters = ["Alle", ...new Set(contents.products.map((product) => product.category))];
  for (const name of filters) {
    const filter = document.createElement("button");
    filter.className = "filter";
    filter.type = "button";
    filter.textContent = name;
    filter.addEventListener("click", () => renderProducts(name));
    el("filters").append(filter);
  }
  renderProducts("Alle");
  renderPhotoCredits();
  el("gate").hidden = true;
  el("navigation").hidden = false;
  el("account-tools").hidden = false;
  el("shop").hidden = false;
  renderRoute();
}

function goTo(hash) {
  if (location.hash === hash) renderRoute();
  else location.hash = hash;
}

function renderRoute() {
  if (!catalog) return;

  hideCartNotice();
  const route = location.hash;
  const product = route.startsWith("#produkt/")
    ? catalog.products.find(({ id }) => id === route.slice("#produkt/".length))
    : undefined;

  if (product) {
    renderDetail(product);
    showView("detail-view", "detail-title");
  } else if (route === "#warenkorb" || (route === "#bestelluebersicht" && !cart.size)) {
    if (route !== "#warenkorb") history.replaceState(null, "", "#warenkorb");
    renderOrderList(false);
    showView("cart-view", "cart-title");
  } else if (route === "#bestelluebersicht") {
    renderOrderList(true);
    showView("review-view", "review-title");
  } else if (route === "#bestaetigung" && completedOrder) {
    el("success-summary").textContent = articleCount(completedOrder.count) + " · " + euros(completedOrder.total);
    showView("success-view", "success-title");
  } else {
    if (route && route !== "#sortiment") history.replaceState(null, "", location.pathname + location.search);
    showView("storefront", route === "#sortiment" ? "catalog-title" : "shop-title", route === "#sortiment");
  }
}

function showView(view, title, scrollToCatalog = false) {
  for (const id of views) el(id).hidden = id !== view;
  if (view === "cart-view") el("open-cart").setAttribute("aria-current", "page");
  else el("open-cart").removeAttribute("aria-current");

  const heading = el(title);
  heading.focus({ preventScroll: true });
  if (scrollToCatalog) el("sortiment").scrollIntoView();
  else window.scrollTo(0, 0);
}

const productHref = (product) => "#produkt/" + product.id;

function putProductImage(image, product, alt = "") {
  const source = product?.image;
  if (!source?.startsWith("data:image/webp;base64,")) {
    image.removeAttribute("src");
    image.alt = "";
    image.hidden = true;
    return;
  }
  image.src = source;
  image.alt = alt;
  image.hidden = false;
}

function renderProducts(category) {
  activeCategory = category;
  for (const button of el("filters").children) {
    button.setAttribute("aria-pressed", String(button.textContent === category));
  }
  const products = catalog.products.filter((product) => category === "Alle" || product.category === category);
  const items = products.map((product) => {
    const card = el("product-template").content.cloneNode(true);
    card.querySelector("a").href = productHref(product);
    putProductImage(card.querySelector("img"), product);
    card.querySelector("h3").textContent = product.name;
    card.querySelector(".price").textContent = product.options
      ? "ab " + euros(product.options[0].cents)
      : euros(product.cents);
    return card;
  });
  el("products").replaceChildren(...items);
}

function renderPhotoCredits() {
  const credits = [];
  for (const product of catalog.products) {
    if (!product.sourceUrl || !product.sourceName) continue;
    const url = new URL(product.sourceUrl);
    if (url.protocol !== "https:") continue;

    const row = document.createElement("li");
    const link = document.createElement("a");
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = product.sourceName;
    row.append(product.name + " · ", link);
    credits.push(row);
  }
  el("photo-credits").replaceChildren(...credits);
}

function renderDetail(product) {
  activeProduct = product;
  detailQuantity = 1;
  el("detail-form").reset();
  el("detail-crumb").textContent = product.category;
  el("detail-category").textContent = product.category;
  el("detail-title").textContent = product.name;
  el("detail-description").textContent = product.description;
  putProductImage(el("detail-image"), product, product.name);

  el("canvas-options").hidden = !product.options;
  const options = product.options?.map((option, index) => new Option(option.name, String(index))) ?? [];
  el("canvas-size").replaceChildren(...options);
  updateDetailQuantity(0);
  updateDetailPrice();
}

function updateDetailQuantity(change) {
  detailQuantity = Math.min(maxQuantity, Math.max(1, detailQuantity + change));
  el("detail-quantity").textContent = detailQuantity;
  el("detail-minus").disabled = detailQuantity === 1;
  el("detail-plus").disabled = detailQuantity === maxQuantity;
}

function detailUnitPrice() {
  return activeProduct.options?.[Number(el("canvas-size").value)]?.cents ?? activeProduct.cents;
}

function updateDetailPrice() {
  el("detail-price").textContent = euros(detailUnitPrice());
}

function addDetailToCart(event) {
  event.preventDefault();
  if (!activeProduct || el("detail-view").hidden) return;
  const option = activeProduct.options?.[Number(el("canvas-size").value)];
  const variant = option ? [option.name, el("canvas-motif").value, el("canvas-color").value].join(" · ") : "";
  const key = variant ? activeProduct.id + "/" + variant : activeProduct.id;

  const item = cart.get(key) ?? { product: activeProduct, variant, cents: detailUnitPrice(), quantity: 0 };
  const quantity = Math.min(detailQuantity, maxQuantity - item.quantity);
  item.quantity += quantity;
  cart.set(key, item);
  updateCartBadge();
  showCartNotice(quantity
    ? activeProduct.name + " im Warenkorb."
    : "Die Höchstmenge für diesen Artikel ist erreicht.");
}

function showCartNotice(message) {
  el("cart-notice").hidden = false;
  el("shop-status").textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(hideCartNotice, 5200);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el("cart-count").animate([{ transform: "scale(1)" }, { transform: "scale(1.3)" }, { transform: "scale(1)" }],
      { duration: 300, easing: "ease-out" });
  }
}

function hideCartNotice() {
  clearTimeout(statusTimer);
  el("cart-notice").hidden = true;
  el("shop-status").textContent = "";
}

const articleCount = (count) => count + " Artikel";

function cartTotals() {
  let total = 0;
  let count = 0;
  for (const item of cart.values()) {
    total += item.cents * item.quantity;
    count += item.quantity;
  }
  return { total, count };
}

function updateCartBadge(summary = cartTotals()) {
  el("cart-count").textContent = summary.count;
  el("open-cart").setAttribute("aria-label", "Warenkorb, " + articleCount(summary.count));
}

function renderOrderList(review) {
  const rows = Array.from(cart, ([key, item]) => createOrderRow(key, item, review));
  el(review ? "review-items" : "cart-items").replaceChildren(...rows);
  updateOrderSummary(review);
}

function createOrderRow(key, item, review) {
  const row = el("order-item-template").content.firstElementChild.cloneNode(true);
  putProductImage(row.querySelector("img"), item.product);
  const title = row.querySelector(".order-product");
  title.href = productHref(item.product);
  title.textContent = item.product.name;
  const variant = row.querySelector(".order-variant");
  variant.textContent = item.variant || item.product.category;
  const unit = row.querySelector(".order-unit");
  unit.textContent = review ? item.quantity + " × " + euros(item.cents) : euros(item.cents) + " pro Stück";
  const lineTotal = row.querySelector(".row-total");
  lineTotal.textContent = euros(item.cents * item.quantity);
  if (review) {
    row.querySelector(".row-controls").hidden = true;
    return row;
  }

  const stepper = document.createElement("div");
  stepper.className = "stepper";
  stepper.setAttribute("role", "group");
  stepper.setAttribute("aria-label", "Menge für " + item.product.name);
  const amount = document.createElement("output");
  const minus = stepperButton("−", "Menge verringern: " + item.product.name, () => change(-1));
  const plus = stepperButton("+", "Menge erhöhen: " + item.product.name, () => change(1));
  const remove = row.querySelector(".remove-item");
  remove.hidden = false;
  remove.setAttribute("aria-label", item.product.name + " entfernen");
  remove.addEventListener("click", () => {
    const next = row.nextElementSibling ?? row.previousElementSibling;
    cart.delete(key);
    row.remove();
    updateOrderSummary(false);
    (next?.querySelector(".order-product") ?? el("cart-title")).focus();
  });

  function change(delta) {
    item.quantity = Math.min(maxQuantity, Math.max(1, item.quantity + delta));
    refreshRow();
    updateOrderSummary(false);
  }

  function refreshRow() {
    amount.textContent = item.quantity;
    minus.disabled = item.quantity === 1;
    plus.disabled = item.quantity === maxQuantity;
    lineTotal.textContent = euros(item.cents * item.quantity);
  }

  stepper.append(minus, amount, plus);
  row.querySelector(".row-controls").append(stepper);
  refreshRow();
  return row;
}

function stepperButton(symbol, label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = symbol;
  button.setAttribute("aria-label", label);
  button.addEventListener("click", action);
  return button;
}

function updateOrderSummary(review) {
  const summary = cartTotals();
  updateCartBadge(summary);
  if (!review) {
    el("cart-grid").hidden = summary.count === 0;
    el("cart-empty").hidden = summary.count !== 0;
  }
  el(review ? "review-subtotal" : "cart-subtotal").textContent = euros(summary.total);
  el(review ? "review-total" : "cart-total").textContent = euros(summary.total);
}

function completeOrder() {
  if (el("review-view").hidden || !cart.size) return;
  completedOrder = cartTotals();
  cart.clear();
  el("cart-items").replaceChildren();
  el("review-items").replaceChildren();
  updateCartBadge();
  goTo("#bestaetigung");
}

function lockShop() {
  el("invite").value = "";
  catalog = activeProduct = completedOrder = undefined;
  activeCategory = "Alle";
  hideCartNotice();
  cart.clear();
  updateCartBadge();
  el("info").close();
  for (const id of ["filters", "products", "cart-items", "review-items", "canvas-size", "photo-credits"]) el(id).replaceChildren();
  for (const id of ["detail-crumb", "detail-category", "detail-title", "detail-price", "detail-description",
    "cart-subtotal", "cart-total", "review-subtotal", "review-total", "success-summary"]) el(id).textContent = "";
  putProductImage(el("detail-image"));
  el("hero-image").removeAttribute("src");
  el("open-cart").removeAttribute("aria-current");
  for (const id of ["shop", "navigation", "account-tools"]) el(id).hidden = true;
  el("gate").hidden = false;
  history.replaceState(null, "", location.pathname + location.search);
  el("invite").focus();
}

function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  el("theme-toggle").setAttribute("aria-checked", String(dark));
}

if (window.top === window.self) {
  try {
    setTheme(localStorage.getItem("lackschnueffler.theme") === "dark");
  } catch {
    setTheme(false);
  }
  el("theme-toggle").disabled = false;
  el("theme-toggle").addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme !== "dark";
    setTheme(dark);
    try {
      localStorage.setItem("lackschnueffler.theme", dark ? "dark" : "light");
    } catch {
      // The switch also works when the browser blocks storage.
    }
  });
  el("unlock-form").addEventListener("submit", unlockShop);
  el("unlock-fields").disabled = false;
  for (const [id, category] of [["nav-catalog", "Alle"], ["nav-canvas", "Leinwände"]]) {
    el(id).addEventListener("click", (event) => {
      event.preventDefault();
      if (category !== activeCategory) renderProducts(category);
      goTo("#sortiment");
    });
  }
  el("detail-minus").addEventListener("click", () => updateDetailQuantity(-1));
  el("detail-plus").addEventListener("click", () => updateDetailQuantity(1));
  el("canvas-size").addEventListener("change", updateDetailPrice);
  el("detail-form").addEventListener("submit", addDetailToCart);
  el("complete-order").addEventListener("click", completeOrder);
  el("open-info").addEventListener("click", () => el("info").showModal());
  el("lock").addEventListener("click", lockShop);
  el("cart-notice").addEventListener("focusin", () => clearTimeout(statusTimer));
  el("cart-notice").addEventListener("focusout", () => {
    statusTimer = setTimeout(hideCartNotice, 4000);
  });
  window.addEventListener("hashchange", renderRoute);
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    el("invite").value = "";
    if (catalog) lockShop();
  });
} else {
  el("gate").hidden = true;
  el("frame-notice").hidden = false;
}
