import React, { useEffect, useState } from 'react';
import { generateLyrics } from '../services/geminiService';
import { Song } from '../types';

interface Props {
  song: Song;
  className?: string;
}

export const LyricsView: React.FC<Props> = ({ song, className = '' }) => {
  const [lyrics, setLyrics] = useState("Loading lyrics...");

  useEffect(() => {
    setLyrics("Loading neon verses...");
    generateLyrics(song.title, song.artist).then(setLyrics);
  }, [song]);

  return (
    <div className={`w-full h-full overflow-y-auto scrollbar-thin dark:scrollbar-thumb-[#d946ef] scrollbar-thumb-gray-300 scrollbar-track-transparent p-4 ${className}`}>
      <div className="text-center mb-6">
         <h2 className="text-2xl font-black dark:text-white text-gray-900 drop-shadow-sm uppercase tracking-tight">{song.title}</h2>
         <p className="text-[#d946ef] dark:text-[#22d3ee] font-bold text-sm tracking-widest uppercase">{song.artist}</p>
      </div>

      <div className="text-xl md:text-2xl font-bold leading-relaxed dark:text-white/90 text-gray-800 whitespace-pre-wrap text-center transition-colors">
        {lyrics}
      </div>
      
      <div className="h-20"></div> {/* Bottom spacer for scroll */}
    </div>
  );
};