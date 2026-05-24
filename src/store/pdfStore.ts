import { create } from 'zustand';

export interface PdfBookmark {
  id: string;
  pdfUrl: string;
  pageNumber: number;
  label: string;
  createdAt: number;
}

export interface PdfAnnotation {
  id: string;
  pdfUrl: string;
  pageNumber: number;
  type: 'highlight' | 'pen' | 'text' | 'sticky';
  color: string;
  data: any; // Fabric.js object representation or serialized vector data
  comment?: string;
  createdAt: number;
}

export interface PdfProgress {
  pdfUrl: string;
  lastPage: number;
  zoomLevel: number;
  rotation: number;
  completedPercent: number;
  updatedAt: number;
}

interface PdfState {
  // Active Settings
  activeTool: 'none' | 'highlight' | 'pen' | 'text' | 'sticky' | 'eraser';
  strokeColor: string;
  strokeWidth: number;
  opacity: number;
  zoom: number; // e.g. 1.0, 1.5, 2.0
  rotation: number; // 0, 90, 180, 270
  currentPage: number;
  totalPages: number;
  searchQuery: string;
  isSidebarOpen: boolean;
  isFullscreen: boolean;

  // Persisted state
  bookmarks: PdfBookmark[];
  annotations: PdfAnnotation[];
  progress: Record<string, PdfProgress>;

  // Actions
  setActiveTool: (tool: 'none' | 'highlight' | 'pen' | 'text' | 'sticky' | 'eraser') => void;
  setStrokeColor: (color: string) => void;
  setStrokeWidth: (width: number) => void;
  setOpacity: (opacity: number) => void;
  setZoom: (zoom: number) => void;
  setRotation: (rotation: number) => void;
  setCurrentPage: (page: number) => void;
  setTotalPages: (total: number) => void;
  setSearchQuery: (query: string) => void;
  toggleSidebar: () => void;
  setFullscreen: (fullscreen: boolean) => void;

  // Bookmarks
  addBookmark: (bookmark: Omit<PdfBookmark, 'id' | 'createdAt'>) => void;
  removeBookmark: (id: string) => void;
  
  // Progress Resume
  saveProgress: (pdfUrl: string, progress: Partial<PdfProgress>) => void;
  getProgress: (pdfUrl: string) => PdfProgress | undefined;

  // Annotations
  setAnnotations: (annotations: PdfAnnotation[]) => void;
  addAnnotation: (annotation: Omit<PdfAnnotation, 'id' | 'createdAt'>) => void;
  removeAnnotation: (id: string) => void;
  clearPageAnnotations: (pdfUrl: string, pageNumber: number) => void;
}

export const usePdfStore = create<PdfState>((set, get) => {
  // Load bookmarks & progress from localStorage inside standard applet sandbox
  const initialBookmarks = (() => {
    try {
      const saved = localStorage.getItem('studyvibe_pdf_bookmarks');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  })();

  const initialProgress = (() => {
    try {
      const saved = localStorage.getItem('studyvibe_pdf_progress');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  })();

  const initialAnnotations = (() => {
    try {
      const saved = localStorage.getItem('studyvibe_pdf_annotations');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  })();

  return {
    activeTool: 'none',
    strokeColor: '#eab308', // default yellow highlighter color
    strokeWidth: 4,
    opacity: 0.8,
    zoom: 1.25,
    rotation: 0,
    currentPage: 1,
    totalPages: 1,
    searchQuery: '',
    isSidebarOpen: false,
    isFullscreen: false,

    bookmarks: initialBookmarks,
    annotations: initialAnnotations,
    progress: initialProgress,

    setActiveTool: (tool) => set({ activeTool: tool }),
    setStrokeColor: (color) => set({ strokeColor: color }),
    setStrokeWidth: (width) => set({ strokeWidth: width }),
    setOpacity: (opacity) => set({ opacity }),
    setZoom: (zoom) => set({ zoom }),
    setRotation: (rotation) => set({ rotation }),
    setCurrentPage: (currentPage) => set({ currentPage }),
    setTotalPages: (totalPages) => set({ totalPages }),
    setSearchQuery: (searchQuery) => set({ searchQuery }),
    toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
    setFullscreen: (isFullscreen) => set({ isFullscreen }),

    addBookmark: (bm) => {
      const newBM: PdfBookmark = {
        ...bm,
        id: 'bm_' + Date.now() + Math.random().toString(36).substr(2, 5),
        createdAt: Date.now()
      };
      set((state) => {
        const next = [...state.bookmarks, newBM];
        localStorage.setItem('studyvibe_pdf_bookmarks', JSON.stringify(next));
        return { bookmarks: next };
      });
    },

    removeBookmark: (id) => {
      set((state) => {
        const next = state.bookmarks.filter(b => b.id !== id);
        localStorage.setItem('studyvibe_pdf_bookmarks', JSON.stringify(next));
        return { bookmarks: next };
      });
    },

    saveProgress: (pdfUrl, prog) => {
      set((state) => {
        const currentProg = state.progress[pdfUrl] || {
          pdfUrl,
          lastPage: 1,
          zoomLevel: 1.25,
          rotation: 0,
          completedPercent: 0,
          updatedAt: Date.now()
        };
        const updatedProg: PdfProgress = {
          ...currentProg,
          ...prog,
          updatedAt: Date.now()
        };
        const next = {
          ...state.progress,
          [pdfUrl]: updatedProg
        };
        localStorage.setItem('studyvibe_pdf_progress', JSON.stringify(next));
        return { progress: next };
      });
    },

    getProgress: (pdfUrl) => {
      return get().progress[pdfUrl];
    },

    setAnnotations: (annotations) => {
      localStorage.setItem('studyvibe_pdf_annotations', JSON.stringify(annotations));
      set({ annotations });
    },

    addAnnotation: (ann) => {
      const newAnn: PdfAnnotation = {
        ...ann,
        id: 'ann_' + Date.now() + Math.random().toString(36).substr(2, 5),
        createdAt: Date.now()
      };
      set((state) => {
        const next = [...state.annotations, newAnn];
        localStorage.setItem('studyvibe_pdf_annotations', JSON.stringify(next));
        return { annotations: next };
      });
    },

    removeAnnotation: (id) => {
      set((state) => {
        const next = state.annotations.filter(a => a.id !== id);
        localStorage.setItem('studyvibe_pdf_annotations', JSON.stringify(next));
        return { annotations: next };
      });
    },

    clearPageAnnotations: (pdfUrl, pageNumber) => {
      set((state) => {
        const next = state.annotations.filter(a => !(a.pdfUrl === pdfUrl && a.pageNumber === pageNumber));
        localStorage.setItem('studyvibe_pdf_annotations', JSON.stringify(next));
        return { annotations: next };
      });
    }
  };
});
