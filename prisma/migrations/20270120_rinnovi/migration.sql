-- Rinnovi e iscrizioni a modelli: modelli, passi, pratiche, risposte; l'anno delle iscrizioni.
-- CreateEnum
CREATE TYPE "TipoPassoIscrizione" AS ENUM ('LETTURA', 'FIRMA');

-- CreateEnum
CREATE TYPE "ModoFirma" AS ENUM ('DITO', 'CARTA');

-- CreateEnum
CREATE TYPE "StatoPratica" AS ENUM ('INVIATA', 'ACCETTATA', 'COMPLETATA', 'RIFIUTATA');



ALTER TABLE "Impostazioni" ADD COLUMN     "stagioneIscrizioniId" TEXT;


-- CreateTable
CREATE TABLE "ModelloIscrizione" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "descrizione" TEXT,
    "tipo" "TipoIscrizione" NOT NULL DEFAULT 'REISCRIZIONE',
    "attivo" BOOLEAN NOT NULL DEFAULT true,
    "ordine" INTEGER NOT NULL DEFAULT 0,
    "campi" JSONB NOT NULL DEFAULT '{}',
    "quota" DECIMAL(10,2),
    "quotaNome" TEXT,
    "inoltroA" TEXT,
    "inoltroCc" TEXT,
    "inoltroCcn" TEXT,
    "inoltroOggetto" TEXT,
    "inoltroTesto" TEXT,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModelloIscrizione_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassoIscrizione" (
    "id" TEXT NOT NULL,
    "modelloId" TEXT NOT NULL,
    "ordine" INTEGER NOT NULL DEFAULT 0,
    "tipo" "TipoPassoIscrizione" NOT NULL,
    "titolo" TEXT NOT NULL,
    "testo" TEXT NOT NULL DEFAULT '',
    "obbligatorio" BOOLEAN NOT NULL DEFAULT true,
    "inoltra" BOOLEAN NOT NULL DEFAULT false,
    "pdfPath" TEXT,
    "pdfNome" TEXT,
    "mappaCampi" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "PassoIscrizione_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PraticaIscrizione" (
    "id" TEXT NOT NULL,
    "modelloId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "stagioneId" TEXT NOT NULL,
    "stato" "StatoPratica" NOT NULL DEFAULT 'INVIATA',
    "inviataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inviataDaId" TEXT,
    "accettataIl" TIMESTAMP(3),
    "datiIl" TIMESTAMP(3),
    "completataIl" TIMESTAMP(3),
    "rifiutataIl" TIMESTAMP(3),
    "motivoRifiuto" TEXT,
    "paymentId" TEXT,
    "inoltrataIl" TIMESTAMP(3),
    "erroreInoltro" TEXT,

    CONSTRAINT "PraticaIscrizione_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RispostaPasso" (
    "praticaId" TEXT NOT NULL,
    "passoId" TEXT NOT NULL,
    "accettato" BOOLEAN,
    "modo" "ModoFirma",
    "filePath" TEXT,
    "fileNome" TEXT,
    "fileTipo" TEXT,
    "fattoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RispostaPasso_pkey" PRIMARY KEY ("praticaId","passoId")
);

-- CreateIndex
CREATE INDEX "ModelloIscrizione_attivo_ordine_idx" ON "ModelloIscrizione"("attivo", "ordine");

-- CreateIndex
CREATE INDEX "PassoIscrizione_modelloId_ordine_idx" ON "PassoIscrizione"("modelloId", "ordine");

-- CreateIndex
CREATE UNIQUE INDEX "PraticaIscrizione_paymentId_key" ON "PraticaIscrizione"("paymentId");

-- CreateIndex
CREATE INDEX "PraticaIscrizione_stagioneId_stato_idx" ON "PraticaIscrizione"("stagioneId", "stato");

-- CreateIndex
CREATE UNIQUE INDEX "PraticaIscrizione_userId_stagioneId_key" ON "PraticaIscrizione"("userId", "stagioneId");

-- CreateIndex
CREATE INDEX "RispostaPasso_passoId_idx" ON "RispostaPasso"("passoId");

-- AddForeignKey
ALTER TABLE "PassoIscrizione" ADD CONSTRAINT "PassoIscrizione_modelloId_fkey" FOREIGN KEY ("modelloId") REFERENCES "ModelloIscrizione"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PraticaIscrizione" ADD CONSTRAINT "PraticaIscrizione_modelloId_fkey" FOREIGN KEY ("modelloId") REFERENCES "ModelloIscrizione"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PraticaIscrizione" ADD CONSTRAINT "PraticaIscrizione_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PraticaIscrizione" ADD CONSTRAINT "PraticaIscrizione_stagioneId_fkey" FOREIGN KEY ("stagioneId") REFERENCES "Stagione"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PraticaIscrizione" ADD CONSTRAINT "PraticaIscrizione_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RispostaPasso" ADD CONSTRAINT "RispostaPasso_praticaId_fkey" FOREIGN KEY ("praticaId") REFERENCES "PraticaIscrizione"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RispostaPasso" ADD CONSTRAINT "RispostaPasso_passoId_fkey" FOREIGN KEY ("passoId") REFERENCES "PassoIscrizione"("id") ON DELETE CASCADE ON UPDATE CASCADE;

