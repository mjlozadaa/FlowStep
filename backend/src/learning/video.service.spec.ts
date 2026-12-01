import { ConfigService } from '@nestjs/config';
import type { LearningResourceItem } from '../ai/ai.service';
import { formatClock, parseIsoDuration, VideoService } from './video.service';

const videoResource = {
  id: '2',
  type: 'VÍDEO',
  duration: '',
  title: 'Tutorial en vídeo: Volúmenes',
} as LearningResourceItem;

const apiVideo = (id: string, duration: string) => ({
  id,
  snippet: {
    title: `Video ${id}`,
    channelTitle: 'Canal',
    liveBroadcastContent: 'none',
    thumbnails: { high: { url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` } },
  },
  contentDetails: { duration },
});

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

describe('VideoService', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;

  const createService = (apiKey?: string) =>
    new VideoService({ get: () => apiKey } as unknown as ConfigService);

  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('should parse and format YouTube durations', () => {
    expect(parseIsoDuration('PT1H2M15S')).toBe(3735);
    expect(parseIsoDuration('PT45S')).toBe(45);
    expect(parseIsoDuration('P0D')).toBe(0);
    expect(formatClock(754)).toBe('12:34');
    expect(formatClock(3735)).toBe('1:02:15');
  });

  it('should attach the first relevant video that is not a short', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ items: [{ id: { videoId: 'corto' } }, { id: { videoId: 'largo' } }] }))
      .mockResolvedValueOnce(jsonResponse({ items: [apiVideo('largo', 'PT12M34S'), apiVideo('corto', 'PT40S')] }));
    const onFound = jest.fn();

    const [resource] = await createService('clave').attachVideos([videoResource], 'Docker', onFound);

    expect(resource).toMatchObject({
      id: '2',
      title: 'Video largo',
      duration: '13 min',
      url: 'https://www.youtube.com/watch?v=largo',
      video: { video_id: 'largo', channel: 'Canal', duration_text: '12:34' },
    });
    expect(onFound).toHaveBeenCalledWith(resource);
  });

  it('should leave resources untouched without an API key', async () => {
    const result = await createService().attachVideos([videoResource], 'Docker');

    expect(result).toEqual([videoResource]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should not search again for resources that already have a link or are not videos', async () => {
    const resources = [
      { ...videoResource, url: 'https://www.youtube.com/watch?v=guardado' },
      { ...videoResource, type: 'LECTURA' } as LearningResourceItem,
    ];

    const result = await createService('clave').attachVideos(resources, 'Docker');

    expect(result).toEqual(resources);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('should keep the resource and pause retries when YouTube fails', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: { message: 'quotaExceeded' } }, 403));
    const service = createService('clave');

    await expect(service.attachVideos([videoResource], 'Docker')).resolves.toEqual([videoResource]);
    await service.attachVideos([videoResource], 'Docker');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
