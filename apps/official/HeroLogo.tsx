import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';

const desktopMotionQuery =
  '(min-width: 768px) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)';
const turnDuration = 16_000;

const styles = stylex.create({
  asset: {
    display: 'block',
    height: '100%',
    inset: 0,
    objectFit: 'contain',
    position: 'absolute',
    transform: 'scale(1.3)',
    transformOrigin: '50% 43%',
    width: '100%',
  },
  hidden: { opacity: 0 },
  stage: {
    alignSelf: 'center',
    aspectRatio: '1',
    gridRow: { [media.tablet]: '1' },
    isolation: 'isolate',
    justifySelf: 'center',
    maxWidth: {
      default: 'min(2000rem, 2000dvh)',
      [media.tablet]: 'min(27rem, 38dvh)',
      [media.mobile]: 'min(23rem, 38dvh)',
    },
    overflow: 'clip',
    pointerEvents: 'none',
    position: 'relative',
    width: '100%',
  },
  shadow: {
    backgroundImage: 'radial-gradient(ellipse, rgb(50 42 88 / 25%), transparent 69%)',
    bottom: '8%',
    height: '17%',
    left: '13%',
    position: 'absolute',
    width: '74%',
  },
});

const startLogoAnimation = (
  canvas: HTMLCanvasElement,
  poster: HTMLImageElement,
  setHasScene: (ready: boolean) => void,
) => {
  let disposed = false;
  let paintFrame = 0;
  let requested = false;
  let visible = false;
  let updatePlayback: (() => void) | undefined;
  let disposeScene: (() => void) | undefined;

  const dispose = () => {
    disposed = true;
    cancelAnimationFrame(paintFrame);
    visibility.disconnect();
    disposeScene?.();
    disposeScene = undefined;
  };

  const loadScene = async () => {
    try {
      const { createLogoScene, logoRotation } = await import('./logoScene');
      if (disposed) return;
      const scene = createLogoScene(canvas);
      let frame = 0;
      let lastFrame: number | undefined;
      let turn = 0;

      const draw = (now: number) => {
        turn = (turn + (now - (lastFrame ?? now)) / turnDuration) % 1;
        lastFrame = now;
        scene.draw(logoRotation(turn));
        frame = requestAnimationFrame(draw);
      };

      const stop = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        lastFrame = undefined;
      };

      const syncPlayback = () => {
        if (!visible || document.hidden) stop();
        else if (!frame) frame = requestAnimationFrame(draw);
      };

      const resizeScene = () => {
        const { height, width } = canvas.getBoundingClientRect();
        if (!height || !width) return;
        scene.resize(width, height);
        scene.draw(logoRotation(turn));
      };

      const loseContext = () => {
        setHasScene(false);
        dispose();
      };

      const resize = new ResizeObserver(resizeScene);
      disposeScene = () => {
        canvas.removeEventListener('webglcontextlost', loseContext);
        document.removeEventListener('visibilitychange', syncPlayback);
        resize.disconnect();
        stop();
        scene.dispose();
      };
      updatePlayback = syncPlayback;
      canvas.addEventListener('webglcontextlost', loseContext);
      document.addEventListener('visibilitychange', syncPlayback);
      resize.observe(canvas);
      resizeScene();
      syncPlayback();
      setHasScene(true);
    } catch {
      if (!disposed) dispose();
    }
  };

  const visibility = new IntersectionObserver(([entry]) => {
    if (disposed) return;
    visible = entry?.isIntersecting ?? false;
    if (visible && !requested) {
      requested = true;
      void loadScene();
    }
    updatePlayback?.();
  });

  // Give the decoded poster a frame on screen before requesting Three.js.
  const afterPoster = () => {
    if (disposed) return;
    paintFrame = requestAnimationFrame(() => {
      paintFrame = requestAnimationFrame(() => visibility.observe(canvas));
    });
  };
  void poster.decode().then(afterPoster, afterPoster);

  return dispose;
};

export const HeroLogo = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const posterRef = useRef<HTMLImageElement>(null);
  const [hasScene, setHasScene] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const poster = posterRef.current;
    if (!canvas || !poster) return;

    const motion = matchMedia(desktopMotionQuery);
    let stopAnimation: (() => void) | undefined;
    const updateMotion = () => {
      if (motion.matches) {
        stopAnimation ??= startLogoAnimation(canvas, poster, setHasScene);
      } else {
        stopAnimation?.();
        stopAnimation = undefined;
        setHasScene(false);
      }
    };
    updateMotion();
    motion.addEventListener('change', updateMotion);
    return () => {
      motion.removeEventListener('change', updateMotion);
      stopAnimation?.();
    };
  }, []);

  return (
    <div {...stylex.props(styles.stage)} aria-hidden>
      <div {...stylex.props(styles.shadow)} />
      <img
        {...stylex.props(styles.asset, hasScene && styles.hidden)}
        alt=""
        fetchPriority="high"
        height={2048}
        ref={posterRef}
        src="/evidentia-logo-3d.webp"
        width={2048}
      />
      <canvas {...stylex.props(styles.asset, !hasScene && styles.hidden)} ref={canvasRef} />
    </div>
  );
};
