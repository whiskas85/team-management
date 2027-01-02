-- Nelle chat si manda anche una posizione e un'attivita', e un messaggio si inoltra.
-- AlterEnum
ALTER TYPE "TipoMessaggioChat" ADD VALUE 'POSIZIONE';
ALTER TYPE "TipoMessaggioChat" ADD VALUE 'EVENTO';

-- AlterTable
ALTER TABLE "MessaggioChat" ADD COLUMN     "eventoId" TEXT,
ADD COLUMN     "inoltrato" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lat" DOUBLE PRECISION,
ADD COLUMN     "lng" DOUBLE PRECISION;

-- AddForeignKey
ALTER TABLE "MessaggioChat" ADD CONSTRAINT "MessaggioChat_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;
