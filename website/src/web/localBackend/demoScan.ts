import type { FaceAnalysis } from '@/clara/analysis/types';
import type { FormAnswer } from '@/clara/api/endpoints';

/**
 * The demo account's face scan (demo mode only). The readings are the web app's own face analysis of the bundled
 * model photo below, run once on 2026-12-16 and kept as they came out; only the date is set when the
 * demo account is first seeded in a browser (two days before), so the weekly check-in is not due straight away.
 */
export const DEMO_SCAN_ID = 'scan-demo-1';
export const DEMO_SCAN_PHOTO = '/images/scan-review.webp';
export const DEMO_SCAN_ANALYSIS: Omit<FaceAnalysis, 'at'> = {
  "source": "device",
  "metrics": [
    {
      "id": "redness",
      "level": "mild",
      "score": 57,
      "note": "Mild, on cheeks"
    },
    {
      "id": "shine",
      "level": "none",
      "score": 0,
      "note": "Matte"
    },
    {
      "id": "darkCircles",
      "level": "none",
      "score": 21,
      "note": "Not noticeable"
    },
    {
      "id": "blemishes",
      "level": "none",
      "score": 0,
      "count": 0,
      "note": "Mostly clear"
    }
  ],
  "issues": [],
  "quality": {
    "detectorScore": 0.8942158525142352,
    "otherFaces": 0,
    "faceWidthRatio": 0.45338955521583557,
    "facePixels": 492,
    "sharpness": 161.1005541751558,
    "yaw": 0.00018305563768565884,
    "rollDegrees": 0.542503373867172,
    "cutOff": false,
    "rotation": 0
  }
};

/** The demo account's questionnaire: test answers a person with this photo could give (option codes of version 1). */
export const DEMO_FORM_ANSWERS: FormAnswer[] = [
  { question_key: 'age_range', option_codes: ['age_25_34'] },
  { question_key: 'skin_type', option_codes: ['combination'] },
  { question_key: 'skin_concerns', option_codes: ['redness_sensitivity', 'uneven_texture'] },
  { question_key: 'sensitivity_level', option_codes: ['sometimes_sensitive'] },
  { question_key: 'primary_goal', option_codes: ['build_daily_routine'] },
  { question_key: 'current_routine', option_codes: ['cleanser_moisturizer'] },
  { question_key: 'reaction_history', option_codes: ['no_known_reactions'] },
  { question_key: 'monthly_budget', option_codes: ['20_50'] },
  { question_key: 'product_interests', option_codes: ['moisturizers', 'serums', 'sunscreens'] },
  { question_key: 'face_scan_opt_in', option_codes: ['start_scan'] },
];

/**
 * The demo account's earlier scans, about a week apart, so Scan history, the comparison and the report have something to
 * show. Each is the web app's own face analysis of a variant of the bundled model photo (mirrored, cropped or relit,
 * saved next to it as demo-scan-N.webp), run on 2026-12-17 and kept as it came out. Demo mode only.
 */
