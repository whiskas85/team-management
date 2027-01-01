import { inviiIscrizioniDaFare } from '@/lib/rinnovi-invio';
import { controllaOnline } from '@/lib/online';
import { NextResponse } from 'next/server';
import { assicuraInAnticipo, avvisaCertificatiInScadenza } from '@/lib/lavori';
import { emailScadenzaCertificati } from '@/lib/email-certificati';
import { segnaLavori } from '@/lib/sistema';
import { rivediDisponibilita } from '@/actions/eventi';
import { avvisaSondaggiScaduti } from '@/lib/sondaggi-chiusura';
import { leggiPolizzeProgrammata } from '@/lib/giacenza-polizze';
import { dimenticaIndirizziViaggi } from '@/lib/macchine';
import { dimenticaNotificheVecchie } from '@/lib/notifiche-salva';

/**
 * La porta da cui si sveglia il gestionale.
 *
 * La chiama un `cron` sulla macchina, ogni pochi minuti. Non è una pagina e
 * non la apre nessuno con il browser: si entra solo con il segreto che sta
 * nell'ambiente, e chi non ce l'ha riceve **404** — non «non autorizzato».
 * Dire «qui c'è qualcosa ma non puoi» a chi bussa a caso è già un'informazione
 * di troppo.
 *
 * È un POST apposta: un indirizzo che *fa* qualcosa non deve poter partire per
 * un link aperto per sbaglio, o per un prefetch del browser.
 *
 * Senza `SEGRETO_LAVORI` nell'ambiente la porta non esiste: in test, dove il
 * segreto non c'è, nessun lavoro parte da solo — ed è giusto così, visto che
 * attivare una polizza spenderebbe una polizza vera.
 */
export async function POST(req: Request) {
  const segreto = process.env.SEGRETO_LAVORI;
  if (!segreto || req.headers.get('x-segreto-lavori') !== segreto) {
    return new NextResponse('Non trovato', { status: 404 });
  }

  try {
    /*
     * I lavori non si fermano a vicenda.
     *
     * Sono due cose senza rapporto fra loro — le polizze da attivare e i
     * certificati che scadono — e se il portale federale fosse irraggiungibile
     * non sarebbe un buon motivo per non avvisare nessuno della sua visita
     * medica.
     */
    const [
      assicurazioni,
      certificati,
      sondaggi,
      polizze,
      viaggi,
      emailCertificati,
      iscrizioni,
      disponibilita,
      sistema,
      notifiche,
      online,
    ] = await Promise.allSettled([
      assicuraInAnticipo(),
      avvisaCertificatiInScadenza(),
      // i sondaggi scaduti: l'avviso con il risultato a chi li ha ricevuti
      avvisaSondaggiScaduti(),
      // le polizze prova rilette dal portale alle 14 e alle 19: se ne sono
      // arrivate, l'avviso a chi segue i nuovi
      leggiPolizzeProgrammata(),
      // gli indirizzi delle macchinate, una settimana dopo l'attività
      dimenticaIndirizziViaggi(),
      // le email prima della scadenza dei certificati, regola per regola
      emailScadenzaCertificati(),
      // le iscrizioni programmate la cui ora è arrivata
      inviiIscrizioniDaFare(),
      // le disponibilità di chi non ha rinnovato: nascoste, o tornate
      rivediDisponibilita(),
      // «sono passato di qui» per la pagina Sistema, e la misura del giorno
      segnaLavori(),
      // lo storico delle notifiche, dopo un anno
      dimenticaNotificheVecchie(),
      // chi ha pagato su PayPal o Satispay e non è tornato qui
      controllaOnline(),
    ]);

    const letto = <T>(r: PromiseSettledResult<T>) =>
      r.status === 'fulfilled' ? r.value : { errore: String(r.reason) };

    return NextResponse.json({
      ok: true,
      assicurazioni: letto(assicurazioni),
      certificati: letto(certificati),
      sondaggi: letto(sondaggi),
      polizze: letto(polizze),
      viaggi: letto(viaggi),
      emailCertificati: letto(emailCertificati),
      iscrizioni: letto(iscrizioni),
      disponibilita: letto(disponibilita),
      sistema: letto(sistema),
      notifiche: letto(notifiche),
      online: letto(online),
    });
  } catch (e) {
    // il cron non legge, ma il log della macchina sì: se qualcosa si rompe qui
    // dentro deve restarne traccia da qualche parte
    console.error('[lavori]', e);
    return NextResponse.json({ ok: false, errore: (e as Error).message }, { status: 500 });
  }
}
