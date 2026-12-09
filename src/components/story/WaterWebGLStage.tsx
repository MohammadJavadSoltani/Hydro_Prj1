import { useEffect, useRef } from 'react';
import { generateClassicalWaterPlate } from '../../utils/classicalWaterScenes';

interface WaterWebGLStageProps {
  sceneIndex: number;
  defaultImageUrls: string[];
  defaultVideoUrls: string[];
  constellationStrength: number;
  onTransitionStateChange?: (isTransitioning: boolean) => void;
}

const VERTEX_SHADER_SRC = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

/**
 * Classical Water Cinema WebGL Stage Fragment Shader
 * - Streams live 1080p looping chapter videos with painting poster frames
 * - Subtle mouse parallax + delicate atmospheric polish while preserving real video framing
 * - 45-degree lithograph halftone dot screen + scattered square pixel-mosaic dissolve on chapter change
 */
const FRAGMENT_SHADER_SRC = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uTexFrom;
uniform sampler2D uTexTo;
uniform vec2 uResolution;
uniform float uTime;
uniform float uTransition;
uniform vec2 uParallax;
uniform float uConstellation;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 coverUv(vec2 uv, vec2 res, float zoom, vec2 drift) {
  float screenAspect = res.x / max(1.0, res.y);
  float texAspect = 16.0 / 9.0;
  vec2 centered = uv - 0.5;
  if (screenAspect > texAspect) {
    centered.y *= texAspect / screenAspect;
  } else {
    centered.x *= screenAspect / texAspect;
  }
  centered /= zoom;
  centered += drift;
  vec2 outUv = centered + 0.5;
  outUv.y = 1.0 - outUv.y;
  return clamp(outUv, 0.002, 0.998);
}

vec3 halftoneGrade(vec3 col, vec2 fragCoord, float intensity) {
  float angle = 0.785398; // 45 deg classic lithograph halftone screen
  mat2 rot = mat2(cos(angle), -sin(angle), sin(angle), cos(angle));
  float cellSize = mix(11.0, 8.5, intensity);
  vec2 grid = rot * fragCoord / cellSize;
  vec2 gv = fract(grid) - 0.5;
  float dist = length(gv);

  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float dotRadius = sqrt(clamp(1.0 - lum * 0.88, 0.08, 0.96)) * 0.54;
  float dotMask = smoothstep(dotRadius + 0.05, dotRadius - 0.05, dist);

  // Classical ultramarine-ivory lithograph halftone ink
  vec3 paperTone = mix(vec3(0.92, 0.96, 1.0), col * 1.22, 0.28);
  vec3 inkTone = mix(vec3(0.06, 0.14, 0.36), col * 0.52, 0.35);
  vec3 screened = mix(paperTone, inkTone, dotMask);
  return mix(col, screened, intensity);
}

