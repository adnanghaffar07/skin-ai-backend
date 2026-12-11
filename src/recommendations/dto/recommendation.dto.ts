import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsObject, IsOptional, IsUUID, Matches } from 'class-validator';

export class CreateRecommendationDto {
  @ApiProperty({ example: '4f8c1d2a-6b7e-4a91-9c0d-11e2f3a4b5c6' })
  @IsUUID()
  submission_id!: string;

  @ApiProperty({ required: false, example: 'US', description: 'Falls back to the profile market.' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  market_code?: string;

  @ApiProperty({
    required: false,
    description:
      'What the phone read from the newest face scan (findings only, never the photo). A continuous scan also sends `frames` ' +
      '(up to 8: front, left, right, up, down, each with its findings and photo_issues), passed to the AI service as scan.frames. ' +
      'Optional photo_key: the object_key from POST /scans/analysis-upload-url; the AI service then reads every skin issue on the photo ' +
      '(blackheads, pores, fine lines, patchy pigmentation and more) through a 10-minute link, and the photo is deleted afterwards. ' +
      'Optional photo_reading ({ scan_results, refer_to_professional, reason }), only without photo_key: what the AI read from this ' +
      "same scan's photo before, sent when the plan is built again (new goals, say). The plan keeps those findings and doctor advice, " +
      'and the issues found count as concerns when products are picked. Invalid parts are dropped.',
    example: {
      source: 'on_device',
      captured_at: '2026-11-21T09:10:00Z',
      findings: [{ feature: 'redness', level: 'moderate', score: 62 }],
      photo_issues: [],
    },
  })
  @IsOptional()
  @IsObject()
  scan?: Record<string, unknown>;

  @ApiProperty({
    required: false,
    example: 'PK',
    description:
      'Where the person lives (ISO 3166 code, optional). Sent to the AI service so it allows for the weather and season; ' +
      'without it the market (US) is sent.',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/, { message: 'country must be a two-letter country code.' })
  country?: string;
}

export class RecommendedProductDto {
  @ApiProperty() product_id!: string;
  @ApiProperty() variant_id!: string;
  @ApiProperty() rank!: number;
  @ApiProperty() name!: string;
  @ApiProperty() brand!: string;
  @ApiProperty({ example: 'cleansers' }) category_code!: string;
  @ApiProperty({ example: 'USD' }) currency_code!: string;
  @ApiProperty({ example: '24.00' }) amount!: string;
  @ApiProperty({ type: [String], example: ['category:cleansers', 'concern:dryness_dehydration'] })
  reason_codes!: string[];
  @ApiProperty({ type: String, nullable: true, example: null }) explanation!: string | null;
  @ApiProperty({ type: Object, nullable: true, description: 'From the AI service: { periods: ["morning"|"evening"], frequency: "daily"|"alternate_days"|"2_3_per_week"|"weekly"|null, cautions: string[] }.' })
  guidance!: { periods: string[]; frequency: string | null; cautions: string[]; wellness_tip?: string | null } | null;
}

export class BudgetSummaryDto {
  @ApiProperty({ type: String, nullable: true, example: '50.00', description: 'Monthly budget ceiling from the questionnaire; null when no budget was set.' })
  ceiling!: string | null;
  @ApiProperty({ type: String, nullable: true, example: 'USD' }) currency_code!: string | null;
  @ApiProperty({ example: '42.10', description: 'Monthly cost of the routine built from `products` (first pick of each category).' })
  routine_total!: string;
  @ApiProperty({ example: '86.40', description: 'Monthly cost of the routine built from `best_products`.' })
  best_total!: string;
  @ApiProperty() within_budget!: boolean;
  @ApiProperty({ description: 'True when the best routine costs more than the budget, so the app labels it "above your budget".' })
  best_exceeds_budget!: boolean;
}

export class RecommendationDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'ai_assisted', description: 'self_reported (Clara rules) or ai_assisted (AI service picks).' }) basis!: string;
  @ApiProperty() rule_version!: string;
  @ApiProperty({ type: [String], example: [] }) limitations!: string[];
  @ApiProperty({ type: String, nullable: true, description: 'One-line summary from the AI service; null for rule-based plans.' })
  summary!: string | null;
  @ApiProperty({ type: Object, nullable: true, description: 'Set when the AI service advises seeing a professional: { refer_to_professional: true, reason }. Show the advice above the products.' })
  safety!: { refer_to_professional: boolean; reason: string | null } | null;

  @ApiProperty({
    description:
      'What the face scan assessed, from the AI service (analysis.scan_results). Show it before the products. level is none (not seen), mild, moderate, high or unknown (could not tell: show "not assessed", never as a finding). Empty when no scan was used.',
    example: [{ code: 'redness_sensitivity', level: 'mild', confidence: 'medium' }],
  })
  scan_results!: { code: string; level: string; confidence: string | null }[];
  @ApiProperty({
    type: [String],
    description:
      "The AI service's own photo problems for this plan's scan (heavy_filter_or_makeup, blurry, low_light, face_too_far...). With any of those four, do not call the photo clear: show the AI's sentence from limitations and ask for a new photo. Empty without a fresh photo.",
    example: [],
  })
  photo_issues!: string[];
  @ApiProperty({
    type: Object,
    nullable: true,
    description:
      'Wellness notes from the AI service (analysis.wellness): an intro, one note per main concern with one everyday habit and up to 3 of the plan\'s products (product_ids), and a reminder. Show the words exactly as sent, near the findings, and always show reminder with the notes. Null when the service sent none.',
    example: {
      intro: 'Winter weather can be tricky...',
      notes: [{ concern_code: 'redness_sensitivity', level: 'mild', source: 'photo', note: 'The photo scan noticed a mild level of redness...', habit: 'Try keeping your indoor humidity steady...', product_ids: [] }],
      reminder: 'Results vary from person to person. This is general skin wellness advice, not medical advice.',
    },
  })
  wellness!: { intro: string | null; notes: { concern_code: string; level: string; source: string; note: string; habit: string | null; product_ids: string[] }[]; reminder: string } | null;
  @ApiProperty({ enum: ['ai', 'not_implemented'], description: "'ai' when products carry the AI service's explanation." })
  explanation_status!: 'ai' | 'not_implemented';
  @ApiProperty({ example: 'Calm and protect' }) morning_title!: string;
  @ApiProperty({ example: 'Repair and smooth' }) evening_title!: string;
  @ApiProperty({ type: [RecommendedProductDto], description: 'Picks within the monthly budget, best first. The routine is built from these.' })
  products!: RecommendedProductDto[];
  @ApiProperty({ type: [RecommendedProductDto], description: 'The best pick of each category regardless of price. May exceed the budget.' })
  best_products!: RecommendedProductDto[];
  @ApiProperty({ type: BudgetSummaryDto }) budget!: BudgetSummaryDto;
  @ApiProperty({ type: Object, nullable: true, example: null }) snapshot!: null;
}
