// chatbot/chatbot.service.ts
import { BadGatewayException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ChatbotRole } from '../common/enums/index.js';
import { PlansService } from '../plans/plans.service.js';
import type { SendChatbotMessageDto } from './dto/send-chatbot-message.dto.js';
import { ChatbotMessage } from './entities/chatbot-message.entity.js';
import { ChatbotSession } from './entities/chatbot-session.entity.js';
import { RagService, type RagSource } from './rag.service.js';

const BASE_PROMPT =
  'Kamu adalah asisten perencanaan pernikahan di aplikasi Wedding+. Jawab dalam bahasa Indonesia, singkat, dan praktis.';
const HISTORY_LIMIT = 20; // jumlah pesan terakhir yang dikirim sebagai konteks

@Injectable()
export class ChatbotService {
  constructor(
    @InjectRepository(ChatbotSession) private readonly sessions: Repository<ChatbotSession>,
    @InjectRepository(ChatbotMessage) private readonly messages: Repository<ChatbotMessage>,
    private readonly plansService: PlansService,
    private readonly config: ConfigService,
    private readonly rag: RagService,
  ) {}

  async sendMessage(userId: string, dto: SendChatbotMessageDto) {
    let session = dto.sessionId ? await this.findSession(userId, dto.sessionId) : null;
    const planId = dto.planId ?? session?.planId ?? null;
    if (planId) await this.plansService.assertMember(userId, planId);

    const history = session
      ? await this.messages.find({
          where: { sessionId: session.id },
          order: { createdAt: 'DESC' },
          take: HISTORY_LIMIT,
        })
      : [];
    history.reverse();

    // AI dipanggil dulu: kalau gagal, tidak ada pesan setengah tersimpan
    const planContext = await this.buildPlanContext(userId, planId);
    const { reply, sources } = await this.generateReply(
      planContext,
      [
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: ChatbotRole.USER, content: dto.message },
      ],
      dto.message,
    );

