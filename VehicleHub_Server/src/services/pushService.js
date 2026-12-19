// VehicleHub/VehicleHub_Server/src/services/pushService.js
// Phone notifications for Motor Konnect app users, sent through Expo (bookings, parts orders, chats,
// buy requests). The app's phones are saved per customer in PushDevice.
// Best effort: the in-app notification / chat is already saved, so a failed push is only logged.
import axios from "axios";
import { prisma } from "../config/db.js";

const EXPO_PUSH_URL = process.env.EXPO_PUSH_URL || "https://exp.host/--/api/v2/push/send";
export const isExpoToken = (t) => /^Expo(nent)?PushToken\[[^\]]+\]$/.test(String(t || ""));

/** data: { screen: "chat", conversationId } | { screen: "requests" } — where the app opens on tap */
export const pushToUser = async (userId, { title, body, data }) => {
  try {
    const devices = await prisma.pushDevice.findMany({ where: { userId }, select: { token: true } });
    if (!devices.length) return;
    const res = await axios.post(
      EXPO_PUSH_URL,
      // "alerts" channel + alert.wav = the Motor Konnect tune (set up in the app)
      devices.map((d) => ({ to: d.token, title, body, data, sound: "alert.wav", channelId: "alerts", priority: "high" })),
      { timeout: 10000 },
    );
    // Forget phones that uninstalled the app
    const gone = (res.data?.data || [])
      .map((r, i) => (r?.details?.error === "DeviceNotRegistered" ? devices[i].token : null))
      .filter(Boolean);
    if (gone.length) await prisma.pushDevice.deleteMany({ where: { token: { in: gone } } });
  } catch (error) {
    console.error("Push notification failed:", error.response?.status || error.message);
  }
};
