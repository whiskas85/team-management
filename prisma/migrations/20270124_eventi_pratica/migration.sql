-- La cronologia delle pratiche di iscrizione: ogni passaggio con data e ora.
CREATE TABLE "EventoPratica" (
    "id" TEXT NOT NULL,
    "praticaId" TEXT NOT NULL,
    "quando" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cosa" TEXT NOT NULL,
    "dettaglio" TEXT,
    "chiId" TEXT,
    CONSTRAINT "EventoPratica_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EventoPratica_praticaId_quando_idx" ON "EventoPratica"("praticaId", "quando");
ALTER TABLE "EventoPratica" ADD CONSTRAINT "EventoPratica_praticaId_fkey" FOREIGN KEY ("praticaId") REFERENCES "PraticaIscrizione"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- le pratiche che ci sono già: la cronologia dalle date che si conoscono
INSERT INTO "EventoPratica" ("id", "praticaId", "quando", "cosa", "chiId")
SELECT 'ev' || md5(random()::text || "id" || 'i'), "id", "inviataIl", 'INVIATA', "inviataDaId" FROM "PraticaIscrizione";
INSERT INTO "EventoPratica" ("id", "praticaId", "quando", "cosa", "chiId")
SELECT 'ev' || md5(random()::text || "id" || 'a'), "id", "accettataIl", 'ACCETTATA', "userId" FROM "PraticaIscrizione" WHERE "accettataIl" IS NOT NULL;
INSERT INTO "EventoPratica" ("id", "praticaId", "quando", "cosa", "chiId")
SELECT 'ev' || md5(random()::text || "id" || 'd'), "id", "datiIl", 'DATI', "userId" FROM "PraticaIscrizione" WHERE "datiIl" IS NOT NULL;
INSERT INTO "EventoPratica" ("id", "praticaId", "quando", "cosa", "dettaglio", "chiId")
SELECT 'ev' || md5(random()::text || pr."id" || r."passoId"), pr."id", r."fattoIl",
  CASE WHEN p."tipo" = 'LETTURA' THEN 'LETTURA' ELSE 'FIRMA' END,
  CASE
    WHEN p."tipo" = 'LETTURA' AND r."accettato" THEN 'Accettato «' || p."titolo" || '»'
    WHEN p."tipo" = 'LETTURA' THEN 'Non accettato «' || p."titolo" || '»'
    WHEN r."filePath" IS NOT NULL AND r."modo" = 'DITO' THEN 'Firmato col dito «' || p."titolo" || '»'
    WHEN r."filePath" IS NOT NULL THEN 'Caricato firmato «' || p."titolo" || '»'
    ELSE 'Non firmato «' || p."titolo" || '»'
  END, pr."userId"
FROM "RispostaPasso" r JOIN "PraticaIscrizione" pr ON pr."id" = r."praticaId" JOIN "PassoIscrizione" p ON p."id" = r."passoId";
INSERT INTO "EventoPratica" ("id", "praticaId", "quando", "cosa")
SELECT 'ev' || md5(random()::text || "id" || 'o'), "id", "inoltrataIl", 'INOLTRO' FROM "PraticaIscrizione" WHERE "inoltrataIl" IS NOT NULL;
INSERT INTO "EventoPratica" ("id", "praticaId", "quando", "cosa")
SELECT 'ev' || md5(random()::text || "id" || 'c'), "id", "completataIl", 'COMPLETATA' FROM "PraticaIscrizione" WHERE "completataIl" IS NOT NULL;
INSERT INTO "EventoPratica" ("id", "praticaId", "quando", "cosa", "dettaglio", "chiId")
SELECT 'ev' || md5(random()::text || "id" || 'r'), "id", "rifiutataIl", 'RIFIUTATA', "motivoRifiuto", "userId" FROM "PraticaIscrizione" WHERE "rifiutataIl" IS NOT NULL;
