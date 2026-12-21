import { commerceLocale, commerceLocalePath } from "~/utils/commerceLocale";

export default defineNuxtRouteMiddleware(async (to) => {
  const cartStore = useCartStore();

  try {
    await cartStore.ensureCartLoaded();
  } catch {
    return;
  }

  if (cartStore.initialized && cartStore.isEmpty) {
    return navigateTo(commerceLocalePath("/cart", commerceLocale(to.path)));
  }
});
