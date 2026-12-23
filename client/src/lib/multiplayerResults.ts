import { DNF_TIME, type MultiplayerResult } from "@shared/multiplayer";

/** Display the server's classification, including its decision on exact ties. */
export function multiplayerResults(result: MultiplayerResult, host: boolean, playerId: string, rival: string) {
  const won = playerId === result.winnerId;
  const row = (mine: boolean) => ({
    mine,
    driver: mine ? "You" : rival,
    mistakes: mine === host ? result.hostMistakes : result.guestMistakes,
    time: mine === host ? result.hostFinishTime : result.guestFinishTime,
  });
  const first = row(won);
  const second = row(!won);
  const dnf = row(true).time === DNF_TIME;
  const winner = won ? "You win" : rival + " wins";
  let summary = winner + " on time.";
  if (first.time === DNF_TIME || second.time === DNF_TIME) {
    summary = first.time === second.time ? "Neither driver finished." : dnf ? "You did not finish." : rival + " did not finish.";
  } else if (first.mistakes !== second.mistakes) {
    summary = winner + " with fewer mistakes.";
  } else if (first.time === second.time) {
    summary = "Level on mistakes and time.";
  }
  return { rows: [first, second], position: dnf ? "DNF" : won ? "P1" : "P2", summary, won };
}
