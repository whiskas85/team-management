-- La pagina Notifiche: cosa è arrivato a ognuno, quando, e com'è finita.
CREATE TABLE "Notifica" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "chiave" TEXT,
    "cosa" TEXT NOT NULL,
    "titolo" TEXT NOT NULL,
    "testo" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "daFare" BOOLEAN NOT NULL DEFAULT false,
    "viva" BOOLEAN NOT NULL DEFAULT false,
    "arrivataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "chiusaIl" TIMESTAMP(3),
    "esito" TEXT,
    CONSTRAINT "Notifica_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Notifica_userId_chiave_key" ON "Notifica"("userId", "chiave");
CREATE INDEX "Notifica_userId_chiusaIl_idx" ON "Notifica"("userId", "chiusaIl");
ALTER TABLE "Notifica" ADD CONSTRAINT "Notifica_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
