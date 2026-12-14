import { redirect } from "next/navigation";

/** The settings open on the account of the user. */
export default function SettingsPage() {
  redirect("/settings/account");
}
