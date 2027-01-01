-- La cassa che ognuno può crearsi dal proprio profilo: una a testa
ALTER TABLE "Cassa" ADD COLUMN "titolareId" TEXT;
CREATE UNIQUE INDEX "Cassa_titolareId_key" ON "Cassa"("titolareId");
ALTER TABLE "Cassa" ADD CONSTRAINT "Cassa_titolareId_fkey" FOREIGN KEY ("titolareId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- accesa di partenza nei ruoli di fabbrica; i ruoli creati dalla squadra
-- restano come li ha voluti
UPDATE "Ruolo"
SET "permessi" = array_append("permessi", 'casse.propria')
WHERE "chiave" IN ('ADMIN', 'AMMINISTRAZIONE', 'SEGRETERIA', 'TL', 'MODERATORE', 'ATLETA')
  AND NOT ('casse.propria' = ANY("permessi"));
