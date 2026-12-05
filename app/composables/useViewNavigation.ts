import { NAV_ITEMS, type ViewId } from '#shared/constants';

import { viewPath } from '#shared/seo';

export function useViewNavigation() {
  const { currentRoute } = useRouter();
  const activeView = computed<ViewId>(() => {
    const matched = NAV_ITEMS.find((item) => item.path === viewPath(currentRoute.value.path));
    return matched?.id ?? 'home';
  });

  return { activeView };
}
