-- Lo storico delle risposte lo vedono l'admin (sempre) e i referenti
-- dell'attività: ai ruoli di fabbrica si aggiunge l'azione «sulle proprie»,
-- come dice il catalogo (calendario.storico). I ruoli fatti a mano no: li
-- decide chi li ha creati.
UPDATE "Ruolo"
SET "permessi" = array_append("permessi", 'calendario.storico:proprie')
WHERE "chiave" IN ('AMMINISTRAZIONE', 'SEGRETERIA', 'TL', 'MODERATORE', 'ATLETA')
  AND NOT ('calendario.storico:proprie' = ANY("permessi"));
