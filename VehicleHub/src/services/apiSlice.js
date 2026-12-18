// VehicleHub/VehicleHub/src/services/apiSlice.js
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
const normalizedBaseUrl = rawBaseUrl.replace(/\/$/, "");
const apiBaseUrl = normalizedBaseUrl.endsWith("/api")
  ? normalizedBaseUrl
  : `${normalizedBaseUrl}/api`;

const rawBaseQuery = fetchBaseQuery({
  baseUrl: apiBaseUrl,
  prepareHeaders: (headers) => {
    const token = localStorage.getItem("vehiclehub_token");
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return headers;
  },
  credentials: "include",
});

// 30-day Free Trial over -> the server answers 402 { code: "TRIAL_EXPIRED" }. Tell AuthContext
// so it re-reads the account and the dashboard is replaced by the "choose a plan" screen.
const baseQuery = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  if (result.error?.status === 402 && result.error?.data?.code === "TRIAL_EXPIRED" && typeof window !== "undefined") {
    window.dispatchEvent(new Event("vehiclehub:trial-expired"));
  }
  return result;
};

export const apiSlice = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: [
    "User",
    "Vehicle",
    "VehicleList",
    "Wishlist",
    "Order",
    "Inquiry",
    "Dashboard",
    "Notification",
    "Report",
    "PurchaseRequest",
    "AdminBuyers",
    "AdminData",
    "SellerStatus",
    "SellerProfile",
    "SellerNotification",
    "Inspection",
    "Conversation",
    "Message",
    "PlanPayments",
    "FieldInspectors",
    "Account",
  ],
  endpoints: () => ({}),
});