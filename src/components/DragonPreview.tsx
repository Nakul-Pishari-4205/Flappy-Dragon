import { useEffect, useRef } from 'react';
import { DragonSkin, drawDragonSprite } from '../game/skins';

interface DragonPreviewProps {
  skin: DragonSkin;
  size?: 'sm' | 'md';
  animated?: boolean;
  locked?: boolean;
}

export function DragonPreview({
  skin,
  size = 'md',
  animated = true,
  locked = false,
}: DragonPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pixelSize = size === 'sm' ? 1.4 : 2.1;
  const width = size === 'sm' ? 40 : 64;
  const height = size === 'sm' ? 28 : 44;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let tick = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = locked ? 0.45 : 1;

      const wingFrame = animated ? Math.floor(tick / 8) % 4 : 1;
      const isBreathing = animated && !locked && tick % 100 > 72;

      if (isBreathing) {
        const mx = width / 2 + 21;
        const my = height / 2 + 1;
        ctx.fillStyle = skin.palette.fireOuter;
        ctx.fillRect(mx, my - 3, 9, 7);
        ctx.fillStyle = skin.palette.fireMid;
        ctx.fillRect(mx + 2, my - 2, 6, 5);
        ctx.fillStyle = skin.palette.fireCore;
        ctx.fillRect(mx + 1, my - 1, 3, 3);
      }

      drawDragonSprite(
        ctx,
        width / 2 - (size === 'md' ? 3 : 0),
        height / 2,
        pixelSize,
        skin,
        wingFrame,
        isBreathing,
        0,
        false,
        tick * 0.12
      );

      if (animated) {
        tick += 1;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [skin, animated, locked, width, height, pixelSize, size]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      className="pixelated shrink-0"
      aria-hidden="true"
    />
  );
}
