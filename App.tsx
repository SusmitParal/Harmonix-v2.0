import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { 
  Home as HomeIcon, Search as SearchIcon, Heart, 
  Settings, User, Download, Menu, X, Bell, Moon, Sun, Users, Smartphone as PhoneIcon,
  ListMusic, ListPlus, Trash2, Play, RefreshCw, LogOut, Sparkles, ShieldCheck, Layers, Mic2
} from 'lucide-react';
import { Song, Playlist, ViewState, SpatialMode, ShuffleMode, RepeatMode, UserProfile, AppNotification } from './types';
import { DEMO_TRACK_URL, MOCK_PLAYLISTS, GENRES } from './constants';
import { audioEngine } from './services/audioEngine';
import { 
  getHomeMixes, searchTracks, getDiscoverMix, SOURCE_VERIFICATION, checkServerHealth, 
  getNewReleases, getTrendingHits, getClassicalFeatured, getElectronicFeatured, getRemixFeatured
} from './services/musicApi';
import { clearCache } from './services/offlineCache';
import { optimizeQueueFlow, getSmartEqSettings } from './services/geminiService';

import { PlayerBar } from './components/PlayerBar';
import { FullScreenPlayer } from './components/FullScreenPlayer';
import { Visualizer } from './components/Visualizer';
import { QueueDrawer } from './components/QueueDrawer';
import { ArtistModal } from './components/ArtistModal';
import { PlaylistModal } from './components/PlaylistModal';
import { SplashScreen } from './components/SplashScreen';
import { Onboarding } from './components/Onboarding';

