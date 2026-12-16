-- Il safeguarding: il modello organizzativo, il Responsabile e gli invii a tutti.
CREATE TABLE "Safeguarding" (
    "id" TEXT NOT NULL DEFAULT 'unico',
    "responsabileNome" TEXT NOT NULL DEFAULT '',
    "responsabileEmail" TEXT NOT NULL DEFAULT '',
    "responsabileTelefono" TEXT NOT NULL DEFAULT '',
    "modello" TEXT NOT NULL DEFAULT '',
    "adottatoIl" TIMESTAMP(3),
    "emailOggetto" TEXT NOT NULL DEFAULT '',
    "emailTesto" TEXT NOT NULL DEFAULT '',
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,
    "aggiornatoDa" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "Safeguarding_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "InvioSafeguarding" (
    "id" TEXT NOT NULL,
    "il" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "da" TEXT NOT NULL,
    "oggetto" TEXT NOT NULL,
    "a" TEXT NOT NULL,
    "totale" INTEGER NOT NULL,
    "partite" INTEGER NOT NULL DEFAULT 0,
    "fallite" INTEGER NOT NULL DEFAULT 0,
    "errori" TEXT NOT NULL DEFAULT '',
    "finitoIl" TIMESTAMP(3),
    CONSTRAINT "InvioSafeguarding_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "InvioSafeguarding_il_idx" ON "InvioSafeguarding"("il");

-- Lo gestiscono amministrazione e segreteria, come statuto e regolamenti
-- (safeguarding.gestisci). I ruoli fatti a mano li decide chi li ha creati.
UPDATE "Ruolo"
SET "permessi" = array_append("permessi", 'safeguarding.gestisci')
WHERE "chiave" IN ('AMMINISTRAZIONE', 'SEGRETERIA')
  AND NOT ('safeguarding.gestisci' = ANY("permessi"));
