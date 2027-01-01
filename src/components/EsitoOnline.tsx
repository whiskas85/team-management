const TESTI: Record<string, { testo: string; tono: string }> = {
  fatto: {
    testo: 'Pagamento ricevuto: la quota è saldata.',
    tono: 'border-nvg/40 bg-nvg/10 text-nvg',
  },
  prova: {
    testo:
      'La prova è riuscita: il collegamento funziona. Non si è mosso nessun soldo. Per usarlo davvero, apri la matita e metti le chiavi vere.',
    tono: 'border-nvg/40 bg-nvg/10 text-nvg',
  },
  attesa: {
    testo:
      'Il pagamento non risulta ancora. Se l’hai completato si aggiorna da solo in pochi minuti: non pagare di nuovo.',
    tono: 'border-warn/40 bg-warn/10 text-warn',
  },
  no: {
    testo: 'Pagamento non completato: non risulta nessun addebito.',
    tono: 'border-line bg-surface2 text-muted',
  },
};

/** Com'è andata, tornando da PayPal o Satispay. */
export function EsitoOnline({ esito }: { esito?: string }) {
  const e = esito ? TESTI[esito] : undefined;
  if (!e) return null;
  return (
    <p role="status" className={`mb-5 rounded-md border px-4 py-3 text-sm ${e.tono}`}>
      {e.testo}
    </p>
  );
}
