import { createHash } from "node:crypto";
import { Prisma, PrismaClient, PaymentType } from "@prisma/client";
import { allocatePackage } from "../src/lib/package-lines";
import { ticketSettledCents } from "../src/lib/ticket-settlement";
import { finalizeTicketCommissions } from "../src/lib/employee-compensation";
import { localToInstant, wallTime } from "../src/lib/operating-hours";
import { attendanceFor, attendanceKey } from "../src/lib/customer-attendance";
import { groomingEligibility } from "../src/lib/breed-classification";
import { loadBreeds } from "../src/lib/breed-store";

const marker = "REPORT_TEST_HISTORY_2026_12_07_V1";
const shop = "Rubber Doggies Grooming";
const tenders: PaymentType[] = [
  "CASH",
  "CHECK",
  "VISA",
  "MASTERCARD",
  "DISCOVER",
  "AMEX",
];
const openStates = [
  "OPEN",
  "CONFIRMED",
  "CHECKED_IN",
  "IN_PROGRESS",
  "READY",
] as const;
const catalog = {
  items: { include: { service: true }, orderBy: { sortOrder: "asc" } },
  locationPricing: true,
} as const;
type Package = Prisma.PackageGetPayload<{ include: typeof catalog }>;
const rank = (id: string, purpose: string) =>
  createHash("sha256")
    .update(marker + purpose + id)
    .digest()
    .readUInt32BE(0);
const washName = (name: string) =>
  /full[ -]?wash|\bbath\b(?!.*groom)/i.test(name);
const fits = (p: Package, wash: boolean) =>
  p.items.length === (wash ? 2 : 3) &&
  p.items.every((i) => i.service?.active && i.quantity > 0) &&
  washName(p.name) === wash;

