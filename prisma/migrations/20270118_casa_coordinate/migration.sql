-- Dove sta casa di ognuno sulla mappa, ricavato dall'indirizzo del profilo:
-- serve a dire di quanto si allunga un viaggio passando a prenderlo.
ALTER TABLE "User" ADD COLUMN "casaLat" DOUBLE PRECISION;
ALTER TABLE "User" ADD COLUMN "casaLng" DOUBLE PRECISION;
ALTER TABLE "User" ADD COLUMN "casaFirma" TEXT;
