import { useState } from 'react';
import { router } from 'expo-router';
import { ActionButton, Card, Field, Heading, Notice, Screen, SmallText } from '../components/ui';
import { useAuth } from '../auth/AuthProvider';
import { getErrorMessage } from '../lib/api';

export default function ChangePasswordScreen() {
  const { changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setError('');
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setError('Use at least 8 characters, including one letter and one number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await changePassword(currentPassword, newPassword);
      router.replace('/');
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Heading title="Change password" subtitle="Choose a new password to continue." />
      <Card>
        {error ? <Notice>{error}</Notice> : null}
        <Field label="Current password" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry required />
        <Field label="New password" value={newPassword} onChangeText={setNewPassword} secureTextEntry required />
        <Field label="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry required />
        <SmallText>Use at least 8 characters, with at least one letter and one number.</SmallText>
        <ActionButton title={saving ? 'Saving...' : 'Save new password'} onPress={() => void submit()} disabled={saving} />
      </Card>
    </Screen>
  );
}
