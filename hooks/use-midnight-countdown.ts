import { useEffect, useState } from 'react';
import { msUntilMidnight } from '../services/countdown';
import { useGameStore } from '../store/gameStore';

/**
 * Temps avant la prochaine case (minuit dans le fuseau du joueur), mis à jour toutes les 30 s
 * (chaque seconde dans la dernière minute). À minuit, la nouvelle case est chargée depuis le serveur.
 */
export function useMidnightCountdown(enabled: boolean): number {
  const timezone = useGameStore((state) => state.timezone);
  const refresh = useGameStore((state) => state.refresh);
  const [remaining, setRemaining] = useState(() => msUntilMidnight(timezone ?? 'Europe/Paris'));
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const ms = msUntilMidnight(timezone ?? 'Europe/Paris');
      setRemaining(ms);
      if (ms < 1500) setTimeout(() => refresh(), 2000);
      timer = setTimeout(tick, ms > 60000 ? 30000 : 1000);
    };
    tick();
    return () => clearTimeout(timer);
  }, [timezone, enabled, refresh]);
  return remaining;
}
