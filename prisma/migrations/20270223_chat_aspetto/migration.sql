-- Sfondo e tema delle chat: per tutte, e per la singola.
ALTER TABLE "User" ADD COLUMN     "aspettoChat" JSONB;
ALTER TABLE "MembroChat" ADD COLUMN     "aspetto" JSONB;
