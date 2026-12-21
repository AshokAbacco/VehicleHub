// VehicleHub/VehicleHub_Server/src/utils/vehicleLinks.js
// Deciding whether a vehicle can be hard-deleted.
// Inquiry, Order, Inspection, Review, Loan and Payment point at Vehicle with no cascade,
// so Postgres refuses the delete while any of them exist. Wishlist / CartItem rows are
// removed with the vehicle; status history and purchase requests cascade.
import { prisma } from "../config/db.js";

/** Number of records that keep this vehicle from being deleted (0 = safe to delete) */
export const countBlockingLinks = async (vehicleId) => {
  const where = { vehicleId };
  const counts = await Promise.all([
    prisma.inquiry.count({ where }),
    prisma.order.count({ where }),
    prisma.inspection.count({ where }),
    prisma.review.count({ where }),
    prisma.loan.count({ where }),
    prisma.payment.count({ where }),
  ]);
  return counts.reduce((sum, n) => sum + n, 0);
};

/**
 * True for a foreign-key refusal, however Prisma reports it.
 * Outside a transaction it is P2003; inside $transaction([...]) it can come back as a plain
 * ConnectorError carrying the Postgres code (23503 foreign_key_violation / 23001 restrict_violation).
 */
export const isForeignKeyError = (err) => {
  if (!err) return false;
  if (["P2003", "P2014"].includes(err.code)) return true;
  const text = String(err.message || "");
  return /23503|23001|foreign key constraint|violates RESTRICT/i.test(text);
};

/** Linked records per type, for the admin's delete dialog */
export const linkSummary = async (vehicleId) => {
  const where = { vehicleId };
  const orderIds = (await prisma.order.findMany({ where, select: { id: true } })).map((o) => o.id);
  const [inquiries, orders, inspections, reviews, loans, payments] = await Promise.all([
    prisma.inquiry.count({ where }),
    Promise.resolve(orderIds.length),
    prisma.inspection.count({ where }),
    prisma.review.count({ where }),
    prisma.loan.count({ where }),
    // payments made for this vehicle, or for one of its orders
    prisma.payment.count({ where: { OR: [{ vehicleId }, ...(orderIds.length ? [{ orderId: { in: orderIds } }] : [])] } }),
  ]);
  const counts = { inquiries, orders, inspections, reviews, loans, payments };
  return { counts, total: Object.values(counts).reduce((s, n) => s + n, 0) };
};

/**
 * Permanently removes a vehicle and every record linked to it, in one transaction.
 * Payments first (they point at orders), then orders and the other linked rows, then the vehicle
 * (status history and purchase requests cascade). Chat conversations only keep the id as text.
 */
export const purgeVehicle = async (vehicleId) => {
  const where = { vehicleId };
  const orderIds = (await prisma.order.findMany({ where, select: { id: true } })).map((o) => o.id);
  return prisma.$transaction([
    prisma.payment.deleteMany({ where: { OR: [{ vehicleId }, ...(orderIds.length ? [{ orderId: { in: orderIds } }] : [])] } }),
    prisma.order.deleteMany({ where }),
    prisma.inspection.deleteMany({ where }),
    prisma.inquiry.deleteMany({ where }),
    prisma.review.deleteMany({ where }),
    prisma.loan.deleteMany({ where }),
    prisma.wishlist.deleteMany({ where }),
    prisma.cartItem.deleteMany({ where }),
    prisma.vehicle.delete({ where: { id: vehicleId } }),
  ]);
};