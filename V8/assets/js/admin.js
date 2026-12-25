/* Administration : session serveur en ligne, aperçu local hors connexion. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const admin = document.querySelector('[data-page="admin"]');
  const KB = window.KB;
  const esc = KB.escapeHTML;
  const remote = window.KBStore.remote;
  const credentials = remote ? null : { user: "admin@lkhout2027", password: "Khout@blouse2026!" };
  if (remote) {
    $("adminModeLabel").textContent = "Boutique en ligne";
    $("adminLoginNote").textContent = "Connexion sécurisée à la boutique.";
    $("adminStorageNotice").textContent = "Le service de stockage est indisponible. Réessaie.";
  }
  let loggedIn = false,
    editing = null,
    tab = "overview",
    busy = false;
  let original = null;
  // Vérification de la session de démonstration dans cet onglet.
  try {
    loggedIn = !remote && sessionStorage.getItem("kb_demo_admin") === "yes";
  } catch (_) {}
  const field = (id) => $(id).value.trim();
  const status = (message) => {
    $("adminStatus").hidden = !message;
    $("adminStatus").textContent = message || "";
  };
  const formError = (message) => {
    $("adminFormError").textContent = message || "";
  };
  const availableSizes = KB.sizesAllowed;
  const themeNames = [
    "Marine",
    "Sable",
    "Bleu clair",
    "Ardoise",
    "Pétrole",
    "Grenat",
  ];
  $("adminSizes").innerHTML = availableSizes
    .map(
      (s) =>
        `<label class="admin-size"><input name="articleSize" type="checkbox" value="${s}"><span>${s}</span></label>`,
    )
    .join("");
  $("adminThemes").innerHTML = KB.themes
    .map(
      (c, i) =>
        `<label class="admin-swatch" title="${themeNames[i]}"><input name="articleTheme" type="radio" value="${c}" aria-label="${themeNames[i]}"><span style="--swatch:${c}"></span></label>`,
    )
    .join("");

  function showSession() {
    $("adminLogin").hidden = loggedIn;
    $("adminDashboard").hidden = !loggedIn;
    if (loggedIn) showTab(tab);
  }
  async function checkSession() {
    if (!remote) return;
    try {
      loggedIn = (await window.KBStore.session()).authenticated === true;
      if (loggedIn) {
        await KB.reloadCatalog();
        KB.ready = Promise.resolve(true);
      }
    } catch (_) { loggedIn = false; }
    showSession();
  }
  $("adminLoginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    $("adminLoginError").textContent = "";
    const btn = $("adminLoginForm").querySelector("[type=submit]");
    busy = true; btn.disabled = true;
    try {
      if (remote) {
        await window.KBStore.login(field("adminUser"),$("adminPassword").value);
        await KB.reloadCatalog();
        KB.ready = Promise.resolve(true);
      } else {
        if (field("adminUser") !== credentials.user || $("adminPassword").value !== credentials.password)
          throw Error("Identifiant ou mot de passe incorrect.");
        try { sessionStorage.setItem("kb_demo_admin","yes"); } catch (_) {}
      }
      loggedIn = true;
      $("adminLoginForm").reset();
      tab = "overview";
      showSession();
      $("adminStorageNotice").hidden = await KB.ready;
    } catch (error) {
      $("adminLoginError").textContent = error.message;
    } finally { busy=false; btn.disabled=false; }
  });
  $("adminLogout").addEventListener("click", async () => {
    if (busy) return;
    busy=true;
    try {
      if (remote) {
        await window.KBStore.logout();
        loggedIn = false;
        await KB.reloadCatalog().catch(()=>{});
      } else {
        loggedIn=false;
        try { sessionStorage.removeItem("kb_demo_admin"); } catch (_) {}
      }
      editing = null;
      original = null;
      tab = "overview";
      $("adminOrderList").replaceChildren();
      $("adminProductForm").reset();
      status("");
      showSession();
      $("adminUser").focus();
    } catch(error) { status(error.message); }
    finally { busy=false; }
  });

  function showTab(name) {
    if (!loggedIn) return;
    const changed = tab !== name;
    tab = name;
    if (changed) window.scrollTo(0, 0);
    const titles = {
      overview: "Vue d'ensemble",
      products: "Articles",
      orders: "Commandes",
      editor: editing ? "Modifier l'article" : "Nouvel article",
    };
    $("adminTitle").textContent = titles[name];
    admin.querySelectorAll("[data-admin-view]").forEach((el) => {
      el.hidden = el.dataset.adminView !== name;
    });
    admin.querySelectorAll(".admin-nav").forEach((el) => {
      const active =
        el.dataset.adminTab === name ||
        (name === "editor" && el.hasAttribute("data-admin-new"));
      el.classList.toggle("is-active", active);
      if (active) el.setAttribute("aria-current", "page");
      else el.removeAttribute("aria-current");
    });
    if (name === "overview") refreshStats();
    if (name === "products") renderRows();
    if (name === "orders") renderOrders();
  }

  function thumb(p) {
    return `<div class="admin-thumb">${KB.thumbnail(p.id)}</div>`;
  }
  function productList() {
    return KB.listProducts();
  }
  async function refreshStats() {
    if (!loggedIn) return;
    const products = productList(),
      visible = products.filter((p) => p.published);
    $("statProducts").textContent = products.length;
    $("statPublished").textContent = visible.length;
    const drafts = products.length - visible.length;
    $("statDrafts").textContent =
      drafts + (drafts === 1 ? " brouillon" : " brouillons");
    const counts = KB.categories.map(
      (c) => visible.filter((p) => p.category === c).length,
    );
    const max = Math.max(1, ...counts);
    $("categoryChart").innerHTML = KB.categories
      .map(
        (c, i) =>
          `<div><div class="admin-bar-label"><span>${c}</span><b>${counts[i]}</b></div><div class="admin-bar-track"><span class="admin-bar" style="width:${(counts[i] / max) * 100}%"></span></div></div>`,
      )
      .join("");
    $("adminRecent").innerHTML =
      products
        .slice(-4)
        .reverse()
        .map(
          (p) =>
            `<div class="admin-recent-row">${thumb(p)}<div><strong>${esc(p.name)}</strong><small>${esc(p.category)} · ${p.published ? "Publié" : "Brouillon"}</small></div><b>${KB.fmt(p.price)}</b><button class="admin-text-btn" type="button" data-edit="${p.id}">Modifier</button></div>`,
        )
        .join("") || '<p class="admin-muted">Aucun article.</p>';
    try {
      // Les anciennes commandes de démonstration ne comptent pas.
      const orders = (await window.KBStore.orders()).filter(
        (o) => o.channel === "whatsapp" && o.status === "received",
      );
      if (!loggedIn) return;
      $("statOrders").textContent = orders.length;
      $("statRevenue").textContent = KB.fmt(
        orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0),
      );
      const dayKey = (d) => new Date(d).toLocaleDateString("fr-FR");
      const days = Array.from({ length: 7 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() - 6 + i);
        return d;
      });
      const totals = days.map(
        (d) => orders.filter((o) => dayKey(o.date) === dayKey(d)).length,
      );
      const maxOrders = Math.max(1, ...totals);
      $("ordersChart").innerHTML = days
        .map((d, i) => {
          const label = d.toLocaleDateString("fr-FR", {
            day: "2-digit",
            month: "2-digit",
          });
          return `<div class="admin-day" aria-label="${label} : ${totals[i]} demandes"><div class="admin-day-column"><b>${totals[i]}</b><i style="height:${(totals[i] / maxOrders) * 80}%"></i></div><small>${label}</small></div>`;
        })
        .join("");
    } catch (_) {
      $("statOrders").textContent = "—";
      $("statRevenue").textContent = "—";
      $("ordersChart").textContent = "Statistiques indisponibles.";
    }
  }
  const notificationLabels = {
    accepted: "Transmis à Meta", failed: "Échec de notification",
    uncertain: "Envoi incertain — à vérifier", sending: "Envoi en cours — à vérifier"
  };
  async function renderOrders() {
    if (!loggedIn) return;
    const list = $("adminOrderList");
    list.textContent = "Chargement…";
    try {
      const orders = await window.KBStore.orders();
      if (!loggedIn) return;
      list.innerHTML = orders.map(o=>{
        const c=o.client, phone=c.phone.replace(/[^0-9]/g,"");
        const wa=phone.startsWith("0")?"212"+phone.slice(1):phone;
        const date=new Date(o.date).toLocaleString("fr-MA",{timeZone:"Africa/Casablanca"});
        return '<article class="admin-order"><div class="admin-order-head"><div><strong>'+esc(o.ref)+'</strong><small>'+esc(date)+'</small></div><span class="admin-pill '+(o.notification==="accepted"?"":"draft")+'">'+esc(notificationLabels[o.notification]||"À vérifier")+'</span></div>'+
          '<div class="admin-order-body"><div><strong>'+esc(c.name)+'</strong><p>'+esc(c.phone)+'<br>'+esc(c.city)+' · '+esc(c.address)+'</p>'+(c.note?'<p>Note : '+esc(c.note)+'</p>':'')+'</div><div>'+o.items.map(i=>'<p>'+esc(i.name)+' · '+esc(i.size)+' × '+i.qty+' — '+KB.fmt(i.lineTotal)+'</p>').join("")+'<strong>Total : '+KB.fmt(o.total)+'</strong></div></div>'+
          '<div class="admin-order-actions"><a class="admin-text-btn" href="https://wa.me/'+wa+'" target="_blank" rel="noopener noreferrer">Contacter le client ↗</a>'+(o.notification==="failed"?'<button type="button" class="admin-text-btn" data-order-retry="'+esc(o.requestId)+'">Relancer la notification</button>':'')+'</div></article>';
      }).join("") || '<p class="admin-muted">Aucune commande reçue.</p>';
    } catch(error) { if(loggedIn) list.textContent=error.message; }
  }
  $("adminRefreshOrders").addEventListener("click",renderOrders);
  $("adminOrderList").addEventListener("click",async event=>{
    const button=event.target.closest("[data-order-retry]");
    if(!button||!loggedIn||busy)return;
    busy=true;button.disabled=true;
    try {
      const result=await window.KBStore.retry(button.dataset.orderRetry);
      status(notificationLabels[result.notification]||"Notification mise à jour.");
      await renderOrders();
    } catch(error){status(error.message);button.disabled=false;}
    finally{busy=false;}
  });
  function renderRows() {
    if (!loggedIn) return;
    const query = field("adminSearch").toLocaleLowerCase("fr");
    const filter = $("adminFilter").value;
    const all = productList();
    $("adminProductCount").textContent = "(" + all.length + ")";
    const rows = all.filter(
      (p) =>
        (p.name + " " + p.category + " " + p.audience)
          .toLocaleLowerCase("fr")
          .includes(query) &&
        (filter === "all" || (filter === "published") === p.published),
    );
    $("adminRows").innerHTML =
      rows
        .map(
          (p) =>
            `<tr><td><div class="admin-table-product">${thumb(p)}<div><strong>${esc(p.name)}</strong><small>${esc(p.category)} · ${esc(p.audience)}</small></div></div></td><td>${KB.fmt(p.price)}</td><td>${p.sizes.join(", ")}</td><td><span class="admin-pill${p.published ? "" : " draft"}">${p.published ? "Publié" : "Brouillon"}</span></td><td><div class="admin-actions"><button type="button" data-edit="${p.id}">Modifier</button><button type="button" data-delete="${p.id}">Supprimer</button></div></td></tr>`,
        )
        .join("") ||
      '<tr><td colspan="5">Aucun article correspondant.</td></tr>';
  }
  $("adminSearch").addEventListener("input", renderRows);
  $("adminFilter").addEventListener("change", renderRows);

  function openEditor(id = null) {
    if (!loggedIn || busy) return;
    original = productList().find((p) => p.id === id) || null;
    editing = original?.id || null;
    $("adminProductForm").reset();
    formError("");
    status("");
    const p = original || {
      name: "",
      category: "Ensemble médical",
      audience: "Mixte",
      price: "",
      old: "",
      sub: "",
      desc: "",
      tag: "Nouveau",
      published: true,
      sizes: ["S", "M", "L", "XL"],
      colour: KB.themes[0],
    };
    const values = {
      articleName: p.name,
      articleCategory: p.category,
      articleAudience: p.audience,
      articlePrice: p.price,
      articleOld: p.old || "",
      articleSub: p.sub,
      articleDesc: p.desc,
      articleTag: p.tag,
      articlePublished: p.published ? "yes" : "no",
    };
    for (const [key, value] of Object.entries(values)) $(key).value = value;
    admin.querySelectorAll('[name="articleSize"]').forEach((input) => {
      input.checked = p.sizes.includes(input.value);
    });
    admin.querySelectorAll('[name="articleTheme"]').forEach((input) => {
      input.checked = p.colour === input.value;
    });
    for (const [input, preview, back] of [
      ["articleFront", "frontPreview", false],
      ["articleBack", "backPreview", true],
    ]) {
      $(input).required = !original;
      $(preview).innerHTML = original
        ? KB.thumbnail(original.id, back)
        : "Ajouter une photo";
    }
    showTab("editor");
    $("articleName").focus({ preventScroll: true });
  }

  function readPhoto(file) {
    if (!file) return Promise.resolve(null);
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 3 * 1024 * 1024
    )
      return Promise.reject(
        new Error("Choisis une image PNG, JPG ou WebP de 3 Mo maximum."),
      );
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Impossible de lire la photo."));
      reader.onload = async () => {
        try {
          const img = new Image();
          img.src = reader.result;
          await img.decode();
          resolve({ src: reader.result });
        } catch (_) {
          reject(new Error("La photo sélectionnée est invalide."));
        }
      };
      reader.readAsDataURL(file);
    });
  }
  for (const [input, preview, back] of [
    ["articleFront", "frontPreview", false],
    ["articleBack", "backPreview", true],
  ]) {
    $(input).addEventListener("change", async () => {
      const file = $(input).files[0];
      try {
        const photo = await readPhoto(file);
        if ($(input).files[0] !== file) return;
        $(preview).innerHTML = photo
          ? `<img src="${esc(photo.src)}" alt="Aperçu de la photo">`
          : original
            ? KB.thumbnail(original.id, back)
            : "Ajouter une photo";
        formError("");
      } catch (error) {
        $(input).value = "";
        $(preview).innerHTML = original
          ? KB.thumbnail(original.id, back)
          : "Ajouter une photo";
        formError(error.message);
      }
    });
  }
  $("adminProductForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!loggedIn || busy) return;
    formError("");
    busy = true;
    $("adminSave").disabled = true;
    try {
      if (!(await KB.ready))
        throw new Error("Le stockage local n'est pas disponible.");
      const sizes = [
        ...admin.querySelectorAll('[name="articleSize"]:checked'),
      ].map((el) => el.value);
      if (!sizes.length) throw new Error("Choisis au moins une taille.");
      const price = Number(field("articlePrice")),
        old = Number(field("articleOld"));
      if (old && old <= price)
        throw new Error("L'ancien prix doit être supérieur au prix actuel.");
      const [front, back] = await Promise.all([
        readPhoto($("articleFront").files[0]),
        readPhoto($("articleBack").files[0]),
      ]);
      const id =
        editing ||
        "article-" +
          (globalThis.crypto?.randomUUID?.() ||
            Date.now().toString(36) + Math.random().toString(36).slice(2));
      const product = {
        ...original,
        id,
        createdAt: original ? original.createdAt || 0 : Date.now(),
        name: field("articleName"),
        category: field("articleCategory"),
        audience: field("articleAudience"),
        price,
        old,
        sub: field("articleSub"),
        desc: field("articleDesc"),
        tag: field("articleTag"),
        published: field("articlePublished") === "yes",
        sizes,
        colour:
          admin.querySelector('[name="articleTheme"]:checked')?.value ||
          KB.themes[0],
        photo: front || original?.photo,
        photoBack: back || original?.photoBack,
      };
      await KB.saveProduct(product);
      status(
        product.published
          ? "Article enregistré et visible sur la boutique."
          : "Brouillon enregistré, non visible sur la boutique.",
      );
      editing = null;
      original = null;
      $("adminProductForm").reset();
      showTab("products");
    } catch (error) {
      formError(error.message || "Impossible d'enregistrer l'article.");
    } finally {
      busy = false;
      $("adminSave").disabled = false;
    }
  });
  $("adminCancel").addEventListener("click", () => {
    if (busy) return;
    $("adminProductForm").reset();
    editing = null;
    original = null;
    formError("");
    showTab("products");
  });
  admin.addEventListener("click", async (event) => {
    if (!loggedIn || busy) return;
    const nav = event.target.closest("[data-admin-tab]");
    if (nav) {
      showTab(nav.dataset.adminTab);
      return;
    }
    if (event.target.closest("[data-admin-new]")) {
      openEditor();
      return;
    }
    const edit = event.target.closest("[data-edit]");
    if (edit) {
      openEditor(edit.dataset.edit);
      return;
    }
    const remove = event.target.closest("[data-delete]");
    if (remove) {
      const p = productList().find((p) => p.id === remove.dataset.delete);
      if (!p || !confirm("Supprimer « " + p.name + " » du catalogue ?")) return;
      busy = true;
      try {
        await KB.removeProduct(p.id);
        status("Article supprimé.");
        renderRows();
      } catch (_) {
        status("La suppression a échoué. Les données n'ont pas été modifiées.");
      } finally {
        busy = false;
      }
    }
  });
  document.addEventListener("kb:admin-open", async () => {
    if (remote) await checkSession();
    showSession();
    $("adminStorageNotice").hidden = await KB.ready;
    if (loggedIn) showTab(tab);
  });
  document.addEventListener("kb:data", () => {
    if (!loggedIn) return;
    if (tab === "overview") refreshStats();
    if (tab === "products") renderRows();
    if (tab === "orders") renderOrders();
  });
  showSession();
  // Accès direct depuis le lien du pied de page ou l'adresse #admin.
  if (location.hash === "#admin") KB.navigateTo("admin");
})();
