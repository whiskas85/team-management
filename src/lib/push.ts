import { chiPuo } from './ruoli';
import webpush from 'web-push';
import { prisma } from './db';
import { salvaNotifiche } from './notifiche-salva';

/**
 * Le notifiche che arrivano sul telefono anche col gestionale chiuso.
 *
 * Funzionano solo su un indirizzo con un certificato vero — ed è per questo
 * che sono arrivate insieme al dominio, non prima.
 *
 * Le chiavi VAPID sono la carta d'identità del mittente: senza, i servizi di
 * push (Google, Apple, Mozilla) non accettano niente. Stanno nell'ambiente,
 * una coppia per installazione: quelle del test non valgono in produzione, e
 * va bene così — un dispositivo iscritto in test non deve poter ricevere gli
 * avvisi veri.
 */

export type Avviso = {
  titolo: string;
  testo: string;
  /** Dove porta il tocco sulla notifica. */
  url: string;
  /** Raggruppa: due avvisi con lo stesso tag non fanno due righe. */
  tag?: string;
  /**
   * I pulsanti sotto la notifica, per rispondere senza aprire niente.
   *
   * **Due al massimo, e non e' una scelta nostra**: Android ne mostra due e
   * iOS nessuno. Un terzo pulsante non darebbe errore — sparirebbe e basta, e
   * la risposta che sparisce e' proprio quella che nessuno darebbe piu'.
   *
   * Ci vanno solo le risposte che si danno senza pensarci: «ci sono», «non ci
   * sono». Tutto il resto vuole la pagina, dove si vede chi ha gia' risposto
   * cosa — che e' il motivo per cui il sondaggio esiste.
   */
  azioni?: AzioneAvviso[];
  /**
   * Dove il telefono dice «l'ho ricevuta».
   *
   * È la seconda spunta di WhatsApp: il servizio di notifiche accetta il
   * messaggio (prima spunta), ma che sia arrivato sul telefono lo può dire
   * solo il telefono. Il service worker, appena la mostra, chiama questo
   * indirizzo. Solo indirizzi nostri, `/api/…`: un messaggio non deve poter
   * far chiamare al telefono di qualcuno un posto qualsiasi.
   */
  ricevuta?: string;
  /**
   * Dove mandare la risposta dei pulsanti (`azioni`), per gli avvisi che non
   * sono sondaggi: il service worker ci fa un POST con `{ azione }`, col
   * cookie di sessione. Anche qui solo `/api/…`. Un pulsante con id `apri`
   * non risponde: apre la pagina.
   */
  rispondi?: string;
  /** Con lo stesso tag risuona invece di cambiare in silenzio (le chat). */
  risuona?: boolean;
};

/** Un pulsante sotto la notifica: `id` torna indietro, `testo` si legge. */
export type AzioneAvviso = { id: string; testo: string };

function configurata(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export const chiavePubblica = () => process.env.VAPID_PUBLIC_KEY ?? null;

function preparaMittente() {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:admin@example.com',
    process.env.VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string,
  );
}

/**
 * Manda un avviso a tutti i dispositivi di queste persone.
 *
 * **Non aspetta e non si lamenta.** Una notifica è un di più: se il servizio
 * di push è lento o irraggiungibile, chi ha appena premuto un pulsante non
 * deve restare a guardare la rotella — e men che meno vedere un errore per
 * qualcosa che è andato a buon fine.
 */
export async function avvisa(userIds: string[], avviso: Avviso): Promise<void> {
  await salvaNotifiche(userIds, avviso);
  if (!configurata() || userIds.length === 0) return;

  const iscrizioni = await prisma.iscrizionePush.findMany({
    where: { userId: { in: userIds } },
  });
  if (iscrizioni.length === 0) return;

  preparaMittente();
  const corpo = JSON.stringify(avviso);

  await Promise.all(
    iscrizioni.map(async (i) => {
      try {
        await webpush.sendNotification(
          { endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } },
          corpo,
        );
      } catch (e) {
        // 404 e 410: quel dispositivo non esiste più — app disinstallata,
        // permesso revocato, browser ripulito. La riga se ne va con lui,
        // altrimenti ogni invio riproverebbe per sempre verso il nulla.
        const stato = (e as { statusCode?: number }).statusCode;
        if (stato === 404 || stato === 410) {
          await prisma.iscrizionePush.delete({ where: { id: i.id } }).catch(() => {});
        }
      }
    }),
  );
}

