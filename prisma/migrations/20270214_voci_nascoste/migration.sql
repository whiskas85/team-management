-- Le voci che ognuno toglie dal proprio menu.
CREATE TABLE "VoceNascosta" (
    "userId" TEXT NOT NULL,
    "href" TEXT NOT NULL,
    CONSTRAINT "VoceNascosta_pkey" PRIMARY KEY ("userId", "href")
);
ALTER TABLE "VoceNascosta" ADD CONSTRAINT "VoceNascosta_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
