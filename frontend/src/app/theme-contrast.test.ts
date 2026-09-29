// [DATE: 2026-09-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Guard the readable secondary-text contrast in the light enterprise theme.
// REASON  : NAS dialogs and tables use the shared token; inheriting its dark-theme value makes them illegible in Dawn.
// IMPACT  : Shared Dawn theme regression coverage for ordinary secondary text on both primary surfaces.
// REF     : NAS-DAWN-CONTRAST-2026-09-28

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app/globals.css', 'utf8');

function themeColor(theme: string, name: string): [number, number, number] {
  const block = css.match(new RegExp(`^\\.${theme} \\{([\\s\\S]*?)^\\}`, 'm'))?.[1];
  const value = block?.match(new RegExp(`--${name}:\\s*(\\d+)\\s+(\\d+)%\\s+(\\d+)%`));
  if (!value) throw new Error(`Missing ${name} in ${theme} theme`);
  return [Number(value[1]), Number(value[2]) / 100, Number(value[3]) / 100];
}

function luminance([hue, saturation, lightness]: [number, number, number]): number {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const segment = hue / 60;
  const second = chroma * (1 - Math.abs(segment % 2 - 1));
  const channels = segment < 1 ? [chroma, second, 0] : segment < 2 ? [second, chroma, 0]
    : segment < 3 ? [0, chroma, second] : segment < 4 ? [0, second, chroma]
      : segment < 5 ? [second, 0, chroma] : [chroma, 0, second];
  const rgb = channels.map((channel) => channel + lightness - chroma / 2);
  const linear = rgb.map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

describe('Dawn theme secondary text', () => {
  it.each(['surface-0', 'surface-1'])('meets normal-text contrast on %s', (surface) => {
    const foreground = luminance(themeColor('dawn', 'foreground-secondary'));
    const background = luminance(themeColor('dawn', surface));
    const ratio = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});
