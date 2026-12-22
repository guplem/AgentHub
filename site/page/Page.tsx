import type { ReactNode } from "react";
import { Agent } from "./Agent.tsx";
import { Cost } from "./Cost.tsx";
import { End, Footer, Questions } from "./End.tsx";
import { Examples } from "./Examples.tsx";
import { Header } from "./Header.tsx";
import { Hero } from "./Hero.tsx";
import { Install } from "./Install.tsx";
import { Phone } from "./Phone.tsx";
import { useSite } from "./site.tsx";
import { Trust } from "./Trust.tsx";

export function Page(): ReactNode {
  const { t } = useSite();
  return (
    <>
      <a className="skip" href="#content">
        {t("skip")}
      </a>
      <Header />
      <main id="content">
        <Hero />
        <Agent />
        <Examples />
        <Phone />
        <Trust />
        <Cost />
        <Install />
        <Questions />
        <End />
      </main>
      <Footer />
    </>
  );
}
