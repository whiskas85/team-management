-- Lo storico delle risposte alle attività: lo scrive un trigger su EventRsvp,
-- così ogni cambiamento resta, da qualunque parte del gestionale arrivi.
CREATE TABLE "StoricoRisposta" (
    "id" TEXT NOT NULL DEFAULT (gen_random_uuid())::text,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "cosa" TEXT NOT NULL,
    "note" TEXT,
    "quando" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StoricoRisposta_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StoricoRisposta_eventId_userId_quando_idx" ON "StoricoRisposta"("eventId", "userId", "quando");
ALTER TABLE "StoricoRisposta" ADD CONSTRAINT "StoricoRisposta_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StoricoRisposta" ADD CONSTRAINT "StoricoRisposta_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- le risposte che ci sono già: il punto di partenza, alla data che si conosce
INSERT INTO "StoricoRisposta" ("eventId", "userId", "cosa", "note", "quando")
SELECT "eventId", "userId", "status"::text, "note", "respondedAt" FROM "EventRsvp";

CREATE FUNCTION storico_risposta() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- la data della risposta, non l'ora in cui la si scrive (importazioni)
    INSERT INTO "StoricoRisposta" ("eventId", "userId", "cosa", "note", "quando")
    VALUES (NEW."eventId", NEW."userId", NEW."status"::text, NEW."note", COALESCE(NEW."respondedAt", now()));
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW."status" IS DISTINCT FROM OLD."status" OR NEW."note" IS DISTINCT FROM OLD."note" THEN
      INSERT INTO "StoricoRisposta" ("eventId", "userId", "cosa", "note")
      VALUES (NEW."eventId", NEW."userId", NEW."status"::text, NEW."note");
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    -- tolta dall'attività; non quando se ne vanno l'attività o la persona
    -- intere (cancellazione a cascata: lo storico se ne va con loro)
    IF EXISTS (SELECT 1 FROM "Event" WHERE "id" = OLD."eventId")
       AND EXISTS (SELECT 1 FROM "User" WHERE "id" = OLD."userId") THEN
      INSERT INTO "StoricoRisposta" ("eventId", "userId", "cosa")
      VALUES (OLD."eventId", OLD."userId", 'TOLTO');
    END IF;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER storico_risposta
AFTER INSERT OR UPDATE OR DELETE ON "EventRsvp"
FOR EACH ROW EXECUTE FUNCTION storico_risposta();
