import { SpatialMode, Song } from '../types';
import { getCachedSong, cacheSong } from './offlineCache';
import { DEMO_TRACK_URL } from '../constants';

class AudioEngine {
  private audioContext: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private pannerNode: PannerNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private exciterNode: BiquadFilterNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  
  private audioElement: HTMLAudioElement;
  private fallbackAudio: HTMLAudioElement | null = null;
  private animationFrameId: number | null = null;
  
  // Spatial config
  private currentMode: SpatialMode = 'off';
  private manualPan: number = 0; // -1 (left) to 1 (right)
  private panSpeed: number = 0; // Speed of automation

  // Callbacks for Media Session Actions
  private actionHandlers: {
      onPlay?: () => void;
      onPause?: () => void;
      onNext?: () => void;
      onPrev?: () => void;
  } = {};
  
  constructor() {
    this.audioElement = new Audio();
    this.audioElement.crossOrigin = "anonymous"; // Needed for Visualizer/EQ
    
    // Error handling: If CORS fails or source is invalid, retry with maximum stability
    this.audioElement.onerror = (e) => {
        const src = this.audioElement.src;
        console.error("Primary Audio Load Error:", e, "Source:", src);
        
        // Prevent infinite loops
        if (src && src.includes(DEMO_TRACK_URL)) {
            return;
        }

        // Recovery Strategy 1: Use Fallback Element (Bypass WebAudio chain entirely)
        // This handles both CORS issues and "No supported source" errors from codec mismatches
        if (src) {
            console.warn("Retrying playback via High-Stability Fallback bypass...");
            this.audioElement.pause();
            this.audioElement.src = ""; // Clear primary to stop network noise
            
            if (!this.fallbackAudio) {
                this.fallbackAudio = new Audio();
            }
            
            // Critical: Remove any metadata remnants and set high-stability mode
            this.fallbackAudio.removeAttribute('crossOrigin'); 
            this.fallbackAudio.preload = "auto";
            this.fallbackAudio.src = src;
            this.fallbackAudio.load();
            this.fallbackAudio.play().catch(err => {
                console.error("Fallback also failed, using Safety Demo Track:", err);
                if (this.fallbackAudio) {
                    this.fallbackAudio.src = DEMO_TRACK_URL;
                    this.fallbackAudio.play().catch(() => {});
                }
            });
            
            // Sync fallback events
            this.fallbackAudio.onended = () => this.actionHandlers.onNext?.();
            this.fallbackAudio.ontimeupdate = () => {
                // If the user was watching the visualizer, it will be frozen
                // but at least they have audio.
            };
        } 
    };

    this.initMediaSession();
  }

  // --- MEDIA SESSION API ---
  private initMediaSession() {
      if ('mediaSession' in navigator) {
          navigator.mediaSession.setActionHandler('play', () => {
              this.play();
              this.actionHandlers.onPlay?.();
          });
          navigator.mediaSession.setActionHandler('pause', () => {
              this.pause();
              this.actionHandlers.onPause?.();
          });
          navigator.mediaSession.setActionHandler('previoustrack', () => {
              this.actionHandlers.onPrev?.();
          });
          navigator.mediaSession.setActionHandler('nexttrack', () => {
              this.actionHandlers.onNext?.();
          });
          navigator.mediaSession.setActionHandler('seekto', (details) => {
              if (details.seekTime !== undefined) {
                  this.seek(details.seekTime);
              }
          });
      }
  }

  setMediaSessionHandlers(handlers: { onPlay: () => void, onPause: () => void, onPrev: () => void, onNext: () => void }) {
      this.actionHandlers = handlers;
  }

