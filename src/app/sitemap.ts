import { MetadataRoute } from 'next';
import { BLOG_POSTS } from '@/content/blog-posts';
import { SERVICE_LINKS } from '@/content/service-links';
import { BASE_URL } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  const blogUrls: MetadataRoute.Sitemap = BLOG_POSTS.map((post) => ({
    url: `${BASE_URL}/blog/${post.slug}`,
    lastModified: new Date(post.updated),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  return [
    {
      url: BASE_URL,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    ...SERVICE_LINKS.map((l) => ({
      url: `${BASE_URL}${l.path}`,
      lastModified: new Date(l.updated),
      changeFrequency: 'monthly' as const,
      priority: 0.9,
    })),
    {
      url: `${BASE_URL}/blog`,
      lastModified: new Date(BLOG_POSTS[0]?.updated ?? Date.now()),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/privacy-policy`,
      lastModified: new Date('2026-12-11'),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/terms-conditions`,
      lastModified: new Date('2026-12-15'),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    ...blogUrls,
  ];
}
