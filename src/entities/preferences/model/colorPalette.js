export const COLOR_PALETTES = [
  { id: 'default', label: 'Padrão do sistema' },
  { id: 'deuteranopia', label: 'Deuteranopia' },
  { id: 'protanopia', label: 'Protanopia' },
  { id: 'tritanopia', label: 'Tritanopia' },
  { id: 'achromatopsia', label: 'Acromatopsia (tons de cinza)' },
]

const STORAGE_KEY = 'valhalla:paleta'

export function readPalette() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return COLOR_PALETTES.some(option => option.id === saved) ? saved : 'default'
  } catch {
    return 'default'
  }
}

export function savePalette(palette) {
  try {
    localStorage.setItem(STORAGE_KEY, palette)
  } catch {
    // A preferência ainda vale para a sessão atual.
  }
}

export function applyPalette(palette) {
  const root = document.documentElement
  if (palette === 'default') delete root.dataset.colorPalette
  else root.dataset.colorPalette = palette
}