  updateMediaSession(song: Song) {
      if ('mediaSession' in navigator) {
          navigator.mediaSession.metadata = new MediaMetadata({
              title: song.title,
              artist: song.artist,
              album: song.album,
              artwork: [
                  { src: song.coverUrl, sizes: '96x96', type: 'image/jpeg' },
                  { src: song.coverUrl, sizes: '128x128', type: 'image/jpeg' },
                  { src: song.coverUrl, sizes: '192x192', type: 'image/jpeg' },
                  { src: song.coverUrl, sizes: '256x256', type: 'image/jpeg' },
                  { src: song.coverUrl, sizes: '384x384', type: 'image/jpeg' },
                  { src: song.coverUrl, sizes: '512x512', type: 'image/jpeg' },
              ]
          });
      }
  }

  init() {
    if (this.audioContext) return;
    
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.audioContext = new AudioContextClass();
    
    // Create Nodes
    try {
        this.sourceNode = this.audioContext.createMediaElementSource(this.audioElement);
    } catch (e) {
        console.warn("Could not create MediaElementSource (likely CORS). Visualizer will be disabled.");
    }

    this.gainNode = this.audioContext.createGain();
    this.pannerNode = this.audioContext.createPanner();
    this.analyserNode = this.audioContext.createAnalyser();
    
    // Config Panner
    this.pannerNode.panningModel = 'HRTF'; // High quality spatialization
    this.pannerNode.distanceModel = 'linear'; // More predictable than inverse
    this.pannerNode.rolloffFactor = 0; // FORCE: No volume drop when moving far (keep volume constant)
    this.pannerNode.refDistance = 1;
    this.pannerNode.maxDistance = 10000;
    
    // Explicitly set listener position
    if (this.audioContext.listener.positionX) {
        this.audioContext.listener.positionX.setValueAtTime(0, this.audioContext.currentTime);
        this.audioContext.listener.positionY.setValueAtTime(0, this.audioContext.currentTime);
        this.audioContext.listener.positionZ.setValueAtTime(0, this.audioContext.currentTime);
        this.audioContext.listener.forwardX.setValueAtTime(0, this.audioContext.currentTime);
        this.audioContext.listener.forwardY.setValueAtTime(0, this.audioContext.currentTime);
        this.audioContext.listener.forwardZ.setValueAtTime(-1, this.audioContext.currentTime);
        this.audioContext.listener.upX.setValueAtTime(0, this.audioContext.currentTime);
        this.audioContext.listener.upY.setValueAtTime(1, this.audioContext.currentTime);
        this.audioContext.listener.upZ.setValueAtTime(0, this.audioContext.currentTime);
    } else {
        // Legacy support
        this.audioContext.listener.setPosition(0, 0, 0);
        this.audioContext.listener.setOrientation(0, 0, -1, 0, 1, 0);
    }
    
    // Config Analyser
    this.analyserNode.fftSize = 256;

    // --- ENHANCEMENT NODES ---
    // High-Stability Compressor for "Dense/Strong" sound floor
    this.compressorNode = this.audioContext.createDynamicsCompressor();
    this.compressorNode.threshold.setValueAtTime(-18, this.audioContext.currentTime); // Lower threshold for more presence
    this.compressorNode.knee.setValueAtTime(40, this.audioContext.currentTime);
    this.compressorNode.ratio.setValueAtTime(10, this.audioContext.currentTime); // Higher ratio for "strong" profile
    this.compressorNode.attack.setValueAtTime(0, this.audioContext.currentTime); // Instant attack
    this.compressorNode.release.setValueAtTime(0.2, this.audioContext.currentTime);

    // Harmonic Exciter for "Signature/Crisp" clarity
    this.exciterNode = this.audioContext.createBiquadFilter();
    this.exciterNode.type = 'highshelf';
    this.exciterNode.frequency.setValueAtTime(7500, this.audioContext.currentTime);
    this.exciterNode.gain.setValueAtTime(4.5, this.audioContext.currentTime); // Crank up the crispness

    // Create 6-band EQ
    const eqFreqs = [60, 200, 500, 1000, 4000, 10000];
    
    this.eqNodes = eqFreqs.map(freq => {
      const node = this.audioContext!.createBiquadFilter();
      node.type = 'peaking';
      node.frequency.value = freq;
      node.Q.value = 1;
      return node;
    });

    // Connect Chain
    if (this.sourceNode) {
        let currentNode: AudioNode = this.sourceNode;
        
        // 1. Connect EQs in series
        this.eqNodes.forEach(node => {
            currentNode.connect(node);
            currentNode = node;
        });

        // 2. Connect Exciter (Clarity)
        currentNode.connect(this.exciterNode);
        currentNode = this.exciterNode;

        // 3. Connect Compressor (Sharpness)
        currentNode.connect(this.compressorNode);
        currentNode = this.compressorNode;

        // 4. Connect Spatial and Output
        currentNode.connect(this.pannerNode);
        this.pannerNode.connect(this.gainNode);
        this.gainNode.connect(this.analyserNode);
        this.analyserNode.connect(this.audioContext.destination);
    }

    this.startSpatialLoop();
  }

