import imageCompression from 'browser-image-compression';

const DATABASE_NAME = 'state565-player-images';
const STORE_NAME = 'player-images';
const DATABASE_VERSION = 1;
const PLAYER_IMAGE_MAX_DIMENSION = 256;
const PLAYER_IMAGE_MAX_SIZE_MB = 0.1;

export async function compressPlayerImage(image: Blob): Promise<File> {
  if (!image.type.startsWith('image/')) {
    throw new Error('A player picture must be an image.');
  }

  const bitmap = await createImageBitmap(image);
  try {
    const cropSize = Math.min(bitmap.width, bitmap.height);
    if (cropSize <= 0) {
      throw new Error('The player picture has invalid dimensions.');
    }

    const outputSize = PLAYER_IMAGE_MAX_DIMENSION;
    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Unable to prepare the player picture for storage.');
    }

    context.drawImage(
      bitmap,
      (bitmap.width - cropSize) / 2,
      (bitmap.height - cropSize) / 2,
      cropSize,
      cropSize,
      0,
      0,
      outputSize,
      outputSize,
    );

    const squareImage = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Unable to encode the player picture.'));
        }
      }, 'image/webp');
    });
    const squareFile = new File([squareImage], 'player-image.webp', {
      type: squareImage.type,
    });

    return await imageCompression(squareFile, {
      maxSizeMB: PLAYER_IMAGE_MAX_SIZE_MB,
      maxWidthOrHeight: PLAYER_IMAGE_MAX_DIMENSION,
      fileType: 'image/webp',
      initialQuality: 0.82,
      useWebWorker: false,
    });
  } finally {
    bitmap.close();
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function savePlayerImage(playerId: string, image: Blob): Promise<void> {
  const compressedImage = await compressPlayerImage(image);
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(compressedImage, playerId);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export async function readPlayerImage(playerId: string): Promise<Blob | null> {
  const database = await openDatabase();
  const image = await new Promise<Blob | null>((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly')
      .objectStore(STORE_NAME)
      .get(playerId);
    request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return image;
}

export async function deletePlayerImages(playerIds: readonly string[]): Promise<void> {
  if (playerIds.length === 0) return;

  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      for (const playerId of playerIds) store.delete(playerId);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export async function deletePlayerImage(playerId: string): Promise<void> {
  await deletePlayerImages([playerId]);
}
