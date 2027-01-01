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
