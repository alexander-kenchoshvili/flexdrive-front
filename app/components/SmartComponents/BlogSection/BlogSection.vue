<script setup lang="ts">
import { blogLocalePath } from "~/utils/blogLocale";
import { homeInterface } from "~/utils/homeCopy";
import { Swiper, SwiperSlide } from "swiper/vue";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";
import BaseButton from "~/components/common/BaseButton.vue";
import { useBlogApi } from "~/composables/blog/useBlogApi";
import { sanitizeText } from "~/composables/helpers";
import type { BlogListItem } from "~/types/blog";
import type { SmartComponentData } from "~/types/page";
import BlogCard from "./parts/BlogCard.vue";
import BlogGridSkeleton from "./parts/BlogGridSkeleton.vue";

const props = defineProps<{
  data?: SmartComponentData;
}>();
const locale = computed(() => props.data?.displayLocale);
const copy = computed(() => homeInterface[locale.value ?? "ka"]);

const { getBlogPosts } = useBlogApi();
const {
  data: blogResponse,
  pending,
  error,
  refresh,
} = await getBlogPosts({
  placement: "home",
  page: 1,
});

const sectionCopy = computed(() => locale.value
  ? props.data?.home_translations?.[locale.value]
  : props.data);
const sectionTitle = computed(() => sanitizeText(sectionCopy.value?.title) || copy.value.articles);
const sectionSubtitle = computed(() => sanitizeText(sectionCopy.value?.subtitle) || copy.value.articlesSubtitle);
const ctaLabel = computed(() => sanitizeText(sectionCopy.value?.buttonText) || copy.value.allArticles);

const posts = computed<BlogListItem[]>(() => {
  const items = blogResponse.value?.results;
  return Array.isArray(items) ? items.slice(0, 4) : [];
});

const swiperInstance = ref<SwiperInstance | null>(null);
const dotCount = ref(1);
const loadedThrough = ref(2);
const activeDotIndex = ref(0);
const updateSwiperDots = (swiper: SwiperInstance) => {
  loadedThrough.value = Math.max(loadedThrough.value, (swiper.activeIndex || 0) + 2);
  dotCount.value = Math.max(1, swiper.snapGrid.length);
  activeDotIndex.value = Math.min(swiper.snapIndex ?? 0, dotCount.value - 1);
};
const handleSwiperInit = (swiper: SwiperInstance) => {
  swiperInstance.value = swiper;
  updateSwiperDots(swiper);
};
const goToDot = (index: number) => { swiperInstance.value?.slideTo(index); };
</script>

<template>
  <section class="border-y border-border-default bg-section-soft py-10 md:py-12">
    <div class="container-fluid">
      <div class="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
        <div>
          <h2
            class="title-under-xs upper text-[26px] font-extrabold leading-[1.16] text-text-primary sm:text-[28px] md:text-[30px] lg:text-[36px]"
          >
            {{ sectionTitle }}
          </h2>
          <p class="subtitle-under-xs mt-3 max-w-2xl text-[14px] font-medium leading-[22px] text-text-secondary md:text-[15px] md:leading-6">
            {{ sectionSubtitle }}
          </p>
        </div>

        <BaseButton
          as="nuxt-link"
          :to="blogLocalePath('/blogs', locale)"
          variant="accent-outline"
          size="md"
          class="upper w-full sm:w-auto"
        >
          {{ ctaLabel }}
        </BaseButton>
      </div>

      <BlogGridSkeleton v-if="pending" variant="section" />

      <div
        v-else-if="error"
        class="mt-10 rounded-[20px] border border-error/25 bg-surface p-6"
      >
        <p class="text-base font-semibold text-text-primary">
          {{ copy.articlesError }}
        </p>
        <p class="mt-2 text-sm leading-6 text-text-secondary">
          {{ copy.articlesErrorHint }}
        </p>
        <BaseButton
          type="button"
          variant="accent-outline"
          size="sm"
          class="mt-4"
          @click="refresh"
        >
          {{ copy.retry }}
        </BaseButton>
      </div>

      <div
        v-else-if="!posts.length"
        class="mt-10 rounded-[20px] border border-dashed border-border-default bg-surface p-6 text-sm text-text-secondary"
      >
        {{ copy.noArticles }}
      </div>

      <Swiper
        v-else
        class="mt-8"
        :slides-per-view="1.12"
        :slides-per-group="1"
        :space-between="12"
        :grab-cursor="true"
        :watch-overflow="true"
        @swiper="handleSwiperInit"
        @snap-index-change="updateSwiperDots"
        @snap-grid-length-change="updateSwiperDots"
        :breakpoints="{
          640: { slidesPerView: 2, spaceBetween: 14 },
          900: { slidesPerView: 3, spaceBetween: 16 },
          1200: { slidesPerView: 3.2, spaceBetween: 16 },
        }"
      >
        <SwiperSlide v-for="(post, index) in posts" :key="post.id" class="h-auto">
          <BlogCard lazy :defer-phone="index > loadedThrough" :locale="locale" :post="post" />
        </SwiperSlide>
      </Swiper>
      <div v-if="!pending && !error && posts.length && dotCount > 1" class="mt-4 flex justify-center gap-2" role="group" :aria-label="copy.blogSlides">
        <button
          v-for="dotIndex in dotCount"
          :key="dotIndex"
          type="button"
          class="h-2 rounded-full transition-[width,background-color] duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-primary"
          :class="dotIndex - 1 === activeDotIndex ? 'w-6 bg-accent-primary' : 'w-2 bg-border-muted hover:bg-accent-primary/60'"
          :aria-label="`${copy.blogSlide} ${dotIndex}`"
          :aria-current="dotIndex - 1 === activeDotIndex ? 'true' : undefined"
          @click="goToDot(dotIndex - 1)"
        />
      </div>
    </div>
  </section>
</template>
