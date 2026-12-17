import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Icon } from '@/components/Icon';
import { Button, Txt } from '@/components/ui';
import { useIntro } from '@/store/intro';
import { useSettings } from '@/store/settings';
import { fonts } from '@/theme';

const STEPS = [
  {
    kicker: 'APPRENDRE',
    title: 'La Bourse de Casablanca, expliquée simplement',
    text: 'Un parcours guidé en 8 modules : leçons de 5 minutes, vidéos, quiz et certificat de fin de parcours.',
    stats: [['8', 'modules'], ['5 min', 'par leçon'], ['3', 'modules gratuits']],
  },
  {
    kicker: 'S’ENTRAÎNER',
    title: 'Pratiquez sans risquer un dirham',
    text: 'Un portefeuille virtuel de 100 000 MAD pour passer vos premiers ordres sur des sociétés fictives.',
    stats: [['100 k', 'MAD virtuels'], ['0 MAD', 'de risque'], ['2', 'types d’ordre']],
  },
  {
    kicker: 'EN CONFIANCE',
    title: 'Un cadre clair et responsable',
    text: 'Contenu éducatif uniquement, ne constitue pas un conseil en investissement. Sources officielles citées. Données protégées selon la loi 09-08.',
    stats: [['AMMC', 'sources citées'], ['09-08', 'conforme CNDP'], ['0', 'conseil d’achat']],
  },
] as const;

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  // Déjà inscrit : l'introduction s'affiche à chaque lancement, puis mène directement à l'application.
  const returning = useSettings((st) => st.onboardingDone);
  const enter = () => {
    useIntro.getState().markSeen();
    router.replace('/(tabs)');
  };

  return (
    <View style={styles.root}>
      <Image source={require('../../assets/images/onboarding.jpg')} style={styles.photo} contentFit="cover" accessibilityLabel="Écran affichant des cours boursiers lumineux" />
      {/* Fondu progressif : la photo reste bien visible en haut, le texte reste lisible en bas. */}
      <Svg style={styles.shade} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 1 1">
        <Defs>
          <LinearGradient id="fondu" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#0F2A4A" stopOpacity="0.25" />
            <Stop offset="0.35" stopColor="#0F2A4A" stopOpacity="0.4" />
            <Stop offset="0.6" stopColor="#0F2A4A" stopOpacity="0.72" />
            <Stop offset="1" stopColor="#0F2A4A" stopOpacity="0.88" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="1" height="1" fill="url(#fondu)" />
      </Svg>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <View style={styles.brand}>
            <Icon name="chart" size={18} color="#FFFFFF" strokeWidth={2.2} />
            <Txt variant="label" color="#FFFFFF" style={{ fontFamily: fonts.display, fontSize: 15 }}>
              BourseMaroc <Txt variant="label" color="#F08A96" style={{ fontFamily: fonts.display, fontSize: 15 }}>Académie</Txt>
            </Txt>
          </View>
          {!last && (
            <Pressable accessibilityRole="button" onPress={() => (returning ? enter() : setStep(STEPS.length - 1))} style={styles.skip}>
              <Txt variant="small" color="#FFFFFF">Passer</Txt>
            </Pressable>
          )}
        </View>
        <View style={{ flex: 1 }} />
        <Animated.View key={step} entering={FadeInDown.duration(380)} style={styles.panel}>
          <View style={styles.kicker}>
            <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: fonts.bold, letterSpacing: 0.6 }}>{s.kicker}</Txt>
          </View>
          <Txt variant="display" color="#FFFFFF" accessibilityRole="header" style={styles.legible}>{s.title}</Txt>
          <Txt color="#DCE5F2" style={styles.legible}>{s.text}</Txt>
          <View style={styles.stats}>
            {s.stats.map(([v, l]) => (
              <View key={l} style={styles.stat}>
                <Txt variant="h2" color="#FFFFFF" style={{ fontFamily: fonts.display }}>{v}</Txt>
                <Txt variant="caption" color="#C9D5E6">{l}</Txt>
              </View>
            ))}
          </View>
          <View style={styles.dots} accessibilityLabel={`Étape ${step + 1} sur ${STEPS.length}`}>
            {STEPS.map((_, i) => (
              <View key={i} style={[styles.dot, i === step && styles.dotOn]} />
            ))}
          </View>
          <Button
            kind="light"
            label={last ? (returning ? 'Entrer dans l’application' : 'J’ai compris, créer mon compte') : 'Suivant'}
            onPress={() => (last ? (returning ? enter() : router.push('/connexion')) : setStep(step + 1))}
          />
          <Txt variant="caption" color="#8EA3C0" style={{ textAlign: 'center' }}>Photo : Aedrian Salazar sur Unsplash</Txt>
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0F2A4A' },
  photo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  shade: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, width: '100%', maxWidth: 760, alignSelf: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(15,42,74,0.85)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(15,42,74,0.85)' },
  legible: { textShadowColor: 'rgba(6,20,42,0.85)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  panel: { paddingHorizontal: 24, paddingBottom: 12, gap: 14, width: '100%', maxWidth: 760, alignSelf: 'center' },
  kicker: { alignSelf: 'flex-start', backgroundColor: '#D62839', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: '#163C80', borderRadius: 12, padding: 10, gap: 2 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#5A7296' },
  dotOn: { width: 22, backgroundColor: '#FFFFFF' },
});
