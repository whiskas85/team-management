-- Le quote dei modelli di iscrizione diventano un elenco di voci (dal listino o
-- a mano, ognuna con la sua cassa), e una pratica ha una quota per voce.

-- CreateTable
CREATE TABLE "VoceQuotaModello" (
    "id" TEXT NOT NULL,
    "modelloId" TEXT NOT NULL,
    "ordine" INTEGER NOT NULL DEFAULT 0,
    "tariffaId" TEXT,
    "nome" TEXT NOT NULL,
    "importo" DECIMAL(10,2) NOT NULL,
    "cassaId" TEXT,
    CONSTRAINT "VoceQuotaModello_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "VoceQuotaModello_modelloId_ordine_idx" ON "VoceQuotaModello"("modelloId", "ordine");
ALTER TABLE "VoceQuotaModello" ADD CONSTRAINT "VoceQuotaModello_modelloId_fkey" FOREIGN KEY ("modelloId") REFERENCES "ModelloIscrizione"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VoceQuotaModello" ADD CONSTRAINT "VoceQuotaModello_tariffaId_fkey" FOREIGN KEY ("tariffaId") REFERENCES "Tariffa"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VoceQuotaModello" ADD CONSTRAINT "VoceQuotaModello_cassaId_fkey" FOREIGN KEY ("cassaId") REFERENCES "Cassa"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- la quota unica di prima diventa la prima voce
INSERT INTO "VoceQuotaModello" ("id", "modelloId", "ordine", "nome", "importo")
SELECT 'vq' || md5(random()::text || "id"), "id", 0, COALESCE("quotaNome", 'Quota'), "quota"
FROM "ModelloIscrizione" WHERE "quota" IS NOT NULL AND "quota" > 0;

ALTER TABLE "ModelloIscrizione" DROP COLUMN "quota",
DROP COLUMN "quotaNome";

-- la quota della pratica: dalla pratica al pagamento
ALTER TABLE "Payment" ADD COLUMN "praticaId" TEXT;
UPDATE "Payment" p SET "praticaId" = pr."id"
FROM "PraticaIscrizione" pr WHERE pr."paymentId" = p."id";
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_praticaId_fkey" FOREIGN KEY ("praticaId") REFERENCES "PraticaIscrizione"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PraticaIscrizione" DROP CONSTRAINT "PraticaIscrizione_paymentId_fkey";
DROP INDEX "PraticaIscrizione_paymentId_key";
ALTER TABLE "PraticaIscrizione" DROP COLUMN "paymentId";
