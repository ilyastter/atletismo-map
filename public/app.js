import { clean, day, period, search, registrationStatus } from "./search.js?v=4";
const $ = (id) => document.getElementById(id);
const paths = {
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 11v6 M12 7v.2",
  share:
    "M18 8a3 3 0 1 1 0-6 3 3 0 1 1 0 6 M6 15a3 3 0 1 1 0-6 3 3 0 1 1 0 6 M18 22a3 3 0 1 1 0-6 3 3 0 1 1 0 6 M9 10.5l6-4 M9 13.5l6 4",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  gps: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M12 1v5 M12 18v5 M1 12h5 M18 12h5 M12 11v2",
  search: "M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M16 16l6 6",
  radius:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 12l6-6 M14 6h4v4 M12 12h.1",
  date: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2 M3 10h18 M8 3v4 M16 3v4",
  run: "M15 5a2 2 0 1 1 0-4 2 2 0 1 1 0 4 M4 11l4-4 5 1 3 4h5 M13 8l-3 6 5 2 2 6 M10 14l-3 5H2",
  filter:
    "M3 7h3m5 0h10M3 17h10m5 0h3 M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  fit: "M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6",
  list: "M4 5h1m4 0h11 M4 12h1m4 0h11 M4 19h1m4 0h11",
  link: "M13 3h8v8 M21 3L10 14 M10 5H4v15h15v-6",
  map: "M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3z M9 2v17 M15 5v17",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
document
  .querySelectorAll("[data-icon]")
  .forEach((el) => el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon)));
const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const main = document.querySelector("main");
const map = L.map("map", { zoomControl: false, zoomSnap: 0.25 }).setView(
  [37.35, -4.55],
  7,
);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution:
    '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);
L.control
  .zoom({
    position: "topright",
    zoomInTitle: "Acercar",
    zoomOutTitle: "Alejar",
  })
  .addTo(map);
L.DomEvent.disableClickPropagation($("fit"));
new ResizeObserver(() => map.invalidateSize()).observe($("map"));
const badge = (n, confirmed = false) =>
  L.divIcon({
    className: n === 1 ? (confirmed ? "pin confirmed" : "pin") : "group",
    html: n === 1 ? "" : String(n),
    iconSize: n === 1 ? [21, 21] : [36, 36],
  });
const groups = L.markerClusterGroup({
  maxClusterRadius: 43,
  showCoverageOnHover: false,
  animate: false,
  iconCreateFunction: (c) =>
    badge(c.getAllChildMarkers().reduce((n, m) => n + m.total, 0)),
}).addTo(map);
const overlay = L.layerGroup().addTo(map);
let events = [],
  places = [],
  origin = null,
  shown = [],
  timer,
  gpsRequest = 0;
const fields = [
  "sport",
  "provider",
  "precision",
  "period",
  "radius",
  "province",
  "level",
  "distance",
  "category",
  "query",
  "from",
  "to",
];
const mobile = () => matchMedia("(max-width:760px)").matches;
function toggleList(list) {
  main.classList.toggle("list", list);
  $("switch").innerHTML = list
    ? icon("map") + "Ver mapa"
    : icon("list") + "Ver lista";
  if (!list) {
    map.invalidateSize();
    fit();
  }
}
$("switch").onclick = () => toggleList(!main.classList.contains("list"));
$("info").onclick = () => document.querySelector("dialog").showModal();
$("source").onclick = $("info").onclick;
function notify(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 3500);
}
$("share").onclick = async () => {
  const url = new URL(location.pathname, location.origin);
  for (const k of fields)
    if ($(k).value && !(k === "radius" && origin?.gps))
      url.searchParams.set(k, $(k).value);
  if (origin && !origin.gps) url.searchParams.set("place", origin.label);
  if ($("open").checked) url.searchParams.set("open", "1");
  try {
    if (navigator.share)
      await navigator.share({ title: document.title, url: url.href });
    else {
      await navigator.clipboard.writeText(url.href);
      notify(
        origin?.gps
          ? "Enlace copiado sin tu ubicación ni radio"
          : "Enlace copiado",
      );
    }
  } catch (e) {
    if (e.name !== "AbortError") prompt("Copia este enlace", url.href);
  }
};
function fit() {
  if (!map.getSize().x || (main.classList.contains("list") && mobile())) return;
  const distance = parseInt($("radius").value);
  const points = shown.filter((e) => e.point).map((e) => e.point);
  if (origin) points.push(origin.point);
  const bounds =
    origin && distance
      ? L.latLng(origin.point).toBounds(distance * 2000)
      : points.length
        ? L.latLngBounds(points)
        : [
            [36, -7.5],
            [38.8, -1.7],
          ];
  map.fitBounds(bounds, {
    animate: false,
    paddingTopLeft: [32, 35],
    paddingBottomRight: [52, 57],
    maxZoom: 12,
  });
}
$("fit").onclick = fit;
const format = (iso, options) =>
  new Date(iso + "T12:00:00Z").toLocaleDateString("es-ES", options);
