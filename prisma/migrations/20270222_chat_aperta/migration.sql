-- La chat di un'attivita': aperta a chi la vede, o riservata a chi partecipa.
ALTER TABLE "TipoAttivita" ADD COLUMN     "chatAperta" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Event" ADD COLUMN     "chatAperta" BOOLEAN;
ALTER TABLE "MembroChat" ADD COLUMN     "segue" BOOLEAN NOT NULL DEFAULT false;

-- Aperte dove si gioca e non e' una gara, un torneo o una riunione; poi si cambia nelle tipologie.
UPDATE "TipoAttivita" SET "chatAperta" = true WHERE "riserve" = false AND "riunione" = false AND "tipoQuota" NOT IN ('GARA', 'TORNEO');
