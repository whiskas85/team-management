-- Dove una persona riceve i soldi che la squadra le deve, e l'entrata che ne nasce
ALTER TABLE "User" ADD COLUMN "cassaIncassiId" TEXT;
ALTER TABLE "User" ADD CONSTRAINT "User_cassaIncassiId_fkey" FOREIGN KEY ("cassaIncassiId") REFERENCES "Cassa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "MovimentoCassa" ADD COLUMN "riflessoDiId" TEXT;
CREATE UNIQUE INDEX "MovimentoCassa_riflessoDiId_key" ON "MovimentoCassa"("riflessoDiId");
ALTER TABLE "MovimentoCassa" ADD CONSTRAINT "MovimentoCassa_riflessoDiId_fkey" FOREIGN KEY ("riflessoDiId") REFERENCES "MovimentoCassa"("id") ON DELETE CASCADE ON UPDATE CASCADE;
