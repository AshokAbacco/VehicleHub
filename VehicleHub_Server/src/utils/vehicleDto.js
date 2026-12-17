// VehicleHub/VehicleHub_Server/src/utils/vehicleDto.js
// One place that turns a Vehicle row into what the frontend pages read.
// The Add/Edit Vehicle forms use names like kmDriven / manufacturingYear / sellerName,
// while the database uses mileage / year / ownerName — every API returns both.

const isFuture = (d) => Boolean(d) && new Date(d).getTime() > Date.now();

export const toVehicleDTO = (v) => {
  if (!v) return v;
  const { category, seller, ...rest } = v;
  const profile = seller?.sellerProfile;
  const profileType = profile?.sellerType === "DEALER" ? "Dealer" : profile?.sellerType === "INDIVIDUAL" ? "Individual" : null;
  return {
    ...rest,
    category: category?.name || v.vehicleType || null,
    categoryId: v.categoryId,

    // Seller (listing contact first, then the seller's account / business profile)
    sellerName: v.ownerName || profile?.businessName || profile?.ownerName || seller?.fullName || null,
    sellerBusinessName: profile?.businessName || null,
    sellerVerified: profile ? profile.verificationStatus === "APPROVED" : undefined,
    mobileNumber: v.ownerPhone || seller?.phone || null,
    email: v.ownerEmail || seller?.email || null,
    sellerType: v.sellerType || profileType,

    // Form-name aliases
    kmDriven: v.mileage, // Vehicle.mileage stores km driven
    manufacturingYear: v.year,
    vin: v.vinNumber || v.chassisNumber || null,
    vehicleCondition: v.condition,
    area: v.location,
    accidentHistory: v.accidental,
    loanPending: v.loanRunning,
    rcAvailable: Boolean(v.rcFront || v.rcBack),
    insuranceAvailable: Boolean(v.insuranceDocument || v.insuranceCompany) && (!v.insuranceExpiry || isFuture(v.insuranceExpiry)),
    pollutionCertificate: Boolean(v.pollutionDocument) || isFuture(v.pollutionValidTill),
    serviceBook: v.serviceBook || v.serviceHistory || null,
    documents: v.documentImages || [],
  };
};

// ------------------------------------------------------------
// PUBLIC VIEW — what buyers (website and Motor Konnect app) may see.
// An allow-list: a new Vehicle column stays private until it is added here.
// Documents, VIN / engine / chassis numbers, owner email, loan and sale details are never public.
// ------------------------------------------------------------
const PUBLIC_FIELDS = [
  "id", "slug", "title", "description", "brand", "model", "variant", "category", "categoryId", "brandId", "vehicleType",
  "sellerId", "sellerName", "sellerBusinessName", "sellerType", "sellerVerified",
  "price", "negotiable", "emiAvailable",
  "year", "manufacturingYear", "registrationYear", "mileage", "kmDriven", "fuelType", "transmission", "bodyType",
  "ownership", "color", "engineCapacity", "seatingCapacity", "registrationState", "city", "state",
  "insuranceExpiry", "insuranceType", "fitnessValidTill", "pollutionValidTill",
  "images", "thumbnail", "interiorImages", "exteriorImages", "videoUrl",
  "features", "airbags", "abs", "sunroof", "alloyWheels", "bluetooth", "touchscreen", "reverseCamera", "parkingSensors",
  "powerSteering", "powerWindows", "ac", "cruiseControl", "keylessEntry",
  "status", "isFeatured", "isApproved", "isVerified", "verificationOption", "views", "favorites",
  "publishedAt", "soldAt", "createdAt", "updatedAt",
  "condition", "vehicleCondition", "driveType", "gearBox", "maxPower", "maxTorque", "topSpeed", "fuelTankCapacity",
  "bootSpace", "groundClearance", "frontTyreCondition", "rearTyreCondition", "spareTyreAvailable",
  "serviceHistory", "lastServiceDate", "engineCondition", "tyreCondition", "batteryCondition", "floodDamage",
  "accidental", "accidentHistory", "accidentDescription", "nocAvailable", "numberOfKeys",
  "rcAvailable", "insuranceAvailable", "pollutionCertificate", "hidePhone", "hideLocation", "hideRegistrationNumber",
];

/** Same rule as the website badge: live without admin verification = "Unverified" */
export const isVerifiedListing = (v) => Boolean(v?.isVerified) || v?.verificationOption !== "UNVERIFIED";

/**
 * Vehicle row -> public listing.
 * signedIn: the phone number is only given to signed-in users, and never when the seller hid it.
 */
export const toPublicVehicle = (v, { signedIn = false } = {}) => {
  if (!v) return v;
  const dto = toVehicleDTO(v);
  const out = {};
  PUBLIC_FIELDS.forEach((k) => { if (dto[k] !== undefined) out[k] = dto[k]; });
  out.serviceBook = Boolean(dto.serviceBook); // the raw value can be a document link
  out.verified = isVerifiedListing(v);
  out.location = v.hideLocation ? null : v.location;
  out.area = out.location;
  out.pincode = v.hideLocation ? null : v.pincode;
  out.registrationNumber = v.hideRegistrationNumber ? null : v.registrationNumber;
  out.phoneAvailable = !v.hidePhone && Boolean(dto.mobileNumber);
  out.mobileNumber = out.phoneAvailable && signedIn ? dto.mobileNumber : null;
  return out;
};

// Vehicle.status -> simple stage name used by tables ("live" = on sale)
export const vehicleStage = (v) => {
  if (v.status === "SOLD") return "sold";
  if (v.status === "REJECTED") return "rejected";
  if (v.status === "DRAFT") return "draft";
  if (v.status === "ARCHIVED") return "archived";
  if (v.status === "PENDING") return "pending";
  return v.isApproved ? "live" : "pending";
};

export const CATEGORY_EMOJI = {
  car: "🚗",
  bike: "🏍️",
  scooter: "🛵",
  truck: "🚚",
  bus: "🚌",
  auto: "🛺",
  tractor: "🚜",
  "commercial vehicle": "🚐",
};
export const categoryEmoji = (name) => CATEGORY_EMOJI[String(name || "").toLowerCase()] || "🚘";