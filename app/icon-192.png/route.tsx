import { ImageResponse } from 'next/og'

export function GET() {
  const size = 192
  
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, background: '#14120e', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: size * 0.78, height: size * 0.78, border: `${Math.round(size / 64)}px solid rgba(239,186,10,0.75)`, borderRadius: size * 0.16, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#efba0a', fontSize: size * 0.38, fontStyle: 'italic', fontFamily: 'serif' }}>SH</div>
      </div>
    ),
    { width: size, height: size },
  )
}
