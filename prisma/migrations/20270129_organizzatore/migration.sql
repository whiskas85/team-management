-- L'organizzatore di un'attività: la modifica e la annulla anche senza un
-- ruolo che lo permetta, mai la elimina.
ALTER TABLE "Event" ADD COLUMN "organizzatoreId" TEXT;
ALTER TABLE "Event" ADD CONSTRAINT "Event_organizzatoreId_fkey" FOREIGN KEY ("organizzatoreId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Event_organizzatoreId_idx" ON "Event"("organizzatoreId");

-- I ruoli di fabbrica ottengono «sulle proprie» (le attività di cui si è
-- organizzatori), come dice il catalogo. I ruoli fatti a mano li decide chi
-- li ha creati.
UPDATE "Ruolo"
SET "permessi" = array_append("permessi", 'calendario.gestisci:proprie')
WHERE "chiave" IN ('AMMINISTRAZIONE', 'SEGRETERIA', 'TL', 'MODERATORE', 'ATLETA')
  AND NOT ('calendario.gestisci:proprie' = ANY("permessi"));
UPDATE "Ruolo"
SET "permessi" = array_append("permessi", 'calendario.stato:proprie')
WHERE "chiave" IN ('AMMINISTRAZIONE', 'SEGRETERIA', 'TL', 'MODERATORE', 'ATLETA')
  AND NOT ('calendario.stato:proprie' = ANY("permessi"));
