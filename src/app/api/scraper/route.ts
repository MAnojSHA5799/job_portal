import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { filters } = await req.json();

    const SCRAPER_URL = process.env.SCRAPER_URL || 'http://localhost:4000/scrape';

    console.log(`📡 Triggering scraper: ${SCRAPER_URL} with filters:`, filters);

    // Health check first
    let scraperReachable = false;
    try {
      const health = await fetch(SCRAPER_URL.replace('/scrape', '/'), {
        method: 'GET',
        signal: AbortSignal.timeout(3000)
      });
      scraperReachable = health.ok;
    } catch {
      scraperReachable = false;
    }

    if (!scraperReachable) {
      console.error('⚠️ Scraper service not reachable at', SCRAPER_URL);
      return NextResponse.json({
        success: false,
        error: 'Scraper service is not running. Please check PM2 logs.'
      }, { status: 503 });
    }

    // Trigger the scraper asynchronously (don't wait for it to finish)
    fetch(SCRAPER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filters })
    }).catch(err => console.error('⚠️ Scraper Trigger Error:', err.message));

    return NextResponse.json({
      success: true,
      message: 'Scraper triggered successfully. Check logs for progress.'
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}
