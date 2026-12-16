import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import type { Module, Track } from '@/data/types';

/**
 * Téléchargement hors ligne : le texte des leçons est déjà gardé sur l'appareil avec le catalogue ;
 * ici on télécharge en plus les vidéos du module dans le dossier de l'application.
 */
function dir(moduleId: string) {
  return new Directory(Paths.document, 'lecons', moduleId);
}

export function localVideo(moduleId: string, lessonId: string, track: Track): string | null {
  if (Platform.OS === 'web') return null;
  const f = new File(dir(moduleId), `${lessonId}-${track}.mp4`);
  return f.exists ? f.uri : null;
}

export async function downloadModule(m: Module, track: Track): Promise<number> {
  if (Platform.OS === 'web') return 0;
  const d = dir(m.id);
  if (!d.exists) d.create({ intermediates: true });
  let count = 0;
  for (const l of m.lessons) {
    const url = l.video?.[track];
    if (!url) continue;
    const target = new File(d, `${l.id}-${track}.mp4`);
    if (target.exists) continue;
    await File.downloadFileAsync(url, target);
    count++;
  }
  return count;
}

export function removeModule(moduleId: string) {
  if (Platform.OS === 'web') return;
  const d = dir(moduleId);
  if (d.exists) d.delete();
}
