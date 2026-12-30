-- Da quanti giorni prima di un'attività si accende il numero delle polizze nel menu.
ALTER TABLE "Impostazioni" ADD COLUMN "polizzePreavvisoGiorni" INTEGER NOT NULL DEFAULT 14;
