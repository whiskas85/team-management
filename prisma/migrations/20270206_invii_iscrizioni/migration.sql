CREATE TABLE "InvioIscrizioni" (
    "id" TEXT NOT NULL,
    "stagioneId" TEXT NOT NULL,
    "quando" TIMESTAMP(3) NOT NULL,
    "gruppi" JSONB NOT NULL,
    "creatoDaId" TEXT,
    "inviatoIl" TIMESTAMP(3),
    "esito" TEXT,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "InvioIscrizioni_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "InvioIscrizioni_inviatoIl_quando_idx" ON "InvioIscrizioni"("inviatoIl", "quando");
