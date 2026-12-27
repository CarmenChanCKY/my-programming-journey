export default defineNuxtPlugin(async () => {
  const legacyPath = window.location.hash.slice(1);

  if (!legacyPath.startsWith("/")) {
    return;
  }

  const router = useRouter();
  await router.isReady();
  await router.replace(legacyPath);
});
