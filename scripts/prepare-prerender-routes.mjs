import { writeFile } from "node:fs/promises";

const backendUrl = process.env.NUXT_PUBLIC_BACKEND_URL?.replace(/\/+$/, "");
const pageSize = 10;

if (!backendUrl) {
  throw new Error(
    "Set NUXT_PUBLIC_BACKEND_URL before generating the static site. For local Docker testing, use http://localhost:3100.",
  );
}

async function fetchPostListPage(page) {
  const url = new URL("/post/list", `${backendUrl}/`);
  url.searchParams.set("pages", String(page));

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Could not fetch public articles: GET ${url.pathname}${url.search} returned ${response.status} ${response.statusText}`,
    );
  }

  return response.json();
}

function getPageData(payload, page) {
  if (Array.isArray(payload)) {
    return { posts: [], total: 0 };
  }

  if (!Array.isArray(payload?.data) || !Number.isFinite(Number(payload.total))) {
    throw new Error(`GET /post/list?page=${page} returned an unexpected response shape.`);
  }

  return { posts: payload.data, total: Number(payload.total) };
}

const firstPage = getPageData(await fetchPostListPage(1), 1);
const pageCount = Math.ceil(firstPage.total / pageSize);
const posts = [...firstPage.posts];

for (let page = 2; page <= pageCount; page += 1) {
  // Keep the build-time reads below the backend's public API rate limit.
  await new Promise((resolve) => setTimeout(resolve, 1250));
  const pageData = getPageData(await fetchPostListPage(page), page);
  posts.push(...pageData.posts);
}

const slugs = [...new Set(posts.map((post) => post?.slug))].filter(
  (slug) => typeof slug === "string" && slug.length > 0,
);

if (slugs.length < firstPage.total) {
  throw new Error(
    `Expected ${firstPage.total} public articles but only received ${slugs.length} unique slugs.`,
  );
}

const articleRoutes = slugs.map(
  (slug) => `/post/${encodeURIComponent(slug)}/`,
);
const homePageRoutes = Array.from(
  { length: Math.max(0, pageCount - 1) },
  (_, index) => `/${index + 2}/`,
);
const routes = [...homePageRoutes, ...articleRoutes];

await writeFile(
  new URL("../.prerender-routes.json", import.meta.url),
  `${JSON.stringify(routes, null, 2)}\n`,
);

console.log(
  `Prepared ${articleRoutes.length} public article route(s) and ${homePageRoutes.length} paginated home route(s) for prerendering.`,
);
