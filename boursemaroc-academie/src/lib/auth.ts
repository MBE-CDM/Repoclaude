import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

const redirectTo = Linking.createURL('/connexion');

/** Connexion sans mot de passe : un lien est envoyé par e-mail. */
export async function sendMagicLink(email: string) {
  if (!supabase) throw new Error('Backend non configuré');
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
  if (error) throw error;
}

/** Connexion Apple ou Google via le fournisseur OAuth configuré dans Supabase. */
export async function signInWithProvider(provider: 'apple' | 'google') {
  if (!supabase) throw new Error('Backend non configuré');
  const { data, error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data.url) throw error ?? new Error('Connexion impossible');
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type === 'success') await completeFromUrl(res.url);
}

/** Termine la connexion à partir de l'URL de retour (lien magique ou OAuth). */
export async function completeFromUrl(url: string) {
  if (!supabase) return;
  const { queryParams } = Linking.parse(url);
  const hash = url.includes('#') ? new URLSearchParams(url.split('#')[1]) : null;
  const code = queryParams?.code as string | undefined;
  if (code) {
    await supabase.auth.exchangeCodeForSession(code);
    return;
  }
  const access_token = hash?.get('access_token');
  const refresh_token = hash?.get('refresh_token');
  if (access_token && refresh_token) await supabase.auth.setSession({ access_token, refresh_token });
}

export async function signOut() {
  await supabase?.auth.signOut();
}

/** Supprime définitivement le compte et ses données serveur (fonction delete-account). */
export async function deleteAccount() {
  if (!supabase) return;
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  await supabase.auth.signOut();
}

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

/** Rôle lu dans la table profiles : seul « admin » ouvre le tableau de bord. */
export function useIsAdmin(session: Session | null) {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    if (!supabase || !session) return setAdmin(false);
    supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .single()
      .then(({ data }) => setAdmin(data?.role === 'admin'));
  }, [session]);
  return admin;
}
