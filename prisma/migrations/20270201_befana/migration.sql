-- La Befana fra le feste di partenza: la scopa e una pioggia di dolci, il 5 e
-- il 6 gennaio. Più corta di Capodanno, in quei due giorni vale lei. Senza
-- logo: quello lo carica la squadra dalla pagina degli effetti.
INSERT INTO "EffettoFesta" ("id", "nome", "tipo", "dal", "al", "ogniAnno", "durata", "attivo")
VALUES ('festa_befana', 'Befana', 'BEFANA', '2027-01-05', '2027-01-06', true, 4, true)
ON CONFLICT ("id") DO NOTHING;
