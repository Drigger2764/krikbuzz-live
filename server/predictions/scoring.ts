import type { PredictionBucket } from '../types.js';

export const BUCKET_ORDER: PredictionBucket[] = ['0-5', '6-10', '11+'];

export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

/**
 * Exact bucket match = 10 points.
 * Adjacent bucket (index distance 1: '0-5' <-> '6-10', '6-10' <-> '11+') = 3 points.
 * Opposite bucket (distance 2: '0-5' <-> '11+') = 0 points.
 */
export function scorePrediction(predicted: PredictionBucket, actualRuns: number): {
  points: 0 | 3 | 10;
  actualBucket: PredictionBucket;
  outcome: 'hit' | 'near' | 'miss';
} {
  const actualBucket = bucketForRuns(actualRuns);
  const distance = Math.abs(BUCKET_ORDER.indexOf(predicted) - BUCKET_ORDER.indexOf(actualBucket));
  if (distance === 0) return { points: 10, actualBucket, outcome: 'hit' };
  if (distance === 1) return { points: 3, actualBucket, outcome: 'near' };
  return { points: 0, actualBucket, outcome: 'miss' };
}
