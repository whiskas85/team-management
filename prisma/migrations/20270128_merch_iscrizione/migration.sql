-- Il merchandising proposto nei modelli di iscrizione, e gli ordini che ne nascono.
CREATE TABLE "ArticoloModello" (
    "id" TEXT NOT NULL,
    "modelloId" TEXT NOT NULL,
    "voceId" TEXT NOT NULL,
    "ordine" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "ArticoloModello_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ArticoloModello_modelloId_voceId_key" ON "ArticoloModello"("modelloId", "voceId");
CREATE INDEX "ArticoloModello_modelloId_ordine_idx" ON "ArticoloModello"("modelloId", "ordine");
ALTER TABLE "ArticoloModello" ADD CONSTRAINT "ArticoloModello_modelloId_fkey" FOREIGN KEY ("modelloId") REFERENCES "ModelloIscrizione"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ArticoloModello" ADD CONSTRAINT "ArticoloModello_voceId_fkey" FOREIGN KEY ("voceId") REFERENCES "VoceAnnuncio"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Ordine" ADD COLUMN "praticaId" TEXT;
ALTER TABLE "Ordine" ADD CONSTRAINT "Ordine_praticaId_fkey" FOREIGN KEY ("praticaId") REFERENCES "PraticaIscrizione"("id") ON DELETE SET NULL ON UPDATE CASCADE;
