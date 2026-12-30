export type Role = "USER" | "ADMIN";

export type CurrentUser = {
  id: number;
  email: string;
  displayName: string;
  role: Role;
  /** Sees the purchase prices and the margins; absent: yes. */
  seesCosts?: boolean;
};

export type User = {
  id: number;
  email: string;
  displayName: string;
  role: Role;
  enabled: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  /** Null while the password is the one given by an administrator. */
  passwordChangedAt: string | null;
  /** A code by mail is asked after the password. */
  secondFactor: boolean;
  /** Sees the purchase prices and the margins; an administrator always does. */
  seesCosts?: boolean;
};
