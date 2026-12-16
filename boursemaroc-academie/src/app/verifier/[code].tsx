import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { Icon } from '@/components/Icon';
import { Button, Card, Screen, Txt } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme';

type State = { kind: 'loading' } | { kind: 'valid'; name: string; issuedAt: string } | { kind: 'invalid'; reason: string };

/**
 * Page publique de vérification d'un certificat (lien du QR code).
 * La fonction SQL verify_certificate ne renvoie que le nom et la date : aucune autre donnée n'est exposée.
 */
export default function Verifier() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { c } = useTheme();
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    if (!code || code.startsWith('DEMO-')) {
      setState({ kind: 'invalid', reason: 'Ce code a été généré en mode démonstration et n’est enregistré nulle part.' });
      return;
    }
    if (!supabase) {
      setState({ kind: 'invalid', reason: 'Service de vérification non configuré.' });
      return;
    }
    supabase.rpc('verify_certificate', { p_code: code }).then(({ data, error }) => {
      const row = Array.isArray(data) ? data[0] : data;
      if (error || !row) setState({ kind: 'invalid', reason: 'Aucun certificat ne correspond à ce code.' });
      else setState({ kind: 'valid', name: row.full_name, issuedAt: row.issued_at });
    });
  }, [code]);

  const ok = state.kind === 'valid';
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ flex: 1, padding: 24, justifyContent: 'center', alignItems: 'center', gap: 18 }}>
        <Txt variant="caption" color={c.muted}>BourseMaroc Académie · vérification de certificat</Txt>
        {state.kind === 'loading' ? (
          <Txt color={c.muted}>Vérification en cours…</Txt>
        ) : (
          <>
            <Animated.View entering={ZoomIn.springify()} style={{ width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: ok ? c.up : c.redDark }}>
              <Icon name={ok ? 'check' : 'close'} size={36} color="#FFFFFF" />
            </Animated.View>
            <Txt variant="title" accessibilityRole="header" style={{ textAlign: 'center' }}>{ok ? 'Certificat authentique' : 'Certificat non vérifié'}</Txt>
            <Card style={{ alignSelf: 'stretch', maxWidth: 480, gap: 6 }}>
              <Txt variant="small" color={c.muted}>Code : {code}</Txt>
              {state.kind === 'valid' ? (
                <>
                  <Txt variant="h2">{state.name}</Txt>
                  <Txt variant="small" color={c.muted}>
                    a terminé le parcours complet (8 modules) le {new Date(state.issuedAt).toLocaleDateString('fr-MA', { day: 'numeric', month: 'long', year: 'numeric' })}.
                  </Txt>
                </>
              ) : (
                <Txt variant="small">{state.reason}</Txt>
              )}
            </Card>
            <Txt variant="caption" color={c.muted} style={{ textAlign: 'center', maxWidth: 480 }}>
              Ce certificat atteste du suivi d’un parcours pédagogique. Il ne constitue pas une certification professionnelle reconnue par l’AMMC.
            </Txt>
            <Button label="Découvrir l’application" kind="secondary" onPress={() => router.replace('/')} />
          </>
        )}
      </View>
    </Screen>
  );
}
