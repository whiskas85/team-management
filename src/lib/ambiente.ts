/**
 * Dove sta girando il gestionale.
 *
 * - **prod**: la squadra vera.
 * - **test**: una copia per provare, dietro la password del proxy.
 * - **demo**: il portale da far provare agli esterni (demoportal…), aperto a
 *   tutti, con una squadra inventata che si azzera ogni notte.
 *
 * Fuori dalla produzione non si fanno operazioni che consumano risorse vere
 * fuori di qui: attivare una polizza prova brucia una polizza reale sul portale
 * federale e non si annulla, quindi in test e in demo si rifiuta e basta. La
 * demo in più non manda niente a nessuno (email, collegamenti con altre
 * squadre) e non lascia toccare a uno sconosciuto quello che è dell'account
 * (password, email, MFA, chiavi): vedi `lib/demo.ts`.
 */
export const AMBIENTE: 'prod' | 'test' | 'demo' =
  process.env.AMBIENTE === 'test' ? 'test' : process.env.AMBIENTE === 'demo' ? 'demo' : 'prod';

export const inTest = AMBIENTE === 'test';
export const inDemo = AMBIENTE === 'demo';
/** Test o demo: niente operazioni vere verso fuori (polizze, portali). */
export const fuoriProduzione = AMBIENTE !== 'prod';
