import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ChevronDown, Heart, Shuffle, SkipBack, Play, Pause, SkipForward, Repeat, 
  Layers, Download, Mic2, ListMusic, MoreHorizontal, Clock, MonitorSpeaker, Sparkles, Loader2, RefreshCw, Repeat1
} from 'lucide-react';
import { Song, SpatialMode, ArtistInfo, ShuffleMode, RepeatMode } from '../types';
import { audioEngine } from '../services/audioEngine';
import { getArtistBio } from '../services/geminiService';
import { EqualizerModal } from './EqualizerModal';
import { LyricsView } from './LyricsView';

interface Props {
  currentSong: Song;
  isPlaying: boolean;
  onPlayPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
  isLiked: boolean;
  onToggleLike: () => void;
  onToggleLyrics: () => void; // Kept for prop interface compatibility, but handled internally now
  onToggleQueue: () => void;
  
  shuffleMode: ShuffleMode;
  repeatMode: RepeatMode;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  spatialMode: SpatialMode;
  onToggleSpatial: () => void;
}

export const FullScreenPlayer: React.FC<Props> = ({
  currentSong, isPlaying, onPlayPause, onNext, onPrev, onClose,
  isLiked, onToggleLike, onToggleQueue,
  shuffleMode, repeatMode, onToggleShuffle, onToggleRepeat,
  spatialMode, onToggleSpatial
}) => {
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [artistBio, setArtistBio] = useState<ArtistInfo | null>(null);
  const [showEq, setShowEq] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  
  // Sleep Timer Local State for Display
  const [timerMinutes, setTimerMinutes] = useState<number | null>(null);

  useEffect(() => {
    const updateTime = () => {
      setProgress(audioEngine.currentTime);
      setDuration(audioEngine.duration || currentSong.duration || 0);
    };
    const cleanup = audioEngine.onTimeUpdate(updateTime);
    
    // Load Artist Bio if not showing lyrics (Non-blocking)
    if (!showLyrics) {
        setArtistBio(null);
        getArtistBio(currentSong.artist).then(setArtistBio);
    }

    return cleanup;
  }, [currentSong, showLyrics]);

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    audioEngine.seek(time);
    setProgress(time);
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!currentSong.audioUrl) return;

    setIsDownloading(true);
    try {
      const response = await fetch(currentSong.audioUrl);
      if (!response.ok) throw new Error("Network response was not ok");
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentSong.title} - ${currentSong.artist}.mp3`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error("Secure download failed, trying fallback", err);
      // Fallback: Open in new tab
      window.open(currentSong.audioUrl, '_blank');
    } finally {
      setIsDownloading(false);
    }
  };

  const cycleTimer = () => {
      if (timerMinutes === null) {
          setTimerMinutes(15);
      } else if (timerMinutes === 15) {
          setTimerMinutes(30);
      } else if (timerMinutes === 30) {
          setTimerMinutes(60);
      } else {
          setTimerMinutes(null);
      }
  };

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="fixed inset-0 z-[80] group/player bg-white dark:bg-[#0f0518] flex flex-col animate-in slide-in-from-bottom duration-300 overflow-hidden">
      <EqualizerModal isOpen={showEq} onClose={() => setShowEq(false)} />

      {/* Ambient Background */}
      <div 
        className="absolute inset-0 opacity-30 dark:opacity-30 pointer-events-none transition-colors duration-1000"
        style={{ 
            background: `radial-gradient(circle at 50% 30%, ${isPlaying ? '#d946ef' : '#4c1d95'}, transparent 80%)` 
        }}
      />
      {/* blurred cover background for depth */}
      <img 
        src={currentSong.coverUrl} 
        className="absolute inset-0 w-full h-full object-cover opacity-10 blur-3xl pointer-events-none" 
        alt="" 
      />

      {/* Header */}
      <div className="flex justify-between items-center p-6 z-10">
        <button onClick={onClose} className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-full dark:text-white text-gray-900 transition">
          <ChevronDown size={28} />
        </button>
        <div className="text-center">
          <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#d946ef] dark:text-[#22d3ee] drop-shadow-[0_0_5px_#22d3ee]">
            {showLyrics ? 'LYRICS' : 'NOW PLAYING'}
          </span>
          <div className="font-bold text-xs truncate max-w-[150px] dark:text-gray-300 text-gray-600">{currentSong.album}</div>
        </div>
        <div className="flex gap-2">
            <button onClick={cycleTimer} className={`p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-full transition ${timerMinutes ? 'text-[#d946ef]' : 'dark:text-gray-400 text-gray-500'}`}>
                <Clock size={22} />
            </button>
            <button onClick={() => setShowEq(true)} className="p-2 hover:bg-black/5 dark:hover:bg-white/10 rounded-full dark:text-gray-400 text-gray-500 dark:hover:text-white hover:text-gray-900">
                <MonitorSpeaker size={22} />
            </button>
        </div>
      </div>

      {/* Main Content Area - Scrollable */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden z-10 custom-scrollbar">
        <div className="flex flex-col items-center justify-start px-8 pt-4 pb-12 max-w-2xl mx-auto w-full relative min-h-full">
          
          {/* Center Stage: Album Art OR Lyrics */}
          <div className="w-full aspect-square max-w-sm mb-12 relative group perspective-1000">
            
            {!showLyrics ? (
              // ALBUM ART VIEW
              <div className="relative w-full h-full animate-in fade-in zoom-in duration-500">
                  <div className={`absolute inset-0 bg-gradient-to-tr from-[#22d3ee] to-[#d946ef] blur-xl opacity-40 group-hover:opacity-60 transition duration-700 ${isPlaying ? 'scale-105' : 'scale-95'}`}></div>
                  <img 
                      src={currentSong.coverUrl} 
                      alt={currentSong.title} 
                      className={`relative w-full h-full object-cover shadow-2xl z-10 ${isPlaying ? 'scale-100' : 'scale-95'} transition-transform duration-700 ease-in-out border-2 border-white/20`} 
                  />
              </div>
            ) : (
              // LYRICS VIEW
              <div className="relative w-full h-full dark:bg-black/40 bg-gray-50/80 backdrop-blur-md border-2 dark:border-white/10 border-black/5 overflow-hidden shadow-2xl animate-in fade-in zoom-in duration-300 min-h-[400px]">
                  <LyricsView song={currentSong} />
              </div>
            )}
            
          </div>

          {/* Title & Artist & Quick Actions */}
          <div className="w-full flex justify-between items-center mb-10 px-1">
             <div className="flex-1 overflow-hidden mr-4">
               <h1 className="text-3xl md:text-4xl font-bold truncate mb-2 dark:text-white text-gray-900 drop-shadow-md">{currentSong.title}</h1>
               <p className="text-xl text-[#d946ef] dark:text-[#22d3ee] truncate font-medium drop-shadow-sm">{currentSong.artist}</p>
             </div>
             <div className="flex items-center gap-4">
                 <motion.button 
                   whileHover={{ scale: 1.1, backgroundColor: 'rgba(217, 70, 239, 0.1)' }}
                   whileTap={{ scale: 0.9 }}
                   onClick={handleDownload}
                   disabled={isDownloading}
                   className="p-4 rounded-3xl bg-white/5 border border-white/10 text-white/80 transition-all hover:text-[#d946ef] hover:border-[#d946ef]/50"
                 >
                   {isDownloading ? <Loader2 size={26} className="animate-spin text-[#d946ef]" /> : <Download size={26} />}
                 </motion.button>

                 <motion.button 
                   whileHover={{ scale: 1.1 }}
                   whileTap={{ scale: 0.9 }}
                   onClick={onToggleLike} 
                   className={`p-4 rounded-3xl border transition-all ${isLiked ? 'bg-[#d946ef]/20 border-[#d946ef] text-[#d946ef]' : 'bg-white/5 border-white/10 text-white/50'}`}
                 >
                   <Heart size={26} fill={isLiked ? "currentColor" : "none"} className={isLiked ? "drop-shadow-[0_0_10px_#d946ef]" : ""} />
                 </motion.button>
             </div>
          </div>

          {/* Neon Progress Bar */}
          <div className="w-full mb-10 group">
             <input 
                type="range" 
                min={0} 
                max={duration || 100} 
                value={progress}
                onChange={handleSeek}
                className="w-full h-1.5 dark:bg-white/10 bg-gray-200 rounded-full appearance-none cursor-pointer accent-[#d946ef] hover:accent-[#22d3ee] transition-all"
             />
             <div className="flex justify-between text-[11px] dark:text-gray-400 text-gray-500 mt-3 font-bold tracking-widest font-mono">
                <span>{formatTime(progress)}</span>
                <span>{formatTime(duration)}</span>
             </div>
          </div>

          {/* Main Controls - Enlarged with more space */}
          <div className="flex items-center justify-between w-full max-w-md mb-12 px-2">
             <motion.button 
                whileHover={{ scale: 1.1, rotate: 10 }}
                whileTap={{ scale: 0.9 }}
                onClick={onToggleShuffle} 
                className={`transition p-3 rounded-2xl border ${shuffleMode !== 'off' ? 'bg-[#d946ef]/10 border-[#d946ef] text-[#d946ef] drop-shadow-[0_0_8px_#d946ef]' : 'bg-white/5 border-white/10 dark:text-gray-400 text-gray-500'}`}
                title={shuffleMode === 'smart' ? "Smart Shuffle Active" : "Shuffle"}
             >
                 {shuffleMode === 'smart' ? <Sparkles size={24} /> : <Shuffle size={24} />}
             </motion.button>
             
             <motion.button 
                whileHover={{ scale: 1.1, x: -5 }}
                whileTap={{ scale: 0.8 }}
                onClick={onPrev} 
                className="dark:text-white text-gray-900 transition p-4 rounded-full bg-white/5 hover:bg-white/10 active:scale-95"
             >
                <SkipBack size={36} fill="currentColor" />
             </motion.button>
             
             <motion.button 
               whileHover={{ scale: 1.1, boxShadow: "0 0 30px rgba(217, 70, 239, 0.6)" }}
               whileTap={{ scale: 0.9 }}
               onClick={onPlayPause}
               className="w-24 h-24 rounded-full bg-gradient-to-br from-[#d946ef] via-[#a855f7] to-[#8b5cf6] flex items-center justify-center text-white shadow-[0_10px_25px_rgba(217,70,239,0.3)] border-2 border-white/30"
             >
               {isPlaying ? <Pause size={40} fill="white" /> : <Play size={40} fill="white" className="ml-1.5" />}
             </motion.button>
             
             <motion.button 
                whileHover={{ scale: 1.1, x: 5 }}
                whileTap={{ scale: 0.8 }}
                onClick={onNext} 
                className="dark:text-white text-gray-900 transition p-4 rounded-full bg-white/5 hover:bg-white/10 active:scale-95"
             >
                <SkipForward size={36} fill="currentColor" />
             </motion.button>
             
             <motion.button 
                whileHover={{ scale: 1.1, rotate: -10 }}
                whileTap={{ scale: 0.9 }}
                onClick={onToggleRepeat} 
                className={`transition p-3 rounded-2xl border ${repeatMode !== 'off' ? 'bg-[#d946ef]/10 border-[#d946ef] text-[#d946ef] drop-shadow-[0_0_8px_#d946ef]' : 'bg-white/5 border-white/10 dark:text-gray-400 text-gray-500'}`}
             >
                 {repeatMode === 'one' ? <Repeat1 size={24} /> : <Repeat size={24} />}
             </motion.button>
          </div>


          {/* Bottom Actions Row */}
          <div className="flex items-center justify-around w-full dark:bg-white/5 bg-black/5 p-6 mb-8 backdrop-blur-sm border-2 dark:border-white/5 border-black/5">
              <button 
                  onClick={onToggleSpatial} 
                  className={`flex flex-col items-center gap-2 group transition-all duration-300 p-2 border border-transparent hover:border-[#d946ef] ${spatialMode !== 'off' ? 'text-[#d946ef] dark:text-[#22d3ee] scale-110' : 'dark:text-gray-400 text-gray-500'}`}
              >
                 <Layers size={24} className="transition-transform group-hover:rotate-12" />
                 <span className="text-[11px] font-bold tracking-widest">{spatialMode === 'off' ? 'STEREO' : spatialMode.toUpperCase()}</span>
              </button>
              
               <button 
                  onClick={() => setShowLyrics(!showLyrics)} 
                  className={`flex flex-col items-center gap-2 group transition-all duration-300 p-2 border border-transparent hover:border-[#d946ef] ${showLyrics ? 'text-[#d946ef] scale-110' : 'dark:text-gray-400 text-gray-400 hover:scale-105'}`}
               >
                  <Mic2 size={24} className="transition-transform group-hover:-rotate-12" />
                  <span className="text-[11px] font-bold tracking-widest">LYRICS</span>
              </button>
              
              <button onClick={onToggleQueue} className="flex flex-col items-center gap-2 group transition-all duration-300 p-2 border border-transparent hover:border-[#d946ef] dark:text-gray-400 text-gray-500 hover:scale-105">
                 <ListMusic size={24} className="transition-transform group-hover:translate-x-1" />
                 <span className="text-[11px] font-bold tracking-widest">QUEUE</span>
              </button>
          </div>

          {/* Additional Info / Extra Space */}
          {artistBio && !showLyrics && (
            <div className="w-full p-6 dark:bg-white/5 bg-black/5 rounded-3xl animate-in fade-in slide-in-from-bottom-4 duration-700 delay-150">
               <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#d946ef] to-[#22d3ee] flex items-center justify-center text-white font-bold">
                    {currentSong.artist[0]}
                  </div>
                  <h3 className="font-bold dark:text-gray-200 text-gray-700">About {currentSong.artist}</h3>
               </div>
               <p className="text-sm dark:text-gray-400 text-gray-500 leading-relaxed italic">
                 {artistBio.bio.split('.')[0]}. {artistBio.bio.split('.')[1]}.
               </p>
            </div>
          )}

        </div>
      </div>

    </div>
  );
};