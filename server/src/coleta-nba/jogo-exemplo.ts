// Jogo de exemplo da NBA (protótipo aprovado), servido até a
// primeira coleta real ser salva.

import { z } from "@hatch/space-sdk";
import { nbaMatchView, nbaPlayer } from "../guardas/schemas";

// The approved prototype's example game, transcribed verbatim from
// "NBA Linha 6" (sequences most recent first, in the market order
// pontos/assistências/rebotes/tentativas de 3/tentativas de 2/3
// convertidos/2 convertidos). Served with today's date so the list
// opens on it; labeled "dados de exemplo" until real data lands.
export function nbaExampleMatch(date: string): z.infer<typeof nbaMatchView> {
  const seq = (s: string) => s.split(" ").map(Number);
  const player = (
    name: string,
    position: string,
    points: string,
    assists: string,
    rebounds: string,
    threeAttempts: string,
    twoAttempts: string,
    threeMade: string,
    twoMade: string,
  ): z.infer<typeof nbaPlayer> => ({
    name,
    position,
    stats: {
      points: seq(points),
      assists: seq(assists),
      rebounds: seq(rebounds),
      threeAttempts: seq(threeAttempts),
      twoAttempts: seq(twoAttempts),
      threeMade: seq(threeMade),
      twoMade: seq(twoMade),
    },
  });
  const out = (
    starter: z.infer<typeof nbaPlayer>,
    substitute: z.infer<typeof nbaPlayer>,
  ): z.infer<typeof nbaPlayer> => ({
    ...starter,
    unavailableReason: "lesionado",
    substitute: {
      name: substitute.name,
      position: substitute.position ?? null,
      stats: substitute.stats,
    },
  });
  return {
    id: 0,
    date,
    kickoff: "22h30",
    homeTeam: "Lakers",
    awayTeam: "Celtics",
    note: null,
    sourceUrl: null,
    example: true,
    updatedAt: null,
    home: {
      pointsPerGame: 114.2,
      players: [
        out(
          player("L. James", "Ala", "27 24 31 22 28 25 30 21 26 29", "8 7 9 6 8 10 7 6 9 8", "8 7 9 8 6 8 9 7 8 7", "6 5 7 4 6 5 7 5 6 6", "13 12 14 11 13 12 14 10 12 13", "2 1 3 1 2 2 3 1 2 2", "9 8 10 8 9 8 10 7 9 9"),
          player("J. Vanderbilt", "Ala-pivô", "8 6 10 5 9 7 11 6 8 7", "2 1 3 1 2 2 1 2 3 1", "9 8 11 7 10 8 12 8 9 10", "2 1 3 1 2 2 3 1 2 1", "5 4 6 4 5 4 6 4 5 5", "1 0 1 0 1 1 1 0 1 0", "3 2 4 2 3 2 4 3 3 2"),
        ),
        player("L. Dončić", "Armador", "32 28 35 30 27 34 29 31 26 33", "9 8 11 9 7 10 8 9 8 10", "9 8 10 9 7 11 8 9 8 10", "10 9 11 9 8 11 9 10 8 10", "14 13 15 14 12 15 13 14 12 14", "4 3 5 3 3 4 3 4 2 4", "8 7 9 8 7 9 8 8 7 9"),
        player("A. Reaves", "Ala-armador", "22 19 25 18 21 24 17 23 20 22", "6 5 7 5 6 6 4 7 5 6", "5 4 6 5 4 6 4 5 5 4", "7 6 8 6 7 8 5 7 6 7", "10 9 11 9 10 11 8 10 9 10", "3 2 3 2 3 3 1 3 2 3", "6 5 7 5 6 6 5 6 5 6"),
        player("R. Hachimura", "Ala", "14 12 16 11 15 13 17 12 14 13", "1 2 1 1 2 1 2 1 1 2", "6 5 7 5 6 6 8 5 6 5", "5 4 6 4 5 4 6 4 5 4", "7 6 8 6 7 7 8 6 7 6", "2 1 3 1 2 1 3 1 2 2", "4 4 5 3 4 4 5 4 4 3"),
        player("D. Ayton", "Pivô", "16 14 18 13 17 15 19 14 16 15", "2 1 2 1 2 2 3 1 2 1", "11 10 12 9 12 10 13 10 11 10", "1 0 1 0 1 1 1 0 1 0", "11 10 12 9 11 10 12 9 11 10", "0 0 1 0 0 1 0 0 0 0", "7 6 8 5 7 6 8 6 7 6"),
        player("M. Smart", "Armador", "9 7 11 8 10 6 12 8 9 7", "5 4 6 5 5 3 6 4 5 4", "4 3 5 4 4 3 5 3 4 3", "5 4 6 4 5 3 6 4 5 4", "5 4 6 5 5 4 6 4 5 4", "2 1 2 1 2 1 3 1 2 1", "2 2 3 2 2 1 3 2 2 2"),
        player("D. Knecht", "Ala-armador", "11 8 14 9 12 7 13 10 11 9", "1 1 2 1 1 0 2 1 1 1", "3 2 4 3 3 2 4 3 3 2", "6 5 7 5 6 4 7 5 6 5", "5 4 6 4 5 3 6 4 5 4", "2 2 3 2 2 1 3 2 2 2", "2 1 2 1 2 1 2 2 2 1"),
      ],
    },
    away: {
      pointsPerGame: 112.8,
      players: [
        out(
          player("J. Tatum", "Ala", "29 26 32 27 30 25 31 28 26 30", "6 5 7 6 6 5 7 6 5 6", "8 7 9 8 9 7 9 8 7 8", "9 8 10 8 9 8 10 9 8 9", "13 12 14 12 13 11 14 12 12 13", "3 3 4 3 4 2 4 3 3 3", "8 7 9 7 8 7 9 8 7 8"),
          player("S. Hauser", "Ala", "10 8 12 9 11 7 13 9 10 8", "1 1 2 1 1 1 2 1 1 1", "4 3 5 4 4 3 5 4 4 3", "7 6 8 6 7 5 8 6 7 6", "3 2 4 3 3 2 4 3 3 2", "3 2 4 2 3 2 4 3 3 2", "1 1 1 1 1 0 1 1 1 1"),
        ),
        player("J. Brown", "Ala-armador", "27 24 30 25 28 23 29 26 24 27", "5 4 6 5 5 4 6 5 4 5", "7 6 8 6 7 6 8 7 6 7", "7 6 8 6 7 5 8 7 6 7", "13 12 14 12 13 11 14 12 12 13", "2 2 3 2 3 1 3 2 2 2", "9 8 10 8 9 8 10 8 8 9"),
        player("D. White", "Armador", "17 15 19 14 18 16 20 15 17 16", "5 4 6 4 5 5 6 4 5 4", "5 4 6 4 5 5 6 4 5 5", "8 7 9 7 8 7 9 7 8 7", "7 6 8 6 7 7 8 6 7 6", "3 3 4 2 3 3 4 2 3 3", "4 3 4 3 4 4 4 3 4 3"),
        player("P. Pritchard", "Armador", "15 13 17 12 16 14 18 13 15 14", "4 3 5 3 4 4 5 3 4 3", "3 3 4 3 3 2 4 3 3 3", "8 7 9 6 8 7 9 7 8 7", "6 5 7 5 6 5 7 5 6 5", "3 2 4 2 3 3 4 2 3 3", "3 3 3 2 3 2 3 3 3 2"),
        player("A. Simons", "Armador", "16 14 18 13 17 15 19 14 16 15", "4 3 4 3 4 3 5 3 4 3", "3 2 4 3 3 2 4 3 3 2", "8 7 9 7 8 7 9 7 8 7", "8 7 9 7 8 7 9 7 8 7", "3 2 4 2 3 3 4 2 3 3", "4 4 5 3 4 4 5 4 4 4"),
        player("N. Queta", "Pivô", "9 7 11 8 10 6 12 8 9 7", "1 1 2 1 1 0 2 1 1 1", "9 8 10 8 9 7 11 8 9 8", "0 0 0 0 0 0 0 0 0 0", "6 5 7 5 6 4 7 5 6 5", "0 0 0 0 0 0 0 0 0 0", "4 3 5 3 4 3 5 3 4 3"),
        player("J. Walsh", "Ala", "7 5 9 6 8 5 10 6 7 6", "1 0 1 1 1 0 2 1 1 0", "4 3 5 3 4 3 5 3 4 3", "3 2 4 2 3 2 4 2 3 2", "4 3 5 3 4 3 5 3 4 3", "1 1 2 1 1 0 2 1 1 1", "2 1 2 2 2 1 2 2 2 2"),
      ],
    },
  };
}
