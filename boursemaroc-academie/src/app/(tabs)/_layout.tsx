import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Icon, type IconName } from '@/components/Icon';
import { useIntro } from '@/store/intro';
import { useSettings } from '@/store/settings';
import { fonts, useTheme } from '@/theme';

const tab = (icon: IconName) => ({ color }: { color: unknown }) => <Icon name={icon} size={22} color={String(color)} />;

/** Vrai une fois les réglages relus depuis le stockage de l'appareil. */
function useSettingsHydrated() {
  const [ok, setOk] = useState(useSettings.persist.hasHydrated());
  useEffect(() => {
    if (ok) return;
    const unsub = useSettings.persist.onFinishHydration(() => setOk(true));
    setOk(useSettings.persist.hasHydrated());
    return unsub;
  }, [ok]);
  return ok;
}

export default function TabsLayout() {
  const { c } = useTheme();
  const hydrated = useSettingsHydrated();
  const onboardingDone = useSettings((s) => s.onboardingDone);
  const introSeen = useIntro((s) => s.seen);
  if (!hydrated) return null;
  if (!onboardingDone || !introSeen) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11, marginBottom: 6 },
        animation: 'fade',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Apprendre', tabBarIcon: tab('book') }} />
      <Tabs.Screen name="simulateur" options={{ title: 'Simulateur', tabBarIcon: tab('chart') }} />
      <Tabs.Screen name="glossaire" options={{ title: 'Glossaire', tabBarIcon: tab('search') }} />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: tab('user') }} />
    </Tabs>
  );
}
