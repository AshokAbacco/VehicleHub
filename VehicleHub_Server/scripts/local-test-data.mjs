// Sample accounts and vehicles for `npm run local-test`. Only for the empty local test database.
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

if (!/@127\.0\.0\.1:5432\/vehiclehub_test$/.test(process.env.DATABASE_URL || "")) {
  console.error("Stopped: this is not the local test database.");
  process.exit(1);
}
const prisma = new PrismaClient();
if (await prisma.user.count()) {
  console.log("Test data is already there");
  process.exit(0);
}

const password = await bcrypt.hash("Local-test-1", 10);
const addUser = (email, fullName, role, phone) =>
  prisma.user.create({ data: { email, fullName, role, phone, password, isActive: true, isVerified: true } });
await addUser("admin@local.test", "Local Admin", "ADMIN");
await addUser("buyer@local.test", "Test Buyer", "BUYER", "+919000000002");
const seller = await addUser("dealer@local.test", "Test Dealer", "DEALER", "+919000000001");
await prisma.sellerProfile.create({
  data: { userId: seller.id, ownerName: "Test Dealer", businessName: "Test Motors", sellerType: "DEALER", verificationStatus: "APPROVED", whatsappNumber: "+919000000001" },
});

const category = async (name) =>
  (await prisma.category.findFirst({ where: { name } })) ||
  prisma.category.create({ data: { name, slug: name.toLowerCase() } });
const car = await category("Car");
const bike = await category("Bike");
const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=70`;
const photos = ["1519641471654-76ce0107ad1b", "1503376780353-7e6692767b70", "1494976388531-d1058494cdd8", "1558981403-c5f9899a28bc"].map(photo);

// verified / hide = show both tags and hidden contact details
const vehicles = [
  { title: "Maruti Swift VXI", brand: "Maruti", model: "Swift", price: 450000, mileage: 42000, year: 2019, fuelType: "Petrol", transmission: "Manual", city: "Pune", type: car, verified: true },
  { title: "Hyundai Creta SX", brand: "Hyundai", model: "Creta", price: 1150000, mileage: 31000, year: 2021, fuelType: "Diesel", transmission: "Automatic", city: "Mumbai", type: car, hide: true },
  { title: "Honda City ZX", brand: "Honda", model: "City", price: 890000, mileage: 55000, year: 2020, fuelType: "Petrol", transmission: "Automatic", city: "Bengaluru", type: car },
  { title: "Royal Enfield Classic 350", brand: "Royal Enfield", model: "Classic 350", price: 145000, mileage: 12000, year: 2022, fuelType: "Petrol", transmission: "Manual", city: "Pune", type: bike, verified: true },
];
for (const [i, { type, verified = false, hide = false, ...v }] of vehicles.entries()) {
  await prisma.vehicle.create({
    data: {
      ...v,
      state: "India", location: "MG Road", pincode: "411045", ownership: 1, negotiable: true,
      description: "Sample vehicle for testing.",
      categoryId: type.id, vehicleType: type.name, sellerId: seller.id,
      status: "AVAILABLE", isApproved: true, isVerified: verified, verificationPending: !verified, verificationOption: "UNVERIFIED",
      ownerName: "Test Dealer", ownerPhone: "+919000000001", registrationNumber: "MH12AB1234",
      thumbnail: photos[i], images: [photos[i], photos[(i + 1) % photos.length]],
      hidePhone: hide, hideLocation: hide, hideRegistrationNumber: hide,
    },
  });
}
console.log("Test accounts and 4 sample vehicles added");
process.exit(0);