export const DEMO_HISTORY: { id: string; photo: string; daysAgo: number; analysis: Omit<FaceAnalysis, 'at'> }[] = [
  {
    "id": "scan-demo-2",
    "photo": "/images/demo-scan-2.webp",
    "daysAgo": 8,
    "analysis": {
      "source": "device",
      "metrics": [
        {
          "id": "redness",
          "level": "mild",
          "score": 56,
          "note": "Mild, on cheeks"
        },
        {
          "id": "shine",
          "level": "none",
          "score": 0,
          "note": "Matte"
        },
        {
          "id": "darkCircles",
          "level": "none",
          "score": 24,
          "note": "Not noticeable"
        },
        {
          "id": "blemishes",
          "level": "none",
          "score": 0,
          "count": 0,
          "note": "Mostly clear"
        }
      ],
      "issues": [],
      "quality": {
        "detectorScore": 0.8976053302350374,
        "otherFaces": 0,
        "faceWidthRatio": 0.4493674635887146,
        "facePixels": 488,
        "sharpness": 141.35912311542415,
        "yaw": 0.0075297172496410466,
        "rollDegrees": 0.40498673378866673,
        "cutOff": false,
        "rotation": 0
      }
    }
  },
  {
    "id": "scan-demo-3",
    "photo": "/images/demo-scan-3.webp",
    "daysAgo": 15,
    "analysis": {
      "source": "device",
      "metrics": [
        {
          "id": "redness",
          "level": "mild",
          "score": 59,
          "note": "Mild, on cheeks"
        },
        {
          "id": "shine",
          "level": "none",
          "score": 0,
          "note": "Matte"
        },
        {
          "id": "darkCircles",
          "level": "none",
          "score": 23,
          "note": "Not noticeable"
        },
        {
          "id": "blemishes",
          "level": "none",
          "score": 0,
          "count": 0,
          "note": "Mostly clear"
        }
      ],
      "issues": [],
      "quality": {
        "detectorScore": 0.9061251174822939,
        "otherFaces": 0,
        "faceWidthRatio": 0.5038551092147827,
        "facePixels": 547,
        "sharpness": 123.35365331788073,
        "yaw": 0.008432937949155266,
        "rollDegrees": 0.39390123862336657,
        "cutOff": false,
        "rotation": 0
      }
    }
  },
  {
    "id": "scan-demo-4",
    "photo": "/images/demo-scan-4.webp",
    "daysAgo": 22,
    "analysis": {
      "source": "device",
      "metrics": [
        {
          "id": "redness",
          "level": "mild",
          "score": 61,
          "note": "Mild, on cheeks"
        },
        {
          "id": "shine",
          "level": "none",
          "score": 0,
          "note": "Matte"
        },
        {
          "id": "darkCircles",
          "level": "none",
          "score": 23,
          "note": "Not noticeable"
        },
        {
          "id": "blemishes",
          "level": "none",
          "score": 0,
          "count": 0,
          "note": "Mostly clear"
        }
      ],
      "issues": [],
      "quality": {
        "detectorScore": 0.9165773502004354,
        "otherFaces": 0,
        "faceWidthRatio": 0.4679946005344391,
        "facePixels": 508,
        "sharpness": 108.00981248251594,
        "yaw": 0.010766886756180923,
        "rollDegrees": 0.2626809765082671,
        "cutOff": false,
        "rotation": 0
      }
    }
  },
  {
    "id": "scan-demo-5",
    "photo": "/images/demo-scan-5.webp",
    "daysAgo": 29,
    "analysis": {
      "source": "device",
      "metrics": [
        {
          "id": "redness",
          "level": "moderate",
          "score": 64,
          "note": "Moderate, on cheeks"
        },
        {
          "id": "shine",
          "level": "none",
          "score": 0,
          "note": "Matte"
        },
        {
          "id": "darkCircles",
          "level": "none",
          "score": 23,
          "note": "Not noticeable"
        },
        {
          "id": "blemishes",
          "level": "none",
          "score": 0,
          "count": 0,
          "note": "Mostly clear"
        }
      ],
      "issues": [],
      "quality": {
        "detectorScore": 0.8926325786010098,
        "otherFaces": 0,
        "faceWidthRatio": 0.45151594281196594,
        "facePixels": 490,
        "sharpness": 127.20764828531456,
        "yaw": 0.00033111200246633513,
        "rollDegrees": 0.6766999219680261,
        "cutOff": false,
        "rotation": 0
      }
    }
  }
];

/** The bundled photo of each demo scan, by scan id. */
export const DEMO_PHOTOS: Record<string, string> = Object.fromEntries([[DEMO_SCAN_ID, DEMO_SCAN_PHOTO], ...DEMO_HISTORY.map(scan => [scan.id, scan.photo])]);
