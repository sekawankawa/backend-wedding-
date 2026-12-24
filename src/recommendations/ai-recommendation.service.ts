
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VerificationStatus } from '../common/enums/index.js';
import { PlansService } from '../plans/plans.service.js';
import { Package } from '../vendors/entities/package.entity.js';
import { ServiceItem } from '../vendors/entities/service-item.entity.js';
import type { AiRecommendationDto } from './dto/ai-recommendation.dto.js';

type LlmPreferences = {
  keywords: string[];
  preferredConcept: string | null;
  preferredVenue: string | null;
  preferredCategories: string[];
  summary: string;
};

type ScoredResult<T> = T & {
  matchScore: number;
  scoreBreakdown: {
    budget: number;
    guestCapacity: number;
    theme: number;
    location: number;
    rating: number;
  };
};

const EMPTY_PREFERENCES: LlmPreferences = {
  keywords: [],
  preferredConcept: null,
  preferredVenue: null,
  preferredCategories: [],
  summary: 'Preferensi diambil langsung dari data rencana pernikahan.',
};

@Injectable()
export class AiRecommendationService {
  constructor(
    @InjectRepository(Package)
    private readonly packages: Repository<Package>,

    @InjectRepository(ServiceItem)
    private readonly items: Repository<ServiceItem>,

    private readonly plansService: PlansService,
  ) {}

