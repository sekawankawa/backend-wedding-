import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Potongan pengetahuan (chunk) yang dipakai RAG untuk menjawab. */
export interface RagSource {
  id: number;
  topik: string;
  teks: string;
  skor: number;
}

export interface RagChatResult {
  answer: string;
  sources: RagSource[];
  /** llm = ditulis LLM dari konteks, extractive = diambil langsung dari chunk, no_context = tidak ada yang relevan */
  mode: 'llm' | 'extractive' | 'no_context';
  top_score: number;
}

/**
 * Klien layanan RAG (pcd_service/, endpoint /rag/*). Memakai ML_SERVICE_URL yang sama dengan OCR bukti.
 * RAG_TIMEOUT_MS = batas tunggu jawaban LLM lokal (default 2 menit). Bila lewat, chatbot menjawab dari chunk hasil retrieval.
 */
@Injectable()
export class RagService {
  private readonly log = new Logger(RagService.name);

  constructor(private readonly config: ConfigService) {}

  private get baseUrl(): string | undefined {
    return this.config.get<string>('ML_SERVICE_URL')?.replace(/\/$/, '');
  }

  isEnabled(): boolean {
    return Boolean(this.baseUrl);
  }

  /** Chunk relevan untuk pertanyaan (langkah 4-5). Gagal/nonaktif -> [] supaya chatbot tetap jalan. */
  async retrieve(question: string, topK = 3): Promise<RagSource[]> {
    if (!this.baseUrl) return [];
    try {
      const res = await fetch(`${this.baseUrl}/rag/retrieve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, top_k: topK }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { passages: (RagSource & { relevan: boolean })[] };
      return data.passages.filter((p) => p.relevan);
    } catch (err) {
      this.log.warn(`Retrieval RAG gagal: ${(err as Error).message}`);
      return [];
    }
  }

  /** RAG penuh (langkah 4-7) di layanan Python. */
  async chat(question: string, planContext?: string | null, topK = 3): Promise<RagChatResult> {
    if (!this.baseUrl) throw new ServiceUnavailableException('ML_SERVICE_URL belum dikonfigurasi');
    const timeout = Number(this.config.get('RAG_TIMEOUT_MS', 120_000));
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/rag/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, top_k: topK, plan_context: planContext ?? null }),
        signal: AbortSignal.timeout(timeout),
      });
    } catch (err) {
      this.log.warn(`Layanan RAG tidak dapat dihubungi: ${(err as Error).message}`);
      throw new BadGatewayException('Layanan chatbot (RAG) sedang tidak dapat dihubungi');
    }
    if (!res.ok) {
      this.log.warn(`Layanan RAG membalas ${res.status}: ${(await res.text()).slice(0, 200)}`);
      throw new BadGatewayException('Layanan chatbot (RAG) belum siap, coba lagi sebentar');
    }
    return (await res.json()) as RagChatResult;
  }
}