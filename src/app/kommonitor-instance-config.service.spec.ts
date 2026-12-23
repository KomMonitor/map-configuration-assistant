import { KomMonitorInstanceConfigService } from './kommonitor-instance-config.service';

describe('KomMonitorInstanceConfigService', () => {
  const service = new KomMonitorInstanceConfigService();

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads and validates the runtime JSON configuration', async () => {
    const config = {
      placeGroups: [],
      indicatorGroups: [],
      mapStyles: [],
      simplePlaces: [],
      visualPreviewPhoto: 'assets/sankt_bonifacius.jpg',
      externalAppUrl: 'http://localhost:8000/',
      initialMapView: { lat: 51.441253910716846, lon: 7.016127157199691, zoom: 12 },
      geocoder: {
        searchUrl: 'https://example.test/search',
        reverseUrl: 'https://example.test/reverse',
        limit: 5,
        debounceMs: 600,
      },
      areaOptions: {
        location: { enabled: true },
        search: { enabled: true },
      },
    };
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue(config),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(service.load()).resolves.toEqual(config);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ cache: 'no-cache' });
  });

  it('reports an HTTP error when the runtime JSON cannot be fetched', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      }),
    );

    await expect(service.load()).rejects.toThrow('HTTP 404');
  });

  it('rejects JSON that does not match the configuration shape', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({ placeGroups: [], indicatorGroups: [], mapStyles: [] }),
      }),
    );

    await expect(service.load()).rejects.toThrow('ungültiges Format');
  });

  it('rejects an initial map view with non-finite coordinates or zoom', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: vi.fn().mockResolvedValue({
          placeGroups: [],
          indicatorGroups: [],
          mapStyles: [],
          simplePlaces: [],
          visualPreviewPhoto: 'assets/sankt_bonifacius.jpg',
          externalAppUrl: 'http://localhost:8000/',
          initialMapView: { lat: Number.NaN, lon: 7.221126, zoom: 12 },
          geocoder: {
            searchUrl: 'https://example.test/search',
            reverseUrl: 'https://example.test/reverse',
            limit: 5,
            debounceMs: 600,
          },
          areaOptions: {
            location: { enabled: true },
            search: { enabled: true },
          },
        }),
      }),
    );

    await expect(service.load()).rejects.toThrow('ungültiges Format');
  });
});