  async recommend(userId: string, dto: AiRecommendationDto) {
    console.log('\n========== AI RECOMMENDATION START ==========');
    console.log('[AI] Plan ID:', dto.planId);

    // 1. Mengambil data rencana pernikahan
    const plan = await this.plansService.assertMember(
      userId,
      dto.planId,
    );

    const budgetSummary = await this.plansService.computeBudget(plan);
    const availableBudget = Math.max(0, Number(budgetSummary.remaining));

    const recommendationBudget =
      Number(plan.totalBudget ?? 0) > 0
        ? availableBudget
        : 0;

    console.log('[AI] Data rencana pernikahan:', {
      concept: plan.concept,
      dreamTheme: plan.dreamTheme,
      dreamNotes: plan.dreamNotes,
      venueType: plan.venueType,
      guestCount: plan.guestCount,
      city: plan.city,
      budget: recommendationBudget,
    });

    // 2. Ekstraksi preferensi menggunakan Gemini
    const {
      preferences,
      llmUsed,
      llmStatus,
    } = await this.extractPreferences({
      concept: plan.concept,
      dreamTheme: plan.dreamTheme,
      dreamNotes: plan.dreamNotes,
      venueType: plan.venueType,
      guestCount: plan.guestCount,
      city: plan.city,
    });

    console.log('[AI] Status LLM:', llmStatus);
    console.log('[AI] LLM digunakan:', llmUsed);
    console.log('[AI] Preferensi hasil LLM:', preferences);

    // 3. Mengambil kandidat paket dan layanan dari database
    console.log('[AI] Mengambil kandidat dari database...');

    const [packages, items] = await Promise.all([
      this.packages
        .createQueryBuilder('p')
        .innerJoinAndSelect('p.vendor', 'v')
        .leftJoinAndSelect('p.packageItems', 'pi')
        .leftJoinAndSelect('pi.serviceItem', 'si')
        .where('p.isActive = true')
        .andWhere('v.verificationStatus = :active', {
          active: VerificationStatus.ACTIVE,
        })
        .andWhere('v.deletedAt IS NULL')
        .getMany(),

      this.items
        .createQueryBuilder('i')
        .innerJoinAndSelect('i.vendor', 'v')
        .innerJoinAndSelect('i.category', 'c')
        .where('i.isActive = true')
        .andWhere('v.verificationStatus = :active', {
          active: VerificationStatus.ACTIVE,
        })
        .andWhere('v.deletedAt IS NULL')
        .getMany(),
    ]);

    console.log('[AI] Jumlah kandidat paket:', packages.length);
    console.log('[AI] Jumlah kandidat layanan:', items.length);

    // 4. Menggabungkan preferensi Gemini dengan data rencana
    const planText = [
      plan.concept,
      plan.dreamTheme,
      plan.dreamNotes,
      plan.venueType,
    ]
      .filter(Boolean)
      .join(' ');

    const terms = [
      ...preferences.keywords,
      ...preferences.preferredCategories,
      preferences.preferredConcept ?? '',
      preferences.preferredVenue ?? '',
      planText,
    ]
      .join(' ')
      .toLocaleLowerCase('id-ID');

    console.log('[AI] Teks preferensi untuk scoring:', terms);

    // 5. Scoring paket
    console.log('[AI] Memulai perhitungan skor paket...');

    const scoredPackages: ScoredResult<Record<string, any>>[] =
      packages
        .filter((pkg) => {
          const guests = Number(plan.guestCount ?? 0);
          const price = Number(pkg.price);

          const guestMatch =
            !guests ||
            (
              (pkg.minGuests == null || Number(pkg.minGuests) <= guests) &&
              (pkg.maxGuests == null || Number(pkg.maxGuests) >= guests)
            );

          const budgetMatch =
            !recommendationBudget ||
            price <= recommendationBudget;

          return guestMatch && budgetMatch;
        })
        .map((pkg) => {
          const scoreBreakdown = this.score({
            price: Number(pkg.price),
            budget: recommendationBudget,
            guestFit:
              !plan.guestCount
                ? 70
                : pkg.minGuests != null && pkg.maxGuests != null
                  ? 100
                  : 80,
            candidateText: [
              pkg.name,
              pkg.description,
              pkg.concept,
              ...(pkg.tags ?? []),
              pkg.vendor.city,
            ]
              .filter(Boolean)
              .join(' '),
            preferenceText: terms,
            city: pkg.vendor.city,
            preferredCity: plan.city,
            rating: Number(pkg.vendor.ratingAvg ?? 0),
          });

          return {
            id: pkg.id,
            name: pkg.name,
            description: pkg.description,
            price: Number(pkg.price),
            minGuests: pkg.minGuests,
            maxGuests: pkg.maxGuests,
            concept: pkg.concept,
            tags: pkg.tags ?? [],
            priceUnit: pkg.priceUnit,
            imageUrl: pkg.imageUrl,

            vendor: {
              id: pkg.vendor.id,
              storeName: pkg.vendor.storeName,
              city: pkg.vendor.city,
              logoUrl: pkg.vendor.logoUrl,
              ratingAvg: Number(pkg.vendor.ratingAvg ?? 0),
              reviewCount: pkg.vendor.reviewCount,
              isWo: pkg.vendor.isWo,
            },

            items: (pkg.packageItems ?? [])
              .filter((pi) => pi.serviceItem)
              .map((pi) => ({
                id: pi.serviceItem.id,
                name: pi.serviceItem.name,
              })),

            exceedsBudget: false,
            matchScore: this.weightedScore(scoreBreakdown),
            scoreBreakdown,
          };
        })
        .sort(
          (a, b) =>
            b.matchScore - a.matchScore || a.price - b.price,
        )
        .slice(0, dto.limit);

    // 6. Scoring layanan
    console.log('[AI] Memulai perhitungan skor layanan...');

    const scoredItems: ScoredResult<Record<string, any>>[] =
      items
        .filter((item) => {
          const price = Number(item.price);

          return (
            !recommendationBudget ||
            price <= recommendationBudget
          );
        })
        .map((item) => {
          const scoreBreakdown = this.score({
            price: Number(item.price),
            budget: recommendationBudget,
            guestFit: 70,
            candidateText: [
              item.name,
              item.description,
              item.category.name,
              item.vendor.city,
            ]
              .filter(Boolean)
              .join(' '),
            preferenceText: terms,
            city: item.vendor.city,
            preferredCity: plan.city,
            rating: Number(item.vendor.ratingAvg ?? 0),
          });

          return {
            id: item.id,
            name: item.name,
            description: item.description,
            price: Number(item.price),
            unit: item.unit,

            category: {
              id: item.category.id,
              name: item.category.name,
            },

            vendor: {
              id: item.vendor.id,
              storeName: item.vendor.storeName,
              city: item.vendor.city,
              logoUrl: item.vendor.logoUrl,
              ratingAvg: Number(item.vendor.ratingAvg ?? 0),
              reviewCount: item.vendor.reviewCount,
              isWo: item.vendor.isWo,
            },

            exceedsBudget: false,
            matchScore: this.weightedScore(scoreBreakdown),
            scoreBreakdown,
          };
        })
        .sort(
          (a, b) =>
            b.matchScore - a.matchScore || a.price - b.price,
        )
        .slice(0, dto.limit);

    console.log('[AI] Hasil scoring paket:', scoredPackages.length);
    console.log('[AI] Hasil scoring layanan:', scoredItems.length);
    console.log('[AI] Mode pemrosesan:', llmUsed ? 'GEMINI' : 'FALLBACK');

    console.log('========== AI RECOMMENDATION END ==========\n');

    // 7. Mengembalikan hasil rekomendasi
    return {
      plan: {
        id: plan.id,
        title: plan.title,
        totalBudget: Number(plan.totalBudget),
        remainingBudget: availableBudget,
        guestCount: plan.guestCount,
        venueType: plan.venueType,
        concept: plan.concept,
        dreamTheme: plan.dreamTheme,
      },

      ai: {
        provider: 'Google Gemini API',
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        used: llmUsed,
        status: llmStatus,
        preferences,
      },

      meta: {
        algorithm: 'gemini-assisted-weighted-content-scoring-v2',
        packageCandidates: packages.length,
        itemCandidates: items.length,
        budgetUsedForScoring: recommendationBudget,
        note:
          'Seluruh paket dan layanan berasal dari database Wedding+. Gemini hanya mengekstrak preferensi, sedangkan sistem scoring menentukan peringkat kandidat.',
      },

      data: {
        packages: scoredPackages,
        items: scoredItems,
      },
    };
  }

