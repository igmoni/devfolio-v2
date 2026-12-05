export default function sitemap() {
  const baseUrl = "https://mohanx.in";

  const routes = [
    "",
    "/projects",
    "/blog",
    "/work",
    "/about",
    "/sponsor",
    "/resume",
    "/testimonials",
    "/sponsor/claim",
    "/gears",
    "/setup",
    "/contact",
    "/side-quests",
    "/books",
    "/movies",
    "/designs",
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: route === "" ? 1 : 0.8,
  }));
}
