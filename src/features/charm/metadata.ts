export const pageHead = (page: string, description: string) => ({
  meta: [
    { title: `${page} · Charm` },
    { name: "description", content: description },
    { property: "og:title", content: `${page} · Charm` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ],
});