/**
 * Come `avvisa`, ma dice **a chi è partita davvero**.
 *
 * Serve dove l'invio va raccontato, come la prima spunta di un messaggio in
 * bacheca: una persona conta come «inviata» se almeno uno dei suoi
 * dispositivi è stato accettato dal servizio di notifiche. Chi ha le
 * iscrizioni scadute non conta, e la sua riga lo dirà.
 */
export async function avvisaConEsito(
  userIds: string[],
  avviso: Avviso,
  opzioni: {
    /**
     * Il pezzo di avviso che cambia da persona a persona, come la ricevuta
     * firmata: ognuno riceve la sua, e nessuno può mandare quella di un altro.
     */
    perPersona?: (userId: string) => Partial<Avviso>;
    /**
     * «high» chiede al telefono di consegnarla subito anche se è in risparmio
     * energetico. Senza, Android la tiene ferma finché non lo si sblocca — e
     * «notifica partita, non ancora arrivata» resta lì per ore.
     */
    urgenza?: 'normal' | 'high';
  } = {},
): Promise<Set<string>> {
  await salvaNotifiche(userIds, avviso);
  const partiti = new Set<string>();
  if (!configurata() || userIds.length === 0) return partiti;

  const iscrizioni = await prisma.iscrizionePush.findMany({
    where: { userId: { in: userIds } },
  });
  if (iscrizioni.length === 0) return partiti;

  preparaMittente();

  await Promise.all(
    iscrizioni.map(async (i) => {
      try {
        await webpush.sendNotification(
          { endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } },
          JSON.stringify({ ...avviso, ...opzioni.perPersona?.(i.userId) }),
          {
            urgency: opzioni.urgenza ?? 'normal',
            // un giorno: un avviso di bacheca arrivato dopo una settimana di
            // telefono spento non è più una notizia, lo si trova in bacheca
            TTL: 60 * 60 * 24,
          },
        );
        partiti.add(i.userId);
      } catch (e) {
        const stato = (e as { statusCode?: number }).statusCode;
        if (stato === 404 || stato === 410) {
          await prisma.iscrizionePush.delete({ where: { id: i.id } }).catch(() => {});
        }
      }
    }),
  );
  return partiti;
}

/**
 * Un messaggio di chat sul telefono di una persona.
 *
 * Non passa da `avvisa` perché **non si salva** nella pagina Notifiche: la chat
 * ha già il suo elenco col suo numero, e il testo di una conversazione privata
 * copiato in un'altra tabella resterebbe lì anche dopo averlo cancellato.
 */
export async function avvisaChat(userId: string, avviso: Avviso): Promise<void> {
  if (!configurata()) return;
  const iscrizioni = await prisma.iscrizionePush.findMany({ where: { userId } });
  if (iscrizioni.length === 0) return;
  preparaMittente();
  await Promise.all(
    iscrizioni.map((i) =>
      webpush
        .sendNotification(
          { endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } },
          JSON.stringify({ ...avviso, risuona: true }),
          { urgency: 'high', TTL: 60 * 60 * 24 },
        )
        .catch(async (e) => {
          const stato = (e as { statusCode?: number }).statusCode;
          if (stato === 404 || stato === 410) {
            await prisma.iscrizionePush.delete({ where: { id: i.id } }).catch(() => {});
          }
        }),
    ),
  );
}

