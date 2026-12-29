import type { CurrentUser, User } from "@/types/user";

import { api } from "./http";

export function getCurrentUser(): Promise<CurrentUser> {
  return api("/api/auth/me");
}

export function login(email: string, password: string): Promise<void> {
  return api("/api/auth/login", { method: "POST", body: { email, password } });
}

export function logout(): Promise<void> {
  return api("/api/auth/logout", { method: "POST" });
}

/** The account of the signed-in user, with its dates. */
export function getAccount(): Promise<User> {
  return api("/api/auth/account");
}

/** Fails when it is not the password of the signed-in user. */
export function checkPassword(currentPassword: string): Promise<void> {
  return api("/api/auth/password/check", { method: "POST", body: { currentPassword } });
}

export function endOtherSessions(): Promise<void> {
  return api("/api/auth/sessions/end-others", { method: "POST" });
}

/** The signed-in user changes his own password; the current one is checked. */
export function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  return api("/api/auth/password", { method: "PUT", body: { currentPassword, newPassword } });
}
