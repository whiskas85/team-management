-- Una chat si silenzia per un po', non solo per sempre
ALTER TABLE "MembroChat" ADD COLUMN "silenziataFino" TIMESTAMP(3);
