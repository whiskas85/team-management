-- Gli account email sono della squadra: si collegano una volta sola e l'admin
-- decide chi li usa. Quello delle email automatiche diventa uno di loro.

CREATE TABLE "AccessoCasella" (
    "id" TEXT NOT NULL,
    "casellaId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "leggere" BOOLEAN NOT NULL DEFAULT false,
    "avvisi" BOOLEAN NOT NULL DEFAULT true,
    "firma" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "AccessoCasella_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "MittenteAutomatico" (
    "tipo" TEXT NOT NULL,
    "casellaId" TEXT NOT NULL,
    CONSTRAINT "MittenteAutomatico_pkey" PRIMARY KEY ("tipo")
);

-- chi aveva collegato una casella continua a leggerla; se l'avevano collegata
-- in più persone, ne resta una sola (quella che funziona) per tutte
INSERT INTO "AccessoCasella" ("id", "casellaId", "userId", "leggere", "avvisi", "firma")
SELECT 'acc_' || c."id", t."id", c."userId", true, c."avvisi", c."firma"
FROM "CasellaPosta" c
JOIN (
    SELECT DISTINCT ON ("email") "id", "email"
    FROM "CasellaPosta"
    ORDER BY "email", ("errore" IS NOT NULL), "creatoIl", "id"
) t ON t."email" = c."email";
DELETE FROM "CasellaPosta" c
WHERE NOT EXISTS (SELECT 1 FROM "AccessoCasella" a WHERE a."casellaId" = c."id");

ALTER TABLE "CasellaPosta" DROP CONSTRAINT "CasellaPosta_userId_fkey";
DROP INDEX "CasellaPosta_userId_email_key";
ALTER TABLE "CasellaPosta"
    DROP COLUMN "userId",
    DROP COLUMN "firma",
    DROP COLUMN "avvisi",
    ADD COLUMN "utente" TEXT,
    ADD COLUMN "mittenteId" TEXT,
    ALTER COLUMN "passwordCifrata" DROP NOT NULL;
CREATE UNIQUE INDEX "CasellaPosta_email_key" ON "CasellaPosta"("email");

-- il server delle email automatiche: il suo dominio, poi il suo account
CREATE TEMP TABLE "_server" AS
SELECT s.*, lower(trim(CASE WHEN s."utente" LIKE '%@%' THEN s."utente" ELSE r."email" END)) AS "indirizzo"
FROM "ServerPosta" s
LEFT JOIN "IndirizzoRubrica" r ON r."id" = s."mittenteId"
WHERE s."attivo";

INSERT INTO "DominioPosta" ("id", "dominio", "fornitore", "imapHost", "smtpHost", "smtpPorta", "smtpSicuro")
SELECT 'dominio_server', split_part("indirizzo", '@', 2),
    CASE "host"
        WHEN 'smtps.aruba.it' THEN 'aruba'
        WHEN 'smtp.gmail.com' THEN 'gmail'
        WHEN 'smtp.office365.com' THEN 'microsoft'
        WHEN 'smtp.libero.it' THEN 'libero'
        WHEN 'smtp.mail.yahoo.com' THEN 'yahoo'
        WHEN 'smtp.mail.me.com' THEN 'icloud'
        ELSE 'altro' END,
    CASE "host"
        WHEN 'smtps.aruba.it' THEN 'imaps.aruba.it'
        WHEN 'smtp.gmail.com' THEN 'imap.gmail.com'
        WHEN 'smtp.libero.it' THEN 'imapmail.libero.it'
        WHEN 'smtp.mail.yahoo.com' THEN 'imap.mail.yahoo.com'
        WHEN 'smtp.mail.me.com' THEN 'imap.mail.me.com'
        ELSE '' END,
    "host", "porta", "sicuro"
FROM "_server" WHERE "indirizzo" LIKE '%@%'
ON CONFLICT ("dominio") DO NOTHING;

INSERT INTO "CasellaPosta" ("id", "dominioId", "email", "utente", "nomeMittente", "mittenteId", "passwordCifrata")
SELECT 'casella_server', d."id", s."indirizzo",
    CASE WHEN s."utente" LIKE '%@%' THEN NULL ELSE s."utente" END,
    coalesce(s."nomeMittente", ''), s."mittenteId", s."passwordCifrata"
FROM "_server" s
JOIN "DominioPosta" d ON d."dominio" = split_part(s."indirizzo", '@', 2)
ON CONFLICT ("email") DO UPDATE SET
    "mittenteId" = EXCLUDED."mittenteId",
    "nomeMittente" = CASE WHEN "CasellaPosta"."nomeMittente" = '' THEN EXCLUDED."nomeMittente" ELSE "CasellaPosta"."nomeMittente" END,
    "passwordCifrata" = CASE WHEN "CasellaPosta"."errore" IS NULL THEN "CasellaPosta"."passwordCifrata" ELSE EXCLUDED."passwordCifrata" END,
    "errore" = NULL;

INSERT INTO "MittenteAutomatico" ("tipo", "casellaId")
SELECT 'predefinita', c."id" FROM "_server" s JOIN "CasellaPosta" c ON c."email" = s."indirizzo";

DROP TABLE "_server";
DROP TABLE "ServerPosta";

CREATE UNIQUE INDEX "AccessoCasella_casellaId_userId_key" ON "AccessoCasella"("casellaId", "userId");
CREATE INDEX "AccessoCasella_userId_idx" ON "AccessoCasella"("userId");
ALTER TABLE "AccessoCasella" ADD CONSTRAINT "AccessoCasella_casellaId_fkey" FOREIGN KEY ("casellaId") REFERENCES "CasellaPosta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AccessoCasella" ADD CONSTRAINT "AccessoCasella_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MittenteAutomatico" ADD CONSTRAINT "MittenteAutomatico_casellaId_fkey" FOREIGN KEY ("casellaId") REFERENCES "CasellaPosta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CasellaPosta" ADD CONSTRAINT "CasellaPosta_mittenteId_fkey" FOREIGN KEY ("mittenteId") REFERENCES "IndirizzoRubrica"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- chi usa un account lo dice l'assegnazione, non più un permesso del ruolo
UPDATE "Ruolo" SET "permessi" = array_remove("permessi", 'posta.usa');
