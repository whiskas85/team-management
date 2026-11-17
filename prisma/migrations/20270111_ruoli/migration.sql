-- I ruoli diventano dati: un nome e l'elenco delle azioni che permettono
-- (src/lib/permessi.ts). I sei ruoli di prima diventano i ruoli di fabbrica,
-- con esattamente i permessi che avevano, e ognuno tiene i suoi.

CREATE TABLE "Ruolo" (
    "id" TEXT NOT NULL,
    "chiave" TEXT,
    "nome" TEXT NOT NULL,
    "descrizione" TEXT,
    "tono" TEXT NOT NULL DEFAULT 'neutro',
    "permessi" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "ordine" INTEGER NOT NULL DEFAULT 100,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Ruolo_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Ruolo_chiave_key" ON "Ruolo"("chiave");
CREATE UNIQUE INDEX "Ruolo_nome_key" ON "Ruolo"("nome");

CREATE TABLE "ModificaRuolo" (
    "id" TEXT NOT NULL,
    "ruoloId" TEXT,
    "nomeRuolo" TEXT NOT NULL,
    "chiId" TEXT,
    "quando" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cosa" TEXT NOT NULL,
    CONSTRAINT "ModificaRuolo_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ModificaRuolo_quando_idx" ON "ModificaRuolo"("quando");
ALTER TABLE "ModificaRuolo" ADD CONSTRAINT "ModificaRuolo_ruoloId_fkey" FOREIGN KEY ("ruoloId") REFERENCES "Ruolo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ModificaRuolo" ADD CONSTRAINT "ModificaRuolo_chiId_fkey" FOREIGN KEY ("chiId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "_RuoliPersona" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,
    CONSTRAINT "_RuoliPersona_AB_pkey" PRIMARY KEY ("A","B")
);
CREATE INDEX "_RuoliPersona_B_index" ON "_RuoliPersona"("B");
ALTER TABLE "_RuoliPersona" ADD CONSTRAINT "_RuoliPersona_A_fkey" FOREIGN KEY ("A") REFERENCES "Ruolo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_RuoliPersona" ADD CONSTRAINT "_RuoliPersona_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- i ruoli di fabbrica, con i permessi di prima
INSERT INTO "Ruolo" ("id", "chiave", "nome", "descrizione", "tono", "permessi", "ordine", "aggiornatoIl") VALUES
('ruolo_admin', 'ADMIN', 'Admin', 'Può tutto, sempre: non si modifica e non si elimina.', 'danger', ARRAY['calendario.bozze', 'calendario.gestisci', 'calendario.logistica', 'calendario.rilascia', 'calendario.stato', 'calendario.iscrizioni', 'calendario.elimina', 'calendario.inviti', 'calendario.schiera', 'calendario.appello', 'calendario.allegati', 'calendario.ospiti', 'calendario.condividi', 'calendario.riunioni', 'calendario.noleggi', 'calendario.quote', 'calendario.coperture', 'debriefing.vedi', 'debriefing.scrivi', 'persone.vedi', 'persone.tabella', 'persone.crea', 'persone.ruoli', 'persone.accesso', 'persone.elimina', 'persone.note', 'persone.sanitari', 'persone.ice', 'persone.metodi_altrui', 'nuovi.vedi', 'nuovi.decidi', 'nuovi.iscrizioni', 'certificati.gestisci', 'certificati.whatsapp', 'tessere.gestisci', 'tessere.portale', 'assicurazioni.gestisci', 'assicurazioni.attiva', 'assicurazioni.info', 'pagamenti.gestisci', 'pagamenti.correggi', 'pagamenti.squadre', 'cassa.club', 'metodi.club', 'casse.gestisci', 'casse.metodi', 'magazzino.gestisci', 'bacheca.crea', 'bacheca.modera', 'chat.modera', 'annunci.ritira', 'segnalazioni.gestisci', 'segnalazioni.canali', 'sondaggi.crea', 'sondaggi.gestisci', 'messaggi.whatsapp', 'novita.gestisci', 'documenti.scrivi', 'mercatino.ufficiale', 'squadra.configura', 'squadra.campi', 'squadra.tipologie', 'squadra.esterne', 'squadra.collegamenti', 'squadra.stagioni', 'squadra.statistiche', 'sistema.ruoli', 'sistema.vedi_come', 'sistema.stato', 'sistema.errori', 'sistema.posta', 'sistema.app', 'sistema.siti']::TEXT[], 0, CURRENT_TIMESTAMP),
('ruolo_amministrazione', 'AMMINISTRAZIONE', 'Amministrazione', 'Iscrizioni, certificati medici, tessere e assicurazioni.', 'info', ARRAY['calendario.appello:proprie', 'calendario.allegati:proprie', 'calendario.condividi:proprie', 'calendario.coperture', 'persone.vedi', 'persone.note', 'persone.sanitari', 'nuovi.vedi', 'nuovi.decidi', 'nuovi.iscrizioni', 'certificati.gestisci', 'tessere.gestisci', 'assicurazioni.gestisci', 'assicurazioni.attiva', 'documenti.scrivi']::TEXT[], 1, CURRENT_TIMESTAMP),
('ruolo_segreteria', 'SEGRETERIA', 'Segreteria', 'Quote, pagamenti, casse e magazzino.', 'info', ARRAY['calendario.appello:proprie', 'calendario.allegati:proprie', 'calendario.condividi:proprie', 'calendario.quote', 'persone.vedi', 'persone.note', 'nuovi.vedi', 'nuovi.decidi', 'assicurazioni.attiva', 'pagamenti.gestisci', 'casse.gestisci', 'casse.metodi', 'magazzino.gestisci', 'documenti.scrivi']::TEXT[], 2, CURRENT_TIMESTAMP),
('ruolo_tl', 'TL', 'Team Leader', 'Schiera titolari e riserve, fa l’appello, sistema la logistica.', 'warn', ARRAY['calendario.logistica', 'calendario.schiera', 'calendario.appello', 'calendario.allegati', 'calendario.ospiti', 'calendario.condividi', 'calendario.riunioni', 'calendario.noleggi', 'debriefing.vedi', 'debriefing.scrivi', 'persone.note', 'persone.sanitari', 'sondaggi.crea']::TEXT[], 3, CURRENT_TIMESTAMP),
('ruolo_moderatore', 'MODERATORE', 'Moderatore', 'Tiene pulite le conversazioni e gestisce le segnalazioni.', 'info', ARRAY['calendario.appello:proprie', 'calendario.allegati:proprie', 'calendario.condividi:proprie', 'chat.modera', 'segnalazioni.gestisci']::TEXT[], 4, CURRENT_TIMESTAMP),
('ruolo_atleta', 'ATLETA', 'Atleta', 'Scende in campo: libro atleti, certificato, referente delle sue attività.', 'ok', ARRAY['calendario.appello:proprie', 'calendario.allegati:proprie', 'calendario.condividi:proprie', 'debriefing.vedi', 'atleta']::TEXT[], 5, CURRENT_TIMESTAMP);

-- ognuno tiene i ruoli che aveva
INSERT INTO "_RuoliPersona" ("A", "B")
SELECT 'ruolo_' || lower(r::text), u."id" FROM "User" u, unnest(u."roles") AS r;

ALTER TABLE "User" DROP COLUMN "roles";
DROP TYPE "Role";
