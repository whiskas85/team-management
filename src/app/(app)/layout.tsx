import { puo } from '@/lib/permessi';
import { effettoDiOggi, logoFesta } from '@/lib/feste';
import { EffettoAllApertura } from '@/components/EffettiFesta';
import { FasciaVediCome } from '@/components/VediCome';
import { BadgeApp } from '@/components/BadgeApp';
import { temaPagina } from '@/lib/tema-server';
import { leggiMiaSquadra, marchio } from '@/lib/mia-squadra';
import { redirect } from 'next/navigation';
import { requireUser, segnaAttivita } from '@/lib/auth';
import { vociMenu } from '@/lib/menu';
import { notifichePresenti } from '@/lib/notifiche';
import { SegnaNotifiche } from '@/components/SegnaNotifiche';
import { prisma } from '@/lib/db';
import { inAttesaDiApprovazione } from '@/lib/domain';
import { iniziali } from '@/lib/format';
import { mancanze, qualcosaManca } from '@/lib/consensi';
import { chatta } from '@/lib/chat';
import { datiMancanti } from '@/lib/profilo-mancante';
import { Nav } from '@/components/Nav';
import { ContestoMenu } from '@/components/ContestoMenu';
import { Diario } from '@/components/Diario';
import { ContenitoreToast } from '@/components/Toast';
import { ContenitoreBenvenuto } from '@/components/Benvenuto';
import { inDemo, inTest } from '@/lib/ambiente';
import { CONTATTO_SVILUPPATORE } from '@/components/BannerPortale';
import { esci } from '@/actions/auth';
import { Aggiornamento } from '@/components/Aggiornamento';
import { InvitoNotifiche } from '@/components/InvitoNotifiche';
import { SegnaVersione } from '@/components/SegnaVersione';
import { GiroGuidato } from '@/components/GiroGuidato';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const utente = await requireUser();
  // notte o giorno adesso: la levetta nel chip col nome parte da qui
  const temaDiPagina = await temaPagina();

  // password generata dall'admin: prima di ogni altra cosa se ne sceglie una
  // propria. La pagina sta fuori da questo gruppo, altrimenti si rimanderebbe
  // a se stessa
  // Passa di qui ogni pagina dell'applicazione, ed è il posto giusto per
  // segnare che questa persona la sta usando: si scrive al massimo ogni cinque
  // minuti, e non si aspetta il risultato — la pagina non deve rallentare per
  // un dato di comodo.
  // «Vedi come»: si guarda con gli occhi di un altro. Non si lasciano tracce
  // a suo nome (ultimo accesso) e i suoi obblighi — password, consensi, dati
  // da completare — restano suoi: chi guarda vede l'app che c'è dietro.
  const guarda = !!utente.vistoDa;
  if (!guarda) void segnaAttivita(utente);

  if (utente.deveCambiarePassword && !guarda) redirect('/cambia-password');

  // Chi si è registrato da solo aspetta il via libera, e finché aspetta vede
  // una pagina sola: prima ancora dei consensi, perché non c'è niente da
  // acconsentire se non si è ancora entrati.
  if (inAttesaDiApprovazione(utente.stato)) redirect('/in-attesa');

  // Poi i consensi: informativa privacy e regole del club sono obbligatorie,
  // la scelta sulle foto va fatta — in un senso o nell’altro. Anche questa
  // pagina sta fuori dal gruppo, o si rimanderebbe a sé stessa.
  const daAccettare = await mancanze(utente.id);
  if (qualcosaManca(daAccettare) && !guarda) redirect('/consensi');

  // Un nuovo creato da un contatto entra con quello che si sapeva: il resto
  // (cognome, telefono, data e luogo di nascita) lo mette lui, qui, una volta.
  if (!guarda && utente.stato === 'NUOVO' && (await datiMancanti(utente.id)))
    redirect('/completa-profilo');

  // Un gestionale appena nato: il primo admin che entra lo configura, con la
  // procedura guidata, prima che entrino gli altri.
  if (!guarda && puo(utente, 'squadra.configura') && !(await leggiMiaSquadra())?.configurataIl)
    redirect('/configura');

  // il menu con i suoi numeri, e le notifiche che ne vengono fuori
  const voci = await vociMenu();
  const notifiche = await notifichePresenti();
  // le chat da leggere: lo stesso numero della voce del menu
  const daLeggere = chatta(utente) ? (voci.find((v) => v.href === '/chat')?.badge ?? 0) : null;

  // Le casse che questa persona gestisce, se ne gestisce: la cassa del corso di
  // Mario è di Mario, e la voce nel menu la vede solo lui. Il pallino conta chi
  // ha detto di averlo pagato e aspetta la sua conferma, e i rimborsi da dare
  // la foto del profilo, se c'è: senza, nel menu restano le iniziali invece di
  // un'immagine rotta
  const conFoto = !!(
    await prisma.user.findUnique({ where: { id: utente.id }, select: { fotoPath: true } })
  )?.fotoPath;

  // I preferiti di chi sta guardando: solo gli indirizzi, nell'ordine che ha
  // scelto. Etichette e icone le mette il menu, che è l'unico a sapere cosa
  // questa persona può vedere davvero.
  const preferiti = (
    await prisma.preferito.findMany({
      where: { userId: utente.id },
      orderBy: { ordine: 'asc' },
      select: { href: true },
    })
  ).map((p) => p.href);

  // la stellina si accende sulla voce che si sta guardando: la risposta la sa
  // il menu, e gliela si porta dietro invece di farla ricalcolare al client
  const messiDaParte = new Set(preferiti);
  // e quelle che si è tolta dal menu: si trovano lo stesso cercandole
  const nascoste = new Set(
    (
      await prisma.voceNascosta.findMany({ where: { userId: utente.id }, select: { href: true } })
    ).map((v) => v.href),
  );
  for (const v of voci) {
    v.preferito = messiDaParte.has(v.href);
    v.nascosta = nascoste.has(v.href);
  }

  // la festa di oggi: l'effetto all'apertura e, se c'è, il logo delle feste
  const festa = await effettoDiOggi();

  return (
    /* 100dvh e non 100vh: su iPhone il vh conta anche la parte coperta dalle
       barre del browser, così la pagina risulta più alta dello schermo e la
       striscia in basso non arriva mai a toccare il fondo. */
    <div className="min-h-[100dvh] md:pl-[104px]">
      <Nav
        notte={temaDiPagina.t.scuro}
        levetta={temaDiPagina.levetta}
        voci={voci}
        marchio={
          festa?.logoPath ? { ...(await marchio()), logoUrl: logoFesta(festa) } : await marchio()
        }
        preferiti={preferiti}
        notifiche={notifiche.length}
        chat={daLeggere}
        utente={{
          id: utente.id,
          nome: utente.nome,
          cognome: utente.cognome,
          callsign: utente.callsign,
          iniziali: iniziali(utente.nome, utente.cognome),
          foto: conFoto,
          ruoli: utente.ruoli,
        }}
        esci={esci}
        // in test si deve vedere a colpo d'occhio: confondere i due ambienti
        // vuol dire scrivere sui dati veri credendo di giocare. La fascia
        // gialla la disegna Nav, sopra l'intestazione, così le due non si
        // coprono
        test={inTest || inDemo}
        demo={inDemo ? { contatto: CONTATTO_SVILUPPATORE } : undefined}
      />

      {/* la festa di oggi, se ce n'è una accesa: qualche secondo a ogni apertura */}
      {festa && <EffettoAllApertura id={festa.id} tipo={festa.tipo} durata={festa.durata} />}
      <ContenitoreToast />
      <ContenitoreBenvenuto />
      {/* tiene il diario di bordo e raccoglie i guasti che nessuno vedrebbe */}
      <Diario />

      {/* Il menu a disposizione della stellina, che vive nella riga del
          titolo di ogni pagina e da lì non saprebbe né dove si trova né se ci
          è già stata messa. */}
      {/* sul computer sopra c'è la striscia con chi sei: meno spazio in cima,
          o il titolo scende di due centimetri per niente */}
      {/* lo spazio in fondo tiene conto anche della barra gesti dell'iPhone:
          senza, l'ultima riga di ogni pagina finisce sotto il menu */}
      {/* Tiene fresco quello che si sta guardando: adesioni, incassi, polizze
          si muovono mentre la pagina è aperta, senza ricaricare a mano. */}
      <Aggiornamento />
      {/* sull'icona dell'app il numero della campanella più quello delle chat */}
      <BadgeApp n={notifiche.length + (daLeggere ?? 0)} />
      {/* aprendo la pagina di cui parla un avviso, l'avviso è letto */}
      {!guarda && (
        <SegnaNotifiche
          aperte={notifiche.filter((n) => !n.viva).map((n) => ({ id: n.id, url: n.url }))}
        />
      )}

      {/* Chiede una volta sola, in un angolo, a chi non ha le notifiche: da
          soli non si possono accendere — il browser vuole un gesto — e un
          permesso chiesto all'apertura viene negato per riflesso. */}
      <InvitoNotifiche />

      {/* Chiede al service worker del dispositivo che versione ha, e la
          segna: quando a qualcuno le notifiche non arrivano, e' la prima
          cosa da guardare. */}
      <SegnaVersione />

      {/* Il giro delle funzioni principali: parte da solo al primo accesso,
          si rivede dal chip col nome. */}
      <GiroGuidato
        automatico={!utente.giroVistoIl && !guarda}
        voci={voci.map((v) => v.href)}
        admin={puo(utente, 'squadra.configura')}
      />

      {utente.vistoDa && (
        <FasciaVediCome
          chi={utente.callsign || `${utente.nome} ${utente.cognome}`}
          ruoli={utente.ruoli.map((r) => r.nome)}
          daChi={utente.vistoDa.nome}
        />
      )}
      <main className="px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 md:px-8 md:pb-12 md:pt-2">
        <div className="mx-auto max-w-6xl">
          <ContestoMenu voci={voci}>{children}</ContestoMenu>
        </div>
      </main>
    </div>
  );
}
