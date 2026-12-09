import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Plus,
} from 'lucide-react';
import { LabModuleId, STORY_SCENES } from '../../data/storyScenes';
import { KNTU_LOGO_URL } from '../Header';
import { WaterWebGLStage } from './WaterWebGLStage';

interface CinematicWaterStoryProps {
  onEnterLab: (moduleId?: LabModuleId) => void;
}

/** Crisp 4-point classical diamond star motif matching architectural grid intersections */
function DiamondStar({ className = 'w-2.5 h-2.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M8 0 L9.6 6.4 L16 8 L9.6 9.6 L8 16 L6.4 9.6 L0 8 L6.4 6.4 Z" />
    </svg>
  );
}

/**
 * Water Droplet + KNTU Octagonal Star Constellation Overlay
 * Harmonized with the gilded celestial fresco painting on Chapter 5.
 */
function WaterConstellationOverlay({ visible }: { visible: boolean }) {
  const dropletNodes: [number, number][] = [
    [300, 44],
    [354, 128],
    [402, 214],
    [412, 294],
    [364, 366],
    [300, 392],
    [236, 366],
    [188, 294],
    [198, 214],
    [246, 128],
  ];

  const starNodes: [number, number][] = Array.from({ length: 8 }, (_, idx) => {
    const a = (idx * Math.PI) / 4 - Math.PI / 2;
    const r = idx % 2 === 0 ? 78 : 54;
    return [300 + Math.cos(a) * r, 256 + Math.sin(a) * r];
  });

  const extraEdges: [[number, number], [number, number]][] = [
    [dropletNodes[0], starNodes[0]],
    [dropletNodes[2], starNodes[2]],
    [dropletNodes[5], starNodes[4]],
    [dropletNodes[8], starNodes[6]],
    [starNodes[0], starNodes[3]],
    [starNodes[3], starNodes[6]],
    [starNodes[6], starNodes[1]],
    [starNodes[1], starNodes[4]],
    [starNodes[4], starNodes[7]],
    [starNodes[7], starNodes[2]],
    [starNodes[2], starNodes[5]],
    [starNodes[5], starNodes[0]],
  ];

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-1000 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <svg
        viewBox="0 0 600 440"
        className="w-[min(64vw,430px)] h-auto -translate-y-24 md:-translate-y-14 md:translate-x-28 lg:translate-x-36 drop-shadow-[0_0_22px_rgba(248,232,184,0.45)]"
      >
        <defs>
          <radialGradient id="constellationGlow" cx="50%" cy="56%" r="48%">
            <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.22" />
            <stop offset="55%" stopColor="#93C5FD" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#1E3A8A" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="300" cy="245" r="198" fill="url(#constellationGlow)" />

        <circle
          cx="300"
          cy="256"
          r="142"
          fill="none"
          stroke="rgba(245,222,168,0.34)"
          strokeWidth="1"
          strokeDasharray="3 6"
        />

        <polygon
          points={dropletNodes.map((p) => p.join(',')).join(' ')}
          fill="rgba(224,242,254,0.04)"
          stroke="rgba(254,243,199,0.78)"
          strokeWidth="1.35"
        />

        <polygon
          points={starNodes.map((p) => p.join(',')).join(' ')}
          fill="rgba(255,255,255,0.06)"
          stroke="rgba(255,255,255,0.88)"
          strokeWidth="1.2"
        />

        {extraEdges.map(([p1, p2], idx) => (
          <line
            key={idx}
            x1={p1[0]}
            y1={p1[1]}
            x2={p2[0]}
            y2={p2[1]}
            stroke="rgba(224,242,254,0.46)"
            strokeWidth="0.9"
          />
        ))}

        {[...dropletNodes, ...starNodes, [300, 256] as [number, number]].map(([x, y], idx) => {
          const isMajor = idx === 0 || idx === 5 || idx === dropletNodes.length + starNodes.length;
          const r = isMajor ? 4.3 : 2.6;
          return (
            <g key={idx} transform={`translate(${x}, ${y})`}>
              <circle r={r * 2.6} fill="rgba(254,243,199,0.32)" />
              <circle r={r} fill="#FFFFFF" />
              {isMajor && (
                <path
                  d="M0 -14 L1.5 -1.5 L14 0 L1.5 1.5 L0 14 L-1.5 1.5 L-14 0 L-1.5 -1.5 Z"
                  fill="rgba(255,250,235,0.92)"
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function CinematicWaterStory({ onEnterLab }: CinematicWaterStoryProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  const wheelLockRef = useRef(0);
  const defaultImageUrls = useMemo(() => STORY_SCENES.map((s) => s.defaultImageUrl), []);
  const defaultVideoUrls = useMemo(() => STORY_SCENES.map((s) => s.defaultVideoUrl), []);
  const currentScene = STORY_SCENES[sceneIndex];

  const goToScene = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(STORY_SCENES.length - 1, nextIdx));
    setSceneIndex((prev) => (prev === clamped ? prev : clamped));
  }, []);

  const stepScene = useCallback((delta: number) => {
    setSceneIndex((prev) => {
      const next = prev + delta;
      if (next < 0) return STORY_SCENES.length - 1;
      if (next >= STORY_SCENES.length) return 0;
      return next;
    });
  }, []);

  // Optional auto-journey cinematic playback (dissolves every 6.5s)
  useEffect(() => {
    if (!isAutoPlaying) return;
    const id = window.setInterval(() => {
      stepScene(1);
    }, 6500);
    return () => clearInterval(id);
  }, [isAutoPlaying, stepScene]);

  // Wheel & keyboard camera journey controls
  useEffect(() => {
    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 18) return;
      const now = performance.now();
      if (now - wheelLockRef.current < 900) return;
      wheelLockRef.current = now;
      setIsAutoPlaying(false);
      if (e.deltaY > 0) {
        setSceneIndex((prev) => Math.min(STORY_SCENES.length - 1, prev + 1));
      } else {
        setSceneIndex((prev) => Math.max(0, prev - 1));
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        setIsAutoPlaying(false);
        stepScene(1);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setIsAutoPlaying(false);
        stepScene(-1);
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [stepScene]);

  return (
    <div className="relative w-full h-screen min-h-[640px] overflow-hidden bg-[#0E1E4A] text-white select-none">
      {/* Live WebGL Classical Painting / Video + Halftone-Mosaic Dissolve Stage */}
      <WaterWebGLStage
        sceneIndex={sceneIndex}
        defaultImageUrls={defaultImageUrls}
        defaultVideoUrls={defaultVideoUrls}
        constellationStrength={currentScene.constellationStrength}
        onTransitionStateChange={setIsTransitioning}
      />

      {/* Calibrated Editorial Contrast Scrim (zero backdrop-filter over WebGL) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(8,16,38,0.56) 0%, rgba(8,16,38,0.06) 26%, rgba(8,16,38,0.08) 54%, rgba(7,14,34,0.82) 100%), radial-gradient(ellipse 70% 60% at 18% 88%, rgba(7,14,34,0.68) 0%, rgba(7,14,34,0) 75%)',
        }}
      />

      {/* Chapter 5 Water-Droplet & KNTU Octagonal Star Constellation */}
      <WaterConstellationOverlay visible={sceneIndex === STORY_SCENES.length - 1} />

      {/* Architectural Hairline Frame + 4-Point Diamond Intersections */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 sm:inset-5 border border-white/28"
      >
        <DiamondStar className="w-3 h-3 text-white/90 absolute -top-1.5 -left-1.5" />
        <DiamondStar className="w-3 h-3 text-white/90 absolute -top-1.5 -right-1.5" />
        <DiamondStar className="w-3 h-3 text-white/90 absolute -bottom-1.5 -left-1.5" />
        <DiamondStar className="w-3 h-3 text-white/90 absolute -bottom-1.5 -right-1.5" />
      </div>

      {/* Top Story Navigation Bar (Strict 3-Zone Top Bar Contract) */}
      <header className="relative z-20 px-5 sm:px-10 pt-5 sm:pt-8 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 shrink-0">
          {!logoFailed ? (
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md bg-white/95 p-1 flex items-center justify-center shrink-0">
              <img
                src={KNTU_LOGO_URL}
                alt="KNTU Official Crest"
                onError={() => setLogoFailed(true)}
                className="h-full w-full object-contain"
              />
            </div>
          ) : (
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-md bg-white text-[#1E2A78] font-bold text-xs flex items-center justify-center shrink-0">
              KNTU
            </div>
          )}
          <div className="leading-tight whitespace-nowrap">
            <div className="text-xs sm:text-sm font-semibold tracking-[0.12em] uppercase text-white">
              <span className="sm:hidden">KNTU</span>
              <span className="hidden sm:inline">KNTU HydroLab</span>
            </div>
            <div className="text-[11px] text-white/80 hidden sm:block">
              K. N. Toosi University of Technology
            </div>
          </div>
        </div>

        {/* Zone 2: Clean Story Navigation */}
        <nav
          aria-label="Story navigation"
          className="hidden lg:flex items-center gap-7 text-xs font-medium tracking-[0.12em] uppercase text-white/90"
        >
          <button
            type="button"
            onClick={() => {
              setIsAutoPlaying(false);
              goToScene(0);
            }}
            className={`hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
              sceneIndex === 0 ? 'text-white underline underline-offset-8' : ''
            }`}
          >
            The Source
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAutoPlaying(false);
              goToScene(2);
            }}
            className={`hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
              sceneIndex === 2 ? 'text-white underline underline-offset-8' : ''
            }`}
          >
            Watershed
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAutoPlaying(false);
              goToScene(3);
            }}
            className={`hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
              sceneIndex === 3 ? 'text-white underline underline-offset-8' : ''
            }`}
          >
            Hydraulics
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAutoPlaying(false);
              goToScene(4);
            }}
            className={`hover:text-white transition-colors cursor-pointer whitespace-nowrap ${
              sceneIndex === 4 ? 'text-white underline underline-offset-8' : ''
            }`}
          >
            Constellation
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onEnterLab('runoff')}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium bg-[#0B1536] hover:bg-[#1E2A78] text-white border border-white/40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="sm:hidden">Open Lab</span>
            <span className="hidden sm:inline">Enter Engineering Lab</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Left Vertical Chapter Progress Rail */}
      <aside
        aria-label="Story chapters"
        className="hidden md:flex flex-col justify-center gap-4 absolute left-8 lg:left-11 top-1/2 -translate-y-1/2 z-20"
      >
        <div className="w-px h-9 bg-white/35 ml-1.5" aria-hidden="true" />
        {STORY_SCENES.map((scene, idx) => {
          const active = idx === sceneIndex;
          return (
            <button
              key={scene.id}
              type="button"
              onClick={() => {
                setIsAutoPlaying(false);
                goToScene(idx);
              }}
              className="group flex items-center gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-white rounded"
            >
              <span className="w-3.5 flex items-center justify-center shrink-0">
                {active ? (
                  <DiamondStar className="w-3.5 h-3.5 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-white/55 group-hover:bg-white transition-colors" />
                )}
              </span>
              <span
                className={`text-[11px] font-mono tracking-[0.14em] uppercase transition-colors drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] ${
                  active ? 'text-white font-semibold' : 'text-white/70 group-hover:text-white'
                }`}
              >
                {scene.indexLabel} · {scene.railLabel}
              </span>
            </button>
          );
        })}
        <div className="w-px h-9 bg-white/35 ml-1.5" aria-hidden="true" />
      </aside>

      {/* Editorial Foreground Content */}
      <main className="relative z-10 h-[calc(100%-96px)] flex flex-col justify-end pb-9 sm:pb-12 px-6 sm:px-12 md:pl-52 lg:pl-60 pr-6 sm:pr-12">
        <div className="max-w-xl space-y-3">
          <div className="text-[11px] font-mono tracking-[0.18em] uppercase text-amber-100/95">
            {currentScene.kicker}
          </div>

          <h1
            className={`font-editorial text-4xl sm:text-5xl lg:text-[62px] leading-[1.03] font-normal tracking-tight text-white drop-shadow-[0_2px_16px_rgba(0,0,0,0.45)] transition-opacity duration-500 ${
              isTransitioning ? 'opacity-70' : 'opacity-100'
            }`}
          >
            {currentScene.titleRegular}{' '}
            <span className="italic font-normal text-amber-50">{currentScene.titleItalic}</span>
          </h1>

          <p className="text-sm sm:text-[15px] text-white/90 max-w-lg leading-relaxed">
            {currentScene.description}
          </p>

          <div className="font-mono text-xs text-sky-100/95 tracking-wide">
            {currentScene.equationPreview}
          </div>

          <div className="pt-1.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onEnterLab(currentScene.targetModule)}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 text-sm font-medium bg-[#0B1536] hover:bg-[#1E2A78] text-white border border-white/45 rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{currentScene.moduleCtaLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsAutoPlaying(false);
                stepScene(1);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium bg-[#152B60] hover:bg-[#1E3F85] text-white border border-white/30 rounded-md transition-colors cursor-pointer"
            >
              <span>
                {sceneIndex < STORY_SCENES.length - 1 ? 'Dissolve to Next Scene' : 'Restart Journey'}
              </span>
              <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Bottom-Right Subtle Step & Auto-Journey Controls */}
        <div className="mt-5 sm:mt-0 sm:absolute sm:right-10 sm:bottom-11 flex items-center justify-between sm:justify-end gap-3">
          <span className="font-mono text-xs tracking-[0.16em] text-white/85 tabular-nums">
            {currentScene.indexLabel} / 0{STORY_SCENES.length} · SCROLL OR CLICK
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsAutoPlaying((v) => !v)}
              aria-label={isAutoPlaying ? 'Pause automatic camera journey' : 'Play automatic camera journey'}
              title={isAutoPlaying ? 'Pause Auto-Journey' : 'Play Auto-Journey'}
              className={`h-9 px-2.5 rounded-md border flex items-center gap-1.5 text-xs font-mono cursor-pointer transition-colors ${
                isAutoPlaying
                  ? 'bg-amber-500/90 text-slate-950 border-amber-300 font-semibold'
                  : 'bg-[#0B1536] hover:bg-[#1E2A78] text-white border-white/35'
              }`}
            >
              {isAutoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isAutoPlaying ? 'Playing' : 'Auto'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsAutoPlaying(false);
                stepScene(-1);
              }}
              aria-label="Previous painting chapter"
              className="h-9 w-9 rounded-md bg-[#0B1536] hover:bg-[#1E2A78] border border-white/35 flex items-center justify-center text-white cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsAutoPlaying(false);
                stepScene(1);
              }}
              aria-label="Next painting chapter"
              className="h-9 w-9 rounded-md bg-[#0B1536] hover:bg-[#1E2A78] border border-white/35 flex items-center justify-center text-white cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
