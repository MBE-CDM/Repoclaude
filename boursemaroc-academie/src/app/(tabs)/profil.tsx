import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Icon, type IconName } from '@/components/Icon';
import { Button, Card, Disclaimer, FadeIn, ProgressBar, Row, Screen, Tag, Txt } from '@/components/ui';
import { SECURITIES } from '@/data/securities';
import { deleteAccount, signOut, useIsAdmin, useSession } from '@/lib/auth';
import { exportCertificate, issueCertificate } from '@/lib/certificate';
import { useContent } from '@/lib/content';
import { purchasesAvailable } from '@/lib/purchases';
import { askPermission, cancelDailyReminder, scheduleDailyReminder } from '@/lib/notifications';
import { BADGES, displayedStreak, levelFor, localDay, type BadgeContext } from '@/logic/gamification';
import { usePortfolio } from '@/store/portfolio';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';
import { fonts, radius, useTheme } from '@/theme';

/** Confirmation compatible web (Alert à plusieurs boutons n'existe pas sur le web). */
function confirm(title: string, message: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Confirmer', style: 'destructive', onPress: onOk },
  ]);
}

export default function Profil() {
  const { c } = useTheme();
  const modules = useContent((s) => s.modules);
  const progress = useProgress();
  const settings = useSettings();
  const { positions, orders, resetPortfolio } = usePortfolio();
  const session = useSession();
  const isAdmin = useIsAdmin(session);
  const [busy, setBusy] = useState(false);

  const lvl = levelFor(progress.xp);
  const passedModules = modules.filter((m) => progress.quizResults[m.id]?.passed).map((m) => m.id);
  const ctx: BadgeContext = {
    completedLessons: Object.keys(progress.completedLessons).length,
    perfectQuizzes: Object.values(progress.quizResults).filter((r) => r.total > 0 && r.correct === r.total).length,
    passedModules,
    bestStreak: progress.bestStreak,
    filledOrders: orders.filter((o) => o.status === 'filled').length,
    sectorsHeld: new Set(positions.map((p) => SECURITIES.find((s) => s.ticker === p.ticker)?.sector)).size,
    totalModules: modules.length,
  };
  const graduate = passedModules.length >= modules.length;

  const certificate = async () => {
    const name = settings.displayName.trim();
    if (!name) {
      Alert.alert('Votre nom', 'Indiquez le nom à faire figurer sur le certificat, dans la section « Mon compte ».');
      return;
    }
    setBusy(true);
    try {
      await exportCertificate(await issueCertificate(name));
    } catch (e) {
      Alert.alert('Certificat indisponible', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggleReminders = async (on: boolean) => {
    if (on) {
      if (!(await askPermission())) {
        Alert.alert('Notifications désactivées', 'Autorisez les notifications dans les réglages de votre téléphone.');
        return;
      }
      await scheduleDailyReminder(settings.reminderHour, settings.reminderMinute);
    } else {
      await cancelDailyReminder();
    }
    settings.set({ remindersEnabled: on });
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: 12 }}>
        <View style={[styles.header, { backgroundColor: c.navy }]}>
          <Row gap={14}>
            <View style={[styles.avatar, { backgroundColor: c.primary }]}>
              <Txt color="#FFFFFF" style={{ fontFamily: fonts.display, fontSize: 22 }}>{(settings.displayName || 'I').slice(0, 1).toUpperCase()}</Txt>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="h2" color="#FFFFFF" accessibilityRole="header">{settings.displayName || 'Investisseur en herbe'}</Txt>
              <Txt variant="small" color={c.headerMuted}>Niveau {lvl.level} · {lvl.name}</Txt>
            </View>
            {settings.isPremium && <Tag label="PREMIUM" tone="solidRed" />}
          </Row>
          <ProgressBar value={lvl.progress} color={c.red} track={c.navyDeep} />
          <Txt variant="caption" color={c.headerMuted}>{lvl.toNext > 0 ? `${lvl.toNext} XP avant le niveau suivant` : 'Niveau maximal atteint'}</Txt>
          <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
            <Stat value={`${progress.xp}`} label="XP" />
            <Stat value={`${displayedStreak(progress.streak, progress.lastActive, localDay())} j`} label="Série" />
            <Stat value={`${progress.bestStreak} j`} label="Record" />
            <Stat value={`${passedModules.length}/${modules.length}`} label="Modules" />
          </Row>
        </View>

        <View style={{ padding: 20, gap: 16 }}>
          <FadeIn>
            <Txt variant="h2" style={{ marginBottom: 10 }}>Badges</Txt>
            <View style={styles.badges}>
              {BADGES.map((b) => {
                const got = b.earned(ctx);
                return (
                  <View
                    key={b.id}
                    accessible
                    accessibilityLabel={`${b.label}, ${got ? 'obtenu' : 'à obtenir'} : ${b.description}`}
                    style={[styles.badge, { backgroundColor: c.card, borderColor: got ? c.primary : c.line, opacity: got ? 1 : 0.55 }]}
                  >
                    <View style={[styles.badgeIcon, { backgroundColor: got ? c.primarySoft : c.soft }]}>
                      <Icon name={got ? 'medal' : 'lock'} size={20} color={got ? c.primary : c.muted} />
                    </View>
                    <Txt variant="caption" style={{ textAlign: 'center', fontFamily: fonts.semibold, fontSize: 12 }} numberOfLines={2}>{b.label}</Txt>
                  </View>
                );
              })}
            </View>
          </FadeIn>

          <FadeIn delay={60}>
            <Card style={{ gap: 10 }}>
              <Row>
                <Icon name="trophy" color={c.primary} />
                <Txt variant="h2">Certificat de fin de parcours</Txt>
              </Row>
              <Txt variant="small" color={c.muted}>
                Réussissez les quiz des {modules.length} modules (80 % de bonnes réponses) pour obtenir un certificat PDF avec un code de vérification.
              </Txt>
              <ProgressBar value={passedModules.length / modules.length} />
              <Button
                label={graduate ? 'Télécharger mon certificat' : `${passedModules.length} / ${modules.length} modules réussis`}
                icon={graduate ? 'download' : 'lock'}
                disabled={!graduate}
                loading={busy}
                onPress={certificate}
              />
            </Card>
          </FadeIn>

          {!settings.isPremium && purchasesAvailable() && (
            <FadeIn delay={90}>
              <Pressable accessibilityRole="button" onPress={() => router.push('/abonnement')} style={[styles.premium, { backgroundColor: c.navy }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="h2" color="#FFFFFF">Passer à Premium</Txt>
                  <Txt variant="small" color={c.headerMuted}>Modules 4 à 8 et certificat de fin de parcours.</Txt>
                </View>
                <Icon name="next" color="#FFFFFF" />
              </Pressable>
            </FadeIn>
          )}

          <Section title="Mon compte">
            <View style={{ gap: 6, padding: 14 }}>
              <Txt variant="label">Nom affiché (et sur le certificat)</Txt>
              <TextInput
                accessibilityLabel="Nom affiché"
                value={settings.displayName}
                onChangeText={(v) => settings.set({ displayName: v.slice(0, 60) })}
                placeholder="Prénom Nom"
                placeholderTextColor={c.muted}
                style={[styles.field, { color: c.text, borderColor: c.line, backgroundColor: c.bg }]}
              />
            </View>
            {session ? (
              <>
                <Item icon="logout" label="Se déconnecter" detail={session.user.email ?? undefined} onPress={() => signOut()} />
                <Item
                  icon="trash"
                  label="Supprimer mon compte"
                  detail="Efface définitivement vos données sur nos serveurs"
                  onPress={() =>
                    confirm('Supprimer le compte ?', 'Votre compte, votre progression synchronisée et votre certificat seront supprimés. Un abonnement en cours se résilie depuis le store.', () =>
                      deleteAccount().catch((e: Error) => Alert.alert('Suppression impossible', e.message)),
                    )
                  }
                />
              </>
            ) : (
              <Item icon="user" label="Se connecter pour synchroniser" onPress={() => router.push('/connexion')} />
            )}
            {isAdmin && <Item icon="edit" label="Tableau de bord administrateur" onPress={() => router.push('/admin')} />}
          </Section>

          <Section title="Préférences">
            <View style={{ padding: 14, gap: 8 }}>
              <Txt variant="label">Langue du parcours</Txt>
              <Choice
                value={settings.track}
                onChange={(v) => settings.set({ track: v })}
                options={[{ v: 'fr', label: 'Français' }, { v: 'darija', label: 'Darija' }]}
              />
              <Txt variant="caption" color={c.muted}>Le parcours darija reprend toutes les leçons et quiz, écrits en darija (alphabet latin).</Txt>
            </View>
            <View style={{ padding: 14, gap: 8, borderTopWidth: 1, borderColor: c.line }}>
              <Txt variant="label">Apparence</Txt>
              <Choice
                value={settings.theme}
                onChange={(v) => settings.set({ theme: v })}
                options={[{ v: 'system', label: 'Système' }, { v: 'light', label: 'Clair' }, { v: 'dark', label: 'Sombre' }]}
              />
            </View>
            {Platform.OS !== 'web' && (
              <Toggle
                icon="bell"
                label={`Rappel quotidien à ${settings.reminderHour}h${String(settings.reminderMinute).padStart(2, '0')}`}
                value={settings.remindersEnabled}
                onChange={toggleReminders}
              />
            )}
            <Toggle icon="bell" label="Recevoir les nouveautés (facultatif)" value={settings.marketingConsent} onChange={(v) => settings.set({ marketingConsent: v })} />
          </Section>

          <Section title="Simulateur">
            <Item
              icon="trash"
              label="Réinitialiser le portefeuille virtuel"
              detail="Retour à 100 000 MAD fictifs"
              onPress={() => confirm('Réinitialiser ?', 'Vos positions et ordres fictifs seront effacés.', resetPortfolio)}
            />
          </Section>

          <Section title="Informations légales">
            <Item icon="shield" label="Politique de confidentialité (loi 09-08)" onPress={() => router.push('/legal/confidentialite')} />
            <Item icon="shield" label="Avertissement : contenu éducatif" onPress={() => router.push('/legal/avertissement')} />
            <Item icon="book" label="Conditions d'utilisation" onPress={() => router.push('/legal/conditions')} />
            <Item icon="play" label="Revoir l'introduction" onPress={() => router.push('/onboarding')} />
            <Item
              icon="trash"
              label="Effacer ma progression sur cet appareil"
              onPress={() => confirm('Effacer la progression ?', 'XP, série, leçons et quiz seront remis à zéro sur cet appareil.', progress.reset)}
            />
          </Section>

          <Txt variant="caption" color={c.muted} style={{ textAlign: 'center' }}>BourseMaroc Académie · version 1.0.0</Txt>
        </View>
      </ScrollView>
      <Disclaimer />
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const { c } = useTheme();
  return (
    <View style={{ alignItems: 'center', flex: 1 }}>
      <Txt color="#FFFFFF" style={{ fontFamily: fonts.display, fontSize: 18 }}>{value}</Txt>
      <Txt variant="caption" color={c.headerMuted}>{label}</Txt>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Txt variant="caption" color={c.muted} style={{ fontFamily: fonts.semibold, letterSpacing: 0.6 }}>{title.toUpperCase()}</Txt>
      <View style={[styles.section, { backgroundColor: c.card, borderColor: c.line }]}>{children}</View>
    </View>
  );
}

function Item({ icon, label, detail, onPress }: { icon: IconName; label: string; detail?: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.item, { borderColor: c.line, backgroundColor: pressed ? c.soft : 'transparent' }]}>
      <Icon name={icon} size={20} color={c.primary} />
      <View style={{ flex: 1 }}>
        <Txt variant="body">{label}</Txt>
        {detail && <Txt variant="caption" color={c.muted}>{detail}</Txt>}
      </View>
      <Icon name="next" size={18} color={c.muted} />
    </Pressable>
  );
}

function Toggle({ icon, label, value, onChange }: { icon: IconName; label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={[styles.item, { borderColor: c.line }]}>
      <Icon name={icon} size={20} color={c.primary} />
      <Txt variant="body" style={{ flex: 1 }}>{label}</Txt>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: c.primary, false: c.line }} thumbColor="#FFFFFF" />
    </View>
  );
}

function Choice<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: string }[] }) {
  const { c } = useTheme();
  return (
    <Row gap={6}>
      {options.map((o) => {
        const on = o.v === value;
        return (
          <Pressable
            key={o.v}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.v)}
            style={[styles.choice, { backgroundColor: on ? c.primary : c.soft }]}
          >
            <Txt variant="label" color={on ? '#FFFFFF' : c.text}>{o.label}</Txt>
          </Pressable>
        );
      })}
    </Row>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 18, gap: 10 },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  badge: { width: '22.5%', minWidth: 76, flexGrow: 1, borderWidth: 1, borderRadius: radius.md, padding: 10, alignItems: 'center', gap: 6 },
  badgeIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  premium: { borderRadius: radius.md, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 54, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth },
  field: { borderWidth: 1, borderRadius: 10, minHeight: 46, paddingHorizontal: 12, fontFamily: fonts.regular, fontSize: 15 },
  choice: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
