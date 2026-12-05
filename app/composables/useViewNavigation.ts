import { NAV_ITEMS, type ViewId } from '#shared/constants';

export function useViewNavigation() {
  const { currentRoute } = useRouter();
  const activeView = computed<ViewId>(() => {
    const matched = NAV_ITEMS.find((item) => item.path === currentRoute.value.path);
    return matched?.id ?? 'home';
  });

  return { activeView };
}
