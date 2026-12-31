"use client";

import { PageError } from "@/components/PageError";

/** A page crashed: the menu stays, the rest of the software goes on working. */
export default function PageCrashed({ error }: { error: unknown }) {
  return <PageError error={error} />;
}
