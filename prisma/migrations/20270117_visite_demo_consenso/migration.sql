-- Chi prova la demo può entrare anche senza dare il permesso di essere
-- ricontattato: si registra cosa ha scelto. Le visite di prima l'avevano
-- dato per forza (la spunta era obbligatoria).
ALTER TABLE "VisitaDemo" ADD COLUMN "contattabile" BOOLEAN;
UPDATE "VisitaDemo" SET "contattabile" = true WHERE "nome" IS NOT NULL;
