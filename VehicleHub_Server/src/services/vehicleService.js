// services/vehicleService.js
import { prisma } from "../config/db.js";
import { paginate } from "../utils/pagination.js";
import { toPublicVehicle } from "../utils/vehicleDto.js";
import { LIVE_WHERE } from "../utils/listingStatus.js";

const slugify = (title = "") =>
  title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") +
  "-" +
  Date.now().toString(36);

class VehicleService {
  async createVehicle(payload) {
    return prisma.vehicle.create({
      data: { ...payload, slug: slugify(payload.title) },
    });
  }

  async getAllVehicles(query = {}) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = {};

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: "insensitive" } },
        { brand: { contains: query.search, mode: "insensitive" } },
        { model: { contains: query.search, mode: "insensitive" } },
      ];
    }

    // Public listing: only vehicles that are on sale, whatever ?status= asks for.
    // (Admins use /api/admin/vehicles, sellers /api/vehicles/my/listings.)
    Object.assign(where, LIVE_WHERE);

    if (query.brand) where.brand = { equals: query.brand, mode: "insensitive" };
    if (query.fuelType) where.fuelType = query.fuelType;
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.category) {
      where.category = { name: { equals: query.category, mode: "insensitive" } };
    }
    if (query.isFeatured !== undefined)
      where.isFeatured =
        query.isFeatured === true || query.isFeatured === "true";

    const [rows, total] = await Promise.all([
      prisma.vehicle.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: { category: { select: { id: true, name: true } } },
      }),
      prisma.vehicle.count({ where }),
    ]);

    const vehicles = rows.map((v) => toPublicVehicle(v));

    // `vehicles` is what SearchPage reads; `items` kept for older callers
    return { vehicles, items: vehicles, total, page, limit };
  }

  async getHomepageVehicles() {
    const where = {
      isApproved: true,
      status: "AVAILABLE",
    };
    const rows = await prisma.vehicle.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: { category: { select: { id: true, name: true } } },
    });
    const vehicles = rows.map((v) => toPublicVehicle(v));

    const byCategory = vehicles.reduce((groups, vehicle) => {
      const category = vehicle.category || "Other";
      if (!groups[category]) groups[category] = [];
      groups[category].push(vehicle);
      return groups;
    }, {});

    return {
      categories: Object.keys(byCategory),
      byCategory,
      electric: vehicles.filter((vehicle) => vehicle.fuelType === "Electric"),
      latest: vehicles.slice(0, 8),
    };
  }

  async getVehicleById(id) {
    return prisma.vehicle.findUnique({ where: { id } });
  }

  async updateVehicle(id, payload) {
    return prisma.vehicle.update({ where: { id }, data: payload });
  }

  async deleteVehicle(id) {
    return prisma.vehicle.delete({ where: { id } });
  }
}

// ✅ Export as default for ES modules
export default new VehicleService();