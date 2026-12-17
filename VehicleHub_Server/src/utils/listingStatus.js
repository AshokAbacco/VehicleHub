// VehicleHub/VehicleHub_Server/src/utils/listingStatus.js
// One definition of "on sale" and "waiting for the admin", shared by the public list,
// the admin queue and the app API.
import { prisma } from "../config/db.js";

export const LIVE_STATUSES = ["AVAILABLE", "APPROVED"];
export const LIVE_WHERE = { isApproved: true, status: { in: LIVE_STATUSES } };
export const isLive = (v) => Boolean(v?.isApproved) && LIVE_STATUSES.includes(v?.status);

// Live "Unverified" listings waiting for verification + listings that are not on sale yet
// (rejected ones the seller corrected, and older submissions from before live-first)
export const AWAITING_REVIEW_WHERE = {
  OR: [{ status: "PENDING" }, { status: { in: LIVE_STATUSES }, verificationPending: true }],
};

export const notifyAdmins = async ({ title, message, metadata }) => {
  const admins = await prisma.user.findMany({ where: { role: "ADMIN", isActive: true }, select: { id: true } });
  if (!admins.length) return;
  await prisma.notification.createMany({
    data: admins.map((a) => ({ userId: a.id, type: "SYSTEM_ALERT", title, message, metadata })),
  });
};