    session ??= await this.sessions.save(
      this.sessions.create({ userId, planId, title: dto.message.slice(0, 150) }),
    );
    // dua save terpisah (bukan save([..])) agar created_at keduanya berbeda dan urutan riwayat stabil
    await this.messages.save(
      this.messages.create({ sessionId: session.id, role: ChatbotRole.USER, content: dto.message }),
    );
    await this.messages.save(
      this.messages.create({
        sessionId: session.id,
        role: ChatbotRole.ASSISTANT,
        content: reply,
        // sumber RAG disimpan di payload agar tampil lagi saat riwayat dibuka
        payload: sources.length
          ? { items: sources.map((x) => ({ title: x.topik, subtitle: x.teks })), suggestions: [] }
          : null,
      }),
    );
    return {
      sessionId: session.id,
      reply,
      sources: sources.map((x) => ({ topic: x.topik, text: x.teks, score: x.skor })),
    };
  }

  listSessions(userId: string) {
    return this.sessions.find({ where: { userId }, order: { updatedAt: 'DESC' } });
  }

  async getMessages(userId: string, sessionId: string) {
    await this.findSession(userId, sessionId);
    return this.messages.find({ where: { sessionId }, order: { createdAt: 'ASC' } });
  }

  async removeSession(userId: string, sessionId: string) {
    const session = await this.findSession(userId, sessionId);
    await this.sessions.delete(session.id); // pesan ikut terhapus (ON DELETE CASCADE)
  }

  // ---------------------------------------------------------------- helper

  private async findSession(userId: string, sessionId: string) {
    const session = await this.sessions.findOne({ where: { id: sessionId, userId } });
    if (!session) throw new NotFoundException('Sesi chatbot tidak ditemukan');
    return session;
  }

  /** Ringkasan rencana pengguna (null bila chat tanpa rencana). */
  private async buildPlanContext(userId: string, planId: string | null): Promise<string | null> {
    if (!planId) return null;

    const plan = await this.plansService.findOne(userId, planId);
    const budget = await this.plansService.getBudgetSummary(userId, planId);
    const needs = await this.plansService.listNeeds(userId, planId);

    return [
      'Konteks rencana pengguna:',
      `- Judul: ${plan.title}`,
      `- Tanggal: ${plan.weddingDate ?? 'belum ditentukan'}`,
      `- Jumlah tamu: ${plan.guestCount ?? 'belum ditentukan'}`,
      `- Budget: total ${budget.totalBudget}, terpakai ${budget.committed}, sisa ${budget.remaining}`,
      `- Kebutuhan: ${needs.map((n) => `${n.category.name} (${n.status})`).join(', ')}`,
    ].join('\n');
  }

  private provider(): string {
    const geminiKey = this.config.get<string>('GEMINI_API_KEY');
    const anthropicKey = this.config.get<string>('ANTHROPIC_API_KEY');
    return this.config.get<string>(
      'CHATBOT_PROVIDER',
      geminiKey ? 'gemini' : anthropicKey ? 'anthropic' : this.rag.isEnabled() ? 'rag' : 'anthropic',
    );
  }

  /**
   * CHATBOT_PROVIDER=rag      -> RAG penuh di layanan Python (retrieval + LLM lokal).
   * gemini / anthropic        -> LLM cloud, diperkaya referensi hasil retrieval RAG bila layanan aktif.
   */
  private async generateReply(
    planContext: string | null,
    messages: { role: ChatbotRole; content: string }[],
    question: string,
  ): Promise<{ reply: string; sources: RagSource[] }> {
    if (this.provider() === 'rag') {
      try {
        const r = await this.rag.chat(question, planContext);
        return { reply: r.answer, sources: r.sources };
      } catch (err) {
        // LLM lokal lambat/timeout: tetap jawab dari chunk terbaik hasil retrieval (cepat)
        const sources = await this.rag.retrieve(question);
        if (!sources.length) throw err;
        return { reply: `Berikut informasi yang aku temukan:\n\n${sources[0].teks}`, sources };
      }
    }

    const sources = await this.rag.retrieve(question);
    const parts = [BASE_PROMPT];
    if (planContext) parts.push('', planContext);
    if (sources.length) {
      parts.push(
        '',
        'Referensi panduan pernikahan (utamakan untuk aturan, prosedur, dan angka; jangan mengarang di luar ini):',
        ...sources.map((x, i) => `[${i + 1}] ${x.teks}`),
      );
    }
    return { reply: await this.askAi(parts.join('\n'), messages), sources };
  }

  private async askAi(system: string, messages: { role: ChatbotRole; content: string }[]): Promise<string> {
    const geminiKey = this.config.get<string>('GEMINI_API_KEY');
    const anthropicKey = this.config.get<string>('ANTHROPIC_API_KEY');
    const provider = this.provider();

    if (provider === 'gemini') {
      if (!geminiKey) throw new ServiceUnavailableException('GEMINI_API_KEY belum dikonfigurasi');
      return this.askGemini(system, messages, geminiKey);
    }

    if (provider === 'anthropic') {
      if (!anthropicKey) {
        throw new ServiceUnavailableException('ANTHROPIC_API_KEY belum dikonfigurasi');
      }
      return this.askAnthropic(system, messages, anthropicKey);
    }

    throw new ServiceUnavailableException('CHATBOT_PROVIDER harus bernilai rag, gemini, atau anthropic');
  }

  private async askGemini(
    system: string,
    messages: { role: ChatbotRole; content: string }[],
    apiKey: string,
  ): Promise<string> {
    const model = this.config.get<string>('GEMINI_MODEL', 'gemini-2.5-flash');
    const url = new URL(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    );
    url.searchParams.set('key', apiKey);

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((message) => ({
          role: message.role === ChatbotRole.USER ? 'user' : 'model',
          parts: [{ text: message.content }],
        })),
        generationConfig: { maxOutputTokens: 1000 },
      }),
    });
    if (!res.ok) throw new BadGatewayException('Chatbot Gemini sedang tidak dapat dihubungi');

    const data = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const reply = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('')
      .trim();
    if (!reply) throw new BadGatewayException('Chatbot tidak mengembalikan jawaban');
    return reply;
  }

  private async askAnthropic(
    system: string,
    messages: { role: ChatbotRole; content: string }[],
    apiKey: string,
  ): Promise<string> {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.config.get<string>('ANTHROPIC_MODEL', 'claude-sonnet-5-5'),
        max_tokens: 1000,
        system,
        messages,
      }),
    });
    if (!res.ok) throw new BadGatewayException('Chatbot Anthropic sedang tidak dapat dihubungi');

    const data = (await res.json()) as { content: { type: string; text?: string }[] };
    const reply = data.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('')
      .trim();
    if (!reply) throw new BadGatewayException('Chatbot tidak mengembalikan jawaban');
    return reply;
  }
}