import { Link, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Button, IconButton, Row, Screen, Txt } from '@/components/ui';
import { sendMagicLink, signInWithProvider, useSession } from '@/lib/auth';
import { hasBackend } from '@/lib/supabase';
import { useIntro } from '@/store/intro';
import { useSettings } from '@/store/settings';
import { fonts, useTheme } from '@/theme';
import { goBack } from '@/lib/nav';

function Check({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onToggle} style={styles.check}>
      <View style={[styles.box, { borderColor: checked ? c.primary : c.line, backgroundColor: checked ? c.primary : c.card }]}>
        {checked && <Icon name="check" size={14} color="#FFFFFF" strokeWidth={3} />}
      </View>
      <Txt variant="small" color={c.text} style={{ flex: 1 }}>{label}</Txt>
    </Pressable>
  );
}

export default function Connexion() {
  const { c } = useTheme();
  const set = useSettings((s) => s.set);
  const accepted = useSettings((s) => s.disclaimerAccepted);
  const marketing = useSettings((s) => s.marketingConsent);
  const session = useSession();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const finish = () => {
    set({ onboardingDone: true });
    useIntro.getState().markSeen();
    router.replace('/(tabs)');
  };

  const guard = async (fn: () => Promise<void>) => {
    if (!accepted) return setMessage('Cochez d’abord la case d’avertissement pour continuer.');
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage((e as Error).message || 'Une erreur est survenue. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  // Déjà connecté (retour du lien magique ou d'Apple / Google) : on entre dans l'application.
  useEffect(() => {
    if (session) {
      set({ onboardingDone: true, disclaimerAccepted: true });
      useIntro.getState().markSeen();
      router.replace('/(tabs)');
    }
  }, [session, set]);

  return (
    <Screen edges={['top', 'bottom']} style={{ backgroundColor: c.card }}>
      <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
        <IconButton icon="back" label="Retour" onPress={() => goBack('/onboarding')} />
        <Txt variant="title" accessibilityRole="header" style={{ fontSize: 28, lineHeight: 32 }}>Créez votre compte</Txt>
        <Txt color={c.muted}>Sauvegardez votre progression, vos badges et votre portefeuille virtuel sur tous vos appareils.</Txt>

        {hasBackend ? (
          <View style={{ gap: 10 }}>
            {Platform.OS !== 'android' && (
              <Button label="Continuer avec Apple" kind="primary" style={{ backgroundColor: '#0F1B2D', borderColor: '#0F1B2D' }} disabled={busy} onPress={() => guard(() => signInWithProvider('apple'))} />
            )}
            <Button label="Continuer avec Google" kind="secondary" disabled={busy} onPress={() => guard(() => signInWithProvider('google'))} />
            <Row style={{ marginVertical: 6 }}>
              <View style={[styles.line, { backgroundColor: c.line }]} />
              <Txt variant="caption" color={c.muted}>ou par e-mail</Txt>
              <View style={[styles.line, { backgroundColor: c.line }]} />
            </Row>
            <Txt variant="label">Adresse e-mail</Txt>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="vous@exemple.ma"
              placeholderTextColor={c.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              accessibilityLabel="Adresse e-mail"
              style={[styles.input, { borderColor: c.line, backgroundColor: c.bg, color: c.text }]}
            />
          </View>
        ) : (
          <View style={[styles.demo, { backgroundColor: c.primarySoft }]}>
            <Txt variant="small" color={c.primary}>
              Mode démonstration : aucun serveur n’est configuré. Votre progression est gardée sur cet appareil.
            </Txt>
          </View>
        )}

        <View style={{ gap: 12 }}>
          <Check checked={accepted} onToggle={() => set({ disclaimerAccepted: !accepted })} label="J’ai lu l’avertissement : contenu éducatif uniquement, pas de conseil en investissement." />
          <Check checked={marketing} onToggle={() => set({ marketingConsent: !marketing })} label="J’accepte de recevoir l’actualité pédagogique (facultatif)." />
        </View>

        {message && <Txt variant="small" color={c.redDark} accessibilityLiveRegion="polite">{message}</Txt>}

        <View style={{ flex: 1 }} />
        {hasBackend && (
          <Button
            label="Recevoir mon lien de connexion"
            loading={busy}
            disabled={!/^\S+@\S+\.\S+$/.test(email)}
            onPress={() => guard(async () => {
              await sendMagicLink(email.trim());
              setMessage('Lien envoyé. Ouvrez l’e-mail sur ce téléphone pour vous connecter.');
            })}
          />
        )}
        <Button kind={hasBackend ? 'ghost' : 'primary'} label={hasBackend ? 'Découvrir sans compte' : 'Commencer'} onPress={() => (accepted ? finish() : setMessage('Cochez d’abord la case d’avertissement pour continuer.'))} />
        <Txt variant="caption" color={c.muted} style={{ textAlign: 'center' }}>
          Vos données sont traitées conformément à la loi 09-08 (CNDP).{' '}
          <Link href="/legal/confidentialite" style={{ color: c.primary, fontFamily: fonts.semibold, textDecorationLine: 'underline' }}>
            Politique de confidentialité
          </Link>
        </Txt>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, padding: 24, gap: 16 },
  line: { flex: 1, height: 1 },
  input: { height: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 15, fontFamily: fonts.regular },
  check: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', minHeight: 44 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  demo: { padding: 12, borderRadius: 12 },
});
