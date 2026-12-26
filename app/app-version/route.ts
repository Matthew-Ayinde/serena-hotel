export function GET() {
  return Response.json(process.env.NEXT_PUBLIC_APP_BUILD, {
    headers: { 'Cache-Control': 'no-store' },
  })
}
