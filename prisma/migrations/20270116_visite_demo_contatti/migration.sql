-- Chi prova la demo si presenta: nome, cognome, telefono, email e, se vuole,
-- la sua squadra. Arrivano con ogni visita.
ALTER TABLE "VisitaDemo" ADD COLUMN "nome" TEXT;
ALTER TABLE "VisitaDemo" ADD COLUMN "cognome" TEXT;
ALTER TABLE "VisitaDemo" ADD COLUMN "telefono" TEXT;
ALTER TABLE "VisitaDemo" ADD COLUMN "email" TEXT;
ALTER TABLE "VisitaDemo" ADD COLUMN "squadra" TEXT;
