// Compte à rebours jusqu'à la prochaine case : minuit dans le fuseau du joueur (celui de son profil).

/** Millisecondes avant le prochain minuit dans `timeZone` */
export function msUntilMidnight(timeZone: string, now: number = Date.now()): number {
  let hours = 0;
  let minutes = 0;
  let seconds = 0;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(
      new Date(now)
    );
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    hours = get('hour');
    minutes = get('minute');
    seconds = get('second');
  } catch {
    const d = new Date(now);
    hours = d.getHours();
    minutes = d.getMinutes();
    seconds = d.getSeconds();
  }
  const elapsed = ((hours * 60 + minutes) * 60 + seconds) * 1000 + (now % 1000);
  return Math.max(0, 24 * 3600 * 1000 - elapsed);
}

/**
 * Temps restant, sans stress inutile : en heures seulement (« 5 h ») tant qu'il reste au moins une heure,
 * puis en minutes (« 42 min »).
 */
export function formatRemaining(ms: number): string {
  if (ms >= 3600 * 1000) return `${Math.floor(ms / (3600 * 1000))} h`;
  return `${Math.max(1, Math.ceil(ms / 60000))} min`;
}
