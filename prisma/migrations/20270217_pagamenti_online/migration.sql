-- PayPal Business e Satispay Business: le chiavi, cifrate, e i pagamenti passati da lì
CREATE TYPE "StatoOnline" AS ENUM ('APERTO', 'IN_ATTESA', 'PAGATO', 'ANNULLATO');

ALTER TABLE "MetodoPagamento"
  ADD COLUMN "business" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "prova" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "CollegamentoBusiness" (
  "metodoId" TEXT NOT NULL,
  "chiaveId" TEXT NOT NULL,
  "segreto" TEXT NOT NULL,
  "verificatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CollegamentoBusiness_pkey" PRIMARY KEY ("metodoId")
);

CREATE TABLE "PagamentoOnline" (
  "id" TEXT NOT NULL,
  "paymentId" TEXT,
  "metodoId" TEXT,
  "userId" TEXT NOT NULL,
  "cassaId" TEXT,
  "prova" BOOLEAN NOT NULL DEFAULT false,
  "importo" DECIMAL(10,2) NOT NULL,
  "esternoId" TEXT,
  "indirizzo" TEXT,
  "riferimento" TEXT,
  "stato" "StatoOnline" NOT NULL DEFAULT 'APERTO',
  "motivo" TEXT,
  "creatoIl" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "chiusoIl" TIMESTAMP(3),
  CONSTRAINT "PagamentoOnline_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PagamentoOnline_esternoId_key" ON "PagamentoOnline"("esternoId");
CREATE INDEX "PagamentoOnline_stato_idx" ON "PagamentoOnline"("stato");
CREATE INDEX "PagamentoOnline_paymentId_idx" ON "PagamentoOnline"("paymentId");

ALTER TABLE "CollegamentoBusiness" ADD CONSTRAINT "CollegamentoBusiness_metodoId_fkey" FOREIGN KEY ("metodoId") REFERENCES "MetodoPagamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PagamentoOnline" ADD CONSTRAINT "PagamentoOnline_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PagamentoOnline" ADD CONSTRAINT "PagamentoOnline_metodoId_fkey" FOREIGN KEY ("metodoId") REFERENCES "MetodoPagamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PagamentoOnline" ADD CONSTRAINT "PagamentoOnline_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
