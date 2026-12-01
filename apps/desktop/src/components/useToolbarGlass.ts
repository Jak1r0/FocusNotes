import { useEffect, useRef, useState } from 'react'
import type { GlassOptions, GlassScene } from '../vendor/glass-hq'

export function useToolbarGlass(enabled: boolean, { appearance, backdrop, tintAmount, specular }: GlassOptions) {
  const toolbar = useRef<HTMLDivElement>(null)
  const scene = useRef<GlassScene | null>(null)
  const options = useRef({ appearance, backdrop, tintAmount, specular })
  const [allowTransparency, setAllowTransparency] = useState(false)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)')
    const update = () => setAllowTransparency(!reduced.matches)
    update()
    reduced.addEventListener('change', update)
    return () => reduced.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    options.current = { appearance, backdrop, tintAmount, specular }
    scene.current?.configure(options.current)
  }, [appearance, backdrop, tintAmount, specular])

  useEffect(() => {
    const element = toolbar.current
    const root = element?.closest<HTMLElement>('.app-shell')
    if (!enabled || !allowTransparency || !element || !root || !window.focusDesktop) return

    let stopped = false
    let renderer: GlassScene | undefined
    let unsubscribe: (() => void) | undefined
    const dispose = () => {
      if (stopped) return
      stopped = true
      observer.disconnect()
      unsubscribe?.()
      delete element.dataset.glassReady
      renderer?.destroy()
      scene.current = null
    }
    const observer = new MutationObserver(() => {
      if (element.hasAttribute('data-lg-fallback')) dispose()
    })

    void import('../vendor/glass-hq/index.js').then(({ createGlassScene }) => {
      if (stopped) return
      renderer = createGlassScene({
        root,
        ...options.current,
        telemetry: true,
      })
      scene.current = renderer
      observer.observe(element, { attributes: true, attributeFilter: ['data-lg-fallback'] })
      renderer.addSurface(element, { material: 'regular', radius: 'capsule', adaptive: false })
      if (renderer.error) {
        dispose()
        return
      }
      unsubscribe = renderer.telemetry.subscribe(({ counters }) => {
        if (!counters['worker.present']?.count || !renderer) return
        element.dataset.glassReady = 'true'
        unsubscribe?.()
        renderer.telemetry.setEnabled(false)
      })
    }).catch(dispose)

    return dispose
  }, [enabled, allowTransparency])

  return toolbar
}
