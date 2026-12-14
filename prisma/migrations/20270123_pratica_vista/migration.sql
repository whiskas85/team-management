-- Il riquadro d'oro della pratica completata resta finché non si preme «Ok».
ALTER TABLE "PraticaIscrizione" ADD COLUMN "vistaIl" TIMESTAMP(3);
-- le pratiche già completate non devono riapparire
UPDATE "PraticaIscrizione" SET "vistaIl" = "completataIl" WHERE "stato" = 'COMPLETATA';
