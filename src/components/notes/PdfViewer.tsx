import React, { useState, useEffect, useRef } from 'react';
import { Rnd } from 'react-rnd';
import * as fabric from 'fabric';
import { 
  X, Maximize2, Sparkles, BookOpen, RefreshCw, AlertCircle, ArrowUpRight,
  Monitor, Sliders, Check, Layout, Info, Layers, Wrench, Settings, HelpCircle, FileText,
  RotateCw, Trash2, Eye, EyeOff, Palette, Type, Download, ChevronUp, ChevronDown, Edit3, Paintbrush, 
  Settings2, Moon, Sun, ClipboardCheck, Printer, RefreshCcw, ZoomIn, ZoomOut, CheckSquare, Clock, Play, Pause, Bookmark, ChevronLeft, ChevronRight, Square, Search, Highlighter, StickyNote
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import * as pdfjsLib from 'pdfjs-dist';
import { usePdfStore, PdfBookmark } from '@/store/pdfStore';
import { getCachedPdf, cachePdf } from '@/lib/pdfCache';

// Setting robust Web Worker falling back safely
// @ts-ignore
import PDFWorker from 'pdfjs-dist/build/pdf.worker.mjs?worker';
// @ts-ignore
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';

if (typeof window !== 'undefined') {
  try {
    pdfjsLib.GlobalWorkerOptions.workerPort = new PDFWorker();
  } catch (err) {
    console.warn('Vite WorkerPort instantiation deferred, falling back to workerSrc URL:', err);
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;
  }
}

interface PdfViewerProps {
  url: string;
  title: string;
  onClose: () => void;
  isInline?: boolean;
}

export function PdfViewer({ url, title, onClose, isInline = false }: PdfViewerProps) {
  const { user } = useAuth();
  const currentUserId = (user as any)?.uid || 'anonymous';

  // Floating Rnd Multi-tasking layout window specifications
  const [size, setSize] = useState({ width: 1040, height: 750 });
  const [position, setPosition] = useState({ x: 40, y: 30 });
  
  // Drag state blocker
  const [isDraggingOrResizing, setIsDraggingOrResizing] = useState(false);

  // Load state stores
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [pdfLoadError, setPdfLoadError] = useState<string | null>(null);
  const [resolvedUrl, setResolvedUrl] = useState<string>(url);

  // Local state for sidebar lists
  const [thumbnails, setThumbnails] = useState<string[]>([]);
  const [highlightList, setHighlightList] = useState<any[]>([]);

  // Study Workstation Perks: Study Timer
  const [timerActive, setTimerActive] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);

  // Search context
  const [searchTerm, setSearchTerm] = useState('');
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [currentMatchIdx, setCurrentMatchIdx] = useState(-1);

  // Access state store directly with beautiful scannable definitions
  const {
    activeTool,
    strokeColor,
    strokeWidth,
    opacity,
    zoom,
    rotation,
    currentPage,
    totalPages,
    isSidebarOpen,
    isFullscreen,
    bookmarks,
    annotations,
    setActiveTool,
    setStrokeColor,
    setStrokeWidth,
    setOpacity,
    setZoom,
    setRotation,
    setCurrentPage,
    setTotalPages,
    toggleSidebar,
    setFullscreen,
    addBookmark,
    removeBookmark,
    addAnnotation,
    removeAnnotation,
    clearPageAnnotations,
    getProgress,
    saveProgress
  } = usePdfStore();

  // 1. Cozy study companion countdown loop
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (timerActive) {
      interval = setInterval(() => {
        setTimerSeconds(s => s + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timerActive]);

  const formatTimer = (totalSecs: number) => {
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    return `${hrs > 0 ? hrs + ':' : ''}${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // 2. Adaptive sizing helper on load
  useEffect(() => {
    if (isInline) return;
    const w = Math.min(window.innerWidth * 0.92, 1150);
    const h = Math.min(window.innerHeight * 0.88, 780);
    const x = Math.max((window.innerWidth - w) / 2, 15);
    const y = Math.max((window.innerHeight - h) / 2, 25);
    setSize({ width: w, height: h });
    setPosition({ x, y });
  }, [isInline]);

  // 3. Offline cache loader with IndexedDB Promise storage (idb)
  useEffect(() => {
    let active = true;
    const loadCachedAndCompile = async () => {
      setLoadingDoc(true);
      setPdfLoadError(null);
      try {
        if (!url) return;

        let pdfSource: any = url;
        let documentTitle = title || 'study_lecture.pdf';

        // Check cache store
        const cached = await getCachedPdf(url);
        if (cached && active) {
          console.log('[PDF CACHE HIT] Loading archived blob from local IndexedDB cache store...');
          const objectUrl = URL.createObjectURL(cached.blob);
          setResolvedUrl(objectUrl);
          pdfSource = objectUrl;
        } else {
          // Fetch fresh, cache online
          if (url.startsWith('http') || url.startsWith('/')) {
            console.log('[PDF CACHE MISS] Compiling online resource and updating cache matrix...');
            const fetchUrl = url.startsWith('http') 
              ? `/api/pdf-proxy?url=${encodeURIComponent(url)}` 
              : url;
            const res = await fetch(fetchUrl);
            if (res.ok) {
              const b = await res.blob();
              await cachePdf(url, documentTitle, b);
              const objectUrl = URL.createObjectURL(b);
              if (active) {
                setResolvedUrl(objectUrl);
                pdfSource = objectUrl;
              }
            } else {
              throw new Error(`Failed to fetch target PDF document (status ${res.status})`);
            }
          }
        }

        if (url.startsWith('data:application/pdf;base64,')) {
          const base64Data = url.split(',')[1];
          const binaryString = atob(base64Data);
          const len = binaryString.length;
          const bytes = new Uint8Array(len);
          for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          pdfSource = { data: bytes };
        }

        // Initialize Native PDF Document Loader
        const task = pdfjsLib.getDocument(pdfSource);
        const doc = await task.promise;
        
        if (!active) return;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);

        // Resume reading progress
        const savedProgress = getProgress(url);
        if (savedProgress) {
          setCurrentPage(savedProgress.lastPage || 1);
          setZoom(savedProgress.zoomLevel || 1.25);
          setRotation(savedProgress.rotation || 0);
        } else {
          setCurrentPage(1);
          setZoom(1.25);
          setRotation(0);
        }

        setLoadingDoc(false);
      } catch (err: any) {
        console.error('[CORE PDF LOADER REJECTION]', err);
        if (active) {
          setPdfLoadError(err.message || 'File format incompatibility. Please load a valid PDF document.');
          setLoadingDoc(false);
        }
      }
    };

    loadCachedAndCompile();
    return () => { active = false; };
  }, [url, title]);

  // 4. Save progress automatically on page configuration changes
  useEffect(() => {
    if (pdfDoc && url) {
      saveProgress(url, {
        lastPage: currentPage,
        zoomLevel: zoom,
        rotation: rotation,
        completedPercent: Math.round((currentPage / totalPages) * 100)
      });
    }
  }, [currentPage, zoom, rotation, pdfDoc, url]);

  // Handle Search Trigger inside document
  const handleDocSearch = async () => {
    if (!pdfDoc || !searchTerm) return;
    const matches: number[] = [];
    for (let i = 1; i <= totalPages; i++) {
      const page = await pdfDoc.getPage(i);
      const textContent = await page.getTextContent();
      const text = textContent.items.map((item: any) => item.str).join(' ');
      if (text.toLowerCase().includes(searchTerm.toLowerCase())) {
        matches.push(i);
      }
    }
    setSearchMatches(matches);
    if (matches.length > 0) {
      setCurrentMatchIdx(0);
      setCurrentPage(matches[0]);
    } else {
      setCurrentMatchIdx(-1);
    }
  };

  const handleNextSearchMatch = () => {
    if (searchMatches.length === 0) return;
    const nextIdx = (currentMatchIdx + 1) % searchMatches.length;
    setCurrentMatchIdx(nextIdx);
    setCurrentPage(searchMatches[nextIdx]);
  };

  const handleCreateBookmark = () => {
    addBookmark({
      pdfUrl: url,
      pageNumber: currentPage,
      label: `Page ${currentPage} Bookmark - ${new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`
    });
  };

  // Fullscreen Multi-task Restore helper
  const toggleFullSize = () => {
    setFullscreen(!isFullscreen);
  };

  const activeStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    width: '100%',
    height: '100%',
    ...(isFullscreen ? {
      position: 'fixed',
      top: 0,
      left: 0,
      width: '100vw',
      height: '100vh',
      transform: 'none',
      zIndex: 9999
    } : {})
  };

  const fileSavedBookmarks = bookmarks.filter(b => b.pdfUrl === url);

  const innerContent = (
    <>
      {/* Cinematic Dragbar Header */}
      <div className={`${isInline ? 'cursor-default' : 'pdf-window-drag-handle cursor-grab active:cursor-grabbing'} flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-4 px-5 py-3 bg-neutral-950/90 border-b border-white/10 select-none shrink-0 z-50`}>
        
        {/* Title Block */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 bg-[#8b5cf6]/10 border border-[#8b5cf6]/20 rounded-xl shrink-0 shadow-[0_0_15px_rgba(139,92,246,0.15)]">
            <BookOpen className="w-4 h-4 text-[#a78bfa]" />
          </div>
          <div className="min-w-0">
            <h3 className="serif-title font-medium text-xs text-white tracking-wide truncate max-w-[200px] md:max-w-md">{title}</h3>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[9px] font-mono text-indigo-400 font-bold uppercase tracking-widest flex items-center gap-1">
                <Sparkles className="w-2.5 h-2.5" /> StudyVibe Pro Reader
              </span>
              <div className="w-1 h-1 rounded-full bg-white/20" />
              <span className="text-[9px] font-mono text-gray-500 uppercase">Interactive Companion desk</span>
            </div>
          </div>
        </div>

        {/* Companion Workspace Timer and Audio switches */}
        <div className="flex items-center gap-3 bg-white/[0.03] border border-white/5 rounded-xl px-3.5 py-1.5 self-center scale-95" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center gap-2 border-r border-white/10 pr-3.5">
            <Clock className={`w-3.5 h-3.5 ${timerActive ? 'text-[#a78bfa] animate-pulse' : 'text-gray-500'}`} />
            <span className="text-xs font-mono font-bold text-gray-200">{formatTimer(timerSeconds)}</span>
            <button
              onClick={() => setTimerActive(!timerActive)}
              className="p-1 hover:bg-white/10 text-gray-400 hover:text-white rounded-md transition-colors cursor-pointer"
              title={timerActive ? 'Pause study session timer' : 'Start study timer'}
            >
              {timerActive ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
            </button>
          </div>
          <span className="text-[9px] font-mono text-gray-400 max-w-[120px] truncate">
            Completed: {Math.round((currentPage / totalPages) * 100)}%
          </span>
        </div>

        {/* Multitasking control keys */}
        <div className="flex items-center gap-2 self-end xl:self-auto" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={toggleSidebar}
            className={`p-2 rounded-lg border text-xs font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all ${
              isSidebarOpen 
                ? 'bg-indigo-500/10 border-[#8b5cf6]/30 text-[#c084fc]' 
                : 'border-white/5 text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Layout className="w-4 h-4" /> Workspace
          </button>

          <button 
            type="button"
            onClick={toggleFullSize}
            className={`p-2 rounded-lg border transition-all ${
              isFullscreen 
                ? 'bg-[#8b5cf6]/10 border-[#8b5cf6]/25 text-[#a78bfa]' 
                : 'border-white/5 text-gray-400 hover:text-white hover:bg-white/5'
            }`}
            title={isFullscreen ? 'Minimize window' : 'Cinema Fullscreen'}
          >
            <Maximize2 className="w-4 h-4" />
          </button>

          <a 
            href={resolvedUrl}
            download={title || 'study_archive.pdf'}
            className="p-2 rounded-lg border border-white/5 text-gray-400 hover:text-white hover:bg-white/5 transition-all"
            title="Download PDF payload"
          >
            <Download className="w-4 h-4" />
          </a>

          <div className="w-[1px] h-6 bg-white/10 mx-1.5" />

          <button 
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-rose-500/10 text-gray-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
            title="Close document system"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 relative bg-neutral-950 flex flex-col md:flex-row overflow-hidden">
        {/* Workspace Drag blocking overlay */}
        {isDraggingOrResizing && (
          <div className="absolute inset-0 z-[101] bg-transparent pointer-events-auto cursor-grabbing" />
        )}

        {/* LEFT COMPANION SIDEBAR WORKSPACE PANEL */}
        {isSidebarOpen && (
          <div className="w-full md:w-72 border-r border-white/10 bg-neutral-950/95 flex flex-col shrink-0 min-h-0 z-40" onClick={(e) => e.stopPropagation()}>
            {/* Search container inside workspace */}
            <div className="p-3 border-b border-white/5">
              <label className="block text-[9px] font-mono text-gray-500 uppercase tracking-widest mb-1">Index Search Inside Text</label>
              <div className="flex gap-1">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-gray-500" />
                  <input
                    type="text"
                    placeholder="Search keywords..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleDocSearch(); }}
                    className="w-full h-8 pl-8 pr-2 bg-white/5 border border-white/5 text-xs text-white placeholder-gray-500 rounded-lg outline-none focus:border-indigo-500/45 focus:bg-white/[0.08]"
                  />
                </div>
                <button
                  onClick={handleDocSearch}
                  className="h-8 px-2.5 bg-indigo-500/20 text-white rounded-lg border border-indigo-500/30 font-mono text-xs hover:bg-indigo-500/30"
                >
                  Find
                </button>
              </div>

              {searchMatches.length > 0 && (
                <div className="flex items-center justify-between mt-2 px-1 text-[10px] font-mono text-gray-400">
                  <span>Match page: {searchMatches.join(', ')}</span>
                  <button onClick={handleNextSearchMatch} className="text-indigo-400 font-bold hover:underline">Next ({currentMatchIdx + 1}/{searchMatches.length})</button>
                </div>
              )}
            </div>

            {/* Quick Bookmark lists */}
            <div className="p-4 border-b border-white/5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <h4 className="text-[10px] font-mono uppercase font-bold text-gray-400 tracking-wider">Lectures & Bookmarks</h4>
                <button
                  onClick={handleCreateBookmark}
                  className="p-1 px-2 rounded-lg bg-[#8b5cf6]/10 border border-[#8b5cf6]/20 text-[9px] font-mono text-[#c084fc] font-bold flex items-center gap-1 hover:bg-[#8b5cf6]/20 transition-all cursor-pointer"
                >
                  <Bookmark className="w-3 h-3 fill-current" /> Add Bookmark
                </button>
              </div>

              <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                {fileSavedBookmarks.length === 0 ? (
                  <p className="text-[10.5px] text-gray-500 italic ml-1 select-none">No pages bookmarked inside this lecture.</p>
                ) : (
                  fileSavedBookmarks.map((bookmark) => (
                    <div key={bookmark.id} className="group flex items-center justify-between p-2 rounded-lg bg-white/5 border border-white/5 hover:border-[#8b5cf6]/20 transition-all">
                      <button
                        onClick={() => setCurrentPage(bookmark.pageNumber)}
                        className="text-[11px] font-semibold text-gray-200 hover:text-[#c084fc] truncate flex-1 text-left"
                      >
                        🔖 {bookmark.label}
                      </button>
                      <button
                        onClick={() => removeBookmark(bookmark.id)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-gray-500 hover:text-rose-400 rounded-lg transition-all"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Sticky Notes & Highlight list summary */}
            <div className="flex-1 p-4 overflow-y-auto min-h-0 space-y-3">
              <h4 className="text-[10px] font-mono uppercase font-bold text-gray-400 tracking-wider">Canvas Markup Inspector</h4>
              <div className="space-y-2">
                {annotations.filter(a => a.pdfUrl === url).length === 0 ? (
                  <div className="text-[10px] text-gray-500 leading-normal p-3 rounded-lg bg-white/[0.01] border border-white/5 select-none">
                    No layered vector shapes spawned yet. Toggle drawing selectors or click canvas inside the right viewport to save study records.
                  </div>
                ) : (
                  annotations.filter(a => a.pdfUrl === url).map((ann) => (
                    <div key={ann.id} className="p-2.5 rounded-xl border border-white/5 bg-white/[0.02] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: ann.color }} />
                        <div className="min-w-0">
                          <span className="text-[10px] font-mono uppercase font-bold text-gray-400 block">Page #{ann.pageNumber} {ann.type}</span>
                          <span className="text-[9px] text-gray-600 font-mono truncate block">Fabric Serialized State</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => setCurrentPage(ann.pageNumber)}
                          className="p-1 hover:bg-white/10 text-[#a78bfa] rounded"
                          title="Jump to page"
                        >
                          <Eye className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => removeAnnotation(ann.id)}
                          className="p-1 hover:bg-white/10 text-rose-400 rounded"
                          title="Erase signature annotation data"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-4 border-t border-white/5 bg-white/[0.01] shrink-0 text-center select-none text-[9.5px] text-gray-500 font-mono flex items-center justify-center gap-1.5 uppercase">
              <ClipboardCheck className="w-4 h-4 text-emerald-400 animate-pulse" /> IndexedDB Caching Engine Online
            </div>
          </div>
        )}

        {/* MIDDLE / RIGHT CORE PDF STUDY MATRIX VIEWPORT AREA */}
        <div className="flex-1 bg-neutral-900 flex flex-col relative overflow-hidden min-h-0 select-none">
          
          {loadingDoc && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#07070c] z-[95] font-mono select-none">
              <RefreshCw className="w-10 h-10 text-[#a78bfa] animate-spin" />
              <p className="text-[10px] text-[#c084fc] font-bold tracking-widest uppercase animate-pulse">Engaging PDF.js Canvas Layers...</p>
            </div>
          )}

          {pdfLoadError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#07070a]/98 z-[95] font-mono p-6 text-center select-none">
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500">
                <AlertCircle className="w-8 h-8 animate-bounce" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-white uppercase tracking-wider">Workspace Interface Error</h4>
                <p className="text-xs text-gray-400 mt-2 max-w-sm leading-relaxed">
                  {pdfLoadError}
                </p>
              </div>
              <button 
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-xs text-white uppercase tracking-wider font-bold rounded-xl transition-all cursor-pointer"
              >
                Reload Browser Instance
              </button>
            </div>
          )}

          {/* Scrolling/Single Page canvas presentation screen */}
          {!loadingDoc && !pdfLoadError && (
            <div className="flex-1 overflow-auto p-8 flex flex-col items-center justify-start scrollbar-none select-none min-h-0">
              <WorkspaceCanvasPageItem
                doc={pdfDoc}
                pageNum={currentPage}
                zoom={zoom}
                rotation={rotation}
                activeTool={activeTool}
                strokeColor={strokeColor}
                strokeWidth={strokeWidth}
                annotations={annotations.filter(a => a.pdfUrl === url && a.pageNumber === currentPage)}
                onAddAnnotation={(dataJson) => {
                  try {
                    clearPageAnnotations(url, currentPage);
                    addAnnotation({
                      pdfUrl: url,
                      pageNumber: currentPage,
                      type: activeTool === 'highlight' ? 'highlight' : 'pen',
                      color: strokeColor,
                      data: dataJson
                    });
                  } catch (e) {
                    console.error('[FABRIC SAVE FAILURE]', e);
                  }
                }}
                onClearAll={() => clearPageAnnotations(url, currentPage)}
                setActiveTool={setActiveTool}
              />
            </div>
          )}

          {/* LOWER FIXED PREMIUM FLOATING DOCK TOOLBAR - Glassmorphism, Floating Dock Style */}
          {!loadingDoc && !pdfLoadError && (
            <div className="absolute bottom-6 inset-x-0 flex items-center justify-center z-50 pointer-events-none px-4 select-none" onClick={(e) => e.stopPropagation()}>
              <div className="bg-neutral-900/85 backdrop-blur-2xl border border-white/10 p-3 h-14 rounded-2xl shadow-[0_22px_60px_rgba(0,0,0,0.95)] flex items-center justify-between gap-6 pointer-events-auto hover:border-white/20 hover:shadow-[0_22px_70px_rgba(139,92,246,0.18)] transition-all max-w-2xl w-full">
                
                {/* 1. Page Selector controllers */}
                <div className="flex items-center gap-2 border-r border-white/10 pr-4">
                  <button
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                    className="p-1 text-gray-400 hover:text-white hover:bg-white/5 active:bg-white/10 rounded-lg cursor-pointer transition-colors disabled:opacity-30 disabled:pointer-events-none"
                    title="Previous page"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <span className="text-xs font-mono font-bold text-gray-200">
                    {currentPage} <span className="text-gray-500 mx-0.5">/</span> {totalPages}
                  </span>
                  <button
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage === totalPages}
                    className="p-1 text-gray-400 hover:text-white hover:bg-white/5 active:bg-white/10 rounded-lg cursor-pointer transition-colors disabled:opacity-30 disabled:pointer-events-none"
                    title="Next page"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* 2. Layer Tool Selector presets (Pencil, Highlighter, Sticky, Cursor, Eraser) */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setActiveTool('none')}
                    className={`p-2 rounded-xl transition-all ${
                      activeTool === 'none'
                        ? 'bg-indigo-500/20 text-[#a78bfa] ring-1 ring-[#8b5cf6]/30'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                    title="Navigation Cursor"
                  >
                    <Layout className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => {
                        setActiveTool('pen');
                        setStrokeWidth(4);
                        setStrokeColor('#a855f7'); // Radiant Violet
                    }}
                    className={`p-2 rounded-xl transition-all ${
                      activeTool === 'pen'
                        ? 'bg-indigo-500/20 text-[#a78bfa] ring-1 ring-[#8b5cf6]/30'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                    title="Pen Ink Tool"
                  >
                    <Paintbrush className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => {
                        setActiveTool('highlight');
                        setStrokeWidth(12);
                        setStrokeColor('#eab308'); // Translucent gold yellow
                    }}
                    className={`p-2 rounded-xl transition-all ${
                      activeTool === 'highlight'
                        ? 'bg-indigo-500/20 text-yellow-400 ring-1 ring-yellow-500/30'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                    title="Text Highlighter"
                  >
                    <Highlighter className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => {
                      setActiveTool('sticky');
                    }}
                    className={`p-2 rounded-xl transition-all ${
                      activeTool === 'sticky'
                        ? 'bg-indigo-500/20 text-emerald-400 ring-1 ring-emerald-500/30'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                    title="Insert Classroom Sticky Note"
                  >
                    <StickyNote className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => {
                      setActiveTool('eraser');
                    }}
                    className={`p-2 rounded-xl transition-all ${
                      activeTool === 'eraser'
                        ? 'bg-indigo-500/20 text-rose-400 ring-1 ring-rose-500/30'
                        : 'text-gray-400 hover:text-white hover:bg-white/5'
                    }`}
                    title="Shape Object Eraser"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* 3. Highlighter Palette triggers when drawing items */}
                {(activeTool === 'pen' || activeTool === 'highlight') && (
                  <div className="flex items-center gap-1.5 border-l border-white/10 pl-4">
                    {[
                      { hex: '#a855f7', label: 'Violet' },
                      { hex: '#ef4444', label: 'Coral' },
                      { hex: '#22c55e', label: 'Lime' },
                      { hex: '#eab308', label: 'Gold' },
                      { hex: '#3b82f6', label: 'Sky' }
                    ].map(clr => (
                      <button
                        key={clr.hex}
                        onClick={() => setStrokeColor(clr.hex)}
                        className={`w-4 h-4 rounded-full transition-transform hover:scale-110 cursor-pointer ${
                          strokeColor === clr.hex ? 'ring-2 ring-white scale-110' : ''
                        }`}
                        style={{ backgroundColor: clr.hex }}
                        title={clr.label}
                      />
                    ))}
                  </div>
                )}

                {/* 4. Zoom and scale layout anchors */}
                <div className="flex items-center gap-1.5 border-l border-white/10 pl-4">
                  <button
                    onClick={() => setZoom(Math.max(0.5, zoom - 0.25))}
                    className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-[10px] font-mono font-bold text-gray-400 min-w-[40px] text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    onClick={() => setZoom(Math.min(3.0, zoom + 0.25))}
                    className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>

                  <button
                    onClick={() => setRotation((rotation + 90) % 360)}
                    className="p-1.5 text-gray-400 hover:text-white rounded-lg hover:bg-white/5 cursor-pointer ml-1.5"
                    title="Rotate document"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>

              </div>
            </div>
          )}

        </div>
      </div>
    </>
  );

  if (isInline) {
    return (
      <div 
        className="w-full h-full flex flex-col bg-[#07070c]/98 border border-white/10 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.85)] outline-none overflow-hidden backdrop-blur-2xl"
        style={activeStyle}
      >
        {innerContent}
      </div>
    );
  }

  return (
    <Rnd
      size={{ width: size.width, height: size.height }}
      position={{ x: position.x, y: position.y }}
      onDragStart={() => setIsDraggingOrResizing(true)}
      onDragStop={(e, d) => {
        setIsDraggingOrResizing(false);
        setPosition({ x: d.x, y: d.y });
      }}
      onResizeStart={() => setIsDraggingOrResizing(true)}
      onResizeStop={(e, direction, ref, delta, pos) => {
        setIsDraggingOrResizing(false);
        setSize({
          width: parseInt(ref.style.width, 10),
          height: parseInt(ref.style.height, 10),
        });
        setPosition(pos);
      }}
      minWidth={480}
      minHeight={350}
      bounds="window"
      dragHandleClassName="pdf-window-drag-handle"
      className="z-[90] fixed flex flex-col bg-[#07070c]/98 border border-white/10 rounded-2xl shadow-[0_30px_90px_rgba(0,0,0,0.95)] outline-none overflow-hidden backdrop-blur-2xl"
      style={activeStyle}
    >
      {innerContent}
    </Rnd>
  );
}

// ==============================================
// CHILD WORKSPACE COMPONENT: FABRIC CANVAS ENVELOPE
// ==============================================
interface WorkspaceCanvasPageItemProps {
  doc: any;
  pageNum: number;
  zoom: number;
  rotation: number;
  activeTool: 'none' | 'highlight' | 'pen' | 'text' | 'sticky' | 'eraser';
  strokeColor: string;
  strokeWidth: number;
  annotations: any[];
  onAddAnnotation: (dataJson: any) => void;
  onClearAll: () => void;
  setActiveTool: (tool: 'none' | 'highlight' | 'pen' | 'text' | 'sticky' | 'eraser') => void;
}

function WorkspaceCanvasPageItem({
  doc, pageNum, zoom, rotation, activeTool, strokeColor, strokeWidth,
  annotations, onAddAnnotation, onClearAll, setActiveTool
}: WorkspaceCanvasPageItemProps) {

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fabricCanvasRef = useRef<HTMLCanvasElement>(null);
  
  const fabricInstanceRef = useRef<any>(null);
  const [rendering, setRendering] = useState(true);
  const [pageSize, setPageSize] = useState({ width: 680, height: 880 });

  // 1. Render core PDF page visually on base canvas layout
  useEffect(() => {
    let active = true;
    const renderPdfCanvas = async () => {
      if (!doc || !canvasRef.current) return;
      setRendering(true);
      try {
        const page = await doc.getPage(pageNum);
        const viewport = page.getViewport({ scale: zoom, rotation });
        
        if (!active) return;
        setPageSize({ width: viewport.width, height: viewport.height });

        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        if (!context) return;

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        };
        await page.render(renderContext).promise;
        setRendering(false);
      } catch (err) {
        console.error('[PAGE CANVAS RENDER FAIL]', err);
      }
    };

    renderPdfCanvas();
    return () => { active = false; };
  }, [doc, pageNum, zoom, rotation]);

  // 2. Synchronize Fabric custom layer interaction controls
  useEffect(() => {
    if (!rendering && canvasRef.current && fabricCanvasRef.current) {
      const pCanvas = canvasRef.current;
      const fCanvasElement = fabricCanvasRef.current;

      fCanvasElement.width = pCanvas.width;
      fCanvasElement.height = pCanvas.height;

      if (fabricInstanceRef.current) {
        fabricInstanceRef.current.dispose();
      }

      // Initialize Fabric.js Workspace
      const fInstance = new fabric.Canvas(fCanvasElement, {
        isDrawingMode: activeTool === 'pen' || activeTool === 'highlight',
        selection: activeTool === 'none',
        // @ts-ignore
        allowTouchScrolling: activeTool === 'none'
      });

      fabricInstanceRef.current = fInstance;

      // Configure Active Drawing styles
      if (activeTool === 'pen') {
        const penBrush = new fabric.PencilBrush(fInstance);
        penBrush.color = strokeColor;
        penBrush.width = strokeWidth;
        fInstance.freeDrawingBrush = penBrush;
      } else if (activeTool === 'highlight') {
        const highlightBrush = new fabric.PencilBrush(fInstance);
        highlightBrush.color = strokeColor + '66'; // 40% opacity transparency filter
        highlightBrush.width = strokeWidth * 2.5;
        fInstance.freeDrawingBrush = highlightBrush;
      }

      // Load Saved Page annotations onto Canvas
      const pageAnn = annotations[0];
      if (pageAnn && pageAnn.data) {
        fInstance.loadFromJSON(pageAnn.data).then(() => {
          fInstance.renderAll();
        }).catch((e: any) => console.warn('JSON parsing failed. Skipping metadata loading...', e));
      }

      // Canvas Auto Save Sync triggers
      const syncAnnotationsJsonStore = () => {
        try {
          const serialized = fInstance.toJSON();
          onAddAnnotation(serialized);
        } catch (e) {
          console.warn('[ACC SYNCHRONIZER FAILING]', e);
        }
      };

      fInstance.on('object:added', syncAnnotationsJsonStore);
      fInstance.on('object:modified', syncAnnotationsJsonStore);
      fInstance.on('object:removed', syncAnnotationsJsonStore);

      // Workspace touch elements interaction callbacks
      const handleCanvasClick = (opt: any) => {
        if (activeTool === 'sticky') {
          const rect = fInstance.getElement().getBoundingClientRect();
          const clientX = opt.e.clientX || (opt.e.changedTouches && opt.e.changedTouches[0] ? opt.e.changedTouches[0].clientX : 0);
          const clientY = opt.e.clientY || (opt.e.changedTouches && opt.e.changedTouches[0] ? opt.e.changedTouches[0].clientY : 0);
          const pointerX = (clientX - rect.left) * (fInstance.width / rect.width);
          const pointerY = (clientY - rect.top) * (fInstance.height / rect.height);

          const textbox = new fabric.Textbox('Double click to log note observations...', {
            left: pointerX - 70,
            top: pointerY - 12,
            width: 175,
            fontSize: 11,
            fontFamily: 'monospace',
            fill: '#ffffff',
            backgroundColor: '#8b5cf6ea',
            padding: 8,
            borderColor: '#a855f7',
            cornerColor: '#a855f7',
            cornerSize: 7,
            transparentCorners: false
          } as any);

          fInstance.add(textbox);
          fInstance.setActiveObject(textbox);
          setActiveTool('none');
          syncAnnotationsJsonStore();
        } else if (activeTool === 'eraser') {
          const activeObject = fInstance.getActiveObject();
          if (activeObject) {
            fInstance.remove(activeObject);
            syncAnnotationsJsonStore();
          }
        }
      };

      fInstance.on('mouse:up', handleCanvasClick);

      return () => {
        fInstance.dispose();
        fabricInstanceRef.current = null;
      };
    }
  }, [rendering, pageNum, zoom, rotation, activeTool, strokeColor, strokeWidth]);

  return (
    <div 
      ref={containerRef}
      className="relative rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.85)] border-2 border-white/5 bg-[#050505] overflow-hidden select-none transition-all duration-300 w-full"
      style={{
        width: pageSize.width,
        height: pageSize.height
      }}
    >
      <canvas 
        ref={canvasRef} 
        className="absolute inset-0 z-10 w-full h-full select-none pointer-events-none"
      />

      <canvas
        ref={fabricCanvasRef}
        className={`absolute inset-0 z-20 w-full h-full ${
          activeTool !== 'none' ? 'cursor-crosshair' : 'cursor-default'
        }`}
      />

      {rendering && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80 backdrop-blur z-50">
          <RefreshCw className="w-6 h-6 text-[#a78bfa] animate-spin" />
        </div>
      )}

      {/* Sheet identifier badge */}
      <span className="absolute top-4 left-4 z-30 px-3 py-1 bg-[#09090c]/90 border border-white/10 rounded-lg text-[9px] font-mono tracking-widest text-indigo-400 font-bold shadow-md">
        PDF SHEET #{pageNum}
      </span>
    </div>
  );
}