function card(e, popup) {
  const date =
    format(e.start, { day: "numeric", month: "short" }) +
    (e.start === e.end
      ? ""
      : " – " + format(e.end, { day: "numeric", month: "short" }));
  const city = [e.town, e.province]
    .filter((x, i, a) => x && a.indexOf(x) === i)
    .join(", ");
  const distance = isFinite(e.distance)
    ? " · " + (e.distance < 1 ? "&lt;1" : "≈" + Math.round(e.distance)) + " km"
    : "";
  const accuracy = {
    venue: "Recinto confirmado",
    town: "Ubicación aproximada",
    pending: "Sin ubicar",
  }[e.precision];
  const links = e.links
    .map((link) => {
      const when = e.alternate
        ? " · " + format(link.start, { day: "numeric", month: "short" })
        : "";
      return (
        '<a href="' +
        esc(link.url) +
        '" target="_blank" rel="noopener noreferrer">' +
        esc(link.source) +
        when +
        icon("link") +
        "</a>"
      );
    })
    .join("");
  const registration = e.links.find((link) => link.source === "Dorsalchip");
  const deadline = registration?.closesAt || registration?.deadline;
  const details =
    popup && e.status
      ? "<small>" +
        esc(e.status) +
        (deadline && e.status === "Inscripciones abiertas"
          ? " · Cierre: " + new Date(deadline).toLocaleString("es-ES", {
              timeZone: "Europe/Madrid", day: "numeric", month: "short",
              ...(registration.closesAt && { hour: "2-digit", minute: "2-digit" }),
            })
          : "") +
        "</small>"
      : "";
  const warning = e.alternate
    ? '<div class="conflict">Fechas distintas · confirma antes de ir</div>'
    : "";
  const body =
    "<h3>" +
    esc(e.title) +
    '</h3><div class="meta">' +
    icon("pin") +
    esc(city) +
    distance +
    "</div>" +
    '<div class="accuracy ' +
    e.precision +
    '">' +
    accuracy +
    (popup && e.precision === "town"
      ? "<span>El punto indica la localidad. Consulta la salida en la ficha oficial.</span>"
      : "") +
    (e.venue ? " · " + esc(e.venue) : "") +
    "</div>" +
    '<div class="tags"><b data-type="' +
    esc(e.sport) +
    '">' +
    esc(e.sport) +
    "</b>" +
    esc(e.level) +
    "</div>" +
    details +
    warning +
    '<div class="sources">' +
    links +
    "</div>";
  if (popup)
    return (
      '<div class="popup">' +
      (e.alternate ? "" : "<small>" + date + "</small>") +
      body +
      "</div>"
    );
  return (
    '<time datetime="' +
    e.displayDate +
    '"><b>' +
    e.displayDate.slice(-2) +
    "</b>" +
    format(e.displayDate, { month: "short" }) +
    "</time><div>" +
    body +
    "</div>"
  );
}
let activePopup;
function showPopup(items) {
  const popup = L.popup({
    maxWidth: Math.min(270, map.getSize().x - 64),
    minWidth: 190,
    autoPanPaddingTopLeft: [10, 15],
    autoPanPaddingBottomRight: mobile() ? [10, 78] : [35, 65],
  })
    .setLatLng(items[0].point)
    .setContent(items.map((e) => card(e, true)).join(""))
    .openOn(map);
  activePopup = items;
  popup.once("remove", () => { activePopup = null; });
}
function render(keepView = false) {
  const filters = Object.fromEntries(fields.map((k) => [k, $(k).value]));
  filters.open = $("open").checked;
  const active = [...$("more").querySelectorAll("input,select")].filter((el) =>
    el.type === "checkbox" ? el.checked : el.value,
  ).length;
  $("activeFilters").hidden = !active;
  $("activeFilters").textContent = active;
  $("dates").hidden = filters.period !== "custom";
  $("error").textContent = "";
  const range = period(filters.period, filters.from, filters.to);
  const [start, end] = range;
  const label = (iso) => iso.split("-").reverse().join("/");
  $("range").textContent =
    end && start > end
      ? "Revisa el orden de las fechas."
      : end
        ? label(start) + " – " + label(end)
        : "Desde " + label(start) + " · sin límite";
  shown = search(events, origin?.point, filters, range);
  const mapped = shown.filter((e) => e.point).length;
  $("count").textContent =
    shown.length +
    (shown.length === 1 ? " prueba" : " pruebas") +
    (mapped < shown.length ? " · " + mapped + " en mapa" : "");
  map.closePopup();
  groups.clearLayers();
  overlay.clearLayers();
  $("results").replaceChildren();
  $("results").scrollTop = 0;
  const byPoint = new Map();
  for (const e of shown) {
    if (e.point) {
      const key = e.point.join(",");
      if (!byPoint.has(key)) byPoint.set(key, []);
      byPoint.get(key).push(e);
    }
    const el = document.createElement("article");
    el.innerHTML = card(e, false);
    el.onclick = (ev) => {
      if (ev.target.closest("a")) return;
      if (!e.point) {
        el.querySelector("a").click();
        return;
      }
      if (mobile()) toggleList(false);
      document.querySelector(".active")?.classList.remove("active");
      el.classList.add("active");
      map.setView(e.point, Math.max(map.getZoom(), 11), { animate: false });
      showPopup([e]);
    };
    $("results").append(el);
  }
  if (!byPoint.size) {
    const msg =
      filters.precision === "pending" && filters.radius
        ? "Quita el radio para ver las pruebas sin ubicar."
        : shown.length
          ? "Sin coordenadas. Consulta la lista."
          : "No hay pruebas. Cambia las fechas o amplía la zona.";
    $("results").insertAdjacentHTML(
      "afterbegin",
      '<div class="empty">' + msg + "</div>",
    );
    if (mobile()) notify(msg);
  }
  const markers = [];
  for (const items of byPoint.values()) {
    const marker = L.marker(items[0].point, {
      icon: badge(items.length, items[0].precision === "venue"),
      title: items[0].town + " · " + items.length,
    });
    marker.total = items.length;
    marker.on("click", () => showPopup(items));
    markers.push(marker);
  }
  groups.addLayers(markers);
  if (origin) {
    if (filters.radius)
      L.circle(origin.point, {
        radius: parseInt(filters.radius) * 1000,
        color: "#2868ce",
        weight: 2,
        fillOpacity: 0.07,
        interactive: false,
      }).addTo(overlay);
    L.circleMarker(origin.point, {
      radius: 7,
      color: "white",
      fillColor: "#2868ce",
      fillOpacity: 1,
      interactive: false,
    }).addTo(overlay);
  }
  if (keepView !== true) fit();
}
function advanced(show) {
  $("more").hidden = !show;
  $("advanced").setAttribute("aria-expanded", show);
}
$("advanced").onclick = () => advanced($("more").hidden);
function matchPlace(value) {
  const q = clean(value);
  if (!q) return;
  const municipal = places.filter(
    (p) =>
      p.variants && (p.name === q || p.key === q || p.variants.includes(q)),
  );
  if (municipal.length === 1) return municipal[0];
  const matches = places.filter(
    (p) => p.key === q || p.code === q || p.name === q,
  );
  if (matches.length < 2) return matches[0];
  if (
    !/^\d{5}$/.test(q) &&
    new Set(matches.map((p) => p.name + p.province)).size > 1
  )
    return;
  const point = [0, 1].map(
    (i) =>
      matches.map((p) => p.point[i]).sort((a, b) => a - b)[
        Math.floor(matches.length / 2)
      ],
  );
  return {
    label: matches[0].code === q ? q : value.trim(),
    point,
  };
}
function selectPlace(p) {
  ++gpsRequest;
  origin = p;
  $("place").value = p?.label || "";
  if (!origin) $("radius").value = "";
  else if (!$("radius").value) $("radius").value = "50 km";
  render();
}
function submit() {
  const p = matchPlace($("place").value);
  if (origin && origin.label === $("place").value) return;
  if (p) selectPlace(p);
  else {
    $("error").textContent =
      "Elige una localidad o código postal de Andalucía.";
    $("place").focus();
  }
}
$("location").onsubmit = (e) => {
  e.preventDefault();
  submit();
};
$("place").oninput = () => {
  const q = clean($("place").value);
  if (!q) {
    selectPlace(null);
    return;
  }
  ++gpsRequest;
  if (origin && clean(origin.label) !== q) {
    origin = null;
    $("radius").value = "";
    render();
  }
  const options = places
    .filter(
      (p) =>
        p.code.startsWith(q) ||
        p.name.startsWith(q) ||
        p.variants?.some((v) => v.startsWith(q)),
    )
    .slice(0, 12);
  $("suggestions").replaceChildren(
    ...options.map((p) => new Option(p.label, p.label)),
  );
  if (
    places.some((p) => p.key === q && p.label === $("place").value) ||
    /^\d{5}$/.test(q)
  )
    submit();
};
$("gps").onclick = () => {
  const request = ++gpsRequest;
  const fail = () => {
    if (request === gpsRequest)
      $("error").textContent =
        "No se pudo obtener tu ubicación. Introduce una ciudad o un código postal.";
  };
  if (!navigator.geolocation) return fail();
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (request === gpsRequest)
        selectPlace({
          gps: true,
          label: "Mi ubicación",
          point: [coords.latitude, coords.longitude],
        });
    },
    fail,
    { timeout: 10000 },
  );
};
for (const k of [...fields, "open"])
  $(k).addEventListener(k === "query" ? "input" : "change", () => {
    if (k === "radius" && $("radius").value && !origin) {
      if ($("place").value && matchPlace($("place").value)) {
        submit();
        return;
      }
      $("radius").value = "";
      $("error").textContent = "Indica primero una ciudad o un código postal.";
      $("place").focus();
      return;
    }
    render();
  });