  // ==========================================
  // GEMINI PREFERENCE EXTRACTION
  // ==========================================

  private async extractPreferences(
    input: Record<string, unknown>,
  ): Promise<{
    preferences: LlmPreferences;
    llmUsed: boolean;
    llmStatus: string;
  }> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      console.warn('[AI] GEMINI_API_KEY tidak ditemukan');
      console.warn('[AI] Menggunakan preferensi lokal');

      return {
        preferences: EMPTY_PREFERENCES,
        llmUsed: false,
        llmStatus: 'api_key_not_configured_using_local_preferences',
      };
    }

    const model =
      process.env.GEMINI_MODEL || 'gemini-2.5-flash';

    const endpoint =
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    try {
      console.log('[AI] Memulai pemanggilan Google Gemini API...');
      console.log('[AI] Model:', model);

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text: `
Kamu adalah AI yang bertugas mengekstrak preferensi rencana pernikahan.

Tugas:
1. Pahami kebutuhan pernikahan berdasarkan data input.
2. Ekstrak kata kunci yang relevan untuk pencarian paket dan layanan.
3. Identifikasi konsep, tema, venue, dan kategori layanan.
4. Gunakan bahasa Indonesia.
5. Jangan membuat nama vendor, nama paket, harga, atau ketersediaan.
6. Jangan mengarang informasi yang tidak tersedia.
7. Jika informasi tidak tersedia, gunakan null atau array kosong.

Balas hanya dalam format JSON berikut:
{
  "keywords": ["kata kunci"],
  "preferredConcept": "string atau null",
  "preferredVenue": "string atau null",
  "preferredCategories": ["kategori layanan"],
  "summary": "ringkasan preferensi pengguna"
}
                `.trim(),
              },
            ],
          },

          contents: [
            {
              role: 'user',
              parts: [
                {
                  text:
                    'Ekstrak preferensi dari data rencana pernikahan berikut:\n' +
                    JSON.stringify(input),
                },
              ],
            },
          ],

          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),

        signal: AbortSignal.timeout(20000),
      });

      console.log('[AI] Gemini HTTP Status:', response.status);

      if (!response.ok) {
        const errorBody = await response.text();

        throw new Error(
          `Gemini API HTTP ${response.status}: ${errorBody}`,
        );
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          finishReason?: string;
          content?: {
            parts?: Array<{
              text?: string;
            }>;
          };
        }>;
      };

      const candidate = payload.candidates?.[0];

      if (!candidate) {
        throw new Error('Gemini tidak mengembalikan candidate');
      }

      if (
        candidate.finishReason &&
        candidate.finishReason !== 'STOP'
      ) {
        throw new Error(
          `Gemini response tidak dapat digunakan: ${candidate.finishReason}`,
        );
      }

      const content = candidate.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim();

      if (!content) {
        throw new Error('Respons Gemini kosong');
      }

      console.log('[AI] Response Gemini berhasil diterima');
      console.log('[AI] Raw response:', content);

      const parsed = JSON.parse(content) as Partial<LlmPreferences>;

      const preferences: LlmPreferences = {
        keywords: Array.isArray(parsed.keywords)
          ? parsed.keywords.filter(
              (x): x is string => typeof x === 'string',
            )
          : [],

        preferredConcept:
          typeof parsed.preferredConcept === 'string'
            ? parsed.preferredConcept
            : null,

        preferredVenue:
          typeof parsed.preferredVenue === 'string'
            ? parsed.preferredVenue
            : null,

        preferredCategories: Array.isArray(
          parsed.preferredCategories,
        )
          ? parsed.preferredCategories.filter(
              (x): x is string => typeof x === 'string',
            )
          : [],

        summary:
          typeof parsed.summary === 'string'
            ? parsed.summary
            : EMPTY_PREFERENCES.summary,
      };

      console.log('[AI] Parsing response berhasil');
      console.log('[AI] Extracted preferences:', preferences);

      return {
        preferences,
        llmUsed: true,
        llmStatus: 'success',
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'unknown_gemini_error';

      console.error('[AI] GEMINI ERROR:', errorMessage);
      console.warn('[AI] Menggunakan fallback lokal');

      return {
        preferences: EMPTY_PREFERENCES,
        llmUsed: false,
        llmStatus: `fallback: ${errorMessage}`,
      };
    }
  }

  // ==========================================
  // RECOMMENDATION SCORING
  // ==========================================

  private score(input: {
    price: number;
    budget: number;
    guestFit: number;
    candidateText: string;
    preferenceText: string;
    city: string | null;
    preferredCity: string | null;
    rating: number;
  }) {
    // Skor anggaran
    const budget =
      input.budget <= 0
        ? 50
        : input.price <= input.budget
          ? Math.max(
              65,
              100 - (input.price / input.budget) * 35,
            )
          : Math.max(
              0,
              65 -
                ((input.price - input.budget) / input.budget) *
                  65,
            );

    // Skor kecocokan tema dan preferensi
    const candidate = this.tokenize(input.candidateText);
    const preferences = this.tokenize(input.preferenceText);

    const overlap = preferences.length
      ? preferences.filter((word) =>
          candidate.includes(word),
        ).length / preferences.length
      : 0.5;

    const theme = Math.round(overlap * 100);

    // Skor lokasi
    const city = (input.city ?? '').toLocaleLowerCase('id-ID');
    const preferredCity = (
      input.preferredCity ?? ''
    ).toLocaleLowerCase('id-ID');

    const location = !preferredCity
      ? 70
      : city.includes(preferredCity)
        ? 100
        : 40;

    // Rating kosong dianggap netral
    const rating =
      input.rating <= 0
        ? 50
        : Math.max(
            0,
            Math.min(100, (input.rating / 5) * 100),
          );

    return {
      budget: Math.round(budget),
      guestCapacity: Math.round(input.guestFit),
      theme,
      location,
      rating: Math.round(rating),
    };
  }

  // ==========================================
  // WEIGHTED SCORING
  // ==========================================

  private weightedScore(parts: {
    budget: number;
    guestCapacity: number;
    theme: number;
    location: number;
    rating: number;
  }) {
    // Anggaran       : 30%
    // Kapasitas tamu : 20%
    // Tema           : 25%
    // Lokasi         : 15%
    // Rating         : 10%

    return Math.round(
      parts.budget * 0.3 +
        parts.guestCapacity * 0.2 +
        parts.theme * 0.25 +
        parts.location * 0.15 +
        parts.rating * 0.1,
    );
  }

  // ==========================================
  // TEXT TOKENIZATION
  // ==========================================

  private tokenize(value: string) {
    return [
      ...new Set(
        value
          .toLocaleLowerCase('id-ID')
          .match(/[a-z0-9]{3,}/g) ?? [],
      ),
    ];
  }
}
