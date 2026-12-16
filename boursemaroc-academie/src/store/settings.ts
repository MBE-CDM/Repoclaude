import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Track } from '@/data/types';
import { persistStorage } from './storage';

interface SettingsState {
  onboardingDone: boolean;
  disclaimerAccepted: boolean;
  /** Langue du parcours : français, ou parcours darija complet pour ceux qui le souhaitent. */
  track: Track;
  theme: 'system' | 'light' | 'dark';
  remindersEnabled: boolean;
  reminderHour: number;
  reminderMinute: number;
  marketingConsent: boolean;
  /** Accès Premium (modules 4 à 8), mis à jour par les achats intégrés ou CMI. */
  isPremium: boolean;
  displayName: string;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      onboardingDone: false,
      disclaimerAccepted: false,
      track: 'fr',
      theme: 'system',
      remindersEnabled: false,
      reminderHour: 19,
      reminderMinute: 30,
      marketingConsent: false,
      isPremium: false,
      displayName: '',
      set: (patch) => set(patch),
    }),
    { name: 'bma-settings', storage: persistStorage },
  ),
);
