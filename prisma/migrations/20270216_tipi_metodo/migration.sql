-- Ogni metodo di pagamento dice con cosa si paga, e ha i campi del suo tipo.
-- Il testo già scritto non si tocca: IBAN e link dentro le istruzioni si
-- riconoscono ancora, e passano nei campi al primo salvataggio.
CREATE TYPE "TipoMetodo" AS ENUM ('CONTANTI', 'BONIFICO', 'PAYPAL', 'SATISPAY', 'ALTRO');

ALTER TABLE "MetodoPagamento"
  ADD COLUMN "tipo" "TipoMetodo" NOT NULL DEFAULT 'ALTRO',
  ADD COLUMN "intestatario" TEXT,
  ADD COLUMN "iban" TEXT,
  ADD COLUMN "link" TEXT;
UPDATE "MetodoPagamento" SET "tipo" = (CASE
  WHEN "nome" ~* 'pay\s*pal' THEN 'PAYPAL'
  WHEN "nome" ~* 'satispay' THEN 'SATISPAY'
  WHEN "nome" ~* 'contant|cash' THEN 'CONTANTI'
  WHEN "nome" ~* 'bonific|iban' THEN 'BONIFICO'
  WHEN "istruzioni" ~* 'paypal\.(me|com)' THEN 'PAYPAL'
  WHEN "istruzioni" ~* 'satispay' THEN 'SATISPAY'
  WHEN "istruzioni" ~ '\mIT[0-9]{2} ?[A-Z]' THEN 'BONIFICO'
  ELSE 'ALTRO' END)::"TipoMetodo";

ALTER TABLE "MetodoPersonale"
  ADD COLUMN "tipo" "TipoMetodo" NOT NULL DEFAULT 'ALTRO',
  ADD COLUMN "intestatario" TEXT,
  ADD COLUMN "iban" TEXT,
  ADD COLUMN "link" TEXT;
UPDATE "MetodoPersonale" SET "tipo" = (CASE
  WHEN "nome" ~* 'pay\s*pal' THEN 'PAYPAL'
  WHEN "nome" ~* 'satispay' THEN 'SATISPAY'
  WHEN "nome" ~* 'contant|cash' THEN 'CONTANTI'
  WHEN "nome" ~* 'bonific|iban' THEN 'BONIFICO'
  WHEN "istruzioni" ~* 'paypal\.(me|com)' THEN 'PAYPAL'
  WHEN "istruzioni" ~* 'satispay' THEN 'SATISPAY'
  WHEN "istruzioni" ~ '\mIT[0-9]{2} ?[A-Z]' THEN 'BONIFICO'
  ELSE 'ALTRO' END)::"TipoMetodo";
