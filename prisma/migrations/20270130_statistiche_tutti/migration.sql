-- Le statistiche Squadra, Attività e Operatori le vedono tutti: i ruoli di
-- fabbrica le ottengono, come dice il catalogo. Un ruolo fatto a mano che
-- vedeva già le statistiche continua a vedere tutte le schede.
UPDATE "Ruolo"
SET "permessi" = "permessi" || ARRAY['statistiche.squadra', 'statistiche.attivita', 'statistiche.operatori']::TEXT[]
WHERE ("chiave" IN ('ADMIN', 'AMMINISTRAZIONE', 'SEGRETERIA', 'TL', 'MODERATORE', 'ATLETA')
       OR 'squadra.statistiche' = ANY("permessi"))
  AND NOT ('statistiche.squadra' = ANY("permessi"));
