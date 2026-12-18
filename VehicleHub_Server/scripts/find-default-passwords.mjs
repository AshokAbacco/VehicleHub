// VehicleHub/VehicleHub_Server/scripts/find-default-passwords.mjs
//
// READ-ONLY. Lists accounts that still have the old default password that the removed phone-OTP
// sign-in gave every new account (it is visible in this project's code, so anyone could use it).
// Changes nothing: change those passwords yourself (npm run set-password, or "Forgot password").
//
//   node scripts/find-default-passwords.mjs        (uses DATABASE_URL from .env)
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const OLD_DEFAULT = ["vehiclehub", "123"].join("@"); // the removed default
const prisma = new PrismaClient();
const mask = (v) => (v ? String(v).replace(/^(.{3}).*(.{2})$/, "$1***$2") : "-");

try {
  const users = await prisma.user.findMany({
    where: { password: { not: null } },
    select: { id: true, role: true, email: true, phone: true, password: true, createdAt: true },
  });
  const found = [];
  for (const u of users) if (await bcrypt.compare(OLD_DEFAULT, u.password)) found.push(u);
  console.log(`Checked ${users.length} accounts with a password. Old default password: ${found.length}.`);
  for (const u of found) {
    console.log(`  ${u.role.padEnd(9)} id ${u.id}  email ${mask(u.email)}  phone ${mask(u.phone)}  created ${u.createdAt.toISOString().slice(0, 10)}`);
  }
  if (found.some((u) => u.role === "ADMIN")) console.log("\n  ADMIN accounts above: change their passwords first.");
} finally {
  await prisma.$disconnect();
}
