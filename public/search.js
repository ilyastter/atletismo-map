export const clean = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
export const day = (date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(date);
export function period(value, from, to, today = day(new Date())) {
  const d = new Date(today + "T12:00Z");
  const add = (n) => new Date(+d + n * 86400000).toISOString().slice(0, 10);
  if (value === "custom") return [from || today, to];
  if (value === "month" || value === "next") {
    const month = d.getUTCMonth() + (value === "next" ? 1 : 0);
    const boundary = (offset, day) =>
      new Date(Date.UTC(d.getUTCFullYear(), month + offset, day))
        .toISOString()
        .slice(0, 10);
    return [boundary(0, 1), boundary(1, 0)];
  }
  if (value === "week") {
    const sunday = (7 - d.getUTCDay()) % 7;
    return [add(Math.max(0, sunday - 1)), add(sunday)];
  }
  return [today, value ? add(Number(value) - 1) : ""];
}

export function km([a, b], [c, d]) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((a - c) * r) / 2) ** 2 +
    Math.cos(a * r) * Math.cos(c * r) * Math.sin(((b - d) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

function mentions(title, filters) {
  const name = clean(title);
  const distances = {
    "5 km": /\b5\s*k(?:m)?\b/,
    "10 km": /\b10\s*k(?:m)?\b/,
    "Media maratón": /\bmedi[ao] maraton\b/,
  };
  return (
    (!filters.distance || distances[filters.distance]?.test(name)) &&
    (!filters.category || name.includes(clean(filters.category)))
  );
}

export function registrationStatus(event, now = Date.now()) {
  const link = event.links?.find((item) => item.source === "Dorsalchip");
  if (!link || event.status === "Inscripciones cerradas") return event.status;
  // Older snapshots stored only the inclusive final calendar day.
  if (now >= Date.parse(link.closesAt) ||
      (!link.closesAt && link.deadline && day(now) > link.deadline))
    return "Inscripciones cerradas";
  if (event.status === "Próximamente" && now >= Date.parse(link.opensAt))
    return "Inscripciones abiertas";
  return event.status;
}

export function search(
  events,
  origin,
  filters,
  range = period(filters.period, filters.from, filters.to),
  now = Date.now(),
) {
  const [start, end] = range;
  const limit = parseInt(filters.radius);
  return events
    .map((e) => ({ ...e, status: registrationStatus(e, now) }))
    .filter(
      (e) =>
        (!end || end >= start) &&
        (!filters.provider ||
          e.links.some((link) => link.source === filters.provider)) &&
        (!filters.precision || e.precision === filters.precision) &&
        (e.links || [e]).some(
          (link) =>
            mentions(link.title, filters) &&
            clean(link.title).includes(clean(filters.query || "")),
        ) &&
        ((e.end >= start && (!end || e.start <= end)) ||
          (e.alternate &&
            e.alternate >= start &&
            (!end || e.alternate <= end))) &&
        ["sport", "province", "level"].every(
          (k) => !filters[k] || filters[k] === e[k],
        ) &&
        (!filters.open || e.status === "Inscripciones abiertas"),
    )
    .map((e) => ({
      displayDate:
        e.alternate && (e.end < start || (end && e.start > end))
          ? e.alternate
          : e.start,
      ...e,
      distance: origin && e.point ? km(origin, e.point) : Infinity,
    }))
    .filter((e) => !limit || e.distance <= limit)
    .sort(
      (a, b) =>
        a.displayDate.localeCompare(b.displayDate) ||
        a.distance - b.distance ||
        a.title.localeCompare(b.title, "es"),
    );
}
