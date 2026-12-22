import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import { Field } from '../components/ui';

describe('login password visibility', () => {
  it('toggles masking without clearing the password', async () => {
    const { getByLabelText, getByRole } = await render(
      <Field
        label="Password"
        value="correct-horse"
        onChangeText={jest.fn()}
        secureTextEntry
        showPasswordToggle
        required
      />
    );

    expect(getByLabelText('Password, required').props.secureTextEntry).toBe(true);
    await fireEvent.press(getByRole('button', { name: 'Show password' }));
    expect(getByLabelText('Password, required').props.secureTextEntry).toBe(false);
    expect(getByLabelText('Password, required').props.value).toBe('correct-horse');

    await fireEvent.press(getByRole('button', { name: 'Hide password' }));
    expect(getByLabelText('Password, required').props.secureTextEntry).toBe(true);
  });
});
