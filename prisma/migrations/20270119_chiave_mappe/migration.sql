-- La chiave di Google per la ricerca dei posti, cifrata, con il conto mensile.
CREATE TABLE "ChiaveMappe" (
    "id" TEXT NOT NULL DEFAULT 'google',
    "chiaveCifrata" TEXT NOT NULL,
    "limiteMese" INTEGER NOT NULL DEFAULT 4500,
    "mese" TEXT NOT NULL DEFAULT '',
    "ricercheMese" INTEGER NOT NULL DEFAULT 0,
    "salvataDa" TEXT,
    "salvataIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "provatoIl" TIMESTAMP(3),
    "erroreProva" TEXT,

    CONSTRAINT "ChiaveMappe_pkey" PRIMARY KEY ("id")
);
