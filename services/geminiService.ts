import { GoogleGenAI, Type } from "@google/genai";
import { Song, Playlist, ArtistInfo } from "../types";
import { DEMO_TRACK_URL } from "../constants";

const apiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

export const generateLyrics = async (song: string, artist: string): Promise<string> => {
  if (!apiKey) return "Lyrics unavailable (API Key missing).";
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-1.5-flash',
      contents: `Generate synchronized style lyrics for the song "${song}" by "${artist}". Format nicely with stanzas.`,
    });
    return response.text || "Lyrics not found.";
  } catch (e) {
    return "Could not load lyrics.";
  }
};

export const optimizeQueueFlow = async (currentSong: Song, queue: Song[]): Promise<Song[]> => {
    if (!apiKey || queue.length < 3) return queue.sort(() => Math.random() - 0.5);

    try {
        const songList = queue.map(s => `${s.title} - ${s.artist}`).join('\n');
        const response = await ai.models.generateContent({
            model: 'gemini-1.5-flash',
            contents: `The current song is "${currentSong.title}" by "${currentSong.artist}". 
            
            Reorder these upcoming songs to create a natural musical flow:
            ${songList}
            
            Return the song titles in the optimized order as a JSON array of strings.`,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                }
            }
        });

        const orderedTitles = JSON.parse(response.text || "[]");
        
        const newQueue: Song[] = [];
        orderedTitles.forEach((title: string) => {
            const found = queue.find(s => title.includes(s.title) || s.title.includes(title));
            if (found && !newQueue.includes(found)) {
                newQueue.push(found);
            }
        });
        
        queue.forEach(s => {
            if (!newQueue.includes(s)) newQueue.push(s);
        });

        return newQueue;
    } catch (e) {
        return queue.sort(() => Math.random() - 0.5);
    }
};

export const getArtistBio = async (artistName: string): Promise<ArtistInfo> => {
  if (!apiKey) {
      return { 
          name: artistName, 
          bio: "Bio unavailable in demo mode.", 
          imageUrl: `https://picsum.photos/400/400?random=${Math.random()}`,
          topTracks: generateMockSongs().slice(0, 3)
      };
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-1.5-flash',
      contents: `Provide a short biography (under 100 words) for music artist "${artistName}" and a list of their 3 top hits. Return JSON.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            bio: { type: Type.STRING },
            topHits: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        title: { type: Type.STRING },
                        album: { type: Type.STRING }
                    }
                }
            }
          }
        }
      }
    });

    const data = JSON.parse(response.text || "{}");
    const topTracks: Song[] = (data.topHits || []).map((hit: any, i: number) => ({
        id: `artist_top_${i}_${Date.now()}`,
        title: hit.title,
        artist: artistName,
        album: hit.album || 'Greatest Hits',
        coverUrl: `https://picsum.photos/300/300?random=${Math.random()}`,
        duration: 200,
        audioUrl: DEMO_TRACK_URL
    }));

    return {
        name: artistName,
        bio: data.bio || "No bio available.",
        imageUrl: `https://picsum.photos/500/500?random=${Math.random()}`,
        topTracks
    };
  } catch (e) {
      return { 
          name: artistName, 
          bio: "Could not fetch bio.", 
          imageUrl: `https://picsum.photos/400/400?random=${Math.random()}`,
          topTracks: []
      };
  }
}

export const generateRecommendations = async (context: string): Promise<Song[]> => {
  if (!apiKey) return generateMockSongs();

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Generate a list of 6 songs for the category/mood: "${context}". Focus on Hindi and English songs (Old and New). Return JSON.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              artist: { type: Type.STRING },
              album: { type: Type.STRING },
            },
            propertyOrdering: ["title", "artist", "album"]
          }
        }
      }
    });

    const data = JSON.parse(response.text || "[]");
    
    return data.map((item: any, idx: number) => ({
      id: `gen_${idx}_${Date.now()}_${Math.random()}`,
      title: item.title,
      artist: item.artist,
      album: item.album,
      coverUrl: `https://picsum.photos/300/300?random=${Math.random()}`,
      duration: 180 + Math.floor(Math.random() * 60),
      audioUrl: DEMO_TRACK_URL 
    }));

  } catch (e) {
    console.error("Gemini Recs Error:", e);
    return generateMockSongs();
  }
};

export const getSearchOptimization = async (query: string): Promise<{
    correctedQuery: string;
    isLyrics: boolean;
    songHint?: { title: string; artist: string };
    expandedTerms: string[];
}> => {
    if (!apiKey || query.length < 3) {
        return { correctedQuery: query, isLyrics: false, expandedTerms: [] };
    }

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-1.5-flash',
            contents: `Analyze this music search query for optimization: "${query}"
            
            1. If it has typos, provide a corrected version.
            2. If it looks like lyrics, identify the likely song (title and artist).
            3. Provide 2-3 alternative search terms.
            
            Return ONLY a JSON object:
            {
                "correctedQuery": "...",
                "isLyrics": true/false,
                "songHint": { "title": "...", "artist": "..." },
                "expandedTerms": ["...", "..."]
            }`,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        correctedQuery: { type: Type.STRING },
                        isLyrics: { type: Type.BOOLEAN },
                        songHint: {
                            type: Type.OBJECT,
                            properties: {
                                title: { type: Type.STRING },
                                artist: { type: Type.STRING }
                            }
                        },
                        expandedTerms: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING }
                        }
                    }
                }
            }
        });

        return JSON.parse(response.text || "{}");
    } catch (e) {
        return { correctedQuery: query, isLyrics: false, expandedTerms: [] };
    }
};

export const searchMusic = async (query: string): Promise<Song[]> => {
   // Re-using musicAPI instead for real search
   return generateMockSongs();
}

export const getSmartEqSettings = async (song: string, artist: string): Promise<number[]> => {
  if (!apiKey) return [0, 0, 0, 0, 0, 0];

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-1.5-flash',
      contents: `Determine the optimal 6-band equalizer gains (in dB) for the song "${song}" by "${artist}". 
      The bands are: 60Hz (Sub), 200Hz (Bass), 500Hz (Low-mid), 1kHz (Mid), 4kHz (High-mid), 10kHz (High).
      The gains should be between -12 and 12. 
      Analyze the likely mood: romantic, party, sad, love, or energetic.
      Return exactly 6 gain values as a JSON array of numbers.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.NUMBER }
        }
      }
    });

    const gains = JSON.parse(response.text || "[]");
    if (Array.isArray(gains) && gains.length === 6) {
        return gains;
    }
    return [0, 0, 0, 0, 0, 0];
  } catch (e) {
    return [0, 0, 0, 0, 0, 0];
  }
};

const generateMockSongs = (): Song[] => {
  return Array.from({ length: 5 }).map((_, i) => ({
    id: `mock_${i}`,
    title: `Song Title ${i + 1}`,
    artist: `Artist ${i + 1}`,
    album: `Album ${i + 1}`,
    coverUrl: `https://picsum.photos/300/300?random=${i}`,
    duration: 200,
    audioUrl: DEMO_TRACK_URL
  }));
};