$("reset").onclick = () => {
  for (const k of fields) $(k).value = "";
  $("open").checked = false;
  advanced(false);
  history.replaceState(null, "", location.pathname);
  selectPlace(null);
};
async function load(file) {
  const r = await fetch(file, { cache: "no-cache" });
  if (!r.ok) throw Error(file);
  return r.json();
}
try {
  const [snapshot, index, centres, aliases] = await Promise.all([
    load("events.json"),
    load("places.json"),
    load("sima.json"),
    load("aliases.json"),
  ]);
  events = snapshot.events;
  $("updated").textContent =
    "Actualización semanal · Última consulta: " +
    new Date(snapshot.updated).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" });
  places = index.map(([code, town, province, lat, lng]) => {
    const label =
      code +
      " · " +
      (clean(town) === clean(province) ? province : town + ", " + province);
    return {
      code,
      province,
      name: clean(town),
      key: clean(label),
      label,
      point: [lat, lng],
    };
  });
  const towns = Object.values(centres).map(([town, province, lat, lng]) => {
    const label = town === province ? town : town + ", " + province;
    const name = clean(town);
    const variants = Object.entries(aliases[province] || {})
      .filter(([, target]) => clean(target) === name)
      .map(([alias]) => clean(alias));
    return {
      code: "",
      name,
      province,
      label,
      key: clean(label),
      point: [lat, lng],
      variants,
    };
  });
  places.unshift(...towns);
  for (const k of ["sport", "province", "level"]) {
    const values = [...new Set(events.map((e) => e[k]).filter(Boolean))].sort();
    $(k).append(...values.map((v) => new Option(v, v)));
  }
  const params = new URLSearchParams(location.search);
  for (const k of fields) $(k).value = params.get(k) || "";
  $("open").checked = params.has("open");
  // Keep the map visible when opening a shared search on a phone.
  advanced(false);
  origin = matchPlace(params.get("place") || "") || null;
  $("place").value = origin?.label || "";
  if (!origin) $("radius").value = "";
  render();
  // Recheck local deadlines without polling either provider.
  const signature = (now) =>
    JSON.stringify([day(now), ...events.map((e) => registrationStatus(e, now))]);
  let previous = signature(Date.now());
  function checkTime() {
    const current = signature(Date.now());
    if (previous === current) return;
    previous = current;
    const selected = activePopup?.map((e) => e.url);
    render(true);
    if (selected) {
      const remaining = shown.filter((e) => selected.includes(e.url));
      if (remaining.length) showPopup(remaining);
    }
  }
  setInterval(checkTime, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) checkTime();
  });
  if ($("query").value && shown.length === 1 && shown[0].point) {
    showPopup(shown);
  }
} catch (e) {
  console.error(e);
  $("count").textContent = "Error al cargar";
  $("error").textContent =
    "No se pudo cargar el calendario. Recarga la página.";
}
