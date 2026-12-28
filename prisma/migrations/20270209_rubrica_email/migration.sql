-- La rubrica delle email della squadra: ogni indirizzo si scrive una volta
-- sola, e chi lo usa ci punta. Gli indirizzi già scritti in giro diventano
-- voci della rubrica (uno solo per indirizzo) e i vecchi campi spariscono.
CREATE TABLE "IndirizzoRubrica" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL,
    "precedenti" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IndirizzoRubrica_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IndirizzoRubrica_email_key" ON "IndirizzoRubrica"("email");

ALTER TABLE "MiaSquadra" ADD COLUMN "emailId" TEXT;
ALTER TABLE "Safeguarding" ADD COLUMN "responsabileEmailId" TEXT;
ALTER TABLE "ServerPosta" ADD COLUMN "mittenteId" TEXT;

CREATE TABLE "_DestinatariEmailCertificato" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,
    CONSTRAINT "_DestinatariEmailCertificato_AB_pkey" PRIMARY KEY ("A", "B")
);
CREATE TABLE "_InoltroA" ("A" TEXT NOT NULL, "B" TEXT NOT NULL, CONSTRAINT "_InoltroA_AB_pkey" PRIMARY KEY ("A", "B"));
CREATE TABLE "_InoltroCc" ("A" TEXT NOT NULL, "B" TEXT NOT NULL, CONSTRAINT "_InoltroCc_AB_pkey" PRIMARY KEY ("A", "B"));
CREATE TABLE "_InoltroCcn" ("A" TEXT NOT NULL, "B" TEXT NOT NULL, CONSTRAINT "_InoltroCcn_AB_pkey" PRIMARY KEY ("A", "B"));
CREATE INDEX "_DestinatariEmailCertificato_B_index" ON "_DestinatariEmailCertificato"("B");
CREATE INDEX "_InoltroA_B_index" ON "_InoltroA"("B");
CREATE INDEX "_InoltroCc_B_index" ON "_InoltroCc"("B");
CREATE INDEX "_InoltroCcn_B_index" ON "_InoltroCcn"("B");

-- dove sta scritto ogni indirizzo, uno per riga
CREATE TEMP TABLE "_usi" AS
SELECT u."campo", u."chi", lower(e."email") AS "email", u."nome"
FROM (
    SELECT 'squadra' AS "campo", "id" AS "chi", "email" AS "testo", 'Squadra' AS "nome" FROM "MiaSquadra"
    UNION ALL
    SELECT 'safeguarding', "id", "responsabileEmail", "responsabileNome" FROM "Safeguarding"
    UNION ALL
    -- il mittente uguale alla casella non serve: vuoto vuol dire «la casella»
    SELECT 'mittente', "id", "mittente", COALESCE("nomeMittente", '') FROM "ServerPosta"
    WHERE lower("mittente") <> lower("utente")
    UNION ALL
    SELECT 'certificato', "id", "destinatari", '' FROM "EmailCertificato"
    UNION ALL
    SELECT 'a', "id", "inoltroA", '' FROM "ModelloIscrizione"
    UNION ALL
    SELECT 'cc', "id", "inoltroCc", '' FROM "ModelloIscrizione"
    UNION ALL
    SELECT 'ccn', "id", "inoltroCcn", '' FROM "ModelloIscrizione"
) u
CROSS JOIN LATERAL regexp_split_to_table(COALESCE(u."testo", ''), '[[:space:],;]+') AS e("email")
WHERE e."email" LIKE '%_@_%';

INSERT INTO "IndirizzoRubrica" ("id", "nome", "email")
SELECT 'rub_' || md5("email"), COALESCE(MAX(NULLIF("nome", '')), ''), "email"
FROM "_usi" GROUP BY "email";

