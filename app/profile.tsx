import { useState } from 'react';
import { router } from 'expo-router';
import { Alert, Platform } from 'react-native';
import { useAuth } from '../auth/AuthProvider';
import { ActionButton, Card, Field, Heading, Notice, Screen, SmallText } from '../components/ui';
import { getErrorMessage } from '../lib/api';

export default function ProfileScreen() {
  const { user, logout, updateProfile } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const save = async () => {
    if (!name.trim()) {
      setError('Name is required.');
      return;
    }
    if (!/^\+?[\d\s-]{7,15}$/.test(phone.trim())) {
      setError('Enter a valid phone number.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await updateProfile({ name: name.trim(), phone: phone.trim() });
      setNotice('Profile updated.');
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    setSigningOut(true);
    setError('');
    try {
      await logout();
      router.replace('/login');
    } catch (signOutError) {
      const message = `Signed out on this device, but the server could not be notified: ${getErrorMessage(signOutError)}`;
      if (Platform.OS === 'web' && typeof window !== 'undefined') window.alert(message);
      else Alert.alert('Sign-out notice', message);
    } finally {
      setSigningOut(false);
    }
  };

  const confirmSignOut = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm('Sign out of PSG Transport on this device?')) void signOut();
      return;
    }
    Alert.alert('Sign out?', 'You can sign in again at any time.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  };

  return (
    <Screen>
      <Heading title="My profile" subtitle="Update your name and contact number." />
      <Card>
        {notice ? <Notice tone="success">{notice}</Notice> : null}
        {error ? <Notice>{error}</Notice> : null}
        <Field label="Name" value={name} onChangeText={setName} required />
        <SmallText>Email: {user?.email || 'Not set'}</SmallText>
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" required />
        <ActionButton title={saving ? 'Saving...' : 'Save profile'} onPress={() => void save()} disabled={saving} />
        <ActionButton title="Change password" secondary onPress={() => router.push('/change-password')} />
        <ActionButton
          title={signingOut ? 'Signing out...' : 'Sign out'}
          secondary
          onPress={confirmSignOut}
          disabled={signingOut}
        />
      </Card>
    </Screen>
  );
}
