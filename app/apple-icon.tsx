import { ImageResponse } from 'next/og'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: 180, height: 180, background: '#14120e', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#efba0a', fontSize: 72, fontStyle: 'italic', fontFamily: 'serif' }}>SH</div>
    ),
    size,
  )
}
