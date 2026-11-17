-- Gli assistenti (Claude e simili) collegati con OAuth: si registrano da soli
-- e rinnovano il loro accesso senza ripassare dall'accesso.
ALTER TABLE "AppCollegata" ADD COLUMN "assistente" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "AppCollegata_assistente_createdAt_idx" ON "AppCollegata"("assistente", "createdAt");

CREATE TABLE "TokenRinnovo" (
    "id" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "appId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "scadeIl" TIMESTAMP(3) NOT NULL,
    "usatoIl" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TokenRinnovo_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TokenRinnovo_hash_key" ON "TokenRinnovo"("hash");
CREATE INDEX "TokenRinnovo_userId_appId_idx" ON "TokenRinnovo"("userId", "appId");
ALTER TABLE "TokenRinnovo" ADD CONSTRAINT "TokenRinnovo_appId_fkey" FOREIGN KEY ("appId") REFERENCES "AppCollegata"("id") ON DELETE CASCADE ON UPDATE CASCADE;
