/**
 * Rangs d'une liste déjà triée (meilleur score en premier) : même score = même rang,
 * et le rang suivant saute les places partagées (1, 2, 2, 4), comme dans une compétition.
 * L'ordre des ex æquo dans la liste vient du serveur (fragments, série, premier arrivé).
 */
export function sharedRanks(scores: number[]): number[] {
  const ranks: number[] = [];
  scores.forEach((score, index) => {
    ranks.push(index > 0 && score === scores[index - 1] ? ranks[index - 1] : index + 1);
  });
  return ranks;
}

const MEDALS = ['🥇', '🥈', '🥉'];

/** Médaille pour les 3 premiers rangs, sinon le numéro */
export function rankLabel(rank: number): string {
  return MEDALS[rank - 1] ?? `${rank}`;
}
