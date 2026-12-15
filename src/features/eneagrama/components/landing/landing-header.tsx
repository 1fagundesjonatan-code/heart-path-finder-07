import { Logo } from "@/features/landing/components/logo";

/** Faixa do topo sobre o card preto do hero (o hero sobe por trás dela, como na landing). */
export function LandingHeader() {
  return (
    <header className="relative z-20 h-16 text-background [&_.focus-ring:focus-visible]:outline-[var(--gold-light)]">
      <div className="section-container flex h-full items-center">
        <Logo />
      </div>
    </header>
  );
}