  async loadTrack(song: Song) {
    let url = song.audioUrl;
    
    // YOUTUBE RESOLUTION LOGIC
    // If it's a YouTube track, we need to resolve the direct stream URL
    if (song.id.startsWith('yt_')) {
      const ytId = song.id.replace('yt_', '');
      console.log(`🔍 Resolving YouTube Stream for ID: ${ytId}`);
      
      try {
        // Import endpoints dynamically to avoid circular dependencies if needed, 
        // or just use a fallback list of piped instances
        const pipedInstances = [
          'https://pipedapi.kavin.rocks',
          'https://pipedapi.moomoo.me',
          'https://pipedapi-libre.kavin.rocks',
          'https://piped-api.garudalinux.org',
          'https://api.piped.privacydev.net',
          'https://pipedapi.official-esc.fr'
        ];

        const invidiousInstances = [
          'https://inv.tux.digital',
          'https://invidious.snopyta.org',
          'https://yewtu.be',
          'https://iv.ggtyler.dev'
        ];
        
        // Try to get stream data from Piped first
        let streamData: any = null;
        try {
          streamData = await Promise.any(pipedInstances.map(async (baseUrl) => {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 6000);
            try {
              const res = await fetch(`${baseUrl}/streams/${ytId}`, { signal: controller.signal });
              clearTimeout(timeoutId);
              if (!res.ok) throw new Error("Stream not found");
              return await res.json();
            } catch (e) {
              clearTimeout(timeoutId);
              throw e;
            }
          }));
        } catch (e) {
          console.log("Piped failed, trying Invidious...");
          // Fallback to Invidious
          streamData = await Promise.any(invidiousInstances.map(async (baseUrl) => {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 8000);
            try {
              const res = await fetch(`${baseUrl}/api/v1/videos/${ytId}`, { signal: controller.signal });
              clearTimeout(timeoutId);
              if (!res.ok) throw new Error("Invidious failed");
              const json = await res.json();
              // Normalize Invidious format to match what we expect
              return {
                audioStreams: json.adaptiveFormats.filter((f: any) => f.type.includes('audio')).map((f: any) => ({
                  url: f.url,
                  format: f.container,
                  mimetype: f.type
                }))
              };
            } catch (err) {
              clearTimeout(timeoutId);
              throw err;
            }
          }));
        }

        // Prefer audio-only streams (m4a or webm)
        const audioStream = streamData.audioStreams?.find((s: any) => s.format === 'M4A' || s.mimetype.includes('audio/mp4')) 
                        || streamData.audioStreams?.[0];
        
        if (audioStream?.url) {
          url = audioStream.url;
        } else if (streamData.url) {
           url = streamData.url;
        }
      } catch (err) {
        console.warn("YouTube resolution failed, using fallback:", err);
        // We'll let it fall through to the default URL logic
      }
    }

    // Clear fallback if exists
    if (this.fallbackAudio) {
        this.fallbackAudio.pause();
        this.fallbackAudio.src = "";
    }

    // SMART TRANSITION: Quick crossfade without blocking load
    if (this.audioContext && this.gainNode) {
         try {
             const currTime = this.audioContext.currentTime;
             this.gainNode.gain.cancelScheduledValues(currTime);
             this.gainNode.gain.setValueAtTime(this.gainNode.gain.value, currTime);
             this.gainNode.gain.linearRampToValueAtTime(0.001, currTime + 0.2); // Faster 200ms fade
         } catch (e) {}
    }

    if (!this.audioContext) this.init();
    
    // Start at 0 for fade in
    if (this.gainNode && this.audioContext) {
        this.gainNode.gain.setValueAtTime(0, this.audioContext.currentTime);
    }

    // Set src immediately to start buffering
    const finalUrl = url || DEMO_TRACK_URL;
    console.log(`🌐 Initializing stream for "${song.title}": ${finalUrl}`);
    
    this.audioElement.crossOrigin = "anonymous";
    this.audioElement.src = finalUrl;
    this.audioElement.load();

    // --- NON-BLOCKING RESILIENCE CHECK ---
    // We don't await the cache check here to start the network stream ASAP.
    // If cache is found, we switch to it (though usually it's better to just let network run if it started)
    getCachedSong(song.id).then(cached => {
        if (cached && this.audioElement.src === finalUrl) {
            console.log(`🚀 Cache found for "${song.title}". Switching to local high-speed source.`);
            const blob = new Blob([cached.data], { type: 'audio/mpeg' });
            const objectUrl = URL.createObjectURL(blob);
            
            // Only switch if we are still on the same song and not too far in
            if (this.audioElement.currentTime < 2) {
                const savedTime = this.audioElement.currentTime;
                this.audioElement.src = objectUrl;
                this.audioElement.currentTime = savedTime;
                this.audioElement.play().catch(() => {});
            }
        }
    });

    // Start background cache task
    this.backgroundCache(song, finalUrl);
    
    // Auto-Fade In after track starts playing
    const onPlayFade = () => {
        if (this.gainNode && this.audioContext) {
            const now = this.audioContext.currentTime;
            this.gainNode.gain.cancelScheduledValues(now);
            this.gainNode.gain.linearRampToValueAtTime(1, now + 0.6);
        }
        this.audioElement.removeEventListener('playing', onPlayFade);
    };
    this.audioElement.addEventListener('playing', onPlayFade);
    
    return Promise.resolve(); // Return immediately
  }

  private async backgroundCache(song: Song, url: string) {
    try {
        const response = await fetch(url);
        if (response.ok) {
            const buffer = await response.arrayBuffer();
            await cacheSong(song, buffer);
            console.log(`✅ Secured offline copy of "${song.title}"`);
        }
    } catch (e) {
        // Silently skip if caching fails
    }
  }

  play() {
    if (!this.audioContext) this.init();
    this.audioContext?.resume();
    
    if (this.fallbackAudio && this.fallbackAudio.src) {
        return this.fallbackAudio.play();
    }

    // Catch the promise to prevent "Uncaught (in promise)" errors when interrupted
    const playPromise = this.audioElement.play();
    if (playPromise !== undefined) {
      playPromise.catch(error => {
        if (error.name === 'AbortError') {
          // This is expected when switching tracks rapidly
          console.log('Playback interrupted by new load request (expected).');
        } else {
          console.error('Playback error:', error);
        }
      });
    }
    return playPromise;
  }

  pause() {
    this.audioElement.pause();
    this.fallbackAudio?.pause();
  }

  setVolume(value: number) {
    if (this.gainNode) {
      this.gainNode.gain.value = value;
    }
    this.audioElement.volume = value;
    if (this.fallbackAudio) this.fallbackAudio.volume = value;
  }

  seek(time: number) {
    if (isFinite(time)) {
        this.audioElement.currentTime = time;
        if (this.fallbackAudio) this.fallbackAudio.currentTime = time;
    }
  }

  get currentTime() {
    if (this.fallbackAudio && this.fallbackAudio.src) return this.fallbackAudio.currentTime;
    return this.audioElement.currentTime;
  }

  get duration() {
    if (this.fallbackAudio && this.fallbackAudio.src) return this.fallbackAudio.duration || 0;
    return this.audioElement.duration || 0;
  }

  setSpatialMode(mode: SpatialMode) {
    this.currentMode = mode;
    
    if (this.pannerNode && this.audioContext) {
      const now = this.audioContext.currentTime;
      
      // Clear any pending transitions
      if (this.pannerNode.positionX.cancelScheduledValues) {
          this.pannerNode.positionX.cancelScheduledValues(now);
          this.pannerNode.positionY.cancelScheduledValues(now);
          this.pannerNode.positionZ.cancelScheduledValues(now);
      }

      if (mode === 'off') {
        // Smoothly but quickly (100ms) return to center to avoid audio pops
        this.pannerNode.positionX.setTargetAtTime(0, now, 0.05);
        this.pannerNode.positionY.setTargetAtTime(0, now, 0.05);
        this.pannerNode.positionZ.setTargetAtTime(0, now, 0.05);
      } else {
        // Trigger calculation immediately for current frame
        this.updateSpatialPosition(now);
      }
    }
  }

  setManualPan(pan: number) {
    this.manualPan = pan;
    this.updateSpatialPosition(this.audioContext?.currentTime || 0);
  }

  setPanSpeed(speed: number) {
    this.panSpeed = speed;
    this.updateSpatialPosition(this.audioContext?.currentTime || 0);
  }

  private updateSpatialPosition(time: number) {
    if (!this.pannerNode || this.currentMode === 'off') return;

    let x = 0, y = 0, z = 0;
    
    if (this.currentMode === 'manual') {
        // Manual panning: Base pan + oscillation based on speed
        x = this.manualPan * 10 + Math.sin(time * this.panSpeed) * 5;
        z = Math.cos(time * this.panSpeed) * 5;
    } else if (this.currentMode === '8d') {
      const speed = 0.6; 
      x = Math.sin(time * speed) * 5;
      z = Math.cos(time * speed) * 5; 
    } else if (this.currentMode === '16d') {
       const speed = 1.0;
       x = Math.sin(time * speed) * 10;
       z = Math.cos(time * speed) * 10;
       y = Math.sin(time * 0.4) * 5;
    } else if (this.currentMode === '32d') {
       // Extremely intense "Quantum" spatialization
       const speed = 1.8;
       x = Math.sin(time * speed) * 15;
       z = Math.cos(time * speed * 1.3) * 15;
       y = Math.sin(time * 2.2) * 8;
       
       // Add dynamic distance variation to simulate complex room physics even with rolloffFactor = 0
       // (by slightly tweaking gain if rolloff is 0, but rolloff=0 makes it easier to hear)
    }

    // Use setTargetAtTime for ultra-smooth jitter-free movement
    const timeConstant = 0.02;
    this.pannerNode.positionX.setTargetAtTime(x, time, timeConstant);
    this.pannerNode.positionY.setTargetAtTime(y, time, timeConstant);
    this.pannerNode.positionZ.setTargetAtTime(z, time, timeConstant);
  }

  setEQBand(index: number, gain: number) {
    if (this.eqNodes[index]) {
      this.eqNodes[index].gain.value = gain;
    }
  }

  getAnalyser() {
    return this.analyserNode;
  }

  private startSpatialLoop() {
    const loop = () => {
      if (this.currentMode !== 'off' && this.pannerNode && this.audioContext && !this.audioElement.paused) {
        // Ensure context is running - some browsers pause it unexpectedly
        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
        this.updateSpatialPosition(this.audioContext.currentTime);
      }
      this.animationFrameId = requestAnimationFrame(loop);
    };
    loop();
  }

  // Events
  onTimeUpdate(callback: () => void) {
    this.audioElement.addEventListener('timeupdate', callback);
    return () => this.audioElement.removeEventListener('timeupdate', callback);
  }
  
  onEnded(callback: () => void) {
    this.audioElement.addEventListener('ended', callback);
    return () => this.audioElement.removeEventListener('ended', callback);
  }
}

export const audioEngine = new AudioEngine();