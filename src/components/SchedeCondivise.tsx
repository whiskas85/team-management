'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';

/**
 * Una scheda che sta nella barra di un modulo ma il cui contenuto vive fuori.
 *
 * Serve agli allegati nella modifica di un'attività: la scheda «Allegati» sta
 * accanto a «Cosa e quando» e «Dove», ma ogni allegato si salva con un modulo
 * suo, e un modulo dentro un altro l'HTML non lo ammette. Così la barra delle
 * schede (dentro il modulo) e il contenuto (fuori) si parlano da qui: aperta
 * quella scheda si vede il suo contenuto, e spariscono le cose del modulo che
 * con lei non c'entrano, come «Salva modifiche».
 */
const Contesto = createContext<{ attiva: string | null; scegli: (k: string) => void } | null>(null);

export const useSchedeCondivise = () => useContext(Contesto);

export function SchedeCondivise({ children }: { children: ReactNode }) {
  const [attiva, scegli] = useState<string | null>(null);
  return <Contesto.Provider value={{ attiva, scegli }}>{children}</Contesto.Provider>;
}

/** Si vede solo con la scheda `chiave` aperta (resta montato: non perde lo stato). */
export function SoloInScheda({ chiave, children }: { chiave: string; children: ReactNode }) {
  const c = useContext(Contesto);
  return <div hidden={c?.attiva !== chiave}>{children}</div>;
}

/** Si vede con qualunque scheda aperta tranne `chiave` (o quelle dell'elenco). */
export function TranneInScheda({
  chiave,
  children,
}: {
  chiave: string | string[];
  children: ReactNode;
}) {
  const c = useContext(Contesto);
  const escluse = Array.isArray(chiave) ? chiave : [chiave];
  // nascosto: niente; visibile: nessun riquadro suo (contents), così quello
  // che ha dentro si comporta come se stesse nel modulo — il piede fisso di una
  // finestra (PiedeFinestra) resta attaccato al fondo invece che al riquadro
  if (c?.attiva && escluse.includes(c.attiva)) return null;
  return <div className="contents">{children}</div>;
}
