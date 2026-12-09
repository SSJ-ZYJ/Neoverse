import { installFocusModality } from '@neoverse-ui/overlay-runtime';

export default defineNuxtPlugin(() => {
  installFocusModality(document);
});