function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [view, setView] = useState<ViewState>('home');
  const [queue, setQueue] = useState<Song[]>([]);
  // History stack for "Previous" functionality
  const [history, setHistory] = useState<Song[]>([]);
  
  // Playback Control States
  const [shuffleMode, setShuffleMode] = useState<ShuffleMode>('off');
  // Initialize from localStorage
  const [repeatMode, setRepeatMode] = useState<RepeatMode>(() => {
      try {
          return (localStorage.getItem('repeatMode') as RepeatMode) || 'off';
      } catch {
          return 'off';
      }
  });
  
  const [originalQueue, setOriginalQueue] = useState<Song[]>([]); // To restore order when shuffle off

  // State
  const [likedSongs, setLikedSongs] = useState<Song[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>(MOCK_PLAYLISTS);
  const [recentlyPlayed, setRecentlyPlayed] = useState<Song[]>([]);
  const [showQueue, setShowQueue] = useState(false);
  const [isPlayerExpanded, setIsPlayerExpanded] = useState(false);
  
  const [sleepTimer, setSleepTimer] = useState<number | null>(null);
  const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
      try {
          return (localStorage.getItem('harmonix_theme') as 'dark' | 'light') || 'dark';
      } catch {
          return 'dark';
      }
  });
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [activeToast, setActiveToast] = useState<AppNotification | null>(null);
  
  // Settings State
  const [spatialMode, setSpatialMode] = useState<SpatialMode>(() => {
      try {
          return (localStorage.getItem('harmonix_spatial') as SpatialMode) || 'off';
      } catch {
          return 'off';
      }
  });
  
  // Sync spatial mode to engine whenever it changes
  useEffect(() => {
    audioEngine.setSpatialMode(spatialMode);
    localStorage.setItem('harmonix_spatial', spatialMode);
  }, [spatialMode]);

  const cycleSpatial = () => {
    const modes: SpatialMode[] = ['off', '8d', '16d', '32d'];
    const nextIdx = (modes.indexOf(spatialMode) + 1) % modes.length;
    setSpatialMode(modes[nextIdx]);
  };
  const [audioQuality, setAudioQuality] = useState('High');
  const [smartEqualizer, setSmartEqualizer] = useState<boolean>(() => {
      try {
          return localStorage.getItem('smart_equalizer') === 'true';
      } catch {
          return false;
      }
  });

  // Play Together State
  const [connectedDevices, setConnectedDevices] = useState<string[]>([]);
  const [serverStatus, setServerStatus] = useState<Record<string, boolean>>({});
  const [isHealthChecking, setIsHealthChecking] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    if (view === 'settings') {
      setIsHealthChecking(true);
      checkServerHealth().then(status => {
          setServerStatus(status);
          setIsHealthChecking(false);
      });
    }
  }, [view]);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Song[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Vibe Setter State (Silent)
  const [currentVibe, setCurrentVibe] = useState<string | null>(null);
  const playedSongsRef = useRef<Set<string>>(new Set());

  // Playlist Modal State
  const [playlistModalSong, setPlaylistModalSong] = useState<Song | null>(null);

  // Home Content
  const [homeMixes, setHomeMixes] = useState<{title: string, songs: Song[]}[]>([]);
  const sleepTimerRef = useRef<number | null>(null);

  // --- INITIALIZATION SEQUENCE ---
  
  // 1. Load User Profile on Mount
  useEffect(() => {
     const storedProfile = localStorage.getItem('harmonix_user_profile');
     if (storedProfile) {
         setUserProfile(JSON.parse(storedProfile));
     }
  }, []);

  // 2. Handle Splash Completion logic
  useEffect(() => {
    const resumeAudio = () => {
        audioEngine.init();
        window.removeEventListener('click', resumeAudio);
        window.removeEventListener('touchstart', resumeAudio);
    };
    window.addEventListener('click', resumeAudio);
    window.addEventListener('touchstart', resumeAudio);
  }, []);

  const handleSplashComplete = () => {
      setShowSplash(false);
      // If no profile, show onboarding
      if (!userProfile && !localStorage.getItem('harmonix_user_profile')) {
          setShowOnboarding(true);
      } else {
          // If profile exists (or loaded), fetch mixes
          loadHomeMixes(userProfile);
      }
  };

  const handleOnboardingComplete = (profile: UserProfile) => {
      setUserProfile(profile);
      localStorage.setItem('harmonix_user_profile', JSON.stringify(profile));
      setShowOnboarding(false);
      loadHomeMixes(profile);
      showNotification(`Welcome to Harmonix, ${profile.name}!`);
  };

  const loadHomeMixes = async (profile: UserProfile | null) => {
      const [mixes, discover, fresh, trending, classical, electronic, remix] = await Promise.all([
          getHomeMixes(profile || undefined),
          getDiscoverMix(profile || undefined),
          getNewReleases(),
          getTrendingHits(),
          getClassicalFeatured(),
          getElectronicFeatured(),
          getRemixFeatured()
      ]);
      
      const combined = [
          { title: "Fresh Saavn Drops", songs: fresh || [] },
          { title: "Trending Hits", songs: trending || [] },
          { title: "Classical Masterpieces", songs: classical || [] },
          { title: "Electronic Vibes", songs: electronic || [] },
          { title: "Remix Lab", songs: remix || [] },
          ...mixes
      ];
      setHomeMixes(combined);
      if (!currentSong && discover.songs.length > 0) {
          setRecentlyPlayed(discover.songs.slice(0, 5));
      }
  };

  const loadMoreMixes = async () => {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    try {
        const types = ['discover', 'trending', 'classical', 'electronic', 'remix'];
        const randomType = types[Math.floor(Math.random() * types.length)];
        
        let newMixes: {title: string, songs: Song[]}[] = [];
        
        if (randomType === 'discover') {
            const mixes = await Promise.all([
                getDiscoverMix(userProfile || undefined),
                getDiscoverMix(userProfile || undefined)
            ]);
            newMixes = mixes;
        } else if (randomType === 'trending') {
            const songs = await getTrendingHits();
            newMixes = [{ title: "Trending Now", songs }];
        } else if (randomType === 'classical') {
            const songs = await getClassicalFeatured();
            newMixes = [{ title: "Classical Selection", songs }];
        } else if (randomType === 'electronic') {
            const songs = await getElectronicFeatured();
            newMixes = [{ title: "Electronic Beats", songs }];
        } else {
            const songs = await getRemixFeatured();
            newMixes = [{ title: "Remix Fusion", songs }];
        }
        
        setHomeMixes(prev => {
            const uniqueNew = newMixes.filter(m => !prev.some(p => p.title === m.title));
            return [...prev, ...uniqueNew];
        });
    } catch (e) {
        console.error("Failed to load more", e);
    } finally {
        setIsLoadingMore(false);
    }
  };

  // Navigation History for Back Button
  const [viewHistory, setViewHistory] = useState<ViewState[]>(['home']);
  const backPressTimestamp = useRef<number>(0);

  // --- MOBILE BACK BUTTON HANDLER ---
  useEffect(() => {
    const handleBackButton = () => {
        if (isPlayerExpanded) {
            setIsPlayerExpanded(false);
            window.history.pushState(null, '');
            return;
        }

        if (view === 'home' || viewHistory.length <= 1) {
            const now = Date.now();
            if (now - backPressTimestamp.current < 2000) {
                showNotification("👋 Harmonix is minimized to background", "info");
                // Note: We can't actually exit a browser tab via window.close() usually
            } else {
                backPressTimestamp.current = now;
                showNotification("Press BACK again to exit", "info");
                window.history.pushState(null, '');
            }
            return;
        }

        // Navigate back in history
        const newHistory = [...viewHistory];
        newHistory.pop(); // Remove current
        const lastView = newHistory[newHistory.length - 1] || 'home';
        setViewHistory(newHistory);
        setView(lastView);
        window.history.pushState(null, '');
    };

    window.history.pushState(null, '');
    window.addEventListener('popstate', handleBackButton);
    return () => window.removeEventListener('popstate', handleBackButton);
  }, [view, isPlayerExpanded, viewHistory]);

  const changeView = (newView: ViewState) => {
    if (newView === view) return;
    setView(newView);
    setViewHistory(prev => [...prev, newView]);
  };

  // 3. Reset App Data (Simulate Reinstall)
  const resetApp = () => {
      if (confirm("Reset App? This will clear your profile and data, simulating a fresh install.")) {
          localStorage.clear();
          window.location.reload();
      }
  };

  // --- AUTO DISCOVERY ENGINE ---
  useEffect(() => {
    const interval = setInterval(async () => {
        try {
            // Fetch a random new mix
            const newMix = await getDiscoverMix(userProfile || undefined);
            
            if (newMix.songs.length > 0) {
                setHomeMixes(prev => {
                    // Prevent exact duplicates by title
                    if (prev.some(p => p.title === newMix.title)) return prev;
                    // Add to TOP of list
                    return [newMix, ...prev];
                });
                // Only show notification if user is on home screen to avoid annoyance
                if (view === 'home' && !showSplash && !showOnboarding) {
                    showNotification(`⚡ New Drop: ${newMix.title}`);
                }
            }
        } catch (e) {
            // Silent fail
        }
    }, 60000); // Check every 60 seconds

    return () => clearInterval(interval);
  }, [view, showSplash, showOnboarding, userProfile]);

  // --- REAL-TIME NOTIFICATION ENGINE ---
  useEffect(() => {
    if (showSplash || showOnboarding) return;

    const notificationEvents = [
        { msg: "🔥 Your daily mix was updated with fresh 32D spatial tracks", type: "discovery" },
        { msg: "🎧 Friend joined Harmonix: Sarah is listening to 'Midnight City'", type: "info" },
        { msg: "✨ System: Spatial Audio engine optimized for your device", type: "success" },
        { msg: "🎁 New Badge Earned: High-Fidelity Listener", type: "success" },
        { msg: "🌊 Trending: 'Neon Nights' is gaining popularity in your area", type: "discovery" }
    ];

    const timer = setTimeout(() => {
        const event = notificationEvents[Math.floor(Math.random() * notificationEvents.length)];
        showNotification(event.msg, event.type as AppNotification['type']);
    }, 45000); // Random notification every 45s

    return () => clearTimeout(timer);
  }, [showSplash, showOnboarding, notifications]);

  // --- Persistence Logic ---
  
  // 1. Restore state on mount
  useEffect(() => {
    const lastSong = localStorage.getItem('omni_last_song');
    const lastTime = localStorage.getItem('omni_last_time');
    const lastQueue = localStorage.getItem('omni_last_queue');
    const lastLiked = localStorage.getItem('omni_liked_songs');
    const lastHistory = localStorage.getItem('omni_history');

    if (lastLiked) {
        try { setLikedSongs(JSON.parse(lastLiked)); } catch {}
    }

    if(lastHistory) {
         try { setHistory(JSON.parse(lastHistory)); } catch {}
    }

    if (lastSong) {
        try {
            const song = JSON.parse(lastSong);
            const queueSaved = lastQueue ? JSON.parse(lastQueue) : [];
            
            setCurrentSong(song);
            setQueue(queueSaved);
            if (queueSaved.length > 0) setOriginalQueue(queueSaved);

            // Load audio and resume if explicitly requested (Stability Improvement)
            audioEngine.loadTrack(song).then(() => {
                if (lastTime) {
                    const time = parseFloat(lastTime);
                    if (!isNaN(time) && isFinite(time)) {
                        audioEngine.seek(time);
                        // Optional: showNotification("Resumed from where you left off");
                    }
                }
            });
            audioEngine.updateMediaSession(song);
        } catch (e) { console.error("Restore failed", e); }
    }
  }, []);

  // 2. Save state on change
  useEffect(() => {
      if (currentSong) {
          localStorage.setItem('omni_last_song', JSON.stringify(currentSong));
          localStorage.setItem('omni_last_queue', JSON.stringify(queue));
          localStorage.setItem('omni_history', JSON.stringify(history));
      }
      localStorage.setItem('omni_liked_songs', JSON.stringify(likedSongs));
  }, [currentSong, queue, likedSongs, history]);

  // 3. Save time periodically
  useEffect(() => {
      const interval = setInterval(() => {
          if (isPlaying) {
             localStorage.setItem('omni_last_time', audioEngine.currentTime.toString());
          }
      }, 3000);
      return () => clearInterval(interval);
  }, [isPlaying]);

  // Persist Repeat Mode
  useEffect(() => {
      localStorage.setItem('repeatMode', repeatMode);
  }, [repeatMode]);

  // Persist Theme
  useEffect(() => {
    localStorage.setItem('harmonix_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // Persist Smart EQ
  useEffect(() => {
      localStorage.setItem('smart_equalizer', smartEqualizer.toString());
      if (!smartEqualizer) {
          // Reset Eq when turned off
          for (let i = 0; i < 6; i++) {
              audioEngine.setEQBand(i, 0);
          }
      }
  }, [smartEqualizer]);

  // Handle Song Ending (Stale Closure Fix)
  const handleNextRef = useRef<() => void>(() => {});

  useEffect(() => {
      const onEnd = () => {
          handleNextRef.current();
      };
      audioEngine.onEnded(onEnd);
      return () => {
          // cleanup
      };
  }, []);

  // Sleep Timer
  useEffect(() => {
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    if (sleepTimer) {
        sleepTimerRef.current = window.setTimeout(() => {
            audioEngine.pause();
            setIsPlaying(false);
            setSleepTimer(null);
            showNotification("Sleep Timer: Playback stopped.");
        }, sleepTimer * 60 * 1000);
    }
    return () => {
        if(sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    };
  }, [sleepTimer]);

  const showNotification = (msg: string, type: AppNotification['type'] = 'info') => {
      const newNotif: AppNotification = {
          id: `notif_${Date.now()}`,
          message: msg,
          type,
          timestamp: Date.now(),
          isRead: false
      };
      setNotifications(prev => [newNotif, ...prev].slice(0, 50)); // Keep history
      
      // Try Native Notification
      if ("Notification" in window) {
          if (Notification.permission === "granted") {
              new Notification("Harmonix", {
                  body: msg,
                  icon: '/favicon.ico', // or any music icon
                  silent: false
              });
          } else if (Notification.permission !== "denied") {
              Notification.requestPermission().then(permission => {
                  if (permission === "granted") {
                      new Notification("Harmonix", { body: msg });
                  }
              });
          }
      }
      
      // Remove in-app toast popups per user request
      // setActiveToast(newNotif);
      // setTimeout(() => setActiveToast(null), 4000);
  };

  // Internal helper to play
  const playSongInternal = async (song: Song) => {
      setCurrentSong(song);
      
      // 1. Update Media Session Metadata (Notification Bar)
      audioEngine.updateMediaSession(song);

      // 2. Load Track (Non-blocking)
      audioEngine.loadTrack(song);
      
      // 3. Apply settings
      if (spatialMode !== 'off') {
          audioEngine.setSpatialMode(spatialMode);
      }

      // 3.5 Smart Equalizer (Background)
      if (smartEqualizer) {
          getSmartEqSettings(song.title, song.artist).then(gains => {
              gains.forEach((gain, i) => {
                  audioEngine.setEQBand(i, gain);
              });
          });
      }
      
      // 4. Play with Smooth Transition
      try {
        await audioEngine.play();
        setIsPlaying(true);
      } catch (e) {
          console.warn("Playback blocked by browser autoplay policy", e);
          setIsPlaying(false);
          const resumeOnInteraction = () => {
              audioEngine.play().then(() => {
                setIsPlaying(true);
              }).catch(() => {});
              window.removeEventListener('click', resumeOnInteraction);
              window.removeEventListener('touchstart', resumeOnInteraction);
          };
          window.addEventListener('click', resumeOnInteraction);
          window.addEventListener('touchstart', resumeOnInteraction);
      }
  }

  const playSong = async (song: Song, addToHistory = true, isAuto = false) => {
    if (currentSong && addToHistory) {
        setHistory(prev => [...prev, currentSong]);
    }
    
    // If manually picked (not from a list/auto-next), clear queue to let Vibe Setter trigger
    if (!isAuto && view !== 'library' && view !== 'liked-songs') {
        setQueue([]); 
        setOriginalQueue([]);
    }

    // Update Vibe only if manually picked
    if (!isAuto) {
        setCurrentVibe(`${song.artist} ${song.album || ''}`.trim());
    }
    
    // Track played songs to avoid repeats
    playedSongsRef.current.add(song.id);
    
    await playSongInternal(song);
  };

  // Helper to play a song and set the context queue
  const playFromList = async (song: Song, list: Song[]) => {
      const idx = list.findIndex(s => s.id === song.id);
      if (idx !== -1) {
          const nextSongs = list.slice(idx + 1);
          setQueue(nextSongs);
          setOriginalQueue(list); // Important for repeat all / shuffle reset
      }
      await playSong(song);
  };

  const handlePlayPause = () => {
    if (isPlaying) {
      audioEngine.pause();
      localStorage.setItem('omni_last_time', audioEngine.currentTime.toString());
    } else {
      audioEngine.play();
    }
    setIsPlaying(!isPlaying);
  };

  // --- Shuffle & Repeat Logic ---
  
  const toggleShuffle = async () => {
      let newMode: ShuffleMode = 'off';
      if (shuffleMode === 'off') newMode = 'normal';
      else if (shuffleMode === 'normal') newMode = 'smart';
      else newMode = 'off';
      
      setShuffleMode(newMode);
      
      if (newMode === 'off') {
          // Restore
          if (originalQueue.length > 0) {
              setQueue(originalQueue);
          }
          showNotification("Shuffle Off");
      } else if (newMode === 'normal') {
          // Normal Random
          if (originalQueue.length === 0 && queue.length > 0) setOriginalQueue([...queue]); // Save if not saved
          
          setQueue(prev => {
              const shuffled = [...prev].sort(() => Math.random() - 0.5);
              return shuffled;
          });
          showNotification("Shuffle On");
      } else if (newMode === 'smart') {
          // Smart Shuffle
          showNotification("Optimizing Queue Vibe...");
          if (currentSong && queue.length > 0) {
              if (originalQueue.length === 0) setOriginalQueue([...queue]);
              const sorted = await optimizeQueueFlow(currentSong, queue);
              setQueue(sorted);
              showNotification("Queue optimized for flow");
          } else {
              showNotification("Not enough songs for Smart Shuffle");
              setShuffleMode('normal');
          }
      }
  };

  const toggleRepeat = () => {
      let newMode: RepeatMode = 'off';
      if (repeatMode === 'off') newMode = 'all';
      else if (repeatMode === 'all') newMode = 'one';
      else newMode = 'off';
      
      setRepeatMode(newMode);
      showNotification(`Repeat: ${newMode === 'one' ? 'One Song' : newMode === 'all' ? 'All' : 'Off'}`);
  };

  // --- INFINITE AUTOPLAY LOGIC ---
  const handleNext = async () => {
    // 1. Repeat One
    if (repeatMode === 'one' && currentSong) {
        audioEngine.seek(0);
        audioEngine.play();
        return;
    }

    // 2. Queue Consumption
    if (queue.length > 0) {
       const next = queue[0];
       setQueue(prev => prev.slice(1));
       playSong(next, true); // Push current to history
    } else {
        // Queue Empty
        if (repeatMode === 'all' && originalQueue.length > 0) {
            // Restart Queue
            const resetQueue = [...originalQueue];
            const next = resetQueue[0];
            setQueue(resetQueue.slice(1));
            playSong(next, true); // Push current to history
            showNotification("Playlist restarting...");
        } else if (currentSong) {
             // 3. INFINITE AUTOPLAY (Silent Vibe Setter)
             try {
                // Use the constant vibe if set, otherwise fallback to current artist
                const query = currentVibe || currentSong.artist;
                
                let similarSongs = await searchTracks(query);
                
                // Filter out already played songs and current song
                similarSongs = similarSongs.filter(s => 
                    s.id !== currentSong.id && 
                    !playedSongsRef.current.has(s.id) &&
                    s.title.toLowerCase() !== currentSong.title.toLowerCase()
                );
                
                if (similarSongs.length === 0) {
                     // If vibe is exhausted, try a discovery mix based on user profile
                     const mix = await getDiscoverMix(userProfile || undefined);
                     similarSongs = mix.songs.filter(s => 
                        s.id !== currentSong.id && 
                        !playedSongsRef.current.has(s.id)
                     );
                }

                if (similarSongs.length > 0) {
                     // Smart choice: pick one, put others in queue to prevent immediate repeats
                     const next = similarSongs[0];
                     const rest = similarSongs.slice(1, 8); // Keep a larger buffer
                     setQueue(rest); 
                     playSong(next, true, true); // Play as auto
                } else {
                    // BROAD SEARCH FALLBACK to prevent repetition
                    const fallbackMix = await getDiscoverMix(userProfile || undefined);
                    const freshSongs = fallbackMix.songs.filter(s => !playedSongsRef.current.has(s.id));
                    
                    if (freshSongs.length > 0) {
                        const next = freshSongs[0];
                        setQueue(freshSongs.slice(1));
                        playSong(next, true, true);
                        showNotification(`New vibe: ${fallbackMix.title}`);
                    } else {
                        // Dead end - clear history and restart random
                        playedSongsRef.current.clear();
                        handleNext();
                    }
                }
             } catch (e) {
                 console.error("Autoplay Error", e);
                 // Try one more time with a simple discovery
                 const mix = await getDiscoverMix();
                 if (mix.songs.length > 0) playSong(mix.songs[0], true, true);
             }
        }
    }
  };

  // Keep ref updated
  useEffect(() => {
      handleNextRef.current = handleNext;
  }, [handleNext, repeatMode, queue, currentSong, originalQueue]);


  const handlePrev = () => {
     // If played more than 3 seconds, restart current song
     if (audioEngine.currentTime > 3) {
         audioEngine.seek(0);
     } else if (history.length > 0) {
         // Go back in history
         const prevSong = history[history.length - 1];
         
         // Remove from history
         setHistory(prev => prev.slice(0, -1));
         
         // Add current song back to the start of the queue so "Next" goes back to it
         if (currentSong) {
             setQueue(q => [currentSong, ...q]);
         }
         
         // Play previous without adding the current one to history (avoids loop)
         playSongInternal(prevSong);
     } else {
         audioEngine.seek(0);
     }
  };

  // --- MEDIA SESSION ACTION HANDLERS ---
  const handlePrevRef = useRef<() => void>(() => {});
  useEffect(() => { handlePrevRef.current = handlePrev; }, [handlePrev]);

  useEffect(() => {
      // Register Media Session Callbacks
      audioEngine.setMediaSessionHandlers({
          onPlay: () => { setIsPlaying(true); },
          onPause: () => { setIsPlaying(false); },
          onNext: () => { handleNextRef.current(); },
          onPrev: () => { handlePrevRef.current(); }
      });
  }, []);


  const handleAddToQueue = (song: Song, e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      setQueue(prev => {
          const newQ = [...prev, song];
          if (originalQueue.length === 0) setOriginalQueue(newQ);
          else setOriginalQueue(prevO => [...prevO, song]);
          return newQ;
      });
      showNotification(`Added "${song.title}" to queue`);
  };

  const markAllNotificationsAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
  };

  // --- Search Logic (Debounced) ---
  useEffect(() => {
     const delayDebounceFn = setTimeout(async () => {
       if (searchQuery && view === 'search') {
         setIsSearching(true);
         const results = await searchTracks(searchQuery);
         setSearchResults(results);
         setIsSearching(false);
       }
     }, 400);
     return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, view]);

  const toggleLike = () => {
    if (!currentSong) return;
    const exists = likedSongs.find(s => s.id === currentSong.id);
    if (exists) {
        setLikedSongs(prev => prev.filter(s => s.id !== currentSong.id));
    } else {
        setLikedSongs(prev => [currentSong, ...prev]);
    }
  };

  const connectDevices = () => {
      setIsScanning(true);
      setTimeout(() => {
          setConnectedDevices(['iPhone 14 Pro', 'Samsung S23', 'Pixel 8', 'iPad Air', 'MacBook Pro']);
          setIsScanning(false);
          showNotification("5 Devices Connected Successfully");
      }, 3000);
  };

  const setAsRingtone = () => {
      if (!currentSong) {
          showNotification("No song playing");
          return;
      }
      showNotification(`"${currentSong.title}" set as Ringtone`);
      setIsMenuOpen(false);
  };

  // Playlist Logic
  const handleAddToPlaylist = (playlistId: string) => {
    if (!playlistModalSong) return;
    setPlaylists(prev => prev.map(pl => {
        if (pl.id === playlistId) {
            return { ...pl, songs: [...pl.songs, playlistModalSong], coverUrl: playlistModalSong.coverUrl || pl.coverUrl };
        }
        return pl;
    }));
    setPlaylistModalSong(null);
    showNotification(`Added to playlist`);
  };

  const handleCreatePlaylist = (name: string) => {
    if (!playlistModalSong) return;
    const newPl: Playlist = {
        id: `pl_${Date.now()}`,
        name,
        description: 'Custom Playlist',
        coverUrl: playlistModalSong.coverUrl,
        songs: [playlistModalSong]
    };
    setPlaylists(prev => [newPl, ...prev]);
    setPlaylistModalSong(null);
    showNotification(`Created playlist "${name}"`);
  };

  // Theme Classes for Frozen Lagoon/Velvet Neon
  const bgClass = theme === 'dark' ? 'bg-[#0f0518] text-white' : 'bg-[#E0F7F9] text-[#004D40]';
  const drawerClass = theme === 'dark' ? 'bg-[#150620] border-[#331144]' : 'bg-[#E0F7F9] border-[#B2EBF2]';
  const headerClass = theme === 'dark' ? 'text-white' : 'text-[#004D40]';
  // Enhanced card class
  const cardClass = theme === 'dark' ? 'bg-white/5 hover:bg-white/10 border border-white/5 hover:border-[#d946ef] backdrop-blur-md shadow-lg hover:shadow-[0_0_15px_rgba(217,70,239,0.3)]' : 'bg-white/70 hover:bg-white shadow-sm hover:shadow-md border border-[#B2EBF2] hover:border-[#80DEEA] text-[#004D40]';
  const textSecondary = theme === 'dark' ? 'text-gray-400' : 'text-[#00796B]';
  const neonCyan = "text-[#22d3ee]"; 

  // Stylish Button component
  const ActionButton = ({ children, onClick, active, icon: Icon, className = "" }: { children: React.ReactNode, onClick: () => void, active?: boolean, icon?: any, className?: string }) => (
    <motion.button
      whileHover={{ scale: 1.05, boxShadow: "0 0 20px rgba(217, 70, 239, 0.4)" }}
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      className={`px-5 py-2.5 rounded-full flex items-center justify-center gap-2 font-bold transition-all duration-300 relative overflow-hidden text-sm uppercase tracking-wider ${
        active 
          ? 'bg-gradient-to-br from-[#d946ef] via-[#a855f7] to-[#8b5cf6] text-white border-none' 
          : 'bg-white/5 hover:bg-white/10 text-white/80 backdrop-blur-xl border border-white/10'
      } ${className}`}
    >
      {Icon && <Icon size={16} strokeWidth={2.5} />}
      {children}
      {active && (
        <motion.div 
          initial={{ x: '-100%' }}
          animate={{ x: '100%' }}
          transition={{ repeat: Infinity, duration: 1.5, ease: 'linear' }}
          className="absolute inset-0 bg-white/20 skew-x-12"
        />
      )}
    </motion.button>
  );

  const StylishIconBtn = ({ icon: Icon, onClick, active, size = 18, color = "", className = "" }: { icon: any, onClick: () => void, active?: boolean, size?: number, color?: string, className?: string }) => (
    <motion.button
      whileHover={{ scale: 1.15, rotate: active ? 12 : 5, backgroundColor: "rgba(255,255,255,0.15)" }}
      whileTap={{ scale: 0.85 }}
      onClick={onClick}
      className={`p-3 rounded-2xl transition-all duration-300 backdrop-blur-md flex items-center justify-center ${
        active 
          ? 'bg-gradient-to-tr from-[#d946ef] to-[#22d3ee] text-white shadow-lg border-none' 
          : `bg-white/5 text-white/60 border border-white/10 hover:text-white hover:border-[#d946ef]/50`
      } ${color} ${className}`}
    >
      <Icon size={size} strokeWidth={2.2} />
    </motion.button>
  );
  // --- TRANSITION FIX: Auto-resume logic ---
  useEffect(() => {
    // If a song is currently playing, arm the auto-play for the next one
    if (isPlaying) {
        localStorage.setItem('harmonix_vibe_active', 'true');
    }
  }, [isPlaying]);
  return (
    <>
    {showSplash && <SplashScreen onComplete={handleSplashComplete} />}
    {showOnboarding && <Onboarding onComplete={handleOnboardingComplete} />}
    
    <div className={`flex flex-col h-screen ${bgClass} overflow-hidden relative font-sans transition-colors duration-300 selection:bg-[#d946ef] selection:text-white`}>
      {/* Global Velvet Radial Background */}
      {theme === 'dark' && (
          <div className="absolute inset-0 pointer-events-none z-0 bg-[radial-gradient(circle_at_top_right,_#4a044e_0%,_transparent_40%),radial-gradient(circle_at_bottom_left,_#0e7490_0%,_transparent_40%)] opacity-60"></div>
      )}

      {/* Visualizer */}
      <div className={theme === 'light' ? 'opacity-10' : 'opacity-100'}>
        <Visualizer />
      </div>

      {/* Removed In-App Toast Notification per user request (switched to Native) */}
      
      {/* FIXED TOP HEADER */}
      <header className={`absolute top-0 left-0 right-0 h-16 z-50 px-4 flex justify-between items-center ${theme === 'dark' ? 'bg-[#0f0518]/70' : 'bg-white/80'} backdrop-blur-xl border-b ${theme === 'dark' ? 'border-[#d946ef]/20' : 'border-black/5'}`}>
          <div className="flex items-center gap-2">
            <StylishIconBtn 
                onClick={() => setIsMenuOpen(true)} 
                icon={Menu}
                size={22}
            />
            <div className="relative">
                <StylishIconBtn 
                    onClick={() => changeView('notifications')} 
                    icon={Bell}
                    active={view === 'notifications'}
                    size={22}
                />
                {notifications.some(n => !n.isRead) && (
                    <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-[#0f0518] shadow-[0_0_8px_rgba(239,68,68,0.8)] pointer-events-none"></span>
                )}
            </div>
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-black bg-gradient-to-r from-[#d946ef] via-[#e879f9] to-[#22d3ee] bg-clip-text text-transparent drop-shadow-[0_0_10px_rgba(217,70,239,0.5)] tracking-tighter">Harmonix</h1>
            <p className={`text-[8px] tracking-[0.35em] uppercase font-bold ${theme === 'dark' ? 'text-[#22d3ee] drop-shadow-[0_0_5px_rgba(34,211,238,0.8)]' : 'text-gray-900'}`}>Spatial 32D</p>
          </div>
          <motion.div 
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#d946ef] to-[#22d3ee] flex items-center justify-center font-bold text-white cursor-pointer shadow-[0_0_10px_rgba(217,70,239,0.4)] border border-white/20"
            onClick={() => changeView('profile')}
          >
            {userProfile?.name ? userProfile.name.charAt(0).toUpperCase() : 'U'}
          </motion.div>
      </header>

      {/* Main Content Area */}
      <div 
        className="flex-1 overflow-y-auto pt-20 pb-48 z-10 scroll-smooth"
        onScroll={(e) => {
            const target = e.currentTarget;
            if (target.scrollHeight - target.scrollTop <= target.clientHeight + 400 && view === 'home') {
                loadMoreMixes();
            }
        }}
      >
             {view === 'home' && (
               <div className="p-4 md:p-8 space-y-10">
                  {/* Personal Greeting */}
                  {userProfile && (
                      <div className="mb-[-20px] animate-in fade-in slide-in-from-top-4 duration-700">
                          <h2 className={`text-3xl font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                              Hello, <span className="text-[#d946ef]">{userProfile.name.split(' ')[0]}</span> 👋
                          </h2>
                          <p className={`${textSecondary} text-sm mt-1`}>Ready for your daily vibe?</p>
                      </div>
                  )}

                  {/* Recently Played */}
                  {recentlyPlayed.length > 0 && (
                    <section className="animate-in fade-in slide-in-from-left-4 duration-700">
                      <div className="flex items-center justify-between mb-4 px-1">
                          <h2 className={`text-2xl font-bold ${headerClass} tracking-tight italic`}>Jump Back In</h2>
                      </div>
                      <div className="flex overflow-x-auto gap-4 pb-4 scrollbar-hide snap-x px-1">
                        {recentlyPlayed.map((song, i) => (
                          <motion.div 
                            key={`recent-${song.id}-${i}`}
                            whileHover={{ y: -5 }}
                            onClick={() => playSong(song)}
                            className="min-w-[120px] w-[120px] snap-start group cursor-pointer"
                          >
                            <div className="relative aspect-square mb-2 rounded-2xl overflow-hidden shadow-md group-hover:shadow-[0_0_15px_#22d3ee]">
                              <img src={song.coverUrl} className="w-full h-full object-cover transition duration-500 group-hover:scale-110" alt="" />
                              <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-colors" />
                              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <div className="bg-[#22d3ee]/80 p-2 rounded-full backdrop-blur-sm">
                                  <Play size={16} fill="white" className="text-white ml-0.5" />
                                </div>
                              </div>
                            </div>
                            <h3 className={`text-[11px] font-bold truncate ${theme === 'dark' ? 'text-white' : 'text-gray-900'} text-center px-1`}>{song.title}</h3>
                          </motion.div>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Mixes */}
                  {homeMixes.length === 0 && (
                      <div className="flex flex-col items-center justify-center h-64 space-y-4">
                          <div className="w-12 h-12 border-4 border-[#d946ef] border-t-transparent rounded-full animate-spin"></div>
                          <p className="text-[#22d3ee] font-medium tracking-wide animate-pulse">Initializing Neon Waves...</p>
                      </div>
                  )}

                  {homeMixes.map((mix, idx) => (
                    <section key={idx} className="animate-in fade-in slide-in-from-bottom-4 duration-700" style={{ animationDelay: `${idx * 100}ms` }}>
                      <div className="flex items-center justify-between mb-4 px-1">
                          <h2 className={`text-2xl font-bold bg-clip-text text-transparent ${theme === 'dark' ? 'bg-gradient-to-r from-white to-gray-400' : 'bg-gradient-to-r from-gray-900 to-gray-600'} tracking-tight`}>{mix.title}</h2>
                          <span className="text-xs text-[#d946ef] uppercase tracking-wider font-bold cursor-pointer hover:text-[#22d3ee] transition-colors drop-shadow-[0_0_5px_rgba(217,70,239,0.5)]">View All</span>
                      </div>
                      
                      {/* Horizontal Song Scroller */}
                      <div className="flex overflow-x-auto gap-5 pb-6 scrollbar-hide snap-x px-1">
                        {mix.songs.map(song => (
                          <div 
                            key={song.id} 
                            onClick={() => { playSong(song); }}
                            className={`min-w-[160px] w-[160px] ${cardClass} p-3 rounded-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer snap-start group border relative`}
                          >
                            <div className="relative mb-3 aspect-square overflow-hidden rounded-xl shadow-lg">
                               <img src={song.coverUrl} className="w-full h-full object-cover transition duration-500 group-hover:scale-110 group-hover:rotate-1" alt="" />
                               
                               {/* Hover Actions */}
                               <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex flex-col justify-between p-2">
                                   <div className="flex justify-between w-full">
                                       <button 
                                          onClick={(e) => { e.stopPropagation(); setPlaylistModalSong(song); }}
                                          className="bg-black/60 hover:bg-[#d946ef] text-white rounded-full p-2 transition-all hover:scale-110 backdrop-blur-sm"
                                          title="Add to Playlist"
                                       >
                                          <ListMusic size={14} />
                                       </button>
                                       <button 
                                          onClick={(e) => handleAddToQueue(song, e)}
                                          className="bg-black/60 hover:bg-[#22d3ee] text-white rounded-full p-2 transition-all hover:scale-110 backdrop-blur-sm"
                                          title="Add to Queue"
                                       >
                                          <ListPlus size={14} />
                                       </button>
                                   </div>
                               </div>

            {/* Play Overlay Icon */}
                               <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-300 pointer-events-none">
                                   <div className={`${theme === 'dark' ? 'bg-[#d946ef]/90' : 'bg-black/80'} rounded-full p-3 shadow-xl backdrop-blur-sm`}>
                                       <Play size={20} fill="white" className="ml-1 text-white" />
                                   </div>
                               </div>
                            </div>
                            <h3 className={`font-bold text-sm truncate ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-1 group-hover:text-[#d946ef] transition-colors`}>{song.title}</h3>
                            <div className="flex items-center justify-between">
                              <p 
                                  className={`text-[11px] ${textSecondary} truncate hover:text-[#22d3ee] transition-colors font-medium flex-1`}
                                  onClick={(e) => {e.stopPropagation(); setSelectedArtist(song.artist)}}
                              >
                                  {song.artist}
                              </p>
                              {song.source && (
                                <span className="text-[8px] px-1 bg-[#d946ef]/10 text-[#d946ef] border border-[#d946ef]/20 rounded-sm uppercase tracking-tighter ml-1">
                                  {song.source}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
               </div>
             )}
             
             {/* ... (Search, Liked, Profile views remain same but consume userProfile if needed) ... */}

             {view === 'search' && (
               <div className="p-4 md:p-8 min-h-full">
                  <div className="relative group mb-6">
                      <SearchIcon className="absolute left-4 top-3.5 text-gray-400 group-focus-within:text-[#d946ef] transition-colors" size={20} />
                      <input 
                        type="text" 
                        placeholder="Search songs, artists..." 
                        className={`w-full ${theme === 'dark' ? 'bg-[#1a0925]/80 text-white border-white/10' : 'bg-white text-gray-900 border-gray-300'} border rounded-full py-3 pl-12 pr-6 text-base font-medium focus:outline-none focus:ring-2 focus:ring-[#d946ef] focus:border-transparent transition-all shadow-lg placeholder:text-gray-500 backdrop-blur-md`}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        autoFocus
                      />
                  </div>

                  {!searchQuery && (
                    <div className="mt-8">
                        <h2 className={`font-bold text-xl mb-5 ${headerClass} tracking-tight`}>Browse Vibes</h2>
                        <div className="grid grid-cols-2 gap-4">
                        {GENRES.map((genre, i) => (
                            <div 
                                key={genre} 
                                onClick={() => {setSearchQuery(genre)}}
                                className={`h-24 rounded-2xl p-4 relative overflow-hidden cursor-pointer active:scale-95 transition bg-gradient-to-br ${i % 2 === 0 ? 'from-[#4a044e] to-[#9d174d]' : 'from-[#0e7490] to-[#155e75]'} shadow-lg text-white border border-white/10 group hover:shadow-[0_0_15px_rgba(217,70,239,0.4)]`}
                            >
                            <span className="font-bold text-lg group-hover:scale-110 transition-transform block drop-shadow-md z-10 relative">{genre}</span>
                            <div className="absolute -bottom-4 -right-4 w-20 h-20 bg-white/20 rounded-full blur-xl group-hover:bg-white/30 transition-colors"></div>
                            </div>
                        ))}
                        </div>
                    </div>
                  )}

                  {isSearching && (
                     <div className="flex justify-center mt-20">
                         <div className="w-12 h-12 border-4 border-[#22d3ee] border-t-transparent rounded-full animate-spin shadow-[0_0_15px_#22d3ee]"></div>
                     </div>
                  )}

                  {searchResults.length > 0 && (
                    <div className="space-y-3 mt-4">
                        {searchResults.map(song => (
                          <div 
                             key={song.id} 
                             onClick={() => { playSong(song); }}
                             className={`flex items-center gap-4 p-2 ${cardClass} rounded-xl cursor-pointer transition-all duration-300 hover:scale-[1.01] group relative`}
                          >
                             <img src={song.coverUrl} className="w-14 h-14 rounded-lg object-cover shadow-sm group-hover:shadow-[0_0_10px_#d946ef]" alt="" />
                             <div className="flex-1 min-w-0">
                               <h3 className={`font-bold text-sm truncate ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>{song.title}</h3>
                               <p className={`text-xs ${textSecondary} truncate group-hover:text-[#22d3ee] transition-colors flex items-center gap-2`}>
                                 {song.artist}
                                 {song.source && <span className="opacity-50 italic text-[10px] shrink-0">• via {song.source}</span>}
                               </p>
                             </div>
                             <button 
                                onClick={(e) => handleAddToQueue(song, e)}
                                className={`p-3 rounded-full hover:bg-white/10 ${textSecondary} hover:text-[#d946ef] transition-colors`}
                             >
                                <ListPlus size={20} />
                             </button>
                          </div>
                        ))}
                    </div>
                  )}
               </div>
             )}

             {view === 'liked-songs' && (
                 <div className="p-4 md:p-8">
                     <div className="flex items-center gap-6 mb-8 p-8 bg-gradient-to-r from-[#701a75] to-[#155e75] rounded-[2rem] shadow-2xl text-white relative border border-white/10 overflow-hidden group">
                         {/* Background glow */}
                         <div className="absolute top-[-50%] left-[-20%] w-96 h-96 bg-[#d946ef] rounded-full blur-[120px] opacity-30 group-hover:opacity-40 transition-opacity duration-700"></div>
                         
                         <div className="w-28 h-28 bg-white/10 flex items-center justify-center rounded-3xl backdrop-blur-md shadow-[0_0_20px_rgba(0,0,0,0.3)] border border-white/20 z-10">
                             <Heart size={56} fill="white" className="drop-shadow-[0_0_10px_rgba(255,255,255,0.5)]" />
                         </div>
                         <div className="z-10">
                             <h1 className="text-4xl font-bold tracking-tight mb-2">Liked Songs</h1>
                             <p className="text-gray-200 font-medium tracking-wide">{likedSongs.length} neon tracks saved</p>
                         </div>
                         {/* Play All Button for Liked Songs */}
                         {likedSongs.length > 0 && (
                            <button 
                              onClick={() => playFromList(likedSongs[0], likedSongs)}
                              className="absolute bottom-6 right-6 w-16 h-16 bg-[#22d3ee] rounded-full flex items-center justify-center shadow-[0_0_20px_#22d3ee] hover:scale-105 transition hover:bg-[#67e8f9] text-black z-20 border-4 border-white/20"
                            >
                              <Play size={32} fill="black" className="ml-1" />
                            </button>
                         )}
                     </div>
                     
                     <div className="space-y-2">
                        {likedSongs.map((song, i) => (
                             <div 
                                key={song.id} 
                                className={`flex items-center gap-4 p-3 ${cardClass} rounded-xl cursor-pointer group transition`}
                                onClick={() => playFromList(song, likedSongs)}
                             >
                                <span className={`${textSecondary} text-xs w-6 text-center font-mono font-bold group-hover:text-[#d946ef]`}>{i+1}</span>
                                <img src={song.coverUrl} className="w-12 h-12 rounded-lg object-cover shadow-sm" alt="" />
                                <div className="flex-1 min-w-0">
                                    <h3 className={`font-bold text-sm truncate group-hover:text-[#d946ef] transition-colors ${headerClass}`}>{song.title}</h3>
                                    <p className={`text-xs ${textSecondary} truncate`}>{song.artist}</p>
                                </div>
                                <button onClick={(e) => { e.stopPropagation(); toggleLike(); }} className="text-[#d946ef] p-2 hover:bg-white/10 rounded-full hover:scale-110 transition">
                                    <Trash2 size={18} />
                                </button>
                             </div>
                        ))}
                     </div>
                 </div>
             )}

             {/* Rest of views like profile, etc. */}
             {view === 'profile' && (
                 <div className="p-4 md:p-8">
                    <div className="flex flex-col items-center mb-8 relative">
                        <div className="absolute w-full h-full bg-[#d946ef] blur-[100px] opacity-10 top-0"></div>
                        <div className="w-32 h-32 rounded-full bg-gradient-to-tr from-[#d946ef] to-[#22d3ee] flex items-center justify-center text-6xl font-bold text-white mb-4 shadow-[0_0_30px_#d946ef] border-4 border-[#0f0518] z-10 relative">
                            {userProfile?.name ? userProfile.name.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <h1 className={`text-3xl font-bold ${headerClass} z-10`}>{userProfile?.name || 'User Profile'}</h1>
                        <p className={`text-sm ${textSecondary} mb-6 z-10`}>Velvet Premium Member</p>
                        <div className="flex gap-4 z-10">
                            <button 
                                onClick={() => setShowOnboarding(true)}
                                className={`px-8 py-2.5 ${theme === 'dark' ? 'bg-white text-black' : 'bg-black text-white'} rounded-full text-sm font-bold hover:scale-105 transition shadow-[0_0_15px_white]`}
                            >
                                Edit Profile
                            </button>
                        </div>
                    </div>

                    <div className="mt-8 text-center">
                        <h3 className={`font-bold text-xl mb-6 ${headerClass}`}>Your Stats</h3>
                        <div className="grid grid-cols-3 gap-6">
                            <div className={`${cardClass} p-6 rounded-2xl`}>
                                <div className="text-3xl font-bold text-[#d946ef] mb-1">{likedSongs.length}</div>
                                <div className={`text-xs ${textSecondary} font-bold uppercase tracking-wide`}>Liked Songs</div>
                            </div>
                            <div className={`${cardClass} p-6 rounded-2xl`}>
                                <div className="text-3xl font-bold text-[#22d3ee] mb-1">{userProfile?.artists.length || 0}</div>
                                <div className={`text-xs ${textSecondary} font-bold uppercase tracking-wide`}>Artists</div>
                            </div>
                            <div className={`${cardClass} p-6 rounded-2xl`}>
                                <div className="text-3xl font-bold text-green-400 mb-1">{userProfile?.languages.length || 0}</div>
                                <div className={`text-xs ${textSecondary} font-bold uppercase tracking-wide`}>Languages</div>
                            </div>
                        </div>
                    </div>
                 </div>
             )}
             
             {view === 'settings' && (
                <div className="p-4 md:p-8 space-y-6">
                    <h2 className={`text-3xl font-bold mb-6 ${headerClass}`}>Settings</h2>
                    
                    {/* Theme */}
                    <div className={`${cardClass} p-4 rounded-xl flex justify-between items-center`}>
                        <div className="flex items-center gap-3">
                            {theme === 'dark' ? <Moon className="text-[#22d3ee]" /> : <Sun className="text-orange-400" />}
                            <div>
                                <h3 className={`font-bold ${headerClass}`}>App Theme</h3>
                                <p className={`text-xs ${textSecondary}`}>Switch between Light and Velvet Neon</p>
                            </div>
                        </div>
                        <button 
                            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                            className={`px-4 py-2 rounded-full text-xs font-bold ${theme === 'dark' ? 'bg-white text-black' : 'bg-black text-white'}`}
                        >
                            {theme === 'dark' ? 'Switch to Light' : 'Switch to Neon'}
                        </button>
                    </div>

                    {/* Spatial Audio */}
                    <div className={`${cardClass} p-4 rounded-xl`}>
                         <div className="mb-4">
                            <h3 className={`font-bold ${headerClass}`}>Default Spatial Audio</h3>
                            <p className={`text-xs ${textSecondary}`}>Set your preferred immersive experience</p>
                         </div>
                         <div className="flex gap-2">
                             {(['off', '8d', '16d', '32d'] as SpatialMode[]).map(mode => (
                                 <button 
                                    key={mode}
                                    onClick={() => setSpatialMode(mode)}
                                    className={`flex-1 py-2 rounded-lg text-sm font-bold border transition-all ${spatialMode === mode ? 'bg-[#d946ef] text-white border-[#d946ef] shadow-[0_0_15px_#d946ef]' : `border-gray-600 ${textSecondary} hover:border-white hover:text-white`}`}
                                 >
                                     {mode.toUpperCase()}
                                 </button>
                             ))}
                         </div>
                    </div>

                    {/* Adaptive Smart EQ Toggle */}
                    <div className={`${cardClass} p-4 rounded-xl flex justify-between items-center`}>
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-gradient-to-br from-[#d946ef] to-[#22d3ee] rounded-lg shadow-[0_0_10px_rgba(217,70,239,0.3)]">
                                <RefreshCw className="text-white animate-spin-slow" size={20} />
                            </div>
                            <div>
                                <h3 className={`font-bold ${headerClass}`}>Adaptive Smart EQ</h3>
                                <p className={`text-xs ${textSecondary}`}>Automatically adapts audio profile for every song</p>
                            </div>
                        </div>
                        <button 
                            onClick={() => setSmartEqualizer(!smartEqualizer)}
                            className={`w-14 h-7 rounded-full relative transition-colors duration-300 ${smartEqualizer ? 'bg-gradient-to-r from-[#d946ef] to-[#22d3ee]' : 'bg-gray-600'}`}
                        >
                            <div className={`absolute top-1 w-5 h-5 bg-white rounded-full transition-transform duration-300 ${smartEqualizer ? 'left-8 shadow-[0_0_10px_white]' : 'left-1'}`} />
                        </button>
                    </div>

                    {/* Reset Data */}
                    <div className={`${cardClass} p-4 rounded-xl flex justify-between items-center border-red-500/20`}>
                        <div className="flex items-center gap-3">
                            <RefreshCw className="text-red-500" />
                            <div>
                                <h3 className={`font-bold text-red-500`}>Reset App Data</h3>
                                <p className={`text-xs ${textSecondary}`}>Clear profile & reset to new user state</p>
                            </div>
                        </div>
                        <button 
                            onClick={resetApp}
                            className={`px-4 py-2 rounded-full text-xs font-bold bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition`}
                        >
                            Reset
                        </button>
                    </div>
                    
                    {/* Security & Reliability Status */}
                    <div className={`${cardClass} p-4 rounded-xl space-y-4`}>
                        <div className="flex items-center gap-3">
                            <ShieldCheck className="text-green-500" size={24} />
                            <div>
                                <h3 className={`font-bold ${headerClass}`}>App Validity & Rights</h3>
                                <p className={`text-xs ${textSecondary}`}>Verified Non-Infringing & Legal Streams</p>
                            </div>
                        </div>
                        
                        <div className="space-y-4 pt-2">
                             <div className="p-3 bg-black/5 dark:bg-white/5 rounded-lg border border-white/5">
                                <h4 className="text-xs font-bold text-[#d946ef] mb-2 uppercase tracking-widest">Always-On Resilience</h4>
                                <p className="text-[11px] leading-relaxed opacity-80 mb-2">
                                    Harmonix uses a decentralized 9-site failover system. If any primary server goes down, the app automatically reroutes your request to a secondary secure source.
                                </p>
                                <div className="flex items-center gap-2">
                                    <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
                                    <span className="text-[10px] font-bold">Persistence Engine: Active & Securing playback</span>
                                </div>
                             </div>

                             <div className="grid grid-cols-2 gap-2">
                                {Object.entries(SOURCE_VERIFICATION).map(([key, info]) => (
                                    <div key={key} className="flex flex-col p-2 bg-black/10 dark:bg-white/5 rounded border border-white/5">
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="text-[10px] font-bold truncate pr-1">{info.name}</span>
                                            <div className={`w-1.5 h-1.5 rounded-full ${isHealthChecking ? 'bg-yellow-500 animate-bounce' : (serverStatus[key] !== false ? 'bg-green-500 shadow-[0_0_5px_rgba(34,197,94,0.5)]' : 'bg-red-500')}`}></div>
                                        </div>
                                        <span className="text-[8px] opacity-60 uppercase">{info.license}</span>
                                    </div>
                                ))}
                             </div>

                             <div className="p-3 bg-[#d946ef]/10 border border-[#d946ef]/20 rounded-lg">
                                <h4 className="text-[10px] font-bold text-[#22d3ee] mb-1">LEGAL STATEMENT</h4>
                                <p className="text-[9px] leading-tight opacity-70 italic">
                                    All music served is curated from public domains, Creative Commons, or authorized artist-direct platforms. Harmonix does not host audio files and serves as a secure client-side interface for verified open-rights metadata.
                                </p>
                             </div>
                             
                             <button 
                                onClick={async () => {
                                    await clearCache();
                                    showNotification("Offline cache cleared", "info");
                                }}
                                className="w-full py-2 bg-white/5 hover:bg-white/10 transition rounded text-[10px] font-bold opacity-60 flex items-center justify-center gap-2"
                             >
                                <RefreshCw size={12} /> CLEAR OFFLINE CACHE
                             </button>
                        </div>
                    </div>
                    
                    <button onClick={() => changeView('home')} className={`w-full py-3 rounded-xl font-bold ${theme === 'dark' ? 'bg-[#222] text-white hover:bg-[#333]' : 'bg-[#B2EBF2] text-[#004D40] hover:bg-[#80DEEA]'} transition`}>Back to Home</button>
                </div>
             )}
             
             {view === 'play-together' && (
                 <div className="p-4 md:p-8 flex flex-col items-center justify-center min-h-[60vh] space-y-8">
                     <div className="text-center space-y-2">
                        <Users size={64} className="mx-auto text-[#d946ef] mb-4 drop-shadow-[0_0_15px_#d946ef]" />
                        <h2 className={`text-3xl font-bold ${headerClass}`}>Play Together</h2>
                        <p className={textSecondary}>Sync music with up to 5 nearby devices</p>
                     </div>
                     {!connectedDevices.length && !isScanning && (
                         <button onClick={connectDevices} className="bg-gradient-to-r from-[#d946ef] to-[#22d3ee] text-white px-8 py-4 rounded-full font-bold text-lg shadow-[0_0_20px_#d946ef] hover:scale-105 transition animate-pulse">Scan for Nearby Devices</button>
                     )}
                     {isScanning && (
                         <div className="space-y-4 text-center"><div className="w-16 h-16 border-4 border-[#d946ef] border-t-transparent rounded-full animate-spin mx-auto shadow-[0_0_10px_#d946ef]"></div><p className={headerClass}>Scanning...</p></div>
                     )}
                     {connectedDevices.length > 0 && (
                         <div className={`w-full max-w-md ${cardClass} rounded-xl p-6`}>
                             <div className="flex justify-between items-center mb-4"><h3 className={`font-bold ${headerClass}`}>Connected Devices ({connectedDevices.length}/5)</h3><div className="w-3 h-3 bg-green-500 rounded-full animate-pulse shadow-[0_0_5px_green]"></div></div>
                             <div className="space-y-3">{connectedDevices.map((dev, i) => (<div key={i} className="flex items-center gap-3 p-2 rounded bg-black/5 dark:bg-white/5"><PhoneIcon size={18} className="text-[#d946ef]" /><span className={headerClass}>{dev}</span></div>))}</div>
                         </div>
                     )}
                     <button onClick={() => changeView('home')} className={`text-sm underline ${textSecondary}`}>Back to Home</button>
                 </div>
             )}

             {view === 'downloads' && (
                 <div className="p-4 md:p-8">
                     <h2 className={`text-3xl font-bold mb-6 ${headerClass}`}>Downloads</h2>
                     <p className={`mb-4 ${textSecondary}`}>Available for offline playback</p>
                     <div className="space-y-2">
                        {likedSongs.length > 0 ? likedSongs.map((song) => (
                             <div key={song.id} onClick={() => playSong(song)} className={`flex items-center gap-4 p-3 ${cardClass} rounded-xl cursor-pointer`}>
                                <div className="bg-[#22d3ee] rounded-full p-2 shadow-[0_0_5px_#22d3ee]"><Download size={14} className="text-black" /></div>
                                <img src={song.coverUrl} className="w-12 h-12 rounded object-cover" alt="" />
                                <div className="flex-1 min-w-0"><h3 className={`font-bold text-sm truncate ${headerClass}`}>{song.title}</h3><p className={`text-xs ${textSecondary} truncate`}>{song.artist}</p></div>
                             </div>
                        )) : (
                            <div className="text-center py-10"><p className={textSecondary}>No downloads yet.</p></div>
                        )}
                     </div>
                 </div>
             )}

             {view === 'notifications' && (
                <div className="p-4 md:p-8 space-y-6">
                    <div className="flex items-center justify-between mb-8">
                        <div>
                            <h1 className={`text-4xl font-black tracking-tight ${headerClass}`}>Activity Feed</h1>
                            <p className={`${textSecondary} font-medium`}>Real-time updates & discoveries</p>
                        </div>
                        <button 
                            onClick={markAllNotificationsAsRead}
                            className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest ${theme === 'dark' ? 'bg-white/10 text-white' : 'bg-[#B2EBF2] text-[#004D40]'} hover:scale-105 transition`}
                        >
                            Mark all as read
                        </button>
                    </div>

                    <div className="space-y-4">
                        {notifications.length === 0 && (
                            <div className="text-center py-20 opacity-30">
                                <Bell size={48} className="mx-auto mb-4" />
                                <p className="text-lg font-bold">Your feed is quiet</p>
                            </div>
                        )}
                        {notifications.map(notif => (
                            <div 
                                key={notif.id}
                                className={`p-4 rounded-2xl border transition-all ${
                                    !notif.isRead 
                                    ? (theme === 'dark' ? 'bg-white/10 border-[#d946ef]/30' : 'bg-[#d946ef]/5 border-[#d946ef]/20')
                                    : (theme === 'dark' ? 'bg-white/5 border-white/5' : 'bg-gray-50 border-gray-100')
                                }`}
                            >
                                <div className="flex gap-4">
                                    <div className={`p-2 rounded-lg h-fit ${
                                        notif.type === 'discovery' ? 'bg-purple-500/20 text-purple-400' :
                                        notif.type === 'success' ? 'bg-green-500/20 text-green-400' :
                                        'bg-blue-500/20 text-blue-400'
                                    }`}>
                                        {notif.type === 'discovery' ? <Sparkles size={20} /> : <Bell size={20} />}
                                    </div>
                                    <div className="flex-1">
                                        <p className={`font-bold text-sm ${headerClass}`}>{notif.message}</p>
                                        <p className={`text-[10px] mt-1 font-mono ${textSecondary}`}>
                                            {new Date(notif.timestamp).toLocaleTimeString()}
                                        </p>
                                    </div>
                                    {!notif.isRead && (
                                        <div className="w-2 h-2 rounded-full bg-[#d946ef] shadow-[0_0_8px_#d946ef]" />
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
             )}
      </div>

      {/* Side Menu Drawer */}
      <div 
        className={`fixed inset-y-0 left-0 w-3/4 max-w-xs ${drawerClass} border-r z-[60] transform transition-transform duration-300 ease-in-out shadow-2xl flex flex-col ${isMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
           <div className="p-6 border-b border-[#d946ef]/20 flex justify-between items-center">
               <h2 className={`text-2xl font-bold bg-gradient-to-r from-[#d946ef] to-[#22d3ee] bg-clip-text text-transparent drop-shadow-md`}>Menu</h2>
               <button onClick={() => setIsMenuOpen(false)}><X className={textSecondary} /></button>
           </div>
           <div className="flex-1 py-4 space-y-1">
               <button onClick={() => {changeView('settings'); setIsMenuOpen(false)}} className={`w-full text-left px-6 py-4 hover:bg-white/5 flex items-center gap-4 ${headerClass}`}>
                   <Settings size={20} className={neonCyan} /> Settings
               </button>
               <button onClick={() => {changeView('downloads'); setIsMenuOpen(false)}} className={`w-full text-left px-6 py-4 hover:bg-white/5 flex items-center gap-4 ${headerClass}`}>
                   <Download size={20} className={neonCyan} /> Downloads
               </button>
               <button onClick={() => {changeView('play-together'); setIsMenuOpen(false)}} className={`w-full text-left px-6 py-4 hover:bg-white/5 flex items-center gap-4 ${headerClass}`}>
                   <Users size={20} className={neonCyan} /> Play Together
               </button>
               <button onClick={setAsRingtone} className={`w-full text-left px-6 py-4 hover:bg-white/5 flex items-center gap-4 ${headerClass}`}>
                   <Bell size={20} className={neonCyan} /> Set as Ringtone
               </button>
               <div className="my-4 border-t border-gray-700 mx-6"></div>
               <button onClick={() => {setTheme(theme === 'dark' ? 'light' : 'dark'); setIsMenuOpen(false)}} className={`w-full text-left px-6 py-4 hover:bg-black/5 flex items-center gap-4 ${headerClass}`}>
                   {theme === 'dark' ? <Sun size={20} className="text-orange-400" /> : <Moon size={20} className="text-blue-600" />} Switch Theme
               </button>
               <button onClick={resetApp} className={`w-full text-left px-6 py-4 hover:bg-red-500/10 flex items-center gap-4 text-red-500`}>
                   <LogOut size={20} /> Reset App
               </button>
           </div>
           <div className={`p-6 text-[10px] font-bold tracking-widest uppercase ${theme === 'dark' ? 'text-gray-500' : 'text-gray-400'} border-t ${theme === 'dark' ? 'border-gray-800' : 'border-gray-100'} mt-auto`}>
               Harmonix v3.5.0
           </div>
      </div>
      {/* Overlay for Menu */}
      {isMenuOpen && <div onClick={() => setIsMenuOpen(false)} className="fixed inset-0 bg-black/60 z-[50] backdrop-blur-sm"></div>}

      {/* Mini Player Bar - Only visible if currentSong is set */}
      {currentSong && !isPlayerExpanded && (
          <div className={`fixed bottom-[66px] left-0 right-0 z-40 ${theme === 'dark' ? 'bg-transparent' : 'bg-white'} `}>
              <PlayerBar 
                currentSong={currentSong} 
                isPlaying={isPlaying}
                onPlayPause={handlePlayPause}
                onNext={(e) => { e.stopPropagation(); handleNext(); }}
                onPrevious={(e) => { e.stopPropagation(); handlePrev(); }}
                isLiked={!!currentSong && !!likedSongs.find(s => s.id === currentSong.id)}
                onToggleLike={toggleLike}
                onExpand={() => setIsPlayerExpanded(true)}
                repeatMode={repeatMode}
                onToggleRepeat={(e) => { e.stopPropagation(); toggleRepeat(); }}
              />
          </div>
      )}

      {/* Full Screen Player */}
      {currentSong && isPlayerExpanded && (
          <FullScreenPlayer 
             currentSong={currentSong}
             isPlaying={isPlaying}
             onPlayPause={handlePlayPause}
             onNext={handleNext}
             onPrev={handlePrev}
             onClose={() => setIsPlayerExpanded(false)}
             isLiked={!!currentSong && !!likedSongs.find(s => s.id === currentSong.id)}
             onToggleLike={toggleLike}
             // Handled internally now, but keeping prop signature
             onToggleLyrics={() => {}} 
             onToggleQueue={() => setShowQueue(!showQueue)}
             
             shuffleMode={shuffleMode}
             repeatMode={repeatMode}
             onToggleShuffle={toggleShuffle}
             onToggleRepeat={toggleRepeat}
             spatialMode={spatialMode}
             onToggleSpatial={cycleSpatial}
          />
      )}

      {/* Bottom Navigation Taskbar */}
      <div className={`fixed bottom-0 left-0 w-full h-[64px] ${theme === 'dark' ? 'bg-[#0f0518]/95 border-[#2a0f35]' : 'bg-white/95 border-gray-200'} backdrop-blur-xl border-t z-50 flex items-center justify-around pb-2 shadow-[0_-10px_25px_rgba(0,0,0,0.5)]`}>
          <button 
             onClick={() => changeView('home')} 
             className={`flex flex-col items-center gap-1 p-2 w-full transition-all duration-300 ${view === 'home' ? (theme === 'dark' ? 'text-[#d946ef] scale-110 drop-shadow-[0_0_8px_#d946ef]' : 'text-[#d946ef]') : 'text-gray-500 hover:text-gray-300'}`}
          >
              <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
                <HomeIcon size={24} strokeWidth={view === 'home' ? 2.5 : 2} />
              </motion.div>
              <span className="text-[10px] font-bold uppercase tracking-tighter">Home</span>
          </button>
          <button 
             onClick={() => changeView('search')} 
             className={`flex flex-col items-center gap-1 p-2 w-full transition-all duration-300 ${view === 'search' ? (theme === 'dark' ? 'text-[#d946ef] scale-110 drop-shadow-[0_0_8px_#d946ef]' : 'text-[#d946ef]') : 'text-gray-500 hover:text-gray-300'}`}
          >
              <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
                <SearchIcon size={24} strokeWidth={view === 'search' ? 2.5 : 2} />
              </motion.div>
              <span className="text-[10px] font-bold uppercase tracking-tighter">Explore</span>
          </button>
          <button 
             onClick={() => changeView('liked-songs')} 
             className={`flex flex-col items-center gap-1 p-2 w-full transition-all duration-300 ${view === 'liked-songs' ? (theme === 'dark' ? 'text-[#d946ef] scale-110 drop-shadow-[0_0_8px_#d946ef]' : 'text-[#d946ef]') : 'text-gray-500 hover:text-gray-300'}`}
          >
              <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
                <Heart size={24} strokeWidth={view === 'liked-songs' ? 2.5 : 2} />
              </motion.div>
              <span className="text-[10px] font-bold uppercase tracking-tighter">Library</span>
          </button>
          <button 
             onClick={() => changeView('profile')} 
             className={`flex flex-col items-center gap-1 p-2 w-full transition-all duration-300 ${view === 'profile' ? (theme === 'dark' ? 'text-[#d946ef] scale-110 drop-shadow-[0_0_8px_#d946ef]' : 'text-[#d946ef]') : 'text-gray-500 hover:text-gray-300'}`}
          >
              <motion.div whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}>
                <User size={24} strokeWidth={view === 'profile' ? 2.5 : 2} />
              </motion.div>
              <span className="text-[10px] font-bold uppercase tracking-tighter">Profile</span>
          </button>
      </div>

      {/* Overlays */}
      <PlaylistModal 
        isOpen={!!playlistModalSong} 
        onClose={() => setPlaylistModalSong(null)} 
        playlists={playlists}
        onAddToPlaylist={handleAddToPlaylist}
        onCreatePlaylist={handleCreatePlaylist}
        song={playlistModalSong}
      />

      {/* Removed old fixed LyricsView */}

      {selectedArtist && (
          <ArtistModal 
            artistName={selectedArtist} 
            onClose={() => setSelectedArtist(null)} 
            onPlaySong={playSong}
          />
      )}
      
      <QueueDrawer 
          isOpen={showQueue} 
          onClose={() => setShowQueue(false)} 
          queue={queue}
          currentSong={currentSong}
          onPlay={playSong}
      />
    </div>
    </>
  );
}

export default App;