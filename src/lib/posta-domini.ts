/**
 * I fornitori delle caselle del dominio, coi loro server già pronti: per
 * leggere (IMAP) e per mandare (SMTP). Si usa anche nel browser.
 *
 * Senza `imapHost` da lì si può solo mandare: Microsoft non accetta più utente
 * e password per leggere la posta.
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
    nota: 'Per collegare un account bastano l’indirizzo intero e la password della casella.',
  },
  {
    id: 'gmail',
    nome: 'Gmail / Google Workspace',
    imapHost: 'imap.gmail.com',
    imapPorta: 993,
    smtpHost: 'smtp.gmail.com',
    smtpPorta: 465,
    smtpSicuro: true,
    nota: 'Serve una «password per le app» (account Google → Sicurezza, con la verifica in due passaggi attiva): la password normale non funziona.',
  },
  {
    id: 'microsoft',
    nome: 'Outlook / Microsoft 365 (solo mandare)',
    imapHost: '',
    imapPorta: 993,
    smtpHost: 'smtp.office365.com',
    smtpPorta: 587,
    smtpSicuro: false,
    nota: 'Da qui si può solo mandare: Microsoft non accetta più utente e password per leggere. Su molti account anche l’invio va riattivato («SMTP autenticato»).',
  },
  {
    id: 'libero',
    nome: 'Libero',
    imapHost: 'imapmail.libero.it',
    imapPorta: 993,
    smtpHost: 'smtp.libero.it',
    smtpPorta: 465,
    smtpSicuro: true,
    nota: 'Utente: l’indirizzo email intero.',
  },
  {
    id: 'yahoo',
    nome: 'Yahoo',
    imapHost: 'imap.mail.yahoo.com',
    imapPorta: 993,
    smtpHost: 'smtp.mail.yahoo.com',
    smtpPorta: 465,
    smtpSicuro: true,
    nota: 'Serve una «password per le app» generata dalle impostazioni di sicurezza di Yahoo.',
  },
  {
    id: 'icloud',
    nome: 'iCloud',
    imapHost: 'imap.mail.me.com',
    imapPorta: 993,
    smtpHost: 'smtp.mail.me.com',
    smtpPorta: 587,
    smtpSicuro: false,
    nota: 'Serve una «password specifica per le app» dal sito dell’Apple ID.',
  },
] as const;

/**
 * Le email che partono da sole, e chi può scegliere da quale account: chi
 * gestisce quella funzione, fra gli account che usa; l'admin fra tutti.
 */
export const TIPI_AUTOMATICI = [
  {
    tipo: 'predefinita',
    nome: 'Predefinita',
    spiega: 'Vale per tutte quelle qui sotto che non ne hanno una loro.',
    permesso: 'sistema.posta',
  },
  {
    tipo: 'account',
    nome: 'Password e verifiche',
    spiega: 'Recupero della password, link di accesso, verifica dell’email.',
    permesso: 'sistema.posta',
  },
  {
    tipo: 'certificati',
    nome: 'Certificati medici',
    spiega: 'Scadenze e certificati approvati.',
    permesso: 'certificati.gestisci',
  },
  {
    tipo: 'iscrizioni',
    nome: 'Iscrizioni e rinnovi',
    spiega: 'Email dei moduli e inoltro dei documenti.',
    permesso: 'nuovi.iscrizioni',
  },
  {
    tipo: 'safeguarding',
    nome: 'Safeguarding',
    spiega: 'Le comunicazioni del Responsabile.',
    permesso: 'safeguarding.gestisci',
  },
] as const;
export type TipoAutomatico = (typeof TIPI_AUTOMATICI)[number]['tipo'];

export const dominioDi = (email: string) => email.trim().toLowerCase().split('@')[1] ?? '';
