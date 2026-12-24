import type { MetadataRoute } from 'next'
export default function sitemap(): MetadataRoute.Sitemap { return ['', '/product', '/developers', '/pricing', '/security', '/company', '/docs', '/dashboard', '/get-started'].map((path) => ({ url: `https://blew.example${path}`, lastModified: new Date() })) }
