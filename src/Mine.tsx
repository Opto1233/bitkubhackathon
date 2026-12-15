import Phaser from 'phaser';
import { useRef, useEffect } from 'react';
import { bitkubOre, region, width, type Mine, type Dir } from '../shared';
import { miner, tile, lantern, backdrop, random } from './art';

function bitmap(w: number, h: number, render: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  render(canvas.getContext('2d')!);
  return canvas;
}
type Controls = {
  mine: Mine;
  enabled: boolean;
  onMove: (dir: Dir | null) => void;
  onCancel: () => void;
};
export function MineScene(props: Controls) {
  const container = useRef<HTMLDivElement>(null);
  const state = useRef(props);
  state.current = props;
  useEffect(() => {
    const root = container.current!;
    const textures = new Map<string, HTMLCanvasElement>();
    const getTile = (z: number, id: number, variant: number, grass: boolean) => {
      const key = [z, id, variant, grass].join('/');
      if (!textures.has(key))
        textures.set(
          key,
          bitmap(32, 32, (c) => tile(c, z, id, variant, grass)),
        );
      return textures.get(key)!;
    };
    let w = 0,
      h = 0,
      horizon = 0,
      offset = 0,
      base = 0;
    let sky: HTMLCanvasElement;
    let screen: Phaser.Textures.CanvasTexture;
    let resizeObserver: ResizeObserver | undefined;
    let prev = state.current.mine;
    let pressed: Phaser.Input.Pointer | undefined;
    let minerX = 0;
    let moved = -2000,
      face = 1,
      fromX = prev.x,
      fromY = prev.depth;
    function aim(p: Phaser.Input.Pointer) {
      const { onMove, enabled } = state.current;
      if (!enabled) return;
      // Aim from the on-screen miner, even while the camera is following a swing.
      const dx = (p.x * w) / root.clientWidth - minerX;
      const dy = (p.y * h) / root.clientHeight - (horizon - 12);
      const dir =
        dy > 12 && dy > Math.abs(dx) * 0.6 ? 'down' : dx > 10 ? 'right' : dx < -10 ? 'left' : 'down';
      onMove(dir);
    }
    const stop = () => {
      if (!pressed) return;
      pressed = undefined;
      state.current.onMove(null);
    };
    // Rotation can interrupt a hold without sending a release to the original target.
    const orientation = window.matchMedia('(orientation: portrait)');
    const cancelHold = () => {
      pressed = undefined;
      state.current.onCancel();
    };
    orientation.addEventListener('change', cancelHold);
    function setup(this: Phaser.Scene) {
      const size = (pixelWidth: number, pixelHeight: number) => {
        const ratio = pixelWidth / pixelHeight;
        w = Math.round(Math.max(224, Math.min(544, ratio * 398)));
        h = Math.max(154, Math.min(512, Math.round(w / ratio)));
        horizon = Math.round(h * 0.39);
        sky = bitmap(w, horizon + 1, (c) => backdrop(c, w, horizon));
      };
      size(root.clientWidth || 1, root.clientHeight || 1);
      screen = this.textures.createCanvas('scene', w, h)!;
      const image = this.add
        .image(0, 0, 'scene')
        .setOrigin(0)
        .setDisplaySize(root.clientWidth, root.clientHeight);
      // The play area also changes when mobile browser bars or safe-area insets move.
      resizeObserver = new ResizeObserver(() => {
        const { clientWidth, clientHeight } = root;
        if (!clientWidth || !clientHeight) return;
        if (this.scale.width === clientWidth && this.scale.height === clientHeight) return;
        this.scale.resize(clientWidth, clientHeight);
        size(clientWidth, clientHeight);
        screen.setSize(w, h);
        image.setSizeToFrame();
        image.setDisplaySize(clientWidth, clientHeight);
      });
      resizeObserver.observe(root);
      this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (!state.current.enabled || (!p.wasTouch && p.button !== 0)) return;
        pressed = p;
        aim(p);
      });
      this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
        if (pressed === p && p.isDown) aim(p);
      });
      const release = (p: Phaser.Input.Pointer) => {
        if (pressed === p) stop();
      };
      this.input.on('pointerup', release);
      this.input.on('pointerupoutside', release);
      this.input.on('gameout', stop);
    }
    function frame(this: Phaser.Scene, time: number) {
      if (!screen) return;
      const m = state.current.mine;
      if (m.id !== prev.id) {
        prev = m;
        fromX = m.x;
        fromY = m.depth;
        moved = -2000;
        face = 1;
      }
      if (!state.current.enabled) pressed = undefined;
      if (prev.x !== m.x || prev.depth !== m.depth) {
        fromX = prev.x;
        fromY = prev.depth;
        face = Math.sign(m.x - prev.x) || face;
        prev = m;
        moved = time;
      }
      const r = Math.min(1, (time - moved) / 155);
      const swing = Math.sin(r * Math.PI);
      const x = fromX + (m.x - fromX) * r,
        y = fromY + (m.depth - fromY) * r;
      const target = x * 32 + 16;
      const c = screen.context;
      c.imageSmoothingEnabled = false;
      offset = Math.round(Math.min(width * 32 - w, Math.max(0, target - w / 2)));
      base = Math.round(horizon - y * 32);
      c.fillStyle = '#141122';
      c.fillRect(0, 0, w, h);
      if (base > 0) {
        c.drawImage(sky, 0, base - horizon);
        lantern(c, Math.floor(w * 0.76) - 12, base - 22, time);
        // Fireflies drifting across the treeline.
        for (let i = 0; i < 13; i++) {
          c.fillStyle = i % 3 ? '#fff58d' : '#ffffcf';
          c.fillRect(
            Math.round(w * (0.5 + 0.48 * Math.cos(i * 83 + time / 27000))),
            Math.round(base - 15 + Math.cos(i * 17 + time / 1300) * 8),
            1,
            1,
          );
        }
      }
      const first = Math.max(0, Math.floor(offset / 32));
      const gems: [number, number][] = [];
      for (let row = Math.max(1, Math.floor(-base / 32) + 1); row <= (h - base) / 32 + 1; row++) {
        const cells = m.rows[row - m.top];
        if (!cells) continue;
        const py = base + (row - 1) * 32;
        for (let col = first; col < Math.min(width, first + Math.ceil(w / 32) + 1); col++) {
          const px = col * 32 - offset,
            id = cells[col];
          const variant = (row * 139 + col * 23 + row * col) % 11;
          if (id === -2) {
            c.fillStyle = '#261a2b';
            c.fillRect(px, py, 32, 32);
            c.fillStyle = '#302034';
            const rand = random(variant);
            for (let i = 0; i < 9; i++)
              c.fillRect(px + Math.floor(rand() * 27), py + Math.floor(rand() * 30), 5, 2);
            if (row % 5 === 0) lantern(c, px + 8, py + 9, time);
          } else if (id === bitkubOre) {
            c.drawImage(getTile(region(row), -1, variant, false), px, py);
            gems.push([px, py]);
          } else {
            c.drawImage(getTile(region(row), id, variant, row === 1), px, py);
            if (id > 0) {
              const phase = (time + variant * 347) % 2700;
              if (phase < 440) {
                const radius = Math.round(Math.sin((phase * Math.PI) / 440) * 3);
                c.fillStyle = '#fffbd0';
                c.fillRect(px + 12, py + 10 - radius, 1, radius * 2 + 1);
                c.fillRect(px + 12 - radius, py + 10, radius * 2 + 1, 1);
              }
            }
          }
        }
      }
      const shade = c.createLinearGradient(0, horizon + 20, 0, h);
      shade.addColorStop(0, '#100a1900');
      shade.addColorStop(1, m.gear[3] ? '#100a1930' : '#100a19bb');
      c.fillStyle = shade;
      c.fillRect(0, 0, w, h);
      const mx = Math.round(target - offset);
      minerX = mx;
      if (y > 1) {
        const light = c.createRadialGradient(mx, horizon, 9, mx, horizon, Math.min(165, 60 + y * 7));
        light.addColorStop(0, '#ffb64325');
        light.addColorStop(0.5, '#18091c19');
        light.addColorStop(1, '#12091f80');
        c.fillStyle = light;
        c.fillRect(0, 0, w, h);
      }
      // Draw after the cave shade so the mark stays visible at the edge of the lamp.
      for (const [px, py] of gems) {
        const glow = c.createRadialGradient(px + 16, py + 16, 10, px + 16, py + 16, 25);
        glow.addColorStop(0, '#00ffa980');
        glow.addColorStop(1, '#00ffa900');
        c.fillStyle = glow;
        c.fillRect(px - 9, py - 9, 50, 50);
        c.drawImage(getTile(0, bitkubOre, 0, false), px, py);
        const glint = Math.round(2 + Math.sin(time / 220) * 2);
        c.fillStyle = '#e5fff2';
        c.fillRect(px + 7 - glint, py + 6, 1 + glint * 2, 1);
        c.fillRect(px + 7, py + 6 - glint, 1, 1 + glint * 2);
      }
      if (!m.seq) {
        const pulse = Math.round(Math.sin(time / 210) * 2);
        for (const dx of [-1, 1])
          for (const dy of [0, 1]) {
            c.fillStyle = '#ffe67a';
            const ux = mx + dx * 15,
              uy = horizon + 2 + dy * 28;
            c.fillRect(ux, uy, -dx * 7, 2);
            c.fillRect(ux, uy, dx * 2, dy ? -6 : 7);
          }
        for (let j = 0; j < 4; j++) {
          c.fillRect(mx - 5 + j, horizon + 36 + pulse + j, 10 - 2 * j, 1);
        }
      }
      miner(c, mx, horizon, face, swing, time);
      if (time - moved < 300) {
        const p = (time - moved) / 300;
        for (let j = 0; j < 9; j++) {
          c.fillStyle = j % 2 ? '#efb04b' : '#9c6447';
          c.fillRect(
            mx + Math.round(Math.sin(j * 13) * 22 * p),
            horizon - Math.round(Math.sin(p * Math.PI) * (9 + j)),
            2,
            2,
          );
        }
      }
      screen.refresh();
    }
    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: root,
      width: root.clientWidth,
      height: root.clientHeight,
      backgroundColor: '#101728',
      pixelArt: true,
      banner: false,
      audio: { noAudio: true },
      scale: { mode: Phaser.Scale.NONE },
      scene: { create: setup, update: frame },
      fps: { target: 60 },
      input: { touch: { capture: true } },
    });
    return () => {
      orientation.removeEventListener('change', cancelHold);
      resizeObserver?.disconnect();
      game.destroy(true);
    };
  }, []);
  return (
    <div
      className="world"
      ref={container}
      role="application"
      aria-label="Mine. Hold a block or use arrows to move left, right or down."
    />
  );
}
