import { installCssZoomGeometry } from '@neoverse-ui/overlay-runtime';

export default defineNuxtPlugin({
  name: 'browser-geometry',
  enforce: 'pre',
  setup() {
    installCssZoomGeometry();
  },
});
