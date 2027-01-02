import test from "node:test";
import assert from "node:assert/strict";
import { period, km, search } from "../public/search.js";
const event = {
  title: "Prueba 10K Máster",
  start: "2027-01-03",
  end: "2027-01-05",
  point: [36.72, -4.42],
  sport: "Ruta",
};
const filters = { period: "custom", from: "2027-01-04", to: "2027-01-04" };
test("weekends in Madrid", () => {
  assert.deepEqual(period("week", "", "", "2027-01-01"), [
    "2027-01-02",
    "2027-01-03",
  ]);
  assert.deepEqual(period("week", "", "", "2027-01-03"), [
    "2027-01-03",
    "2027-01-03",
  ]);
});
test("overlap, accents, unknown registration and title hints", () => {
  const find = (opts) => search([event], null, { ...filters, ...opts }).length;
  assert.equal(
    find({ distance: "10 km", category: "Máster", query: "master" }),
    1,
  );
  for (const opts of [
    { open: true },
    { sport: "Trail" },
    { distance: "5 km" },
    { from: "2027-01-06" },
  ])
    assert.equal(find(opts), 0);
});
test("radius excludes unknown and distant locations", () => {
  const nearby = { ...event, point: [36.75, -3.87] };
  assert.equal(Math.round(km(event.point, nearby.point)), 49);
  const list = search([nearby, event, { ...event, point: null }], event.point, {
    ...filters,
    radius: "50 km",
  });
  assert.deepEqual(
    list.map((e) => e.point),
    [event.point, nearby.point],
  );
});

test("calendar months include both boundaries, leap days and year rollover", () => {
  assert.deepEqual(period("month", "", "", "2027-01-21"), [
    "2027-01-01",
    "2027-01-31",
  ]);
  assert.deepEqual(period("next", "", "", "2027-12-31"), [
    "2028-01-01",
    "2028-01-31",
  ]);
  assert.deepEqual(period("next", "", "", "2028-01-31"), [
    "2028-02-01",
    "2028-02-29",
  ]);
});

test("date wins over proximity, ties use distance", () => {
  const race = (start, point) => ({ ...event, start, end: start, point });
  const far = race("2027-01-31", [36.75, -3.95]);
  const near = race("2027-01-31", event.point);
  const later = race("2027-02-01", event.point);
  const list = search([later, far, near], event.point, {
    ...filters,
    from: "2027-01-01",
    to: "2027-02-28",
    radius: "50 km",
  });
  assert.deepEqual(
    list.map((e) => e.point),
    [near.point, far.point, later.point],
  );
  assert.deepEqual(
    list.map((e) => e.start),
    [near.start, far.start, later.start],
  );
});

test("one result on either disputed date, through either source", () => {
  const race = {
    ...event,
    alternate: "2027-01-06",
    precision: "town",
    links: [
      { source: "FAA", title: event.title },
      { source: "Dorsalchip", title: "Carrera de Málaga" },
    ],
  };
  const selected = search(
    [race],
    null,
    { provider: "Dorsalchip", precision: "town", query: "malaga" },
    ["2027-01-06", "2027-01-06"],
  );
  assert.equal(selected.length, 1);
  assert.equal(selected[0].displayDate, "2027-01-06");
  assert.equal(search([race], null, { ...filters, provider: "FAA" }).length, 1);
  assert.equal(
    search([race], null, { ...filters, precision: "venue" }).length,
    0,
  );
});

test("weekly snapshot changes registration at the Madrid deadline even for merged races", () => {
  const race = {
    ...event,
    status: "Inscripciones abiertas",
    links: [
      { source: "FAA", title: event.title },
      { source: "Dorsalchip", title: event.title, closesAt: "2027-01-03T14:00:00+01:00" },
    ],
  };
  const find = (time, open) =>
    search([race], null, { ...filters, open }, undefined, Date.parse(time));
  assert.equal(find("2027-01-03T12:59:59Z", true).length, 1);
  assert.equal(find("2027-01-03T13:00:00Z", true).length, 0);
  assert.equal(find("2027-01-03T13:00:00Z", false)[0].status, "Inscripciones cerradas");
  assert.equal(race.status, "Inscripciones abiertas");
});

test("future opening, early closure and legacy dates", () => {
  const at = (status, times, iso) =>
    search([{ ...event, status, links: [{ source: "Dorsalchip", title: event.title, ...times }] }],
      null, filters, undefined, Date.parse(iso))[0].status;
  const times = { opensAt: "2027-01-02T10:00:00+01:00", closesAt: "2027-01-03T14:00:00+01:00" };
  assert.equal(at("Próximamente", times, "2027-01-02T08:59Z"), "Próximamente");
  assert.equal(at("Próximamente", times, "2027-01-02T09:00Z"), "Inscripciones abiertas");
  assert.equal(at("Inscripciones cerradas", times, "2027-01-02T11:00Z"), "Inscripciones cerradas");
  assert.equal(at("Inscripciones abiertas", { deadline: "2027-01-02" }, "2027-01-02T23:00Z"), "Inscripciones cerradas");
});
