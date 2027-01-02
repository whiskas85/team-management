-- La chat: private, gruppi, eventi, rosa della stagione e nuovi (lib/chat).
-- Chi c'e' nelle chat di evento, rosa e nuovi non si salva: si calcola.
-- CreateEnum
CREATE TYPE "TipoChat" AS ENUM ('PRIVATA', 'GRUPPO', 'EVENTO', 'ROSA', 'NUOVI');

-- CreateEnum
CREATE TYPE "TipoMessaggioChat" AS ENUM ('TESTO', 'FOTO', 'GIF', 'VOCALE', 'DOCUMENTO', 'SONDAGGIO', 'SISTEMA');

-- AlterTable
ALTER TABLE "Segnalazione" ADD COLUMN     "messaggioChatId" TEXT;

-- AlterTable
ALTER TABLE "Sondaggio" ADD COLUMN     "chatId" TEXT;

-- CreateTable
CREATE TABLE "Chat" (
    "id" TEXT NOT NULL,
    "tipo" "TipoChat" NOT NULL,
    "nome" TEXT,
    "chiave" TEXT,
    "eventoId" TEXT,
    "stagioneId" TEXT,
    "creataDaId" TEXT,
    "creataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fissatoId" TEXT,

    CONSTRAINT "Chat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembroChat" (
    "chatId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "aMano" BOOLEAN NOT NULL DEFAULT false,
    "admin" BOOLEAN NOT NULL DEFAULT false,
    "lettoIl" TIMESTAMP(3),
    "silenziata" BOOLEAN NOT NULL DEFAULT false,
    "entratoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MembroChat_pkey" PRIMARY KEY ("chatId","userId")
);

-- CreateTable
CREATE TABLE "MessaggioChat" (
    "id" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "autoreId" TEXT,
    "tipo" "TipoMessaggioChat" NOT NULL DEFAULT 'TESTO',
    "testo" TEXT,
    "rispostaAId" TEXT,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modificatoIl" TIMESTAMP(3),
    "eliminatoIl" TIMESTAMP(3),
    "filePath" TEXT,
    "fileName" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "larghezza" INTEGER,
    "altezza" INTEGER,
    "durata" INTEGER,
    "gifUrl" TEXT,
    "allegatoId" TEXT,
    "sondaggioId" TEXT,

    CONSTRAINT "MessaggioChat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReazioneChat" (
    "messaggioId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "emoji" TEXT NOT NULL,

    CONSTRAINT "ReazioneChat_pkey" PRIMARY KEY ("messaggioId","userId")
);

-- CreateTable
CREATE TABLE "ChiaveGif" (
    "id" TEXT NOT NULL DEFAULT 'giphy',
    "chiaveCifrata" TEXT NOT NULL,
    "salvataDa" TEXT,
    "salvataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChiaveGif_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Chat_chiave_key" ON "Chat"("chiave");

-- CreateIndex
CREATE UNIQUE INDEX "Chat_eventoId_key" ON "Chat"("eventoId");

-- CreateIndex
CREATE UNIQUE INDEX "Chat_stagioneId_key" ON "Chat"("stagioneId");

-- CreateIndex
CREATE UNIQUE INDEX "Chat_fissatoId_key" ON "Chat"("fissatoId");

-- CreateIndex
CREATE INDEX "Chat_ultimoIl_idx" ON "Chat"("ultimoIl");

-- CreateIndex
CREATE INDEX "MembroChat_userId_idx" ON "MembroChat"("userId");

-- CreateIndex
CREATE INDEX "MessaggioChat_chatId_creatoIl_idx" ON "MessaggioChat"("chatId", "creatoIl");

-- CreateIndex
CREATE UNIQUE INDEX "Segnalazione_segnalatoreId_messaggioChatId_key" ON "Segnalazione"("segnalatoreId", "messaggioChatId");

-- AddForeignKey
ALTER TABLE "Segnalazione" ADD CONSTRAINT "Segnalazione_messaggioChatId_fkey" FOREIGN KEY ("messaggioChatId") REFERENCES "MessaggioChat"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sondaggio" ADD CONSTRAINT "Sondaggio_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "Chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chat" ADD CONSTRAINT "Chat_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chat" ADD CONSTRAINT "Chat_stagioneId_fkey" FOREIGN KEY ("stagioneId") REFERENCES "Stagione"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chat" ADD CONSTRAINT "Chat_creataDaId_fkey" FOREIGN KEY ("creataDaId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Chat" ADD CONSTRAINT "Chat_fissatoId_fkey" FOREIGN KEY ("fissatoId") REFERENCES "MessaggioChat"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembroChat" ADD CONSTRAINT "MembroChat_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "Chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembroChat" ADD CONSTRAINT "MembroChat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessaggioChat" ADD CONSTRAINT "MessaggioChat_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "Chat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessaggioChat" ADD CONSTRAINT "MessaggioChat_autoreId_fkey" FOREIGN KEY ("autoreId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessaggioChat" ADD CONSTRAINT "MessaggioChat_rispostaAId_fkey" FOREIGN KEY ("rispostaAId") REFERENCES "MessaggioChat"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessaggioChat" ADD CONSTRAINT "MessaggioChat_allegatoId_fkey" FOREIGN KEY ("allegatoId") REFERENCES "AllegatoEvento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessaggioChat" ADD CONSTRAINT "MessaggioChat_sondaggioId_fkey" FOREIGN KEY ("sondaggioId") REFERENCES "Sondaggio"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReazioneChat" ADD CONSTRAINT "ReazioneChat_messaggioId_fkey" FOREIGN KEY ("messaggioId") REFERENCES "MessaggioChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReazioneChat" ADD CONSTRAINT "ReazioneChat_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- I permessi, come dice il catalogo. I ruoli fatti a mano li decide chi li ha
-- creati.
UPDATE "Ruolo" SET "permessi" = "permessi" || ARRAY['chat.privata', 'chat.gruppi']::TEXT[]
WHERE "chiave" IN ('ADMIN', 'AMMINISTRAZIONE', 'SEGRETERIA', 'TL', 'MODERATORE', 'ATLETA')
  AND NOT ('chat.privata' = ANY("permessi"));
UPDATE "Ruolo" SET "permessi" = "permessi" || ARRAY['chat.squadra', 'chat.gif']::TEXT[]
WHERE "chiave" = 'ADMIN' AND NOT ('chat.squadra' = ANY("permessi"));
