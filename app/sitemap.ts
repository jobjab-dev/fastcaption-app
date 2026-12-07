import type { MetadataRoute } from "next";

const CORE_UPDATED = "2026-12-03";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://fastcaption.app";

  return [
    {
      url: baseUrl,
      lastModified: CORE_UPDATED,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: CORE_UPDATED,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/api-docs`,
      lastModified: CORE_UPDATED,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: "2026-12-08",
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: CORE_UPDATED,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: CORE_UPDATED,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    // Tools pages
    {
      url: `${baseUrl}/tools/tiktok-auto-caption`,
      lastModified: CORE_UPDATED,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/tools/youtube-subtitle-generator`,
      lastModified: CORE_UPDATED,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/tools/add-subtitles-to-reels`,
      lastModified: CORE_UPDATED,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/tools/premiere-pro-caption-alternative`,
      lastModified: CORE_UPDATED,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/tools/free-subtitle-extractor`,
      lastModified: CORE_UPDATED,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    // Blog
    {
      url: `${baseUrl}/blog`,
      lastModified: CORE_UPDATED,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/blog/how-to-add-subtitles-without-typing`,
      lastModified: "2026-04-15",
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${baseUrl}/blog/best-auto-caption-tools-2026`,
      lastModified: "2026-04-10",
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${baseUrl}/blog/tiktok-vs-reels-caption-tips`,
      lastModified: "2026-04-05",
      changeFrequency: "monthly",
      priority: 0.6,
    },
  ];
}
