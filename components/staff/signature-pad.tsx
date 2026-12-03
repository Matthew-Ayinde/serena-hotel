'use client'

import { useEffect, useRef, useState } from 'react'

export function SignaturePad({ onChange, height = 150 }: { onChange: (dataUrl: string) => void; height?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const dirty = useRef(false)
  const [empty, setEmpty] = useState(true)

  useEffect(() => {
    const c = canvas.current!
    const ratio = window.devicePixelRatio || 1
    const w = c.offsetWidth
    c.width = w * ratio
    c.height = height * ratio
    const ctx = c.getContext('2d')!
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#17140e'
  }, [height])

  const pos = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const end = () => {
    if (!drawing.current) return
    drawing.current = false
    if (dirty.current) onChange(canvas.current!.toDataURL('image/png'))
  }
  const clear = () => {
    const c = canvas.current!
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    dirty.current = false
    setEmpty(true)
    onChange('')
  }
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-line-strong bg-white">
        <canvas
          ref={canvas}
          style={{ height, touchAction: 'none' }}
          className="block w-full cursor-crosshair"
          onPointerDown={(e) => {
            canvas.current!.setPointerCapture(e.pointerId)
            drawing.current = true
            const ctx = canvas.current!.getContext('2d')!
            const p = pos(e)
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
          }}
          onPointerMove={(e) => {
            if (!drawing.current) return
            const ctx = canvas.current!.getContext('2d')!
            const p = pos(e)
            ctx.lineTo(p.x, p.y)
            ctx.stroke()
            if (!dirty.current) {
              dirty.current = true
              setEmpty(false)
            }
          }}
          onPointerUp={end}
          onPointerLeave={end}
          aria-label="Signature pad"
        />
        <div className="pointer-events-none absolute right-6 bottom-8 left-6 border-b border-dashed border-[#ddd5c5]" />
        {empty && <div className="pointer-events-none absolute right-0 bottom-3 left-0 text-center text-xs text-[#8a8272]">Guest signs here</div>}
      </div>
      <button type="button" onClick={clear} className="mt-1.5 text-xs text-ink-3 hover:text-ink">
        Clear signature
      </button>
    </div>
  )
}
