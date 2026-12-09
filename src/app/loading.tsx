import { LogoNeon } from '@/components/LogoNeon';

/**
 * Mentre una pagina ci mette un attimo: il logo al neon al centro, su tutta la
 * pagina (components/LogoNeon). L'apertura dell'app ha la sua schermata
 * d'avvio, uguale (components/Avvio).
 */
export default function Caricamento() {
  return (
    <div
      role="status"
      aria-label="Caricamento"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[var(--bg)]"
    >
      <LogoNeon />
    </div>
  );
}
