-- Gli effetti delle feste: qualche secondo di neve, fuochi o uova a ogni
-- apertura dell'app, nel periodo scelto, e un logo delle feste facoltativo.
CREATE TABLE "EffettoFesta" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "dal" DATE NOT NULL,
    "al" DATE NOT NULL,
    "ogniAnno" BOOLEAN NOT NULL DEFAULT true,
    "durata" INTEGER NOT NULL DEFAULT 4,
    "attivo" BOOLEAN NOT NULL DEFAULT false,
    "logoPath" TEXT,
    "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aggiornatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EffettoFesta_pkey" PRIMARY KEY ("id")
);

-- Le feste di partenza, già pronte: Natale e Capodanno accesi, le altre da
-- accendere quando si vuole (Pasqua cambia data ogni anno: va sistemata).
INSERT INTO "EffettoFesta" ("id", "nome", "tipo", "dal", "al", "ogniAnno", "durata", "attivo") VALUES
('festa_natale', 'Natale', 'NEVE', '2026-12-08', '2026-12-30', true, 4, true),
('festa_capodanno', 'Capodanno', 'FUOCHI', '2026-12-31', '2027-01-06', true, 4, true),
('festa_carnevale', 'Carnevale', 'CORIANDOLI', '2027-02-04', '2027-02-09', false, 3, false),
('festa_sanvalentino', 'San Valentino', 'CUORI', '2027-02-14', '2027-02-14', true, 3, false),
('festa_pasqua', 'Pasqua', 'UOVA', '2027-03-25', '2027-03-29', false, 4, false),
('festa_halloween', 'Halloween', 'ZUCCHE', '2026-10-31', '2026-10-31', true, 3, false);
