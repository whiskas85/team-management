-- La posta del dominio: i server di ogni dominio della squadra e le caselle
-- che le persone collegano dal profilo.
CREATE TABLE "DominioPosta" (
    "id" TEXT NOT NULL,
    "dominio" TEXT NOT NULL,
    "fornitore" TEXT NOT NULL DEFAULT 'aruba',
    "imapHost" TEXT NOT NULL,
    "imapPorta" INTEGER NOT NULL DEFAULT 993,
    "smtpHost" TEXT NOT NULL,
    "smtpPorta" INTEGER NOT NULL DEFAULT 465,
    "smtpSicuro" BOOLEAN NOT NULL DEFAULT true,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DominioPosta_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DominioPosta_dominio_key" ON "DominioPosta"("dominio");

CREATE TABLE "CasellaPosta" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dominioId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "nomeMittente" TEXT NOT NULL DEFAULT '',
    "passwordCifrata" TEXT NOT NULL,
    "firma" TEXT NOT NULL DEFAULT '',
    "avvisi" BOOLEAN NOT NULL DEFAULT true,
    "uidValidity" TEXT,
    "ultimoUid" INTEGER NOT NULL DEFAULT 0,
    "nonLette" INTEGER NOT NULL DEFAULT 0,
    "errore" TEXT,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CasellaPosta_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CasellaPosta_userId_email_key" ON "CasellaPosta"("userId", "email");
CREATE INDEX "CasellaPosta_dominioId_idx" ON "CasellaPosta"("dominioId");
ALTER TABLE "CasellaPosta" ADD CONSTRAINT "CasellaPosta_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CasellaPosta" ADD CONSTRAINT "CasellaPosta_dominioId_fkey" FOREIGN KEY ("dominioId") REFERENCES "DominioPosta"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- la propria casella la può collegare chiunque ne abbia la password
UPDATE "Ruolo" SET "permessi" = "permessi" || ARRAY['posta.usa']::TEXT[]
WHERE "chiave" IN ('ADMIN', 'AMMINISTRAZIONE', 'SEGRETERIA', 'TL', 'MODERATORE', 'ATLETA')
  AND NOT ('posta.usa' = ANY("permessi"));
