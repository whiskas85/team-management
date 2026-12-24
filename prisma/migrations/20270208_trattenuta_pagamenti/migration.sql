-- La tariffa trattenuta da chi trasporta i soldi (PayPal «beni e servizi»)
ALTER TABLE "Payment" ADD COLUMN "commissione" DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE "MovimentoCredito" ADD COLUMN "commissione" DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE "MetodoPagamento" ADD COLUMN "trattenutaPerc" DECIMAL(5,2);
ALTER TABLE "MetodoPagamento" ADD COLUMN "trattenutaFissa" DECIMAL(10,2);