export async function prepareShop(
  tx: Prisma.TransactionClient,
  tenantId: string,
) {
  const summary = {
    closed: 0,
    convertedDogs: 0,
    skippedOverpaid: [] as number[],
    tipped: 0,
    confirmed: 0,
    futureAppointments: 0,
  };
  const breeds = await loadBreeds(tx, tenantId);
  const packages = await tx.package.findMany({
    where: { tenantId, active: true },
    include: catalog,
    orderBy: { id: "asc" },
  });
  async function fallback(wash: boolean) {
    const name = wash
      ? "Full Wash (report sample)"
      : "Grooming (report sample)";
    const existing = packages.find((p) => p.name === name && fits(p, wash));
    if (existing) return existing;
    const roles = wash
      ? (["PREP", "BATH"] as const)
      : (["PREP", "BATH", "GROOM"] as const);
    const items = [];
    for (const role of roles) {
      const item = packages
        .flatMap((p) => p.items)
        .find(
          (i) =>
            i.role === role &&
            i.service?.active &&
            i.service.tenantId === tenantId,
        );
      const service =
        item?.service ??
        (await tx.service.findFirst({
          where: { tenantId, active: true, workflowRole: role },
          orderBy: { id: "asc" },
        }));
      if (!service) throw Error("Missing " + role + " service for " + name);
      items.push({
        tenantId,
        role,
        serviceId: service.id,
        sortOrder: items.length,
        quantity: 1,
      });
    }
    const source = packages.find((p) => washName(p.name) === wash);
    const p = await tx.package.create({
      data: {
        tenantId,
        name,
        basePriceCents: source?.basePriceCents ?? (wash ? 6500 : 8000),
        items: { create: items },
      },
      include: catalog,
    });
    packages.push(p);
    return p;
  }
  for (const loc of await tx.location.findMany({ where: { tenantId } })) {
    const zone = loc.timezone || "America/Chicago";
    const start = localToInstant("2026-09-16T00:00", zone),
      end = localToInstant("2026-12-08T00:00", zone);
    const tickets = await tx.ticket.findMany({
      where: {
        tenantId,
        locationId: loc.id,
        status: { in: [...openStates] },
        scheduledStart: { gte: start, lt: end },
      },
      include: {
        pets: { include: { pet: true } },
        payments: true,
        lines: { orderBy: { sortOrder: "asc" } },
        assignments: true,
      },
      orderBy: { id: "asc" },
    });
    for (const ticket of tickets) {
      const serviceLines = ticket.lines.filter(
        (l) =>
          l.lineType === "SERVICE" &&
          !/^(MEMBERSHIP|PREPAID|GIFT_CARD|ACCOUNT)/.test(l.sourceKey || ""),
      );
      const bookedIds = new Set(
        serviceLines.map((l) => l.petId).filter(Boolean),
      );
      const pets = ticket.pets
        .map((p) => p.pet)
        .filter((p) =>
          bookedIds.size
            ? bookedIds.has(p.id)
            : !ticket.lines.length || serviceLines.length > 0,
        );
      if (pets.length > 1 && serviceLines.some((l) => !l.petId))
        throw Error(
          "Review unassigned service on ticket " + ticket.orderNumber,
        );
      if (!pets.length) continue; // Retail-only tickets have no booked dog.
      const at = ticket.scheduledStart!;
      const replacedIds: string[] = [];
      const newLines: Prisma.TicketLineCreateManyInput[] = [];
      let convertedDogs = 0;
      for (const pet of pets) {
        const lines = serviceLines.filter(
          (l) => l.petId === pet.id || (!l.petId && pets.length === 1),
        );
        const original = packages.find((p) =>
          lines.some((l) => l.packageId === p.id),
        );
        const wash = original
          ? washName(original.name)
          : lines.some((l) => washName(l.packageName || l.description)) &&
            !lines.some(
              (l) =>
                l.role === "GROOM" && !washName(l.packageName || l.description),
            );
        const candidates = packages.filter(
          (p) =>
            fits(p, wash) &&
            groomingEligibility(
              pet,
              {
                minimumWeightLbs: p.minimumWeightLbs?.toString(),
                maximumWeightLbs: p.maximumWeightLbs?.toString(),
                groomingRules: p.groomingRules as Parameters<
                  typeof groomingEligibility
                >[1]["groomingRules"],
              },
              breeds,
            ).status === "eligible",
        );
        const pkg =
          candidates.find((p) => p.id === original?.id) ||
          candidates.find((p) => p.id === pet.preferredPackageId) ||
          candidates.find((p) => p.name.includes("(report sample)")) ||
          candidates[0] ||
          (await fallback(wash));
        if (
          lines.length === pkg.items.length &&
          pkg.items.every(
            (item, i) =>
              lines[i].packageId === pkg.id &&
              lines[i].serviceId === item.serviceId &&
              lines[i].packageGroupKey,
          )
        )
          continue;
        const localPrice = pkg.locationPricing.find(
          (price) => price.active && price.locationId === loc.id,
        );
        const net = lines.length
          ? lines.reduce((s, l) => s + l.totalCents, 0)
          : (localPrice?.priceOverrideCents ??
            Math.round(
              pkg.basePriceCents *
                (1 + Number(localPrice?.priceAdjustmentPct || 0) / 100),
            ));
        const split = allocatePackage(
          net,
          pkg.items.map((i) => i.quantity),
        );
        const assigned = ticket.assignments.find(
          (a) => a.role === "GROOMER",
        )?.userId;
        replacedIds.push(...lines.map((l) => l.id));
        newLines.push(
          ...pkg.items.map((i, index): Prisma.TicketLineCreateManyInput => ({
            ...split[index],
            ticketId: ticket.id,
            petId: pet.id,
            packageId: pkg.id,
            packageName: pkg.name,
            packageGroupKey: pet.id + ":" + pkg.id,
            serviceId: i.serviceId,
            lineType: "SERVICE",
            role: i.role,
            sortOrder: pets.indexOf(pet) * 10 + index,
            description: pkg.name + " · " + i.service!.name,
            durationMin: i.service!.durationMin,
            assignedUserId:
              lines.find((l) => l.role === i.role && l.assignedUserId)
                ?.assignedUserId ??
              assigned ??
              null,
            commissionPct: i.service!.commissionPct,
          })),
        );
        convertedDogs++;
      }
      const removed = new Set(replacedIds);
      const subtotal =
        ticket.lines.reduce(
          (sum, line) => sum + (removed.has(line.id) ? 0 : line.totalCents),
          0,
        ) + newLines.reduce((sum, line) => sum + (line.totalCents ?? 0), 0);
      const paid = ticketSettledCents(ticket);
      // An unexplained surplus is never a sample tip. Leave the entire ticket for review.
      if (paid > subtotal + ticket.salesTaxCents + ticket.tipCents) {
        summary.skippedOverpaid.push(ticket.orderNumber);
        continue;
      }
      const tip =
        ticket.tipCents ||
        Math.round(
          (subtotal *
            [0, 0, 0, 10, 15, 18, 20, 22][rank(ticket.id, "tip") % 8]) /
            100,
        );
      const total = subtotal + ticket.salesTaxCents + tip;
      if (replacedIds.length)
        await tx.ticketLine.deleteMany({
          where: { ticketId: ticket.id, id: { in: replacedIds } },
        });
      if (newLines.length) await tx.ticketLine.createMany({ data: newLines });
      summary.convertedDogs += convertedDogs;
      if (paid < total)
        await tx.payment.create({
          data: {
            tenantId,
            ticketId: ticket.id,
            amount: ((total - paid) / 100).toFixed(2),
            paymentType: tenders[rank(ticket.id, "tender") % tenders.length],
            paidAt: at,
            externalId: "report-sample:" + ticket.id,
          },
        });
      await finalizeTicketCommissions(tx, tenantId, ticket.id);
      await tx.ticket.update({
        where: { id: ticket.id },
        data: {
          tipCents: tip,
          totalCents: total,
          closedAt: at,
          status: "CLOSED",
          displayStatus: null,
        },
      });
      await tx.auditEntry.create({
        data: {
          tenantId,
          entityType: "TICKET",
          entityId: ticket.id,
          customerId: ticket.customerId,
          actorType: "SYSTEM",
          action: "CLOSE",
          occurredAt: at,
          summary: "Closed for report testing with simulated tender.",
          details: { batch: marker, totalCents: total, tipCents: tip },
        },
      });
      summary.closed++;
      if (tip) summary.tipped++;
    }
    const future = await tx.ticket.findMany({
      where: {
        tenantId,
        locationId: loc.id,
        status: { in: ["OPEN", "CONFIRMED"] },
        scheduledStart: { gte: end },
      },
      select: {
        id: true,
        status: true,
        customerId: true,
        scheduledStart: true,
      },
    });
    const days = new Map<string, typeof future>();
    for (const t of future) {
      const day = wallTime(t.scheduledStart!, zone).slice(0, 10);
      const group = days.get(day) || [];
      group.push(t);
      days.set(day, group);
    }
    for (const group of days.values()) {
      summary.futureAppointments += group.length;
      const settings = await tx.tenantSetting.findMany({
        where: {
          tenantId,
          settingKey: { in: group.map((t) => attendanceKey(t.id)) },
        },
      });
      const existing = new Map(settings.map((s) => [s.settingKey, s.value]));
      const candidates = group
        .filter(
          (t) =>
            t.status === "OPEN" &&
            !attendanceFor(existing.get(attendanceKey(t.id)), t.scheduledStart)
              .confirmedAt,
        )
        .sort(
          (a, b) =>
            rank(a.id, "confirm") - rank(b.id, "confirm") ||
            a.id.localeCompare(b.id),
        );
      const needed = Math.max(
        0,
        Math.round(group.length * 0.6) - (group.length - candidates.length),
      );
      for (const t of candidates.slice(0, needed)) {
        const settingKey = attendanceKey(t.id),
          current = attendanceFor(existing.get(settingKey), t.scheduledStart);
        const value = {
          ...current,
          revision: current.revision + 1,
          confirmedAt: new Date().toISOString(),
        };
        await tx.tenantSetting.upsert({
          where: { tenantId_settingKey: { tenantId, settingKey } },
          create: { tenantId, settingKey, value },
          update: { value },
        });
        await tx.ticket.update({
          where: { id: t.id },
          data: { status: "CONFIRMED", displayStatus: null },
        });
        await tx.auditEntry.create({
          data: {
            tenantId,
            actorType: "SYSTEM",
            entityType: "TICKET",
            entityId: t.id,
            customerId: t.customerId,
            action: "CUSTOMER_ATTENDANCE_CONFIRMED",
            summary: "Sample confirmation for report testing.",
            details: { batch: marker },
          },
        });
        summary.confirmed++;
      }
    }
  }
  return summary;
}
export async function applyReportHistory(db: PrismaClient) {
  const shops = await db.tenant.findMany({
    where: { name: shop },
    select: { id: true, name: true },
  });
  if (!shops.length) return;
  if (shops.length !== 1 || shops[0].name !== shop)
    throw Error(
      "Report testing requires exactly one matching Rubber Doggies Grooming shop.",
    );
  const tenantId = shops[0].id;
  return db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM Tenant WHERE id=${tenantId} FOR UPDATE`;
      const where = { tenantId_settingKey: { tenantId, settingKey: marker } };
      if (await tx.tenantSetting.findUnique({ where })) return;
      const summary = await prepareShop(tx, tenantId);
      await tx.tenantSetting.create({
        data: { tenantId, settingKey: marker, value: summary },
      });
      return summary;
    },
    {
      timeout: 600000,
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}
