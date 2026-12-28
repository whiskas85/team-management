/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // parla coi server di posta: si usa com'è, senza impacchettarla
  serverExternalPackages: ['imapflow'],
  // le immagini le serve già il gestionale: il ritaglio di Next (/_next/image)
  // non lo usa nessuno, ma resterebbe aperto a chiunque. Spento.
  images: { unoptimized: true },
  experimental: {
    // Sopra il tetto dei file (20 MB), e non per caso: quando è Next a
    // fermare la richiesta non torna un errore leggibile, torna un 413 che il
    // browser non sa interpretare e la pagina finisce su «Qualcosa si è
    // rotto». A dire «è troppo grande» dev'essere sempre il gestionale, quindi
    // questo muro sta più in là di quello che controlliamo noi.
    serverActions: { bodySizeLimit: '25mb' },
  },
  // La pagina del consenso delle app collegate non si può mettere dentro la
  // pagina di un altro: un sito furbo la coprirebbe e farebbe premere «Va
  // bene» a chi crede di cliccare altro.
  async headers() {
    return [
      {
        source: '/oauth/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
};
export default nextConfig;
