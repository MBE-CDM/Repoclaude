import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage } from 'zustand/middleware';

/** Stockage persistant sur l'appareil (AsyncStorage, ou localStorage sur le web). */
export const persistStorage = createJSONStorage(() => AsyncStorage);