UPDATE "MiaSquadra" m SET "emailId" = 'rub_' || md5(u."email") FROM "_usi" u WHERE u."campo" = 'squadra' AND u."chi" = m."id";
UPDATE "Safeguarding" s SET "responsabileEmailId" = 'rub_' || md5(u."email") FROM "_usi" u WHERE u."campo" = 'safeguarding' AND u."chi" = s."id";
UPDATE "ServerPosta" p SET "mittenteId" = 'rub_' || md5(u."email") FROM "_usi" u WHERE u."campo" = 'mittente' AND u."chi" = p."id";
INSERT INTO "_DestinatariEmailCertificato" SELECT DISTINCT "chi", 'rub_' || md5("email") FROM "_usi" WHERE "campo" = 'certificato';
INSERT INTO "_InoltroA" SELECT DISTINCT 'rub_' || md5("email"), "chi" FROM "_usi" WHERE "campo" = 'a';
INSERT INTO "_InoltroCc" SELECT DISTINCT 'rub_' || md5("email"), "chi" FROM "_usi" WHERE "campo" = 'cc';
INSERT INTO "_InoltroCcn" SELECT DISTINCT 'rub_' || md5("email"), "chi" FROM "_usi" WHERE "campo" = 'ccn';
DROP TABLE "_usi";

ALTER TABLE "IndirizzoRubrica" ALTER COLUMN "aggiornatoIl" DROP DEFAULT;
ALTER TABLE "MiaSquadra" DROP COLUMN "email";
ALTER TABLE "Safeguarding" DROP COLUMN "responsabileEmail";
ALTER TABLE "ServerPosta" DROP COLUMN "mittente";
ALTER TABLE "EmailCertificato" DROP COLUMN "destinatari";
ALTER TABLE "ModelloIscrizione" DROP COLUMN "inoltroA", DROP COLUMN "inoltroCc", DROP COLUMN "inoltroCcn";

ALTER TABLE "MiaSquadra" ADD CONSTRAINT "MiaSquadra_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "IndirizzoRubrica"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Safeguarding" ADD CONSTRAINT "Safeguarding_responsabileEmailId_fkey" FOREIGN KEY ("responsabileEmailId") REFERENCES "IndirizzoRubrica"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ServerPosta" ADD CONSTRAINT "ServerPosta_mittenteId_fkey" FOREIGN KEY ("mittenteId") REFERENCES "IndirizzoRubrica"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "_DestinatariEmailCertificato" ADD CONSTRAINT "_DestinatariEmailCertificato_A_fkey" FOREIGN KEY ("A") REFERENCES "EmailCertificato"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_DestinatariEmailCertificato" ADD CONSTRAINT "_DestinatariEmailCertificato_B_fkey" FOREIGN KEY ("B") REFERENCES "IndirizzoRubrica"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_InoltroA" ADD CONSTRAINT "_InoltroA_A_fkey" FOREIGN KEY ("A") REFERENCES "IndirizzoRubrica"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_InoltroA" ADD CONSTRAINT "_InoltroA_B_fkey" FOREIGN KEY ("B") REFERENCES "ModelloIscrizione"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_InoltroCc" ADD CONSTRAINT "_InoltroCc_A_fkey" FOREIGN KEY ("A") REFERENCES "IndirizzoRubrica"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_InoltroCc" ADD CONSTRAINT "_InoltroCc_B_fkey" FOREIGN KEY ("B") REFERENCES "ModelloIscrizione"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_InoltroCcn" ADD CONSTRAINT "_InoltroCcn_A_fkey" FOREIGN KEY ("A") REFERENCES "IndirizzoRubrica"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_InoltroCcn" ADD CONSTRAINT "_InoltroCcn_B_fkey" FOREIGN KEY ("B") REFERENCES "ModelloIscrizione"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- la rubrica la gestisce chi già configura la squadra
UPDATE "Ruolo" SET "permessi" = "permessi" || ARRAY['squadra.rubrica']::TEXT[]
WHERE ("chiave" = 'ADMIN' OR 'squadra.configura' = ANY("permessi"))
  AND NOT ('squadra.rubrica' = ANY("permessi"));
