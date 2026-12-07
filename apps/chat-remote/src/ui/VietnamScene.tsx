import React from 'react';
import type { ScenarioGroup } from '@app/shared-types';

const street = new URL('../assets/vietnam-street.jpg', import.meta.url).href;
const scenes: Record<ScenarioGroup, { src: string; alt: string }> = {
  daily_life: { src: street, alt: 'Hàng phở và sạp trái cây trên vỉa hè' },
  administrative: {
    src: new URL('../assets/vietnam-townhouse.jpg', import.meta.url).href,
    alt: 'Nhà phố Việt Nam với cửa chớp và bậc thềm lát gạch hoa',
  },
  social: {
    src: new URL('../assets/vietnam-neighbours.jpg', import.meta.url).href,
    alt: 'Hàng xóm trò chuyện trước cửa nhà',
  },
};

export function VietnamScene({ group = 'daily_life', decorative = false, hero = false }: {
  group?: ScenarioGroup; decorative?: boolean; hero?: boolean;
}) {
  const scene = scenes[group];
  return <img className="chat:vietnam-scene" src={scene.src} alt={decorative ? '' : scene.alt}
    decoding="async" loading={hero ? 'eager' : 'lazy'} fetchPriority={hero ? 'high' : undefined} />;
}
