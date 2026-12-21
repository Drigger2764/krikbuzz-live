import { describe, expect, it } from 'vitest';
import { bucketForRuns, scorePrediction } from '../server/predictions/scoring.js';

describe('prediction scoring (10 exact, 3 adjacent, 0 miss)', () => {
  it('maps run totals into the right buckets', () => {
    expect(bucketForRuns(0)).toBe('0-5');
    expect(bucketForRuns(5)).toBe('0-5');
    expect(bucketForRuns(6)).toBe('6-10');
    expect(bucketForRuns(10)).toBe('6-10');
    expect(bucketForRuns(11)).toBe('11+');
    expect(bucketForRuns(24)).toBe('11+');
  });

  it('awards 10 for exact match, 3 for adjacent, 0 for opposite', () => {
    expect(scorePrediction('0-5', 3)).toEqual({ points: 10, actualBucket: '0-5', outcome: 'hit' });
    expect(scorePrediction('6-10', 8)).toEqual({ points: 10, actualBucket: '6-10', outcome: 'hit' });
    expect(scorePrediction('11+', 15)).toEqual({ points: 10, actualBucket: '11+', outcome: 'hit' });

    expect(scorePrediction('0-5', 7)).toEqual({ points: 3, actualBucket: '6-10', outcome: 'near' });
    expect(scorePrediction('6-10', 2)).toEqual({ points: 3, actualBucket: '0-5', outcome: 'near' });
    expect(scorePrediction('6-10', 14)).toEqual({ points: 3, actualBucket: '11+', outcome: 'near' });
    expect(scorePrediction('11+', 9)).toEqual({ points: 3, actualBucket: '6-10', outcome: 'near' });

    expect(scorePrediction('0-5', 12)).toEqual({ points: 0, actualBucket: '11+', outcome: 'miss' });
    expect(scorePrediction('11+', 4)).toEqual({ points: 0, actualBucket: '0-5', outcome: 'miss' });
  });
});
