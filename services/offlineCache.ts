import Dexie, { Table } from 'dexie';
import { Song } from '../types';

export interface CachedSong {
  id: string;
  data: ArrayBuffer;
  songMetadata: Song;
  savedAt: number;
}

export class HarmonixDB extends Dexie {
  cachedSongs!: Table<CachedSong>;

  constructor() {
    super('HarmonixDB');
    this.version(1).stores({
      cachedSongs: 'id, savedAt'
    });
  }
}

export const db = new HarmonixDB();

export const cacheSong = async (song: Song, audioData: ArrayBuffer) => {
  try {
    // Limit cache size to only 2 tracks (Resilience Buffer mode)
    const count = await db.cachedSongs.count();
    if (count >= 2) {
        const oldest = await db.cachedSongs.orderBy('savedAt').first();
        if (oldest) await db.cachedSongs.delete(oldest.id);
    }

    await db.cachedSongs.put({
      id: song.id,
      data: audioData,
      songMetadata: song,
      savedAt: Date.now()
    });
  } catch (e) {
    console.error("Failed to cache song", e);
  }
};

export const getCachedSong = async (id: string): Promise<CachedSong | undefined> => {
  return await db.cachedSongs.get(id);
};

export const clearCache = async () => {
  await db.cachedSongs.clear();
};