/**
 * Chi può vedere un'attività appena rilasciata, e quindi a chi ha senso
 * mandare l'avviso.
 *
 * Sono le stesse regole del calendario, dette per le notifiche: aperta a
 * tutti vuol dire anche i nuovi, di squadra vuol dire chi è in rosa, e **su
 * invito non si avvisa nessuno** — al momento del rilascio i partecipanti non
 * ci sono ancora, e mandare a tutti un avviso per una cosa che non possono
 * nemmeno aprire è il modo migliore per far spegnere le notifiche.
 *
 * Chi ha rilasciato l'attività resta fuori: lo sa già.
 */
export async function chiVedeAttivita(
  visibilita: string | null,
  escluso?: string,
): Promise<string[]> {
  if (visibilita === 'INVITO') return [];

  const stati =
    visibilita === 'TUTTI'
      ? (['SQUADRA', 'SOSPESO', 'DA_RICONFERMARE', 'NUOVO'] as const)
      : (['SQUADRA', 'SOSPESO', 'DA_RICONFERMARE'] as const);

  const utenti = await prisma.user.findMany({
    where: { stato: { in: [...stati] }, id: escluso ? { not: escluso } : undefined },
    select: { id: true },
  });
  return utenti.map((u) => u.id);
}

export type EsitoProva = {
  dispositivi: number;
  arrivati: number;
  /** Il primo motivo di fallimento, se qualcosa è andato storto. */
  motivo?: string;
};

/**
 * Manda un avviso di prova ai dispositivi di una persona e **racconta com'è
 * andata**.
 *
 * Serve a rispondere alla domanda che altrimenti non ha risposta: «le
 * notifiche non mi arrivano — è il telefono, il permesso, o il gestionale?».
 * Qui si vede subito quanti dispositivi risultano iscritti e, se l'invio
 * fallisce, il motivo vero invece del silenzio.
 *
 * Un errore 403 vuol dire quasi sempre che quel dispositivo si era iscritto
 * con chiavi diverse da quelle di adesso — capita se le chiavi VAPID
 * dell'ambiente sono cambiate: l'iscrizione va rifatta.
 */
export async function provaAvviso(userId: string): Promise<EsitoProva> {
  if (!configurata()) return { dispositivi: 0, arrivati: 0, motivo: 'notifiche non configurate' };

  const iscrizioni = await prisma.iscrizionePush.findMany({ where: { userId } });
  if (iscrizioni.length === 0) return { dispositivi: 0, arrivati: 0 };

  preparaMittente();
  const corpo = JSON.stringify({
    titolo: 'Prova riuscita',
    testo: 'Le notifiche su questo dispositivo funzionano.',
    url: '/profilo',
    tag: 'prova',
  } satisfies Avviso);

  let arrivati = 0;
  let motivo: string | undefined;

  for (const i of iscrizioni) {
    try {
      await webpush.sendNotification(
        { endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } },
        corpo,
      );
      arrivati++;
    } catch (e) {
      const stato = (e as { statusCode?: number }).statusCode;
      motivo ??=
        stato === 403
          ? 'il dispositivo si era iscritto con chiavi diverse: disattiva e riattiva le notifiche'
          : stato === 404 || stato === 410
            ? 'quel dispositivo non esiste più: riattiva le notifiche'
            : `errore ${stato ?? 'sconosciuto'}`;
      if (stato === 404 || stato === 410) {
        await prisma.iscrizionePush.delete({ where: { id: i.id } }).catch(() => {});
      }
    }
  }

  return { dispositivi: iscrizioni.length, arrivati, motivo };
}

/** Chi tiene d'occhio le persone che bussano: a loro arrivano le registrazioni. */
export async function chiSegueINuovi(): Promise<string[]> {
  const utenti = await prisma.user.findMany({
    where: {
      stato: { notIn: ['DISABILITATO', 'RIFIUTATO', 'REGISTRATO'] },
      ...chiPuo('nuovi.vedi'),
    },
    select: { id: true },
  });
  return utenti.map((u) => u.id);
}
