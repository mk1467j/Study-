import React, { useRef, useState, useEffect } from 'react';
import ReactPlayer from 'react-player';
import { Play, Pause, Maximize, Volume2, VolumeX, RotateCcw } from 'lucide-react';

interface VideoProps {
  url: string;
  title: string;
}

export function VideoPlayer({ url, title }: VideoProps) {
  const playerRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [showControls, setShowControls] = useState(true);

  useEffect(() => {
    let timeout: NodeJS.Timeout;
    const handleMouseMove = () => {
      setShowControls(true);
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        if (isPlaying) {
          setShowControls(false);
        }
      }, 2500);
    };

    const container = containerRef.current;
    if (container) {
      container.addEventListener('mousemove', handleMouseMove);
    }

    return () => {
      if (container) {
        container.removeEventListener('mousemove', handleMouseMove);
      }
      clearTimeout(timeout);
    };
  }, [isPlaying]);

  const togglePlay = () => {
    setIsPlaying(prev => !prev);
  };

  const handleProgress = (state: { playedSeconds: number }) => {
    setCurrentTime(state.playedSeconds);
  };

  const handleDuration = (d: number) => {
    setDuration(d);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const seekTime = parseFloat(e.target.value);
    if (playerRef.current) {
      playerRef.current.seekTo(seekTime, 'seconds');
    }
    setCurrentTime(seekTime);
  };

  const toggleMuted = () => {
    setIsMuted(prev => !prev);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = parseFloat(e.target.value);
    setVolume(v);
    setIsMuted(v === 0);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(console.error);
    } else {
      containerRef.current.requestFullscreen().catch(console.error);
    }
  };

  const formatTime = (time: number) => {
    if (isNaN(time)) return '0:00';
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  return (
    <div 
      ref={containerRef}
      className="relative w-full aspect-video bg-[#050505] rounded-2xl overflow-hidden border border-white/10 group shadow-[0_25px_50px_rgba(0,0,0,0.9)] max-w-2xl mx-auto"
    >
      <div className="w-full h-full" onClick={togglePlay}>
        {React.createElement(ReactPlayer as any, {
          ref: playerRef,
          url: url,
          playing: isPlaying,
          volume: isMuted ? 0 : volume,
          muted: isMuted,
          onProgress: handleProgress,
          onDuration: handleDuration,
          onPlay: () => setIsPlaying(true),
          onPause: () => setIsPlaying(false),
          width: "100%",
          height: "100%",
          className: "react-player-element",
          progressInterval: 250
        })}
      </div>

      {/* Cinematic Title overlay */}
      {showControls && (
        <div className="absolute top-0 inset-x-0 p-4 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between z-10 pointer-events-none">
          <span className="text-xs font-mono font-medium text-gray-200 truncate">{title || 'Media Player Platform'}</span>
          <span className="text-[9px] font-mono text-gray-500 uppercase bg-black/40 px-2 py-0.5 rounded border border-white/5">
            Cinematic Viewport
          </span>
        </div>
      )}

      {/* Large Floating Play/Pause Center Indicator */}
      {!isPlaying && (
        <div 
          onClick={togglePlay}
          className="absolute inset-0 flex items-center justify-center bg-black/40 cursor-pointer hover:bg-black/50 transition-colors"
        >
          <div className="w-16 h-16 rounded-full bg-[#8b5cf6]/90 text-white flex items-center justify-center shadow-[0_0_30px_rgba(139,92,246,0.6)] hover:scale-105 active:scale-95 transition-all">
            <Play className="w-6 h-6 fill-current ml-1" />
          </div>
        </div>
      )}

      {/* Custom Audio/Controls overlay footer */}
      <div 
        className={`absolute bottom-0 inset-x-0 p-4 bg-gradient-to-t from-black/95 via-black/80 to-transparent flex flex-col gap-3 transition-opacity duration-300 z-10 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Seek timeline */}
        <div className="flex items-center gap-3 pointer-events-auto">
          <input 
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={handleSeek}
            className="flex-1 h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-[#8b5cf6] hover:h-1.5 transition-all"
          />
          <span className="text-[10px] font-mono text-gray-300 select-none whitespace-nowrap">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        </div>

        {/* Action icons bar */}
        <div className="flex items-center justify-between pointer-events-auto">
          <div className="flex items-center gap-3">
            <button 
              onClick={togglePlay}
              className="p-1.5 text-white hover:text-[#8b5cf6] hover:scale-110 transition-all cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            </button>
            <button 
              onClick={() => {
                if (playerRef.current) playerRef.current.seekTo(0);
              }}
              className="p-1.5 text-gray-400 hover:text-white transition-colors cursor-pointer"
              title="Replay"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            
            {/* Volume section */}
            <div className="flex items-center gap-2 group/volume">
              <button 
                onClick={toggleMuted}
                className="p-1.5 text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <input 
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-16 h-1 bg-white/20 rounded-lg appearance-none cursor-pointer accent-[#8b5cf6]"
              />
            </div>
          </div>

          <button 
            onClick={toggleFullscreen}
            className="p-1.5 text-gray-400 hover:text-white transition-colors cursor-pointer"
            title="Toggle Cinema Fullscreen"
          >
            <Maximize className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
