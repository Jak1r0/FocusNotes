export interface GlassOptions {
  appearance?: 'light' | 'dark'
  backdrop?: string
  tintAmount?: number
  specular?: boolean
}

export interface GlassScene {
  readonly error: string | null
  readonly telemetry: {
    subscribe(listener: (report: { counters: Record<string, { count: number }> }) => void): () => void
    setEnabled(enabled: boolean): void
  }
  addSurface(element: HTMLElement, options: { material: 'regular'; radius: 'capsule'; adaptive?: boolean }): void
  configure(options: GlassOptions): void
  destroy(): void
}

export function createGlassScene(options: GlassOptions & { root: HTMLElement; telemetry?: boolean }): GlassScene
