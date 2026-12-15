const YEN_PER_POINT = 250;
const NEAR_THRESHOLD = 20;

export type LoyaltyPreview = {
  points: number;
  nearMiss: number | null;
};

/** 本單可累積點數預覽：每滿 250 元 1 點；距下一點 20 元內提示差額。 */
export function loyaltyPreview(totalNtd: number): LoyaltyPreview {
  const safeTotal = Math.max(0, Math.floor(totalNtd));
  const points = Math.floor(safeTotal / YEN_PER_POINT);
  const remainder = safeTotal % YEN_PER_POINT;
  const toNext = YEN_PER_POINT - remainder;
  const nearMiss = remainder > 0 && toNext <= NEAR_THRESHOLD ? toNext : null;
  return { points, nearMiss };
}

export function loyaltyHint(totalNtd: number): string | null {
  if (totalNtd <= 0) return null;
  const { points, nearMiss } = loyaltyPreview(totalNtd);
  if (points <= 0 && nearMiss === null) return null;
  if (points > 0 && nearMiss !== null) {
    return `本單可累積 ${points} 點・差 ${nearMiss} 元又滿一點`;
  }
  if (points > 0) return `本單可累積 ${points} 點`;
  return `差 ${nearMiss} 元又滿一點`;
}