void main() {
  vec2 fragCoord = vUv * uResolution;
  float t = clamp(uTransition, 0.0, 1.0);
  float midPulse = sin(t * 3.14159265);

  // Gentle mouse parallax while preserving full 1080p cinematic framing
  vec2 driftFrom = uParallax * 0.010;
  vec2 driftTo = uParallax * 0.010;
  float zoomFrom = 1.022 + t * 0.035;
  float zoomTo = 1.055 - t * 0.033;

  // Dual-scale square pixel-mosaic dissolve during transition
  float mosaicStrength = smoothstep(0.04, 0.42, midPulse);
  float coarseCols = mix(56.0, 22.0, mosaicStrength);
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 tileGrid = vec2(coarseCols, coarseCols / max(0.5, aspect));
  vec2 tileId = floor(vUv * tileGrid);
  vec2 tileUv = (tileId + 0.5) / tileGrid;

  float tileRand = hash21(tileId + 5.1);
  float sweepWave = (tileUv.x * 0.32 + (1.0 - tileUv.y) * 0.22);
  float revealThreshold = clamp(sweepWave + tileRand * 0.48, 0.04, 0.96);

  vec2 qUvFrom = coverUv(mix(vUv, tileUv, mosaicStrength * 0.85), uResolution, zoomFrom, driftFrom);
  vec2 qUvTo = coverUv(mix(vUv, tileUv, mosaicStrength * 0.85), uResolution, zoomTo, driftTo);

  vec3 colFrom = texture2D(uTexFrom, qUvFrom).rgb;
  vec3 colTo = texture2D(uTexTo, qUvTo).rgb;

  // Apply crisp 45° halftone dot screen during the dissolve crest
  float halftoneAmt = smoothstep(0.03, 0.36, midPulse) * 0.95;
  colFrom = halftoneGrade(colFrom, fragCoord, halftoneAmt);
  colTo = halftoneGrade(colTo, fragCoord, halftoneAmt * 0.90);

  // Tile-by-tile mosaic dissolve switch
  float tileSwitch = smoothstep(revealThreshold - 0.05, revealThreshold + 0.05, t * 1.12 - 0.05);
  vec3 color = mix(colFrom, colTo, tileSwitch);

  // Bright mosaic tile glint right along the active transition frontier
  float frontier = 1.0 - abs(tileSwitch * 2.0 - 1.0);
  float scatterMask = step(0.62, hash21(tileId + 17.3)) * midPulse;
  float tileBorder = max(
    step(0.90, fract(vUv.x * tileGrid.x)),
    step(0.90, fract(vUv.y * tileGrid.y))
  );
  color = mix(color, vec3(0.88, 0.95, 1.0), frontier * (0.28 + tileBorder * 0.36) * midPulse);
  color += vec3(0.16, 0.34, 0.60) * scatterMask * tileBorder * 0.42;

  // Subtle celestial starlight breath in Scene 5
  if (uConstellation > 0.05) {
    float centerGlow = exp(-length((vUv - vec2(0.52, 0.52)) * vec2(aspect, 1.0)) * 2.4);
    float pulse = 0.85 + 0.15 * sin(uTime * 1.1);
    color += vec3(0.05, 0.09, 0.16) * centerGlow * uConstellation * pulse;
  }

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createTextureFromSource(
  gl: WebGLRenderingContext,
  source: HTMLCanvasElement | HTMLImageElement | HTMLVideoElement
): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  return tex;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

export function WaterWebGLStage({
  sceneIndex,
  defaultImageUrls,
  defaultVideoUrls,
  constellationStrength,
  onTransitionStateChange,
}: WaterWebGLStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const targetSceneRef = useRef(sceneIndex);
  const currentSceneRef = useRef(sceneIndex);
  const fromSceneRef = useRef(sceneIndex);
  const transitionProgressRef = useRef<number>(1.0);
  const lastFrameMsRef = useRef<number>(0);
  const constellationTargetRef = useRef(constellationStrength);
  const constellationCurrentRef = useRef(constellationStrength);
  const parallaxTargetRef = useRef({ x: 0, y: 0 });
  const parallaxCurrentRef = useRef({ x: 0, y: 0 });
  const onTransitionCbRef = useRef(onTransitionStateChange);
  const syncVideoPlaybackRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    onTransitionCbRef.current = onTransitionStateChange;
  }, [onTransitionStateChange]);

  useEffect(() => {
    constellationTargetRef.current = constellationStrength;
  }, [constellationStrength]);

  useEffect(() => {
    if (sceneIndex !== targetSceneRef.current) {
      fromSceneRef.current = currentSceneRef.current;
      targetSceneRef.current = sceneIndex;
      transitionProgressRef.current = 0.0;
      lastFrameMsRef.current = performance.now();
      onTransitionCbRef.current?.(true);
      syncVideoPlaybackRef.current?.();
    }
  }, [sceneIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const sceneCount = defaultImageUrls.length;

    const gl2 = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    const gl: WebGLRenderingContext | WebGL2RenderingContext | null =
      gl2 || canvas.getContext('webgl', { antialias: false, alpha: false });

    // Instant fallback canvas plates while posters/videos decode
    const fallbackPlates: HTMLCanvasElement[] = Array.from({ length: sceneCount }, (_, idx) =>
      generateClassicalWaterPlate(idx)
    );

    if (!gl) {
      const ctx2d = canvas.getContext('2d');
      if (ctx2d) {
        canvas.width = 1280;
        canvas.height = 720;
        ctx2d.drawImage(fallbackPlates[sceneIndex] ?? fallbackPlates[0], 0, 0);
      }
      return;
    }

    const isSoftwareGl = detectSoftwareWebGL(gl);
    const maxDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    gl.useProgram(program);

    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTexFrom = gl.getUniformLocation(program, 'uTexFrom');
    const uTexTo = gl.getUniformLocation(program, 'uTexTo');
    const uResolution = gl.getUniformLocation(program, 'uResolution');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uTransition = gl.getUniformLocation(program, 'uTransition');
    const uParallax = gl.getUniformLocation(program, 'uParallax');
    const uConstellation = gl.getUniformLocation(program, 'uConstellation');

    const textures: (WebGLTexture | null)[] = fallbackPlates.map((plate) => createTextureFromSource(gl, plate));
    const videoElements: (HTMLVideoElement | null)[] = Array(sceneCount).fill(null);
    let disposed = false;

    // Preload all 5 classical paintings as instant first-frame poster textures
    defaultImageUrls.forEach((url, idx) => {
      if (!url) return;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (disposed) return;
        const vid = videoElements[idx];
        // Upload painting poster only if video hasn't produced frames yet
        if (!vid || vid.readyState < 2) {
          const tex = textures[idx];
          if (tex) {
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          }
        }
      };
      img.src = url;
    });

    // Create looping video elements for all 5 bundled 1080p scenes
    const syncVideoPlayback = () => {
      if (disposed) return;
      const activeSet = new Set([fromSceneRef.current, targetSceneRef.current]);
      videoElements.forEach((vid, idx) => {
        if (!vid) return;
        if (activeSet.has(idx)) {
          if (vid.preload !== 'auto') {
            vid.preload = 'auto';
          }
          if (vid.paused) {
            vid.play().catch(() => {});
          }
        } else if (!vid.paused) {
          vid.pause();
        }
      });
    };

    syncVideoPlaybackRef.current = syncVideoPlayback;

    defaultVideoUrls.forEach((videoUrl, idx) => {
      if (!videoUrl) return;
      const video = document.createElement('video');
      video.src = videoUrl;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('loop', '');
      video.crossOrigin = 'anonymous';
      video.preload = idx === targetSceneRef.current || idx === (targetSceneRef.current + 1) % sceneCount ? 'auto' : 'metadata';
      video.addEventListener('loadeddata', () => {
        if (disposed) return;
        const tex = textures[idx];
        if (tex && video.readyState >= 2) {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        }
        if (idx === targetSceneRef.current || idx === fromSceneRef.current) {
          video.play().catch(() => {});
        }
      });
      videoElements[idx] = video;
    });

    syncVideoPlayback();

    // Ensure autoplay starts on first user gesture if a browser paused initial play()
    const resumeActiveVideos = () => {
      syncVideoPlayback();
    };
    window.addEventListener('pointerdown', resumeActiveVideos, { passive: true, once: true });
    window.addEventListener('keydown', resumeActiveVideos, { passive: true, once: true });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width * maxDpr));
      const h = Math.max(1, Math.floor(rect.height * maxDpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };

    resize();
    window.addEventListener('resize', resize);

    const handlePointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      parallaxTargetRef.current = { x: nx, y: ny };
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let rafId = 0;
    let timerId = 0;
    const startTime = performance.now();
    const TRANSITION_MS = 1150;

    const afterDraw = (next: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(next);
        return;
      }
      if (gl2) {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          if (!sync || gl2.clientWaitSync(sync, 0, 0) !== gl2.TIMEOUT_EXPIRED) {
            if (sync) gl2.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!disposed) rafId = requestAnimationFrame(next);
            }, 24);
          } else {
            timerId = window.setTimeout(poll, 8);
          }
        };
        poll();
      } else {
        gl.finish();
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(next);
        }, 28);
      }
    };

    const renderFrame = () => {
      if (disposed) return;
      if (document.hidden) {
        timerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(renderFrame);
        }, 250);
        return;
      }

      // Stream active video frames directly into WebGL textures
      const activeIndices = new Set([fromSceneRef.current, targetSceneRef.current]);
      let targetVideoReady = false;
      activeIndices.forEach((idx) => {
        const vid = videoElements[idx];
        const tex = textures[idx];
        if (vid && tex && vid.readyState >= 2) {
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, vid);
          if (idx === targetSceneRef.current) {
            targetVideoReady = true;
          }
        }
      });

      const activeVid = videoElements[targetSceneRef.current];
      canvas.dataset.sceneIndex = String(targetSceneRef.current);
      canvas.dataset.videoReady = targetVideoReady ? '1' : '0';
      canvas.dataset.videoPlaying = activeVid && !activeVid.paused && activeVid.readyState >= 2 ? '1' : '0';

      const now = performance.now();
      const dtMs = lastFrameMsRef.current > 0 ? Math.max(0, now - lastFrameMsRef.current) : 16;
      lastFrameMsRef.current = now;
      const elapsedSec = (now - startTime) * 0.001;

      let transProgress = 1.0;
      if (transitionProgressRef.current < 1.0) {
        const step = Math.min(0.16, Math.max(0.014, dtMs / TRANSITION_MS));
        const nextRaw = Math.min(1.0, transitionProgressRef.current + step);
        transitionProgressRef.current = nextRaw;
        if (nextRaw >= 1.0) {
          transProgress = 1.0;
          currentSceneRef.current = targetSceneRef.current;
          fromSceneRef.current = targetSceneRef.current;
          onTransitionCbRef.current?.(false);
          // Pause the previous chapter's video once the dissolve completes
          syncVideoPlayback();
        } else {
          transProgress =
            nextRaw < 0.5 ? 4 * nextRaw * nextRaw * nextRaw : 1 - Math.pow(-2 * nextRaw + 2, 3) / 2;
        }
      }

      parallaxCurrentRef.current.x += (parallaxTargetRef.current.x - parallaxCurrentRef.current.x) * 0.06;
      parallaxCurrentRef.current.y += (parallaxTargetRef.current.y - parallaxCurrentRef.current.y) * 0.06;
      constellationCurrentRef.current += (constellationTargetRef.current - constellationCurrentRef.current) * 0.07;

      const fromTex = textures[fromSceneRef.current] ?? textures[0];
      const toTex = textures[targetSceneRef.current] ?? textures[0];

      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fromTex);
      gl.uniform1i(uTexFrom, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, toTex);
      gl.uniform1i(uTexTo, 1);

      gl.uniform2f(uResolution, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsedSec);
      gl.uniform1f(uTransition, transProgress);
      gl.uniform2f(uParallax, parallaxCurrentRef.current.x, parallaxCurrentRef.current.y);
      gl.uniform1f(uConstellation, constellationCurrentRef.current);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      afterDraw(renderFrame);
    };

    renderFrame();

    return () => {
      disposed = true;
      syncVideoPlaybackRef.current = null;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', resumeActiveVideos);
      window.removeEventListener('keydown', resumeActiveVideos);
      videoElements.forEach((v) => {
        if (!v) return;
        v.pause();
        v.removeAttribute('src');
        v.load();
      });
      textures.forEach((tex) => {
        if (tex) gl.deleteTexture(tex);
      });
      gl.deleteBuffer(quadBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [defaultImageUrls, defaultVideoUrls]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="water-webgl-stage"
      aria-label="Interactive WebGL classical water cinema stage"
      className="absolute inset-0 w-full h-full block"
    />
  );
}
