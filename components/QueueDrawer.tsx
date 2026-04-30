import React from 'react';
import { X, Play } from 'lucide-react';
import { Song } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  queue: Song[];
  currentSong: Song | null;
  onPlay: (song: Song) => void;
}

export const QueueDrawer: React.FC<Props> = ({ isOpen, onClose, queue, currentSong, onPlay }) => {
  if (!isOpen) return null;

  return (
    <div className="absolute top-0 right-0 h-full w-80 bg-white dark:bg-[#121212] border-l border-gray-200 dark:border-[#282828] z-30 flex flex-col shadow-2xl transition-transform">
      <div className="p-4 flex items-center justify-between border-b border-gray-200 dark:border-[#282828]">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">Queue</h2>
        <button onClick={onClose}><X className="text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white" /></button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {currentSong && (
            <div className="mb-6">
                <h3 className="text-sm font-bold text-gray-500 dark:text-gray-400 mb-2 font-mono uppercase tracking-widest">Now Playing</h3>
                <div className="flex items-center gap-3 p-2 bg-gray-50 dark:bg-[#282828] rounded-xl border border-gray-100 dark:border-transparent">
                   <img src={currentSong.coverUrl} className="w-10 h-10 rounded-lg shadow-sm" alt="" />
                   <div className="overflow-hidden">
                       <p className="font-bold text-[#d946ef] dark:text-green-500 truncate text-sm">{currentSong.title}</p>
                       <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{currentSong.artist}</p>
                   </div>
                   <div className="ml-auto w-2 h-2 bg-[#d946ef] dark:bg-green-500 rounded-full animate-pulse" />
                </div>
            </div>
        )}

        <div>
            <h3 className="text-sm font-bold text-gray-500 dark:text-gray-400 mb-2 font-mono uppercase tracking-widest">Next Up</h3>
            {queue.length === 0 && <p className="text-gray-500 text-sm italic">Queue is empty</p>}
            <div className="space-y-2">
                {queue.map((song, i) => (
                    <div 
                        key={i} 
                        className="flex items-center gap-3 p-2 hover:bg-gray-100 dark:hover:bg-[#282828] rounded-xl group cursor-pointer transition-colors"
                        onClick={() => onPlay(song)}
                    >
                        <span className="text-gray-400 text-xs w-4 font-mono font-bold">{i+1}</span>
                        <img src={song.coverUrl} className="w-8 h-8 rounded-lg opacity-80 group-hover:opacity-100 shadow-sm transition-opacity" alt="" />
                        <div className="flex-1 overflow-hidden">
                            <p className="text-sm font-bold text-gray-900 dark:text-white truncate group-hover:text-[#d946ef] dark:group-hover:text-green-500 transition-colors">{song.title}</p>
                            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{song.artist}</p>
                        </div>
                    </div>
                ))}
            </div>
        </div>
      </div>
    </div>
  );
};
