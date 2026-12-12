// Populate only after the dedicated backend and public VAPID key are configured.
export const PUSH_BACKEND = "";
export const VAPID_KEY = "";
export const pushConfigured = Boolean(/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(PUSH_BACKEND)&&/^[A-Za-z0-9_-]{80,120}$/.test(VAPID_KEY));
