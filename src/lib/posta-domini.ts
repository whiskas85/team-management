/**
 * I fornitori delle caselle del dominio, coi loro server già pronti: per
 * leggere (IMAP) e per mandare (SMTP). Si usa anche nel browser.
 *
 * Microsoft 365 non c'è: non accetta più utente e password per leggere la
 * posta, vuole un'autorizzazione rilasciata dal suo portale.
 */
export const FORNITORI_CASELLE = [
  {
    id: 'aruba',
    nome: 'Aruba',
    imapHost: 'imaps.aruba.it',
    imapPorta: 993,
    smtpHost: 'smtps.aruba.it',
    smtpPorta: 465,
    smtpSicuro: true,
    nota: 'Ognuno collega la sua casella con l’indirizzo intero e la password della casella.',
  },
  {
    id: 'gmail',
    nome: 'Google Workspace',
    imapHost: 'imap.gmail.com',
    imapPorta: 993,
    smtpHost: 'smtp.gmail.com',
    smtpPorta: 465,
    smtpSicuro: true,
    nota: 'Serve una «password per le app» (account Google → Sicurezza, con la verifica in due passaggi attiva): la password normale non funziona.',
  },
] as const;

export const dominioDi = (email: string) => email.trim().toLowerCase().split('@')[1] ?? '';
