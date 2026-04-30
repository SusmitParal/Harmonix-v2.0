import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Play, Pause, Heart, SkipForward, SkipBack, Repeat, Repeat1 } from 'lucide-react';
import { Song, RepeatMode } from '../types';
import { audioEngine } from '../services/audioEngine';

interface Props {
  currentSong: Song | null;
  isPlaying: boolean;
  onPlayPause: (e: React.MouseEvent) => void;
  onNext: (e: React.MouseEvent) => void;
  onPrevious: (e: React.MouseEvent) => void;
  isLiked: boolean;
  onToggleLike: (e: React.MouseEvent) => void;
  onExpand: () => void;
  repeatMode: RepeatMode;
  onToggleRepeat: (e: React.MouseEvent) => void;
}

export const PlayerBar: React.FC<Props> = ({ 
  currentSong, isPlaying, onPlayPause, onNext, onPrevious, isLiked, onToggleLike, onExpand,
  repeatMode, onToggleRepeat
}) => {
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const updateTime = () => {
      setProgress(audioEngine.currentTime);
      setDuration(audioEngine.duration || currentSong?.duration || 100);
    };
    audioEngine.onTimeUpdate(updateTime);
  }, [currentSong]);

  if (!currentSong) return null;

  const progressPercent = duration > 0 ? (progress / duration) * 100 : 0;

  return (
    <div 
      onClick={onExpand}
      className="h-[72px] dark:bg-[#1e0b24]/90 bg-[#E0F7F9]/95 backdrop-blur-xl border-t dark:border-[#d946ef]/30 border-[#B2EBF2] px-2 flex items-center justify-between z-40 relative select-none cursor-pointer group dark:hover:bg-[#2a0f35] hover:bg-white/50 transition-colors"
    >
      {/* Tiny Progress Bar at Top - Neon Gradient */}
      <div className="absolute top-0 left-0 h-[3px] dark:bg-gray-800 bg-gray-200/50 w-full">
         <div 
           className="h-full bg-gradient-to-r from-[#22d3ee] to-[#d946ef] transition-all duration-300 ease-linear shadow-[0_0_10px_#d946ef]"
           style={{ width: `${progressPercent}%` }}
         />
      </div>

      <div className="flex items-center gap-3 flex-1 min-w-0 px-2">
        <div className="relative">
            <img 
                src={currentSong.coverUrl} 
                alt="cover" 
                className="h-10 w-10 sm:h-12 sm:w-12 rounded shadow-lg object-cover border border-black/5" 
            />
            {isPlaying && (
                <div className="absolute inset-0 border-2 border-[#d946ef] rounded animate-pulse"></div>
            )}
        </div>
        <div className="flex-1 overflow-hidden">
            <div className="dark:text-white text-[#004D40] font-bold text-sm truncate drop-shadow-sm">
            {currentSong.title}
            </div>
            <div className="text-[#d946ef] dark:text-[#22d3ee] text-[10px] sm:text-xs truncate font-medium">
            {currentSong.artist}
            </div>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-5 px-3">
         <motion.button 
            whileHover={{ scale: 1.2, x: -2 }}
            whileTap={{ scale: 0.8 }}
            onClick={(e) => { e.stopPropagation(); onPrevious(e); }}
            className="dark:text-white/80 text-[#004D40]/80 p-1.5 transition-colors hover:text-[#d946ef]"
         >
            <SkipBack size={22} fill="currentColor" />
         </motion.button>

         <motion.button 
            whileHover={{ scale: 1.1, rotate: isPlaying ? 5 : -5 }}
            whileTap={{ scale: 0.9 }}
            onClick={(e) => { e.stopPropagation(); onPlayPause(e); }}
            className="w-11 h-11 flex items-center justify-center rounded-2xl bg-gradient-to-br from-[#d946ef] to-[#8b5cf6] text-white shadow-[0_4px_15px_rgba(217,70,239,0.4)] border border-white/20"
         >
            {isPlaying ? <Pause size={22} fill="white" /> : <Play size={22} fill="white" className="ml-1" />}
         </motion.button>

         <motion.button 
            whileHover={{ scale: 1.2, x: 2 }}
            whileTap={{ scale: 0.8 }}
            onClick={(e) => { e.stopPropagation(); onNext(e); }}
            className="dark:text-white/80 text-[#004D40]/80 p-1.5 transition-colors hover:text-[#d946ef]"
         >
            <SkipForward size={22} fill="currentColor" />
         </motion.button>
      </div>

    </div>
  );
};