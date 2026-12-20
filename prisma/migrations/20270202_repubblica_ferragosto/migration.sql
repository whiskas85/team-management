-- Due feste in più fra quelle di partenza, accese, ogni anno: la Festa della
-- Repubblica con le Frecce Tricolori e Ferragosto con la pioggia d'estate.
-- Senza logo: quello lo carica la squadra dalla pagina degli effetti.
INSERT INTO "EffettoFesta" ("id", "nome", "tipo", "dal", "al", "ogniAnno", "durata", "attivo") VALUES
('festa_repubblica', 'Festa della Repubblica', 'TRICOLORE', '2027-06-02', '2027-06-02', true, 4, true),
('festa_ferragosto', 'Ferragosto', 'ESTATE', '2027-08-15', '2027-08-15', true, 4, true)
ON CONFLICT ("id") DO NOTHING;
