-- I biglietti di auguri: un modello SVG con dei segnaposto; ogni operatore
-- compila i campi e lo scarica in JPEG. Senza campi è «generico».
CREATE TABLE "BigliettoAuguri" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "modelloPath" TEXT NOT NULL,
    "larghezza" INTEGER NOT NULL,
    "altezza" INTEGER NOT NULL,
    "campi" JSONB NOT NULL DEFAULT '[]',
    "attivo" BOOLEAN NOT NULL DEFAULT false,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BigliettoAuguri_pkey" PRIMARY KEY ("id")
);

-- I permessi, come dice il catalogo: usarli tutti i ruoli di fabbrica,
-- crearli amministrazione e segreteria (l'admin li ha da sé).
UPDATE "Ruolo"
SET "permessi" = array_append("permessi", 'biglietti.usa')
WHERE "chiave" IN ('AMMINISTRAZIONE', 'SEGRETERIA', 'TL', 'MODERATORE', 'ATLETA')
  AND NOT ('biglietti.usa' = ANY("permessi"));
UPDATE "Ruolo"
SET "permessi" = array_append("permessi", 'biglietti.gestisci')
WHERE "chiave" IN ('AMMINISTRAZIONE', 'SEGRETERIA')
  AND NOT ('biglietti.gestisci' = ANY("permessi"));
