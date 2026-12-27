<template>
  <PostDetail
    v-if="postData"
    :postData="postData"
    :content="content"
    :previousPost="previousPost"
    :nextPost="nextPost"
  ></PostDetail>
</template>

<script setup lang="ts">
import type PostDetailInterface from "~/interfaces/PostDetailInterface";
import type OtherPostInterface from "~/interfaces/OtherPostInterface";

interface PostDetailApiResponse
  extends Omit<PostDetailInterface, "category" | "tags" | "reference"> {
  content: string;
  category_name: string;
  meta_keyword?: string | null;
  meta_description?: string | null;
  tags_data?: PostDetailInterface["tags"] | null;
  reference_array?: PostDetailInterface["reference"] | null;
}

const { isValid } = useValidator();
const route = useRoute();

// Derived from the full useFetch result so the article body and SEO fields are
// included in Nuxt's prerender payload and survive client hydration.
const previousPost = ref<OtherPostInterface | null>(null);
const nextPost = ref<OtherPostInterface | null>(null);
const previousPostError = ref<any>(null);
const nextPostError = ref<any>(null);

// get post data
let slug: string = "";
if (isValid(route.params.slug)) {
  slug = Array.isArray(route.params.slug)
    ? route.params.slug.join(" ")
    : route.params.slug;
}

const {
  data: rawPostData,
  status,
  error,
} = await useAPI<PostDetailApiResponse>("/post/detail", {
  method: "GET",
  params: { slug },
});

if (status.value === "error" && error.value != null) {
  throw createError(errorFormatter(error.value));
}

const postData = computed<PostDetailInterface | null>(() => {
  const raw = rawPostData.value;
  if (!raw) return null;

  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    date: raw.date,
    category: raw.category_name,
    category_id: raw.category_id,
    tags: Array.isArray(raw.tags_data) ? raw.tags_data : [],
    reference: Array.isArray(raw.reference_array) ? raw.reference_array : [],
  };
});
const content = computed(() => rawPostData.value?.content ?? "");
const metaKeyword = computed(() => rawPostData.value?.meta_keyword ?? "");
const metaDescription = computed(() => rawPostData.value?.meta_description ?? "");

// Previous/next links are interactive enhancements; keeping these requests on
// the client avoids two extra API calls for every article during prerendering.
if (import.meta.client) {
  watch(
    () => postData.value?.id,
    async (id) => {
      if (!id) return;

      const { data: prev, error: prevErr } = await useAPI<OtherPostInterface>(
        "/post/previous",
        { method: "GET", params: { id } },
      );
      previousPost.value = prev.value;
      previousPostError.value = prevErr.value;

      if (prevErr.value != null) {
        throw createError(errorFormatter(prevErr.value));
      }

      const { data: nxt, error: nxtErr } = await useAPI<OtherPostInterface>(
        "/post/next",
        { method: "GET", params: { id } },
      );
      nextPost.value = nxt.value;
      nextPostError.value = nxtErr.value;

      if (nxtErr.value != null) {
        throw createError(errorFormatter(nxtErr.value));
      }
    },
    { immediate: true },
  );
}

const config = useRuntimeConfig();
const seoTitle = computed(() => postData.value?.title ?? "Post Not Found");
const canonicalUrl = computed(() =>
  new URL(route.path, config.public.siteUrl).toString(),
);

useHead({
  title: seoTitle,
  link: [{ rel: "canonical", href: canonicalUrl }],
  meta: [
    { name: "keyword", content: metaKeyword },
    { name: "description", content: metaDescription },
    { property: "og:type", content: "article" },
    { property: "og:title", content: seoTitle },
    { property: "og:description", content: metaDescription },
    { property: "og:url", content: canonicalUrl },
  ],
});
</script>
