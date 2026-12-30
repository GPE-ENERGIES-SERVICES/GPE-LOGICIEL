import Image from "next/image";
import type { ReactNode } from "react";

import productWord from "@/assets/logiciel.svg";
import { BRAND, PRODUCT_NAME } from "@/lib/brand";

/** The pages shown before signing in: the logo on one side, the form on the other. */
export default function LoginLayout({ children }: { children: ReactNode }) {
  return (
    <main className="login-page">
      <section className="login-side" aria-label={BRAND.name}>
        <div className="login-logo">
          <Image src={BRAND.logo} alt={BRAND.name} priority unoptimized />
          <Image src={productWord} alt={PRODUCT_NAME} priority unoptimized />
        </div>
      </section>
      <section className="login-main">{children}</section>
    </main>
  );
}
