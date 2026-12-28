import { tr } from './lang.ts'

/** Characters of the fairy-tale layer that lies over any city style. */
export type Flavour = 'elven' | 'dwarven' | 'arcane'

interface Look { walls: string[]; roofs: string[]; stone: string; roof: string; metal: string; /** Colour of lamps, crystals and runes. */ light: string }
export const LOOKS: Record<Flavour, Look> = {
  elven: { walls: ['#f6f3e6', '#e6eedd', '#f3e9d4', '#e9f0ea'], roofs: ['#4f8f7f', '#6fa58c', '#3f7c86', '#8fa863'], stone: '#eef0e4', roof: '#4f9484', metal: '#dcb75c', light: '#8dffd2' },
  dwarven: { walls: ['#8f8276', '#7b726b', '#a08a70', '#6f6a68'], roofs: ['#5e4a3a', '#7a5836', '#4c5654', '#69503c'], stone: '#8a8079', roof: '#6b4c30', metal: '#c98a3c', light: '#ff8a34' },
  arcane: { walls: ['#d9d2e6', '#c8cbe4', '#e8dfd2', '#cfc3dc'], roofs: ['#4b3f92', '#3d5aa8', '#6b3f8e', '#2f7f96'], stone: '#b9b3cf', roof: '#4a3f8f', metal: '#c9b26a', light: '#a98bff' },
}

/** How far a feature has come: 0 up to `from`, 1 after `to`. */
export const grown = (degree: number, from: number, to: number): number => Math.max(0, Math.min(1, (degree - from) / (to - from)))

/** What a degree means, for the slider. */
export const degreeTitle = (d: number): string => (d <= 0 ? tr('none##fantasy') : d <= 0.3 ? tr('hints##fantasy') : d <= 0.6 ? tr('visible##fantasy') : d <= 0.85 ? tr('fairy tale##fantasy') : tr('wonders##fantasy'))
