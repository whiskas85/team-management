-- L'intestazione dei documenti dei rinnovi (logo e righe) e la professione.
ALTER TABLE "ModelloIscrizione" ADD COLUMN     "intestazione" TEXT,
ADD COLUMN     "logoPath" TEXT;
ALTER TABLE "User" ADD COLUMN     "professione" TEXT;
