import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { LearningResourceItem, LearningVideo } from '../ai/ai.service';

const API_URL = 'https://www.googleapis.com/youtube/v3';
const TIMEOUT_MS = 5000;
/** Por debajo de esto suelen ser Shorts o adelantos, no un tutorial. */
const MIN_SECONDS = 120;
/** Una búsqueda sin resultado (o con error) no se repite durante este tiempo: la cuota diaria es limitada. */
const RETRY_AFTER_MS = 60 * 60 * 1000;

export interface RecommendedVideo extends LearningVideo {
  duration_seconds: number;
}

/** Convierte la duración ISO 8601 de YouTube (PT1H2M15S) a segundos. */
export function parseIsoDuration(value: string): number {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value ?? '');
  if (!match) return 0;
  const [, days = 0, hours = 0, minutes = 0, seconds = 0] = match;
  return Number(days) * 86400 + Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/** 754 -> "12:34"; 3735 -> "1:02:15". */
export function formatClock(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`;
}

/**
 * HU-05, HU-38: asigna a cada recurso de video un video real de YouTube, con su
 * título y duración. Sin YOUTUBE_API_KEY (o si la API falla) el recurso queda
 * sin video y la app ofrece la búsqueda en YouTube.
 */
@Injectable()
export class VideoService {
  private readonly logger = new Logger(VideoService.name);
  private readonly failedQueries = new Map<string, number>();

  constructor(private readonly configService: ConfigService) {}

  /**
   * Completa los recursos de video que todavía no tienen enlace.
   * `onFound` permite guardar el resultado para no volver a buscarlo.
   */
  async attachVideos(
    resources: LearningResourceItem[],
    topic: string,
    onFound?: (resource: LearningResourceItem) => Promise<unknown>,
  ): Promise<LearningResourceItem[]> {
    return Promise.all(
      resources.map(async (resource) => {
        if (!/^v[ií]deo$/i.test(resource.type ?? '') || resource.url) return resource;

        const subject = resource.title.replace(/^tutorial[^:]*:\s*/i, '');
        const found = await this.findVideo(`${subject} ${topic} tutorial`);
        if (!found) return resource;

        const { duration_seconds, ...video } = found;
        const updated: LearningResourceItem = {
          ...resource,
          title: video.title,
          url: video.url,
          duration: `${Math.max(1, Math.round(duration_seconds / 60))} min`,
          video,
        };
        await onFound?.(updated);
        return updated;
      }),
    );
  }

  async findVideo(query: string): Promise<RecommendedVideo | null> {
    const apiKey = this.configService.get<string>('YOUTUBE_API_KEY');
    if (!apiKey) return null;
    if (Date.now() - (this.failedQueries.get(query) ?? 0) < RETRY_AFTER_MS) return null;

    try {
      const search = await this.get(apiKey, 'search', {
        part: 'snippet',
        type: 'video',
        q: query.slice(0, 200),
        maxResults: '8',
        relevanceLanguage: 'es',
        safeSearch: 'strict',
      });
      const ids: string[] = (search.items ?? []).map((item: any) => item.id?.videoId).filter(Boolean);
      const video = ids.length ? await this.pickVideo(apiKey, ids) : null;
      if (!video) this.failedQueries.set(query, Date.now());
      return video;
    } catch (error: any) {
      this.failedQueries.set(query, Date.now());
      this.logger.warn(`Buscar video en YouTube: ${error?.message ?? error}`);
      return null;
    }
  }

  /** Primer video (por relevancia) disponible y con duración de tutorial. */
  private async pickVideo(apiKey: string, ids: string[]): Promise<RecommendedVideo | null> {
    const details = await this.get(apiKey, 'videos', {
      part: 'snippet,contentDetails',
      id: ids.join(','),
    });
    const byId = new Map<string, any>((details.items ?? []).map((item: any) => [item.id, item]));

    for (const id of ids) {
      const item = byId.get(id);
      if (!item || (item.snippet?.liveBroadcastContent ?? 'none') !== 'none') continue;
      const seconds = parseIsoDuration(item.contentDetails?.duration);
      const title = String(item.snippet?.title ?? '').trim();
      if (seconds < MIN_SECONDS || !title) continue;
      const thumbnails = item.snippet.thumbnails ?? {};
      return {
        video_id: id,
        title: title.slice(0, 200),
        channel: item.snippet.channelTitle ?? '',
        url: `https://www.youtube.com/watch?v=${id}`,
        thumbnail_url: (thumbnails.high ?? thumbnails.medium ?? thumbnails.default)?.url ?? '',
        duration_text: formatClock(seconds),
        duration_seconds: seconds,
      };
    }
    return null;
  }

  private async get(apiKey: string, resource: string, params: Record<string, string>): Promise<any> {
    // La clave viaja en una cabecera para que no quede escrita en URLs ni registros.
    const response = await fetch(`${API_URL}/${resource}?${new URLSearchParams(params)}`, {
      headers: { 'X-goog-api-key': apiKey },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      const body: any = await response.json().catch(() => null);
      throw new Error(`YouTube respondió ${response.status}: ${body?.error?.message ?? response.statusText}`);
    }
    return response.json();
  }
}
