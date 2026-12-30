import type { CurrentUser, User } from "@/types/user";

import { api } from "./http";

export function getCurrentUser(): Promise<CurrentUser> {
  return api("/api/auth/me");
}

/** @returns codeRequired when a code was sent by mail: the sign-in ends with confirmLogin */
export function login(email: string, password: string): Promise<{ codeRequired?: boolean }> {
  return api("/api/auth/login", { method: "POST", body: { email, password } });
}

export function confirmLogin(code: string): Promise<void> {
  return api("/api/auth/login/code", { method: "POST", body: { code } });
}

/** Succeeds whether or not the address has an account. */
export function forgotPassword(email: string): Promise<void> {
  return api("/api/auth/password/forgot", { method: "POST", body: { email } });
}

/** @param token the one of the link received by mail */
export function resetPassword(token: string, newPassword: string): Promise<void> {
  return api("/api/auth/password/reset", { method: "POST", body: { token, newPassword } });
}

/** Sends the code to give to confirmSecondFactor. */
export function startSecondFactor(currentPassword: string): Promise<void> {
  return api("/api/auth/second-factor/start", { method: "POST", body: { currentPassword } });
}

export function confirmSecondFactor(code: string): Promise<void> {
  return api("/api/auth/second-factor/confirm", { method: "POST", body: { code } });
}

export function stopSecondFactor(currentPassword: string): Promise<void> {
  return api("/api/auth/second-factor/stop", { method: "POST", body: { currentPassword } });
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
