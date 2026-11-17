import { Badge } from './ui';
import type { Tono } from '@/lib/domain';

/** Il badge di un ruolo: nome e colore come li ha scelti la squadra. */
export function BadgeRuolo({ ruolo }: { ruolo: { nome: string; tono: string } }) {
  return <Badge tono={ruolo.tono as Tono}>{ruolo.nome}</Badge>;
}
