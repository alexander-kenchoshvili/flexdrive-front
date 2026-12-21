<script setup lang="ts">
import { blogLocale, blogLocalePath, blogText, hasBlogTranslation } from "~/utils/blogLocale";
import { storeToRefs } from "pinia";
import AppBreadcrumbs from "~/components/common/AppBreadcrumbs.vue";
import { sanitizeText } from "~/composables/helpers";
import { useSiteSettings } from "~/stores/useSiteSettings";
import type {
  ContentItemData,
  ImageAsset,
  SmartComponentRenderData,
} from "~/types/page";
import {
  buildArticleStructuredData,
  serializeStructuredData,
  buildBreadcrumbStructuredData,
} from "~/utils/structuredData";
import BlogAuthorBox from "./parts/BlogAuthorBox.vue";
import BlogInnerHeader from "./parts/BlogInnerHeader.vue";
import BlogRelatedPosts from "./parts/BlogRelatedPosts.vue";
import BlogRichText from "./parts/BlogRichText.vue";
import BlogShareRow from "./parts/BlogShareRow.vue";

type BlogInnerData = SmartComponentRenderData & Partial<ContentItemData>;

const props = defineProps<{
  data?: BlogInnerData;
}>();

const route = useRoute();
const locale = computed(() => blogLocale(route.path));
const t = (value: string) => blogText(locale.value, value);
const config = useRuntimeConfig();
const siteSettingsStore = useSiteSettings();
const { settings } = storeToRefs(siteSettingsStore);

const translated = computed(() => locale.value ? props.data?.home_translations?.[locale.value] : undefined);
const article = computed(() => props.data ?? ({} as BlogInnerData));
const articleTitle = computed(
  () => sanitizeText(translated.value?.title ?? article.value.title) || t("ბლოგი"),
);
const articleExcerpt = computed(
  () =>
    sanitizeText(translated.value?.excerpt ?? article.value.blog_meta?.excerpt) ||
    sanitizeText(article.value.description),
);
const articleCategory = computed(
  () => sanitizeText(translated.value?.category ?? article.value.blog_meta?.category) || t("ბლოგი"),
);
const authorName = computed(
  () => sanitizeText(translated.value?.author_name || article.value.blog_meta?.author_name) || "FlexDrive",
);
const authorRole = computed(
  () => sanitizeText(translated.value?.author_role ?? article.value.blog_meta?.author_role) || t("რედაქცია"),
);
const relatedPosts = computed<ContentItemData[]>(() => {
  const language = locale.value;
  const posts = article.value.related_posts ?? [];
  return language ? posts.filter((post) => hasBlogTranslation(post.home_translations?.[language])) : posts;
});
const hasRelatedPosts = computed(() => relatedPosts.value.length > 0);

const heroImage = computed<ImageAsset | null>(() => {
  const coverImage = article.value.blog_meta?.cover_image;

  if (coverImage?.desktop || coverImage?.tablet || coverImage?.mobile) {
    return coverImage;
  }

  const teaserImage = article.value.blog_meta?.teaser_image;
  if (teaserImage?.desktop || teaserImage?.tablet || teaserImage?.mobile) {
    return teaserImage;
  }

  const image = article.value.image;
  if (image?.desktop || image?.tablet || image?.mobile) {
    return image;
  }

  return null;
});

const siteUrl = computed(() =>
  String(config.public.siteUrl || "https://localhost:3000").replace(/\/+$/, ""),
);
const shareUrl = computed(() => `${siteUrl.value}${route.path || ""}`);
const siteName = computed(
  () => settings.value?.site_name || config.public.siteName || "FlexDrive",
);
const publisherLogo = "/images/brand/flexdrive-logo-v1.svg";
const heroImageUrl = computed(
  () =>
    heroImage.value?.desktop ||
    heroImage.value?.tablet ||
    heroImage.value?.mobile ||
    null,
);

const breadcrumbItems = computed(() => [
  { label: t("მთავარი"), to: locale.value ? "/" + locale.value : "/" },
  { label: t("ბლოგი"), to: blogLocalePath("/blogs", locale.value) },
  { label: articleTitle.value },
]);
const breadcrumbSchema = computed(() =>
  buildBreadcrumbStructuredData({
    items: breadcrumbItems.value,
    siteUrl: siteUrl.value,
    currentPath: route.path || "/blogs",
  }),
);
const articleSchema = computed(() =>
  buildArticleStructuredData({
    siteUrl: siteUrl.value,
    url: route.path || "/blogs",
    headline: articleTitle.value,
    description: articleExcerpt.value,
    image: heroImageUrl.value,
    datePublished: article.value.blog_meta?.published_at || null,
    dateModified:
      article.value.updated_at || article.value.blog_meta?.published_at || null,
    authorName: authorName.value,
    articleSection: articleCategory.value,
    publisherName: siteName.value,
    publisherImage: publisherLogo,
  }),
);

useHead(() => ({
  script: [
    ...(breadcrumbSchema.value
      ? [
          {
            key: "blog-inner-breadcrumb-schema",
            type: "application/ld+json",
            textContent: serializeStructuredData(breadcrumbSchema.value),
          },
        ]
      : []),
    ...(articleSchema.value
      ? [
          {
            key: "article-schema",
            type: "application/ld+json",
            textContent: serializeStructuredData(articleSchema.value),
          },
        ]
      : []),
  ],
}));
</script>

<template>
  <section class="py-4 sm:py-6 lg:py-8">
    <div class="container-fluid">
      <AppBreadcrumbs :items="breadcrumbItems" />

      <div
        class="mt-4 grid gap-4 sm:mt-5 sm:gap-5 lg:gap-6 lg:items-start"
        :class="
          hasRelatedPosts
            ? 'lg:grid-cols-[minmax(0,1fr)_320px]'
            : 'lg:grid-cols-1'
        "
      >
        <article
          class="overflow-hidden rounded-lg border border-border-default bg-surface shadow-[0_18px_44px_-38px_var(--shadow-color)]"
        >
          <BlogInnerHeader :locale="locale"
            :title="articleTitle"
            :category="articleCategory"
            :excerpt="articleExcerpt"
            :published-at="article.blog_meta?.published_at"
            :read-time-minutes="article.blog_meta?.read_time_minutes"
            :author-name="authorName"
            :author-role="authorRole"
            :image="heroImage"
          />

          <div class="px-4 py-5 sm:px-5 sm:py-6 md:px-7 lg:px-8">
            <BlogRichText :html="translated?.editor || article.editor" :locale="locale" />

            <BlogShareRow :locale="locale" class="mt-6 sm:mt-7" :title="articleTitle" :url="shareUrl" />

            <BlogAuthorBox :locale="locale"
              class="mt-6 sm:mt-7"
              :name="authorName"
              :role="authorRole"
            />
          </div>
        </article>

        <aside v-if="hasRelatedPosts" class="lg:sticky lg:top-40 lg:self-start">
          <BlogRelatedPosts :locale="locale" :posts="relatedPosts" />
        </aside>
      </div>
    </div>
  </section>
</template>
