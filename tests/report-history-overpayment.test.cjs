const test = require("node:test");
const assert = require("node:assert/strict");
const { prepareShop } = require("tsx/cjs/api").require(
  "../scripts/rubber-doggies-report-history.ts",
  __filename,
);

test("overpayment including account credit leaves ticket 100 intact and the next ticket closes", async () => {
  function ticket(n, credit) {
    return {
      id: String(n),
      orderNumber: n,
      accountCreditCents: credit,
      payments: [{ amount: "8.00" }],
      salesTaxCents: 0,
      tipCents: 0,
      scheduledStart: new Date("2026-10-10T15:00Z"),
      assignments: [],
      pets: [{ pet: { id: "dog" } }],
      lines: [
        {
          id: "line" + n,
          petId: "dog",
          lineType: "SERVICE",
          description: "Groom",
          totalCents: 1000,
        },
      ],
    };
  }
  const tickets = [ticket(100, 201), ticket(101, 100)];
  const writes = [];
  const record = (key) => async (arg) => writes.push([key, arg]);
  const pkg = {
    id: "pkg",
    name: "Groom",
    locationPricing: [],
    items: ["PREP", "BATH", "GROOM"].map((role) => ({
      role,
      quantity: 1,
      serviceId: role,
      service: { active: true, name: role, durationMin: 10 },
    })),
  };
  const tx = {
    tenantSetting: { findUnique: async () => null },
    package: { findMany: async () => [pkg] },
    location: {
      findMany: async () => [{ id: "loc", timezone: "America/Chicago" }],
    },
    ticket: {
      findMany: async (q) => (q.include ? tickets : []),
      update: record("close"),
    },
    ticketLine: {
      findMany: async () => [],
      deleteMany: record("delete"),
      createMany: record("lines"),
    },
    payment: { create: record("pay") },
    auditEntry: { create: record("audit") },
  };
  const result = await prepareShop(tx, "shop");
  assert.deepEqual(result.skippedOverpaid, [100]);
  assert.equal(result.closed, 1);
  assert.equal(result.convertedDogs, 1);
  assert.deepEqual(
    writes.map(([key]) => key),
    ["delete", "lines", "pay", "close", "audit"],
  );
  const [del, lines, payment, close, audit] = writes.map(([, args]) => args);
  assert.equal(del.where.ticketId, "101");
  assert.ok(
    lines.data.length === 3 && lines.data.every((l) => l.ticketId === "101"),
  );
  assert.equal(payment.data.ticketId, "101");
  assert.equal(
    Math.round(Number(payment.data.amount) * 100) + 900,
    close.data.totalCents,
  );
  assert.equal(close.where.id, "101");
  assert.equal(audit.data.entityId, "101");
});
