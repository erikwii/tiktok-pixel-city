import { PAINTS } from '../shared/config';

export type Command =
  | { kind: 'build' }
  | { kind: 'paint'; color: string; hex: string }
  | { kind: 'paintUnknown'; color: string }
  | { kind: 'visit'; target: string }
  | { kind: 'chat'; text: string };

/** Collapse repeated letters: "baaanguuun" -> "bangun". */
const squash = (s: string) => s.replace(/(.)\1+/g, '$1');

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** Loose matching: "Bangun!!", "bangun 🏠", "bngun", "BANGUNNN" are all a build command. */
export function parseComment(text: string): Command {
  const t = text.trim().toLowerCase();
  const first = squash((t.split(/\s+/)[0] ?? '').replace(/[^a-z]/g, ''));
  if (first && first[0] === 'b' && first.length >= 4 && first.length <= 7 && editDistance(first, 'bangun') <= 1) return { kind: 'build' };

  const paint = t.match(/^cat\s+([a-z]+)/);
  if (paint) {
    const color = paint[1];
    return PAINTS[color] ? { kind: 'paint', color, hex: PAINTS[color] } : { kind: 'paintUnknown', color };
  }
  const visit = t.match(/^kunjungi\s+@?([a-z0-9._]+)/);
  if (visit) return { kind: 'visit', target: visit[1] };
  return { kind: 'chat', text: text.trim() };
}
