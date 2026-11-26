-- Le visite al portale demo, raccontate dalla demo a questo gestionale.
CREATE TABLE "VisitaDemo" (
    "id" TEXT NOT NULL,
    "quando" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "visitatore" TEXT NOT NULL,
    "cosa" TEXT NOT NULL,
    "figura" TEXT,
    "dispositivo" TEXT,
    "provenienza" TEXT,

    CONSTRAINT "VisitaDemo_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "VisitaDemo_quando_idx" ON "VisitaDemo"("quando");
CREATE INDEX "VisitaDemo_visitatore_idx" ON "VisitaDemo"("visitatore");
