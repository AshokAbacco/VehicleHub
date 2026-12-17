import { prisma } from "../config/db.js";
import { toPublicVehicle } from "../utils/vehicleDto.js";

class WishlistModel {
  async add(data) {
    return prisma.wishlist.create({ data });
  }
  async findByUser(userId) {
    const rows = await prisma.wishlist.findMany({
      where: { userId },
      include: { vehicle: true },
    });
    return rows.map((r) => ({ ...r, vehicle: toPublicVehicle(r.vehicle) }));
  }
  async remove(userId, vehicleId) {
    return prisma.wishlist.deleteMany({ where: { userId, vehicleId } });
  }
}

export default new WishlistModel();
