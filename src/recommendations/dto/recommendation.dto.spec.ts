import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateRecommendationDto } from './recommendation.dto.js';

const errorsFor = (country: unknown) =>
  validateSync(plainToInstance(CreateRecommendationDto, { submission_id: '4f8c1d2a-6b7e-4a91-9c0d-11e2f3a4b5c6', country })).map(
    (error) => error.property,
  );

describe('CreateRecommendationDto country', () => {
  it('accepts a two-letter country code (any case) or nothing', () => {
    expect(errorsFor('PK')).toEqual([]);
    expect(errorsFor('ca')).toEqual([]);
    expect(errorsFor(undefined)).toEqual([]);
  });
  it('refuses anything that is not a country code', () => {
    expect(errorsFor('Pakistan')).toEqual(['country']);
    expect(errorsFor('<s>')).toEqual(['country']);
    expect(errorsFor(42)).toEqual(['country']);
  });
});
