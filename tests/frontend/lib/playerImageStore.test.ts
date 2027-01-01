// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import imageCompression from 'browser-image-compression';
import { compressPlayerImage } from '@/lib/playerImageStore';

vi.mock('browser-image-compression', () => ({
  default: vi.fn(),
}));

describe('compressPlayerImage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.mocked(imageCompression).mockReset();
  });

  it('center-crops to a 256px square before compressing to WebP', async () => {
    const bitmap = { width: 1000, height: 600, close: vi.fn() };
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    let cropCanvas: HTMLCanvasElement | null = null;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (callback) {
      cropCanvas = this;
      callback(new Blob(['square'], { type: 'image/webp' }));
    });
    const compressedFile = new File(['compressed'], 'player-image.webp', {
      type: 'image/webp',
    });
    vi.mocked(imageCompression).mockResolvedValue(compressedFile);

    const result = await compressPlayerImage(new Blob(['source'], { type: 'image/jpeg' }));

    expect(result).toBe(compressedFile);
    expect(cropCanvas).toMatchObject({ width: 256, height: 256 });
    expect(drawImage).toHaveBeenCalledWith(bitmap, 200, 0, 600, 600, 0, 0, 256, 256);
    expect(imageCompression).toHaveBeenCalledWith(
      expect.any(File),
      expect.objectContaining({
        fileType: 'image/webp',
        initialQuality: 0.82,
        maxSizeMB: 0.1,
        maxWidthOrHeight: 256,
        useWebWorker: false,
      }),
    );
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('outputs a uniform 256px square for smaller source images', async () => {
    const bitmap = { width: 100, height: 200, close: vi.fn() };
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue(bitmap));
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    let cropCanvas: HTMLCanvasElement | null = null;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (callback) {
      cropCanvas = this;
      callback(new Blob(['square'], { type: 'image/webp' }));
    });
    vi.mocked(imageCompression).mockResolvedValue(
      new File(['compressed'], 'player-image.webp', { type: 'image/webp' }),
    );

    await compressPlayerImage(new Blob(['source'], { type: 'image/png' }));

    expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 50, 100, 100, 0, 0, 256, 256);
    expect(cropCanvas).toMatchObject({ width: 256, height: 256 });
  });
});
