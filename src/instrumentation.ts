/**
 * Quello che parte con il server. Il giro della coda dei
 * messaggi ai gestionali delle squadre collegate, che ritenta da solo
 * quello che non è arrivato (docs/COLLEGAMENTO-SQUADRE.md), e
 * quello della posta nuova nelle caselle collegate.
 */
export async function register() {
  // dentro l'if e non con un return anticipato: così la versione per il
  // middleware (edge) non si porta dietro moduli che lì non esistono
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { avviaCodaFederazione } = await import('./lib/federazione-coda');
    avviaCodaFederazione();
    const { avviaAvvisiPosta } = await import('./lib/posta-avvisi');
    avviaAvvisiPosta();
  }
}
