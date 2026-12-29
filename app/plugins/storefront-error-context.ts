import { noteVueError } from "~/utils/storefrontDiagnostics";

export default defineNuxtPlugin({
  name: "storefront-error-context",
  enforce: "pre",
  setup(nuxtApp) {
    const router = useRouter();
    nuxtApp.hook("vue:error", (error, instance) => {
      noteVueError(error, instance?.$options?.__name ?? instance?.$options?.name, router.currentRoute.value.path);
    });
  },
});
