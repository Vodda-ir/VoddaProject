import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://vodda.ir';

// مسیرهای خصوصی/اپلیکیشنی برای خزنده‌ها بسته می‌شوند؛ فقط وب عمومی ایندکس می‌شود.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/app', '/panel/', '/health'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
