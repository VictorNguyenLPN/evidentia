import { media } from '@lobehub/ui/stylex/media.stylex';
import * as stylex from '@stylexjs/stylex';
import { useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';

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

export const HeroLogo = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const reducedMotion = useReducedMotion();
  const [hasScene, setHasScene] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reducedMotion) return;

    let disposed = false;
    let cleanUp: (() => void) | undefined;
    let resizeScene: (() => void) | undefined;
    const resize = new ResizeObserver(() => resizeScene?.());
    resize.observe(canvas);

    void import('./logoScene')
      .then(({ createLogoScene, logoRotation }) => {
        if (disposed) return;
        const scene = createLogoScene(canvas);
        let frame = 0;
        let started: number | undefined;
        let turn = 0;

        const draw = (now: number) => {
          started ??= now;
          turn = ((now - started) % turnDuration) / turnDuration;
          scene.draw(logoRotation(turn));
          frame = requestAnimationFrame(draw);
        };

        const stop = () => {
          cancelAnimationFrame(frame);
          frame = 0;
        };

        const visibility = new IntersectionObserver(([entry]) => {
          if (!entry?.isIntersecting) stop();
          else if (!frame) frame = requestAnimationFrame(draw);
        });

        resizeScene = () => {
          const { height, width } = canvas.getBoundingClientRect();
          if (!height || !width) return;
          scene.resize(width, height);
          scene.draw(logoRotation(turn));
        };

        const loseContext = () => {
          setHasScene(false);
          resize.disconnect();
          visibility.disconnect();
          stop();
        };

        canvas.addEventListener('webglcontextlost', loseContext);
        resizeScene();
        visibility.observe(canvas);
        setHasScene(true);
        cleanUp = () => {
          canvas.removeEventListener('webglcontextlost', loseContext);
          visibility.disconnect();
          stop();
          scene.dispose();
        };
      })
      .catch(() => {
        if (!disposed) setHasScene(false);
      });

    return () => {
      disposed = true;
      resize.disconnect();
      cleanUp?.();
    };
  }, [reducedMotion]);

  const showScene = hasScene && !reducedMotion;

  return (
    <div {...stylex.props(styles.stage)} aria-hidden>
      <div {...stylex.props(styles.shadow)} />
      <img
        {...stylex.props(styles.asset, showScene && styles.hidden)}
        alt=""
        height={2048}
        src="/evidentia-logo-3d.webp"
        width={2048}
      />
      <canvas {...stylex.props(styles.asset, !showScene && styles.hidden)} ref={canvasRef} />
    </div>
  );
};
