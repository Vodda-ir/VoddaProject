import type { MetadataRoute } from 'next';
import { fetchPublishedPosts } from '@/lib/blog';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://vodda.ir';

// نقشهٔ سایت وب عمومی وُدّا: صفحات ایستا + پست‌های منتشرشدهٔ بلاگ.
// بلاگ از Backend خوانده می‌شود؛ اگر هنگام build در دسترس نبود، فقط صفحات ایستا می‌آیند.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = [
    '',
    '/teaching',
    '/about',
    '/faq',
    '/contact',
    '/privacy',
    '/terms',
    '/content-policy',
    '/transparency',
    '/free-services',
    '/dispatch',
    '/search',
    '/blog',
  ];

  const staticEntries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: route === '' ? ('daily' as const) : ('weekly' as const),
    priority: route === '' ? 1 : 0.7,
  }));

  let blogEntries: MetadataRoute.Sitemap = [];
  try {
    const posts = await fetchPublishedPosts({ limit: 200 });
    blogEntries = (posts?.data ?? []).map((post) => ({
      url: `${SITE_URL}/blog/${post.slug}`,
      lastModified: post.published_at ? new Date(post.published_at) : new Date(post.created_at),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    }));
  } catch {
    blogEntries = [];
  }

  return [...staticEntries, ...blogEntries];
}
